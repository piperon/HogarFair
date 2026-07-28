// Notificaciones LOCALES del sistema (sin push server externo).
// Se disparan desde el propio cliente al recibir eventos por WebSocket.

export function notifySupported() {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function notifyPermission() {
  return notifySupported() ? Notification.permission : 'denied';
}

export async function requestNotify() {
  if (!notifySupported()) return 'denied';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

/**
 * Muestra una notificación local. Prefiere el service worker (más fiable en
 * móvil y permite click-para-abrir); si no, usa la Notification API directa.
 */
export function showLocalNotification(title, body) {
  if (!notifySupported() || Notification.permission !== 'granted') return;

  const options = {
    body,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: 'hogar-task',       // evita apilar duplicados
    renotify: true,
  };

  if (navigator.serviceWorker?.ready) {
    navigator.serviceWorker.ready
      .then((reg) => reg.showNotification(title, options))
      .catch(() => fallback(title, options));
  } else {
    fallback(title, options);
  }
}

function fallback(title, options) {
  try {
    new Notification(title, options);
  } catch {
    /* algunos navegadores móviles solo permiten showNotification vía SW */
  }
}
