import { NavLink, useNavigate } from 'react-router-dom'
import { focusRing } from './focus'
import { HomeIcon, PatternsIcon, ReportIcon } from './icons'

function Tab({ to, label, icon }) {
  const Icon = icon
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        `flex flex-1 flex-col items-center justify-center gap-1 h-full text-xs font-semibold rounded-field ${
          isActive ? 'text-ink' : 'text-muted'
        } ${focusRing}`
      }
    >
      <Icon />
      <span>{label}</span>
    </NavLink>
  )
}

export default function TabBar() {
  const navigate = useNavigate()

  return (
    <nav
      aria-label="Main"
      className="fixed bottom-0 inset-x-0 z-30 h-[84px] bg-surface border-t border-line"
    >
      <div className="app-column relative flex items-stretch h-full pb-3">
        {/* Left half: Home, Patterns. Right half: Report. "+" sits exactly in the centre. */}
        <div className="flex flex-1 pr-8">
          <Tab to="/dashboard" label="Home" icon={HomeIcon} />
          <Tab to="/patterns" label="Patterns" icon={PatternsIcon} />
        </div>
        <div className="flex flex-1 pl-8">
          <Tab to="/weekly-report" label="Report" icon={ReportIcon} />
        </div>

        <button
          type="button"
          aria-label="Log a transaction"
          onClick={() => navigate('/log')}
          className={`absolute left-1/2 -translate-x-1/2 -top-7 size-14 rounded-pill bg-primary text-white flex items-center justify-center cursor-pointer ${focusRing}`}
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
      </div>
    </nav>
  )
}
