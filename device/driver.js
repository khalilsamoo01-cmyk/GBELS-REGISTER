// The register's database on the phone: SQLite in memory, written to the phone's own storage after every change.
// Photographs and scans are kept beside it one by one, so saving stays quick.
import initSqlJs from 'sql.js/dist/sql-wasm.js';
import wasmBinary from 'sql.js/dist/sql-wasm.wasm';

const NAME = 'gbels-register';
const idb = await new Promise((ok) => {
  let r; try { r = indexedDB.open(NAME, 1); } catch { ok(null); return; }
  r.onupgradeneeded = () => { r.result.createObjectStore('db'); r.result.createObjectStore('files'); };
  r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); r.onblocked = () => ok(null);
});
export const canKeep = Boolean(idb); // false in a private window or a preview: then nothing outlives the page
const memory = new Map();
const readKey = (store, key) => (idb ? new Promise((ok, no) => { const r = idb.transaction(store).objectStore(store).get(key); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }) : Promise.resolve(memory.get(`${store}/${key}`)));
function write(work) {
  if (!idb) { work({ put: (s, k, v) => memory.set(`${s}/${k}`, v), drop: (s, k) => memory.delete(`${s}/${k}`) }); return Promise.resolve(); }
  return new Promise((ok, no) => {
    const t = idb.transaction(['db', 'files'], 'readwrite', { durability: 'strict' });
    t.oncomplete = () => ok();
    t.onabort = () => no(Object.assign(new Error(`The phone did not keep the change: ${t.error?.message || 'stopped'}`), { storageFull: t.error?.name === 'QuotaExceededError' }));
    work({ put: (s, k, v) => t.objectStore(s).put(v, k), drop: (s, k) => t.objectStore(s).delete(k) });
  });
}

const SQL = await initSqlJs({ wasmBinary });
let saved = await readKey('db', 'register');
let db = new SQL.Database(saved);

const plain = (s) => (typeof s === 'string' ? { sql: s, args: [] } : { sql: s.sql, args: s.args || [] });
function query(sql, args) {
  const st = db.prepare(sql); const rows = [];
  try { st.bind(args.map((a) => (a === undefined ? null : a))); while (st.step()) rows.push(st.getAsObject()); } finally { st.free(); }
  return rows;
}
const isRead = (sql) => /^\s*select/i.test(sql);

async function commit(list) {
  const files = []; const gone = [];
  const ready = list.map(plain).map(({ sql, args }) => {
    if (/^insert.*into files/i.test(sql)) { files.push([args[0], args[3]]); return { sql, args: [args[0], args[1], args[2], new Uint8Array(), args[4]] }; }
    if (/^delete from files where id/i.test(sql)) gone.push(args[0]);
    return { sql, args };
  });
  let last = [];
  db.run('BEGIN');
  try { for (const { sql, args } of ready) last = query(sql, args); db.run('COMMIT'); } catch (e) { try { db.run('ROLLBACK'); } catch { /* already rolled back */ } throw e; }
  const bytes = db.export();
  try { await write((t) => { for (const [id, data] of files) t.put('files', id, new Uint8Array(data)); for (const id of gone) t.drop('files', id); t.put('db', 'register', bytes); }); } catch (e) {
    db.close(); db = new SQL.Database(saved); throw e; // the phone could not keep it, so it did not happen
  }
  saved = bytes;
  return { rows: last };
}

let line = Promise.resolve();
const inTurn = (fn) => { const next = line.then(fn, fn); line = next.catch(() => {}); return next; };
export const createClient = () => ({
  execute(s) {
    const { sql, args } = plain(s);
    if (!isRead(sql)) return inTurn(() => commit([{ sql, args }]));
    return inTurn(async () => {
      const rows = query(sql, args);
      if (/ data from files where id/i.test(sql) && rows[0]) { const d = await readKey('files', args[0]); if (!d) return { rows: [] }; rows[0].data = d; }
      return { rows };
    });
  },
  batch: (list) => inTurn(() => commit(list)),
});
