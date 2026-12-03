import { useCallback, useEffect, useState, type ComponentType } from 'react'
import { CheckCircle2 } from 'lucide-react'
import type { Settings } from '@shared/types'
import type { SysInfo } from '../../preload'
import { ConfirmOpts, Ctx, PageId } from './context'
import { Sidebar } from './components/Sidebar'
import { Logo, Spinner } from './components/ui'
import HealthCheck from './pages/HealthCheck'
import CustomClean from './pages/CustomClean'
import Uninstall from './pages/Uninstall'
import Duplicates from './pages/Duplicates'
import CloudClean from './pages/CloudClean'
import Performance from './pages/Performance'
import Startup from './pages/Startup'
import SoftwareUpdater from './pages/SoftwareUpdater'
import DriverUpdater from './pages/DriverUpdater'
import SettingsPage from './pages/Settings'
import Help from './pages/Help'
import { fmtBytes } from './lib/format'

const PAGES: Record<PageId, ComponentType> = {
  health: HealthCheck,
  clean: CustomClean,
  uninstall: Uninstall,
  duplicates: Duplicates,
  cloud: CloudClean,
  performance: Performance,
  startup: Startup,
  software: SoftwareUpdater,
  drivers: DriverUpdater,
  settings: SettingsPage,
  help: Help
}

function useResolvedTheme(theme: Settings['theme'] | undefined) {
  const [dark, setDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const fn = () => setDark(mq.matches)
    mq.addEventListener('change', fn)
    return () => mq.removeEventListener('change', fn)
  }, [])
  return theme === 'auto' || !theme ? (dark ? 'dark' : 'light') : theme
}

export default function App() {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [sys, setSys] = useState<SysInfo | null>(null)
  const [page, setPage] = useState<PageId>('health')
  const [settingsTab, setSettingsTab] = useState<string | undefined>()
  const [collapsed, setCollapsed] = useState(false)
  const [toastMsg, setToastMsg] = useState<string | null>(null)
  const [confirmState, setConfirmState] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null)
  const [perfCount, setPerfCount] = useState(0)
  const theme = useResolvedTheme(settings?.theme)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  useEffect(() => {
    window.api.settings.get().then(setSettings)
    window.api.sys.info().then(setSys)
    window.api.perf.list().then((l) => setPerfCount(l.filter((p) => p.impact !== 'low').length)).catch(() => undefined)
    return window.api.clean.onAuto((r) => toast(`Automaattinen puhdistus vapautti ${fmtBytes(r.totalBytes)}.`))
  }, [])

  const toast = useCallback((msg: string) => {
    setToastMsg(msg)
    window.setTimeout(() => setToastMsg((m) => (m === msg ? null : m)), 4500)
  }, [])

  if (!settings) {
    return (
      <div className="busy-center" style={{ height: '100%' }}>
        <Spinner />
      </div>
    )
  }

  const PageComp = PAGES[page]

  return (
    <Ctx.Provider
      value={{
        settings,
        setSettingsLocal: setSettings,
        updateSettings: async (patch) => setSettings(await window.api.settings.save(patch)),
        sys,
        page,
        go: (p, opts) => {
          setSettingsTab(opts?.settingsTab)
          setPage(p)
        },
        settingsTab,
        toast,
        confirm: (o) => new Promise((resolve) => setConfirmState({ ...o, resolve })),
        perfCount,
        setPerfCount
      }}
    >
      <div className={`app${collapsed ? ' collapsed' : ''}`}>
        <div className="titlebar">
          <Logo />
          ALCleaner
          {sys?.isAdmin && <span className="admin-tag">Järjestelmänvalvoja</span>}
        </div>
        <Sidebar onToggle={() => setCollapsed(!collapsed)} />
        <main className="main">
          <PageComp key={page} />
        </main>
      </div>

      {confirmState && (
        <div className="modal-back" onClick={() => (confirmState.resolve(false), setConfirmState(null))}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>{confirmState.title}</h3>
            <p>{confirmState.text}</p>
            <div className="actions">
              <button className="btn ghost" onClick={() => (confirmState.resolve(false), setConfirmState(null))}>
                Peruuta
              </button>
              <button className={`btn${confirmState.danger ? ' danger' : ''}`} autoFocus onClick={() => (confirmState.resolve(true), setConfirmState(null))}>
                {confirmState.ok ?? 'Jatka'}
              </button>
            </div>
          </div>
        </div>
      )}
      {toastMsg && (
        <div className="toast">
          <CheckCircle2 size={18} className="status-ok" /> {toastMsg}
        </div>
      )}
    </Ctx.Provider>
  )
}
