-- ============================================================================
-- Esquema SQLite para Hogar
-- Ejecutado en cada arranque (CREATE TABLE IF NOT EXISTS = idempotente).
-- ============================================================================

PRAGMA journal_mode = WAL;      -- mejor concurrencia lectura/escritura
PRAGMA foreign_keys = ON;

-- --------------------------------------------------------------------------
-- Hogares: agrupan EXACTAMENTE a dos usuarios (la pareja).
-- El límite de 2 se valida en la capa de aplicación (routes/household.js).
-- --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS households (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL,
  invite_code TEXT    NOT NULL UNIQUE,   -- código para que la pareja se una
  created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- --------------------------------------------------------------------------
-- Usuarios: autenticación local (username, email, password hasheada).
-- --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT    NOT NULL UNIQUE,
  email         TEXT    NOT NULL UNIQUE,
  password_hash TEXT    NOT NULL,
  household_id  INTEGER REFERENCES households(id) ON DELETE SET NULL,
  created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_users_household ON users(household_id);

-- --------------------------------------------------------------------------
-- Tareas: cada una con puntaje (peso) editable y recurrencia.
-- recurrence: 'none' | 'daily' | 'weekly' | 'monthly'
-- --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tasks (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  household_id INTEGER NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  title        TEXT    NOT NULL,
  points       INTEGER NOT NULL DEFAULT 5,
  recurrence   TEXT    NOT NULL DEFAULT 'weekly'
                 CHECK (recurrence IN ('none','daily','weekly','monthly')),
  active       INTEGER NOT NULL DEFAULT 1,   -- 0 = archivada
  assigned_to  INTEGER REFERENCES users(id) ON DELETE SET NULL,  -- NULL = sin asignar
  status       TEXT    NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending','in_progress','completed')),
  created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_tasks_household ON tasks(household_id, active);

-- --------------------------------------------------------------------------
-- Historial de completados (memoria recurrente + balance semanal).
-- Guardamos los puntos "congelados" en el momento de completar por si el
-- peso de la tarea se edita después.
-- --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS task_completions (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id      INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  household_id INTEGER NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  points       INTEGER NOT NULL,
  completed_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_completions_task ON task_completions(task_id, completed_at);
CREATE INDEX IF NOT EXISTS idx_completions_house ON task_completions(household_id, completed_at);

-- --------------------------------------------------------------------------
-- Lista de compras colaborativa.
-- category: 'limpieza' | 'despensa' | 'frescos' | 'otros'
-- --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS shopping_items (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  household_id INTEGER NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  name         TEXT    NOT NULL,
  category     TEXT    NOT NULL DEFAULT 'otros'
                 CHECK (category IN ('limpieza','despensa','frescos','otros')),
  checked      INTEGER NOT NULL DEFAULT 0,
  added_by     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_shopping_household ON shopping_items(household_id, checked);

-- --------------------------------------------------------------------------
-- Historial de ítems comprados (para re-agregar rápido).
-- Se registra el nombre + categoría cada vez que un ítem se marca comprado.
-- --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS shopping_history (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  household_id INTEGER NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  name         TEXT    NOT NULL,
  category     TEXT    NOT NULL DEFAULT 'otros',
  last_used_at TEXT    NOT NULL DEFAULT (datetime('now')),
  use_count    INTEGER NOT NULL DEFAULT 1,
  UNIQUE (household_id, name)
);

CREATE INDEX IF NOT EXISTS idx_history_household ON shopping_history(household_id, last_used_at);
