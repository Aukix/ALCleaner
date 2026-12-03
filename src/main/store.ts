import { app } from 'electron'
import fs from 'fs'
import path from 'path'
import type { Settings } from '@shared/types'

const defaults: Settings = {
  theme: 'auto',
  recycleBinContextMenu: false,
  schedule: { cleanOnStartup: false, intervalHours: 0 },
  cleaner: { enabledItems: {} },
  performance: { ignored: [], sleeping: [] }
}

const dir = () => app.getPath('userData')
const settingsFile = () => path.join(dir(), 'settings.json')

let cache: Settings | null = null

export function getSettings(): Settings {
  if (cache) return cache
  let loaded: Partial<Settings> = {}
  try {
    loaded = JSON.parse(fs.readFileSync(settingsFile(), 'utf8'))
  } catch {
    /* ensimmäinen käynnistys */
  }
  cache = {
    theme: loaded.theme ?? defaults.theme,
    recycleBinContextMenu: loaded.recycleBinContextMenu ?? defaults.recycleBinContextMenu,
    schedule: { ...defaults.schedule, ...loaded.schedule },
    cleaner: { ...defaults.cleaner, ...loaded.cleaner },
    performance: { ...defaults.performance, ...loaded.performance }
  }
  return cache
}

export function saveSettings(patch: Partial<Settings>): Settings {
  const cur = getSettings()
  cache = {
    ...cur,
    ...patch,
    schedule: { ...cur.schedule, ...patch.schedule },
    cleaner: { ...cur.cleaner, ...patch.cleaner },
    performance: { ...cur.performance, ...patch.performance }
  }
  fs.mkdirSync(dir(), { recursive: true })
  fs.writeFileSync(settingsFile(), JSON.stringify(cache, null, 2), 'utf8')
  return cache
}
