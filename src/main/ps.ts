import { spawn } from 'child_process'

/**
 * Ajaa PowerShell-skriptin ja palauttaa stdoutin tekstinä.
 * Skripti välitetään -EncodedCommand-parametrina, jolloin lainausmerkit eivät riko komentoa.
 */
export function runPowerShell(script: string, timeoutMs = 120_000): Promise<string> {
  const full = `$ProgressPreference='SilentlyContinue'; [Console]::OutputEncoding=[System.Text.Encoding]::UTF8; ${script}`
  const encoded = Buffer.from(full, 'utf16le').toString('base64')
  return new Promise((resolve, reject) => {
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
      { windowsHide: true }
    )
    let out = ''
    let err = ''
    const timer = setTimeout(() => {
      child.kill()
      reject(new Error('PowerShell-komento aikakatkaistiin'))
    }, timeoutMs)
    child.stdout.on('data', (d) => (out += d.toString('utf8')))
    child.stderr.on('data', (d) => (err += d.toString('utf8')))
    child.on('error', (e) => {
      clearTimeout(timer)
      reject(e)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      if (code !== 0 && !out.trim()) reject(new Error(err.trim() || `PowerShell päättyi koodilla ${code}`))
      else resolve(out)
    })
  })
}

/** Ajaa skriptin, jonka tulos muunnetaan JSONiksi, ja palauttaa aina taulukon. */
export async function psJson<T>(script: string, timeoutMs?: number): Promise<T[]> {
  const out = await runPowerShell(`$__r = @(& { ${script} }); ConvertTo-Json -InputObject $__r -Depth 5 -Compress`, timeoutMs)
  const text = out.trim()
  if (!text) return []
  const parsed = JSON.parse(text)
  if (parsed === null) return []
  return Array.isArray(parsed) ? parsed : [parsed]
}

/** Lainaa merkkijonon PowerShellin yksinkertaisiin lainausmerkkeihin. */
export function psQuote(s: string): string {
  return `'${s.replace(/'/g, "''")}'`
}
