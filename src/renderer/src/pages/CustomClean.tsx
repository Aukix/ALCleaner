import { useEffect, useMemo, useState } from 'react'
import { AppWindow, ChevronDown, ChevronUp, Film, Globe, Info, Monitor, Search, ShieldAlert, Sparkles, type LucideIcon } from 'lucide-react'
import type { CleanGroup, CleanItemDef, CleanReport } from '@shared/types'
import { useApp } from '../context'
import { Busy, Illustration, Notice, StatusIcon } from '../components/ui'
import { fmtBytes, fmtNum } from '../lib/format'

const GROUP_ICON: Record<CleanGroup, LucideIcon> = {
  browsers: Globe,
  windows: Monitor,
  system: ShieldAlert,
  apps: AppWindow,
  multimedia: Film
}
const GROUP_ORDER: CleanGroup[] = ['browsers', 'windows', 'system', 'apps', 'multimedia']

export default function CustomClean() {
  const { settings, updateSettings, sys, confirm, toast } = useApp()
  const [defs, setDefs] = useState<CleanItemDef[]>([])
  const [checked, setChecked] = useState<Record<string, boolean>>({})
  const [busy, setBusy] = useState<null | 'analyze' | 'clean'>(null)
  const [progress, setProgress] = useState({ label: '', value: 0 })
  const [report, setReport] = useState<CleanReport | null>(null)
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})

  useEffect(() => {
    window.api.clean.items().then((d) => {
      setDefs(d)
      const saved = settings.cleaner.enabledItems
      setChecked(Object.fromEntries(d.map((x) => [x.id, x.id in saved ? saved[x.id] : x.defaultOn])))
    })
    return window.api.clean.onProgress((p) => setProgress({ label: p.label, value: p.total ? p.done / p.total : 0 }))
  }, [])

  const toggle = (id: string, v: boolean) => {
    const next = { ...checked, [id]: v }
    setChecked(next)
    void updateSettings({ cleaner: { enabledItems: next } })
  }
  const selected = defs.filter((d) => checked[d.id]).map((d) => d.id)

  const analyze = async () => {
    setBusy('analyze')
    setReport(await window.api.clean.analyze(selected))
    setBusy(null)
  }
  const clean = async () => {
    const ok = await confirm({
      title: 'Suoritetaanko puhdistus?',
      text: 'Valitut tiedostot poistetaan pysyvästi (ei roskakoriin). Sulje selaimet ennen puhdistusta, jotta niiden välimuistit voidaan poistaa.',
      ok: 'Puhdista'
    })
    if (!ok) return
    setBusy('clean')
    const r = await window.api.clean.run(selected)
    setReport(r)
    setBusy(null)
    toast(`Vapautit ${fmtBytes(r.totalBytes)}`)
  }

  const grouped = useMemo(() => {
    if (!report) return []
    return GROUP_ORDER.map((g) => {
      const items = report.items.filter((i) => i.group === g)
      const files = items.reduce((a, i) => a + i.files, 0)
      const bytes = items.reduce((a, i) => a + i.bytes, 0)
      const failed = items.reduce((a, i) => a + (i.failedFiles ?? 0), 0)
      const anyFailed = items.some((i) => i.status === 'failed')
      const status = anyFailed && files === 0 ? 'failed' : failed > 0 || anyFailed ? 'partial' : 'ok'
      return { group: g, label: items[0]?.groupLabel ?? g, items, files, bytes, failed, status: status as 'ok' | 'partial' | 'failed' }
    }).filter((g) => g.items.length)
  }, [report])

  const needsAdminSelected = defs.some((d) => checked[d.id] && d.needsAdmin)

  return (
    <div className="page" style={{ display: 'flex', flexDirection: 'column' }}>
      <div className="clean-layout" style={{ flex: 1 }}>
        <div className="clean-tree">
          <h1 className="page-title" style={{ fontSize: 19 }}>Mukautettu puhdistus</h1>
          <p className="page-desc small">Valitse puhdistettavat kohteet.</p>
          {GROUP_ORDER.map((g) => {
            const items = defs.filter((d) => d.group === g)
            if (!items.length) return null
            const Icon = GROUP_ICON[g]
            const all = items.every((i) => checked[i.id])
            return (
              <div className="tree-group" key={g}>
                <label className="tree-group-title check" style={{ padding: '4px 6px' }}>
                  <input type="checkbox" checked={all} onChange={(e) => {
                    const next = { ...checked }
                    items.forEach((i) => (next[i.id] = e.target.checked))
                    setChecked(next)
                    void updateSettings({ cleaner: { enabledItems: next } })
                  }} />
                  <Icon size={16} /> {items[0].groupLabel}
                </label>
                {items.map((d) => (
                  <label className="check" key={d.id} title={d.description} style={{ marginLeft: 16 }}>
                    <input type="checkbox" checked={!!checked[d.id]} onChange={(e) => toggle(d.id, e.target.checked)} />
                    <span>
                      {d.label}
                      {d.needsAdmin && <span className="tag">Admin</span>}
                      {d.sensitive && <span className="tag" style={{ background: 'rgba(242,136,74,.15)', color: 'var(--orange)' }}>Yksityisyys</span>}
                    </span>
                  </label>
                ))}
              </div>
            )
          })}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
          {busy ? (
            <Busy label={busy === 'clean' ? `Puhdistetaan: ${progress.label}` : `Analysoidaan: ${progress.label}`} value={progress.value} />
          ) : !report ? (
            <div className="hero" style={{ paddingTop: 10 }}>
              <Illustration icon={Sparkles} tone="blue" size={290} />
              <h2>Valmiina puhdistamaan</h2>
              <p>Analysoi ensin, niin näet paljonko tilaa voidaan vapauttaa. Evästeitä, salasanoja tai selainhistoriaa ei poisteta.</p>
              <div className="row-gap">
                <button className="btn ghost lg" onClick={analyze} disabled={!selected.length}><Search size={16} /> Analysoi</button>
                <button className="btn lg" onClick={clean} disabled={!selected.length}>Suorita puhdistus</button>
              </div>
            </div>
          ) : (
            <>
              <div className="result-head" style={{ margin: '-26px 0 0', borderRadius: 0 }}>
                <h2 style={{ marginTop: 0 }}>
                  {report.mode === 'clean' ? `Vapautit ${fmtBytes(report.totalBytes)}` : `${fmtBytes(report.totalBytes)} voidaan poistaa`}
                </h2>
                <p>
                  {report.mode === 'clean'
                    ? report.failedFiles > 0 || grouped.some((g) => g.status !== 'ok')
                      ? 'Joitain kohteita ei voitu puhdistaa. Viimeistele puhdistus tarkistamalla uudelleen.'
                      : `Puhdistettiin ${fmtNum(report.totalFiles)} tiedostoa.`
                    : `${fmtNum(report.totalFiles)} tiedostoa löydettiin ${(report.durationMs / 1000).toFixed(1)} sekunnissa.`}
                </p>
                <div className="row-gap" style={{ justifyContent: 'center', marginTop: 16 }}>
                  <button className="btn ghost" onClick={analyze}><Search size={15} /> {report.mode === 'clean' ? 'Tarkista uudelleen' : 'Analysoi uudelleen'}</button>
                  {report.mode === 'analyze' && report.totalBytes > 0 && <button className="btn" onClick={clean}>Suorita puhdistus</button>}
                </div>
              </div>
              {needsAdminSelected && !sys?.isAdmin && (
                <div style={{ marginTop: 14 }}>
                  <Notice kind="warn">
                    Osa valituista kohteista vaatii järjestelmänvalvojan oikeudet.{' '}
                    <button className="link" onClick={() => window.api.sys.relaunchAdmin()}>Käynnistä uudelleen järjestelmänvalvojana</button>
                  </Notice>
                </div>
              )}
              <div style={{ overflow: 'auto', flex: 1, marginTop: 6 }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th style={{ width: 40 }} />
                      <th>Nimi</th>
                      <th className="num">Kohteiden määrä</th>
                      <th className="num">Koko</th>
                      <th />
                      <th style={{ width: 40 }} />
                    </tr>
                  </thead>
                  <tbody>
                    {grouped.map((g) => {
                      const Icon = GROUP_ICON[g.group]
                      return [
                        <tr className="row" key={g.group} style={{ cursor: 'pointer' }} onClick={() => setExpanded({ ...expanded, [g.group]: !expanded[g.group] })}>
                          <td><StatusIcon status={report.mode === 'clean' ? g.status : 'ok'} /></td>
                          <td className="name"><span className="cell-flex"><Icon size={18} className="muted" /> {g.label}</span></td>
                          <td className="num">{fmtNum(g.files)}</td>
                          <td className="num">{fmtBytes(g.bytes)}</td>
                          <td>
                            {report.mode === 'clean' && g.status !== 'ok' && (
                              <span className={g.status === 'failed' ? 'status-bad' : 'status-warn'} title="Tiedostot olivat käytössä tai vaativat järjestelmänvalvojan oikeudet">
                                Puhdistaminen ei onnistu <Info size={13} style={{ verticalAlign: -2 }} />
                              </span>
                            )}
                          </td>
                          <td><span className="expander">{expanded[g.group] ? <ChevronUp size={18} /> : <ChevronDown size={18} />}</span></td>
                        </tr>,
                        ...(expanded[g.group]
                          ? g.items.map((i) => (
                              <tr key={i.id}>
                                <td />
                                <td style={{ paddingLeft: 40 }} className="muted">
                                  {i.label}
                                  {i.error && <div className="sub status-bad">{i.error}</div>}
                                  {!!i.failedFiles && <div className="sub status-warn">{fmtNum(i.failedFiles)} tiedostoa lukittuna tai ilman oikeuksia</div>}
                                </td>
                                <td className="num muted">{fmtNum(i.files)}</td>
                                <td className="num muted">{fmtBytes(i.bytes)}</td>
                                <td colSpan={2} />
                              </tr>
                            ))
                          : [])
                      ]
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
