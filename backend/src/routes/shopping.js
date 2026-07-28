import { db } from '../db.js';
import { categorize } from '../lib/categorize.js';
import { broadcast } from '../ws.js';

const CATEGORIES = ['limpieza', 'despensa', 'frescos', 'otros'];

function houseOf(userId) {
  return db.prepare('SELECT household_id FROM users WHERE id = ?').get(userId)?.household_id ?? null;
}

/** Registra/actualiza el ítem en el historial de re-agregado rápido. */
function touchHistory(householdId, name, category) {
  db.prepare(
    `INSERT INTO shopping_history (household_id, name, category, last_used_at, use_count)
     VALUES (?, ?, ?, datetime('now'), 1)
     ON CONFLICT (household_id, name)
     DO UPDATE SET last_used_at = datetime('now'),
                   use_count = use_count + 1,
                   category = excluded.category`
  ).run(householdId, name, category);
}

export default async function shoppingRoutes(fastify) {
  const guard = { preHandler: [fastify.authenticate] };

  // ---- Listar ítems -----------------------------------------------------
  fastify.get('/api/shopping', guard, async (request, reply) => {
    const houseId = houseOf(request.user.id);
    if (!houseId) return reply.code(400).send({ error: 'Primero crea o únete a un hogar' });

    const items = db
      .prepare(
        `SELECT s.*, u.username AS added_by_name
           FROM shopping_items s
           LEFT JOIN users u ON u.id = s.added_by
          WHERE s.household_id = ?
          ORDER BY s.checked, s.category, s.created_at DESC`
      )
      .all(houseId);
    return { items };
  });

  // ---- Agregar ítem (auto-categoriza) ----------------------------------
  fastify.post('/api/shopping', guard, async (request, reply) => {
    const houseId = houseOf(request.user.id);
    if (!houseId) return reply.code(400).send({ error: 'Primero crea o únete a un hogar' });

    const name = String(request.body?.name || '').trim();
    if (!name) return reply.code(400).send({ error: 'El nombre del ítem es obligatorio' });

    // Categoría manual si viene y es válida; si no, auto-categorización
    const category = CATEGORIES.includes(request.body?.category)
      ? request.body.category
      : categorize(name);

    const info = db
      .prepare(
        'INSERT INTO shopping_items (household_id, name, category, added_by) VALUES (?, ?, ?, ?)'
      )
      .run(houseId, name, category, request.user.id);

    touchHistory(houseId, name, category);

    const item = db
      .prepare(
        `SELECT s.*, u.username AS added_by_name
           FROM shopping_items s LEFT JOIN users u ON u.id = s.added_by
          WHERE s.id = ?`
      )
      .get(info.lastInsertRowid);

    broadcast(houseId, 'shopping:changed', { reason: 'added', id: item.id });
    return reply.code(201).send({ item });
  });

  // ---- Marcar/desmarcar comprado ---------------------------------------
  fastify.patch('/api/shopping/:id', guard, async (request, reply) => {
    const houseId = houseOf(request.user.id);
    const item = db.prepare('SELECT * FROM shopping_items WHERE id = ?').get(request.params.id);
    if (!item || item.household_id !== houseId) {
      return reply.code(404).send({ error: 'Ítem no encontrado' });
    }

    const checked = request.body?.checked !== undefined ? (request.body.checked ? 1 : 0) : item.checked;
    const category = CATEGORIES.includes(request.body?.category) ? request.body.category : item.category;
    const name = request.body?.name !== undefined ? String(request.body.name).trim() || item.name : item.name;

    db.prepare('UPDATE shopping_items SET checked = ?, category = ?, name = ? WHERE id = ?').run(
      checked,
      category,
      name,
      item.id
    );

    broadcast(houseId, 'shopping:changed', { reason: 'updated', id: item.id });
    const updated = db.prepare('SELECT * FROM shopping_items WHERE id = ?').get(item.id);
    return { item: updated };
  });

  // ---- Eliminar ítem ----------------------------------------------------
  fastify.delete('/api/shopping/:id', guard, async (request, reply) => {
    const houseId = houseOf(request.user.id);
    const item = db.prepare('SELECT * FROM shopping_items WHERE id = ?').get(request.params.id);
    if (!item || item.household_id !== houseId) {
      return reply.code(404).send({ error: 'Ítem no encontrado' });
    }
    db.prepare('DELETE FROM shopping_items WHERE id = ?').run(item.id);
    broadcast(houseId, 'shopping:changed', { reason: 'deleted', id: item.id });
    return { ok: true };
  });

  // ---- Vaciar los comprados --------------------------------------------
  fastify.post('/api/shopping/clear-checked', guard, async (request, reply) => {
    const houseId = houseOf(request.user.id);
    if (!houseId) return reply.code(400).send({ error: 'Primero crea o únete a un hogar' });
    db.prepare('DELETE FROM shopping_items WHERE household_id = ? AND checked = 1').run(houseId);
    broadcast(houseId, 'shopping:changed', { reason: 'cleared' });
    return { ok: true };
  });

  // ---- Historial rápido para re-agregar --------------------------------
  fastify.get('/api/shopping/history', guard, async (request, reply) => {
    const houseId = houseOf(request.user.id);
    if (!houseId) return reply.code(400).send({ error: 'Primero crea o únete a un hogar' });

    const limit = Math.min(100, Math.max(1, +(request.query?.limit ?? 30)));
    const history = db
      .prepare(
        `SELECT name, category, use_count, last_used_at
           FROM shopping_history
          WHERE household_id = ?
          ORDER BY use_count DESC, last_used_at DESC
          LIMIT ?`
      )
      .all(houseId, limit);
    return { history };
  });
}
