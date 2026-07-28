import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { openRealtime } from '../api.js';
import { useAuth } from './AuthContext.jsx';
import { showLocalNotification } from '../lib/notify.js';

const RealtimeContext = createContext(null);

export function RealtimeProvider({ children }) {
  const { user } = useAuth();
  const subscribers = useRef(new Set());
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((list) => list.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast) => {
      const id = Date.now() + Math.random();
      setToasts((list) => [...list, { id, ...toast }]);
      setTimeout(() => dismiss(id), 5000);
    },
    [dismiss]
  );

  // Un solo WebSocket para toda la app (mientras haya hogar)
  useEffect(() => {
    if (!user?.household_id) return;

    const close = openRealtime((ev) => {
      // Notificación cuando LA PAREJA (no yo) completa una tarea
      if (ev.type === 'task:completed' && ev.payload?.by_user_id !== user.id) {
        const { by_username, title, points } = ev.payload;
        pushToast({
          emoji: '🧹',
          title: `${by_username} completó una tarea`,
          body: `${title} · +${points} pts`,
        });
        showLocalNotification(
          `${by_username} completó una tarea 🧹`,
          `${title} · +${points} pts`
        );
      }
      // Notificación cuando mi pareja me asigna una tarea a mí
      if (ev.type === 'task:assigned' && ev.payload?.assigned_to === user.id) {
        const { by_username, title } = ev.payload;
        pushToast({
          emoji: '📌',
          title: `${by_username} te asignó una tarea`,
          body: title,
        });
        showLocalNotification(`${by_username} te asignó una tarea 📌`, title);
      }
      // Reparto a las páginas suscritas (para refrescar sus datos)
      subscribers.current.forEach((fn) => {
        try {
          fn(ev);
        } catch {
          /* un suscriptor no debe romper a los demás */
        }
      });
    });

    return close;
  }, [user?.household_id, user?.id, pushToast]);

  const subscribe = useCallback((fn) => {
    subscribers.current.add(fn);
    return () => subscribers.current.delete(fn);
  }, []);

  return (
    <RealtimeContext.Provider value={{ subscribe, pushToast }}>
      {children}
      <ToastStack toasts={toasts} onDismiss={dismiss} />
    </RealtimeContext.Provider>
  );
}

/** Suscribe una función a los eventos de tiempo real (auto-limpia al desmontar). */
export function useRealtime(onEvent) {
  const ctx = useContext(RealtimeContext);
  useEffect(() => {
    if (!ctx || !onEvent) return;
    return ctx.subscribe(onEvent);
  }, [ctx, onEvent]);
  return ctx;
}

function ToastStack({ toasts, onDismiss }) {
  return (
    <div className="fixed top-0 inset-x-0 z-[60] flex flex-col items-center gap-2 px-4
                    pt-[calc(env(safe-area-inset-top)+0.5rem)] pointer-events-none">
      {toasts.map((t) => (
        <button
          key={t.id}
          onClick={() => onDismiss(t.id)}
          className="toast-in pointer-events-auto w-full max-w-sm text-left
                     card border-accent/40 bg-ink-850/95 backdrop-blur px-4 py-3 shadow-glow"
        >
          <div className="flex items-center gap-3">
            <span className="text-xl leading-none">{t.emoji ?? '🔔'}</span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-100 truncate">{t.title}</p>
              {t.body && <p className="text-xs text-slate-400 truncate">{t.body}</p>}
            </div>
          </div>
        </button>
      ))}
    </div>
  );
}
