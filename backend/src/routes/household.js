import { randomBytes } from 'node:crypto';
import { db } from '../db.js';
import { DEFAULT_TASKS } from '../lib/recurrence.js';
import { signToken } from './auth.js';

function makeInviteCode() {
  // Código legible de 6 caracteres (sin 0/O/1/I para evitar confusión)
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(6);
  let code = '';
  for (const b of bytes) code += alphabet[b % alphabet.length];
  return code;
}

function memberCount(householdId) {
  return db
    .prepare('SELECT COUNT(*) AS n FROM users WHERE household_id = ?')
    .get(householdId).n;
}

function seedDefaultTasks(householdId) {
  const insert = db.prepare(
    'INSERT INTO tasks (household_id, title, points, recurrence) VALUES (?, ?, ?, ?)'
  );
  const tx = db.transaction(() => {
    for (const t of DEFAULT_TASKS) {
      insert.run(householdId, t.title, t.points, t.recurrence);
    }
  });
  tx();
}

export default async function householdRoutes(fastify) {
  // ---- Info del hogar del usuario --------------------------------------
  fastify.get(
    '/api/household',
    { preHandler: [fastify.authenticate] },
    async (request, reply) => {
      const me = db
        .prepare('SELECT household_id FROM users WHERE id = ?')
        .get(request.user.id);
      if (!me?.household_id) return { household: null, members: [] };

      const household = db
        .prepare('SELECT id, name, invite_code, created_at FROM households WHERE id = ?')
        .get(me.household_id);
      const members = db
        .prepare(
          'SELECT id, username, email FROM users WHERE household_id = ? ORDER BY id'
        )
        .all(me.household_id);

      return { household, members };
    }
  );

  // ---- Crear hogar ------------------------------------------------------
  fastify.post(
    '/api/household',
    { preHandler: [fastify.authenticate] },
    async (request, reply) => {
      const me = db
        .prepare('SELECT * FROM users WHERE id = ?')
        .get(request.user.id);
      if (me.household_id) {
        return reply.code(409).send({ error: 'Ya perteneces a un hogar' });
      }

      const name = (request.body?.name || `Hogar de ${me.username}`).trim();

      // código único
      let code;
      do {
        code = makeInviteCode();
      } while (db.prepare('SELECT 1 FROM households WHERE invite_code = ?').get(code));

      const result = db.transaction(() => {
        const info = db
          .prepare('INSERT INTO households (name, invite_code) VALUES (?, ?)')
          .run(name, code);
        const householdId = info.lastInsertRowid;
        db.prepare('UPDATE users SET household_id = ? WHERE id = ?').run(
          householdId,
          me.id
        );
        seedDefaultTasks(householdId);
        return householdId;
      })();

      const user = { id: me.id, username: me.username, email: me.email, household_id: result };
      const household = db
        .prepare('SELECT id, name, invite_code, created_at FROM households WHERE id = ?')
        .get(result);

      // Nuevo token con el household_id actualizado
      return reply.code(201).send({ token: signToken(fastify, user), user, household });
    }
  );

  // ---- Unirse a un hogar por código ------------------------------------
  fastify.post(
    '/api/household/join',
    { preHandler: [fastify.authenticate] },
    async (request, reply) => {
      const me = db.prepare('SELECT * FROM users WHERE id = ?').get(request.user.id);
      if (me.household_id) {
        return reply.code(409).send({ error: 'Ya perteneces a un hogar' });
      }

      const code = String(request.body?.invite_code || '').trim().toUpperCase();
      if (!code) return reply.code(400).send({ error: 'Falta el código de invitación' });

      const household = db
        .prepare('SELECT * FROM households WHERE invite_code = ?')
        .get(code);
      if (!household) {
        return reply.code(404).send({ error: 'Código de invitación no válido' });
      }

      // REGLA CLAVE: exactamente dos usuarios por hogar
      if (memberCount(household.id) >= 2) {
        return reply.code(409).send({ error: 'Este hogar ya tiene dos miembros' });
      }

      db.prepare('UPDATE users SET household_id = ? WHERE id = ?').run(
        household.id,
        me.id
      );

      const user = { id: me.id, username: me.username, email: me.email, household_id: household.id };
      const members = db
        .prepare('SELECT id, username, email FROM users WHERE household_id = ? ORDER BY id')
        .all(household.id);

      return reply.send({ token: signToken(fastify, user), user, household, members });
    }
  );

  // ---- Abandonar el hogar ----------------------------------------------
  fastify.post(
    '/api/household/leave',
    { preHandler: [fastify.authenticate] },
    async (request, reply) => {
      const me = db.prepare('SELECT * FROM users WHERE id = ?').get(request.user.id);
      if (!me.household_id) return reply.code(400).send({ error: 'No perteneces a un hogar' });

      const householdId = me.household_id;
      db.prepare('UPDATE users SET household_id = NULL WHERE id = ?').run(me.id);

      // Si el hogar queda vacío, lo eliminamos (CASCADE limpia tareas/compras)
      if (memberCount(householdId) === 0) {
        db.prepare('DELETE FROM households WHERE id = ?').run(householdId);
      }

      const user = { id: me.id, username: me.username, email: me.email, household_id: null };
      return reply.send({ token: signToken(fastify, user), user });
    }
  );
}
