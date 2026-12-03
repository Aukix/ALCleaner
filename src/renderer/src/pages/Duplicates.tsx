import { useEffect, useMemo, useState } from 'react'
import { Brush, FileSearch, FolderOpen, FolderPlus, Trash2, Wand2, X } from 'lucide-react'
import type { DuplicateResult } from '@shared/types'
import { useApp } from '../context'
import { Busy, Landing } from '../components/ui'
import { baseName, dirName, fmtBytes, fmtDate, fmtNum } from '../lib/format'

const TYPES: Record<string, { label: string; ext?: string[] }> = {
  all: { label: 'Kaikki tiedostot' },
  images: { label: 'Kuvat', ext: ['.jpg', '.jpeg', '.png', '.gif', '.heic', '.webp', '.bmp', '.tif', '.tiff', '.raw', '.cr2', '.nef'] },
  video: { label: 'Videot', ext: ['.mp4', '.mov', '.mkv', '.avi', '.wmv', '.m4v', '.webm'] },
  audio: { label: 'Musiikki', ext: ['.mp3', '.flac', '.wav', '.m4a', '.aac', '.ogg', '.wma'] },
  docs: { label: 'Asiakirjat', ext: ['.pdf', '.docx', '.doc', '.xlsx', '.xls', '.pptx', '.ppt', '.txt', '.odt', '.rtf'] },
  archives: { label: 'Arkistot ja asennustiedostot', ext: ['.zip', '.rar', '.7z', '.iso', '.exe', '.msi'] }
}

export default function Duplicates() {
  const { confirm, toast } = useApp()
  const [stage, setStage] = useState<'landing' | 'setup' | 'scan' | 'result'>('landing')
  const [roots, setRoots] = useState<string[]>([])
  const [minMb, setMinMb] = useState(1)
  const [type, setType] = useState('all')
  const [hidden, setHidden] = useState(false)
  const [progress, setProgress] = useState({ phase: '', done: 0, total: 0 })
  const [result, setResult] = useState<DuplicateResult | null>(null)
  const [marked, setMarked] = useState<Record<string, boolean>>({})

  useEffect(() => {
    window.api.files.defaultRoots().then(setRoots)
    return window.api.files.onProgress(setProgress)
  }, [])

  const scan = async () => {
    setStage('scan')
    setMarked({})
    const r = await window.api.files.duplicates({ roots, minSizeBytes: minMb * 1024 * 1024, extensions: TYPES[type].ext, includeHidden: hidden })
    setResult(r)
    setStage('result')
  }

  const autoSelect = () => {
    if (!result) return
    const m: Record<string, boolean> = {}
    // Säilytetään vanhin kopio (alkuperäinen), merkitään muut poistettaviksi.
    for (const g of result.groups) g.files.slice(1).forEach((f) => (m[f.path] = true))
    setMarked(m)
  }

  const markedPaths = Object.keys(marked).filter((p) => marked[p])
  const markedBytes = useMemo(() => {
    if (!result) return 0
    const sizes = new Map(result.groups.flatMap((g) => g.files.map((f) => [f.path, f.size] as const)))
    return markedPaths.reduce((a, p) => a + (sizes.get(p) ?? 0), 0)
  }, [markedPaths.join('|'), result])

  const removeMarked = async () => {
    if (!result) return
    const wholeGroup = result.groups.find((g) => g.files.every((f) => marked[f.path]))
    if (wholeGroup) {
      const ok = await confirm({ title: 'Kaikki kopiot valittu', text: `Olet merkinnyt kaikki tiedoston ${baseName(wholeGroup.files[0].path)} kopiot. Jatketaanko silti?`, ok: 'Jatka', danger: true })
      if (!ok) return
    }
    const ok = await confirm({ title: `Siirretäänkö ${markedPaths.length} tiedostoa roskakoriin?`, text: `Vapautuu ${fmtBytes(markedBytes)}. Tiedostot voi palauttaa roskakorista.`, ok: 'Siirrä roskakoriin' })
    if (!ok) return
    const n = await window.api.sys.trash(markedPaths)
    toast(`${n} tiedostoa siirretty roskakoriin`)
    const gone = new Set(markedPaths)
    const groups = result.groups.map((g) => ({ ...g, files: g.files.filter((f) => !gone.has(f.path)) })).filter((g) => g.files.length > 1)
    setResult({ ...result, groups, wastedBytes: groups.reduce((a, g) => a + g.size * (g.files.length - 1), 0) })
    setMarked({})
  }

  if (stage === 'landing')
    return (
      <div className="page">
        <Landing
          title="Kaksoiskappalehaku"
          desc="Vapauta arvokasta levytilaa poistamalla tarpeettomat tiedostot ja tiedostojen kaksoiskappaleet."
          icon={FileSearch}
          features={[
            { icon: FileSearch, title: 'Puhdista levytila', text: 'Etsi samansisältöisiä tiedostoja, joita kertyy ajan myötä – myös eri nimillä.' },
            { icon: Brush, title: 'Puhdista tarkemmin ja turvallisemmin', text: 'Tiedostot verrataan sisällön perusteella ja poistetut siirretään roskakoriin, josta ne voi palauttaa.' }
          ]}
          cta="Aloita nyt"
          onCta={() => setStage('setup')}
        />
      </div>
    )

  if (stage === 'scan')
    return (
      <div className="page">
        <Busy label={`${progress.phase}${progress.total ? ` (${fmtNum(progress.done)}/${fmtNum(progress.total)})` : ''}`} value={progress.total ? progress.done / progress.total : undefined} />
        <div style={{ textAlign: 'center' }}>
          <button className="btn ghost" onClick={() => window.api.files.cancel()}>Keskeytä</button>
        </div>
      </div>
    )

  if (stage === 'setup' || !result)
    return (
      <div className="page">
        <h1 className="page-title">Kaksoiskappalehaku</h1>
        <p className="page-desc">Valitse kansiot ja suodattimet.</p>
        <div className="card" style={{ maxWidth: 760 }}>
          <div className="field">
            <label className="lbl">Haettavat kansiot</label>
            {roots.map((r) => (
              <div className="row-gap" key={r} style={{ padding: '5px 0' }}>
                <FolderOpen size={16} className="muted" /> <span style={{ flex: 1 }}>{r}</span>
                <button className="icon-btn" onClick={() => setRoots(roots.filter((x) => x !== r))} title="Poista"><X size={14} /></button>
              </div>
            ))}
            <button className="btn ghost sm" style={{ marginTop: 8 }} onClick={async () => {
              const add = await window.api.sys.pickFolder()
              setRoots([...new Set([...roots, ...add])])
            }}>
              <FolderPlus size={14} /> Lisää kansio
            </button>
          </div>
          <div className="grid c3">
            <div className="field">
              <label className="lbl">Tiedostotyyppi</label>
              <select className="select" style={{ minWidth: 0, width: '100%' }} value={type} onChange={(e) => setType(e.target.value)}>
                {Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
            <div className="field">
              <label className="lbl">Vähimmäiskoko</label>
              <select className="select" style={{ minWidth: 0, width: '100%' }} value={minMb} onChange={(e) => setMinMb(Number(e.target.value))}>
                {[0.01, 0.1, 1, 10, 100].map((m) => <option key={m} value={m}>{m < 1 ? `${m * 1024} kt` : `${m} Mt`}</option>)}
              </select>
            </div>
            <div className="field">
              <label className="lbl">Lisäasetukset</label>
              <label className="check" style={{ padding: '8px 0' }}>
                <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} /> Sisällytä piilotiedostot
              </label>
            </div>
          </div>
          <button className="btn" disabled={!roots.length} onClick={scan}><FileSearch size={16} /> Etsi kaksoiskappaleet</button>
        </div>
      </div>
    )

  return (
    <div className="page">
      <div className="toolbar">
        <div>
          <h1 className="page-title" style={{ marginBottom: 2 }}>{fmtNum(result.groups.length)} kaksoiskappaleryhmää</h1>
          <div className="muted">{fmtBytes(result.wastedBytes)} hukkatilaa · {fmtNum(result.scannedFiles)} tiedostoa tarkistettu</div>
        </div>
        <span className="spacer" />
        <button className="btn ghost sm" onClick={() => setStage('setup')}>Uusi haku</button>
        <button className="btn ghost sm" onClick={autoSelect} disabled={!result.groups.length}><Wand2 size={14} /> Valitse automaattisesti</button>
        <button className="btn sm danger" disabled={!markedPaths.length} onClick={removeMarked}>
          <Trash2 size={14} /> Roskakoriin ({markedPaths.length}, {fmtBytes(markedBytes)})
        </button>
      </div>
      <p className="muted small" style={{ marginTop: -6 }}>Automaattinen valinta säilyttää jokaisesta ryhmästä vanhimman kopion.</p>


      <div style={{ marginTop: 18 }}>
        {result.groups.slice(0, 500).map((g) => (
          <div className="dup-group" key={g.hash + g.files[0].path}>
            <div className="dup-head">
              <span style={{ flex: 1 }}>{baseName(g.files[0].path)}</span>
              <span className="muted small">{g.files.length} kopiota · {fmtBytes(g.size)} / kpl</span>
            </div>
            {g.files.map((f, i) => (
              <label className="dup-file" key={f.path}>
                <input type="checkbox" checked={!!marked[f.path]} onChange={(e) => setMarked({ ...marked, [f.path]: e.target.checked })} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ wordBreak: 'break-all' }}>{dirName(f.path)}</span>
                  {i === 0 && <span className="tag" style={{ marginLeft: 8, fontSize: 11, color: 'var(--ok)' }}>vanhin</span>}
                </span>
                <span className="muted small">{fmtDate(f.modified)}</span>
                <button className="icon-btn" title="Näytä kansiossa" onClick={(e) => (e.preventDefault(), window.api.sys.showItem(f.path))}><FolderOpen size={14} /></button>
              </label>
            ))}
          </div>
        ))}
        {result.groups.length > 500 && <p className="muted">Näytetään 500 suurinta ryhmää.</p>}
        {result.groups.length === 0 && <p className="muted">Kaksoiskappaleita ei löytynyt. 🎉</p>}
      </div>
    </div>
  )
}
