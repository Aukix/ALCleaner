import { useEffect, useMemo, useState } from 'react'
import { Package, RefreshCw, Search, Trash2 } from 'lucide-react'
import type { InstalledApp } from '@shared/types'
import { useApp } from '../context'
import { Busy, SortTh, Spinner } from '../components/ui'
import { fmtBytes, fmtDate } from '../lib/format'

type Key = 'name' | 'publisher' | 'sizeBytes' | 'installDate'

export default function Uninstall() {
  const { confirm, toast } = useApp()
  const [apps, setApps] = useState<InstalledApp[] | null>(null)
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<{ key: Key; dir: 1 | -1 }>({ key: 'name', dir: 1 })
  const [removing, setRemoving] = useState<string | null>(null)

  const load = () => {
    setApps(null)
    window.api.apps.list().then(setApps)
  }
  useEffect(load, [])

  const list = useMemo(() => {
    if (!apps) return []
    const ql = q.toLowerCase()
    return apps
      .filter((a) => !ql || a.name.toLowerCase().includes(ql) || a.publisher.toLowerCase().includes(ql))
      .sort((a, b) => {
        const va = a[sort.key], vb = b[sort.key]
        return (typeof va === 'number' ? va - (vb as number) : String(va).localeCompare(String(vb), 'fi')) * sort.dir
      })
  }, [apps, q, sort])

  const remove = async (a: InstalledApp) => {
    const ok = await confirm({
      title: `Poistetaanko ${a.name}?`,
      text: 'Ohjelman oma asennuksen poisto käynnistetään. Windows voi pyytää järjestelmänvalvojan lupaa (UAC).',
      ok: 'Poista asennus',
      danger: true
    })
    if (!ok) return
    setRemoving(a.id)
    try {
      await window.api.apps.uninstall(a)
      toast(`${a.name}: asennuksen poisto päättyi`)
    } catch (e) {
      toast(`Poisto epäonnistui: ${(e as Error).message}`)
    }
    setRemoving(null)
    load()
  }

  const total = apps?.reduce((s, a) => s + a.sizeBytes, 0) ?? 0

  return (
    <div className="page">
      <h1 className="page-title">Asennuksen poisto</h1>
      <p className="page-desc">Poista ohjelmia, joita et enää tarvitse, ja vapauta levytilaa.</p>
      {!apps ? (
        <Busy label="Luetaan asennettuja ohjelmia…" />
      ) : (
        <>
          <div className="toolbar">
            <div className="search-wrap">
              <Search size={15} />
              <input className="search" placeholder="Hae ohjelmaa tai julkaisijaa" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <span className="muted small">{apps.length} ohjelmaa · {fmtBytes(total)}</span>
            <span className="spacer" />
            <button className="btn ghost sm" onClick={load}><RefreshCw size={14} /> Päivitä</button>
          </div>


          <table className="table" style={{ marginTop: 18 }}>
            <thead>
              <tr>
                <SortTh k="name" sort={sort} setSort={setSort}>Nimi</SortTh>
                <SortTh k="publisher" sort={sort} setSort={setSort}>Julkaisija</SortTh>
                <SortTh k="installDate" sort={sort} setSort={setSort}>Asennettu</SortTh>
                <SortTh k="sizeBytes" sort={sort} setSort={setSort} className="num">Koko</SortTh>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.map((a) => (
                <tr className="row" key={a.id}>
                  <td>
                    <div className="cell-flex">
                      <span className="app-icon"><Package size={18} /></span>
                      <div>
                        <div className="name">{a.name}</div>
                        <div className="sub">{a.version}{a.scope === 'user' ? ' · vain tälle käyttäjälle' : ''}</div>
                      </div>
                    </div>
                  </td>
                  <td className="muted">{a.publisher || '–'}</td>
                  <td className="muted">{a.installDate ? fmtDate(a.installDate) : '–'}</td>
                  <td className="num">{a.sizeBytes ? fmtBytes(a.sizeBytes) : '–'}</td>
                  <td style={{ textAlign: 'right' }}>
                    {removing === a.id ? (
                      <Spinner />
                    ) : (
                      <button className="btn ghost sm" disabled={!!removing} onClick={() => remove(a)}>
                        <Trash2 size={14} /> Poista
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  )
}
