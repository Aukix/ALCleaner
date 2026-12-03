import { useEffect, useState } from 'react'
import { Cloud, CloudDownload, CloudOff, CloudUpload, FolderOpen, HardDrive, Trash2 } from 'lucide-react'
import type { CloudFolder } from '@shared/types'
import type { CloudScan } from '../../../preload'
import { useApp } from '../context'
import { Busy, Landing, Notice } from '../components/ui'
import { baseName, dirName, fmtBytes, fmtDate, fmtNum } from '../lib/format'

export default function CloudClean() {
  const { confirm, toast } = useApp()
  const [stage, setStage] = useState<'landing' | 'pick' | 'scan' | 'result'>('landing')
  const [folders, setFolders] = useState<CloudFolder[] | null>(null)
  const [scan, setScan] = useState<CloudScan | null>(null)
  const [progress, setProgress] = useState({ phase: '', done: 0, total: 0 })
  const [sel, setSel] = useState<Record<string, boolean>>({})

  useEffect(() => window.api.files.onProgress(setProgress), [])

  const start = async () => {
    setStage('pick')
    setFolders(await window.api.cloud.detect())
  }
  const run = async (f: CloudFolder) => {
    setStage('scan')
    setSel({})
    setScan(await window.api.cloud.scan(f))
    setStage('result')
  }

  const isOneDrive = scan?.folder.provider.startsWith('OneDrive')
  const selPaths = Object.keys(sel).filter((k) => sel[k])

  const freeUp = async () => {
    const ok = await confirm({
      title: 'Vapautetaanko levytilaa?',
      text: `${selPaths.length} tiedostoa merkitään "vain verkossa" -tilaan. Ne säilyvät pilvessä ja latautuvat automaattisesti, kun avaat ne.`,
      ok: 'Vapauta tilaa'
    })
    if (!ok) return
    const n = await window.api.cloud.freeUp(selPaths)
    toast(`${n} tiedostoa merkitty vain verkossa -tilaan`)
    run(scan!.folder)
  }
  const trash = async () => {
    const ok = await confirm({
      title: 'Siirretäänkö roskakoriin?',
      text: `${selPaths.length} tiedostoa siirretään roskakoriin. Huom: pilvipalvelu poistaa ne myös pilvestä ja muilta laitteilta.`,
      ok: 'Siirrä roskakoriin',
      danger: true
    })
    if (!ok) return
    const n = await window.api.sys.trash(selPaths)
    toast(`${n} tiedostoa siirretty roskakoriin`)
    run(scan!.folder)
  }

  if (stage === 'landing')
    return (
      <div className="page">
        <Landing
          title="Pilviaseman puhdistus"
          desc="Vapauta paikallista levytilaa OneDrivesta, Google Drivesta, Dropboxista ja iCloudista menettämättä tiedostoja."
          icon={Cloud}
          features={[
            { icon: CloudUpload, title: 'Vain verkossa', text: 'Siirrä suuret tiedostot säilytettäväksi vain pilveen – ne latautuvat, kun tarvitset niitä.' },
            { icon: HardDrive, title: 'Etsi tilasyöpöt', text: 'Löydä pilvikansion suurimmat tiedostot ja kaksoiskappaleet.' }
          ]}
          cta="Aloita nyt"
          onCta={start}
        />
      </div>
    )

  if (stage === 'scan') return <div className="page"><Busy label={progress.phase || 'Analysoidaan pilvikansiota…'} value={progress.total ? progress.done / progress.total : undefined} /></div>

  if (stage === 'pick' || !scan)
    return (
      <div className="page">
        <h1 className="page-title">Pilviaseman puhdistus</h1>
        <p className="page-desc">Valitse analysoitava pilvikansio.</p>
        {!folders ? <Busy label="Etsitään pilvikansioita…" /> : folders.length === 0 ? (
          <Notice kind="warn">Koneelta ei löytynyt OneDrive-, Google Drive-, Dropbox- tai iCloud-kansioita.</Notice>
        ) : (
          <div className="grid c3">
            {folders.map((f) => (
              <button key={f.path} className="card" style={{ textAlign: 'left', cursor: 'pointer' }} onClick={() => run(f)}>
                <Cloud size={26} style={{ color: 'var(--accent-hover)' }} />
                <div style={{ fontWeight: 700, margin: '10px 0 4px' }}>{f.provider}</div>
                <div className="muted small" style={{ wordBreak: 'break-all' }}>{f.path}</div>
              </button>
            ))}
          </div>
        )}
      </div>
    )

  return (
    <div className="page">
      <div className="toolbar">
        <div>
          <h1 className="page-title" style={{ marginBottom: 2 }}>{scan.folder.provider}</h1>
          <div className="muted small">{scan.folder.path}</div>
        </div>
        <span className="spacer" />
        <button className="btn ghost sm" onClick={() => setStage('pick')}>Vaihda kansio</button>
      </div>
      <div className="grid c3">
        <div className="card stat"><div className="k"><HardDrive size={15} /> Tallennettu koneelle</div><div className="v">{fmtBytes(scan.localBytes)}</div><div className="s">{fmtNum(scan.localFiles)} tiedostoa</div></div>
        <div className="card stat"><div className="k"><CloudOff size={15} /> Vain verkossa</div><div className="v">{fmtBytes(scan.onlineOnlyBytes)}</div><div className="s">{fmtNum(scan.onlineOnlyFiles)} tiedostoa</div></div>
        <div className="card stat"><div className="k"><Trash2 size={15} /> Kaksoiskappaleet</div><div className="v">{fmtBytes(scan.duplicates.reduce((a, g) => a + g.size * (g.files.length - 1), 0))}</div><div className="s">{scan.duplicates.length} ryhmää</div></div>
      </div>


      <div className="toolbar" style={{ marginTop: 22 }}>
        <b>Suurimmat tiedostot</b>
        <span className="spacer" />
        {isOneDrive && <button className="btn sm" disabled={!selPaths.length} onClick={freeUp}><CloudUpload size={14} /> Vapauta tilaa ({selPaths.length})</button>}
        <button className="btn ghost sm" disabled={!selPaths.length} onClick={trash}><Trash2 size={14} /> Roskakoriin</button>
      </div>
      {!isOneDrive && <p className="muted small" style={{ marginTop: -6 }}>"Vain verkossa" -tilan voi asettaa tälle palvelulle sen omasta sovelluksesta tai resurssienhallinnan pikavalikosta.</p>}
      <table className="table">
        <thead><tr><th style={{ width: 36 }} /><th>Tiedosto</th><th>Tila</th><th>Muokattu</th><th className="num">Koko</th><th /></tr></thead>
        <tbody>
          {scan.largest.map((f) => (
            <tr className="row" key={f.path}>
              <td><input type="checkbox" checked={!!sel[f.path]} onChange={(e) => setSel({ ...sel, [f.path]: e.target.checked })} /></td>
              <td><div className="name">{baseName(f.path)}</div><div className="sub">{dirName(f.path)}</div></td>
              <td>{f.onlineOnly ? <span className="muted row-gap"><Cloud size={14} /> Vain verkossa</span> : <span className="row-gap"><CloudDownload size={14} /> Koneella</span>}</td>
              <td className="muted">{fmtDate(f.modified)}</td>
              <td className="num">{fmtBytes(f.size)}</td>
              <td><button className="icon-btn" onClick={() => window.api.sys.showItem(f.path)} title="Näytä kansiossa"><FolderOpen size={14} /></button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
