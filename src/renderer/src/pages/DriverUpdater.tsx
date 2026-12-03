import { useState } from 'react'
import { Cpu, ExternalLink, Hourglass, MonitorCog, RefreshCw, Search, ShieldCheck } from 'lucide-react'
import type { DriverInfo } from '@shared/types'
import { Busy, Landing, Notice } from '../components/ui'
import { fmtDate } from '../lib/format'

const GENERIC = /^(microsoft|\(standard|standard|generic)/i

export default function DriverUpdater() {
  const [drivers, setDrivers] = useState<DriverInfo[] | null>(null)
  const [started, setStarted] = useState(false)
  const [hideGeneric, setHideGeneric] = useState(true)
  const [onlyOld, setOnlyOld] = useState(false)
  const [q, setQ] = useState('')

  const load = async () => {
    setStarted(true)
    setDrivers(null)
    setDrivers(await window.api.drivers.list())
  }

  if (!started)
    return (
      <div className="page">
        <Landing
          title="Ajuripäivittäjä"
          desc="Pidä ohjaimet päivitettyinä PC:n suorituskyvyn optimoimiseksi."
          icon={Cpu}
          features={[
            { icon: Hourglass, title: 'Helppo', text: 'Näe yhdellä silmäyksellä, mitkä ohjaimet ovat vanhentuneita.' },
            { icon: ShieldCheck, title: 'Turvallinen', text: 'Päivitykset haetaan vain Windows Updatesta tai laitevalmistajalta – ei epäluotettavista ajuripaketeista.' }
          ]}
          cta="Tarkista heti"
          onCta={load}
        />
      </div>
    )
  if (!drivers) return <div className="page"><Busy label="Luetaan asennettuja ajureita…" /></div>

  const ql = q.toLowerCase()
  const list = drivers.filter(
    (d) =>
      (!hideGeneric || !GENERIC.test(d.manufacturer)) &&
      (!onlyOld || d.ageYears >= 3) &&
      (!ql || d.deviceName.toLowerCase().includes(ql) || d.manufacturer.toLowerCase().includes(ql))
  )
  const old = drivers.filter((d) => d.ageYears >= 3 && !GENERIC.test(d.manufacturer)).length

  return (
    <div className="page">
      <h1 className="page-title">Ajuripäivittäjä</h1>
      <p className="page-desc">{drivers.length} ajuria · {old} valmistajan ajuria on yli 3 vuotta vanhoja.</p>
      <Notice>
        Turvallisin tapa päivittää ajurit on Windows Updaten valinnaiset päivitykset tai laitevalmistajan oma sovellus (esim. NVIDIA, AMD, Intel).
        <div className="row-gap" style={{ marginTop: 10 }}>
          <button className="btn sm" onClick={() => window.api.sys.run('optionalupdates')}><ExternalLink size={14} /> Valinnaiset päivitykset</button>
          <button className="btn ghost sm" onClick={() => window.api.sys.run('devmgmt')}><MonitorCog size={14} /> Laitehallinta</button>
        </div>
      </Notice>
      <div className="toolbar">
        <div className="search-wrap"><Search size={15} /><input className="search" placeholder="Hae laitetta" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <label className="check"><input type="checkbox" checked={hideGeneric} onChange={(e) => setHideGeneric(e.target.checked)} /> Piilota Microsoftin vakioajurit</label>
        <label className="check"><input type="checkbox" checked={onlyOld} onChange={(e) => setOnlyOld(e.target.checked)} /> Vain yli 3 v vanhat</label>
        <span className="spacer" />
        <button className="btn ghost sm" onClick={load}><RefreshCw size={14} /> Päivitä</button>
      </div>
      <table className="table" style={{ marginTop: 16 }}>
        <thead><tr><th>Laite</th><th>Luokka</th><th>Valmistaja</th><th>Versio</th><th>Päiväys</th></tr></thead>
        <tbody>
          {list.map((d) => (
            <tr className="row" key={d.deviceName + d.driverVersion}>
              <td className="name">{d.deviceName}</td>
              <td className="muted small">{d.deviceClass}</td>
              <td className="muted">{d.manufacturer}</td>
              <td className="muted small">{d.driverVersion}</td>
              <td className={d.ageYears >= 5 ? 'status-bad' : d.ageYears >= 3 ? 'status-warn' : 'muted'}>{fmtDate(d.driverDate)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
