// game/merchants.js — Etapa 131: COMERCIANTES VISITANTES. De tempos em tempos um mercador chega com uma ENCOMENDA: quer uma quantidade de um recurso
// por um preço acima da tabela (+35%), dentro de um prazo. É uma saída para excedentes que NÃO sofre a saturação do mercado comum. Aceitar é opcional.
const db = require('../database/db'); const Market = require('./marketCatalog');
db.exec(`CREATE TABLE IF NOT EXISTS merchant_visits (id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, name TEXT NOT NULL, icon TEXT NOT NULL, resource TEXT NOT NULL, qty INTEGER NOT NULL, unit_price REAL NOT NULL, appear_day INTEGER NOT NULL, expire_day INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'aberta')`);
const PREMIUM = 1.35, FIRST_DAY = 8, GAP = 14, STAY = 12;
const tierOf = (kid) => { try { return require('./prosperity').tier(kid); } catch (_e) { __kotDev(_e); return 0; } };
const boost = (kid) => { try { return require('./reputation').merchantBoost(kid); } catch (_e) { __kotDev(_e); return false; } };
const gapOf = (kid) => (tierOf(kid) >= 1 ? 11 : GAP) - (boost(kid) ? 3 : 0); const premOf = (kid) => (tierOf(kid) >= 3 ? PREMIUM + 0.1 : PREMIUM) + (boost(kid) ? 0.03 : 0);
const NAMES = [['Hassan, o Caravaneiro', '🐪'], ['Mestre Orlo', '🧔'], ['Dona Vesna', '👵'], ['Irmãos Valdez', '🧑‍🤝‍🧑'], ['Capitão Rhea', '⚓'], ['Sir Tobias, mercador de seda', '🎩']];
const day = (kid) => db.prepare('SELECT current_day d FROM kingdoms WHERE id = ?').get(kid).d;
function maybeVisit(kid) {
  const d = day(kid);
  db.prepare("UPDATE merchant_visits SET status = 'expirada' WHERE kingdom_id = ? AND status = 'aberta' AND expire_day < ?").run(kid, d);
  if (db.prepare("SELECT 1 FROM merchant_visits WHERE kingdom_id = ? AND status = 'aberta'").get(kid)) return;
  const last = db.prepare('SELECT MAX(appear_day) a FROM merchant_visits WHERE kingdom_id = ?').get(kid).a; if (d < FIRST_DAY || (last !== null && d - last < gapOf(kid))) return;
  const res = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kid); const keys = Object.keys(Market.BASE_PRICES).filter((k) => k !== 'gold' && k !== 'food' && k in res);
  if (!keys.length) return; const withStock = keys.filter((k) => res[k] >= 60); const pool = withStock.length ? withStock : keys; const resource = pool[Math.floor(Math.random() * pool.length)];
  const base = Market.BASE_PRICES[resource]; const target = 600 + Math.floor(Math.random() * 1400); const cap = Math.max(20, Math.floor(res[resource] * 0.6)); const qty = Math.max(20, Math.min(Math.round(target / base), withStock.length ? cap : 9999));
  const [name, icon] = NAMES[Math.floor(Math.random() * NAMES.length)];
  db.prepare('INSERT INTO merchant_visits (kingdom_id, name, icon, resource, qty, unit_price, appear_day, expire_day) VALUES (?,?,?,?,?,?,?,?)').run(kid, name, icon, resource, qty, Math.round(base * premOf(kid) * 100) / 100, d, d + STAY);
}
function view(kid, message) {
  maybeVisit(kid); const d = day(kid); const res = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kid);
  const v = db.prepare("SELECT * FROM merchant_visits WHERE kingdom_id = ? AND status = 'aberta' LIMIT 1").get(kid);
  const hist = db.prepare("SELECT name, icon, resource, qty, unit_price, status, appear_day FROM merchant_visits WHERE kingdom_id = ? AND status != 'aberta' ORDER BY id DESC LIMIT 4").all(kid);
  const last = db.prepare('SELECT MAX(appear_day) a FROM merchant_visits WHERE kingdom_id = ?').get(kid).a;
  return { message: message || null, day: d, nextInDays: v ? 0 : Math.max(1, (last === null ? FIRST_DAY : last + gapOf(kid)) - d),
    visit: v ? { id: v.id, name: v.name, icon: v.icon, resource: v.resource, label: (Market.RESOURCE_LABELS || {})[v.resource] || v.resource, qty: v.qty, unitPrice: v.unit_price, total: Math.round(v.qty * v.unit_price), have: Math.floor(res[v.resource]), canDeliver: res[v.resource] >= v.qty, daysLeft: Math.max(0, v.expire_day - d), premiumPct: Math.round((v.unit_price / (Market.BASE_PRICES[v.resource] || 1) - 1) * 100) } : null,
    history: hist.map((h) => ({ ...h, label: (Market.RESOURCE_LABELS || {})[h.resource] || h.resource })), why: `Mercadores visitam o reino de tempos em tempos (a cada ~${gapOf(kid)} dias; a prosperidade encurta o intervalo e aumenta o preço) com uma encomenda: pagam ${Math.round((premOf(kid) - 1) * 100)}% acima do preço de tabela e NÃO sofrem a saturação do mercado comum. É opcional: se o estoque não der, a oferta vai embora em ${STAY} dias.` };
}
function deliver(kid, id) {
  maybeVisit(kid); const v = db.prepare("SELECT * FROM merchant_visits WHERE id = ? AND kingdom_id = ? AND status = 'aberta'").get(id, kid); if (!v) throw new Error('Esta encomenda não está mais disponível.');
  const res = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kid); if (res[v.resource] < v.qty) throw new Error(`Falta estoque: a encomenda pede ${v.qty} e você tem ${Math.floor(res[v.resource])}.`);
  const total = Math.round(v.qty * v.unit_price); db.prepare(`UPDATE resources SET ${v.resource} = ${v.resource} - ?, gold = gold + ? WHERE kingdom_id = ?`).run(v.qty, total, kid); db.prepare("UPDATE merchant_visits SET status = 'entregue' WHERE id = ?").run(v.id);
  return view(kid, `${v.icon} ${v.name} levou ${v.qty} de ${(Market.RESOURCE_LABELS || {})[v.resource] || v.resource} e pagou 💰 ${total}.`);
}
function decline(kid, id) { const r = db.prepare("UPDATE merchant_visits SET status = 'recusada' WHERE id = ? AND kingdom_id = ? AND status = 'aberta'").run(id, kid); if (!r.changes) throw new Error('Esta encomenda não está mais disponível.'); return view(kid, 'Você dispensou o mercador. Outro virá em alguns dias.'); }
module.exports = { view, deliver, decline, PREMIUM, GAP, STAY };
