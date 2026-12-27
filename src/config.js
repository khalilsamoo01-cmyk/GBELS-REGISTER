import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Settings can come from the hosting panel or from a file named .env beside server.js.
const envFile = path.join(ROOT, '.env');
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}
const env = process.env;

export const OWNER_EMAIL = 'khalilsamoo01@gmail.com';
export const OWNER_NAME = 'Khalil Ahmed';

export const config = {
  port: Number(env.PORT) || 3000,
  publicUrl: (env.PUBLIC_URL || env.RENDER_EXTERNAL_URL || `http://localhost:${Number(env.PORT) || 3000}`).replace(/\/+$/, ''),
  dbUrl: env.TURSO_DATABASE_URL || `file:${path.resolve(ROOT, env.DATA_DIR || 'data', 'register.db')}`,
  dbToken: env.TURSO_AUTH_TOKEN || undefined,
  setupCode: (env.OWNER_SETUP_CODE || '').trim(),
  mailUrl: env.MAIL_URL || `https://formsubmit.co/ajax/${OWNER_EMAIL}`,
  mailOff: env.MAIL_OFF === '1',
  githubApi: env.GITHUB_API || 'https://api.github.com', githubRaw: env.GITHUB_RAW || 'https://raw.githubusercontent.com', schoolRepo: '',
};
config.secure = config.publicUrl.startsWith('https://');
config.onFreeDisk = Boolean(env.RENDER) && !env.TURSO_DATABASE_URL && !env.DATA_DIR;
