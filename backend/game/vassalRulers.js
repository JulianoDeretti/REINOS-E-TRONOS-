require('../database/dev');
// game/vassalRulers.js — Etapa 109: VASSALOS AUTÔNOMOS. Uma cidade vassala tem um GOVERNANTE PRÓPRIO (nomeado, com traços e lealdade à coroa), que PENSA a cada 20 dias com game/mind.js
// (presentear o reino, reforçar a guarnição, pedir mais autonomia, conspirar ou esperar) e cujas TROPAS a coroa pode CONVOCAR (ele aceita, regateia ou recusa conforme a lealdade, a autonomia e o tamanho do pedido).
// Se a lealdade cai demais e a autonomia é baixa, ele pode DECLARAR INDEPENDÊNCIA (antes o vassalo nunca se rebelava).
const db = require('../database/db'); const Mind = require('./mind'); const Levies = require('./vassalLevies');
const D = () => require('./cityDepth');
const q1 = (sql, ...a) => db.prepare(sql).get(...a); const qa = (sql, ...a) => db.prepare(sql).all(...a);
const jget = (s, d) => { try { const v = JSON.parse(s); return v === null || v === undefined ? d : v; } catch (_e) { __kotDev(_e); return d; } };
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const TRAITS = { ambicioso: 'ambicioso', leal: 'leal à coroa', prudente: 'prudente', cruel: 'cruel', generoso: 'generoso', astuto: 'astuto', devoto: 'devoto', vaidoso: 'vaidoso' };
const ACOES = { presentear: 'enviar um presente ao reino', reforcar: 'reforçar a própria guarnição', pedir_autonomia: 'pedir mais autonomia', conspirar: 'conspirar contra a coroa', esperar: 'esperar' };
const THINK_EVERY = 20, LEVY_DAYS = 60, LEVY_COOLDOWN = 40, YEAR = require('./calendar').YEAR_DAYS, REPLACE_COOLDOWN = 160; const forcado = () => process.env.KOT_VASSAL_MIND === 'sempre';
// Etapa 110: o governante ENVELHECE (a cada 80 dias faz aniversário) e pode MORRER; ao morrer ele ESCOLHE o sucessor entre 3 candidatos. Chance de morte por ano, pela idade:
const chanceMorte = (age) => (age < 45 ? 0.01 : age < 55 ? 0.03 : age < 65 ? 0.08 : age < 75 ? 0.18 : 0.35);
const rnd = () => Math.random();
const labelLoyalty = (l) => (l >= 75 ? 'fiel' : l >= 55 ? 'leal' : l >= 35 ? 'frio' : l >= 20 ? 'inquieto' : 'conspirador');
const BIAS = (traits) => { const b = {}; if (traits.includes('ambicioso')) b.boldness = (b.boldness || 0) + 0.2; if (traits.includes('cruel')) b.boldness = (b.boldness || 0) + 0.1; if (traits.includes('prudente')) b.patience = (b.patience || 0) + 0.15; return b; };
function rulerOf(sid) { return q1("SELECT * FROM vassal_rulers WHERE settlement_id = ? AND status = 'ativo'", sid); }
function ensureRuler(sid, day) {
  const r = rulerOf(sid); if (r) return r; const rng = Mind.rngOf('vassal-novo|' + sid + '|' + day); const ks = Object.keys(TRAITS); const t1 = ks[Math.floor(rng() * ks.length)]; let t2 = ks[Math.floor(rng() * ks.length)]; if (t2 === t1) t2 = ks[(ks.indexOf(t1) + 3) % ks.length];
  const name = require('./politicsCatalog').randomPerson().name; db.prepare("INSERT OR REPLACE INTO vassal_rulers (settlement_id, name, age, traits_json, loyalty, since_day, status, age_day) VALUES (?,?,?,?,?,?, 'ativo', ?)").run(sid, name, 28 + Math.floor(rng() * 30), JSON.stringify([t1, t2]), Math.round(55 + rng() * 25), day, day);
  return rulerOf(sid);
}
const gold = (sid) => (q1('SELECT gold FROM settlement_resources WHERE settlement_id = ?', sid) || { gold: 0 }).gold;
function drift(sid, cs, r) { const t = jget(r.traits_json, []); const alvo = clamp(35 + cs.autonomy * 0.45 + (cs.loyalty - 50) * 0.3 - (cs.tribute_pct - 18) * 0.8 /* ressentimento: tributo acima de 18% */ + (t.includes('leal') ? 10 : 0) - (t.includes('ambicioso') ? 12 : 0) + (t.includes('generoso') ? 4 : 0)); db.prepare('UPDATE vassal_rulers SET loyalty = ? WHERE settlement_id = ?').run(clamp(r.loyalty + (alvo - r.loyalty) * 0.02), sid); }
function secede(sid, ctx, r, notes) {
  db.prepare("UPDATE city_state SET status = 'independente', status_day = ?, unrest_days = 0 WHERE settlement_id = ?").run(ctx.day, sid); db.prepare("UPDATE vassal_rulers SET status = 'rebelde' WHERE settlement_id = ?").run(sid); for (const lv of qa('SELECT * FROM vassal_levies WHERE settlement_id = ? AND returned = 0', sid)) Levies.convertToSoldiers(lv.kingdom_id, lv.quantity); db.prepare('UPDATE vassal_levies SET returned = 1, survivors = 0 WHERE settlement_id = ? AND returned = 0').run(sid); /* as tropas emprestadas ficam com a coroa: viram soldados comuns */
  const txt = `${r.name}, governante vassalo de ${ctx.name}, DECLAROU INDEPENDÊNCIA: a cidade rompeu com a coroa.`; D().logCity(sid, ctx.day, '🗡️', txt); try { require('./dominion').onIndependence(ctx.kingdom_id || (db.prepare('SELECT kingdom_id k FROM settlements WHERE id = ?').get(sid) || {}).k, sid, ctx.day); } catch (_e) { __kotDev(_e); /* sem rebelião registrada */ } notes.push({ icon: '🗡️', category: 'warning', message: txt });
}
function think(sid, ctx, cs, r, notes) {
  const t = jget(r.traits_json, []); const m = Mind.personality('vassal' + sid, BIAS(t)); const L = r.loyalty, A = cs.autonomy; const g = gold(sid); const def = D().defOf(sid); const temPedido = !!q1("SELECT 1 x FROM city_decisions WHERE settlement_id = ? AND kind = 'vassalo_autonomia' AND status = 'pendente'", sid);
  const opcoes = [{ key: 'presentear', utility: g >= 120 ? 10 + L * 0.15 + (t.includes('generoso') ? 8 : 0) - (t.includes('ambicioso') ? 6 : 0) : -50 }, { key: 'reforcar', utility: g >= 60 ? 12 + (t.includes('ambicioso') ? 6 : 0) + (100 - L) * 0.06 : -50 },
    { key: 'pedir_autonomia', utility: temPedido || A >= 90 ? -50 : (80 - A) * 0.4 + (t.includes('ambicioso') ? 6 : 0) }, { key: 'conspirar', utility: L < 45 ? (45 - L) * 0.9 + 4 + (t.includes('ambicioso') ? 8 : 0) + m.boldness * 8 : -20 }, { key: 'esperar', utility: 12 }];
  const pick = forcado() ? opcoes.slice().sort((a, b) => b.utility - a.utility)[0] : Mind.decide(opcoes, m); const a = pick.key; let detalhe = '';
  if (a === 'presentear') { const v = Math.min(400, Math.floor(g * 0.2)); db.prepare('UPDATE settlement_resources SET gold = gold - ? WHERE settlement_id = ?').run(v, sid); D().GE().applyEffectToKingdom(ctx.kingdom_id, { gold: v }); db.prepare('UPDATE vassal_rulers SET loyalty = MIN(100, loyalty + 2) WHERE settlement_id = ?').run(sid); detalhe = `${v} de ouro`; }
  else if (a === 'reforcar') { db.prepare('UPDATE settlement_resources SET gold = gold - 60 WHERE settlement_id = ?').run(sid); db.prepare('UPDATE city_defense SET garrison = garrison + 8 WHERE settlement_id = ?').run(sid); detalhe = '+8 soldados'; }
  else if (a === 'pedir_autonomia') { db.prepare('INSERT INTO city_decisions (settlement_id, kind, day, deadline_day) VALUES (?,?,?,?)').run(sid, 'vassalo_autonomia', ctx.day, ctx.day + 25); notes.push({ icon: '👑', category: 'info', message: `${r.name}, governante vassalo de ${ctx.name}, pede mais autonomia. Responda na janela da cidade.` }); }
  else if (a === 'conspirar') { db.prepare('UPDATE vassal_rulers SET loyalty = MAX(0, loyalty - 6) WHERE settlement_id = ?').run(sid); db.prepare('UPDATE city_state SET loyalty = MAX(0, loyalty - 3) WHERE settlement_id = ?').run(sid); detalhe = 'a lealdade dele cai'; }
  db.prepare('UPDATE vassal_rulers SET last_action = ?, last_action_day = ? WHERE settlement_id = ?').run(a, ctx.day, sid); if (a !== 'esperar') D().logCity(sid, ctx.day, '👑', `${r.name} decidiu ${ACOES[a]}${detalhe ? ' (' + detalhe + ')' : ''}.`);
  if (a === 'conspirar') { const r2 = rulerOf(sid); if (r2 && r2.loyalty <= 12 && A <= 35) secede(sid, ctx, r2, notes); }
}
function returnDue(sid, ctx, notes) {
  for (const lv of Levies.due('settlement_id = ?', ctx.day, sid)) {
    const r = Levies.settle(lv, ctx.day); if (r.returned > 0) { D().defOf(sid); db.prepare('UPDATE city_defense SET garrison = garrison + ? WHERE settlement_id = ?').run(r.returned, sid); }
    let txt = ''; if (r.first) txt = `As tropas de ${ctx.name} voltaram para casa: ${r.returned} de ${r.orig} soldados${r.lost > 0 ? ` (${r.lost} ficaram pelo caminho)` : ''}${r.pending > 0 ? `; ${r.pending} ainda estão em campanha e voltam quando ela terminar` : ''}.`; else if (r.pending === 0) txt = `Os últimos ${r.returned} soldados de ${ctx.name} voltaram para casa.`;
    if (txt) { D().logCity(sid, ctx.day, '🪖', txt); notes.push({ icon: '🪖', category: 'info', message: txt }); }
  }
}
// ---- ciclo de vida do governante (Etapa 110)
function candidatos(sid, day, forcar) {
  const tem = qa('SELECT * FROM vassal_candidates WHERE settlement_id = ? ORDER BY idx', sid); if (tem.length === 3 && !forcar && day - tem[0].day < REPLACE_COOLDOWN) return tem;
  db.prepare('DELETE FROM vassal_candidates WHERE settlement_id = ?').run(sid); const ks = Object.keys(TRAITS); const PC = require('./politicsCatalog');
  for (let i = 0; i < 3; i++) { const t1 = ks[Math.floor(rnd() * ks.length)]; let t2 = ks[Math.floor(rnd() * ks.length)]; if (t2 === t1) t2 = ks[(ks.indexOf(t1) + 3) % ks.length]; db.prepare('INSERT INTO vassal_candidates (settlement_id, idx, name, age, traits_json, day) VALUES (?,?,?,?,?,?)').run(sid, i, PC.randomPerson().name, 22 + Math.floor(rnd() * 20), JSON.stringify([t1, t2]), day); }
  return qa('SELECT * FROM vassal_candidates WHERE settlement_id = ? ORDER BY idx', sid);
}
function escolherSucessor(r, cands) {
  const t = jget(r.traits_json, []); const m = Mind.personality('suc' + r.settlement_id, BIAS(t));
  const op = cands.map((c, i) => { const ct = jget(c.traits_json, []); return { key: i, utility: 10 + ct.filter((x) => t.includes(x)).length * 3 + (ct.includes('leal') ? 6 : 0) + (ct.includes('prudente') ? 2 : 0) - (ct.includes('cruel') && !t.includes('cruel') ? 3 : 0) + (ct.includes('ambicioso') ? (t.includes('ambicioso') || r.loyalty < 40 ? 5 : -4) : 0) }; });
  return cands[(forcado() ? op.slice().sort((a, b) => b.utility - a.utility)[0] : Mind.decide(op, m)).key];
}
function assumir(sid, day, c, loyalty, predecessor) { // o candidato vira o governante
  db.prepare("UPDATE vassal_rulers SET name = ?, age = ?, age_day = ?, traits_json = ?, loyalty = ?, since_day = ?, predecessor = ?, succession_n = succession_n + 1, last_action = '', last_action_day = 0, last_change_day = ?, status = 'ativo' WHERE settlement_id = ?").run(c.name, c.age, day, c.traits_json, clamp(loyalty), day, predecessor, day, sid); db.prepare('DELETE FROM vassal_candidates WHERE settlement_id = ?').run(sid);
}
function sucessao(sid, ctx, r, notes) { // o governante morreu: ele mesmo escolhe quem o sucede
  const cands = candidatos(sid, ctx.day); /* os mesmos 3 notáveis que você vê para substituir o governante */ const c = escolherSucessor(r, cands); const ct = jget(c.traits_json, []);
  assumir(sid, ctx.day, c, 50 + (r.loyalty - 50) * 0.4 + (ct.includes('leal') ? 8 : 0) - (ct.includes('ambicioso') ? 6 : 0), r.name); db.prepare('UPDATE city_state SET loyalty = MAX(0, loyalty - 2) WHERE settlement_id = ?').run(sid);
  const txt = `${r.name}, governante vassalo de ${ctx.name}, morreu aos ${r.age} anos. Por escolha dele, ${c.name} (${ct.map((k) => TRAITS[k]).join(', ')}) assumiu o governo.`; D().logCity(sid, ctx.day, '⚰️', txt); notes.push({ icon: '⚰️', category: 'info', message: txt });
}
function aniversario(sid, ctx, r, notes) {
  const age = r.age + 1; db.prepare('UPDATE vassal_rulers SET age = ?, age_day = ? WHERE settlement_id = ?').run(age, ctx.day, sid); const env = process.env.KOT_VASSAL_MORTE; const morre = env === 'sempre' ? true : env === 'nunca' ? false : rnd() < chanceMorte(age);
  if (morre) sucessao(sid, ctx, { ...rulerOf(sid), age }, notes);
}
// A COROA SUBSTITUI o governante por um dos 3 candidatos: custa ouro, tira autonomia e lealdade, e o governante deposto pode agitar o povo.
function replaceRuler(kid, sid, idx) {
  const ctx = D().ctxOf(sid); if (!ctx || ctx.kingdom_id !== kid || ctx.is_capital) throw new Error('Cidade não encontrada.'); const cs = D().csOf(sid); if (cs.status !== 'vassala') throw new Error('Só uma cidade vassala tem governante próprio para substituir.');
  const r = ensureRuler(sid, ctx.day); const desde = Math.min(ctx.day - r.since_day, ctx.day - (r.last_change_day ?? -9999)); if (desde < REPLACE_COOLDOWN) throw new Error(`O governante atual assumiu há pouco: espere ${REPLACE_COOLDOWN - desde} dias para trocá-lo.`);
  const cands = candidatos(sid, ctx.day); const c = cands[Number(idx)]; if (!c) throw new Error('Escolha um dos 3 candidatos.');
  const custo = 150 * cs.level; D().chargeKingdom(kid, custo); const exT = jget(r.traits_json, []); const ct = jget(c.traits_json, []);
  assumir(sid, ctx.day, c, 60 + (ct.includes('leal') ? 8 : 0) - (ct.includes('ambicioso') ? 6 : 0), r.name);
  const a = clamp(cs.autonomy - 10); db.prepare('UPDATE city_state SET autonomy = ?, autonomy_day = ?, tribute_pct = ?, loyalty = MAX(0, loyalty - 8) WHERE settlement_id = ?').run(a, ctx.day, clamp(Math.round(30 - a * 0.25), 5, 30), sid);
  const risco = 0.2 + (exT.includes('ambicioso') ? 0.3 : 0) + (r.loyalty < 40 ? 0.2 : 0) + (exT.includes('cruel') ? 0.1 : 0); const env = process.env.KOT_VASSAL_EXILIO; const agita = env === 'sempre' ? true : env === 'nunca' ? false : rnd() < risco;
  let msg = `${c.name} (${ct.map((k) => TRAITS[k]).join(', ')}) assumiu o governo de ${ctx.name} no lugar de ${r.name}, que partiu para o exílio. Custou ${custo} de ouro, 10 de autonomia e 8 de lealdade da cidade.`;
  if (agita) { const P = require('./cityProtests'); if (!P.active(sid)) P.start(sid, 'atencao', ctx.day, `o governante deposto, ${r.name}, agita o povo`, 2); msg += ` Mas ${r.name} não aceitou: está agitando o povo contra a coroa.`; }
  D().logCity(sid, ctx.day, '👑', msg); return { message: msg, cost: custo, exileAgitates: agita, newRuler: c.name };
}
// um pedido de autonomia que EXPIRA sem resposta é um "ignorar" (−8 de lealdade dele): o abandono tem consequência
function expirados(sid, ctx) { const n = q1("SELECT COUNT(*) c FROM city_decisions WHERE settlement_id = ? AND kind = 'vassalo_autonomia' AND status = 'expirada'", sid).c; const r = rulerOf(sid); if (!r) return; const visto = r.expired_n || 0; if (n > visto) { db.prepare('UPDATE vassal_rulers SET loyalty = MAX(0, loyalty - ?), expired_n = ? WHERE settlement_id = ?').run(8 * (n - visto), n, sid); D().logCity(sid, ctx.day, '🕯️', `O pedido de autonomia de ${r.name} caiu no vazio: ele guarda ressentimento (−${8 * (n - visto)} de lealdade).`); } }
function tick(sid, ctx, notes) {
  const cs = D().csOf(sid); if (!cs || cs.status !== 'vassala') return; let r = ensureRuler(sid, ctx.day); if (!r.age_day) { db.prepare('UPDATE vassal_rulers SET age_day = ? WHERE settlement_id = ?').run(ctx.day, sid); r = rulerOf(sid); } drift(sid, cs, r); expirados(sid, ctx); returnDue(sid, ctx, notes); if (ctx.day - r.age_day >= YEAR) { aniversario(sid, ctx, r, notes); r = rulerOf(sid); if (!r) return; }
  if ((ctx.day + sid) % THINK_EVERY === 0) think(sid, ctx, D().csOf(sid), rulerOf(sid), notes);
}
// efeito das decisões da cidade (chave `vassal` em applyExtras): { autonomy: ±n, ruler: ±n }
function applyEffect(sid, o, day) {
  if (o.autonomy) { const cs = D().csOf(sid); const a = clamp(cs.autonomy + o.autonomy); db.prepare('UPDATE city_state SET autonomy = ?, autonomy_day = ?, tribute_pct = ? WHERE settlement_id = ?').run(a, day, clamp(Math.round(30 - a * 0.25), 5, 30), sid); }
  if (o.ruler) db.prepare('UPDATE vassal_rulers SET loyalty = MIN(100, MAX(0, loyalty + ?)) WHERE settlement_id = ? AND status = ?').run(o.ruler, sid, 'ativo');
}
// A coroa CONVOCA parte da guarnição do vassalo para o exército do reino por 60 dias. O governante decide.
function levy(kid, sid, percent) {
  const ctx = D().ctxOf(sid); if (!ctx || ctx.kingdom_id !== kid || ctx.is_capital) throw new Error('Cidade não encontrada.'); const cs = D().csOf(sid); if (cs.status !== 'vassala') throw new Error('Só uma cidade vassala empresta tropas à coroa.');
  const p = Math.round(Number(percent)); if (!Number.isFinite(p) || p < 10 || p > 50) throw new Error('Peça entre 10% e 50% da guarnição.'); const r = ensureRuler(sid, ctx.day);
  const ativa = q1('SELECT * FROM vassal_levies WHERE settlement_id = ? AND returned = 0', sid); if (ativa) throw new Error(`Já há ${ativa.quantity} soldados de ${ctx.name} emprestados (voltam no dia ${ativa.until_day}).`);
  const ultima = q1('SELECT MAX(start_day) d FROM vassal_levies WHERE settlement_id = ?', sid); if (ultima && ultima.d !== null && ctx.day - ultima.d < LEVY_COOLDOWN) throw new Error(`O governante ainda não perdoou o último pedido: espere ${LEVY_COOLDOWN - (ctx.day - ultima.d)} dias.`);
  const def = D().defOf(sid); if (def.garrison < 10) throw new Error('A guarnição é pequena demais para emprestar tropas.');
  const q = Math.max(1, Math.floor(def.garrison * p / 100)); const t = jget(r.traits_json, []); const L = r.loyalty, A = cs.autonomy; const m = Mind.personality('vassal' + sid, BIAS(t));
  const opcoes = [{ key: 'aceitar', utility: 15 + L * 0.5 - A * 0.25 - p * 0.35 + (t.includes('leal') ? 10 : 0) - (t.includes('ambicioso') ? 8 : 0) }, { key: 'regatear', utility: 12 + p * 0.15 + A * 0.05 }, { key: 'recusar', utility: (60 - L) * 0.4 + A * 0.2 + (t.includes('ambicioso') ? 8 : 0) - 5 }];
  const escolha = (forcado() ? opcoes.slice().sort((a, b) => b.utility - a.utility)[0] : Mind.decide(opcoes, m)).key; let enviados = 0;
  if (escolha === 'aceitar') enviados = q; else if (escolha === 'regatear') enviados = Math.max(1, Math.ceil(q / 2));
  if (enviados > 0) { db.prepare('UPDATE city_defense SET garrison = MAX(0, garrison - ?) WHERE settlement_id = ?').run(enviados, sid); Levies.lend(kid, { sid, quantity: enviados, day: ctx.day, days: LEVY_DAYS }); db.prepare('UPDATE vassal_rulers SET loyalty = MAX(0, loyalty - ?) WHERE settlement_id = ?').run(escolha === 'aceitar' ? 3 : 1, sid); }
  else { db.prepare('UPDATE vassal_rulers SET loyalty = MAX(0, loyalty - 2) WHERE settlement_id = ?').run(sid); db.prepare('INSERT INTO vassal_levies (settlement_id, kingdom_id, quantity, start_day, until_day, returned, survivors, unit_key, settled) VALUES (?,?,?,?,?,1,0,?,1)').run(sid, kid, 0, ctx.day, ctx.day, Levies.KEY); } /* a recusa também começa o tempo de espera */
  const msg = escolha === 'aceitar' ? `${r.name} aceitou: ${enviados} soldados de ${ctx.name} se juntam ao seu exército por ${LEVY_DAYS} dias.` : escolha === 'regatear' ? `${r.name} regateou: mandou só ${enviados} dos ${q} soldados pedidos, por ${LEVY_DAYS} dias.` : `${r.name} RECUSOU emprestar tropas: "${ctx.name} precisa dos seus soldados".`;
  D().logCity(sid, ctx.day, escolha === 'recusar' ? '✋' : '🪖', msg); return { message: msg, outcome: escolha, requested: q, sent: enviados, returnsOn: enviados ? ctx.day + LEVY_DAYS : null };
}
function view(sid, day) {
  let r = ensureRuler(sid, day); if (!r.age_day) { db.prepare('UPDATE vassal_rulers SET age_day = ? WHERE settlement_id = ?').run(day, sid); r = rulerOf(sid); } const t = jget(r.traits_json, []); const def = D().defOf(sid); const cs = D().csOf(sid);
  const ativa = q1('SELECT * FROM vassal_levies WHERE settlement_id = ? AND returned = 0', sid); const ultima = q1('SELECT MAX(start_day) d FROM vassal_levies WHERE settlement_id = ?', sid); const desde = Math.min(day - r.since_day, day - (r.last_change_day ?? -9999));
  return { ruler: { name: r.name, age: r.age, traits: t.map((k) => ({ key: k, label: TRAITS[k] })), loyalty: Math.round(r.loyalty), mood: labelLoyalty(r.loyalty), lastAction: r.last_action ? { key: r.last_action, text: ACOES[r.last_action], day: r.last_action_day } : null, predecessor: r.predecessor || '', successions: r.succession_n || 0, since: r.since_day, deathChance: Math.round(chanceMorte(r.age + 1) * 100) },
    levy: { garrison: def.garrison, active: ativa ? { quantity: ativa.quantity, returnsOn: ativa.until_day, returnsIn: Math.max(0, ativa.until_day - day), settled: !!ativa.settled } : null, canAskIn: ultima && ultima.d !== null ? Math.max(0, LEVY_COOLDOWN - (day - ultima.d)) : 0, minPercent: 10, maxPercent: 50, days: LEVY_DAYS },
    replace: { cost: 150 * cs.level, canReplaceIn: Math.max(0, REPLACE_COOLDOWN - desde), candidates: candidatos(sid, day).map((c) => ({ index: c.idx, name: c.name, age: c.age, traits: jget(c.traits_json, []).map((k) => ({ key: k, label: TRAITS[k] })) })) } };
}
module.exports = { TRAITS, ACOES, THINK_EVERY, LEVY_DAYS, LEVY_COOLDOWN, REPLACE_COOLDOWN, YEAR, chanceMorte, labelLoyalty, rulerOf, ensureRuler, candidatos, tick, think, applyEffect, levy, replaceRuler, view, secede };
