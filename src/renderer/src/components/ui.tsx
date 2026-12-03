import React, { useEffect, useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react'

export function Logo({ size = 20 }: { size?: number }) {
  return (
    <svg className="logo" width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <defs>
        <linearGradient id="alg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#22c3e6" />
          <stop offset="0.55" stopColor="#4f7cf7" />
          <stop offset="1" stopColor="#8b5cf6" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="30" height="30" rx="9" fill="url(#alg)" />
      <path d="M9 23 L14.5 9 L20 23 M11.3 18 H17.7" stroke="white" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M22 9 v9.5 a2.5 2.5 0 0 0 2.5 2.5" stroke="white" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <circle cx="25.5" cy="7.5" r="1.6" fill="white" />
    </svg>
  )
}

export function Spinner() {
  return <span className="spinner" />
}

export function Progress({ value, indeterminate }: { value?: number; indeterminate?: boolean }) {
  return (
    <div className={`progress${indeterminate ? ' indeterminate' : ''}`}>
      <i style={{ width: `${Math.round((value ?? 0) * 100)}%` }} />
    </div>
  )
}

export function Busy({ label, value }: { label: string; value?: number }) {
  return (
    <div className="busy-center">
      <Spinner />
      <div>{label}</div>
      <Progress value={value} indeterminate={value === undefined} />
    </div>
  )
}

export function Switch({ on, onChange, disabled }: { on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return <button className={`switch${on ? ' on' : ''}`} disabled={disabled} onClick={() => onChange(!on)} aria-pressed={on} />
}

const IMPACT_LABEL = { low: 'Matala', medium: 'Keskisuuri', high: 'Korkea', unknown: 'Tuntematon' }

export function Impact({ level }: { level: 'low' | 'medium' | 'high' | 'unknown' }) {
  const n = level === 'high' ? 3 : level === 'medium' ? 2 : level === 'low' ? 1 : 0
  return (
    <span className="impact">
      {[0, 1, 2].map((i) => (
        <i key={i} className={i < n ? 'on' : ''} />
      ))}
      <span>{IMPACT_LABEL[level]}</span>
    </span>
  )
}

export function Notice({ kind = 'info', children }: { kind?: 'info' | 'warn' | 'error'; children: React.ReactNode }) {
  const Icon = kind === 'error' ? XCircle : kind === 'warn' ? AlertTriangle : Info
  return (
    <div className={`notice ${kind === 'info' ? '' : kind}`}>
      <Icon size={18} className={kind === 'error' ? 'status-bad' : kind === 'warn' ? 'status-warn' : ''} />
      <div>{children}</div>
    </div>
  )
}

export function StatusIcon({ status }: { status?: 'ok' | 'partial' | 'failed' | 'empty' }) {
  if (status === 'failed')
    return (
      <span className="status-icon status-bad">
        <X size={14} strokeWidth={2.6} />
      </span>
    )
  if (status === 'partial') return <span className="status-icon status-warn" style={{ fontWeight: 800, fontSize: 13 }}>!</span>
  return (
    <span className="status-icon status-ok" style={{ border: 0 }}>
      <CheckCircle2 size={22} strokeWidth={1.6} />
    </span>
  )
}

export function AppIcon({ path, fallback: Fallback }: { path?: string; fallback: LucideIcon }) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    if (path) window.api.sys.icon(path).then((s) => alive && setSrc(s))
    return () => {
      alive = false
    }
  }, [path])
  return <span className="app-icon">{src ? <img src={src} alt="" /> : <Fallback size={18} />}</span>
}

/** Oma, yksinkertainen kuvitus laskeutumissivuille. */
export function Illustration({ icon: Icon, tone = 'blue', size = 300 }: { icon: LucideIcon; tone?: 'blue' | 'violet' | 'green' | 'warm'; size?: number }) {
  const c = {
    blue: ['#4f8df9', '#2f5fd0', '#9cc0ff'],
    violet: ['#8b5cf6', '#22c3e6', '#c4b5fd'],
    green: ['#34c38f', '#1f8f6a', '#a7f3d0'],
    warm: ['#f5a524', '#e5603b', '#fde68a']
  }[tone]
  const id = `ill-${tone}`
  return (
    <svg width={size} height={size * 0.82} viewBox="0 0 300 246" aria-hidden style={{ display: 'block', margin: '0 auto' }}>
      <defs>
        <radialGradient id={`${id}-bg`} cx="0.5" cy="0.45" r="0.6">
          <stop offset="0" stopColor={c[0]} stopOpacity="0.35" />
          <stop offset="1" stopColor={c[0]} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-c`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={c[0]} />
          <stop offset="1" stopColor={c[1]} />
        </linearGradient>
      </defs>
      <ellipse cx="150" cy="215" rx="120" ry="18" fill={c[1]} opacity="0.12" />
      <circle cx="150" cy="118" r="118" fill={`url(#${id}-bg)`} />
      <circle cx="150" cy="118" r="78" fill={`url(#${id}-c)`} />
      <circle cx="150" cy="118" r="78" fill="none" stroke={c[2]} strokeOpacity="0.5" strokeWidth="2" strokeDasharray="4 8" transform="rotate(-20 150 118)" />
      <circle cx="58" cy="70" r="7" fill={c[2]} opacity="0.7" />
      <circle cx="250" cy="160" r="10" fill={c[0]} opacity="0.5" />
      <circle cx="236" cy="52" r="4" fill={c[2]} />
      <path d="M248 88 l4 9 9 4 -9 4 -4 9 -4 -9 -9 -4 9 -4z" fill={c[2]} />
      <path d="M52 150 l3 6 6 3 -6 3 -3 6 -3 -6 -6 -3 6 -3z" fill={c[2]} opacity="0.8" />
      <rect x="196" y="176" width="44" height="10" rx="5" fill={c[0]} opacity="0.35" />
      <rect x="62" y="190" width="30" height="8" rx="4" fill={c[0]} opacity="0.3" />
      <foreignObject x="100" y="68" width="100" height="100">
        <div style={{ width: 100, height: 100, display: 'grid', placeItems: 'center', color: 'white' }}>
          <Icon size={58} strokeWidth={1.6} />
        </div>
      </foreignObject>
    </svg>
  )
}

export interface Feature {
  icon: LucideIcon
  title: string
  text: string
}

export function Landing(props: {
  title: string
  desc: string
  features: Feature[]
  cta: string
  onCta: () => void
  icon: LucideIcon
  tone?: 'blue' | 'violet' | 'green' | 'warm'
  extra?: React.ReactNode
}) {
  return (
    <>
      <h1 className="page-title">{props.title}</h1>
      <p className="page-desc">{props.desc}</p>
      <div className="landing">
        <div>
          <div className="landing-features">
            {props.features.map((f) => (
              <div className="feature" key={f.title}>
                <f.icon className="fi" size={34} strokeWidth={1.4} />
                <div>
                  <b>{f.title}</b>
                  <p>{f.text}</p>
                </div>
              </div>
            ))}
          </div>
          <button className="btn lg" onClick={props.onCta}>
            {props.cta}
          </button>
          {props.extra}
        </div>
        <Illustration icon={props.icon} tone={props.tone} />
      </div>
    </>
  )
}

export function SortTh<K extends string>(props: {
  k: K
  sort: { key: K; dir: 1 | -1 }
  setSort: (s: { key: K; dir: 1 | -1 }) => void
  children: React.ReactNode
  className?: string
}) {
  const active = props.sort.key === props.k
  return (
    <th
      className={`sortable ${props.className ?? ''}`}
      onClick={() => props.setSort({ key: props.k, dir: active ? (props.sort.dir === 1 ? -1 : 1) : -1 })}
    >
      {props.children} {active ? (props.sort.dir === 1 ? '▲' : '▼') : <span className="faint">⇅</span>}
    </th>
  )
}
