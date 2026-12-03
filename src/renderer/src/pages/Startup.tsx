import { useState } from 'react'
import { AppWindow, Gauge, RefreshCw, Search, Zap } from 'lucide-react'
import type { StartupItem } from '@shared/types'
import { useApp } from '../context'
import { AppIcon, Busy, Landing, Notice, Switch } from '../components/ui'

const LOC_LABEL: Record<StartupItem['location'], string> = {
  HKCU: 'Rekisteri (käyttäjä)',
  HKLM: 'Rekisteri (kaikki käyttäjät)',
  HKLM32: 'Rekisteri (32-bit, kaikki)',
  StartupFolder: 'Käynnistyskansio',
  CommonStartupFolder: 'Käynnistyskansio (kaikki)'
}

function exeOf(cmd: string): string | undefined {
  const m = cmd.match(/^\s*"([^"]+)"/) ?? cmd.match(/^\s*(.+?\.exe)/i)
  return m?.[1]
}

export default function Startup() {
  const { sys, toast } = useApp()
  const [items, setItems] = useState<StartupItem[] | null>(null)
  const [started, setStarted] = useState(false)
  const [q, setQ] = useState('')
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    setStarted(true)
    setItems(null)
    setItems(await window.api.startup.list())
  }

  const toggle = async (it: StartupItem, on: boolean) => {
    setError(null)
    try {
      await window.api.startup.set(it, on)
      setItems((l) => l!.map((x) => (x.id === it.id ? { ...x, enabled: on } : x)))
      toast(`${it.name} ${on ? 'otettu käyttöön' : 'poistettu käytöstä'}`)
    } catch {
      setError(
        it.location === 'HKCU' || it.location === 'StartupFolder'
          ? `Muutos epäonnistui: ${it.name}`
          : `${it.name} koskee kaikkia käyttäjiä ja vaatii järjestelmänvalvojan oikeudet.`
      )
    }
  }

  if (!started)
    return (
      <div className="page">
        <Landing
          title="Käynnistyksen hallinta"
          desc="Nopeuta käynnistymistä ja paranna järjestelmän suorituskykyä valitsemalla, mitkä sovellukset käynnistetään laitteen käynnistymisen yhteydessä."
          icon={Zap}
          tone="violet"
          features={[
            { icon: Zap, title: 'Hallitse käynnistyssovelluksia', text: 'Valitse ne sovellukset, joiden haluat käynnistyvän automaattisesti aina, kun PC käynnistyy.' },
            { icon: Gauge, title: 'Hiljennä taustatoiminta', text: 'Estä tarpeettomia ohjelmia käynnistymästä taustalle, jotta kone käynnistyy nopeammin ja akku kestää pidempään.' }
          ]}
          cta="Hallitse sovelluksia"
          onCta={load}
        />
      </div>
    )

  if (!items) return <div className="page"><Busy label="Luetaan käynnistysohjelmia…" /></div>

  const ql = q.toLowerCase()
  const list = items.filter((i) => !ql || i.name.toLowerCase().includes(ql) || (i.publisher ?? '').toLowerCase().includes(ql))
  const enabled = items.filter((i) => i.enabled).length

  return (
    <div className="page">
      <h1 className="page-title">Käynnistyksen hallinta</h1>
      <p className="page-desc">{enabled} / {items.length} ohjelmaa käynnistyy Windowsin mukana. Muutokset tulevat voimaan seuraavalla käynnistyskerralla.</p>
      {!sys?.isAdmin && items.some((i) => !['HKCU', 'StartupFolder'].includes(i.location)) && (
        <Notice>
          Osa ohjelmista koskee kaikkia käyttäjiä, ja niiden muuttaminen vaatii järjestelmänvalvojan oikeudet.{' '}
          <button className="link" onClick={() => window.api.sys.relaunchAdmin()}>Käynnistä järjestelmänvalvojana</button>
        </Notice>
      )}
      {error && <Notice kind="error">{error}</Notice>}
      <div className="toolbar">
        <div className="search-wrap">
          <Search size={15} />
          <input className="search" placeholder="Hae" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <span className="spacer" />
        <button className="btn ghost sm" onClick={load}><RefreshCw size={14} /> Päivitä</button>
      </div>


      <table className="table" style={{ marginTop: 16 }}>
        <thead><tr><th>Sovellus</th><th>Julkaisija</th><th>Sijainti</th><th style={{ textAlign: 'right' }}>Käytössä</th></tr></thead>
        <tbody>
          {list.map((it) => (
            <tr className="row" key={it.id}>
              <td>
                <div className="cell-flex">
                  <AppIcon path={exeOf(it.command)} fallback={AppWindow} />
                  <div style={{ minWidth: 0 }}>
                    <div className="name">{it.name}</div>
                    <div className="sub" title={it.command}>{it.command.length > 90 ? it.command.slice(0, 90) + '…' : it.command}</div>
                  </div>
                </div>
              </td>
              <td className="muted">{it.publisher ?? '–'}</td>
              <td className="muted small">{LOC_LABEL[it.location]}</td>
              <td style={{ textAlign: 'right' }}><Switch on={it.enabled} onChange={(v) => toggle(it, v)} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
