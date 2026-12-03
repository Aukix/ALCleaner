import { app, BrowserWindow, dialog, ipcMain, nativeTheme, Notification, shell } from 'electron'
import path from 'path'
import os from 'os'
import type { CleanReport, DuplicateOptions, InstalledApp, Settings, StartupItem } from '@shared/types'
import { getSettings, saveSettings } from './store'
import * as cleaner from './cleaner'
import * as sys from './system'
import * as files from './files'
import { runPowerShell } from './ps'

const isEmptyRecycleBinRun = process.argv.includes('--empty-recycle-bin')
let win: BrowserWindow | null = null

const COLORS = {
  dark: { bg: '#11141b', symbol: '#e6e8ee' },
  light: { bg: '#eef1f6', symbol: '#1c2230' }
}

function applyTheme(theme: Settings['theme']) {
  nativeTheme.themeSource = theme === 'auto' ? 'system' : theme
  const c = nativeTheme.shouldUseDarkColors ? COLORS.dark : COLORS.light
  try {
    win?.setTitleBarOverlay({ color: c.bg, symbolColor: c.symbol, height: 36 })
  } catch {
    /* ei tuettu */
  }
  win?.setBackgroundColor(c.bg)
}

function createWindow() {
  const s = getSettings()
  nativeTheme.themeSource = s.theme === 'auto' ? 'system' : s.theme
  const c = nativeTheme.shouldUseDarkColors ? COLORS.dark : COLORS.light
  win = new BrowserWindow({
    width: 1200,
    height: 760,
    minWidth: 960,
    minHeight: 600,
    title: 'ALCleaner',
    backgroundColor: c.bg,
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: c.bg, symbolColor: c.symbol, height: 36 },
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: false
    }
  })
  win.once('ready-to-show', () => win?.show())
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  if (process.env.ELECTRON_RENDERER_URL) win.loadURL(process.env.ELECTRON_RENDERER_URL)
  else win.loadFile(path.join(__dirname, '../renderer/index.html'))
  nativeTheme.on('updated', () => applyTheme(getSettings().theme))
}

const send = (channel: string, payload: unknown) => {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload)
}

// ------------------------------------------------------------------ IPC

function registerIpc() {
  const h = <A extends unknown[], R>(ch: string, fn: (...a: A) => R | Promise<R>) =>
    ipcMain.handle(ch, (_e, ...args) => fn(...(args as A)))

  // Asetukset
  h('settings:get', () => getSettings())
  h('settings:save', async (patch: Partial<Settings>) => {
    const before = getSettings()
    const next = saveSettings(patch)
    if (patch.theme) applyTheme(patch.theme)
    if (patch.recycleBinContextMenu !== undefined && patch.recycleBinContextMenu !== before.recycleBinContextMenu) {
      const extra = app.isPackaged ? [] : [app.getAppPath()]
      await sys.setRecycleBinMenu(patch.recycleBinContextMenu, process.execPath, extra)
    }
    if (patch.schedule) setupSchedule()
    return next
  })

  // Järjestelmä
  h('sys:info', async () => ({
    isAdmin: await sys.isAdmin(),
    osName: await sys.getOsName(),
    version: app.getVersion(),
    ramTotal: os.totalmem(),
    ramFree: os.freemem(),
    cpu: os.cpus()[0]?.model ?? '',
    cores: os.cpus().length,
    uptimeHours: Math.round(os.uptime() / 360) / 10
  }))
  h('sys:disks', () => sys.getDisks())
  h('sys:relaunchAdmin', async () => {
    const args = process.argv.slice(1).map((a) => `'${a.replace(/'/g, "''")}'`).join(',')
    await runPowerShell(`Start-Process -FilePath '${process.execPath.replace(/'/g, "''")}' ${args ? `-ArgumentList ${args}` : ''} -Verb RunAs`)
    app.quit()
  })
  h('sys:openPath', (p: string) => shell.openPath(p))
  h('sys:showItem', (p: string) => shell.showItemInFolder(p))
  h('sys:openExternal', (url: string) => {
    if (/^(https?:|ms-settings:)/.test(url)) return shell.openExternal(url)
  })
  h('sys:run', (cmd: 'devmgmt' | 'windowsupdate' | 'optionalupdates' | 'storage' | 'apps') => {
    const map: Record<string, () => Promise<unknown>> = {
      devmgmt: () => shell.openPath('devmgmt.msc'),
      windowsupdate: () => shell.openExternal('ms-settings:windowsupdate'),
      optionalupdates: () => shell.openExternal('ms-settings:windowsupdate-optionalupdates'),
      storage: () => shell.openExternal('ms-settings:storagesense'),
      apps: () => shell.openExternal('ms-settings:appsfeatures')
    }
    void map[cmd]?.()
  })
  h('sys:icon', async (p: string) => {
    try {
      return (await app.getFileIcon(p, { size: 'normal' })).toDataURL()
    } catch {
      return null
    }
  })
  h('sys:pickFolder', async () => {
    const r = await dialog.showOpenDialog(win!, { properties: ['openDirectory', 'multiSelections'] })
    return r.canceled ? [] : r.filePaths
  })
  h('sys:trash', async (paths: string[]) => {
    let ok = 0
    for (const p of paths) {
      try {
        await shell.trashItem(p)
        ok++
      } catch {
        /* ohitetaan */
      }
    }
    return ok
  })

  // Puhdistus
  h('clean:items', () => cleaner.getCleanItemDefs())
  h('clean:analyze', (ids: string[]) => cleaner.analyze(ids, (label, done, total) => send('clean:progress', { label, done, total })))
  h('clean:run', async (ids: string[]) => {
    const r = await cleaner.clean(ids, (label, done, total) => send('clean:progress', { label, done, total }))
    return r
  })

  // Health Check
  h('health:run', async () => {
    const s = getSettings()
    const step = (label: string, done: number) => send('clean:progress', { label, done, total: 5 })
    step('Etsitään roskatiedostoja', 0)
    const junk = await cleaner.analyze(cleaner.defaultEnabledIds(s.cleaner.enabledItems))
    step('Tarkistetaan käynnistysohjelmat', 1)
    const startup = await sys.listStartupItems().catch(() => [])
    step('Tarkistetaan taustasovellukset', 2)
    const procs = await sys.listProcessGroups().catch(() => [])
    step('Tarkistetaan levytila', 3)
    const disks = await sys.getDisks().catch(() => [])
    const osName = await sys.getOsName()
    step('Kootaan tulokset', 4)
    const heavy = procs.filter((p) => p.impact !== 'low' && !s.performance.ignored.includes(p.name)).length
    const enabledStartup = startup.filter((x) => x.enabled).length
    const GB = 1024 ** 3
    const gt = (b: number, d = 2) => (b / GB).toFixed(d).replace('.', ',')
    const issues: import('@shared/types').HealthIssue[] = []
    if (junk.totalBytes > 200 * 1024 ** 2)
      issues.push({ id: 'junk', severity: junk.totalBytes > 2 * GB ? 'high' : 'medium', title: 'Roskatiedostoja löytyi', detail: `${gt(junk.totalBytes)} Gt tarpeettomia tiedostoja voidaan poistaa.`, action: 'clean' })
    if (enabledStartup > 8)
      issues.push({ id: 'startup', severity: enabledStartup > 15 ? 'high' : 'medium', title: 'Paljon käynnistysohjelmia', detail: `${enabledStartup} ohjelmaa käynnistyy Windowsin mukana.`, action: 'startup' })
    if (heavy > 5)
      issues.push({ id: 'perf', severity: heavy > 12 ? 'high' : 'medium', title: 'Raskaita taustasovelluksia', detail: `${heavy} sovellusta kuluttaa runsaasti muistia tai suoritinta.`, action: 'performance' })
    for (const d of disks) {
      const pct = d.totalBytes ? d.freeBytes / d.totalBytes : 1
      if (pct < 0.15) issues.push({ id: `disk-${d.drive}`, severity: pct < 0.07 ? 'high' : 'medium', title: `Levytila vähissä (${d.drive})`, detail: `Vapaata vain ${gt(d.freeBytes, 1)} Gt (${Math.round(pct * 100)} %).`, action: 'clean' })
    }
    const ramFree = os.freemem()
    if (ramFree / os.totalmem() < 0.15) issues.push({ id: 'ram', severity: 'medium', title: 'Muisti lähes täynnä', detail: 'Vapaata muistia on alle 15 %.', action: 'performance' })
    const uptime = os.uptime() / 3600
    if (uptime > 24 * 7) issues.push({ id: 'uptime', severity: 'low', title: 'Kone on ollut pitkään päällä', detail: `Edellisestä uudelleenkäynnistyksestä on ${Math.round(uptime / 24)} päivää.` })
    const penalty = issues.reduce((a, i) => a + (i.severity === 'high' ? 20 : i.severity === 'medium' ? 10 : 4), 0)
    return {
      junkBytes: junk.totalBytes,
      junkFiles: junk.totalFiles,
      startupEnabled: enabledStartup,
      startupTotal: startup.length,
      activeHeavyApps: heavy,
      disks,
      ramTotal: os.totalmem(),
      ramFree,
      uptimeHours: Math.round(uptime * 10) / 10,
      osName,
      score: Math.max(5, 100 - penalty),
      issues,
      junk
    }
  })

  // Ohjelmat
  h('apps:list', () => sys.listInstalledApps())
  h('apps:uninstall', (a: InstalledApp) => sys.uninstallApp(a))

  // Kaksoiskappaleet & pilvi
  h('files:defaultRoots', () => files.defaultScanRoots())
  h('files:duplicates', (opts: DuplicateOptions) => files.findDuplicates(opts, (phase, done, total) => send('files:progress', { phase, done, total })))
  h('files:cancel', () => files.cancelFileScan())
  h('cloud:detect', () => files.detectCloudFolders())
  h('cloud:scan', (f: import('@shared/types').CloudFolder) => files.scanCloudFolder(f, (phase, done, total) => send('files:progress', { phase, done, total })))
  h('cloud:freeUp', (paths: string[]) => files.freeUpCloudFiles(paths))

  // Suorituskyky
  h('perf:list', () => sys.listProcessGroups())
  h('perf:close', (pids: number[], force: boolean) => sys.closeProcesses(pids, force))
  h('perf:launch', (p: string) => sys.launchApp(p))

  // Käynnistys
  h('startup:list', () => sys.listStartupItems())
  h('startup:set', (item: StartupItem, enabled: boolean) => sys.setStartupEnabled(item, enabled))

  // Päivitykset
  h('updates:hasWinget', () => sys.hasWinget())
  h('updates:list', () => sys.listSoftwareUpdates())
  h('updates:install', (id: string) => sys.installSoftwareUpdate(id))
  h('drivers:list', () => sys.listDrivers())
}

// ------------------------------------------------------------------ Ajastettu puhdistus

let scheduleTimer: NodeJS.Timeout | null = null

async function autoClean(reason: string) {
  const s = getSettings()
  const report: CleanReport = await cleaner.clean(cleaner.defaultEnabledIds(s.cleaner.enabledItems))
  saveSettings({ schedule: { ...s.schedule, lastAutoClean: new Date().toISOString() } })
  const mb = report.totalBytes / 1024 ** 2
  new Notification({
    title: 'ALCleaner',
    body: `${reason}: vapautettiin ${mb > 1024 ? (mb / 1024).toFixed(2) + ' Gt' : mb.toFixed(0) + ' Mt'}.`
  }).show()
  send('clean:auto', report)
}

function setupSchedule() {
  if (scheduleTimer) clearInterval(scheduleTimer)
  scheduleTimer = null
  const { intervalHours } = getSettings().schedule
  if (intervalHours > 0) {
    scheduleTimer = setInterval(() => {
      const last = getSettings().schedule.lastAutoClean
      if (!last || Date.now() - Date.parse(last) >= intervalHours * 3600_000) void autoClean('Ajastettu puhdistus')
    }, 10 * 60_000)
  }
}

// ------------------------------------------------------------------ Käynnistys

if (isEmptyRecycleBinRun) {
  // Roskakorin pikavalikosta käynnistetty: tyhjennä ja sulje.
  app.whenReady().then(async () => {
    await runPowerShell('Clear-RecycleBin -Force -ErrorAction SilentlyContinue').catch(() => undefined)
    new Notification({ title: 'ALCleaner', body: 'Roskakori tyhjennetty.' }).show()
    setTimeout(() => app.quit(), 1500)
  })
} else {
  if (!app.requestSingleInstanceLock()) app.quit()
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore()
      win.focus()
    }
  })
  app.setAppUserModelId('fi.alcleaner.app')
  app.whenReady().then(() => {
    registerIpc()
    createWindow()
    setupSchedule()
    if (getSettings().schedule.cleanOnStartup) setTimeout(() => void autoClean('Käynnistyspuhdistus'), 15_000)
  })
  app.on('window-all-closed', () => app.quit())
}
