import bcrypt from 'bcryptjs';

const SALT_ROUNDS = 10;

export function hashPassword(plain) {
  return bcrypt.hash(plain, SALT_ROUNDS);
}

export function verifyPassword(plain, hash) {
  return bcrypt.compare(plain, hash);
}

/**
 * Decorador de Fastify: exige un JWT válido y adjunta el usuario a req.user.
 * Uso: { preHandler: [fastify.authenticate] }
 */
export function registerAuth(fastify) {
  fastify.decorate('authenticate', async function (request, reply) {
    try {
      await request.jwtVerify(); // rellena request.user con el payload del token
    } catch (err) {
      return reply.code(401).send({ error: 'No autorizado' });
    }
  });
}
