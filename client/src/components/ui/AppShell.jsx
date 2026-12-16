import { useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Offline } from '../EmptyState'
import useOnline from '../../hooks/useOnline'
import Button from './Button'
import TabBar from './TabBar'
import Wordmark from './Wordmark'
import { focusRing } from './focus'
import { HomeIcon, PatternsIcon, ReportIcon, LogOutIcon } from './icons'
import { logOut } from '../../lib/auth'

const NAV = [
  { to: '/dashboard', label: 'Home', icon: HomeIcon },
  { to: '/patterns', label: 'Patterns', icon: PatternsIcon },
  { to: '/weekly-report', label: 'Report', icon: ReportIcon },
]

const REFRESH_ON_RECONNECT = ['/dashboard', '/patterns', '/weekly-report', '/transactions']

function SideNavItem({ to, label, icon }) {
  const Icon = icon
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        `flex items-center gap-3 h-11 px-4 rounded-pill text-base font-semibold transition-colors ${
          isActive ? 'text-primary bg-[#F1ECF8]' : 'text-muted hover:text-ink'
        } ${focusRing}`
      }
    >
      <Icon />
      <span>{label}</span>
    </NavLink>
  )
}

// Logged-in layout.
//   < 768px : the screen as-is, with the bottom TabBar.
//   >= 768px: a 240px left sidebar; content capped at 1120px with 32px padding.
export default function AppShell({ children }) {
  const navigate = useNavigate()
  // Log is a focused task with its own pinned Save button, so phones get no TabBar there.
  const { pathname } = useLocation()
  const focusedTask = pathname === '/log'

  // Offline: the Cat says so above the screen, which keeps whatever it last loaded.
  // Back online: data screens remount (and refetch). Screens with forms are left alone
  // so nothing typed is lost.
  const online = useOnline()
  const [prevOnline, setPrevOnline] = useState(online)
  const [reconnects, setReconnects] = useState(0)
  if (online !== prevOnline) {
    setPrevOnline(online)
    if (online) setReconnects(n => n + 1)
  }
  const outletKey = REFRESH_ON_RECONNECT.includes(pathname) ? `${pathname}#${reconnects}` : pathname

  return (
    <div className="min-h-screen bg-bg">
      <aside
        aria-label="Sidebar"
        className="hidden md:flex fixed inset-y-0 left-0 z-30 w-60 flex-col gap-8 bg-surface border-r border-line px-5 py-8"
      >
        <Wordmark className="px-4" />
        <nav aria-label="Main" className="flex flex-col gap-1">
          {NAV.map(item => <SideNavItem key={item.to} {...item} />)}
        </nav>
        <Button onClick={() => navigate('/log')}>+ Log a spend</Button>
        <button
          type="button"
          onClick={() => logOut(navigate)}
          className={`mt-auto flex items-center gap-3 h-11 px-4 rounded-pill text-base font-semibold text-muted hover:text-ink cursor-pointer ${focusRing}`}
        >
          <LogOutIcon />
          <span>Log out</span>
        </button>
      </aside>

      <div className={`${focusedTask ? '' : 'pb-[100px]'} md:pb-0 md:pl-60`}>
        <div className="md:max-w-[1120px] md:mx-auto md:p-8">
          {!online && (
            <div className="app-column pt-5 md:max-w-none md:px-0 md:pt-0 md:mb-6">
              <Offline />
            </div>
          )}
          {children ?? <Outlet key={outletKey} />}
        </div>
      </div>

      {!focusedTask && (
        <div className="md:hidden">
          <TabBar />
        </div>
      )}
    </div>
  )
}
