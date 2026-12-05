require('../database/dev');
// game/aiVassals.js — Etapa 110: REINOS DE IA VASSALOS. Um reino de IA sob Tratado de Vassalagem ativo (diplomacia) deixa de ser só um número de tarifa: paga TRIBUTO de verdade, o governante dele (o da própria IA)
// PENSA a cada 20 dias (presentear, reforçar o exército, pedir autonomia, conspirar), pede autonomia a VOCÊ (você responde), tem uma lealdade à coroa, empresta TROPAS (proporcionais à força militar dele)
// e, se a lealdade cai demais e a autonomia é baixa, ROMPE o tratado. Mesma mente e mesmas regras dos vassalos-cidade (game/vassalRulers.js); as tropas usam game/vassalLevies.js.
const db = require('../database/db'); const Mind = require('./mind'); const Levies = require('./vassalLevies');
const q1 = (sql, ...a) => db.prepare(sql).get(...a); const qa = (sql, ...a) => db.prepare(sql).all(...a);
const jget = (s, d) => { try { const v = JSON.parse(s); return v === null || v === undefined ? d : v; } catch (_e) { __kotDev(_e); return d; } };
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const THINK_EVERY = 20, LEVY_DAYS = 60, LEVY_COOLDOWN = 40, AUTONOMY_COOLDOWN = 30, SOLDIERS_PER_POINT = 8, TRIBUTE_EVERY = 10; const forcado = () => process.env.KOT_VASSAL_MIND === 'sempre';
const tributePct = (a) => clamp(Math.round(30 - a * 0.25), 5, 30);
const ACOES = { presentear: 'enviar um presente ao suserano', reforcar: 'reforçar o exército', pedir_autonomia: 'pedir mais autonomia', conspirar: 'conspirar contra a coroa', esperar: 'esperar' };
const labelLoyalty = (l) => (l >= 75 ? 'fiel' : l >= 55 ? 'leal' : l >= 35 ? 'frio' : l >= 20 ? 'inquieto' : 'conspirador');
const treaty = (kid, aiId) => q1("SELECT * FROM treaties WHERE kingdom_id = ? AND ai_kingdom_id = ? AND type = 'vassalagem' AND status = 'ativo'", kid, aiId);
const rulerOf = (kid, aiId) => q1("SELECT * FROM ai_people WHERE kingdom_id = ? AND ai_id = ? AND role = 'governante' AND status = 'ativo'", kid, aiId);
const traitsOf = (kid, aiId) => { const r = rulerOf(kid, aiId); return r ? jget(r.traits_json, []) : []; };
const mil = (kid, aiId) => (q1('SELECT military m, wealth w FROM ai_state WHERE kingdom_id = ? AND ai_id = ?', kid, aiId) || { m: 40, w: 50 });
const chron = (kid, aiId, day, kind, text, icon) => require('./aiMind').chron(kid, aiId, day, kind, text, icon);
function ensure(kid, aiId, day) {
  let v = q1('SELECT * FROM ai_vassal WHERE kingdom_id = ? AND ai_id = ?', kid, aiId); if (v) return v;
  const rel = q1('SELECT trust FROM diplomacy_relations WHERE kingdom_id = ? AND ai_kingdom_id = ?', kid, aiId) || { trust: 70 }; db.prepare('INSERT INTO ai_vassal (kingdom_id, ai_id, autonomy, loyalty, since_day) VALUES (?,?,?,?,?)').run(kid, aiId, 50, clamp(50 + (rel.trust - 60) * 0.3), day);
  return q1('SELECT * FROM ai_vassal WHERE kingdom_id = ? AND ai_id = ?', kid, aiId);
}
function rompe(kid, ai, day, notes) {
  db.prepare("UPDATE treaties SET status = 'quebrado', broken_day = ? WHERE kingdom_id = ? AND ai_kingdom_id = ? AND type = 'vassalagem' AND status = 'ativo'").run(day, kid, ai.id); db.prepare('UPDATE diplomacy_relations SET trust = MAX(0, trust - 30), respect = MAX(0, respect - 10) WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(kid, ai.id);
  for (const lv of qa('SELECT * FROM vassal_levies WHERE kingdom_id = ? AND ai_id = ? AND returned = 0', kid, ai.id)) Levies.convertToSoldiers(kid, lv.quantity); db.prepare('UPDATE vassal_levies SET returned = 1, survivors = 0 WHERE kingdom_id = ? AND ai_id = ? AND returned = 0').run(kid, ai.id); db.prepare('DELETE FROM ai_vassal WHERE kingdom_id = ? AND ai_id = ?').run(kid, ai.id);
  db.prepare("UPDATE ai_world SET goal_key = 'vingar', goal_target = -1, progress = 0, goal_since = ?, revealed = 0 WHERE kingdom_id = ? AND ai_id = ?").run(day, kid, ai.id);
  const txt = `${ai.name} ROMPEU o Tratado de Vassalagem e deixou de pagar tributo: quer se vingar da coroa.`; chron(kid, ai.id, day, 'vassalo_rompeu', txt, '🗡️'); notes.push({ icon: '🗡️', category: 'warning', message: txt });
}
function think(kid, ai, v, day, notes) {
  const t = traitsOf(kid, ai.id); const m = Mind.personality('aivassal' + ai.id, { boldness: t.includes('ambicioso') ? 0.2 : 0, patience: t.includes('prudente') ? 0.15 : 0 }); const L = v.loyalty, A = v.autonomy; const { m: military, w: wealth } = mil(kid, ai.id); const pend = !!v.request_kind;
  const opcoes = [{ key: 'presentear', utility: wealth >= 30 ? 10 + L * 0.15 + (t.includes('generoso') ? 8 : 0) - (t.includes('ambicioso') ? 6 : 0) : -50 }, { key: 'reforcar', utility: wealth >= 20 ? 12 + (t.includes('ambicioso') ? 6 : 0) + (100 - L) * 0.06 - military * 0.05 : -50 },
    { key: 'pedir_autonomia', utility: pend || A >= 90 ? -50 : (80 - A) * 0.4 + (t.includes('ambicioso') ? 6 : 0) }, { key: 'conspirar', utility: L < 45 ? (45 - L) * 0.9 + 4 + (t.includes('ambicioso') ? 8 : 0) + m.boldness * 8 : -20 }, { key: 'esperar', utility: 12 }];
  const a = (forcado() ? opcoes.slice().sort((x, y) => y.utility - x.utility)[0] : Mind.decide(opcoes, m)).key; let det = '';
  if (a === 'presentear') { const g = Math.round(wealth * 3); db.prepare('UPDATE ai_state SET wealth = MAX(0, wealth - 10) WHERE kingdom_id = ? AND ai_id = ?').run(kid, ai.id); require('./gameEngine').applyEffectToKingdom(kid, { gold: g }); db.prepare('UPDATE ai_vassal SET loyalty = MIN(100, loyalty + 2) WHERE kingdom_id = ? AND ai_id = ?').run(kid, ai.id); det = `${g} de ouro`; }
  else if (a === 'reforcar') { db.prepare('UPDATE ai_state SET military = MIN(100, military + 10), wealth = MAX(0, wealth - 15) WHERE kingdom_id = ? AND ai_id = ?').run(kid, ai.id); det = 'a força militar cresce'; }
  else if (a === 'pedir_autonomia') { db.prepare("UPDATE ai_vassal SET request_kind = 'autonomia', request_day = ?, request_until = ? WHERE kingdom_id = ? AND ai_id = ?").run(day, day + 25, kid, ai.id); notes.push({ icon: '👑', category: 'info', message: `${ai.name}, seu vassalo, pede mais autonomia. Responda no painel Mundo (Reinos vassalos).` }); }
  else if (a === 'conspirar') { db.prepare('UPDATE ai_vassal SET loyalty = MAX(0, loyalty - 6) WHERE kingdom_id = ? AND ai_id = ?').run(kid, ai.id); det = 'a lealdade dele cai'; }
  db.prepare('UPDATE ai_vassal SET last_action = ?, last_action_day = ? WHERE kingdom_id = ? AND ai_id = ?').run(a, day, kid, ai.id); if (a !== 'esperar') chron(kid, ai.id, day, 'vassalo_' + a, `${ai.name} (vassalo) decidiu ${ACOES[a]}${det ? ' (' + det + ')' : ''}.`, '👑');
  if (a === 'conspirar') { const v2 = q1('SELECT * FROM ai_vassal WHERE kingdom_id = ? AND ai_id = ?', kid, ai.id); if (v2 && v2.loyalty <= 12 && v2.autonomy <= 35) rompe(kid, ai, day, notes); }
}
function tick(kid, ai, day, notes) {
  if (!treaty(kid, ai.id)) { if (q1('SELECT 1 x FROM ai_vassal WHERE kingdom_id = ? AND ai_id = ?', kid, ai.id)) { db.prepare('DELETE FROM ai_vassal WHERE kingdom_id = ? AND ai_id = ?').run(kid, ai.id); /* o tratado acabou: o que está emprestado continua até o prazo */ } for (const lv of Levies.due('kingdom_id = ? AND ai_id = ?', day, kid, ai.id)) devolver(kid, ai, lv, day, notes); return; }
  const v = ensure(kid, ai.id, day); const t = traitsOf(kid, ai.id); const rel = q1('SELECT trust FROM diplomacy_relations WHERE kingdom_id = ? AND ai_kingdom_id = ?', kid, ai.id) || { trust: 60 };
  const alvo = clamp(35 + v.autonomy * 0.45 + (rel.trust - 50) * 0.3 - (tributePct(v.autonomy) - 18) * 0.8 /* ressentimento pelo tributo alto */ - Math.max(0, ((q1('SELECT unrest u FROM ai_state WHERE kingdom_id = ? AND ai_id = ?', kid, ai.id) || { u: 0 }).u) - 40) * 0.2 /* um reino em convulsão culpa o suserano */ + (t.includes('leal') ? 10 : 0) - (t.includes('ambicioso') ? 12 : 0)); db.prepare('UPDATE ai_vassal SET loyalty = ? WHERE kingdom_id = ? AND ai_id = ?').run(clamp(v.loyalty + (alvo - v.loyalty) * 0.02), kid, ai.id);
  if (v.request_kind && day >= v.request_until) { db.prepare("UPDATE ai_vassal SET request_kind = '', loyalty = MAX(0, loyalty - 8) WHERE kingdom_id = ? AND ai_id = ?").run(kid, ai.id); chron(kid, ai.id, day, 'vassalo_pedido_ignorado', `${ai.name} (vassalo) ficou sem resposta ao pedido de autonomia e guardou ressentimento.`); }
  for (const lv of Levies.due('kingdom_id = ? AND ai_id = ?', day, kid, ai.id)) devolver(kid, ai, lv, day, notes);
  if ((day + ai.id) % TRIBUTE_EVERY === 0) { const { w } = mil(kid, ai.id); const g = Math.round(w * 15 * tributePct(v.autonomy) / 100); if (g > 0) { require('./gameEngine').applyEffectToKingdom(kid, { gold: g }); db.prepare('UPDATE ai_state SET wealth = MAX(0, wealth - 0.5) WHERE kingdom_id = ? AND ai_id = ?').run(kid, ai.id); db.prepare('UPDATE ai_vassal SET tribute_paid = tribute_paid + ? WHERE kingdom_id = ? AND ai_id = ?').run(g, kid, ai.id); } }
  if ((day + ai.id) % THINK_EVERY === 10) think(kid, ai, q1('SELECT * FROM ai_vassal WHERE kingdom_id = ? AND ai_id = ?', kid, ai.id), day, notes);
}
function devolver(kid, ai, lv, day, notes) {
  const r = Levies.settle(lv, day); if (r.returned > 0) db.prepare('UPDATE ai_state SET military = MIN(100, military + ?) WHERE kingdom_id = ? AND ai_id = ?').run(r.returned / SOLDIERS_PER_POINT, kid, ai.id);
  let txt = ''; if (r.first) txt = `As tropas de ${ai.name} voltaram para casa: ${r.returned} de ${r.orig} soldados${r.lost > 0 ? ` (${r.lost} ficaram pelo caminho)` : ''}${r.pending > 0 ? `; ${r.pending} ainda estão em campanha` : ''}.`; else if (r.pending === 0) txt = `Os últimos ${r.returned} soldados de ${ai.name} voltaram para casa.`;
  if (txt) { chron(kid, ai.id, day, 'vassalo_tropas_voltaram', txt, '🪖'); notes.push({ icon: '🪖', category: 'info', message: txt }); }
}
const day0 = (kid) => (q1('SELECT current_day d FROM kingdoms WHERE id = ?', kid) || { d: 0 }).d;
function need(kid, aiId) { const ai = q1('SELECT id, name FROM ai_kingdoms WHERE id = ?', aiId); if (!ai) throw new Error('Reino não encontrado.'); if (!treaty(kid, aiId)) throw new Error(`${ai.name} não é seu vassalo (assine o Tratado de Vassalagem na aba Diplomacia).`); return ai; }
function setAutonomy(kid, aiId, value) {
  const ai = need(kid, aiId); const day = day0(kid); const v = ensure(kid, aiId, day); if (value === null || value === undefined || value === '' || typeof value === 'boolean') throw new Error('A autonomia vai de 0 a 100.'); /* Number(null) é 0: sem isto, null virava autonomia 0 */ const a = Math.round(Number(value)); if (!Number.isFinite(a) || a < 0 || a > 100) throw new Error('A autonomia vai de 0 a 100.');
  const espera = AUTONOMY_COOLDOWN - (day - v.autonomy_day); if (espera > 0) throw new Error(`Espere ${espera} dia(s) para mudar a autonomia de novo.`); const corte = v.autonomy - a > 20; db.prepare('UPDATE ai_vassal SET autonomy = ?, autonomy_day = ?, loyalty = ? WHERE kingdom_id = ? AND ai_id = ?').run(a, day, clamp(v.loyalty + (a - v.autonomy) * 0.15 - (corte ? 10 : 0)), kid, aiId);
  return { message: `${ai.name}: autonomia ${v.autonomy} → ${a} (tributo ${tributePct(v.autonomy)}% → ${tributePct(a)}%).${corte ? ' O corte brusco ofendeu o governante (−10 de lealdade).' : ''}` };
}
function respond(kid, aiId, answer) {
  const ai = need(kid, aiId); const day = day0(kid); const v = ensure(kid, aiId, day); if (!v.request_kind) throw new Error('Não há pedido pendente deste vassalo.');
  if (answer === 'conceder') { const a = clamp(v.autonomy + 15); db.prepare("UPDATE ai_vassal SET autonomy = ?, autonomy_day = ?, loyalty = MIN(100, loyalty + 8), request_kind = '' WHERE kingdom_id = ? AND ai_id = ?").run(a, day, kid, aiId); return { message: `${ai.name} agradece: autonomia ${v.autonomy} → ${a}, tributo ${tributePct(a)}%.` }; }
  if (answer === 'negar') { db.prepare("UPDATE ai_vassal SET loyalty = MAX(0, loyalty - 8), request_kind = '' WHERE kingdom_id = ? AND ai_id = ?").run(kid, aiId); return { message: `${ai.name} recebeu a negativa e guardou a lembrança (−8 de lealdade).` }; }
  if (answer === 'ignorar') { db.prepare("UPDATE ai_vassal SET loyalty = MAX(0, loyalty - 4), request_kind = '' WHERE kingdom_id = ? AND ai_id = ?").run(kid, aiId); return { message: `${ai.name} entendeu o silêncio (−4 de lealdade).` }; }
  throw new Error('Responda conceder, negar ou ignorar.');
}
function levy(kid, aiId, percent) {
  const ai = need(kid, aiId); const day = day0(kid); const v = ensure(kid, aiId, day); const p = Math.round(Number(percent)); if (!Number.isFinite(p) || p < 10 || p > 50) throw new Error('Peça entre 10% e 50% das tropas dele.');
  const ativa = q1('SELECT * FROM vassal_levies WHERE kingdom_id = ? AND ai_id = ? AND returned = 0', kid, aiId); if (ativa) throw new Error(`Já há ${ativa.quantity} soldados de ${ai.name} emprestados (voltam no dia ${ativa.until_day}).`);
  const ultima = q1('SELECT MAX(start_day) d FROM vassal_levies WHERE kingdom_id = ? AND ai_id = ?', kid, aiId); if (ultima && ultima.d !== null && day - ultima.d < LEVY_COOLDOWN) throw new Error(`O governante de ${ai.name} ainda não perdoou o último pedido: espere ${LEVY_COOLDOWN - (day - ultima.d)} dias.`);
  const { m: military } = mil(kid, aiId); const disponivel = Math.floor(military * SOLDIERS_PER_POINT); if (disponivel < 10) throw new Error(`${ai.name} tem tropas de menos para emprestar.`);
  const q = Math.max(1, Math.floor(disponivel * p / 100)); const t = traitsOf(kid, aiId); const m = Mind.personality('aivassal' + aiId, { boldness: t.includes('ambicioso') ? 0.2 : 0 }); const L = v.loyalty, A = v.autonomy;
  const opcoes = [{ key: 'aceitar', utility: 15 + L * 0.5 - A * 0.25 - p * 0.35 + (t.includes('leal') ? 10 : 0) - (t.includes('ambicioso') ? 8 : 0) }, { key: 'regatear', utility: 12 + p * 0.15 + A * 0.05 }, { key: 'recusar', utility: (60 - L) * 0.4 + A * 0.2 + (t.includes('ambicioso') ? 8 : 0) - 5 }];
  const escolha = (forcado() ? opcoes.slice().sort((x, y) => y.utility - x.utility)[0] : Mind.decide(opcoes, m)).key; let enviados = 0; if (escolha === 'aceitar') enviados = q; else if (escolha === 'regatear') enviados = Math.max(1, Math.ceil(q / 2));
  if (enviados > 0) { db.prepare('UPDATE ai_state SET military = MAX(0, military - ?) WHERE kingdom_id = ? AND ai_id = ?').run(enviados / SOLDIERS_PER_POINT, kid, aiId); Levies.lend(kid, { aiId, quantity: enviados, day, days: LEVY_DAYS }); db.prepare('UPDATE ai_vassal SET loyalty = MAX(0, loyalty - ?) WHERE kingdom_id = ? AND ai_id = ?').run(escolha === 'aceitar' ? 3 : 1, kid, aiId); }
  else { db.prepare('UPDATE ai_vassal SET loyalty = MAX(0, loyalty - 2) WHERE kingdom_id = ? AND ai_id = ?').run(kid, aiId); db.prepare('INSERT INTO vassal_levies (settlement_id, kingdom_id, quantity, start_day, until_day, returned, survivors, unit_key, settled, ai_id) VALUES (0,?,?,?,?,1,0,?,1,?)').run(kid, 0, day, day, Levies.KEY, aiId); }
  const msg = escolha === 'aceitar' ? `${ai.name} aceitou: ${enviados} soldados se juntam ao seu exército por ${LEVY_DAYS} dias.` : escolha === 'regatear' ? `${ai.name} regateou: mandou só ${enviados} dos ${q} soldados pedidos, por ${LEVY_DAYS} dias.` : `${ai.name} RECUSOU emprestar tropas.`;
  chron(kid, aiId, day, 'vassalo_levy_' + escolha, msg, escolha === 'recusar' ? '✋' : '🪖'); return { message: msg, outcome: escolha, requested: q, sent: enviados, returnsOn: enviados ? day + LEVY_DAYS : null };
}
function view(kid) {
  const day = day0(kid); return qa("SELECT a.id, a.name, a.color, a.banner_symbol, a.personality FROM ai_kingdoms a JOIN treaties t ON t.ai_kingdom_id = a.id AND t.kingdom_id = ? AND t.type = 'vassalagem' AND t.status = 'ativo' ORDER BY a.id", kid).map((a) => {
    const v = ensure(kid, a.id, day); const r = rulerOf(kid, a.id); const { m: military, w: wealth } = mil(kid, a.id); const ativa = q1('SELECT * FROM vassal_levies WHERE kingdom_id = ? AND ai_id = ? AND returned = 0', kid, a.id); const ultima = q1('SELECT MAX(start_day) d FROM vassal_levies WHERE kingdom_id = ? AND ai_id = ?', kid, a.id);
    return { id: a.id, name: a.name, color: a.color, symbol: a.banner_symbol, personality: a.personality, autonomy: v.autonomy, tribute: tributePct(v.autonomy), canChangeAutonomyIn: Math.max(0, AUTONOMY_COOLDOWN - (day - v.autonomy_day)), loyalty: Math.round(v.loyalty), mood: labelLoyalty(v.loyalty), since: v.since_day, tributePaid: Math.round(v.tribute_paid || 0),
      ruler: r ? { name: r.name, traits: jget(r.traits_json, []) } : null, lastAction: v.last_action ? { key: v.last_action, text: ACOES[v.last_action], day: v.last_action_day } : null, request: v.request_kind ? { kind: v.request_kind, until: v.request_until, daysLeft: Math.max(0, v.request_until - day) } : null,
      levy: { available: Math.floor(military * SOLDIERS_PER_POINT), active: ativa ? { quantity: ativa.quantity, returnsOn: ativa.until_day, returnsIn: Math.max(0, ativa.until_day - day) } : null, canAskIn: ultima && ultima.d !== null ? Math.max(0, LEVY_COOLDOWN - (day - ultima.d)) : 0, minPercent: 10, maxPercent: 50, days: LEVY_DAYS }, wealth: Math.round(wealth) };
  });
}
module.exports = { THINK_EVERY, LEVY_DAYS, LEVY_COOLDOWN, AUTONOMY_COOLDOWN, SOLDIERS_PER_POINT, TRIBUTE_EVERY, tributePct, labelLoyalty, treaty, ensure, tick, think, setAutonomy, respond, levy, view, rompe };
