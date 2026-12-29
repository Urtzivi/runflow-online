'use strict';
// Supabase (PostgREST) simulado en memoria para pruebas: filtros eq, neq, in, gte, gt, lte, lt, is.null,
// not.is.null y like; select de columnas, order y limit. Cuenta consultas y bytes devueltos.
const http = require('http');

function parse(query) {
  const params = new URLSearchParams(query || '');
  const filters = [], out = { select: '*', order: null, limit: null, filters };
  for (const [key, value] of params) {
    if (key === 'select') out.select = value;
    else if (key === 'order') out.order = value;
    else if (key === 'limit') out.limit = Number(value);
    else if (key === 'on_conflict') continue;
    else filters.push([key, value]);
  }
  return out;
}
function cmp(a, b) { return String(a ?? '').localeCompare(String(b ?? '')); }
function match(row, [key, expr]) {
  const v = row[key];
  const [op, ...rest] = expr.split('.');
  const arg = rest.join('.');
  if (op === 'eq') return String(v) === arg;
  if (op === 'neq') return String(v) !== arg;
  if (op === 'in') return arg.replace(/^\(|\)$/g, '').split(',').includes(String(v));
  if (op === 'gte') return v !== null && v !== undefined && cmp(v, arg) >= 0;
  if (op === 'gt') return v !== null && v !== undefined && cmp(v, arg) > 0;
  if (op === 'lte') return v !== null && v !== undefined && cmp(v, arg) <= 0;
  if (op === 'lt') return v !== null && v !== undefined && cmp(v, arg) < 0;
  if (op === 'is') return arg === 'null' ? v === null || v === undefined : String(v) === arg;
  if (op === 'not') return !match(row, [key, arg]);
  if (op === 'like') { const re = new RegExp(`^${arg.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`); return re.test(String(v ?? '')); }
  throw new Error(`Operador no soportado en la prueba: ${op}`);
}
function project(row, select) {
  if (select === '*') return { ...row };
  return Object.fromEntries(select.split(',').map(c => c.trim()).filter(Boolean).map(c => [c, row[c] === undefined ? null : row[c]]));
}
function makeDb(tables = {}, options = {}) {
  const stats = { calls: 0, bytes: 0, byTable: {}, writes: [] };
  async function db(table, query = '', opts = {}) {
    stats.calls += 1; stats.byTable[table] = (stats.byTable[table] || 0) + 1;
    if (options.fail && options.fail(table, query)) throw Object.assign(new Error(`fallo simulado en ${table}`), { status: 503 });
    const method = opts.method || 'GET';
    if (method !== 'GET') { stats.writes.push({ table, method, query, body: opts.body }); if (method === 'POST') { (tables[table] = tables[table] || []).push(...[].concat(opts.body)); } return [].concat(opts.body || []); }
    const q = parse(query);
    let rows = (tables[table] || []).filter(row => q.filters.every(f => match(row, f)));
    if (q.order) {
      const keys = q.order.split(',').map(x => x.split('.'));
      rows = rows.slice().sort((a, b) => { for (const [k, dir] of keys) { const c = cmp(a[k], b[k]); if (c) return dir === 'desc' ? -c : c; } return 0; });
    }
    if (q.limit) rows = rows.slice(0, q.limit);
    const out = rows.map(r => project(r, q.select));
    stats.bytes += Buffer.byteLength(JSON.stringify(out));
    return out;
  }
  db.stats = stats; db.tables = tables;
  return db;
}
// Servidor HTTP con la misma base (para arrancar el proceso real del servidor contra él).
function serve(db) {
  const server = http.createServer(async (req, res) => {
    let body = ''; for await (const c of req) body += c;
    const u = new URL(req.url, 'http://x');
    const table = u.pathname.replace(/^\/rest\/v1\//, '');
    try {
      const rows = await db(table, u.search.slice(1), { method: req.method, body: body ? JSON.parse(body) : undefined });
      const text = JSON.stringify(rows);
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(text);
    } catch (error) { res.writeHead(error.status || 500, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ message: error.message })); }
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}
module.exports = { makeDb, serve, parse };
