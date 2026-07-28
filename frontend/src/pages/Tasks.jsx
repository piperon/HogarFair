import { useEffect, useState, useCallback } from 'react';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useRealtime } from '../context/RealtimeContext.jsx';
import { IconPlus, IconCheck, IconEdit, IconTrash, IconClose, IconRepeat } from '../components/Icons.jsx';

const RECURRENCES = [
  { value: 'daily', label: 'Diario' },
  { value: 'weekly', label: 'Semanal' },
  { value: 'monthly', label: 'Mensual' },
  { value: 'none', label: 'Único' },
];
const REC_LABEL = Object.fromEntries(RECURRENCES.map((r) => [r.value, r.label]));

export default function Tasks() {
  const { user } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [members, setMembers] = useState([]);
  const [editing, setEditing] = useState(null); // tarea en edición o {} para nueva
  const [adding, setAdding] = useState(false);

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

  const pending = tasks.filter((t) => t.pending);
  const done = tasks.filter((t) => !t.pending);

  async function complete(t) {
    await api.post(`/api/tasks/${t.id}/complete`);
    load();
  }
  async function remove(t) {
    if (!confirm(`¿Eliminar "${t.title}"?`)) return;
    await api.del(`/api/tasks/${t.id}`);
    load();
  }
  async function assign(t, userId) {
    await api.post(`/api/tasks/${t.id}/assign`, { user_id: userId });
    load();
  }

  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Tareas</h1>
          <p className="text-slate-400 text-sm">{pending.length} pendientes</p>
        </div>
        <button className="btn-accent" onClick={() => setAdding(true)}>
          <IconPlus width={18} height={18} /> Nueva
        </button>
      </header>

      {/* Pendientes */}
      <section className="space-y-2">
        {pending.length === 0 && (
          <div className="card p-6 text-center text-slate-500 text-sm">
            🎉 Todo al día. ¡Nada pendiente!
          </div>
        )}
        {pending.map((t) => (
          <TaskRow key={t.id} task={t} members={members} currentUserId={user.id}
                   onComplete={complete} onEdit={setEditing} onRemove={remove} onAssign={assign} />
        ))}
      </section>

      {/* Completadas (esperando su próximo ciclo) */}
      {done.length > 0 && (
        <section>
          <h2 className="text-sm font-semibold text-slate-400 mb-2">Hechas · reaparecen según su ciclo</h2>
          <div className="space-y-2 opacity-60">
            {done.map((t) => (
              <TaskRow key={t.id} task={t} members={members} currentUserId={user.id}
                       onComplete={complete} onEdit={setEditing} onRemove={remove} onAssign={assign} done />
            ))}
          </div>
        </section>
      )}

      {(editing || adding) && (
        <TaskModal
          task={editing}
          onClose={() => { setEditing(null); setAdding(false); }}
          onSaved={() => { setEditing(null); setAdding(false); load(); }}
        />
      )}
    </div>
  );
}

/** Iniciales de un nombre de usuario, para el chip de asignación. */
function initials(username) {
  return (username || '?').slice(0, 2).toUpperCase();
}

function TaskRow({ task, members, currentUserId, onComplete, onEdit, onRemove, onAssign, done }) {
  return (
    <div className="card p-3 flex items-center gap-3">
      <button
        onClick={() => onComplete(task)}
        className={`shrink-0 h-9 w-9 rounded-full grid place-items-center border transition ${
          done ? 'border-emerald-500/40 text-emerald-400 bg-emerald-500/10'
               : 'border-ink-700 text-slate-500 hover:border-accent hover:text-accent-soft'
        }`}
        title="Marcar completada"
      >
        <IconCheck width={18} height={18} />
      </button>

      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-slate-100 truncate">{task.title}</p>
        <p className="text-xs text-slate-500 flex items-center gap-1.5">
          <IconRepeat width={12} height={12} /> {REC_LABEL[task.recurrence]}
          {task.last_completed_by && ` · última: ${task.last_completed_by}`}
        </p>
        {/* Asignación: chips por cada miembro del hogar, resaltado el activo */}
        {members.length > 0 && (
          <div className="flex items-center gap-1 mt-1.5">
            {members.map((m) => {
              const active = task.assigned_to === m.id;
              return (
                <button
                  key={m.id}
                  onClick={() => onAssign(task, active ? null : m.id)}
                  title={active ? `Quitar asignación (${m.username})` : `Asignar a ${m.id === currentUserId ? 'mí' : m.username}`}
                  className={`text-[10px] font-semibold rounded-full h-5 w-5 grid place-items-center border transition ${
                    active
                      ? 'bg-accent text-white border-accent'
                      : 'border-ink-700 text-slate-500 hover:border-accent hover:text-accent-soft'
                  }`}
                >
                  {initials(m.username)}
                </button>
              );
            })}
            {task.assigned_username && (
              <span className="text-[11px] text-slate-500">
                {task.assigned_to === currentUserId ? 'Mía' : `De ${task.assigned_username}`}
              </span>
            )}
          </div>
        )}
      </div>

      <span className="chip bg-accent/15 text-accent-soft shrink-0">{task.points} pts</span>

      <div className="flex shrink-0">
        <button onClick={() => onEdit(task)} className="p-2 text-slate-500 hover:text-slate-200" title="Editar peso">
          <IconEdit width={16} height={16} />
        </button>
        <button onClick={() => onRemove(task)} className="p-2 text-slate-500 hover:text-red-400" title="Eliminar">
          <IconTrash width={16} height={16} />
        </button>
      </div>
    </div>
  );
}

function TaskModal({ task, onClose, onSaved }) {
  const isNew = !task?.id;
  const [title, setTitle] = useState(task?.title ?? '');
  const [points, setPoints] = useState(task?.points ?? 5);
  const [recurrence, setRecurrence] = useState(task?.recurrence ?? 'weekly');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const body = { title: title.trim(), points: Number(points), recurrence };
      if (isNew) await api.post('/api/tasks', body);
      else await api.patch(`/api/tasks/${task.id}`, body);
      onSaved();
    } catch (err) { setError(err.message); setBusy(false); }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
         onClick={onClose}>
      <div className="card w-full max-w-sm p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-lg">{isNew ? 'Nueva tarea' : 'Editar tarea'}</h3>
          <button onClick={onClose} className="text-slate-500 hover:text-slate-300"><IconClose width={20} height={20} /></button>
        </div>

        <form onSubmit={save} className="space-y-4">
          <div>
            <label className="text-xs text-slate-400">Nombre</label>
            <input className="input mt-1" value={title} onChange={(e) => setTitle(e.target.value)}
                   placeholder="Ej. Limpiar el baño" required />
          </div>

          {/* Editor de peso */}
          <div>
            <label className="text-xs text-slate-400 flex justify-between">
              <span>Peso (dificultad)</span>
              <span className="text-accent-soft font-mono text-sm">{points} pts</span>
            </label>
            <input type="range" min="1" max="20" value={points}
                   onChange={(e) => setPoints(e.target.value)}
                   className="w-full mt-2 accent-accent" />
            <div className="flex justify-between text-[10px] text-slate-600 mt-1">
              <span>Fácil</span><span>Media</span><span>Difícil</span>
            </div>
          </div>

          <div>
            <label className="text-xs text-slate-400">Recurrencia</label>
            <div className="grid grid-cols-4 gap-1.5 mt-1">
              {RECURRENCES.map((r) => (
                <button type="button" key={r.value} onClick={() => setRecurrence(r.value)}
                        className={`py-2 rounded-lg text-xs font-medium transition ${
                          recurrence === r.value ? 'bg-accent text-white' : 'bg-ink-800 text-slate-400'}`}>
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          {error && <p className="text-sm text-red-400">{error}</p>}

          <button className="btn-accent w-full" disabled={busy}>
            {busy ? 'Guardando…' : isNew ? 'Crear tarea' : 'Guardar cambios'}
          </button>
        </form>
      </div>
    </div>
  );
}
