import { useEffect, useState, useCallback } from 'react';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { useRealtime } from '../context/RealtimeContext.jsx';
import NotifyPrompt from '../components/NotifyPrompt.jsx';
import { IconLogout, IconUsers, IconRepeat, IconSun, IconMoon } from '../components/Icons.jsx';

const REC_LABEL = { daily: 'Diario', weekly: 'Semanal', monthly: 'Mensual', none: 'Único' };

function BalanceBar({ members }) {
  const total = members.reduce((s, m) => s + m.points, 0);
  const a = members[0];
  const b = members[1];
  const aShare = total > 0 ? (a?.points / total) * 100 : 50;

  return (
    <div>
      <div className="flex justify-between text-sm mb-2">
        <span className="font-semibold text-accent-soft">{a?.username ?? '—'}</span>
        <span className="font-semibold text-sky-400">{b?.username ?? 'Sin pareja'}</span>
      </div>
      <div className="h-4 rounded-full overflow-hidden bg-ink-800 flex">
        <div className="bg-accent transition-all duration-500" style={{ width: `${aShare}%` }} />
        <div className="bg-sky-500 transition-all duration-500" style={{ width: `${100 - aShare}%` }} />
      </div>
      <div className="flex justify-between text-xs text-slate-400 mt-2">
        <span>{a?.points ?? 0} pts · {a ? Math.round(aShare) : 0}%</span>
        <span>{b?.points ?? 0} pts · {b ? Math.round(100 - aShare) : 0}%</span>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { logout, refreshUser } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [balance, setBalance] = useState(null);
  const [household, setHousehold] = useState(null);
  const [members, setMembers] = useState([]);
  const [history, setHistory] = useState([]);

  const load = useCallback(async () => {
    const [b, h, hist] = await Promise.all([
      api.get('/api/tasks/balance'),
      api.get('/api/household'),
      api.get('/api/tasks/history?limit=8'),
    ]);
    setBalance(b);
    setHousehold(h.household);
    setMembers(h.members);
    setHistory(hist.history);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  useRealtime(
    useCallback(
      (ev) => {
        if (ev.type === 'tasks:changed' || ev.type === 'task:completed') load().catch(() => {});
      },
      [load]
    )
  );

  async function leave() {
    if (!confirm('¿Salir de este hogar? Si eres el último, se borrarán sus datos.')) return;
    const data = await api.post('/api/household/leave');
    if (data.token) localStorage.setItem('hogar_token', data.token);
    await refreshUser();
  }

  const diff = balance
    ? Math.abs((balance.members[0]?.points ?? 0) - (balance.members[1]?.points ?? 0))
    : 0;

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold">{household?.name ?? 'Hogar'}</h1>
          <p className="text-slate-400 text-sm">Balance de esta semana</p>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={toggleTheme}
            className="text-slate-500 hover:text-slate-300 p-2"
            title={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
          >
            {theme === 'dark' ? <IconSun width={20} height={20} /> : <IconMoon width={20} height={20} />}
          </button>
          <button onClick={logout} className="text-slate-500 hover:text-slate-300 p-2" title="Cerrar sesión">
            <IconLogout width={20} height={20} />
          </button>
        </div>
      </header>

      {/* Activar notificaciones locales */}
      <NotifyPrompt />

      {/* Invitación a la pareja */}
      {members.length < 2 && household && (
        <div className="card p-4 border-accent/30 bg-accent/5">
          <p className="text-sm text-slate-300 flex items-center gap-2 mb-2">
            <IconUsers width={18} height={18} className="text-accent-soft" />
            Invita a tu pareja con este código:
          </p>
          <div className="text-center text-2xl font-mono tracking-[0.4em] text-accent-soft py-2">
            {household.invite_code}
          </div>
        </div>
      )}

      {/* Balance 50/50 */}
      <div className="card p-5">
        {balance && <BalanceBar members={padMembers(balance.members)} />}
        <div className="mt-4 pt-4 border-t border-ink-800 text-center">
          <p className="text-3xl font-bold">{balance?.total_points ?? 0}</p>
          <p className="text-xs text-slate-400">puntos completados esta semana</p>
          {balance && balance.total_points > 0 && (
            <p className={`text-xs mt-2 ${diff <= 3 ? 'text-emerald-400' : 'text-amber-400'}`}>
              {diff <= 3 ? '¡Bien repartido! 🎉' : `Diferencia de ${diff} pts`}
            </p>
          )}
        </div>
      </div>

      {/* Historial reciente */}
      <div>
        <h2 className="text-sm font-semibold text-slate-300 mb-2 flex items-center gap-2">
          <IconRepeat width={16} height={16} /> Actividad reciente
        </h2>
        <div className="card divide-y divide-ink-800">
          {history.length === 0 && (
            <p className="p-4 text-sm text-slate-500 text-center">Aún no hay tareas completadas.</p>
          )}
          {history.map((h) => (
            <div key={h.id} className="flex items-center justify-between p-3">
              <div>
                <p className="text-sm text-slate-200">{h.title}</p>
                <p className="text-xs text-slate-500">
                  {h.username} · {fmt(h.completed_at)}
                </p>
              </div>
              <span className="chip bg-accent/15 text-accent-soft">+{h.points}</span>
            </div>
          ))}
        </div>
      </div>

      <button onClick={leave} className="btn-ghost w-full text-red-300/80 hover:text-red-300">
        Salir del hogar
      </button>
    </div>
  );
}

// Garantiza 2 posiciones para el gráfico (la 2ª vacía si aún no hay pareja)
function padMembers(members) {
  const m = [...members];
  while (m.length < 2) m.push({ username: null, points: 0 });
  return m;
}

function fmt(sql) {
  const d = new Date(sql.replace(' ', 'T') + 'Z');
  return d.toLocaleDateString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
