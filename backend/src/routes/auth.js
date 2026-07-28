import { db } from '../db.js';
import { hashPassword, verifyPassword } from '../auth.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default async function authRoutes(fastify) {
  // ---- Registro ---------------------------------------------------------
  fastify.post('/api/auth/register', async (request, reply) => {
    const { username, email, password } = request.body ?? {};

    if (!username || !email || !password) {
      return reply.code(400).send({ error: 'username, email y password son obligatorios' });
    }
    if (!EMAIL_RE.test(email)) {
      return reply.code(400).send({ error: 'Correo electrónico inválido' });
    }
    if (String(password).length < 6) {
      return reply.code(400).send({ error: 'La contraseña debe tener al menos 6 caracteres' });
    }

    const existing = db
      .prepare('SELECT id FROM users WHERE username = ? OR email = ?')
      .get(username, email);
    if (existing) {
      return reply.code(409).send({ error: 'El usuario o correo ya está registrado' });
    }

    const password_hash = await hashPassword(String(password));
    const info = db
      .prepare('INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)')
      .run(username, email, password_hash);

    const user = db
      .prepare('SELECT id, username, email, household_id FROM users WHERE id = ?')
      .get(info.lastInsertRowid);

    const token = signToken(fastify, user);
    return reply.code(201).send({ token, user });
  });

  // ---- Login ------------------------------------------------------------
  fastify.post('/api/auth/login', async (request, reply) => {
    const { identifier, password } = request.body ?? {};
    if (!identifier || !password) {
      return reply.code(400).send({ error: 'Credenciales incompletas' });
    }

    const row = db
      .prepare('SELECT * FROM users WHERE username = ? OR email = ?')
      .get(identifier, identifier);
    if (!row) {
      return reply.code(401).send({ error: 'Usuario o contraseña incorrectos' });
    }

    const ok = await verifyPassword(String(password), row.password_hash);
    if (!ok) {
      return reply.code(401).send({ error: 'Usuario o contraseña incorrectos' });
    }

    const user = {
      id: row.id,
      username: row.username,
      email: row.email,
      household_id: row.household_id,
    };
    const token = signToken(fastify, user);
    return reply.send({ token, user });
  });

  // ---- Usuario actual ---------------------------------------------------
  fastify.get(
    '/api/auth/me',
    { preHandler: [fastify.authenticate] },
    async (request, reply) => {
      const user = db
        .prepare('SELECT id, username, email, household_id FROM users WHERE id = ?')
        .get(request.user.id);
      if (!user) return reply.code(404).send({ error: 'Usuario no encontrado' });
      return { user };
    }
  );
}

/** Firma un JWT con los datos que necesitan las rutas y el WebSocket. */
export function signToken(fastify, user) {
  return fastify.jwt.sign({
    id: user.id,
    username: user.username,
    household_id: user.household_id,
  });
}
