import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';

const __dirname = dirname(fileURLToPath(import.meta.url));

const DB_PATH = process.env.DATABASE_PATH || join(__dirname, '..', 'hogar.db');

// Aseguramos que exista la carpeta destino (p.ej. /data en Docker)
try {
  mkdirSync(dirname(DB_PATH), { recursive: true });
} catch {
  /* la carpeta ya existe */
}

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Aplicamos el esquema (idempotente) en cada arranque.
const schema = readFileSync(join(__dirname, 'schema.sql'), 'utf8');
db.exec(schema);

// Migraciones aditivas: agregan columnas nuevas a bases de datos ya existentes
// (CREATE TABLE IF NOT EXISTS no las toca si la tabla ya existía).
const taskCols = db.prepare('PRAGMA table_info(tasks)').all().map((c) => c.name);
if (!taskCols.includes('assigned_to')) {
  db.exec('ALTER TABLE tasks ADD COLUMN assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL');
}
if (!taskCols.includes('status')) {
  db.exec(
    "ALTER TABLE tasks ADD COLUMN status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','in_progress','completed'))"
  );
}

console.log(`[db] SQLite listo en ${DB_PATH}`);
