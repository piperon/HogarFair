# 🏠 Hogar — Limpieza y compras en pareja

PWA autohospedada para que **dos personas** repartan las tareas del hogar al **50/50**
y gestionen la lista de compras en tiempo real. Pensada para correr en un **NAS QNAP**
(Container Station) sin depender de ninguna nube ni base de datos externa.

- **Frontend:** Vite + React + Tailwind (PWA instalable, modo oscuro nativo, ~60 KB gzip).
- **Backend:** Node.js + Fastify + SQLite (`better-sqlite3`), WebSocket para tiempo real.
- **Datos:** un único archivo SQLite (`/data/hogar.db`), fácil de respaldar por volumen Docker.
- **Despliegue:** una sola imagen Docker (frontend + backend juntos).

---

## Características

| Módulo | Qué hace |
|---|---|
| **Autenticación** | Registro/login local con usuario, correo y contraseña (hash bcrypt). |
| **Hogar** | Une **exactamente a 2 usuarios** mediante un código de invitación de 6 caracteres. |
| **Tareas con pesos** | Cada tarea tiene un puntaje por dificultad (editable con un slider). Se siembran 12 tareas típicas al crear el hogar. |
| **Balance 50/50** | Suma semanal de puntos por persona con gráfico minimalista y % de reparto. |
| **Recurrencia** | Tareas diarias/semanales/mensuales que reaparecen solas al cumplir su ciclo; las de tipo *único* desaparecen al completarse. |
| **Compras** | Lista colaborativa con **auto-categorización** (Frescos / Despensa / Limpieza / Otros), sincronización en vivo por WebSocket e historial rápido para re-agregar. |
| **Notificaciones** | Cuando tu pareja completa una tarea, recibes un **toast** en la app y una **notificación local del sistema** (quién, qué y cuántos puntos). |

---

## Despliegue en QNAP (Container Station)

### Opción A — con docker-compose (recomendado)

1. Copia toda esta carpeta al NAS, p. ej. en `/share/Container/hogar`.
2. **Edita `docker-compose.yml`** y cambia `JWT_SECRET` por una cadena larga y aleatoria.
   (Opcional) Mapea el volumen a una carpeta compartida para respaldos:
   ```yaml
   volumes:
     - /share/Container/hogar/data:/data
   ```
3. En Container Station → **Crear aplicación** → pega el `docker-compose.yml`,
   o por SSH:
   ```bash
   cd /share/Container/hogar
   docker compose up -d --build
   ```
4. Abre `http://IP-DEL-NAS:8080` desde el móvil (en la misma red local).

### Opción B — imagen manual

```bash
docker build -t hogar-app:latest .
docker run -d --name hogar --restart unless-stopped \
  -p 8080:3000 \
  -e JWT_SECRET="pon-aqui-un-secreto-largo" \
  -v hogar-data:/data \
  hogar-app:latest
```

### Notificaciones

Son **notificaciones locales** disparadas por el propio dispositivo al recibir el evento
por WebSocket — **no usan ningún servidor push externo** (fiel a la premisa "sin nube").

- Actívalas con el botón **“Activar notificaciones”** del Dashboard (en iPhone, la petición
  debe nacer de ese toque y la PWA debe estar instalada en la pantalla de inicio).
- Funcionan mientras la app esté **abierta o corriendo en segundo plano** (WebSocket vivo).
- **Limitación:** con la app **totalmente cerrada** en iOS, la entrega inmediata requeriría
  **Web Push (VAPID)**, que enruta por los servidores de Apple/Google. Se dejó fuera a
  propósito para no depender de la nube; es una posible mejora futura si se acepta ese matiz.

### Instalar como app en el móvil (PWA)
Abre la URL en Safari (iPhone) o Chrome (Android) → **Compartir / menú** →
**“Añadir a pantalla de inicio”**. Se instala como app a pantalla completa.

> ℹ️ Para instalarse como PWA, algunos navegadores exigen HTTPS. En red local por IP
> suele funcionar igualmente; si tu QNAP tiene un dominio/HTTPS (p. ej. vía reverse proxy),
> la instalación será plena en todos los dispositivos.

---

## Desarrollo local

> ⚠️ **Node 24+ / Node 26:** `better-sqlite3` aún no publica binarios precompilados para
> las versiones más nuevas de Node y fallará al compilar. Usa **Node 20 LTS** (lo que usa
> la imagen Docker) o trabaja directamente dentro del contenedor.

```bash
# Backend (terminal 1) — requiere Node 20
cd backend
npm install
JWT_SECRET=dev npm run dev        # http://localhost:3000

# Frontend (terminal 2)
cd frontend
npm install
npm run dev                       # http://localhost:5173 (proxy a /api y /ws)
```

En desarrollo, Vite (5173) proxya `/api` y `/ws` al backend (3000), así trabajas
con un solo origen igual que en producción.

### Prueba E2E del backend
`test/e2e.mjs` ejercita toda la API (auth → hogar → tareas → balance → compras).
Con el servidor corriendo en `:3000`:
```bash
node test/e2e.mjs
```

---

## Variables de entorno (backend)

| Variable | Por defecto | Descripción |
|---|---|---|
| `PORT` | `3000` | Puerto de escucha. |
| `DATABASE_PATH` | `/data/hogar.db` | Ruta del archivo SQLite (persístelo con un volumen). |
| `JWT_SECRET` | *(dev)* | **Cámbialo en producción.** Firma los tokens de sesión. |
| `JWT_EXPIRES_IN` | `30d` | Duración de la sesión. |
| `STATIC_DIR` | `/app/frontend/dist` | Carpeta del frontend compilado que sirve Fastify. |

---

## Respaldo

Toda la información vive en un solo archivo. Para respaldar:
```bash
# Copia en caliente segura (WAL) desde el host
docker exec hogar sh -c "cp /data/hogar.db /data/backup-$(date +%F).db"
```
O simplemente copia la carpeta del volumen (`/data`) mapeada en el NAS.

---

## Estructura

```
.
├── docker-compose.yml        # Despliegue de una sola app
├── Dockerfile                # Multi-stage: build frontend + backend + runtime
├── backend/
│   └── src/
│       ├── server.js         # Fastify: API + WebSocket + estáticos
│       ├── db.js schema.sql  # SQLite (esquema idempotente)
│       ├── auth.js           # bcrypt + JWT
│       ├── ws.js             # tiempo real por hogar
│       ├── routes/           # auth, household, tasks, shopping
│       └── lib/              # recurrence.js, categorize.js
└── frontend/
    ├── public/               # manifest.json, sw.js, iconos PWA
    └── src/
        ├── pages/            # Login, Household, Dashboard, Tasks, Shopping
        ├── components/       # BottomNav, Icons
        └── context/          # AuthContext
```
