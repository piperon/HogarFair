import { useState } from 'react';
import { notifySupported, notifyPermission, requestNotify } from '../lib/notify.js';
import { IconBell } from './Icons.jsx';

// Aviso para activar notificaciones locales. iOS exige que la petición
// nazca de un gesto del usuario (por eso un botón) y la PWA instalada.
export default function NotifyPrompt() {
  const [perm, setPerm] = useState(notifyPermission());

  if (!notifySupported() || perm !== 'default') return null;

  return (
    <div className="card p-4 flex items-center gap-3 border-accent/30 bg-accent/5">
      <IconBell width={22} height={22} className="text-accent-soft shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-slate-200">Activa las notificaciones</p>
        <p className="text-xs text-slate-400">Te aviso cuando tu pareja complete una tarea.</p>
      </div>
      <button
        className="btn-accent text-sm px-3 py-2 shrink-0"
        onClick={async () => setPerm(await requestNotify())}
      >
        Activar
      </button>
    </div>
  );
}
