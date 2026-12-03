export function fmtBytes(b: number, digits = 1): string {
  if (!b || b < 0) return '0 t'
  const units = ['t', 'kt', 'Mt', 'Gt', 'Tt']
  let i = 0
  let v = b
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i++
  }
  const s = i === 0 ? String(Math.round(v)) : v.toFixed(v >= 100 ? 0 : digits)
  return `${s.replace('.', ',')} ${units[i]}`
}

export function fmtNum(n: number): string {
  return n.toLocaleString('fi-FI')
}

export function fmtDate(iso: string): string {
  if (!iso) return '–'
  const d = new Date(iso)
  return isNaN(d.getTime()) ? iso : d.toLocaleDateString('fi-FI')
}

export const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36)

export function baseName(p: string): string {
  return p.split(/[\\/]/).pop() ?? p
}

export function dirName(p: string): string {
  const i = Math.max(p.lastIndexOf('\\'), p.lastIndexOf('/'))
  return i > 0 ? p.slice(0, i) : p
}
