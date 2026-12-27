import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { createClient } from '@libsql/client';
import { FIELDS } from '../public/js/shared.js';
import { config } from './config.js';

if (config.dbUrl.startsWith('file:')) mkdirSync(path.dirname(config.dbUrl.slice(5)), { recursive: true });
export const db = createClient({ url: config.dbUrl, authToken: config.dbToken });

const fieldColumns = FIELDS.map((f) => `"${f.key}" TEXT NOT NULL DEFAULT ''`).join(',\n    ');
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, role TEXT NOT NULL,
    pass TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active', createdAt TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, userId TEXT NOT NULL, expiresAt TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS students (
    id TEXT PRIMARY KEY, serial INTEGER NOT NULL UNIQUE, grKey TEXT NOT NULL UNIQUE,
    ${fieldColumns},
    photoId TEXT, docId TEXT, createdAt TEXT NOT NULL, createdBy TEXT NOT NULL, updatedAt TEXT NOT NULL, updatedBy TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS files (id TEXT PRIMARY KEY, mime TEXT NOT NULL, size INTEGER NOT NULL, data BLOB NOT NULL, createdAt TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS waiting (
    id TEXT PRIMARY KEY, no INTEGER NOT NULL, kind TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', data TEXT NOT NULL,
    photoId TEXT, docId TEXT, studentId TEXT, createdAt TEXT NOT NULL, handledAt TEXT, handledBy TEXT)`,
  `CREATE TABLE IF NOT EXISTS backups (id TEXT PRIMARY KEY, createdAt TEXT NOT NULL, by TEXT NOT NULL, reason TEXT NOT NULL, count INTEGER NOT NULL, fileIds TEXT NOT NULL, data BLOB NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS mail (
    id TEXT PRIMARY KEY, createdAt TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'queued',
    attempts INTEGER NOT NULL DEFAULT 0, error TEXT NOT NULL DEFAULT '', sentAt TEXT)`,
  `CREATE TABLE IF NOT EXISTS imports (id TEXT PRIMARY KEY, createdAt TEXT NOT NULL, fileName TEXT NOT NULL, version INTEGER NOT NULL, rows TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS mail_status ON mail (status, createdAt)`,
  `CREATE INDEX IF NOT EXISTS waiting_status ON waiting (status, createdAt)`,
  `INSERT OR IGNORE INTO settings (key, value) VALUES ('version', '1'), ('nextSerial', '1'), ('nextForm', '1')`,
];
await db.batch(SCHEMA, 'write');

// Registers made with the first version get the new columns here.
for (const [table, column] of [['users', 'phone'], ['users', 'code'], ['mail', 'toUser']]) {
  const have = (await db.execute(`SELECT name FROM pragma_table_info('${table}')`)).rows.map((r) => r.name);
  if (!have.includes(column)) await db.batch([`ALTER TABLE ${table} ADD COLUMN ${column} TEXT NOT NULL DEFAULT ''`], 'write');
}

export const all = async (sql, args = []) => (await db.execute({ sql, args })).rows.map((r) => ({ ...r }));
export const one = async (sql, args = []) => (await all(sql, args))[0];
export const run = (sql, args = []) => db.execute({ sql, args });
export const setting = async (key) => (await one('SELECT value FROM settings WHERE key = ?', [key]))?.value ?? null;
export const setSetting = (key, value) => ({ sql: 'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', args: [key, String(value)] });
