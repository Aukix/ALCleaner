import { useState } from 'react'
import { CheckCircle2, Download, Hourglass, Package, RefreshCw, ShieldCheck } from 'lucide-react'
import type { SoftwareUpdate } from '@shared/types'
import { useApp } from '../context'
import { Busy, Landing, Notice, Spinner } from '../components/ui'

export default function SoftwareUpdater() {
  const { confirm, toast } = useApp()
  const [state, setState] = useState<'landing' | 'checking' | 'list' | 'nowinget'>('landing')
  const [updates, setUpdates] = useState<SoftwareUpdate[]>([])
  const [installing, setInstalling] = useState<string | null>(null)
  const [done, setDone] = useState<Record<string, 'ok' | 'fail'>>({})
  const [error, setError] = useState<string | null>(null)

  const check = async () => {
    setState('checking')
    setError(null)
    if (!(await window.api.updates.hasWinget())) return setState('nowinget')
    try {
      setUpdates(await window.api.updates.list())
    } catch (e) {
      setError((e as Error).message)
    }
    setState('list')
  }

  const install = async (list: SoftwareUpdate[]) => {
    const ok = await confirm({
      title: list.length === 1 ? `Päivitetäänkö ${list[0].name}?` : `Päivitetäänkö ${list.length} ohjelmaa?`,
      text: 'Päivitykset ladataan Windows Package Managerin (winget) kautta ja asennetaan hiljaisesti. Hyväksyt samalla pakettien lisenssiehdot. Sulje päivitettävät ohjelmat ensin.',
      ok: 'Päivitä'
    })
    if (!ok) return
    for (const u of list) {
      setInstalling(u.id)
      try {
        await window.api.updates.install(u.id)
        setDone((d) => ({ ...d, [u.id]: 'ok' }))
      } catch {
        setDone((d) => ({ ...d, [u.id]: 'fail' }))
      }
    }
    setInstalling(null)
    toast('Päivitykset käsitelty')
  }

  if (state === 'landing')
    return (
      <div className="page">
        <Landing
          title="Ohjelmistopäivittäjä"
          desc="Paranna nopeutta, suorituskykyä ja turvallisuutta päivittämällä ohjelmistot säännöllisesti."
          icon={Package}
          features={[
            { icon: Hourglass, title: 'Tarkista', text: 'Etsi uusimpia päivityksiä ja asenna ne samasta paikasta.' },
            { icon: ShieldCheck, title: 'Parannettu yksityisyys', text: 'Korjaa bugeja, paranna suojausta ja ota käyttöön uusimmat ominaisuudet joka päivityksellä.' }
          ]}
          cta="Tarkista heti"
          onCta={check}
        />
      </div>
    )
  if (state === 'checking') return <div className="page"><Busy label="Etsitään päivityksiä (winget)… Tämä voi kestää hetken." /></div>
  if (state === 'nowinget')
    return (
      <div className="page">
        <h1 className="page-title">Ohjelmistopäivittäjä</h1>
        <Notice kind="warn">
          Windows Package Manager (winget) puuttuu. Asenna "App Installer" Microsoft Storesta ja yritä uudelleen.{' '}
          <button className="link" onClick={() => window.api.sys.openExternal('https://learn.microsoft.com/windows/package-manager/winget/')}>Lisätietoja</button>
        </Notice>
      </div>
    )

  const pending = updates.filter((u) => done[u.id] !== 'ok')
  return (
    <div className="page">
      <div className="toolbar">
        <div>
          <h1 className="page-title" style={{ marginBottom: 2 }}>{pending.length ? `${pending.length} päivitystä saatavilla` : 'Kaikki ohjelmat ovat ajan tasalla'}</h1>
          <div className="muted">Lähde: winget-yhteisöarkisto</div>
        </div>
        <span className="spacer" />
        <button className="btn ghost sm" onClick={check} disabled={!!installing}><RefreshCw size={14} /> Tarkista uudelleen</button>
        {pending.length > 1 && <button className="btn sm" disabled={!!installing} onClick={() => install(pending)}><Download size={14} /> Päivitä kaikki</button>}
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      <table className="table" style={{ marginTop: 16 }}>
        <thead><tr><th>Ohjelma</th><th>Nykyinen versio</th><th>Uusi versio</th><th /></tr></thead>
        <tbody>
          {updates.map((u) => (
            <tr className="row" key={u.id}>
              <td><div className="name">{u.name}</div><div className="sub">{u.id}</div></td>
              <td className="muted">{u.current}</td>
              <td><b>{u.available}</b></td>
              <td style={{ textAlign: 'right' }}>
                {installing === u.id ? <Spinner /> : done[u.id] === 'ok' ? (
                  <span className="status-ok row-gap" style={{ justifyContent: 'flex-end' }}><CheckCircle2 size={16} /> Päivitetty</span>
                ) : (
                  <button className="btn sm" disabled={!!installing} onClick={() => install([u])}>
                    {done[u.id] === 'fail' ? 'Yritä uudelleen' : 'Päivitä'}
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
