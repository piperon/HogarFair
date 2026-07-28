import { useEffect, useState, useCallback } from 'react';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useRealtime } from '../context/RealtimeContext.jsx';
import { IconCheck, IconRepeat, IconUser } from '../components/Icons.jsx';

const REC_LABEL = { daily: 'Diario', weekly: 'Semanal', monthly: 'Mensual', none: 'Único' };
const STATUS_LABEL = { pending: 'Pendiente', in_progress: 'En curso', completed: 'Hecha' };
const STATUS_CLASS = {
  pending: 'bg-ink-800 text-slate-400',
  in_progress: 'bg-accent/15 text-accent-soft',
  completed: 'bg-emerald-500/10 text-emerald-400',
};

export default function MyTasks() {
  const { user } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [members, setMembers] = useState([]);

  const load = useCallback(async () => {
    const [{ tasks }, { members }] = await Promise.all([
      api.get('/api/tasks'),
      api.get('/api/household'),
    ]);
    setTasks(tasks);
    setMembers(members);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  useRealtime(
    useCallback(
      (ev) => {
        if (['tasks:changed', 'task:completed', 'task:assigned'].includes(ev.type)) {
          load().catch(() => {});
        }
      },
      [load]
    )
  );

  async function complete(t) {
    await api.post(`/api/tasks/${t.id}/complete`);
    load();
  }

  const partner = members.find((m) => m.id !== user.id) ?? null;
  const mine = tasks.filter((t) => t.assigned_to === user.id);
  const theirs = partner ? tasks.filter((t) => t.assigned_to === partner.id) : [];

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold">Mis tareas</h1>
        <p className="text-slate-400 text-sm">Lo que te toca a ti y lo que hace tu pareja</p>
      </header>

      {/* Mis pendientes */}
      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-slate-300">Mis pendientes</h2>
        {mine.length === 0 && (
          <div className="card p-6 text-center text-slate-500 text-sm">
            No tienes tareas asignadas. Asígnate una desde "Tareas".
          </div>
        )}
        {mine.map((t) => (
          <div key={t.id} className="card p-3 flex items-center gap-3">
            <button
              onClick={() => complete(t)}
              disabled={!t.pending}
              className={`shrink-0 h-9 w-9 rounded-full grid place-items-center border transition ${
                t.pending
                  ? 'border-ink-700 text-slate-500 hover:border-accent hover:text-accent-soft'
                  : 'border-emerald-500/40 text-emerald-400 bg-emerald-500/10'
              }`}
              title="Marcar completada"
            >
              <IconCheck width={18} height={18} />
            </button>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-slate-100 truncate">{t.title}</p>
              <p className="text-xs text-slate-500 flex items-center gap-1.5">
                <IconRepeat width={12} height={12} /> {REC_LABEL[t.recurrence]}
              </p>
            </div>
            <span className={`chip ${STATUS_CLASS[t.status]} shrink-0`}>{STATUS_LABEL[t.status]}</span>
            <span className="chip bg-accent/15 text-accent-soft shrink-0">{t.points} pts</span>
          </div>
        ))}
      </section>

      {/* Tareas de mi pareja */}
      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-slate-300 flex items-center gap-1.5">
          <IconUser width={15} height={15} /> Tareas de {partner?.username ?? 'mi pareja'}
        </h2>
        {!partner && (
          <div className="card p-6 text-center text-slate-500 text-sm">
            Aún no tienes pareja en este hogar. Comparte tu código de invitación.
          </div>
        )}
        {partner && theirs.length === 0 && (
          <div className="card p-6 text-center text-slate-500 text-sm">
            {partner.username} no tiene tareas asignadas todavía.
          </div>
        )}
        {theirs.map((t) => (
          <div key={t.id} className="card p-3 flex items-center gap-3 opacity-90">
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-slate-100 truncate">{t.title}</p>
              <p className="text-xs text-slate-500 flex items-center gap-1.5">
                <IconRepeat width={12} height={12} /> {REC_LABEL[t.recurrence]}
              </p>
            </div>
            <span className={`chip ${STATUS_CLASS[t.status]} shrink-0`}>{STATUS_LABEL[t.status]}</span>
            <span className="chip bg-accent/15 text-accent-soft shrink-0">{t.points} pts</span>
          </div>
        ))}
      </section>
    </div>
  );
}
