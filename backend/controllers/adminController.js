require('../database/dev');
// controllers/adminController.js — Etapa 97: API DO ADMINISTRADOR (testes). TODA rota passa por requireAuth + requireAdmin (checado no servidor). Cada ação é registrada em admin_log.
const db = require('../database/db'); const A = require('../game/adminActions'); const F = require('../game/adminFlags'); const Setup = require('../game/adminSetup');
const log = (adminId, kid, action, detail) => { try { db.prepare('INSERT INTO admin_log (admin_id, kingdom_id, action, detail) VALUES (?,?,?,?)').run(adminId, kid || null, action, String(detail || '').slice(0, 2000)); } catch (_e) { __kotDev(_e); /* o registro nunca derruba a ação */ } };
function resolveKingdom(req) { const raw = (req.body && req.body.kingdomId) || req.query.kingdomId; let k = null; if (raw) k = db.prepare('SELECT k.*, u.username FROM kingdoms k JOIN users u ON u.id = k.user_id WHERE k.id = ?').get(Number(raw)); else k = db.prepare('SELECT k.*, u.username FROM kingdoms k JOIN users u ON u.id = k.user_id WHERE k.user_id = ?').get(req.userId); return k || null; }
function optionsFor(kind, kid) {
  const C = require('../game/campaignCatalog'); const D = require('../game/cityDepth');
  if (kind === 'cities') return kid ? db.prepare('SELECT s.id, s.name, s.is_capital, c.level FROM settlements s LEFT JOIN city_state c ON c.settlement_id = s.id WHERE s.kingdom_id = ? ORDER BY s.is_capital DESC, s.id').all(kid).map((s) => ({ value: s.id, label: `${s.name}${s.is_capital ? ' (capital)' : ` (nível ${s.level || 1})`}` })) : [];
  if (kind === 'units') { const U = require('../game/militaryUnitsCatalog'); const arr = Array.isArray(U.UNITS) ? U.UNITS : Object.values(U.UNITS); return arr.map((u) => ({ value: u.key, label: u.name || u.key })); }
  if (kind === 'vocations') return [{ value: '', label: '(nenhuma)' }, ...Object.entries(D.VOCATIONS).map(([k, v]) => ({ value: k, label: `${v.icon} ${v.name}` }))];
  if (kind === 'arcs') return [{ value: 'arco_capital', label: 'A cidade que queria ser capital' }, { value: 'arco_governador', label: 'O governador que sumiu com o tesouro' }, ...require('../game/cityContent').ARC_STARTS.map((a) => ({ value: a.prefix, label: `${a.icon} ${a.prefix.replace('arco_', '')}` }))];
  if (kind === 'crises') return Object.entries(C.CRISES).map(([k, v]) => ({ value: k, label: `${v.icon || ''} ${v.name}` }));
  if (kind === 'difficulties') return Object.keys(C.DIFFICULTIES).map((k) => ({ value: k, label: k }));
  if (kind === 'ais') return db.prepare('SELECT id, name FROM ai_kingdoms ORDER BY id').all().map((x) => ({ value: x.id, label: x.name }));
  if (kind === 'flags') return Object.entries(F.FLAGS).map(([k, l]) => ({ value: k, label: l }));
  if (kind === 'users') return db.prepare('SELECT id, username, is_admin FROM users ORDER BY id').all().map((u) => ({ value: u.id, label: `${u.username}${u.is_admin ? ' (admin)' : ''}` }));
  return [];
}
function info(req, res) {
  const k = resolveKingdom(req); const kid = k ? k.id : null; const groups = {};
  for (const [key, a] of Object.entries(A.ACTIONS)) { const fields = a.fields.map((f) => (f.optionsFrom ? { ...f, options: optionsFor(f.optionsFrom, kid) } : f)); (groups[a.group] = groups[a.group] || []).push({ key, label: a.label, desc: a.desc, danger: !!a.danger, global: !!a.global, fields }); }
  const kingdoms = db.prepare('SELECT k.id, k.name, k.current_day day, u.username FROM kingdoms k JOIN users u ON u.id = k.user_id ORDER BY k.id').all();
  return res.json({ enabled: true, admin: db.prepare('SELECT id, username FROM users WHERE id = ?').get(req.userId), kingdomId: kid, kingdom: k ? { id: k.id, name: k.name, username: k.username, day: k.current_day } : null, kingdoms, flags: kid ? F.flagsOf(kid) : [], groups: Object.entries(groups).map(([name, actions]) => ({ name, actions })) });
}
function run(req, res) {
  const b = req.body || {}; const a = A.ACTIONS[b.action]; if (!a) return res.status(400).json({ error: 'Ação desconhecida.' }); const k = resolveKingdom(req); if (!a.global && !k) return res.status(400).json({ error: 'Escolha um reino (o administrador ainda não criou o dele).' });
  const ctx = { kid: k ? k.id : null, kingdom: k, adminId: req.userId }; const p = b.params && typeof b.params === 'object' ? b.params : {};
  try { const r = a.run(ctx, p) || {}; log(req.userId, ctx.kid, b.action, JSON.stringify(p).slice(0, 600) + ' → ' + (r.message || '')); return res.json({ ok: true, ...r }); }
  catch (err) { log(req.userId, ctx.kid, b.action + ' (FALHOU)', `${JSON.stringify(p).slice(0, 400)} → ${err.message}`); return res.status(400).json({ error: err.message }); }
}
const users = (req, res) => res.json({ users: db.prepare('SELECT u.id, u.username, u.email, u.created_at, u.last_login_at, u.is_admin, k.id kingdomId, k.name kingdom, k.current_day day FROM users u LEFT JOIN kingdoms k ON k.user_id = u.id ORDER BY u.id').all() });
const logList = (req, res) => res.json({ log: db.prepare('SELECT l.id, l.created_at, u.username admin, l.kingdom_id kingdomId, l.action, l.detail FROM admin_log l LEFT JOIN users u ON u.id = l.admin_id ORDER BY l.id DESC LIMIT ?').all(Math.min(500, Math.max(1, Number(req.query.limit) || 100))) });
function search(req, res) {
  const q = String(req.query.q || '').trim().toLowerCase(); const kind = req.query.kind; if (q.length < 2) return res.json({ results: [] });
  if (kind === 'building') { const B = require('../game/buildingsCatalog'); return res.json({ results: B.BUILDINGS.filter((b) => (b.key + ' ' + (b.name || '')).toLowerCase().includes(q)).slice(0, 30).map((b) => ({ key: b.key, label: `${b.name || b.key} (${b.key})` })) }); }
  if (kind === 'event') { const E = require('../game/eventsCatalog').EVENTS || []; return res.json({ results: E.filter((e) => (e.key + ' ' + (e.title || '')).toLowerCase().includes(q)).slice(0, 30).map((e) => ({ key: e.key, label: `${e.title || e.key} (${e.key})` })) }); }
  return res.status(400).json({ error: 'Tipo de busca inválido.' });
}
function tables(req, res) { const k = resolveKingdom(req); const names = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map((r) => r.name); const out = names.map((n) => { const cols = db.prepare(`PRAGMA table_info("${n}")`).all().map((c) => c.name); let rows = null; try { rows = cols.includes('kingdom_id') && k ? db.prepare(`SELECT COUNT(*) c FROM "${n}" WHERE kingdom_id = ?`).get(k.id).c : db.prepare(`SELECT COUNT(*) c FROM "${n}"`).get().c; } catch (_e) { __kotDev(_e); rows = null; } return { name: n, columns: cols.length, rows, scoped: cols.includes('kingdom_id') && !!k }; }); return res.json({ tables: out }); }
function table(req, res) { const name = req.params.name; const ok = db.prepare("SELECT 1 x FROM sqlite_master WHERE type = 'table' AND name = ?").get(name); if (!ok) return res.status(404).json({ error: 'Tabela inexistente.' }); const k = resolveKingdom(req); const cols = db.prepare(`PRAGMA table_info("${name}")`).all().map((c) => c.name); const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50)); const scoped = cols.includes('kingdom_id') && k && req.query.all !== '1'; const rows = scoped ? db.prepare(`SELECT * FROM "${name}" WHERE kingdom_id = ? LIMIT ?`).all(k.id, limit) : db.prepare(`SELECT * FROM "${name}" LIMIT ?`).all(limit); return res.json({ name, columns: cols, scoped, rows }); }
function sql(req, res) {
  const b = req.body || {}; let text = String(b.sql || '').trim().replace(/;+\s*$/, ''); if (!text) return res.status(400).json({ error: 'Escreva um comando SQL.' }); if (text.length > 5000) return res.status(400).json({ error: 'Comando longo demais (máx. 5.000 caracteres).' }); if (/\b(attach|detach|load_extension)\b/i.test(text)) return res.status(400).json({ error: 'ATTACH, DETACH e extensões estão bloqueados.' });
  let stmt; try { stmt = db.prepare(text); } catch (err) { return res.status(400).json({ error: 'SQL inválido (um comando por vez): ' + err.message }); }
  try { if (stmt.reader) { const rows = stmt.all().slice(0, 500); log(req.userId, null, 'sql (leitura)', text); return res.json({ ok: true, kind: 'read', rows, columns: rows[0] ? Object.keys(rows[0]) : [], truncated: rows.length >= 500 }); }
    if (b.confirm !== true) return res.status(400).json({ error: 'Este comando ALTERA o banco. Marque a confirmação para executar.', needsConfirm: true }); const r = stmt.run(); log(req.userId, null, 'sql (ESCRITA)', `${text} → ${r.changes} linha(s)`); return res.json({ ok: true, kind: 'write', changes: r.changes, message: `${r.changes} linha(s) afetada(s).` }); }
  catch (err) { log(req.userId, null, 'sql (FALHOU)', `${text} → ${err.message}`); return res.status(400).json({ error: err.message }); }
}
function backups(req, res) { const fs = require('fs'); const path = require('path'); const dir = path.join(Setup.dataDir(), 'backups'); let list = []; try { list = fs.readdirSync(dir).filter((f) => f.endsWith('.sqlite')).map((f) => ({ file: f, kb: Math.round(fs.statSync(path.join(dir, f)).size / 1024), at: fs.statSync(path.join(dir, f)).mtime.toISOString() })).sort((a, b2) => b2.at.localeCompare(a.at)); } catch (_e) { __kotDev(_e); list = []; } return res.json({ dir, backups: list }); }
module.exports = { info, run, users, logList, search, tables, table, sql, backups };
