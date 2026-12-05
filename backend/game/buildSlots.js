require('../database/dev');
// game/buildSlots.js — Etapa 71: VAGAS EXTRAS DE CONSTRUÇÃO ALUGADAS COM OURO. A Etapa 68 mostrou que o gargalo do gasto é a fila de 4 vagas (com dezenas de construtores ociosos) e que o ouro, no meio e no fim do jogo,
// deixou de ser uma decisão. Agora o jogador pode contratar mestres de obra: cada vaga extra vale por 30 dias e custa mais que a anterior (preço quadrático, que também sobe com a era), até 8 vagas extras ativas.
const db = require('../database/db');
const MAX_RENTED = 8, DAYS = 30, BASE_COST = 400;
const dayOf = (kid) => db.prepare('SELECT current_day d FROM kingdoms WHERE id = ?').get(kid).d;
const eraOf = (kid) => { try { return require('./campaignEngine').ensureState(kid).era || 1; } catch (_e) { __kotDev(_e); return 1; } };
const baseCost = (kid) => Math.round(BASE_COST * (1 + 0.5 * (eraOf(kid) - 1)));
const slotCost = (n, base) => base * n * n; // o n-ésimo vaga extra ativa
function rows(kid) { return db.prepare('SELECT slots, until_day FROM build_slot_rentals WHERE kingdom_id = ? AND until_day > ? ORDER BY until_day').all(kid, dayOf(kid)); }
function activeSlots(kid) { return rows(kid).reduce((s, r) => s + r.slots, 0); }
function quote(kid, count) { const base = baseCost(kid); const have = activeSlots(kid); let total = 0; for (let i = 1; i <= count; i++) total += slotCost(have + i, base); return { base, have, count, total }; }
function status(kid) {
  const day = dayOf(kid); const r = rows(kid); const have = r.reduce((s, x) => s + x.slots, 0); const base = baseCost(kid); const next = have < MAX_RENTED ? slotCost(have + 1, base) : null;
  return { active: have, max: MAX_RENTED, days: DAYS, base, nextCost: next, nextExpiresIn: r.length ? r[0].until_day - day : null, rentals: r.map((x) => ({ slots: x.slots, expiresIn: x.until_day - day })), table: Array.from({ length: MAX_RENTED }, (_, i) => ({ slot: i + 1, cost: slotCost(i + 1, base) })) };
}
function rent(kid, count) {
  count = Math.floor(Number(count)); if (!(count >= 1)) throw new Error('Informe quantas vagas extras contratar (1 ou mais).'); const have = activeSlots(kid); if (have + count > MAX_RENTED) throw new Error(`No máximo ${MAX_RENTED} vagas extras ao mesmo tempo (você tem ${have}).`);
  const q = quote(kid, count); const gold = db.prepare('SELECT gold g FROM resources WHERE kingdom_id = ?').get(kid).g; if (gold < q.total) throw new Error(`Ouro insuficiente: ${count} vaga(s) extra(s) custam ${q.total} e você tem ${Math.floor(gold)}.`);
  const day = dayOf(kid); db.transaction(() => { db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(q.total, kid); db.prepare('INSERT INTO build_slot_rentals (kingdom_id, slots, until_day) VALUES (?, ?, ?)').run(kid, count, day + DAYS); })();
  return { message: `🏗️ ${count} vaga(s) extra(s) de construção por ${DAYS} dias (−${q.total} de ouro). Agora são ${have + count} extra(s).`, cost: q.total, status: status(kid) };
}
module.exports = { MAX_RENTED, DAYS, BASE_COST, slotCost, baseCost, activeSlots, quote, status, rent };
