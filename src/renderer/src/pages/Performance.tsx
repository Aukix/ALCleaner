import { useEffect, useState } from 'react'
import { AppWindow, BellOff, Info, Moon, MoreHorizontal, Play, RefreshCw, Sun, Undo2, X } from 'lucide-react'
import type { AppProcessGroup } from '@shared/types'
import { useApp } from '../context'
import { AppIcon, Busy, Impact } from '../components/ui'
import { fmtBytes, fmtDate } from '../lib/format'

export default function Performance() {
  const { settings, updateSettings, setPerfCount, confirm, toast } = useApp()
  const [tab, setTab] = useState<'active' | 'sleeping' | 'ignored'>('active')
  const [procs, setProcs] = useState<AppProcessGroup[] | null>(null)
  const [menu, setMenu] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const { ignored, sleeping } = settings.performance

  const load = async () => {
    setProcs(null)
    const l = await window.api.perf.list()
    setProcs(l)
    setPerfCount(l.filter((p) => p.impact !== 'low' && !settings.performance.ignored.includes(p.name)).length)
  }
  useEffect(() => {
    void load()
    const close = () => setMenu(null)
    window.addEventListener('click', close)
    return () => window.removeEventListener('click', close)
  }, [])

  const active = (procs ?? []).filter((p) => !ignored.includes(p.name))
  const ignoredProcs = (procs ?? []).filter((p) => ignored.includes(p.name))

  const sleep = async (list: AppProcessGroup[]) => {
    const ok = await confirm({
      title: list.length === 1 ? `Laitetaanko ${list[0].description} lepotilaan?` : `Laitetaanko ${list.length} sovellusta lepotilaan?`,
      text: 'Sovellukset suljetaan siististi. Tallenna keskeneräiset työt ensin. Voit herättää sovelluksen myöhemmin Levossa olevat -välilehdeltä.',
      ok: 'Laita lepotilaan'
    })
    if (!ok) return
    setBusy(list.length === 1 ? list[0].name : '*')
    await window.api.perf.close(list.flatMap((p) => p.pids), false)
    const now = new Date().toISOString()
    const add = list.filter((p) => p.path).map((p) => ({ name: p.description || p.name, path: p.path, closedAt: now }))
    const rest = sleeping.filter((s) => !add.some((a) => a.path === s.path))
    await updateSettings({ performance: { ignored, sleeping: [...add, ...rest].slice(0, 100) } })
    toast(list.length === 1 ? `${list[0].description} laitettu lepotilaan` : `${list.length} sovellusta laitettu lepotilaan`)
    setBusy(null)
    void load()
  }

  const ignore = async (name: string, on: boolean) => {
    const next = on ? [...ignored, name] : ignored.filter((n) => n !== name)
    await updateSettings({ performance: { ignored: next, sleeping } })
  }

  const wake = async (path: string) => {
    await window.api.perf.launch(path)
    await updateSettings({ performance: { ignored, sleeping: sleeping.filter((s) => s.path !== path) } })
    toast('Sovellus käynnistetty')
  }

  const sleepable = active.filter((p) => p.impact !== 'low')

  return (
    <div className="page">
      <div className="row-gap" style={{ marginBottom: 12 }}>
        <b>Suorituskyvyn optimoija</b>
        <Info size={15} className="faint" />
        <span className="spacer" style={{ flex: 1 }} />
        <button className="btn ghost sm" onClick={load}><RefreshCw size={14} /> Päivitä</button>
      </div>
      <div className="tabs">
        <button className={`tab${tab === 'active' ? ' active' : ''}`} onClick={() => setTab('active')}><Sun size={16} /> Aktiiviset sovellukset ({active.length})</button>
        <button className={`tab${tab === 'sleeping' ? ' active' : ''}`} onClick={() => setTab('sleeping')}><Moon size={16} /> Levossa olevat sovellukset ({sleeping.length})</button>
        <button className={`tab${tab === 'ignored' ? ' active' : ''}`} onClick={() => setTab('ignored')}><BellOff size={16} /> Ohitettavat sovellukset ({ignored.length})</button>
      </div>

      {tab === 'active' && (
        !procs ? <Busy label="Luetaan käynnissä olevia sovelluksia…" /> : (
          <>
            <div className="row-gap" style={{ alignItems: 'flex-end' }}>
              <div style={{ flex: 1 }}>
                <h2 style={{ margin: 0, fontSize: 22 }}>Laita <span style={{ color: 'var(--orange)' }}>{sleepable.length} sovellusta</span> lepotilaan</h2>
                <p className="muted" style={{ margin: '6px 0 0' }}>Paranna PC:n suorituskykyä laittamalla vähemmän tärkeät sovellukset lepotilaan.</p>
              </div>
              {sleepable.length > 1 && <button className="btn warn" disabled={!!busy} onClick={() => sleep(sleepable)}>Laita kaikki lepotilaan</button>}
            </div>


            <table className="table" style={{ marginTop: 16 }}>
              <thead><tr><th>Kaikki aktiiviset sovellukset</th><th>Muisti</th><th>Vaikutus PC:n suorituskykyyn</th><th /></tr></thead>
              <tbody>
                {active.map((p) => (
                  <tr className="row" key={p.name}>
                    <td>
                      <div className="cell-flex">
                        <AppIcon path={p.path} fallback={AppWindow} />
                        <div>
                          <div className="name">{p.description}</div>
                          <div className="sub">{p.name}.exe{p.count > 1 ? ` · ${p.count} prosessia` : ''}</div>
                        </div>
                      </div>
                    </td>
                    <td className="muted">{fmtBytes(p.memoryBytes)}</td>
                    <td><Impact level={p.impact} /></td>
                    <td style={{ textAlign: 'right', position: 'relative', whiteSpace: 'nowrap' }}>
                      <button className="btn warn sm" disabled={!!busy} onClick={() => sleep([p])}>{busy === p.name ? 'Suljetaan…' : 'Laita lepotilaan'}</button>{' '}
                      <button className="icon-btn" onClick={(e) => (e.stopPropagation(), setMenu(menu === p.name ? null : p.name))}><MoreHorizontal size={16} /></button>
                      {menu === p.name && (
                        <div className="menu" onClick={(e) => e.stopPropagation()}>
                          <button onClick={() => (setMenu(null), ignore(p.name, true))}><BellOff size={15} /> Ohita tämä sovellus</button>
                          {p.path && <button onClick={() => (setMenu(null), window.api.sys.showItem(p.path))}><AppWindow size={15} /> Näytä tiedoston sijainti</button>}
                          <button onClick={async () => {
                            setMenu(null)
                            if (await confirm({ title: 'Pakota sulkeminen?', text: 'Sovellus lopetetaan heti. Tallentamattomat tiedot menetetään.', ok: 'Pakota', danger: true })) {
                              await window.api.perf.close(p.pids, true)
                              void load()
                            }
                          }}><X size={15} /> Pakota sulkeminen</button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )
      )}

      {tab === 'sleeping' && (
        sleeping.length === 0 ? <p className="muted">Ei levossa olevia sovelluksia.</p> : (
          <table className="table">
            <thead><tr><th>Sovellus</th><th>Lepotilassa alkaen</th><th /></tr></thead>
            <tbody>
              {sleeping.map((s) => (
                <tr className="row" key={s.path}>
                  <td><div className="cell-flex"><AppIcon path={s.path} fallback={AppWindow} /><div><div className="name">{s.name}</div><div className="sub">{s.path}</div></div></div></td>
                  <td className="muted">{fmtDate(s.closedAt)}</td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button className="btn sm" onClick={() => wake(s.path)}><Play size={13} /> Herätä</button>{' '}
                    <button className="btn ghost sm" onClick={() => updateSettings({ performance: { ignored, sleeping: sleeping.filter((x) => x.path !== s.path) } })}>Poista listalta</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      )}

      {tab === 'ignored' && (
        ignored.length === 0 ? <p className="muted">Ohitettavia sovelluksia ei ole. Ohitettuja sovelluksia ei ehdoteta lepotilaan.</p> : (
          <table className="table">
            <thead><tr><th>Sovellus</th><th /></tr></thead>
            <tbody>
              {ignored.map((n) => {
                const p = ignoredProcs.find((x) => x.name === n)
                return (
                  <tr className="row" key={n}>
                    <td><div className="cell-flex"><AppIcon path={p?.path} fallback={AppWindow} /><div className="name">{p?.description ?? n}</div></div></td>
                    <td style={{ textAlign: 'right' }}><button className="btn ghost sm" onClick={() => ignore(n, false)}><Undo2 size={13} /> Palauta</button></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )
      )}
    </div>
  )
}
