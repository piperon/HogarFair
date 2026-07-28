import { db } from '../db.js';
import { isPending, nextDue, startOfWeek } from '../lib/recurrence.js';
import { broadcast } from '../ws.js';

const RECURRENCES = ['none', 'daily', 'weekly', 'monthly'];
const STATUSES = ['pending', 'in_progress', 'completed'];

/** Devuelve el household_id del usuario o null. */
function houseOf(userId) {
  return db.prepare('SELECT household_id FROM users WHERE id = ?').get(userId)?.household_id ?? null;
}

/** Adjunta a cada tarea su último completado, asignación y estado pendiente. */
function decorateTasks(tasks) {
  const now = new Date();
  const lastStmt = db.prepare(
    `SELECT c.completed_at, c.user_id, u.username
       FROM task_completions c
       JOIN users u ON u.id = c.user_id
      WHERE c.task_id = ?
      ORDER BY c.completed_at DESC
      LIMIT 1`
  );
  const userStmt = db.prepare('SELECT username FROM users WHERE id = ?');
  return tasks.map((t) => {
    const last = lastStmt.get(t.id);
    const pending = isPending(t, last?.completed_at ?? null, now);
    // El ciclo de recurrencia manda: si volvió a estar pendiente, un estado
    // "completed" que quedó de un ciclo anterior ya no aplica.
    const status = pending && t.status === 'completed' ? 'pending' : t.status;
    return {
      ...t,
      status,
      assigned_username: t.assigned_to ? userStmt.get(t.assigned_to)?.username ?? null : null,
      last_completed_at: last?.completed_at ?? null,
      last_completed_by: last?.username ?? null,
      pending,
      next_due: nextDue(t, last?.completed_at ?? null),
    };
  });
}

export default async function taskRoutes(fastify) {
  const guard = { preHandler: [fastify.authenticate] };

  // ---- Listar tareas ----------------------------------------------------
  fastify.get('/api/tasks', guard, async (request, reply) => {
    const houseId = houseOf(request.user.id);
    if (!houseId) return reply.code(400).send({ error: 'Primero crea o únete a un hogar' });

    const tasks = db
      .prepare('SELECT * FROM tasks WHERE household_id = ? AND active = 1 ORDER BY points DESC, title')
      .all(houseId);
    return { tasks: decorateTasks(tasks) };
  });

  // ---- Crear tarea ------------------------------------------------------
  fastify.post('/api/tasks', guard, async (request, reply) => {
    const houseId = houseOf(request.user.id);
    if (!houseId) return reply.code(400).send({ error: 'Primero crea o únete a un hogar' });

    const { title, points, recurrence } = request.body ?? {};
    if (!title || !String(title).trim()) {
      return reply.code(400).send({ error: 'El título es obligatorio' });
    }
    const pts = Number.isFinite(+points) ? Math.max(0, Math.round(+points)) : 5;
    const rec = RECURRENCES.includes(recurrence) ? recurrence : 'weekly';

    const info = db
      .prepare('INSERT INTO tasks (household_id, title, points, recurrence) VALUES (?, ?, ?, ?)')
      .run(houseId, String(title).trim(), pts, rec);
    const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(info.lastInsertRowid);

    broadcast(houseId, 'tasks:changed', { reason: 'created' });
    return reply.code(201).send({ task: decorateTasks([task])[0] });
  });

  // ---- Editar tarea (incluye editor de pesos) --------------------------
  fastify.patch('/api/tasks/:id', guard, async (request, reply) => {
    const houseId = houseOf(request.user.id);
    const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(request.params.id);
    if (!task || task.household_id !== houseId) {
      return reply.code(404).send({ error: 'Tarea no encontrada' });
    }

    const { title, points, recurrence, active, status } = request.body ?? {};
    const newTitle = title !== undefined ? String(title).trim() : task.title;
    const newPoints =
      points !== undefined && Number.isFinite(+points)
        ? Math.max(0, Math.round(+points))
        : task.points;
    const newRec = RECURRENCES.includes(recurrence) ? recurrence : task.recurrence;
    const newActive = active !== undefined ? (active ? 1 : 0) : task.active;
    const newStatus = STATUSES.includes(status) ? status : task.status;

    db.prepare(
      'UPDATE tasks SET title = ?, points = ?, recurrence = ?, active = ?, status = ? WHERE id = ?'
    ).run(newTitle, newPoints, newRec, newActive, newStatus, task.id);

    const updated = db.prepare('SELECT * FROM tasks WHERE id = ?').get(task.id);
    broadcast(houseId, 'tasks:changed', { reason: 'updated', id: task.id });
    return { task: decorateTasks([updated])[0] };
  });

  // ---- Eliminar tarea ---------------------------------------------------
  fastify.delete('/api/tasks/:id', guard, async (request, reply) => {
    const houseId = houseOf(request.user.id);
    const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(request.params.id);
    if (!task || task.household_id !== houseId) {
      return reply.code(404).send({ error: 'Tarea no encontrada' });
    }
    db.prepare('DELETE FROM tasks WHERE id = ?').run(task.id);
    broadcast(houseId, 'tasks:changed', { reason: 'deleted', id: task.id });
    return { ok: true };
  });

  // ---- Asignar tarea (a mí mismo, a mi pareja, o quitar asignación) -----
  fastify.post('/api/tasks/:id/assign', guard, async (request, reply) => {
    const houseId = houseOf(request.user.id);
    const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(request.params.id);
    if (!task || task.household_id !== houseId) {
      return reply.code(404).send({ error: 'Tarea no encontrada' });
    }

    const { user_id } = request.body ?? {};
    let assignedTo = null;
    if (user_id !== null && user_id !== undefined) {
      const target = db
        .prepare('SELECT id, username FROM users WHERE id = ? AND household_id = ?')
        .get(user_id, houseId);
      if (!target) return reply.code(400).send({ error: 'Ese usuario no pertenece a tu hogar' });
      assignedTo = target.id;
    }

    db.prepare('UPDATE tasks SET assigned_to = ? WHERE id = ?').run(assignedTo, task.id);
    const updated = db.prepare('SELECT * FROM tasks WHERE id = ?').get(task.id);

    broadcast(houseId, 'tasks:changed', { reason: 'assigned', id: task.id });
    // Notifica a la pareja solo cuando le asignan una tarea a ella (no a uno mismo).
    if (assignedTo && assignedTo !== request.user.id) {
      broadcast(houseId, 'task:assigned', {
        id: task.id,
        title: task.title,
        assigned_to: assignedTo,
        by_user_id: request.user.id,
        by_username: request.user.username,
      });
    }
    return { task: decorateTasks([updated])[0] };
  });

  // ---- Completar tarea (registra en historial) -------------------------
  fastify.post('/api/tasks/:id/complete', guard, async (request, reply) => {
    const houseId = houseOf(request.user.id);
    const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(request.params.id);
    if (!task || task.household_id !== houseId) {
      return reply.code(404).send({ error: 'Tarea no encontrada' });
    }

    db.prepare(
      `INSERT INTO task_completions (task_id, household_id, user_id, points)
       VALUES (?, ?, ?, ?)`
    ).run(task.id, houseId, request.user.id, task.points);
    db.prepare("UPDATE tasks SET status = 'completed' WHERE id = ?").run(task.id);

    broadcast(houseId, 'tasks:changed', { reason: 'completed', id: task.id });
    // Evento enriquecido para notificar a la pareja (quién, qué y cuántos puntos).
    // El cliente ignora los eventos cuyo by_user_id sea el suyo.
    broadcast(houseId, 'task:completed', {
      id: task.id,
      title: task.title,
      points: task.points,
      by_user_id: request.user.id,
      by_username: request.user.username,
    });
    const updated = db.prepare('SELECT * FROM tasks WHERE id = ?').get(task.id);
    return { task: decorateTasks([updated])[0] };
  });

  // ---- Balance semanal 50/50 -------------------------------------------
  fastify.get('/api/tasks/balance', guard, async (request, reply) => {
    const houseId = houseOf(request.user.id);
    if (!houseId) return reply.code(400).send({ error: 'Primero crea o únete a un hogar' });

    const weekStart = startOfWeek().toISOString();

    const members = db
      .prepare('SELECT id, username FROM users WHERE household_id = ? ORDER BY id')
      .all(houseId);

    const rows = db
      .prepare(
        `SELECT user_id, COALESCE(SUM(points), 0) AS pts, COUNT(*) AS n
           FROM task_completions
          WHERE household_id = ? AND completed_at >= ?
          GROUP BY user_id`
      )
      .all(houseId, weekStart.replace('T', ' ').slice(0, 19));

    const byUser = new Map(rows.map((r) => [r.user_id, r]));
    const perMember = members.map((m) => ({
      user_id: m.id,
      username: m.username,
      points: byUser.get(m.id)?.pts ?? 0,
      completions: byUser.get(m.id)?.n ?? 0,
    }));

    const total = perMember.reduce((s, m) => s + m.points, 0);
    for (const m of perMember) {
      m.share = total > 0 ? Math.round((m.points / total) * 100) : Math.round(100 / (perMember.length || 1));
    }

    return { week_start: weekStart, total_points: total, members: perMember };
  });

  // ---- Historial de completados ----------------------------------------
  fastify.get('/api/tasks/history', guard, async (request, reply) => {
    const houseId = houseOf(request.user.id);
    if (!houseId) return reply.code(400).send({ error: 'Primero crea o únete a un hogar' });

    const limit = Math.min(200, Math.max(1, +(request.query?.limit ?? 50)));
    const history = db
      .prepare(
        `SELECT c.id, c.points, c.completed_at, t.title, u.username
           FROM task_completions c
           JOIN tasks t ON t.id = c.task_id
           JOIN users u ON u.id = c.user_id
          WHERE c.household_id = ?
          ORDER BY c.completed_at DESC
          LIMIT ?`
      )
      .all(houseId, limit);
    return { history };
  });
}
