require('../database/dev');
// game/vassalLevies.js — Etapa 110: TROPAS EMPRESTADAS por vassalos (cidades e reinos de IA). Compartilhado por game/vassalRulers.js e game/aiVassals.js.
// As tropas entram como a unidade `milicia_vassala` (uma só linha por reino, como o resto do exército supõe), de modo que as BAIXAS DE GUERRA recaem só nelas (antes elas se misturavam aos seus soldados).
// No fim do prazo voltam os SOBREVIVENTES (rateio das baixas entre os empréstimos ativos), tirados primeiro da reserva parada e depois de exércitos que não estejam em campanha; o que ainda estiver em campanha volta quando terminar.
const db = require('../database/db');
const KEY = 'milicia_vassala'; const jget = (s, d) => { try { const v = JSON.parse(s); return v === null || v === undefined ? d : v; } catch (_e) { __kotDev(_e); return d; } };
const q1 = (sql, ...a) => db.prepare(sql).get(...a); const qa = (sql, ...a) => db.prepare(sql).all(...a);
const pool = (kid, key = KEY) => qa('SELECT quantity FROM army_units WHERE kingdom_id = ? AND unit_key = ?', kid, key).reduce((s, r) => s + r.quantity, 0);
function addMilitia(kid, q) { const ex = q1('SELECT id FROM army_units WHERE kingdom_id = ? AND unit_key = ? ORDER BY id LIMIT 1', kid, KEY); if (ex) db.prepare('UPDATE army_units SET quantity = quantity + ? WHERE id = ?').run(q, ex.id); else db.prepare('INSERT INTO army_units (kingdom_id, unit_key, quantity, experience, is_mercenary) VALUES (?, ?, ?, 20, 0)').run(kid, KEY, q); }
const allocated = (kid, key = KEY) => qa('SELECT composition_json c FROM armies WHERE kingdom_id = ?', kid).reduce((s, a) => s + (jget(a.c, {})[key] || 0), 0);
function lend(kid, { sid = 0, aiId = 0, quantity, day, days }) { addMilitia(kid, quantity); return db.prepare('INSERT INTO vassal_levies (settlement_id, kingdom_id, quantity, start_day, until_day, unit_key, ai_id) VALUES (?,?,?,?,?,?,?)').run(sid, kid, quantity, day, day + days, KEY, aiId).lastInsertRowid; }
// tira `n` unidades de `key` do reino: primeiro da reserva parada, depois de exércitos que NÃO estão em campanha. Devolve quantas conseguiu tirar.
function take(kid, key, n) {
  const row = qa('SELECT id, quantity FROM army_units WHERE kingdom_id = ? AND unit_key = ? ORDER BY id', kid, key); const total = row.reduce((s, r) => s + r.quantity, 0); let want = Math.min(n, total); if (want <= 0) return 0;
  const parada = Math.max(0, total - allocated(kid, key)); let done = 0; const daReserva = Math.min(want, parada); done += daReserva; want -= daReserva;
  if (want > 0) { for (const a of qa("SELECT id, composition_json c, status, is_home FROM armies WHERE kingdom_id = ? AND status != 'em_campanha' ORDER BY is_home, id", kid)) { if (want <= 0) break; const comp = jget(a.c, {}); const x = Math.min(comp[key] || 0, want); if (x > 0) { comp[key] -= x; if (comp[key] <= 0) delete comp[key]; db.prepare('UPDATE armies SET composition_json = ? WHERE id = ?').run(JSON.stringify(comp), a.id); done += x; want -= x; } } }
  let rest = done; for (const r of row) { if (rest <= 0) break; const x = Math.min(r.quantity, rest); db.prepare('UPDATE army_units SET quantity = quantity - ? WHERE id = ?').run(x, r.id); rest -= x; } db.prepare('DELETE FROM army_units WHERE kingdom_id = ? AND unit_key = ? AND quantity <= 0').run(kid, key);
  return done;
}
// Devolve o que for possível de um empréstimo vencido. Retorna { returned, lost, pending, first } (first = primeira tentativa).
function settle(lv, day) {
  const key = lv.unit_key || 'soldado'; let first = false;
  if (!lv.settled) { first = true; let surv = lv.quantity;
    if (key === KEY) { const ativos = qa('SELECT quantity q FROM vassal_levies WHERE kingdom_id = ? AND returned = 0 AND settled = 0 AND unit_key = ?', lv.kingdom_id, KEY).reduce((s, r) => s + r.q, 0); const r = ativos > 0 ? Math.min(1, pool(lv.kingdom_id, KEY) / ativos) : 1; surv = Math.round(lv.quantity * r); }
    else surv = Math.min(lv.quantity, pool(lv.kingdom_id, key)); /* empréstimos antigos (Etapa 109) usavam a reserva de soldados */
    db.prepare('UPDATE vassal_levies SET quantity = ?, settled = 1, pending_since = ? WHERE id = ?').run(surv, day, lv.id); lv = { ...lv, orig: lv.quantity, quantity: surv, settled: 1 }; }
  const lost = first ? lv.orig - lv.quantity : 0; const returned = take(lv.kingdom_id, key, lv.quantity); const pending = lv.quantity - returned;
  if (pending > 0) db.prepare('UPDATE vassal_levies SET quantity = ?, until_day = ? WHERE id = ?').run(pending, day + 5, lv.id); else db.prepare('UPDATE vassal_levies SET returned = 1, survivors = ?, quantity = ? WHERE id = ?').run(returned, returned, lv.id);
  return { returned, lost, pending, first, orig: lv.orig };
}
const due = (filter, ...a) => qa(`SELECT * FROM vassal_levies WHERE returned = 0 AND until_day <= ? AND ${filter}`, ...a);
// quando o vassalo rompe com a coroa, as tropas emprestadas ficam com ela (viram soldados comuns)
function convertToSoldiers(kid, quantity) {
  const x = Math.min(quantity, pool(kid, KEY)); if (x <= 0) return 0; const got = take(kid, KEY, x); if (got <= 0) return 0; const ex = q1("SELECT id FROM army_units WHERE kingdom_id = ? AND unit_key = 'soldado' ORDER BY id LIMIT 1", kid);
  if (ex) db.prepare('UPDATE army_units SET quantity = quantity + ? WHERE id = ?').run(got, ex.id); else db.prepare("INSERT INTO army_units (kingdom_id, unit_key, quantity, experience, is_mercenary) VALUES (?, 'soldado', ?, 20, 0)").run(kid, got); return got;
}
module.exports = { KEY, pool, allocated, addMilitia, lend, take, settle, due, convertToSoldiers };
