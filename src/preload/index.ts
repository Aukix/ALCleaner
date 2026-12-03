import { contextBridge, ipcRenderer } from 'electron'
import type {
  AppProcessGroup, CleanItemDef, CleanReport, CloudFolder, DiskInfo, DriverInfo,
  DuplicateOptions, DuplicateResult, HealthReport, InstalledApp, Settings, SoftwareUpdate, StartupItem
} from '@shared/types'

const inv = <T>(ch: string, ...args: unknown[]) => ipcRenderer.invoke(ch, ...args) as Promise<T>

function listen<T>(channel: string, cb: (v: T) => void): () => void {
  const fn = (_e: unknown, v: T) => cb(v)
  ipcRenderer.on(channel, fn)
  return () => ipcRenderer.removeListener(channel, fn)
}

export interface SysInfo {
  isAdmin: boolean
  osName: string
  version: string
  ramTotal: number
  ramFree: number
  cpu: string
  cores: number
  uptimeHours: number
}

export interface CloudScan {
  folder: CloudFolder
  localBytes: number
  onlineOnlyBytes: number
  localFiles: number
  onlineOnlyFiles: number
  largest: { path: string; size: number; modified: string; onlineOnly: boolean }[]
  duplicates: DuplicateResult['groups']
}

const api = {
  settings: {
    get: () => inv<Settings>('settings:get'),
    save: (patch: Partial<Settings>) => inv<Settings>('settings:save', patch)
  },
  sys: {
    info: () => inv<SysInfo>('sys:info'),
    disks: () => inv<DiskInfo[]>('sys:disks'),
    relaunchAdmin: () => inv<void>('sys:relaunchAdmin'),
    openPath: (p: string) => inv<string>('sys:openPath', p),
    showItem: (p: string) => inv<void>('sys:showItem', p),
    openExternal: (url: string) => inv<void>('sys:openExternal', url),
    run: (cmd: 'devmgmt' | 'windowsupdate' | 'optionalupdates' | 'storage' | 'apps') => inv<void>('sys:run', cmd),
    icon: (p: string) => inv<string | null>('sys:icon', p),
    pickFolder: () => inv<string[]>('sys:pickFolder'),
    trash: (paths: string[]) => inv<number>('sys:trash', paths)
  },
  clean: {
    items: () => inv<CleanItemDef[]>('clean:items'),
    analyze: (ids: string[]) => inv<CleanReport>('clean:analyze', ids),
    run: (ids: string[]) => inv<CleanReport>('clean:run', ids),
    onProgress: (cb: (p: { label: string; done: number; total: number }) => void) => listen('clean:progress', cb),
    onAuto: (cb: (r: CleanReport) => void) => listen('clean:auto', cb)
  },
  health: {
    run: () => inv<HealthReport>('health:run')
  },
  apps: {
    list: () => inv<InstalledApp[]>('apps:list'),
    uninstall: (a: InstalledApp) => inv<void>('apps:uninstall', a)
  },
  files: {
    defaultRoots: () => inv<string[]>('files:defaultRoots'),
    duplicates: (o: DuplicateOptions) => inv<DuplicateResult>('files:duplicates', o),
    cancel: () => inv<void>('files:cancel'),
    onProgress: (cb: (p: { phase: string; done: number; total: number }) => void) => listen('files:progress', cb)
  },
  cloud: {
    detect: () => inv<CloudFolder[]>('cloud:detect'),
    scan: (f: CloudFolder) => inv<CloudScan>('cloud:scan', f),
    freeUp: (paths: string[]) => inv<number>('cloud:freeUp', paths)
  },
  perf: {
    list: () => inv<AppProcessGroup[]>('perf:list'),
    close: (pids: number[], force: boolean) => inv<void>('perf:close', pids, force),
    launch: (p: string) => inv<void>('perf:launch', p)
  },
  startup: {
    list: () => inv<StartupItem[]>('startup:list'),
    set: (item: StartupItem, enabled: boolean) => inv<void>('startup:set', item, enabled)
  },
  updates: {
    hasWinget: () => inv<boolean>('updates:hasWinget'),
    list: () => inv<SoftwareUpdate[]>('updates:list'),
    install: (id: string) => inv<string>('updates:install', id)
  },
  drivers: {
    list: () => inv<DriverInfo[]>('drivers:list')
  }
}

export type Api = typeof api

contextBridge.exposeInMainWorld('api', api)
