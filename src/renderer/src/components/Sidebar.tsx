import { useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import {
  BrushCleaning, Cloud, Cpu, Files, HardDriveDownload, HeartPulse, LifeBuoy, Menu,
  MonitorCog, Rocket, Settings, Sparkles, Trash2, UserCog, Wrench, Zap
} from 'lucide-react'
import { PageId, useApp } from '../context'

interface Item {
  id: PageId
  label: string
  icon: LucideIcon
  badge?: number
  dot?: boolean
}
interface Group {
  id: string
  label: string
  icon: LucideIcon
  items: Item[]
  badge?: number
  dot?: boolean
}

export function Sidebar({ onToggle }: { onToggle: () => void }) {
  const { page, go, perfCount, sys } = useApp()
  const groups: Group[] = [
    {
      id: 'clean',
      label: 'Poista tarpeettomia tiedostoja',
      icon: BrushCleaning,
      items: [
        { id: 'health', label: 'Health Check', icon: HeartPulse },
        { id: 'clean', label: 'Mukautettu puhdistus', icon: Sparkles },
        { id: 'uninstall', label: 'Asennuksen poisto', icon: Trash2 },
        { id: 'duplicates', label: 'Kaksoiskappalehaku', icon: Files },
        { id: 'cloud', label: 'Pilviaseman puhdistus', icon: Cloud }
      ]
    },
    {
      id: 'speed',
      label: 'Nopeuta PC:täni',
      icon: Rocket,
      badge: perfCount || undefined,
      dot: perfCount > 0,
      items: [
        { id: 'performance', label: 'Suorituskyvyn optimoija', icon: Zap, badge: perfCount || undefined, dot: perfCount > 0 },
        { id: 'startup', label: 'Käynnistyksen hallinta', icon: MonitorCog }
      ]
    },
    {
      id: 'fix',
      label: 'Korjaa ja päivitä',
      icon: Wrench,
      items: [
        { id: 'software', label: 'Ohjelmistopäivittäjä', icon: HardDriveDownload },
        { id: 'drivers', label: 'Ajuripäivittäjä', icon: Cpu }
      ]
    },
    {
      id: 'manage',
      label: 'Hallitse & Mukauta',
      icon: UserCog,
      items: [
        { id: 'settings', label: 'Asetukset', icon: Settings },
        { id: 'help', label: 'Ohje', icon: LifeBuoy }
      ]
    }
  ]
  const activeGroup = groups.find((g) => g.items.some((i) => i.id === page))?.id
  const [open, setOpen] = useState<Record<string, boolean>>({ clean: true, speed: true, fix: true })

  return (
    <nav className="sidebar">
      <button className="side-toggle" onClick={onToggle} title="Pienennä / laajenna valikko">
        <Menu size={20} />
      </button>
      {groups.map((g) => {
        const isOpen = g.id in open ? open[g.id] : activeGroup === g.id
        return (
          <div className="nav-group" key={g.id}>
            <button
              className={`nav-head${activeGroup === g.id ? ' active' : ''}`}
              onClick={() => {
                if (activeGroup === g.id) setOpen({ ...open, [g.id]: !isOpen })
                else {
                  setOpen({ ...open, [g.id]: true })
                  go(g.items[0].id)
                }
              }}
              title={g.label}
            >
              <span className="ico">
                <g.icon size={20} strokeWidth={1.7} />
                {g.dot && <span className="dot" />}
              </span>
              <span className="label">{g.label}</span>
              {g.badge ? <span className="badge">{g.badge}</span> : null}
            </button>
            {isOpen && (
              <div className="nav-items">
                {g.items.map((it) => (
                  <button key={it.id} className={`nav-item${page === it.id ? ' active' : ''}`} onClick={() => go(it.id)} title={it.label}>
                    <span className="ico" style={{ position: 'relative', display: 'grid' }}>
                      <it.icon size={18} strokeWidth={1.7} />
                      {it.dot && <span className="dot" />}
                    </span>
                    <span className="label">{it.label}</span>
                    {it.badge ? <span className="badge">{it.badge}</span> : null}
                  </button>
                ))}
              </div>
            )}
          </div>
        )
      })}
      <div className="side-footer">
        {sys && <div>{sys.isAdmin ? 'Järjestelmänvalvoja' : 'Normaali käyttäjä'} · v{sys.version}</div>}
      </div>
    </nav>
  )
}
