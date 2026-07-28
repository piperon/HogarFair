import { NavLink } from 'react-router-dom';
import { IconChart, IconBroom, IconCart, IconUser } from './Icons.jsx';

const items = [
  { to: '/', label: 'Balance', Icon: IconChart, end: true },
  { to: '/tareas', label: 'Tareas', Icon: IconBroom },
  { to: '/mis-tareas', label: 'Mis tareas', Icon: IconUser },
  { to: '/compras', label: 'Compras', Icon: IconCart },
];

export default function BottomNav() {
  return (
    <nav
      className="fixed bottom-0 inset-x-0 z-40 border-t border-ink-800 bg-ink-900/95 backdrop-blur
                 pb-[env(safe-area-inset-bottom)]"
    >
      <div className="mx-auto max-w-md grid grid-cols-4">
        {items.map(({ to, label, Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex flex-col items-center gap-1 py-3 text-xs transition ${
                isActive ? 'text-accent-soft' : 'text-slate-500'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <Icon width={22} height={22} strokeWidth={isActive ? 2.2 : 1.8} />
                <span>{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
