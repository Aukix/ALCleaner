import os from 'os'
import path from 'path'
import type { AppProcessGroup, DiskInfo, DriverInfo, InstalledApp, SoftwareUpdate, StartupItem } from '@shared/types'
import { psJson, psQuote, runPowerShell } from './ps'

// ---------------------------------------------------------------- Ylläpito

export async function isAdmin(): Promise<boolean> {
  const out = await runPowerShell(
    `([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)`,
    20_000
  ).catch(() => 'False')
  return out.trim() === 'True'
}

export async function getDisks(): Promise<DiskInfo[]> {
  const rows = await psJson<{ d: string; l: string; s: number; f: number }>(
    `Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | ForEach-Object { [pscustomobject]@{ d=$_.DeviceID; l=[string]$_.VolumeName; s=[int64]$_.Size; f=[int64]$_.FreeSpace } }`
  )
  return rows.map((r) => ({ drive: r.d, label: r.l, totalBytes: r.s, freeBytes: r.f }))
}

export async function getOsName(): Promise<string> {
  const out = await runPowerShell(`(Get-CimInstance Win32_OperatingSystem).Caption`, 20_000).catch(() => '')
  return out.trim() || `Windows ${os.release()}`
}

// ---------------------------------------------------------------- Asennetut ohjelmat

export async function listInstalledApps(): Promise<InstalledApp[]> {
  const rows = await psJson<{
    id: string; name: string; publisher: string; version: string; date: string; kb: number
    un: string; quiet: string; scope: 'machine' | 'user'; sys: number; parent: string; icon: string
  }>(`
    $keys = @(
      @{ p='HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'; s='machine' },
      @{ p='HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'; s='machine' },
      @{ p='HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'; s='user' }
    )
    foreach ($k in $keys) {
      Get-ItemProperty $k.p -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName } | ForEach-Object {
        [pscustomobject]@{
          id=[string]$_.PSChildName; name=[string]$_.DisplayName; publisher=[string]$_.Publisher
          version=[string]$_.DisplayVersion; date=[string]$_.InstallDate; kb=[int64]$_.EstimatedSize
          un=[string]$_.UninstallString; quiet=[string]$_.QuietUninstallString; scope=$k.s
          sys=[int]$_.SystemComponent; parent=[string]$_.ParentKeyName; icon=[string]$_.DisplayIcon
        }
      }
    }`)
  const seen = new Set<string>()
  const apps: InstalledApp[] = []
  for (const r of rows) {
    if (r.sys === 1 || r.parent || !r.un) continue
    const key = `${r.name}|${r.version}`.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    apps.push({
      id: `${r.scope}:${r.id}`,
      name: r.name,
      publisher: r.publisher,
      version: r.version,
      installDate: /^\d{8}$/.test(r.date) ? `${r.date.slice(0, 4)}-${r.date.slice(4, 6)}-${r.date.slice(6, 8)}` : '',
      sizeBytes: (r.kb || 0) * 1024,
      uninstallString: r.un,
      quietUninstallString: r.quiet,
      scope: r.scope,
      systemComponent: false
    })
  }
  return apps.sort((a, b) => a.name.localeCompare(b.name, 'fi'))
}

/** Pilkkoo UninstallString-merkkijonon suoritettavaan tiedostoon ja argumentteihin. */
export function splitCommand(cmd: string): { file: string; args: string } {
  const c = cmd.trim()
  if (c.startsWith('"')) {
    const end = c.indexOf('"', 1)
    return { file: c.slice(1, end), args: c.slice(end + 1).trim() }
  }
  const m = c.match(/^(.*?\.(exe|cmd|bat|msi))(\s+(.*))?$/i)
  if (m) return { file: m[1], args: (m[4] ?? '').trim() }
  const sp = c.indexOf(' ')
  return sp < 0 ? { file: c, args: '' } : { file: c.slice(0, sp), args: c.slice(sp + 1) }
}

export async function uninstallApp(app: InstalledApp): Promise<void> {
  let { file, args } = splitCommand(app.uninstallString)
  // MsiExec /I{GUID} avaa korjausikkunan – /X poistaa.
  if (/msiexec(\.exe)?$/i.test(file)) args = args.replace(/\/I\s*\{/i, '/X{')
  const argPart = args ? ` -ArgumentList ${psQuote(args)}` : ''
  // Start-Process käyttää ShellExecutea, joten UAC-kehote toimii.
  await runPowerShell(`Start-Process -FilePath ${psQuote(file)}${argPart} -Wait`, 60 * 60_000)
}

// ---------------------------------------------------------------- Prosessit

const SYSTEM_PROCS = new Set(
  [
    'system', 'idle', 'registry', 'smss', 'csrss', 'wininit', 'winlogon', 'services', 'lsass', 'svchost', 'fontdrvhost', 'dwm',
    'explorer', 'sihost', 'ctfmon', 'taskhostw', 'runtimebroker', 'searchhost', 'startmenuexperiencehost', 'shellexperiencehost',
    'textinputhost', 'conhost', 'dllhost', 'audiodg', 'spoolsv', 'memcompression', 'securityhealthservice', 'securityhealthsystray',
    'msmpeng', 'nissrv', 'smartscreen', 'wudfhost', 'lsaiso', 'searchindexer', 'widgets', 'widgetservice', 'applicationframehost',
    'systemsettings', 'lockapp', 'useroobebroker', 'powershell', 'pwsh', 'cmd', 'windowsterminal', 'openconsole', 'alcleaner', 'electron',
    'msedgewebview2', 'crashpad_handler', 'gamebarpresencewriter', 'phoneexperiencehost', 'mpdefendercoreservice', 'wmiprvse', 'unsecapp'
  ]
)

export async function listProcessGroups(): Promise<AppProcessGroup[]> {
  const rows = await psJson<{ n: string; id: number; p: string; d: string; ws: number; cpu: number; s: number }>(
    `Get-Process | ForEach-Object { [pscustomobject]@{ n=$_.ProcessName; id=$_.Id; p=[string]$_.Path; d=[string]$_.Description; ws=[int64]$_.WorkingSet64; cpu=[double]$_.CPU; s=$_.SessionId } }`
  )
  const winDir = (process.env.WINDIR ?? 'C:\\Windows').toLowerCase()
  const groups = new Map<string, AppProcessGroup>()
  for (const r of rows) {
    const key = r.n.toLowerCase()
    const isSystem = SYSTEM_PROCS.has(key) || r.s === 0 || !r.p || r.p.toLowerCase().startsWith(winDir) || r.id === process.pid
    let g = groups.get(key)
    if (!g) {
      g = { name: r.n, description: r.d || r.n, path: r.p, count: 0, memoryBytes: 0, cpuSeconds: 0, impact: 'low', pids: [], isSystem }
      groups.set(key, g)
    }
    g.count++
    g.memoryBytes += r.ws || 0
    g.cpuSeconds += r.cpu || 0
    g.pids.push(r.id)
    if (!g.path && r.p) g.path = r.p
    if (r.d && g.description === g.name) g.description = r.d
    g.isSystem = g.isSystem && isSystem
  }
  const mb = 1024 * 1024
  return [...groups.values()]
    .filter((g) => !g.isSystem)
    .map((g) => ({
      ...g,
      impact: (g.memoryBytes > 600 * mb || g.cpuSeconds > 600 ? 'high' : g.memoryBytes > 150 * mb || g.cpuSeconds > 60 ? 'medium' : 'low') as AppProcessGroup['impact']
    }))
    .sort((a, b) => b.memoryBytes - a.memoryBytes)
}

/** Sulkee sovelluksen: ensin siististi (ikkunan sulkeminen), sitten tarvittaessa pakolla. */
export async function closeProcesses(pids: number[], force: boolean): Promise<void> {
  const list = pids.filter((p) => p !== process.pid).join(',')
  if (!list) return
  await runPowerShell(
    `$ids=@(${list}); $ps = Get-Process -Id $ids -ErrorAction SilentlyContinue
     foreach ($p in $ps) { if ($p.MainWindowHandle -ne 0) { [void]$p.CloseMainWindow() } }
     Start-Sleep -Seconds 3
     $left = Get-Process -Id $ids -ErrorAction SilentlyContinue
     if ($left -and ${force ? '$true' : '$false'}) { $left | Stop-Process -Force -ErrorAction SilentlyContinue }
     elseif ($left) { $left | Where-Object { $_.MainWindowHandle -eq 0 } | Stop-Process -ErrorAction SilentlyContinue }`,
    60_000
  )
}

export async function launchApp(exePath: string): Promise<void> {
  await runPowerShell(`Start-Process -FilePath ${psQuote(exePath)}`, 30_000)
}

// ---------------------------------------------------------------- Käynnistysohjelmat

const SA = 'Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved'

function approvedKey(loc: StartupItem['location']): string {
  switch (loc) {
    case 'HKCU': return `HKCU:\\${SA}\\Run`
    case 'HKLM': return `HKLM:\\${SA}\\Run`
    case 'HKLM32': return `HKLM:\\${SA}\\Run32`
    case 'StartupFolder': return `HKCU:\\${SA}\\StartupFolder`
    case 'CommonStartupFolder': return `HKLM:\\${SA}\\StartupFolder`
  }
}

export async function listStartupItems(): Promise<StartupItem[]> {
  const rows = await psJson<{ name: string; cmd: string; loc: StartupItem['location']; en: boolean; pub: string; size: number }>(`
    $SA='${SA}'
    function Get-Approved($key, $name) {
      try { $v = (Get-ItemProperty -Path $key -Name $name -ErrorAction Stop).$name; if ($v -and ($v[0] -band 1)) { return $false } } catch {}
      return $true
    }
    function Get-Exe($cmd) {
      if ($cmd -match '^\\s*"([^"]+)"') { return $matches[1] }
      if ($cmd -match '^\\s*(.+?\\.exe)') { return $matches[1] }
      return $null
    }
    function Get-Info($cmd) {
      $exe = Get-Exe ([Environment]::ExpandEnvironmentVariables($cmd))
      $pub = ''; $size = 0
      if ($exe -and (Test-Path -LiteralPath $exe)) { $i = Get-Item -LiteralPath $exe; $pub = [string]$i.VersionInfo.CompanyName; $size = $i.Length }
      return @($pub, $size)
    }
    $runs = @(
      @{ k='HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'; loc='HKCU'; a="HKCU:\\$SA\\Run" },
      @{ k='HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'; loc='HKLM'; a="HKLM:\\$SA\\Run" },
      @{ k='HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Run'; loc='HKLM32'; a="HKLM:\\$SA\\Run32" }
    )
    foreach ($r in $runs) {
      $item = Get-Item -Path $r.k -ErrorAction SilentlyContinue
      if (-not $item) { continue }
      foreach ($n in $item.GetValueNames()) {
        if (-not $n) { continue }
        $cmd = [string]$item.GetValue($n); $info = Get-Info $cmd
        [pscustomobject]@{ name=$n; cmd=$cmd; loc=$r.loc; en=(Get-Approved $r.a $n); pub=$info[0]; size=$info[1] }
      }
    }
    $folders = @(
      @{ p=[Environment]::GetFolderPath('Startup'); loc='StartupFolder'; a="HKCU:\\$SA\\StartupFolder" },
      @{ p=[Environment]::GetFolderPath('CommonStartup'); loc='CommonStartupFolder'; a="HKLM:\\$SA\\StartupFolder" }
    )
    $sh = New-Object -ComObject WScript.Shell
    foreach ($f in $folders) {
      if (-not $f.p -or -not (Test-Path $f.p)) { continue }
      Get-ChildItem -LiteralPath $f.p -File | Where-Object { $_.Name -ne 'desktop.ini' } | ForEach-Object {
        $cmd = $_.FullName
        if ($_.Extension -eq '.lnk') { try { $l = $sh.CreateShortcut($_.FullName); $cmd = ('"' + $l.TargetPath + '" ' + $l.Arguments).Trim() } catch {} }
        $info = Get-Info $cmd
        [pscustomobject]@{ name=$_.Name; cmd=$cmd; loc=$f.loc; en=(Get-Approved $f.a $_.Name); pub=$info[0]; size=$info[1] }
      }
    }`)
  return rows.map((r) => ({
    id: `${r.loc}:${r.name}`,
    name: r.name.replace(/\.lnk$/i, ''),
    command: r.cmd,
    location: r.loc,
    enabled: r.en,
    publisher: r.pub || undefined,
    impact: 'unknown' as const
  }))
}

export async function setStartupEnabled(item: StartupItem, enabled: boolean): Promise<void> {
  const key = approvedKey(item.location)
  const valueName = item.location.includes('Folder') ? item.id.slice(item.id.indexOf(':') + 1) : item.name
  // Tehtävienhallinnan käyttämä muoto: 02 = käytössä, 03 + FILETIME = poistettu käytöstä.
  const bytes = enabled
    ? '[byte[]](2,0,0,0,0,0,0,0,0,0,0,0)'
    : '[byte[]](@(3,0,0,0) + [BitConverter]::GetBytes([DateTime]::Now.ToFileTime()))'
  await runPowerShell(
    `$k=${psQuote(key)}; if (-not (Test-Path $k)) { New-Item -Path $k -Force | Out-Null }
     Set-ItemProperty -Path $k -Name ${psQuote(valueName)} -Value ${bytes} -Type Binary -ErrorAction Stop`,
    30_000
  )
}

// ---------------------------------------------------------------- Ohjelmistopäivitykset (winget)

export async function hasWinget(): Promise<boolean> {
  const out = await runPowerShell(`[bool](Get-Command winget -ErrorAction SilentlyContinue)`, 20_000).catch(() => 'False')
  return out.trim() === 'True'
}

/** Jäsentää wingetin taulukkotulosteen (toimii myös lokalisoiduilla otsikoilla). */
export function parseWingetTable(text: string): SoftwareUpdate[] {
  const lines = text.split(/\r?\n/).map((l) => l.replace(/^.*\r/, ''))
  const sep = lines.findIndex((l) => /^-{10,}\s*$/.test(l.trim()))
  if (sep < 1) return []
  const header = lines[sep - 1]
  const starts: number[] = []
  for (let i = 0; i < header.length; i++) if (header[i] !== ' ' && (i === 0 || header[i - 1] === ' ')) starts.push(i)
  if (starts.length < 4) return []
  const res: SoftwareUpdate[] = []
  for (const line of lines.slice(sep + 1)) {
    if (!line.trim() || line.length < starts[3]) break
    const col = (i: number) => line.slice(starts[i], i + 1 < starts.length ? starts[i + 1] : undefined).trim()
    const u: SoftwareUpdate = { name: col(0), id: col(1), current: col(2), available: col(3), source: starts.length > 4 ? col(4) : '' }
    if (u.id && u.available) res.push(u)
  }
  return res
}

export async function listSoftwareUpdates(): Promise<SoftwareUpdate[]> {
  const out = await runPowerShell(`winget upgrade --source winget --disable-interactivity | Out-String -Width 400`, 180_000)
  return parseWingetTable(out)
}

export async function installSoftwareUpdate(id: string): Promise<string> {
  if (!/^[\w.\-+]+$/.test(id)) throw new Error('Virheellinen paketin tunnus')
  const out = await runPowerShell(
    `winget upgrade --id ${psQuote(id)} --exact --source winget --silent --accept-package-agreements --disable-interactivity | Out-String -Width 400`,
    30 * 60_000
  )
  return out.split(/\r?\n/).filter((l) => l.trim() && !/^[\s\-\\|/]+$/.test(l)).slice(-3).join('\n')
}

// ---------------------------------------------------------------- Ajurit

export async function listDrivers(): Promise<DriverInfo[]> {
  const rows = await psJson<{ n: string; m: string; v: string; d: string; c: string; s: boolean }>(
    `Get-CimInstance Win32_PnPSignedDriver | Where-Object { $_.DeviceName -and $_.DriverVersion } | ForEach-Object {
       [pscustomobject]@{ n=[string]$_.DeviceName; m=[string]$_.Manufacturer; v=[string]$_.DriverVersion;
         d=$(if ($_.DriverDate) { $_.DriverDate.ToString('yyyy-MM-dd') } else { '' }); c=[string]$_.DeviceClass; s=[bool]$_.IsSigned } }`,
    120_000
  )
  const now = Date.now()
  const seen = new Set<string>()
  return rows
    .filter((r) => {
      const k = `${r.n}|${r.v}`
      return seen.has(k) ? false : (seen.add(k), true)
    })
    .map((r) => ({
      deviceName: r.n,
      manufacturer: r.m,
      driverVersion: r.v,
      driverDate: r.d,
      deviceClass: r.c,
      isSigned: r.s,
      ageYears: r.d ? Math.round(((now - Date.parse(r.d)) / (365.25 * 864e5)) * 10) / 10 : 0
    }))
    .sort((a, b) => b.ageYears - a.ageYears)
}

// ---------------------------------------------------------------- Roskakorin pikavalikko

const RB_SHELL = 'HKCU:\\Software\\Classes\\CLSID\\{645FF040-5081-101B-9F08-00AA002F954E}\\shell'

export async function setRecycleBinMenu(enabled: boolean, exePath: string, extraArgs: string[]): Promise<void> {
  if (!enabled) {
    await runPowerShell(`Remove-Item -Path ${psQuote(RB_SHELL + '\\ALCleanerEmpty')} -Recurse -Force -ErrorAction SilentlyContinue`)
    return
  }
  const args = [...extraArgs.map((a) => `"${a}"`), '--empty-recycle-bin'].join(' ')
  const cmd = `"${exePath}" ${args}`
  await runPowerShell(`
    $k=${psQuote(RB_SHELL + '\\ALCleanerEmpty')}
    New-Item -Path "$k\\command" -Force | Out-Null
    Set-ItemProperty -Path $k -Name '(default)' -Value 'Tyhjennä roskakori ALCleanerilla'
    Set-ItemProperty -Path $k -Name 'Icon' -Value ${psQuote(exePath)}
    Set-ItemProperty -Path "$k\\command" -Name '(default)' -Value ${psQuote(cmd)}`)
}

export const homeDir = os.homedir()
export const userName = path.basename(os.homedir())
