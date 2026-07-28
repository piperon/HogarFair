# ============================================================================
# Hogar - Imagen única (frontend + backend) para QNAP Container Station
# Multi-stage: 1) build frontend  2) deps backend  3) runtime ligero
# Compatible con NAS x86_64 y ARM64 (usa node:20-bookworm-slim con glibc,
# lo que permite prebuilds de better-sqlite3 sin compilar).
# ============================================================================

# ---------- Stage 1: build del frontend (Vite/React) ----------
FROM node:20-bookworm-slim AS frontend-build
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# ---------- Stage 2: dependencias de producción del backend ----------
FROM node:20-bookworm-slim AS backend-deps
WORKDIR /app/backend
# Herramientas por si better-sqlite3 necesita compilar en alguna arquitectura
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 make g++ \
    && rm -rf /var/lib/apt/lists/*
COPY backend/package*.json ./
RUN npm ci --omit=dev

# ---------- Stage 3: runtime ----------
FROM node:20-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app

# Backend + sus node_modules ya resueltos
COPY --from=backend-deps /app/backend/node_modules ./backend/node_modules
COPY backend/ ./backend/

# Frontend ya compilado (estático) que Fastify servirá
COPY --from=frontend-build /app/frontend/dist ./frontend/dist

# Carpeta de datos (volumen) para el SQLite
RUN mkdir -p /data && chown -R node:node /data /app
USER node

ENV PORT=3000
ENV DATABASE_PATH=/data/hogar.db
ENV STATIC_DIR=/app/frontend/dist
EXPOSE 3000

WORKDIR /app/backend
CMD ["node", "src/server.js"]
