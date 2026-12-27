// The few Node functions the shared rules use, made for a browser.
import { Buffer } from 'buffer';
import { sha256 } from '@noble/hashes/sha2.js';
import { scryptAsync } from '@noble/hashes/scrypt.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import { gunzipSync as gunzip, gzipSync as gzip } from 'fflate';

export const randomUUID = () => (crypto.randomUUID ? crypto.randomUUID() : (() => { const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128; const h = bytesToHex(b); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`; })());
export const randomBytes = (n) => Buffer.from(crypto.getRandomValues(new Uint8Array(n)));
export const createHash = () => { let data = new Uint8Array(); return { update(s) { data = typeof s === 'string' ? utf8ToBytes(s) : s; return this; }, digest: () => bytesToHex(sha256(data)) }; };
export const timingSafeEqual = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; };
export const scrypt = (pw, salt, len, done) => { scryptAsync(utf8ToBytes(pw), new Uint8Array(salt), { N: 16384, r: 8, p: 1, dkLen: len }).then((k) => done(null, Buffer.from(k)), done); };
export const promisify = (fn) => (...a) => new Promise((ok, no) => { fn(...a, (e, v) => (e ? no(e) : ok(v))); });
export const gzipSync = (s) => Buffer.from(gzip(typeof s === 'string' ? utf8ToBytes(s) : s, { level: 6 }));
export const gunzipSync = (b) => Buffer.from(gunzip(b));
export const mkdirSync = () => {}; export const existsSync = () => false;
export default { dirname: () => '' };
