import { useState } from 'react'
import { CalendarClock, Home, Info, ShieldCheck, UserRound } from 'lucide-react'
import type { ThemeMode } from '@shared/types'
import { useApp } from '../context'
import { Logo, Notice, Switch } from '../components/ui'
import { fmtBytes } from '../lib/format'

function ThemePreview({ mode }: { mode: 'light' | 'dark' | 'auto' }) {
  const pane = (dark: boolean) => (
    <div style={{ flex: 1, display: 'flex', background: dark ? '#171a23' : '#fff', height: '100%' }}>
      <div style={{ width: 16, background: dark ? '#0f1117' : '#eef1f6' }} />
      <div style={{ flex: 1, padding: 10 }}>
        <div style={{ height: 6, width: '60%', background: dark ? '#3a4053' : '#cfd5e0', borderRadius: 3, marginBottom: 6 }} />
        <div style={{ height: 4, width: '40%', background: dark ? '#3a4053' : '#cfd5e0', borderRadius: 3, marginBottom: 12 }} />
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} style={{ display: 'flex', gap: 5, marginBottom: 6 }}>
            <div style={{ width: 12, height: 4, background: '#e8792e', borderRadius: 2 }} />
            <div style={{ flex: 1, height: 4, background: dark ? '#3a4053' : '#d7dce5', borderRadius: 2 }} />
            <div style={{ flex: 1, height: 4, background: dark ? '#3a4053' : '#d7dce5', borderRadius: 2 }} />
          </div>
        ))}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 4, marginTop: 10 }}>
          <div style={{ width: 22, height: 6, borderRadius: 3, background: dark ? '#fff' : '#333' }} />
          <div style={{ width: 22, height: 6, borderRadius: 3, background: '#2f74f2' }} />
        </div>
      </div>
    </div>
  )
  return <div className="preview" style={{ display: 'flex' }}>{mode === 'auto' ? <>{pane(true)}{pane(false)}</> : pane(mode === 'dark')}</div>
}

export default function SettingsPage() {
  const { settings, updateSettings, settingsTab, sys } = useApp()
  const [tab, setTab] = useState(settingsTab ?? 'general')

  const tabs = [
    { id: 'general', label: 'Yleistä', icon: Home },
    { id: 'schedule', label: 'Ajastaminen', icon: CalendarClock },
    { id: 'privacy', label: 'Yksityisyys', icon: UserRound },
    { id: 'about', label: 'Tietoja', icon: Info }
  ]

  return (
    <div className="page">
      <h1 className="page-title">Asetukset</h1>
      <div className="tabs underline">
        {tabs.map((t) => (
          <button key={t.id} className={`tab${tab === t.id ? ' active' : ''}`} onClick={() => setTab(t.id)}>
            <t.icon size={19} strokeWidth={1.6} />
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'general' && (
        <>
          <div className="field">
            <label className="lbl">Kieli</label>
            <select className="select" value="fi" disabled><option value="fi">suomi</option></select>
          </div>
          <hr className="sep" />
          <div className="field">
            <label className="lbl">Mukauta käyttökokemustasi</label>
            <div style={{ fontWeight: 700, margin: '12px 0 2px' }}>Teema</div>
            <div className="hint">Valitse, miltä ALCleaner näyttää.</div>
            <div className="theme-cards">
              {(['light', 'dark', 'auto'] as ThemeMode[]).map((m) => (
                <button key={m} className={`theme-card${settings.theme === m ? ' active' : ''}`} onClick={() => updateSettings({ theme: m })}>
                  <ThemePreview mode={m} />
                  <span className={`radio${settings.theme === m ? ' on' : ''}`}><i /> {m === 'light' ? 'Vaalea' : m === 'dark' ? 'Tumma' : 'Automaattinen'}</span>
                </button>
              ))}
            </div>
          </div>
          <hr className="sep" />
          <div className="field">
            <label className="lbl">Pikatoiminnot</label>
            <label className="check">
              <input type="checkbox" checked={settings.recycleBinContextMenu} onChange={(e) => updateSettings({ recycleBinContextMenu: e.target.checked })} />
              <span>Lisää <b>Tyhjennä roskakori ALCleanerilla</b> roskakorin pikavalikkoon</span>
            </label>
          </div>
        </>
      )}

      {tab === 'schedule' && (
        <>
          <div className="field row-gap" style={{ gap: 14 }}>
            <Switch on={settings.schedule.cleanOnStartup} onChange={(v) => updateSettings({ schedule: { ...settings.schedule, cleanOnStartup: v } })} />
            <div>
              <b>Puhdista automaattisesti, kun ALCleaner käynnistyy</b>
              <div className="muted small">Käyttää Mukautetun puhdistuksen valintoja.</div>
            </div>
          </div>
          <div className="field">
            <label className="lbl">Ajastettu puhdistus</label>
            <div className="hint">Puhdistus suoritetaan taustalla valitulla välillä, kun ALCleaner on käynnissä.</div>
            <select className="select" value={settings.schedule.intervalHours} onChange={(e) => updateSettings({ schedule: { ...settings.schedule, intervalHours: Number(e.target.value) } })}>
              <option value={0}>Pois päältä</option>
              <option value={6}>6 tunnin välein</option>
              <option value={24}>Päivittäin</option>
              <option value={168}>Viikoittain</option>
            </select>
          </div>
          {settings.schedule.lastAutoClean && <p className="muted">Edellinen automaattinen puhdistus: {new Date(settings.schedule.lastAutoClean).toLocaleString('fi-FI')}</p>}
        </>
      )}

      {tab === 'privacy' && (
        <>
          <Notice>
            ALCleaner ei kerää eikä lähetä käyttötietoja. Kaikki analyysit ja puhdistukset tehdään paikallisesti tällä koneella.
          </Notice>
          <div className="row-gap muted"><ShieldCheck size={16} /> Vain Ohjelmistopäivittäjä ottaa yhteyttä verkkoon (Windows Package Managerin pakettiarkisto).</div>
        </>
      )}

      {tab === 'about' && (
        <div className="card" style={{ maxWidth: 620 }}>
          <div className="row-gap" style={{ gap: 14 }}>
            <Logo size={46} />
            <div>
              <div style={{ fontSize: 20, fontWeight: 700 }}>ALCleaner</div>
              <div className="muted">Versio {sys?.version} · PC:n puhdistus ja optimointi</div>
            </div>
          </div>
          <hr className="sep" />
          {sys && (
            <table className="table">
              <tbody>
                <tr><td className="muted">Käyttöjärjestelmä</td><td>{sys.osName}</td></tr>
                <tr><td className="muted">Suoritin</td><td>{sys.cpu} ({sys.cores} säiettä)</td></tr>
                <tr><td className="muted">Muisti</td><td>{fmtBytes(sys.ramTotal)}</td></tr>
                <tr><td className="muted">Oikeudet</td><td>{sys.isAdmin ? 'Järjestelmänvalvoja' : 'Normaali käyttäjä'}</td></tr>
              </tbody>
            </table>
          )}
          {!sys?.isAdmin && (
            <button className="btn ghost" style={{ marginTop: 16 }} onClick={() => window.api.sys.relaunchAdmin()}>
              <ShieldCheck size={15} /> Käynnistä uudelleen järjestelmänvalvojana
            </button>
          )}
        </div>
      )}
    </div>
  )
}
