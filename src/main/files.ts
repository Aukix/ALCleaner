import fs from 'fs'
import fsp from 'fs/promises'
import path from 'path'
import os from 'os'
import crypto from 'crypto'
import type { CloudFolder, DuplicateGroup, DuplicateOptions, DuplicateResult, LargeFile } from '@shared/types'
import { psJson, psQuote, runPowerShell } from './ps'

export type FileProgress = (phase: string, done: number, total: number) => void

const SKIP_DIRS = new Set(['$recycle.bin', 'system volume information', 'windows', 'program files', 'program files (x86)', 'programdata', 'node_modules', '.git', 'appdata'])

let cancelFlag = false
export function cancelFileScan(): void {
  cancelFlag = true
}

export function defaultScanRoots(): string[] {
  const h = os.homedir()
  return ['Downloads', 'Documents', 'Pictures', 'Desktop', 'Videos', 'Music'].map((d) => path.join(h, d)).filter((p) => fs.existsSync(p))
}

interface Entry {
  path: string
  size: number
  mtime: number
}

async function walk(dir: string, opts: DuplicateOptions, out: Entry[], skip: Set<string>, depth = 0): Promise<void> {
  if (cancelFlag || depth > 30) return
  let entries: fs.Dirent[]
  try {
    entries = await fsp.readdir(dir, { withFileTypes: true })
  } catch {
    return
  }
  for (const e of entries) {
    if (cancelFlag) return
    if (!opts.includeHidden && e.name.startsWith('.')) continue
    const full = path.join(dir, e.name)
    if (e.isSymbolicLink()) continue
    if (e.isDirectory()) {
      if (SKIP_DIRS.has(e.name.toLowerCase())) continue
      await walk(full, opts, out, skip, depth + 1)
    } else if (e.isFile()) {
      if (skip.has(full.toLowerCase())) continue
      if (opts.extensions?.length && !opts.extensions.includes(path.extname(e.name).toLowerCase())) continue
      try {
        const st = await fsp.stat(full)
        if (st.size >= opts.minSizeBytes && st.size > 0) out.push({ path: full, size: st.size, mtime: st.mtimeMs })
      } catch {
        /* ohitetaan */
      }
    }
  }
}

async function hashFile(file: string, partial: boolean): Promise<string> {
  const h = crypto.createHash('sha1')
  if (partial) {
    const fd = await fsp.open(file, 'r')
    try {
      const st = await fd.stat()
      const chunk = 64 * 1024
      const buf = Buffer.alloc(Math.min(chunk, st.size))
      await fd.read(buf, 0, buf.length, 0)
      h.update(buf)
      if (st.size > chunk * 2) {
        const tail = Buffer.alloc(chunk)
        await fd.read(tail, 0, chunk, st.size - chunk)
        h.update(tail)
      }
    } finally {
      await fd.close()
    }
    return h.digest('hex')
  }
  return new Promise((resolve, reject) => {
    fs.createReadStream(file, { highWaterMark: 1024 * 1024 })
      .on('data', (d) => h.update(d))
      .on('end', () => resolve(h.digest('hex')))
      .on('error', reject)
  })
}

async function groupDuplicates(entries: Entry[], progress?: FileProgress): Promise<DuplicateGroup[]> {
  const bySize = new Map<number, Entry[]>()
  for (const e of entries) {
    const l = bySize.get(e.size)
    l ? l.push(e) : bySize.set(e.size, [e])
  }
  const candidates = [...bySize.values()].filter((l) => l.length > 1)
  const total = candidates.reduce((a, l) => a + l.length, 0)
  let done = 0
  const groups: DuplicateGroup[] = []
  for (const list of candidates) {
    if (cancelFlag) break
    const byPartial = new Map<string, Entry[]>()
    for (const e of list) {
      try {
        const k = await hashFile(e.path, true)
        const l = byPartial.get(k)
        l ? l.push(e) : byPartial.set(k, [e])
      } catch {
        /* lukittu */
      }
      progress?.('Verrataan tiedostoja', ++done, total)
    }
    for (const plist of byPartial.values()) {
      if (plist.length < 2) continue
      const byFull = new Map<string, Entry[]>()
      for (const e of plist) {
        if (cancelFlag) break
        try {
          // Pienet tiedostot on jo luettu kokonaan osittaisessa tiivisteessä.
          const k = e.size <= 128 * 1024 ? 'p' : await hashFile(e.path, false)
          const l = byFull.get(k)
          l ? l.push(e) : byFull.set(k, [e])
        } catch {
          /* lukittu */
        }
      }
      for (const [hash, fl] of byFull) {
        if (fl.length < 2) continue
        groups.push({
          hash,
          size: fl[0].size,
          files: fl.sort((a, b) => a.mtime - b.mtime).map((f) => ({ path: f.path, size: f.size, modified: new Date(f.mtime).toISOString() }))
        })
      }
    }
  }
  return groups.sort((a, b) => b.size * (b.files.length - 1) - a.size * (a.files.length - 1))
}

export async function findDuplicates(opts: DuplicateOptions, progress?: FileProgress, skip = new Set<string>()): Promise<DuplicateResult> {
  cancelFlag = false
  const start = Date.now()
  const entries: Entry[] = []
  for (const root of opts.roots) {
    progress?.(`Luetaan ${root}`, entries.length, 0)
    await walk(root, opts, entries, skip)
  }
  const groups = await groupDuplicates(entries, progress)
  return {
    groups,
    scannedFiles: entries.length,
    wastedBytes: groups.reduce((a, g) => a + g.size * (g.files.length - 1), 0),
    durationMs: Date.now() - start
  }
}

// ---------------------------------------------------------------- Pilvikansiot

export function detectCloudFolders(): CloudFolder[] {
  const h = os.homedir()
  const found: CloudFolder[] = []
  const add = (provider: string, p?: string) => {
    if (!p || found.some((f) => f.path.toLowerCase() === p.toLowerCase())) return
    found.push({ provider, path: p, exists: fs.existsSync(p) })
  }
  add('OneDrive (henkilökohtainen)', process.env.OneDriveConsumer)
  add('OneDrive (työ/koulu)', process.env.OneDriveCommercial)
  add('OneDrive', process.env.OneDrive)
  add('Dropbox', path.join(h, 'Dropbox'))
  try {
    const info = JSON.parse(fs.readFileSync(path.join(process.env.LOCALAPPDATA ?? '', 'Dropbox', 'info.json'), 'utf8'))
    for (const v of Object.values(info) as { path?: string }[]) add('Dropbox', v.path)
  } catch {
    /* ei Dropboxia */
  }
  add('iCloud Drive', path.join(h, 'iCloudDrive'))
  add('Google Drive', path.join(h, 'Google Drive'))
  for (const letter of 'DEFGHIJKLMNOPQRSTUVWXYZ') {
    for (const name of ['My Drive', 'Oma Drive']) {
      const p = `${letter}:\\${name}`
      try {
        if (fs.existsSync(p)) add('Google Drive', p)
      } catch {
        /* ei asemaa */
      }
    }
  }
  return found.filter((f) => f.exists)
}

export interface CloudScan {
  folder: CloudFolder
  localBytes: number
  onlineOnlyBytes: number
  localFiles: number
  onlineOnlyFiles: number
  largest: (LargeFile & { onlineOnly: boolean })[]
  duplicates: DuplicateGroup[]
}

/**
 * Pilvitiedostoja ei lueta Nodella suoraan, koska "vain verkossa" -paikkamerkin lukeminen
 * käynnistäisi latauksen. PowerShell kertoo attribuutit, joten tiivisteet lasketaan vain paikallisista.
 */
export async function scanCloudFolder(folder: CloudFolder, progress?: FileProgress): Promise<CloudScan> {
  cancelFlag = false
  progress?.(`Luetaan ${folder.provider}`, 0, 0)
  const rows = await psJson<{ p: string; s: number; m: string; a: number }>(
    `Get-ChildItem -LiteralPath ${psQuote(folder.path)} -Recurse -File -Force -ErrorAction SilentlyContinue | ForEach-Object {
       [pscustomobject]@{ p=$_.FullName; s=[int64]$_.Length; m=$_.LastWriteTime.ToString('o'); a=[int64]$_.Attributes } }`,
    10 * 60_000
  )
  const ONLINE = 0x400000 | 0x40000 | 0x1000 // RecallOnDataAccess | RecallOnOpen | Offline
  let localBytes = 0, onlineBytes = 0, localFiles = 0, onlineFiles = 0
  const local: Entry[] = []
  const all: (LargeFile & { onlineOnly: boolean })[] = []
  for (const r of rows) {
    const online = (r.a & ONLINE) !== 0
    if (online) {
      onlineBytes += r.s
      onlineFiles++
    } else {
      localBytes += r.s
      localFiles++
      if (r.s >= 1024 * 1024) local.push({ path: r.p, size: r.s, mtime: Date.parse(r.m) })
    }
    all.push({ path: r.p, size: r.s, modified: r.m, onlineOnly: online })
  }
  const largest = all.sort((a, b) => b.size - a.size).slice(0, 100)
  const duplicates = await groupDuplicates(local, progress)
  return {
    folder: { ...folder, sizeBytes: localBytes + onlineBytes, files: rows.length },
    localBytes,
    onlineOnlyBytes: onlineBytes,
    localFiles,
    onlineOnlyFiles: onlineFiles,
    largest,
    duplicates
  }
}

/** "Vapauta tilaa": merkitsee tiedostot vain verkossa säilytettäviksi (OneDrive Files On-Demand). */
export async function freeUpCloudFiles(paths: string[]): Promise<number> {
  let ok = 0
  for (const p of paths) {
    try {
      await runPowerShell(`& attrib.exe -P +U ${psQuote(p)}`, 60_000)
      ok++
    } catch {
      /* ohitetaan */
    }
  }
  return ok
}
