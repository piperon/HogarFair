import Fastify from 'fastify';
import fastifyJwt from '@fastify/jwt';
import fastifyCors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import fastifyWebsocket from '@fastify/websocket';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import './db.js'; // inicializa el esquema
import { registerAuth } from './auth.js';
import { registerWebsocket } from './ws.js';
import authRoutes from './routes/auth.js';
import householdRoutes from './routes/household.js';
import taskRoutes from './routes/tasks.js';
import shoppingRoutes from './routes/shopping.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-no-usar-en-produccion';
const STATIC_DIR = process.env.STATIC_DIR || join(__dirname, '..', '..', 'frontend', 'dist');

const fastify = Fastify({
  logger: { level: process.env.LOG_LEVEL || 'info' },
});

// Acepta cuerpos JSON vacíos (p.ej. POST /complete sin body) devolviendo {}
// en lugar del error FST_ERR_CTP_EMPTY_JSON_BODY.
fastify.addContentTypeParser('application/json', { parseAs: 'string' }, (req, body, done) => {
  if (!body || body.trim() === '') return done(null, {});
  try {
    done(null, JSON.parse(body));
  } catch (err) {
    err.statusCode = 400;
    done(err);
  }
});

await fastify.register(fastifyCors, { origin: true });
await fastify.register(fastifyJwt, {
  secret: JWT_SECRET,
  sign: { expiresIn: process.env.JWT_EXPIRES_IN || '30d' },
});
await fastify.register(fastifyWebsocket);

registerAuth(fastify);

// --- Health check (usado por Docker healthcheck) ---
fastify.get('/api/health', async () => ({ status: 'ok', ts: Date.now() }));

// --- Rutas de la API ---
await fastify.register(authRoutes);
await fastify.register(householdRoutes);
await fastify.register(taskRoutes);
await fastify.register(shoppingRoutes);

// --- WebSocket tiempo real ---
registerWebsocket(fastify);

// --- Servir el frontend PWA compilado (producción) ---
if (existsSync(STATIC_DIR)) {
  await fastify.register(fastifyStatic, {
    root: STATIC_DIR,
    prefix: '/',
  });

  // SPA fallback: cualquier ruta no-API devuelve index.html
  fastify.setNotFoundHandler((request, reply) => {
    if (request.raw.url?.startsWith('/api') || request.raw.url?.startsWith('/ws')) {
      return reply.code(404).send({ error: 'No encontrado' });
    }
    return reply.sendFile('index.html');
  });
  fastify.log.info(`[static] Sirviendo frontend desde ${STATIC_DIR}`);
} else {
  fastify.log.warn(
    `[static] No se encontró ${STATIC_DIR}. Ejecuta el frontend con Vite (npm run dev) en desarrollo.`
  );
}

try {
  await fastify.listen({ port: PORT, host: HOST });
  fastify.log.info(`Hogar escuchando en http://${HOST}:${PORT}`);
} catch (err) {
  fastify.log.error(err);
  process.exit(1);
}
