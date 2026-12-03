import React, { createContext, useContext } from 'react'
import type { Settings } from '@shared/types'
import type { SysInfo } from '../../preload'

export type PageId =
  | 'health'
  | 'clean'
  | 'uninstall'
  | 'duplicates'
  | 'cloud'
  | 'performance'
  | 'startup'
  | 'software'
  | 'drivers'
  | 'settings'
  | 'help'

export interface ConfirmOpts {
  title: string
  text: React.ReactNode
  ok?: string
  danger?: boolean
}

export interface AppCtx {
  settings: Settings
  updateSettings: (patch: Partial<Settings>) => Promise<void>
  setSettingsLocal: (s: Settings) => void
  sys: SysInfo | null
  page: PageId
  go: (p: PageId, opts?: { settingsTab?: string }) => void
  settingsTab?: string
  toast: (msg: string) => void
  confirm: (o: ConfirmOpts) => Promise<boolean>
  perfCount: number
  setPerfCount: (n: number) => void
}

export const Ctx = createContext<AppCtx>(null as unknown as AppCtx)
export const useApp = () => useContext(Ctx)
