// Jaetut tyypit main-prosessin, preloadin ja käyttöliittymän välillä.

export type ThemeMode = 'light' | 'dark' | 'auto'

export interface Settings {
  theme: ThemeMode
  recycleBinContextMenu: boolean
  schedule: {
    cleanOnStartup: boolean
    intervalHours: number // 0 = pois päältä
    lastAutoClean?: string
  }
  cleaner: {
    enabledItems: Record<string, boolean>
  }
  performance: {
    ignored: string[]
    sleeping: SleepingApp[]
  }
}

export interface SleepingApp {
  name: string
  path: string
  closedAt: string
}

// ---------- Puhdistus ----------

export type CleanGroup = 'browsers' | 'windows' | 'system' | 'apps' | 'multimedia'

export interface CleanItemDef {
  id: string
  group: CleanGroup
  groupLabel: string
  label: string
  description: string
  defaultOn: boolean
  needsAdmin?: boolean
  /** Ei poisteta automaattisesti, vaatii erillisen valinnan (esim. evästeet). */
  sensitive?: boolean
}

export type CleanStatus = 'ok' | 'partial' | 'failed' | 'empty'

export interface CleanItemResult {
  id: string
  label: string
  group: CleanGroup
  groupLabel: string
  files: number
  bytes: number
  failedFiles?: number
  status?: CleanStatus
  error?: string
}

export interface CleanReport {
  mode: 'analyze' | 'clean'
  items: CleanItemResult[]
  totalBytes: number
  totalFiles: number
  failedFiles: number
  durationMs: number
}

// ---------- Health Check ----------

export interface DiskInfo {
  drive: string
  label: string
  totalBytes: number
  freeBytes: number
}

export interface HealthReport {
  junkBytes: number
  junkFiles: number
  startupEnabled: number
  startupTotal: number
  activeHeavyApps: number
  disks: DiskInfo[]
  ramTotal: number
  ramFree: number
  uptimeHours: number
  osName: string
  score: number
  issues: HealthIssue[]
  junk: CleanReport
}

export interface HealthIssue {
  id: string
  severity: 'low' | 'medium' | 'high'
  title: string
  detail: string
  action?: 'clean' | 'startup' | 'performance' | 'updates' | 'drivers'
}

// ---------- Ohjelmat ----------

export interface InstalledApp {
  id: string
  name: string
  publisher: string
  version: string
  installDate: string
  sizeBytes: number
  uninstallString: string
  quietUninstallString: string
  scope: 'machine' | 'user'
  systemComponent: boolean
}

// ---------- Kaksoiskappaleet / pilvi ----------

export interface DuplicateFile {
  path: string
  size: number
  modified: string
}

export interface DuplicateGroup {
  hash: string
  size: number
  files: DuplicateFile[]
}

export interface DuplicateOptions {
  roots: string[]
  minSizeBytes: number
  extensions?: string[]
  includeHidden: boolean
}

export interface DuplicateResult {
  groups: DuplicateGroup[]
  scannedFiles: number
  wastedBytes: number
  durationMs: number
}

export interface CloudFolder {
  provider: string
  path: string
  exists: boolean
  sizeBytes?: number
  files?: number
}

export interface LargeFile {
  path: string
  size: number
  modified: string
}

// ---------- Suorituskyky ----------

export interface AppProcessGroup {
  name: string
  description: string
  path: string
  count: number
  memoryBytes: number
  cpuSeconds: number
  impact: 'low' | 'medium' | 'high'
  pids: number[]
  isSystem: boolean
}

// ---------- Käynnistys ----------

export interface StartupItem {
  id: string
  name: string
  command: string
  location: 'HKCU' | 'HKLM' | 'HKLM32' | 'StartupFolder' | 'CommonStartupFolder'
  enabled: boolean
  publisher?: string
  impact: 'low' | 'medium' | 'high' | 'unknown'
}

// ---------- Päivitykset ----------

export interface SoftwareUpdate {
  name: string
  id: string
  current: string
  available: string
  source: string
}

export interface DriverInfo {
  deviceName: string
  manufacturer: string
  driverVersion: string
  driverDate: string
  deviceClass: string
  ageYears: number
  isSigned: boolean
}

