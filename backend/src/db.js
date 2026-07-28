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

console.log(`[db] SQLite listo en ${DB_PATH}`);
