// ============================================================================
// Lógica de recurrencia: decide si una tarea recurrente vuelve a estar
// "pendiente" tras cumplir su ciclo (diario, semanal, mensual).
// ============================================================================

/** Milisegundos por tipo de ciclo. 'none' no reaparece nunca. */
const CYCLE_MS = {
  daily: 24 * 60 * 60 * 1000,
  weekly: 7 * 24 * 60 * 60 * 1000,
  monthly: 30 * 24 * 60 * 60 * 1000,
};

/**
 * Puntaje por defecto sugerido según dificultad de una tarea.
 * Sirve para sembrar el hogar con tareas típicas.
 */
export const DEFAULT_TASKS = [
  { title: 'Limpiar el baño', points: 10, recurrence: 'weekly' },
  { title: 'Trapear/fregar el piso', points: 8, recurrence: 'weekly' },
  { title: 'Aspirar la casa', points: 7, recurrence: 'weekly' },
  { title: 'Cocinar', points: 6, recurrence: 'daily' },
  { title: 'Lavar los platos', points: 5, recurrence: 'daily' },
  { title: 'Lavar la ropa', points: 5, recurrence: 'weekly' },
  { title: 'Tender/doblar la ropa', points: 4, recurrence: 'weekly' },
  { title: 'Limpiar la cocina', points: 6, recurrence: 'daily' },
  { title: 'Hacer las camas', points: 2, recurrence: 'daily' },
  { title: 'Sacar la basura', points: 2, recurrence: 'daily' },
  { title: 'Limpiar polvo', points: 4, recurrence: 'weekly' },
  { title: 'Limpieza profunda mensual', points: 15, recurrence: 'monthly' },
];

/**
 * Dada una tarea y su última fecha de completado, determina si está pendiente.
 * @param {{recurrence: string}} task
 * @param {string|null} lastCompletedAt  Fecha ISO/SQL o null si nunca se completó
 * @param {Date} now
 * @returns {boolean}
 */
export function isPending(task, lastCompletedAt, now = new Date()) {
  if (!lastCompletedAt) return true;              // nunca hecha => pendiente
  if (task.recurrence === 'none') return false;   // una sola vez => ya hecha

  const cycle = CYCLE_MS[task.recurrence];
  if (!cycle) return false;

  const last = new Date(lastCompletedAt.replace(' ', 'T') + 'Z').getTime();
  return now.getTime() - last >= cycle;
}

/**
 * Próxima fecha en que la tarea volverá a estar pendiente (o null).
 * @returns {string|null} ISO string
 */
export function nextDue(task, lastCompletedAt) {
  if (!lastCompletedAt || task.recurrence === 'none') return null;
  const cycle = CYCLE_MS[task.recurrence];
  if (!cycle) return null;
  const last = new Date(lastCompletedAt.replace(' ', 'T') + 'Z').getTime();
  return new Date(last + cycle).toISOString();
}

/** Inicio (lunes 00:00 UTC) de la semana que contiene `now`. Para el balance. */
export function startOfWeek(now = new Date()) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const day = (d.getUTCDay() + 6) % 7; // 0 = lunes
  d.setUTCDate(d.getUTCDate() - day);
  return d;
}
