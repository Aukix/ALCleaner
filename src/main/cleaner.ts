import fs from 'fs'
import fsp from 'fs/promises'
import path from 'path'
import os from 'os'
import type { CleanGroup, CleanItemDef, CleanItemResult, CleanReport, CleanStatus } from '@shared/types'
import { runPowerShell } from './ps'

interface Target {
  /** Polku, jossa voi olla *-jokerimerkkejä hakemistotasoilla. */
  dir: string
  /** Vain nämä tiedostonimet (regex). Oletus: kaikki. */
  match?: RegExp
  recursive?: boolean
  /** Poistetaan vain tätä vanhemmat tiedostot (tunteina). */
  minAgeHours?: number
}

interface ItemSpec extends CleanItemDef {
  targets: () => Target[]
  /** Erikoiskäsittely (esim. roskakori). */
  custom?: 'recycleBin'
}

const env = (k: string) => process.env[k] ?? ''
const LOCAL = () => env('LOCALAPPDATA') || path.join(os.homedir(), 'AppData', 'Local')
const ROAMING = () => env('APPDATA') || path.join(os.homedir(), 'AppData', 'Roaming')
const WINDIR = () => env('WINDIR') || 'C:\\Windows'
const PROGRAMDATA = () => env('ProgramData') || 'C:\\ProgramData'

const chromiumCache = (userData: string): Target[] =>
  ['Default', 'Profile *', 'Guest Profile'].flatMap((p) =>
    ['Cache', 'Code Cache', 'GPUCache', 'DawnGraphiteCache', 'DawnWebGPUCache', 'Service Worker\\ScriptCache'].map((c) => ({
      dir: path.join(userData, p, c),
      recursive: true
    }))
  ).concat(
    ['ShaderCache', 'GrShaderCache', 'GraphiteDawnCache', 'component_crx_cache'].map((c) => ({
      dir: path.join(userData, c),
      recursive: true
    }))
  )

const GROUP_LABEL: Record<CleanGroup, string> = {
  browsers: 'Selaimet',
  windows: 'Windows',
  system: 'Järjestelmä',
  apps: 'Sovellukset',
  multimedia: 'Multimedia'
}

function item(
  id: string,
  group: CleanGroup,
  label: string,
  description: string,
  defaultOn: boolean,
  targets: () => Target[],
  extra: Partial<ItemSpec> = {}
): ItemSpec {
  return { id, group, groupLabel: GROUP_LABEL[group], label, description, defaultOn, targets, ...extra }
}

export const CLEAN_ITEMS: ItemSpec[] = [
  // --- Selaimet (vain välimuistit: evästeitä ja historiaa ei kosketa) ---
  item('chrome', 'browsers', 'Google Chrome – välimuisti', 'Internet-välimuisti, koodivälimuisti ja GPU-välimuisti. Evästeet ja historia säilyvät.', true, () =>
    chromiumCache(path.join(LOCAL(), 'Google', 'Chrome', 'User Data'))
  ),
  item('edge', 'browsers', 'Microsoft Edge – välimuisti', 'Edgen välimuistit. Evästeet ja historia säilyvät.', true, () =>
    chromiumCache(path.join(LOCAL(), 'Microsoft', 'Edge', 'User Data'))
  ),
  item('brave', 'browsers', 'Brave – välimuisti', 'Brave-selaimen välimuistit.', true, () =>
    chromiumCache(path.join(LOCAL(), 'BraveSoftware', 'Brave-Browser', 'User Data'))
  ),
  item('firefox', 'browsers', 'Mozilla Firefox – välimuisti', 'Firefoxin cache2-välimuisti.', true, () => [
    { dir: path.join(LOCAL(), 'Mozilla', 'Firefox', 'Profiles', '*', 'cache2'), recursive: true },
    { dir: path.join(LOCAL(), 'Mozilla', 'Firefox', 'Profiles', '*', 'startupCache'), recursive: true }
  ]),
  item('opera', 'browsers', 'Opera – välimuisti', 'Opera-selaimen välimuistit.', true, () => [
    { dir: path.join(LOCAL(), 'Opera Software', 'Opera Stable', 'Cache'), recursive: true },
    { dir: path.join(ROAMING(), 'Opera Software', 'Opera Stable', 'Code Cache'), recursive: true },
    { dir: path.join(ROAMING(), 'Opera Software', 'Opera Stable', 'GPUCache'), recursive: true }
  ]),

  // --- Windows (käyttäjäkohtainen) ---
  item('userTemp', 'windows', 'Väliaikaiset tiedostot', 'Käyttäjän %TEMP%-kansio (vain yli 24 tuntia vanhat tiedostot).', true, () => [
    { dir: env('TEMP') || path.join(LOCAL(), 'Temp'), recursive: true, minAgeHours: 24 }
  ]),
  item('recycleBin', 'windows', 'Roskakori', 'Tyhjentää roskakorin kaikilta asemilta.', true, () => [], { custom: 'recycleBin' }),
  item('thumbcache', 'windows', 'Pikkukuvavälimuisti', 'Resurssienhallinnan esikatselukuvat. Luodaan tarvittaessa uudelleen.', false, () => [
    { dir: path.join(LOCAL(), 'Microsoft', 'Windows', 'Explorer'), match: /^(thumbcache|iconcache)_.*\.db$/i }
  ]),
  item('inetCache', 'windows', 'Windowsin Internet-välimuisti', 'INetCache (WebView- ja vanhojen sovellusten välimuisti).', true, () => [
    { dir: path.join(LOCAL(), 'Microsoft', 'Windows', 'INetCache'), recursive: true }
  ]),
  item('wer', 'windows', 'Virheraportit', 'Windowsin virheraportointiin (WER) tallennetut raportit.', true, () => [
    { dir: path.join(LOCAL(), 'Microsoft', 'Windows', 'WER'), recursive: true },
    { dir: path.join(PROGRAMDATA(), 'Microsoft', 'Windows', 'WER', 'ReportArchive'), recursive: true },
    { dir: path.join(PROGRAMDATA(), 'Microsoft', 'Windows', 'WER', 'ReportQueue'), recursive: true }
  ]),
  item('crashDumps', 'windows', 'Sovellusten kaatumisvedokset', '%LOCALAPPDATA%\\CrashDumps', true, () => [
    { dir: path.join(LOCAL(), 'CrashDumps'), recursive: true }
  ]),
  item('shaderCache', 'windows', 'DirectX- ja näytönohjaimen varjostinvälimuisti', 'D3DSCache, NVIDIA- ja AMD-välimuistit. Rakennetaan uudelleen pelien käynnistyessä.', false, () => [
    { dir: path.join(LOCAL(), 'D3DSCache'), recursive: true },
    { dir: path.join(LOCAL(), 'NVIDIA', 'DXCache'), recursive: true },
    { dir: path.join(LOCAL(), 'NVIDIA', 'GLCache'), recursive: true },
    { dir: path.join(LOCAL(), 'AMD', 'DxCache'), recursive: true },
    { dir: path.join(LOCAL(), 'AMD', 'GLCache'), recursive: true }
  ]),
  item('recent', 'windows', 'Viimeksi käytetyt tiedostot', 'Pikakuvakkeet viimeksi avattuihin tiedostoihin (yksityisyys).', false, () => [
    { dir: path.join(ROAMING(), 'Microsoft', 'Windows', 'Recent'), match: /\.lnk$/i }
  ], { sensitive: true }),

  // --- Järjestelmä (vaatii järjestelmänvalvojan oikeudet) ---
  item('winTemp', 'system', 'Windowsin väliaikaiset tiedostot', 'C:\\Windows\\Temp (yli 24 h vanhat).', true, () => [
    { dir: path.join(WINDIR(), 'Temp'), recursive: true, minAgeHours: 24 }
  ], { needsAdmin: true }),
  item('wuCache', 'system', 'Windows Update -latausvälimuisti', 'Jo asennettujen päivitysten asennustiedostot (SoftwareDistribution\\Download).', false, () => [
    { dir: path.join(WINDIR(), 'SoftwareDistribution', 'Download'), recursive: true, minAgeHours: 72 }
  ], { needsAdmin: true }),
  item('deliveryOpt', 'system', 'Toimituksen optimoinnin tiedostot', 'Delivery Optimization -välimuisti.', false, () => [
    { dir: path.join(WINDIR(), 'ServiceProfiles', 'NetworkService', 'AppData', 'Local', 'Microsoft', 'Windows', 'DeliveryOptimization', 'Cache'), recursive: true }
  ], { needsAdmin: true }),
  item('memDumps', 'system', 'Muistivedokset', 'Järjestelmän kaatumisvedokset (Minidump, MEMORY.DMP).', true, () => [
    { dir: path.join(WINDIR(), 'Minidump'), recursive: true },
    { dir: WINDIR(), match: /^MEMORY\.DMP$/i }
  ], { needsAdmin: true }),
  item('winLogs', 'system', 'Vanhat Windows-lokit', 'Yli 14 päivää vanhat .log-tiedostot C:\\Windows\\Logs -kansiossa.', false, () => [
    { dir: path.join(WINDIR(), 'Logs'), recursive: true, match: /\.(log|etl|cab)$/i, minAgeHours: 24 * 14 }
  ], { needsAdmin: true }),

  // --- Sovellukset ---
  item('discord', 'apps', 'Discord', 'Discordin välimuistit.', true, () =>
    ['Cache', 'Code Cache', 'GPUCache'].map((c) => ({ dir: path.join(ROAMING(), 'discord', c), recursive: true }))
  ),
  item('teams', 'apps', 'Microsoft Teams', 'Teamsin (klassinen ja uusi) välimuistit.', true, () => [
    ...['Cache', 'Code Cache', 'GPUCache', 'blob_storage'].map((c) => ({ dir: path.join(ROAMING(), 'Microsoft', 'Teams', c), recursive: true })),
    ...['Cache', 'Code Cache', 'GPUCache'].map((c) => ({
      dir: path.join(LOCAL(), 'Packages', 'MSTeams_8wekyb3d8bbwe', 'LocalCache', 'Microsoft', 'MSTeams', 'EBWebView', 'Default', c),
      recursive: true
    }))
  ]),
  item('spotify', 'apps', 'Spotify', 'Spotifyn suoratoistovälimuisti.', true, () => [
    { dir: path.join(LOCAL(), 'Spotify', 'Data'), recursive: true },
    { dir: path.join(LOCAL(), 'Spotify', 'Browser', 'Cache'), recursive: true }
  ]),
  item('vscode', 'apps', 'Visual Studio Code', 'VS Coden välimuistit (asetukset ja laajennukset säilyvät).', true, () =>
    ['Cache', 'CachedData', 'Code Cache', 'GPUCache', 'CachedExtensionVSIXs'].map((c) => ({ dir: path.join(ROAMING(), 'Code', c), recursive: true }))
  ),
  item('steam', 'apps', 'Steam – selainvälimuisti', 'Steamin sisäisen selaimen välimuisti.', true, () => [
    { dir: path.join(LOCAL(), 'Steam', 'htmlcache'), recursive: true }
  ]),
  item('slack', 'apps', 'Slack', 'Slackin välimuistit.', true, () =>
    ['Cache', 'Code Cache', 'GPUCache', 'Service Worker\\CacheStorage'].map((c) => ({ dir: path.join(ROAMING(), 'Slack', c), recursive: true }))
  ),
  item('npm', 'apps', 'npm-välimuisti', 'Node.js-pakettien välimuisti (ladataan tarvittaessa uudelleen).', false, () => [
    { dir: path.join(LOCAL(), 'npm-cache', '_cacache'), recursive: true }
  ]),
  item('pip', 'apps', 'pip-välimuisti', 'Python-pakettien välimuisti.', false, () => [
    { dir: path.join(LOCAL(), 'pip', 'cache'), recursive: true }
  ]),

  // --- Multimedia ---
  item('adobeMedia', 'multimedia', 'Adobe Media Cache', 'Premiere/After Effects -mediavälimuisti.', false, () => [
    { dir: path.join(ROAMING(), 'Adobe', 'Common', 'Media Cache Files'), recursive: true },
    { dir: path.join(ROAMING(), 'Adobe', 'Common', 'Media Cache'), recursive: true }
  ]),
  item('vlc', 'multimedia', 'VLC – kansikuvavälimuisti', 'VLC:n tallentamat albumikuvat.', true, () => [
    { dir: path.join(ROAMING(), 'vlc', 'art'), recursive: true }
  ]),
  item('wmp', 'multimedia', 'Windows Media Player -välimuisti', 'Mediakirjaston välimuisti.', true, () => [
    { dir: path.join(LOCAL(), 'Microsoft', 'Media Player'), match: /\.(wmdb|db)$/i },
    { dir: path.join(LOCAL(), 'Microsoft', 'Media Player', 'Art Cache'), recursive: true }
  ])
]

export function getCleanItemDefs(): CleanItemDef[] {
  return CLEAN_ITEMS.map(({ targets: _t, custom: _c, ...def }) => def)
}

// ---------------------------------------------------------------------------

/** Laajentaa *-jokerimerkit hakemistopolussa. */
async function expandDir(pattern: string): Promise<string[]> {
  const parts = pattern.split(/[\\/]/)
  let bases = [parts[0] + path.sep]
  for (let i = 1; i < parts.length; i++) {
    const part = parts[i]
    if (!part) continue
    const next: string[] = []
    if (part.includes('*')) {
      const re = new RegExp('^' + part.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i')
      for (const b of bases) {
        try {
          for (const e of await fsp.readdir(b, { withFileTypes: true })) {
            if (e.isDirectory() && re.test(e.name)) next.push(path.join(b, e.name))
          }
        } catch {
          /* ei pääsyä */
        }
      }
    } else {
      for (const b of bases) next.push(path.join(b, part))
    }
    bases = next
    if (!bases.length) break
  }
  return bases.filter((b) => fs.existsSync(b))
}

interface FoundFile {
  path: string
  size: number
}

async function walk(target: Target, out: FoundFile[], depth = 0, dir?: string): Promise<void> {
  const root = dir ?? target.dir
  if (depth > 40) return
  let entries: fs.Dirent[]
  try {
    entries = await fsp.readdir(root, { withFileTypes: true })
  } catch {
    return
  }
  const now = Date.now()
  for (const e of entries) {
    const full = path.join(root, e.name)
    if (e.isSymbolicLink()) continue
    if (e.isDirectory()) {
      if (target.recursive) await walk(target, out, depth + 1, full)
      continue
    }
    if (!e.isFile()) continue
    if (target.match && !target.match.test(e.name)) continue
    try {
      const st = await fsp.lstat(full)
      if (target.minAgeHours && now - st.mtimeMs < target.minAgeHours * 3600_000) continue
      out.push({ path: full, size: st.size })
    } catch {
      /* lukittu tai poistunut */
    }
  }
}

async function collect(spec: ItemSpec): Promise<FoundFile[]> {
  const files: FoundFile[] = []
  for (const t of spec.targets()) {
    for (const dir of await expandDir(t.dir)) await walk({ ...t, dir }, files)
  }
  // poistetaan duplikaatit (päällekkäiset kohteet)
  const seen = new Set<string>()
  return files.filter((f) => (seen.has(f.path.toLowerCase()) ? false : (seen.add(f.path.toLowerCase()), true)))
}

async function removeEmptyDirs(dir: string, isRoot = true): Promise<void> {
  let entries: fs.Dirent[]
  try {
    entries = await fsp.readdir(dir, { withFileTypes: true })
  } catch {
    return
  }
  for (const e of entries) if (e.isDirectory() && !e.isSymbolicLink()) await removeEmptyDirs(path.join(dir, e.name), false)
  if (!isRoot) {
    try {
      await fsp.rmdir(dir)
    } catch {
      /* ei tyhjä tai lukittu */
    }
  }
}

async function recycleBinInfo(): Promise<{ files: number; bytes: number }> {
  const out = await runPowerShell(
    `$s=(New-Object -ComObject Shell.Application).NameSpace(10); $n=0; [int64]$b=0; foreach($i in $s.Items()){ $n++; try { $b += [int64]$i.ExtendedProperty('Size') } catch {} }; "$n;$b"`,
    60_000
  )
  const [n, b] = out.trim().split(';').map((x) => Number(x) || 0)
  return { files: n, bytes: b }
}

async function emptyRecycleBin(): Promise<void> {
  await runPowerShell(`Clear-RecycleBin -Force -ErrorAction SilentlyContinue`, 120_000)
}

function statusOf(files: number, failed: number): CleanStatus {
  if (files === 0 && failed === 0) return 'empty'
  if (failed === 0) return 'ok'
  if (failed >= files + failed) return 'failed'
  return 'partial'
}

export type ProgressFn = (label: string, done: number, total: number) => void

export async function analyze(ids: string[], progress?: ProgressFn): Promise<CleanReport> {
  return run('analyze', ids, progress)
}

export async function clean(ids: string[], progress?: ProgressFn): Promise<CleanReport> {
  return run('clean', ids, progress)
}

async function run(mode: 'analyze' | 'clean', ids: string[], progress?: ProgressFn): Promise<CleanReport> {
  const start = Date.now()
  const specs = CLEAN_ITEMS.filter((s) => ids.includes(s.id))
  const items: CleanItemResult[] = []
  let i = 0
  for (const spec of specs) {
    progress?.(spec.label, i++, specs.length)
    const base = { id: spec.id, label: spec.label, group: spec.group, groupLabel: spec.groupLabel }
    try {
      if (spec.custom === 'recycleBin') {
        const info = await recycleBinInfo()
        if (mode === 'clean' && info.files > 0) {
          await emptyRecycleBin()
          const after = await recycleBinInfo()
          const freed = Math.max(0, info.bytes - after.bytes)
          items.push({ ...base, files: info.files - after.files, bytes: freed, failedFiles: after.files, status: statusOf(info.files - after.files, after.files) })
        } else {
          items.push({ ...base, ...info, status: info.files ? 'ok' : 'empty' })
        }
        continue
      }
      const files = await collect(spec)
      if (mode === 'analyze') {
        items.push({ ...base, files: files.length, bytes: files.reduce((a, f) => a + f.size, 0), status: files.length ? 'ok' : 'empty' })
        continue
      }
      let okFiles = 0
      let okBytes = 0
      let failed = 0
      for (const f of files) {
        try {
          await fsp.unlink(f.path)
          okFiles++
          okBytes += f.size
        } catch {
          failed++
        }
      }
      for (const t of spec.targets()) for (const d of await expandDir(t.dir)) if (t.recursive) await removeEmptyDirs(d)
      items.push({ ...base, files: okFiles, bytes: okBytes, failedFiles: failed, status: statusOf(okFiles, failed) })
    } catch (e) {
      items.push({ ...base, files: 0, bytes: 0, status: 'failed', error: (e as Error).message })
    }
  }
  progress?.('Valmis', specs.length, specs.length)
  return {
    mode,
    items,
    totalBytes: items.reduce((a, x) => a + x.bytes, 0),
    totalFiles: items.reduce((a, x) => a + x.files, 0),
    failedFiles: items.reduce((a, x) => a + (x.failedFiles ?? 0), 0),
    durationMs: Date.now() - start
  }
}

export function defaultEnabledIds(saved: Record<string, boolean>): string[] {
  return CLEAN_ITEMS.filter((s) => (s.id in saved ? saved[s.id] : s.defaultOn)).map((s) => s.id)
}
