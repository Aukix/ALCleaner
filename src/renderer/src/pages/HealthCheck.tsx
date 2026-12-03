import { useEffect, useState } from 'react'
import { AlertTriangle, ArrowRight, BrushCleaning, CheckCircle2, Gauge, HardDrive, HeartPulse, MemoryStick, MonitorCog, RefreshCw } from 'lucide-react'
import type { CleanReport, HealthReport } from '@shared/types'
import { PageId, useApp } from '../context'
import { Busy, Illustration } from '../components/ui'
import { fmtBytes } from '../lib/format'

function ScoreRing({ score }: { score: number }) {
  const r = 52
  const c = 2 * Math.PI * r
  const color = score >= 80 ? 'var(--ok)' : score >= 55 ? 'var(--warn)' : 'var(--danger)'
  return (
    <svg width="132" height="132" viewBox="0 0 132 132">
      <circle cx="66" cy="66" r={r} fill="none" stroke="var(--bg-hover)" strokeWidth="11" />
      <circle cx="66" cy="66" r={r} fill="none" stroke={color} strokeWidth="11" strokeLinecap="round"
        strokeDasharray={`${(score / 100) * c} ${c}`} transform="rotate(-90 66 66)" style={{ transition: 'stroke-dasharray .6s' }} />
      <text x="66" y="62" textAnchor="middle" fontSize="32" fontWeight="700" fill="var(--text)">{score}</text>
      <text x="66" y="84" textAnchor="middle" fontSize="12" fill="var(--text-dim)">/ 100</text>
    </svg>
  )
}

const ACTION_PAGE: Record<string, PageId> = { clean: 'clean', startup: 'startup', performance: 'performance', updates: 'software', drivers: 'drivers' }

export default function HealthCheck() {
  const { go, settings, toast } = useApp()
  const [state, setState] = useState<'landing' | 'running' | 'result' | 'cleaning'>('landing')
  const [progress, setProgress] = useState({ label: '', value: 0 })
  const [report, setReport] = useState<HealthReport | null>(null)
  const [cleaned, setCleaned] = useState<CleanReport | null>(null)

  useEffect(() => window.api.clean.onProgress((p) => setProgress({ label: p.label, value: p.total ? p.done / p.total : 0 })), [])

  const run = async () => {
    setState('running')
    setCleaned(null)
    try {
      setReport(await window.api.health.run())
      setState('result')
    } catch (e) {
      toast(`Tarkistus epäonnistui: ${(e as Error).message}`)
      setState('landing')
    }
  }

  const fixAll = async () => {
    if (!report) return
    setState('cleaning')
    const ids = report.junk.items.filter((i) => i.files > 0).map((i) => i.id)
    const r = await window.api.clean.run(ids)
    setCleaned(r)
    toast(`Vapautit ${fmtBytes(r.totalBytes)}`)
    setReport({ ...report, junkBytes: 0, junkFiles: 0, issues: report.issues.filter((i) => i.id !== 'junk'), score: Math.min(100, report.score + (report.issues.some((i) => i.id === 'junk') ? 12 : 0)) })
    setState('result')
  }

  if (state === 'landing')
    return (
      <div className="page">
        <div className="hero">
          <Illustration icon={HeartPulse} tone="blue" size={330} />
          <h2>{settings.schedule.lastAutoClean ? 'Tervetuloa takaisin Health Checkiin' : 'Tervetuloa Health Checkiin'}</h2>
          <p>Tarkista PC:n kunto yhdellä napsautuksella: roskatiedostot, käynnistysohjelmat, taustasovellukset ja levytila.</p>
          <button className="btn lg" onClick={run}>Tarkista heti</button>
        </div>
      </div>
    )

  if (state === 'running' || state === 'cleaning')
    return (
      <div className="page">
        <Busy label={state === 'cleaning' ? 'Puhdistetaan…' : progress.label || 'Tarkistetaan…'} value={state === 'cleaning' ? undefined : progress.value} />
      </div>
    )

  const r = report!
  const verdict = r.score >= 80 ? 'Hyvä' : r.score >= 55 ? 'Kohtalainen' : 'Vaatii huomiota'
  const ramUsed = 1 - r.ramFree / r.ramTotal

  return (
    <div className="page">
      <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 26 }}>
        <ScoreRing score={r.score} />
        <div style={{ flex: 1 }}>
          <div className="muted small">{r.osName}</div>
          <h2 style={{ margin: '4px 0 6px', fontSize: 24 }}>Tietokoneen kunto: {verdict}</h2>
          <div className="muted">
            {r.issues.length ? `Löydettiin ${r.issues.length} parannuskohdetta.` : 'Kaikki näyttää hyvältä!'}
            {cleaned && <> Vapautit juuri <b className="status-ok">{fmtBytes(cleaned.totalBytes)}</b>.</>}
          </div>
        </div>
        <div className="row-gap">
          <button className="btn ghost" onClick={run}><RefreshCw size={15} /> Tarkista uudelleen</button>
          {r.junkBytes > 0 && <button className="btn" onClick={fixAll}><BrushCleaning size={16} /> Korjaa kaikki</button>}
        </div>
      </div>

      <div className="grid c4" style={{ marginTop: 14 }}>
        <div className="card stat">
          <div className="k"><BrushCleaning size={15} /> Roskatiedostot</div>
          <div className="v">{fmtBytes(r.junkBytes)}</div>
          <div className="s">{r.junkFiles.toLocaleString('fi-FI')} tiedostoa</div>
        </div>
        <div className="card stat">
          <div className="k"><MonitorCog size={15} /> Käynnistysohjelmat</div>
          <div className="v">{r.startupEnabled}</div>
          <div className="s">käytössä / {r.startupTotal} yhteensä</div>
        </div>
        <div className="card stat">
          <div className="k"><Gauge size={15} /> Raskaat sovellukset</div>
          <div className="v">{r.activeHeavyApps}</div>
          <div className="s">käynnissä taustalla</div>
        </div>
        <div className="card stat">
          <div className="k"><MemoryStick size={15} /> Muisti</div>
          <div className="v">{Math.round(ramUsed * 100)} %</div>
          <div className="s">{fmtBytes(r.ramTotal - r.ramFree)} / {fmtBytes(r.ramTotal)} · päällä {Math.round(r.uptimeHours)} h</div>
        </div>
      </div>

      <div className="grid c2" style={{ marginTop: 14, alignItems: 'start' }}>
        <div className="card">
          <b>Havaitut kohteet</b>
          {r.issues.length === 0 && (
            <div className="row-gap" style={{ marginTop: 14 }}><CheckCircle2 className="status-ok" size={18} /> Ei korjattavaa.</div>
          )}
          {r.issues.map((i) => (
            <div className="issue" key={i.id}>
              <span className={`sev ${i.severity}`}><AlertTriangle size={15} /></span>
              <div>
                <div style={{ fontWeight: 650 }}>{i.title}</div>
                <div className="muted small">{i.detail}</div>
              </div>
              {i.action && (
                <button className="btn ghost sm" onClick={() => go(ACTION_PAGE[i.action!])}>
                  Avaa <ArrowRight size={14} />
                </button>
              )}
            </div>
          ))}
        </div>
        <div className="card">
          <b>Levyt</b>
          {r.disks.map((d) => {
            const used = 1 - d.freeBytes / d.totalBytes
            return (
              <div key={d.drive} style={{ marginTop: 14 }}>
                <div className="row-gap">
                  <HardDrive size={16} className="muted" />
                  <b>{d.drive}</b> <span className="muted">{d.label}</span>
                  <span style={{ marginLeft: 'auto' }} className="muted small">{fmtBytes(d.freeBytes)} vapaana / {fmtBytes(d.totalBytes)}</span>
                </div>
                <div className="disk-bar"><i className={used > 0.93 ? 'high' : used > 0.85 ? 'mid' : ''} style={{ width: `${used * 100}%` }} /></div>
              </div>
            )
          })}
        </div>
      </div>

    </div>
  )
}
