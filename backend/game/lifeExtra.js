require('../database/dev');
// game/lifeExtra.js — Etapa 30: morte por idade/doenca, HERDEIROS que
// assumem cargos, vagas de cargo preenchidas por novos nomes e SEGREDOS
// com efeitos ocultos, vazamentos e respostas com sorteio.

const db = require('../database/db');
const L = require('./lifeCatalog');
const CC = require('./charactersCatalog');

const E = () => require('./gameEngine');
const rnd = Math.random;
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = (a) => a[Math.floor(rnd() * a.length)];
const gend = (t, sex) => t.replace(/o\{a\}/g, sex === 'F' ? 'a' : 'o');
const nm = (t, c) => t.replace(/\{n\}/g, c.name.split(' ')[0]);
const hist = (cid, day, icon, title) => db.prepare('INSERT INTO character_history (character_id, day, icon, title) VALUES (?,?,?,?)').run(cid, day, icon, title);
const khist = (kid, day, icon, title) => db.prepare('INSERT INTO history_events (kingdom_id, year, icon, title, category) VALUES (?, ?, ?, ?, ?)').run(kid, E().getYear(day), icon, title, 'personagens');
const attrsOf = (c) => { try { return JSON.parse(c.attributes_json || '{}'); } catch (_e) { __kotDev(_e); return {}; } };
const Life = () => require('./lifeEngine');

// ------------------------------------------------------------------
// Segredos (com terceiros: outro personagem ou um reino estrangeiro)
// ------------------------------------------------------------------
const fill = (t, c, partnerName) => t.replace(/\{n\}/g, c.name.split(' ')[0]).replace(/\{p\}/g, partnerName || 'alguém');
const RANKS = { chefe: { label: 'Chefe de rede', roles: ['Embaixador', 'Cônsul'] }, agente: { label: 'Agente', roles: ['Enviado Diplomático', 'Espião Residente', 'Emissário'] }, informante: { label: 'Informante', roles: ['Mercador Itinerante', 'Informante de Taverna', 'Escriba Estrangeiro'] } };
function newAgent(kid, aiId, netId, rank, day) {
  const sex = rnd() < 0.5 ? 'F' : 'M'; const nameA = `${pick(sex === 'F' ? L.FEMALE : L.MALE)} ${pick(L.AGENT_HOUSES)}`;
  return db.prepare('INSERT INTO foreign_agents (kingdom_id, ai_kingdom_id, name, role, sex, since_day, network_id, rank) VALUES (?,?,?,?,?,?,?,?)').run(kid, aiId, nameA, pick(RANKS[rank].roles), sex, day, netId, rank).lastInsertRowid;
}
function networkFor(kid, aiId) {
  let n = db.prepare("SELECT * FROM spy_networks WHERE kingdom_id = ? AND ai_kingdom_id = ? AND status = 'ativa'").get(kid, aiId);
  if (!n) {
    const day = db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kid).current_day;
    const id = db.prepare('INSERT INTO spy_networks (kingdom_id, ai_kingdom_id, strength, created_day) VALUES (?,?,?,?)').run(kid, aiId, 35 + ri(0, 15), day).lastInsertRowid;
    newAgent(kid, aiId, id, 'chefe', day); for (let i = 0; i < ri(2, 3); i++) newAgent(kid, aiId, id, 'agente', day); for (let i = 0; i < ri(1, 2); i++) newAgent(kid, aiId, id, 'informante', day);
    n = db.prepare('SELECT * FROM spy_networks WHERE id = ?').get(id);
  }
  return n;
}
// escolhe um agente da rede do reino (informantes sao os mais comuns, o chefe o mais raro)
function agentFor(kid, aiId) {
  const n = networkFor(kid, aiId);
  const agents = db.prepare("SELECT * FROM foreign_agents WHERE network_id = ? AND status IN ('ativo','duplo')").all(n.id);
  if (!agents.length) { newAgent(kid, aiId, n.id, 'agente', 0); return agentFor(kid, aiId); }
  const w = { informante: 5, agente: 4, chefe: 1 }; let x = rnd() * agents.reduce((a, g) => a + w[g.rank], 0), pickA = agents[0];
  for (const g of agents) { x -= w[g.rank]; if (x <= 0) { pickA = g; break; } }
  return pickA;
}
const networkPower = (kid, aiId) => { const n = db.prepare("SELECT strength FROM spy_networks WHERE kingdom_id = ? AND ai_kingdom_id = ? AND status = 'ativa'").get(kid, aiId); return n ? 1 + n.strength / 100 * 0.8 : 1; };
function partnerOf(l) {
  const ch = l.secret_partner_id ? db.prepare('SELECT * FROM characters WHERE id = ?').get(l.secret_partner_id) : null;
  const ai = l.secret_ai_id ? db.prepare('SELECT id, name FROM ai_kingdoms WHERE id = ?').get(l.secret_ai_id) : null;
  const agent = l.secret_agent_id ? db.prepare('SELECT * FROM foreign_agents WHERE id = ?').get(l.secret_agent_id) : null;
  return { ch, ai, agent, name: ch ? ch.name : agent ? `${agent.name}, ${agent.role.toLowerCase()} de ${ai ? ai.name : 'um reino'}` : ai ? ai.name : null };
}
function ensureSecret(cid) {
  const l = db.prepare('SELECT * FROM character_life WHERE character_id = ?').get(cid); if (!l) return;
  const c = db.prepare('SELECT * FROM characters WHERE id = ?').get(cid);
  let key = l.secret_key;
  if (!key) key = Object.keys(L.SECRET_KINDS).find(k => l.secret && gend(L.SECRET_KINDS[k].text, c.sex) === l.secret) || pick(Object.keys(L.SECRET_KINDS));
  const k = L.SECRET_KINDS[key];
  if (l.secret_partner_id || l.secret_ai_id) { if (!l.secret_key) db.prepare('UPDATE character_life SET secret_key = ? WHERE character_id = ?').run(key, cid); return; }
  let pid = null, aid = null, pname = null;
  let agentId = null;
  if (k.partner === 'ai') { const ai = db.prepare('SELECT id, name FROM ai_kingdoms ORDER BY RANDOM() LIMIT 1').get(); if (ai) { aid = ai.id; const ag = agentFor(c.kingdom_id, ai.id); agentId = ag.id; pname = `${ag.name}, ${ag.role.toLowerCase()} de ${ai.name}`; } }
  else if (k.partner === 'char') {
    const pool = db.prepare("SELECT id, name, role FROM characters WHERE kingdom_id = ? AND status = 'ativo' AND id != ?").all(c.kingdom_id, cid);
    const pref = pool.filter(x => (k.pref || []).includes(x.role)); const pick2 = (pref.length ? pref : pool); if (pick2.length) { const o = pick(pick2); pid = o.id; pname = o.name; }
  }
  const txt = pname ? gend(k.textP, c.sex).replace(/\{p\}/g, pname) : gend(k.text, c.sex);
  db.prepare('UPDATE character_life SET secret_key = ?, secret = ?, secret_partner_id = ?, secret_ai_id = ?, secret_agent_id = ? WHERE character_id = ?').run(key, txt, pid, aid, agentId, cid);
}
function applyFx(kid, c, fx, day, notifications, ctx) {
  for (const k of ['loyalty', 'reputation', 'influence']) if (fx[k]) db.prepare(`UPDATE characters SET ${k} = MAX(0, MIN(100, ${k} + ?)) WHERE id = ?`).run(fx[k], c.id);
  if (fx.wealth) db.prepare('UPDATE characters SET wealth = MAX(0, wealth + ?) WHERE id = ?').run(fx.wealth, c.id);
  if (fx.mood) db.prepare('UPDATE character_life SET mood = MAX(0, MIN(100, mood + ?)) WHERE character_id = ?').run(fx.mood, c.id);
  const kfx = {}; if (fx.gold) kfx.gold = fx.gold; if (fx.stability) kfx.stability = fx.stability; if (Object.keys(kfx).length) E().applyEffectToKingdom(kid, kfx);
  if (fx.knowledge) { try { db.prepare('UPDATE tech_state SET knowledge = knowledge + ? WHERE kingdom_id = ?').run(fx.knowledge, kid); } catch (_e) { __kotDev(_e); /* noop */ } }
  const aiId = ctx && ctx.aiId;
  if (fx.trust) { const ai = aiId ? { id: aiId } : db.prepare('SELECT ai_kingdom_id id FROM diplomacy_relations WHERE kingdom_id = ? ORDER BY RANDOM() LIMIT 1').get(kid); if (ai) db.prepare('UPDATE diplomacy_relations SET trust = MAX(0, MIN(100, trust + ?)) WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(fx.trust, kid, ai.id); }
  if (fx.ai && aiId) db.prepare('UPDATE diplomacy_relations SET trust = MAX(0, MIN(100, trust + ?)), fear = MAX(0, MIN(100, fear + ?)) WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(fx.ai.trust || 0, fx.ai.fear || 0, kid, aiId);
  if (fx.agent && ctx && ctx.agentId) { db.prepare('UPDATE foreign_agents SET status = ? WHERE id = ?').run(fx.agent, ctx.agentId); if (['capturado', 'afastado'].includes(fx.agent)) { const ag = db.prepare('SELECT network_id, rank FROM foreign_agents WHERE id = ?').get(ctx.agentId); if (ag && ag.network_id) db.prepare('UPDATE spy_networks SET strength = MAX(0, strength - ?) WHERE id = ?').run(ag.rank === 'chefe' ? 35 : ag.rank === 'agente' ? 14 : 6, ag.network_id); } }
  if (fx.stopDrip) db.prepare("UPDATE character_life SET secret_state = 'resolvido' WHERE character_id = ?").run(c.id);
  const partner = ctx && ctx.partner;
  if (fx.p && partner && partner.status === 'ativo') applyFx(kid, partner, fx.p, day, notifications, null);
  if (fx.bond && partner) { const a = Math.min(c.id, partner.id), b = Math.max(c.id, partner.id); db.prepare('INSERT OR REPLACE INTO character_bonds (kingdom_id, a_id, b_id, kind, strength, since_day) VALUES (?,?,?,?,?,?)').run(kid, a, b, fx.bond, 70, day); }
  if (fx.revealPartner && partner) { ensureSecret(partner.id); db.prepare('UPDATE character_life SET secret_known = 1 WHERE character_id = ?').run(partner.id); hist(partner.id, day, '🕵️', `Teve o segredo revelado na delação de ${c.name}.`); onSecretKnown(kid, partner.id); }
  if (fx.dismiss) vacate(kid, c, day, fx.dismiss, notifications || []);
}
function secretCtx(l) { const pp = partnerOf(l); return { partner: pp.ch, aiId: pp.ai ? pp.ai.id : null, agentId: pp.agent ? pp.agent.id : null, name: pp.name }; }
function secretView(c, l) {
  ensureSecret(c.id); l = db.prepare('SELECT * FROM character_life WHERE character_id = ?').get(c.id);
  const k = L.SECRET_KINDS[l.secret_key]; if (!k) return null;
  const known = !!l.secret_known; const pp = partnerOf(l);
  if (known && pp.agent && !pp.agent.known) db.prepare('UPDATE foreign_agents SET known = 1 WHERE id = ?').run(pp.agent.id);
  return { known, state: l.secret_state, text: known ? l.secret : null, outcome: l.secret_outcome, hidden: !known && l.secret_state === 'oculto',
    partner: known && pp.name ? { name: pp.name, kind: pp.ch ? 'char' : 'ai', id: pp.ch ? pp.ch.id : pp.ai.id, active: pp.ch ? pp.ch.status === 'ativo' : !pp.agent || pp.agent.status !== 'capturado', agent: pp.agent ? { name: pp.agent.name, role: pp.agent.role, status: pp.agent.status, rank: RANKS[pp.agent.rank || 'agente'].label } : null, aiName: pp.ai ? pp.ai.name : null } : null,
    canAct: known && ['oculto', 'conhecido', 'vazou'].includes(l.secret_state) && c.status === 'ativo',
    options: known && ['oculto', 'conhecido', 'vazou'].includes(l.secret_state) ? k.options.map(o => ({ key: o.key, label: o.label, chance: o.chance })) : [],
    hasDrip: !!k.drip, hint: known ? null : (k.drip ? 'Algo no comportamento desta pessoa parece estranho...' : null) };
}
function secretAct(kid, c, optKey) {
  ensureSecret(c.id); const l = db.prepare('SELECT * FROM character_life WHERE character_id = ?').get(c.id);
  if (!l.secret_known) throw new Error('Você ainda não conhece o segredo desta pessoa.');
  if (!['oculto', 'conhecido', 'vazou'].includes(l.secret_state)) throw new Error('Este segredo já foi resolvido.');
  const k = L.SECRET_KINDS[l.secret_key]; const opt = k.options.find(o => o.key === optKey); if (!opt) throw new Error('Opção inválida.');
  const day = db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kid).current_day;
  if (opt.cost) { const g = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold; if (g < opt.cost) throw new Error(`Esta opção custa 💰 ${opt.cost} (faltam ${Math.ceil(opt.cost - g)}).`); E().applyEffectToKingdom(kid, { gold: -opt.cost }); }
  const roll = ri(1, 100); const ok = opt.chance >= 100 || roll <= opt.chance; const o = ok ? opt.good : (opt.bad || opt.good);
  const { txt, ...fx } = o; const notifications = []; const ctx = secretCtx(l);
  applyFx(kid, c, fx, day, notifications, ctx);
  const msg = `${fill(txt, c, ctx.name)}${opt.chance < 100 ? ` (sorteio ${roll} ${ok ? '≤' : '>'} ${opt.chance}%)` : ''}`;
  if (optKey !== 'ignorar') db.prepare("UPDATE character_life SET secret_state = 'resolvido', secret_outcome = ? WHERE character_id = ?").run(msg, c.id);
  hist(c.id, day, ok ? '🔓' : '⚠️', `Segredo resolvido: ${msg}`);
  if (ctx.partner) hist(ctx.partner.id, day, '🔓', `Envolvido no segredo de ${c.name}: ${msg}`);
  return { message: `${ok ? '🔓' : '⚠️'} ${msg}` };
}
function runSecrets(kid, c, l, day, notifications) {
  const k = L.SECRET_KINDS[l.secret_key]; if (!k || l.secret_state !== 'oculto') return;
  const ctx = secretCtx(l);
  if (k.drip && rnd() < k.drip.p * 0.25) { applyFx(kid, c, k.drip.fx, day, null, ctx); if (k.drip.ai && ctx.aiId) applyFx(kid, c, { ai: k.drip.ai }, day, null, ctx); if (l.secret_known) hist(c.id, day, '🕳️', fill(k.drip.txt, c, ctx.name)); }
  const traits = JSON.parse(l.traits_json || '[]'); const sec = traits.reduce((s2, t) => s2 + ((L.TRAITS[t] || { eff: {} }).eff.secrets || 0), 0);
  // um terceiro com lealdade baixa aumenta a chance de vazar
  const pLoy = ctx.partner ? (ctx.partner.loyalty < 40 ? 1.5 : 1) : 1;
  const p = 0.003 * (1 + sec * 0.25) * (c.loyalty < 40 ? 1.8 : 1) * pLoy * (k.leak ? 1 : 0);
  if (rnd() < p) {
    const { p: pfx, ai: afx, fx } = k.leak;
    applyFx(kid, c, { ...fx, p: pfx, ai: afx }, day, notifications, ctx);
    db.prepare("UPDATE character_life SET secret_state = 'vazou', secret_known = 1 WHERE character_id = ?").run(c.id); onSecretKnown(kid, c.id);
    const t = fill(k.leak.txt, c, ctx.name); hist(c.id, day, '📣', t); if (ctx.partner) hist(ctx.partner.id, day, '📣', t); khist(kid, day, '📣', t);
    notifications.push({ icon: '📣', category: 'alert', message: `ESCÂNDALO: ${t} Veja a ficha para decidir como reagir.` });
  }
}


// ------------------------------------------------------------------
// Conspiracoes em rede: ate 3 ativas ao mesmo tempo, cada uma com 1 a 3 objetivos
// ------------------------------------------------------------------
const GOALS = L.CONSPIRACY_GOALS;
const activeConsp = (kid) => db.prepare("SELECT * FROM conspiracies WHERE kingdom_id = ? AND status IN ('oculta','descoberta')").all(kid);
const goalsOf = (c) => { try { const g = JSON.parse(c.goals_json || 'null'); if (Array.isArray(g) && g.length) return g; } catch (_e) { __kotDev(_e); /* noop */ } return [{ goal: c.goal, progress: c.progress, done: false }]; };
const saveGoals = (c, goals) => db.prepare('UPDATE conspiracies SET goals_json = ?, progress = ? WHERE id = ?').run(JSON.stringify(goals), Math.max(0, ...goals.filter(g => !g.done).map(g => g.progress), 0), c.id);
function membersOf(cid) { return db.prepare('SELECT m.*, c.name, c.role AS crole, c.icon, c.status AS cstatus, c.loyalty FROM conspiracy_members m JOIN characters c ON c.id = m.character_id WHERE m.conspiracy_id = ?').all(cid); }
function formConspiracy(kid, day, notifications) {
  const act = activeConsp(kid); if (act.length >= 3 || rnd() >= 0.35 - act.length * 0.12) return;
  const chars = db.prepare("SELECT * FROM characters WHERE kingdom_id = ? AND status = 'ativo' AND role != 'Governante'").all(kid);
  const unhappy = chars.filter(c => c.loyalty < 42).sort((a, b) => a.loyalty - b.loyalty);
  const taken = new Set(act.flatMap(c => membersOf(c.id).map(m => m.character_id)));
  const pool = unhappy.filter(c => !taken.has(c.id)); if (pool.length < 3) return;
  const leader = pool.slice().sort((a, b) => b.influence - a.influence)[0];
  const lifeL = db.prepare('SELECT secret_partner_id FROM character_life WHERE character_id = ?').get(leader.id);
  const members = [leader];
  if (lifeL && lifeL.secret_partner_id) { const pc = chars.find(c => c.id === lifeL.secret_partner_id); if (pc && !members.includes(pc) && !taken.has(pc.id)) members.push(pc); }
  const target = ri(3, 5);
  for (const c of pool.slice().sort(() => rnd() - 0.5)) { if (members.length >= target) break; if (!members.includes(c)) members.push(c); }
  if (members.length < 3) return;
  const military = members.some(m => ['Capitão da Guarda', 'Guarda Veterano', 'General'].includes(m.role));
  const money = members.some(m => ['Mercador', 'Banqueiro', 'Mestre Comerciante', 'Administradora'].includes(m.role));
  const ai = db.prepare('SELECT a.id FROM ai_kingdoms a LEFT JOIN diplomacy_relations r ON r.ai_kingdom_id = a.id AND r.kingdom_id = ? ORDER BY COALESCE(r.trust, 50) ASC LIMIT 1').get(kid);
  const bag = { revolta: 2, golpe: military ? 4 : 1, desvio: money ? 4 : 1, traicao: ai ? 2 : 0 };
  const chosen = []; const nGoals = 1 + (rnd() < 0.45 ? 1 : 0) + (rnd() < 0.15 ? 1 : 0);
  while (chosen.length < nGoals) { const left = Object.entries(bag).filter(([g, w]) => w > 0 && !chosen.includes(g)); if (!left.length) break; let x = rnd() * left.reduce((a, b) => a + b[1], 0); let g = left[0][0]; for (const [k, w] of left) { x -= w; if (x <= 0) { g = k; break; } } chosen.push(g); }
  const needsAi = chosen.includes('traicao') && ai; const agent = needsAi ? agentFor(kid, ai.id) : null;
  const goals = chosen.map(g => ({ goal: g, progress: 5, done: false }));
  const id = db.prepare('INSERT INTO conspiracies (kingdom_id, name, goal, goals_json, leader_id, ai_kingdom_id, agent_id, strength, created_day) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(kid, pick(L.CONSPIRACY_NAMES.filter(n => !act.some(a => a.name === n)).concat(L.CONSPIRACY_NAMES)), chosen[0], JSON.stringify(goals), leader.id, needsAi ? ai.id : null, agent ? agent.id : null, Math.round(members.reduce((a, m) => a + m.influence, 0) / members.length * 1.2 + members.length * 6), day).lastInsertRowid;
  for (const m of members) db.prepare('INSERT INTO conspiracy_members (conspiracy_id, character_id, role) VALUES (?,?,?)').run(id, m.id, m.id === leader.id ? 'líder' : 'membro');
  for (const m of members) hist(m.id, day, '🕸️', 'Passou a se reunir em segredo com outros descontentes.');
}
function endConspiracy(c, status, text) { db.prepare('UPDATE conspiracies SET status = ?, outcome = ?, revealed = 1 WHERE id = ?').run(status, text, c.id); }
function runConspiracies(kid, day, notifications) {
  formConspiracy(kid, day, notifications);
  const st = db.prepare('SELECT counter_level FROM infra_state WHERE kingdom_id = ?').get(kid); const counter = st ? st.counter_level : 0;
  for (const c of activeConsp(kid)) {
    const mem = membersOf(c.id).filter(m => m.active && m.cstatus === 'ativo');
    for (const m of membersOf(c.id)) if (m.active && m.cstatus !== 'ativo') db.prepare('UPDATE conspiracy_members SET active = 0 WHERE id = ?').run(m.id);
    if (mem.length < 2) { endConspiracy(c, 'desfeita', 'Sem membros suficientes, a conspiração se desfez.'); if (c.revealed) notifications.push({ icon: '🕸️', category: 'success', message: `A conspiração "${c.name}" se desfez sozinha por falta de membros.` }); continue; }
    if (!mem.some(m => m.character_id === c.leader_id)) db.prepare('UPDATE conspiracies SET leader_id = ? WHERE id = ?').run(mem.sort((a, b) => b.loyalty - a.loyalty)[0].character_id, c.id);
    const goals = goalsOf(c); const live = goals.filter(g => !g.done); const split = 1 + 0.35 * (live.length - 1);
    const fx = {}; let aiHit = 0;
    for (const g of live) {
      g.progress = Math.min(100, g.progress + (0.8 + mem.length * 0.35 + c.strength * 0.008 - counter * 0.5) / split);
      const t = GOALS[g.goal].tick; for (const k of ['gold', 'stability', 'happiness']) if (t[k]) fx[k] = (fx[k] || 0) + t[k]; if (g.goal === 'traicao') aiHit += 0.8;
    }
    if (Object.keys(fx).length) E().applyEffectToKingdom(kid, fx);
    if (aiHit && c.ai_kingdom_id) db.prepare('UPDATE diplomacy_relations SET trust = MAX(0, trust - ?) WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(aiHit, kid, c.ai_kingdom_id);
    saveGoals(c, goals); const prog = Math.max(...live.map(g => g.progress));
    if (prog >= 40 && !c.rumored) { db.prepare('UPDATE conspiracies SET rumored = 1 WHERE id = ?').run(c.id); notifications.push({ icon: '🕸️', category: 'warning', message: 'Circulam rumores de que um grupo de descontentes conspira contra a coroa. Investigue seus personagens de lealdade baixa.' }); }
    if (!c.revealed && rnd() < 0.006) { db.prepare("UPDATE conspiracies SET revealed = 1, status = 'descoberta' WHERE id = ?").run(c.id); db.prepare('UPDATE conspiracy_members SET known = 1 WHERE conspiracy_id = ?').run(c.id); notifications.push({ icon: '🕸️', category: 'alert', message: `Um informante denunciou a conspiração "${c.name}"! Veja a aba Personagens.` }); }
    for (const g of goals.filter(x => !x.done && x.progress >= 100)) { const fresh = db.prepare('SELECT * FROM conspiracies WHERE id = ?').get(c.id); if (!['oculta', 'descoberta'].includes(fresh.status)) break; executeGoal(kid, fresh, g, mem, day, notifications); }
  }
}
function executeGoal(kid, c, g, mem, day, notifications) {
  const def = GOALS[g.goal]; let msg, endStatus = null;
  if (g.goal === 'golpe') {
    const stab = (db.prepare('SELECT stability FROM kingdoms WHERE id = ?').get(kid) || { stability: 50 }).stability; const chance = clamp(40 + mem.length * 8 + c.strength * 0.2 - stab * 0.4, 15, 85), roll = ri(1, 100);
    if (roll <= chance) { endStatus = 'vitoriosa'; msg = `GOLPE DA CONSPIRAÇÃO "${c.name}" (sorteio ${roll} ≤ ${Math.round(chance)}%)! O governante foi deposto.`; try { require('./politicsEngine').handleSuccession(kid, 'golpe', day, notifications); } catch (_e) { __kotDev(_e); E().applyEffectToKingdom(kid, { stability: -15 }); } for (const m of mem) db.prepare('UPDATE characters SET influence = MIN(100, influence + 8), loyalty = MIN(100, loyalty + 15) WHERE id = ?').run(m.character_id); }
    else { endStatus = 'derrotada'; msg = `A tentativa de golpe de "${c.name}" FALHOU (sorteio ${roll} > ${Math.round(chance)}%): os conspiradores foram presos.`; E().applyEffectToKingdom(kid, { stability: -6, gold: 100 * mem.length }); for (const m of mem) vacate(kid, db.prepare('SELECT * FROM characters WHERE id = ?').get(m.character_id), day, 'preso', notifications); }
  } else if (g.goal === 'desvio') { E().applyEffectToKingdom(kid, { gold: -150 * mem.length }); msg = `A conspiração "${c.name}" esvaziou ${150 * mem.length} moedas do tesouro (objetivo de desvio cumprido).`; for (const m of mem) db.prepare('UPDATE characters SET reputation = MAX(0, reputation - 10) WHERE id = ?').run(m.character_id); }
  else if (g.goal === 'traicao') { if (c.ai_kingdom_id) db.prepare('UPDATE diplomacy_relations SET trust = MAX(0, trust - 25) WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(kid, c.ai_kingdom_id); E().applyEffectToKingdom(kid, { stability: -3 }); msg = `A conspiração "${c.name}" entregou segredos do reino a uma potência rival (relações abaladas).`; }
  else { E().applyEffectToKingdom(kid, { stability: -10, happiness: -8 }); msg = `A agitação de "${c.name}" explodiu em revolta popular (estabilidade −10, felicidade −8).`; }
  const goals = goalsOf(c); const me = goals.find(x => x.goal === g.goal); if (me) { me.done = true; me.progress = 100; }
  const remaining = goals.filter(x => !x.done).length;
  db.prepare('UPDATE conspiracies SET revealed = 1 WHERE id = ?').run(c.id); saveGoals(c, goals);
  if (endStatus) endConspiracy(c, endStatus, msg); else if (!remaining) endConspiracy(c, 'exposta', msg); else db.prepare('UPDATE conspiracies SET outcome = ? WHERE id = ?').run(msg, c.id);
  for (const m of mem) hist(m.character_id, day, def.icon, msg);
  khist(kid, day, def.icon, msg); notifications.push({ icon: def.icon, category: 'alert', message: msg });
}
function onSecretKnown(kid, cid) {
  let txt = '';
  for (const m of db.prepare("SELECT m.*, c.name AS cname, k.name AS kname, k.id AS kid FROM conspiracy_members m JOIN conspiracies k ON k.id = m.conspiracy_id JOIN characters c ON c.id = m.character_id WHERE m.character_id = ? AND k.status IN ('oculta','descoberta') AND k.kingdom_id = ?").all(cid, kid)) {
    db.prepare('UPDATE conspiracy_members SET known = 1 WHERE id = ?').run(m.id);
    if (!db.prepare('SELECT revealed FROM conspiracies WHERE id = ?').get(m.kid).revealed) db.prepare("UPDATE conspiracies SET revealed = 1, status = 'descoberta' WHERE id = ?").run(m.kid);
    txt += ` 🕸️ Os papéis de ${m.cname} ligam a pessoa à conspiração "${m.kname}"!`;
  }
  return txt;
}
const threatOf = (p) => (p >= 80 ? 'iminente' : p >= 55 ? 'alta' : p >= 30 ? 'média' : 'baixa');
function conspiracyView(kid) {
  const out = [];
  for (const c of db.prepare("SELECT * FROM conspiracies WHERE kingdom_id = ? AND (revealed = 1 OR (rumored = 1 AND status IN ('oculta','descoberta'))) ORDER BY id DESC LIMIT 14").all(kid)) {
    const mem = membersOf(c.id); const known = mem.filter(m => m.known); const goals = goalsOf(c); const live = goals.filter(g => !g.done); const prog = live.length ? Math.max(...live.map(g => g.progress)) : 100;
    if (!c.revealed) { out.push({ id: c.id, rumor: true, threat: threatOf(prog), status: c.status, name: null, text: 'Há rumores de uma conspiração em curso. Investigue personagens de lealdade baixa.' }); continue; }
    const ai = c.ai_kingdom_id ? db.prepare('SELECT name FROM ai_kingdoms WHERE id = ?').get(c.ai_kingdom_id) : null; const ag = c.agent_id ? db.prepare('SELECT name, role FROM foreign_agents WHERE id = ?').get(c.agent_id) : null;
    const visible = goals.filter((g, i) => c.infiltrated || i === 0 || g.done);
    out.push({ id: c.id, rumor: false, name: c.name, goal: c.goal, goalName: GOALS[c.goal].name, icon: GOALS[c.goal].icon, desc: GOALS[c.goal].desc, status: c.status, threat: threatOf(prog), progress: Math.round(prog), outcome: c.outcome,
      goals: visible.map(g => ({ goal: g.goal, name: GOALS[g.goal].name, icon: GOALS[g.goal].icon, desc: GOALS[g.goal].desc, progress: Math.round(g.progress), done: g.done })), hiddenGoals: goals.length - visible.length, infiltrated: !!c.infiltrated,
      members: known.map(m => ({ id: m.character_id, name: m.name, role: m.crole, icon: m.icon, conspRole: m.role, status: m.cstatus })), unknownCount: mem.filter(m => !m.known && m.active).length,
      leaderKnown: known.some(m => m.role === 'líder'), ai: ai ? ai.name : null, agent: ag ? `${ag.name}, ${ag.role.toLowerCase()}` : null, active: ['oculta', 'descoberta'].includes(c.status), strength: Math.round(c.strength) });
  }
  return out;
}
function conspiracyAct(kid, id, kind, goalKey) {
  const c = db.prepare("SELECT * FROM conspiracies WHERE id = ? AND kingdom_id = ? AND status IN ('oculta','descoberta') AND revealed = 1").get(id, kid);
  if (!c) throw new Error('Conspiração não encontrada ou já encerrada.');
  const day = db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kid).current_day; const mem = membersOf(c.id).filter(m => m.active && m.cstatus === 'ativo'); const known = mem.filter(m => m.known);
  const gold = () => db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold; const pay = (n) => { if (gold() < n) throw new Error(`Esta ação custa 💰 ${n} (faltam ${Math.ceil(n - gold())}).`); E().applyEffectToKingdom(kid, { gold: -n }); };
  const setProg = (d) => { const gs = goalsOf(c); for (const g of gs) if (!g.done) g.progress = Math.max(0, Math.min(100, g.progress + d)); saveGoals(c, gs); };
  const done = (st, text) => { endConspiracy(c, st, text); khist(kid, day, '🕸️', text); };
  const cstate = db.prepare('SELECT counter_level FROM infra_state WHERE kingdom_id = ?').get(kid); const cl = cstate ? cstate.counter_level : 0;
  const arrest = (m) => vacate(kid, db.prepare('SELECT * FROM characters WHERE id = ?').get(m.character_id), day, 'preso', []);
  if (kind === 'ignorar') return { message: 'Você decidiu não agir por enquanto — a conspiração continua crescendo.' };
  if (kind === 'infiltrar') {
    pay(100); const chance = clamp(55 + cl * 10 - c.strength * 0.15, 20, 85), roll = ri(1, 100);
    if (roll <= chance) { db.prepare('UPDATE conspiracy_members SET known = 1 WHERE conspiracy_id = ?').run(c.id); db.prepare('UPDATE conspiracies SET infiltrated = 1 WHERE id = ?').run(c.id); const gs = goalsOf(c); return { message: `🕵️ Infiltração bem-sucedida (sorteio ${roll} ≤ ${Math.round(chance)}%): você conhece TODOS os ${mem.length} membros e ${gs.length > 1 ? 'os ' + gs.length + ' objetivos' : 'o objetivo'} (${gs.map(g => GOALS[g.goal].name).join(', ')}).` }; }
    setProg(5); return { message: `❌ O infiltrado foi descoberto (sorteio ${roll} > ${Math.round(chance)}%): 💰 100 perdidos e a conspiração se aprofundou.` };
  }
  if (kind === 'sabotar') {
    const gs = goalsOf(c); const g = gs.find(x => x.goal === goalKey && !x.done); if (!g) throw new Error('Objetivo inválido.'); if (!c.infiltrated && gs[0].goal !== g.goal) throw new Error('Você só conhece o objetivo principal; infiltre a conspiração para sabotar os outros.');
    pay(150); const chance = clamp(55 - c.strength * 0.1 + cl * 8, 25, 85), roll = ri(1, 100);
    if (roll <= chance) { g.progress = Math.max(0, g.progress - 35); saveGoals(c, gs); return { message: `🔧 Sabotagem bem-sucedida (sorteio ${roll} ≤ ${Math.round(chance)}%): o objetivo "${GOALS[g.goal].name}" recuou 35 pontos.` }; }
    g.progress = Math.min(100, g.progress + 5); saveGoals(c, gs); return { message: `❌ A sabotagem foi percebida (sorteio ${roll} > ${Math.round(chance)}%): o objetivo avançou.` };
  }
  if (kind === 'prender_lider') {
    const leader = known.find(m => m.role === 'líder'); if (!leader) throw new Error('Você ainda não sabe quem é o líder. Infiltre ou investigue os membros.');
    const chance = clamp(75 - c.strength * 0.15, 30, 85), roll = ri(1, 100);
    if (roll <= chance) { arrest(leader); setProg(-40); for (const m of mem) if (m.character_id !== leader.character_id) db.prepare('UPDATE characters SET loyalty = MAX(0, loyalty - 6) WHERE id = ?').run(m.character_id); const rest = mem.filter(m => m.character_id !== leader.character_id).length; if (rest < 2) { done('desmantelada', `Com o líder preso, a conspiração "${c.name}" ruiu.`); return { message: `⛓️ O líder ${leader.name} foi preso (sorteio ${roll} ≤ ${Math.round(chance)}%) e a conspiração ruiu!` }; } return { message: `⛓️ O líder ${leader.name} foi preso (sorteio ${roll} ≤ ${Math.round(chance)}%): todos os objetivos perderam força (−40).` }; }
    setProg(10); return { message: `❌ O líder escapou (sorteio ${roll} > ${Math.round(chance)}%) e a conspiração acelerou.` };
  }
  if (kind === 'prender_todos') {
    if (known.length < 2) throw new Error('Você só conhece um membro; descubra mais antes de uma prisão em massa.');
    const chance = clamp(55 - c.strength * 0.1, 25, 80), roll = ri(1, 100);
    if (roll <= chance) { for (const m of known) arrest(m); const left = mem.length - known.length; if (left < 2) { done('desmantelada', `Os conspiradores de "${c.name}" foram presos.`); return { message: `⛓️ ${known.length} conspiradores presos (sorteio ${roll} ≤ ${Math.round(chance)}%): conspiração DESMANTELADA.` }; } setProg(-50); return { message: `⛓️ ${known.length} conspiradores presos (sorteio ${roll} ≤ ${Math.round(chance)}%); ${left} ainda estão à solta (−50 em todos os objetivos).` }; }
    setProg(15); E().applyEffectToKingdom(kid, { stability: -2 }); return { message: `❌ A operação vazou (sorteio ${roll} > ${Math.round(chance)}%): os conspiradores se esconderam e a estabilidade caiu.` };
  }
  if (kind === 'comprar') {
    pay(250); let turned = 0; for (const m of known) { if (rnd() < 0.55) { db.prepare('UPDATE conspiracy_members SET active = 0 WHERE id = ?').run(m.id); db.prepare('UPDATE characters SET loyalty = MIN(100, loyalty + 12) WHERE id = ?').run(m.character_id); hist(m.character_id, day, '💰', 'Abandonou uma conspiração em troca de generosos favores da coroa.'); turned++; } else db.prepare('UPDATE characters SET loyalty = MAX(0, loyalty - 5) WHERE id = ?').run(m.character_id); }
    if (mem.length - turned < 2) { done('desmantelada', `Com os membros comprados, "${c.name}" se dissolveu.`); return { message: `💰 ${turned} membros aceitaram o suborno: a conspiração se DISSOLVEU.` }; }
    return { message: `💰 ${turned} de ${known.length} membros conhecidos aceitaram o suborno; os demais se ofenderam (lealdade −5).` };
  }
  if (kind === 'expor') { for (const m of known) db.prepare('UPDATE characters SET reputation = MAX(0, reputation - 12), loyalty = MAX(0, loyalty - 8) WHERE id = ?').run(m.character_id); setProg(-25); E().applyEffectToKingdom(kid, { stability: -1 }); return { message: '📣 Você expôs publicamente os conspiradores conhecidos: a reputação deles despencou, todos os objetivos perderam força (−25), mas o escândalo abalou o reino.' }; }
  throw new Error('Ação inválida.');
}
function conspiracyMarkers(kid) {
  const cap = db.prepare('SELECT territory_id tid FROM settlements WHERE kingdom_id = ? AND is_capital = 1').get(kid); const out = new Map();
  for (const c of db.prepare("SELECT * FROM conspiracies WHERE kingdom_id = ? AND revealed = 1 AND status IN ('oculta','descoberta')").all(kid)) {
    const goals = goalsOf(c).filter(g => !g.done); const prog = goals.length ? Math.max(...goals.map(g => g.progress)) : 0;
    for (const m of membersOf(c.id).filter(x => x.known && x.active)) {
      const life = db.prepare('SELECT s.territory_id tid FROM character_life l LEFT JOIN settlements s ON s.id = l.residence_id WHERE l.character_id = ?').get(m.character_id); const tid = (life && life.tid) || (cap && cap.tid); if (!tid) continue;
      const key = tid; if (!out.has(key)) out.set(key, { tileId: tid, conspiracies: new Set(), members: [], threat: 'baixa' });
      const o = out.get(key); o.conspiracies.add(c.name); o.members.push(`${m.name}${m.role === 'líder' ? ' 👑' : ''}`); const t = threatOf(prog); if (['baixa', 'média', 'alta', 'iminente'].indexOf(t) > ['baixa', 'média', 'alta', 'iminente'].indexOf(o.threat)) o.threat = t;
    }
  }
  return [...out.values()].map(o => ({ tileId: o.tileId, conspiracies: [...o.conspiracies], members: o.members, threat: o.threat }));
}
function membership(cid) {
  const m = db.prepare("SELECT m.role, k.id, k.name FROM conspiracy_members m JOIN conspiracies k ON k.id = m.conspiracy_id WHERE m.character_id = ? AND m.known = 1 AND m.active = 1 AND k.status IN ('oculta','descoberta') AND k.revealed = 1").get(cid);
  return m ? { id: m.id, name: m.name, role: m.role } : null;
}

// ------------------------------------------------------------------
// Redes de espioes estrangeiros (hierarquia: chefe, agentes, informantes)
// ------------------------------------------------------------------
function networksTick(kid, day, notifications) {
  for (const n of db.prepare("SELECT * FROM spy_networks WHERE kingdom_id = ? AND status = 'ativa'").all(kid)) {
    const agents = db.prepare("SELECT * FROM foreign_agents WHERE network_id = ? AND status IN ('ativo','duplo')").all(n.id);
    if (!agents.length) { db.prepare("UPDATE spy_networks SET status = 'desmantelada' WHERE id = ?").run(n.id); continue; }
    if (!agents.some(a => a.rank === 'chefe')) { const up = agents.filter(a => a.rank === 'agente')[0]; if (up) { db.prepare("UPDATE foreign_agents SET rank = 'chefe' WHERE id = ?").run(up.id); db.prepare('UPDATE spy_networks SET strength = MAX(0, strength - 6) WHERE id = ?').run(n.id); } }
    let strength = clamp(n.strength + agents.length * 0.25 - 0.8, 0, 100);
    if (agents.length < 6 && rnd() < 0.18) { newAgent(kid, n.ai_kingdom_id, n.id, rnd() < 0.7 ? 'informante' : 'agente', day); strength = Math.min(100, strength + 3); }
    db.prepare('UPDATE spy_networks SET strength = ? WHERE id = ?').run(strength, n.id);
    if (strength > 45 && rnd() < 0.25) { const g = ri(8, 25); E().applyEffectToKingdom(kid, { gold: -g }); db.prepare('UPDATE spy_networks SET last_event = ? WHERE id = ?').run(`Dia ${day}: a rede desviou 💰 ${g} em informações e subornos.`, n.id); }
  }
}
function networkView(kid) {
  const out = [];
  for (const n of db.prepare("SELECT * FROM spy_networks n WHERE kingdom_id = ? AND EXISTS (SELECT 1 FROM foreign_agents a WHERE a.network_id = n.id AND a.known = 1) ORDER BY (status = 'ativa') DESC, id DESC LIMIT 12").all(kid)) {
    const all = db.prepare('SELECT * FROM foreign_agents WHERE network_id = ?').all(n.id); const known = all.filter(a => a.known); if (!known.length) continue;
    const ai = db.prepare('SELECT name FROM ai_kingdoms WHERE id = ?').get(n.ai_kingdom_id);
    out.push({ id: n.id, ai: ai ? ai.name : '?', status: n.status, strength: Math.round(n.strength), lastEvent: n.last_event,
      agents: known.map(a => ({ id: a.id, name: a.name, role: a.role, rank: RANKS[a.rank].label, rankKey: a.rank, status: a.status })), unknownCount: all.filter(a => !a.known && ['ativo', 'duplo'].includes(a.status)).length, active: n.status === 'ativa' });
  }
  return out;
}
function networkAct(kid, id, kind, agentId) {
  const n = db.prepare("SELECT * FROM spy_networks WHERE id = ? AND kingdom_id = ? AND status = 'ativa'").get(id, kid); if (!n) throw new Error('Rede não encontrada ou já desmantelada.');
  const day = db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kid).current_day; const ai = db.prepare('SELECT name FROM ai_kingdoms WHERE id = ?').get(n.ai_kingdom_id);
  const agents = db.prepare("SELECT * FROM foreign_agents WHERE network_id = ? AND status IN ('ativo','duplo')").all(n.id); const known = agents.filter(a => a.known);
  const gold = () => db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold; const pay = (x) => { if (gold() < x) throw new Error(`Esta ação custa 💰 ${x} (faltam ${Math.ceil(x - gold())}).`); E().applyEffectToKingdom(kid, { gold: -x }); };
  const trust = (d) => db.prepare('UPDATE diplomacy_relations SET trust = MAX(0, MIN(100, trust + ?)) WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(d, kid, n.ai_kingdom_id);
  const st = db.prepare('SELECT counter_level FROM infra_state WHERE kingdom_id = ?').get(kid); const cl = st ? st.counter_level : 0;
  if (kind === 'infiltrar') {
    pay(120); const chance = clamp(50 + cl * 8 - n.strength * 0.2, 20, 85), roll = ri(1, 100);
    if (roll <= chance) { db.prepare('UPDATE foreign_agents SET known = 1 WHERE network_id = ?').run(n.id); return { message: `🕵️ Você infiltrou a rede de ${ai.name} (sorteio ${roll} ≤ ${Math.round(chance)}%): conhece todos os ${agents.length} agentes.` }; }
    db.prepare('UPDATE spy_networks SET strength = MIN(100, strength + 4) WHERE id = ?').run(n.id); return { message: `❌ A infiltração na rede de ${ai.name} falhou (sorteio ${roll} > ${Math.round(chance)}%).` };
  }
  if (kind === 'neutralizar_chefe') {
    const chief = known.find(a => a.rank === 'chefe'); if (!chief) throw new Error('Você ainda não conhece o chefe da rede.');
    pay(150); const chance = clamp(60 - n.strength * 0.15, 25, 80), roll = ri(1, 100);
    if (roll <= chance) { db.prepare("UPDATE foreign_agents SET status = 'capturado' WHERE id = ?").run(chief.id); db.prepare('UPDATE spy_networks SET strength = MAX(0, strength - 35) WHERE id = ?').run(n.id); trust(-5); return { message: `⛓️ ${chief.name}, chefe da rede de ${ai.name}, foi capturado (sorteio ${roll} ≤ ${Math.round(chance)}%): a rede perdeu 35 de força (relação −5).` }; }
    trust(-3); return { message: `❌ O chefe ${chief.name} escapou (sorteio ${roll} > ${Math.round(chance)}%) e ${ai.name} protestou.` };
  }
  if (kind === 'recrutar') {
    const ag = known.find(a => a.id === Number(agentId) && a.status === 'ativo'); if (!ag) throw new Error('Escolha um agente conhecido e ainda não recrutado.');
    pay(100); const chance = clamp(55 - (ag.rank === 'chefe' ? 25 : ag.rank === 'agente' ? 10 : 0), 15, 80), roll = ri(1, 100);
    if (roll <= chance) { db.prepare("UPDATE foreign_agents SET status = 'duplo' WHERE id = ?").run(ag.id); return { message: `🕵️ ${ag.name} (${RANKS[ag.rank].label.toLowerCase()}) agora é agente DUPLO a seu serviço (sorteio ${roll} ≤ ${Math.round(chance)}%).` }; }
    trust(-2); return { message: `❌ ${ag.name} recusou o suborno (sorteio ${roll} > ${Math.round(chance)}%) e avisou a rede.` };
  }
  if (kind === 'desmantelar') {
    if (!known.length) throw new Error('Você não conhece nenhum agente desta rede.');
    pay(200); const frac = known.length / agents.length; const chance = clamp(30 + frac * 50 - n.strength * 0.2, 15, 85), roll = ri(1, 100);
    if (roll <= chance) { db.prepare("UPDATE foreign_agents SET status = 'capturado' WHERE network_id = ? AND status = 'ativo'").run(n.id); db.prepare("UPDATE spy_networks SET status = 'desmantelada', strength = 0 WHERE id = ?").run(n.id); trust(-10); E().applyEffectToKingdom(kid, { gold: 80 }); return { message: `⛓️ A rede de ${ai.name} foi DESMANTELADA (sorteio ${roll} ≤ ${Math.round(chance)}%): agentes presos e 💰 80 apreendidos (relação −10).` }; }
    db.prepare('UPDATE spy_networks SET strength = MIN(100, strength + 5) WHERE id = ?').run(n.id); trust(-3); return { message: `❌ A operação contra a rede de ${ai.name} falhou (sorteio ${roll} > ${Math.round(chance)}%): eles se reorganizaram.` };
  }
  throw new Error('Ação inválida.');
}
function agentsTick(kid, day, notifications) {
  networksTick(kid, day, notifications);
  for (const a of db.prepare("SELECT * FROM foreign_agents WHERE kingdom_id = ? AND status = 'duplo'").all(kid)) if (rnd() < 0.12) { try { db.prepare('UPDATE tech_state SET knowledge = knowledge + 6 WHERE kingdom_id = ?').run(kid); } catch (_e) { __kotDev(_e); /* noop */ } E().applyEffectToKingdom(kid, { gold: 20 }); notifications.push({ icon: '🕵️', category: 'info', message: `O agente duplo ${a.name} entregou informações valiosas (+6 conhecimento, 💰 20).` }); }
}

// ------------------------------------------------------------------
// Morte, herdeiros e vagas
// ------------------------------------------------------------------
function annualRisk(age) { return age < 45 ? 0.002 : age < 55 ? 0.01 : age < 65 ? 0.03 : age < 75 ? 0.08 : age < 85 ? 0.2 : 0.4; }
function deathChance(c, l, traits) {
  let a = annualRisk(c.age); a *= l.health < 25 ? 2.5 : l.health < 50 ? 1.5 : 1;
  a *= traits.includes('saudavel') ? 0.7 : traits.includes('fragil') ? 1.4 : 1;
  return 1 - Math.pow(1 - Math.min(0.9, a), 1 / 36);
}
function findHeir(cid) {
  const kids = db.prepare("SELECT * FROM character_relatives WHERE character_id = ? AND relation IN ('filho','filha') AND status = 'vivo' AND age >= 16 ORDER BY age DESC").all(cid);
  if (kids.length) return { rel: kids[0], kind: 'filho' };
  const sib = db.prepare("SELECT * FROM character_relatives WHERE character_id = ? AND relation IN ('irmão','irmã') AND status = 'vivo' AND age >= 20 ORDER BY age DESC").get(cid);
  return sib ? { rel: sib, kind: 'irmão' } : null;
}
const SPECIAL = [['priests', { faith: 0.75, charisma: 0.75 }], ['mages', { power: 0.7, control: 0.75 }], ['merchants', { skill: 0.75 }], ['generals', { leadership: 0.75, strategy: 0.75, tactics: 0.75 }]];
function createHeir(kid, parent, heir, day) {
  const a = attrsOf(parent); const na = {}; for (const [k, v] of Object.entries(a)) na[k] = clamp(Math.round(v * 0.75 + ri(0, 14)), 8, 95);
  const personality = rnd() < 0.5 ? parent.personality : pick(CC.PERSONALITIES);
  const bio = `${heir.name} assumiu o lugar de ${parent.sex === 'F' ? 'sua mãe' : 'seu pai'}, ${parent.name}, como ${parent.role.toLowerCase()} do reino, carregando o nome e as expectativas da família.`;
  const id = db.prepare("INSERT INTO characters (kingdom_id, name, role, icon, loyalty, reputation, age, sex, personality, attributes_json, bio, wealth, influence, status, birthplace) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'ativo',?)")
    .run(kid, heir.name, parent.role, parent.icon, Math.round(parent.loyalty * 0.8), Math.round(parent.reputation * 0.5), heir.age, heir.sex, personality, JSON.stringify(na), bio, Math.floor(parent.wealth * 0.6), Math.floor(parent.influence * 0.6), parent.birthplace).lastInsertRowid;
  Life().ensureLife(id);
  // familia real: pais e irmaos
  db.prepare("DELETE FROM character_relatives WHERE character_id = ? AND relation IN ('pai','mãe','irmão','irmã')").run(id);
  const add = (r) => db.prepare('INSERT INTO character_relatives (character_id, relation, name, sex, age, status, occupation, note, died_day) VALUES (?,?,?,?,?,?,?,?,?)').run(id, r.relation, r.name, r.sex, r.age, r.status, r.occupation || null, r.note || null, r.died_day || null);
  add({ relation: parent.sex === 'F' ? 'mãe' : 'pai', name: parent.name, sex: parent.sex, age: parent.age, status: 'falecido', occupation: parent.role, note: 'cujo cargo agora é seu', died_day: day });
  const spouse = db.prepare("SELECT * FROM character_relatives WHERE character_id = ? AND relation IN ('esposa','marido') AND status = 'vivo'").get(parent.id);
  if (spouse) add({ relation: spouse.sex === 'F' ? 'mãe' : 'pai', name: spouse.name, sex: spouse.sex, age: spouse.age, status: 'vivo', occupation: spouse.occupation, note: 'ainda guarda a memória da família' });
  for (const sb of db.prepare("SELECT * FROM character_relatives WHERE character_id = ? AND relation IN ('filho','filha') AND name != ?").all(parent.id, heir.name)) add({ relation: sb.sex === 'M' ? 'irmão' : 'irmã', name: sb.name, sex: sb.sex, age: sb.age, status: sb.status, occupation: sb.occupation, note: sb.note });
  db.prepare('UPDATE character_life SET predecessor_id = ? WHERE character_id = ?').run(parent.id, id);
  return id;
}
function vacate(kid, c, day, reason, notifications, cityId) {
  db.prepare("UPDATE characters SET status = ? WHERE id = ?").run(reason === 'morto' ? 'falecido' : 'emigrou', c.id);
  db.prepare('UPDATE city_state SET governor_id = NULL WHERE governor_id = ?').run(c.id);
  if (c.role !== 'Governante') {
    db.prepare('INSERT INTO character_vacancies (kingdom_id, role, former_id, former_name, since_day, fill_day, city_id) VALUES (?,?,?,?,?,?,?)').run(kid, c.role, c.id, c.name, day, day + ri(30, 60), cityId || null);
    notifications.push({ icon: '🪑', category: 'warning', message: `O cargo de ${c.role} está VAGO (${c.name} ${reason === 'morto' ? 'faleceu' : 'deixou o cargo'}). Um novo nome será escolhido em breve.` });
  }
  for (const [tbl] of SPECIAL) db.prepare(`UPDATE ${tbl} SET status = 'falecido' WHERE character_id = ? AND status = 'ativo'`).run(c.id);
}
function die(kid, c, l, day, cause, notifications) {
  const ruler = c.role === 'Governante';
  db.prepare("UPDATE characters SET status = 'falecido' WHERE id = ?").run(c.id);
  db.prepare('UPDATE character_life SET died_day = ?, death_cause = ?, health = 0 WHERE character_id = ?').run(day, cause, c.id);
  hist(c.id, day, '⚰️', `Faleceu aos ${c.age} anos (${cause}).`);
  const sp = db.prepare("SELECT * FROM character_relatives WHERE character_id = ? AND relation IN ('esposa','marido') AND status = 'vivo'").get(c.id);
  if (sp) db.prepare("UPDATE character_life SET marital = 'viúvo' WHERE character_id = ?").run(c.id);
  const govCity = db.prepare('SELECT settlement_id FROM city_state WHERE governor_id = ?').get(c.id);
  const heir = ruler ? null : findHeir(c.id);
  let msg;
  if (heir) {
    const hid = createHeir(kid, c, heir.rel, day);
    db.prepare('UPDATE character_life SET heir_id = ? WHERE character_id = ?').run(hid, c.id);
    hist(hid, day, '👑', `Herdou o cargo de ${c.role} após a morte de ${c.name}.`);
    db.prepare("UPDATE character_relatives SET note = 'assumiu o cargo da família' WHERE id = ?").run(heir.rel.id);
    for (const [tbl, scale] of SPECIAL) {
      const row = db.prepare(`SELECT * FROM ${tbl} WHERE character_id = ? AND status = 'ativo'`).get(c.id);
      if (row) { const sets = Object.entries(scale).map(([k, f]) => `${k} = MAX(5, CAST(${k} * ${f} AS INTEGER))`).join(', '); db.prepare(`UPDATE ${tbl} SET character_id = ?, name = ?, age = ?, sex = ?, experience = CAST(experience * 0.3 AS INTEGER), ${sets} WHERE id = ?`).run(hid, heir.rel.name, heir.rel.age, heir.rel.sex, row.id); }
    }
    if (govCity) { db.prepare('UPDATE city_state SET governor_id = ? WHERE settlement_id = ?').run(hid, govCity.settlement_id); db.prepare('UPDATE character_life SET residence_id = ? WHERE character_id = ?').run(govCity.settlement_id, hid); }
    msg = `${c.name} (${c.role}) faleceu aos ${c.age} anos. ${heir.rel.name}, ${heir.kind === 'filho' ? (heir.rel.sex === 'F' ? 'sua filha' : 'seu filho') : 'seu familiar'}, assumiu o cargo.`;
  } else {
    vacate(kid, c, day, 'morto', notifications, govCity ? govCity.settlement_id : null);
    msg = `${c.name} (${c.role}) faleceu aos ${c.age} anos, sem herdeiros aptos.${ruler ? '' : ' O cargo está vago.'}`;
  }
  khist(kid, day, '⚰️', msg);
  notifications.push({ icon: '⚰️', category: 'alert', message: msg });
}
function fillVacancies(kid, day, notifications) {
  for (const v of db.prepare("SELECT * FROM character_vacancies WHERE kingdom_id = ? AND status = 'vaga' AND fill_day <= ?").all(kid, day)) {
    const def = [...CC.ROLES, ...CC.COMMON_ROLES].find(r => r.role === v.role) || { role: v.role, icon: '🧑', sex: rnd() < 0.5 ? 'M' : 'F', primaryAttrs: ['administracao', 'lideranca'] };
    const first = def.sex === 'F' ? pick(L.FEMALE) : pick(L.MALE); const name = `${first} ${pick(['Vale', 'Cruz', 'Moreau', 'Braga', 'Duarte', 'Ashford', 'Hartley', 'Wynter'])}`;
    const attrs = {}; for (const k of CC.ALL_ATTRS) attrs[k] = def.primaryAttrs.includes(k) ? ri(50, 82) : ri(15, 50);
    const personality = pick(CC.PERSONALITIES);
    const id = db.prepare("INSERT INTO characters (kingdom_id, name, role, icon, loyalty, reputation, age, sex, personality, attributes_json, bio, wealth, influence, status, birthplace) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'ativo',?)")
      .run(kid, name, v.role, def.icon, ri(45, 75), ri(25, 50), ri(24, 52), def.sex, personality, JSON.stringify(attrs), `${name} foi escolhid${def.sex === 'F' ? 'a' : 'o'} para suceder ${v.former_name || 'o antigo ocupante'} como ${v.role.toLowerCase()}.`, ri(10, 70), ri(5, 25), pick(CC.BIRTHPLACES || ['uma vila próxima'])).lastInsertRowid;
    Life().ensureLife(id); hist(id, day, '🪑', `Foi escolhid${def.sex === 'F' ? 'a' : 'o'} para o cargo de ${v.role}, vago desde a saída de ${v.former_name}.`);
    if (v.city_id && !db.prepare('SELECT 1 FROM city_state WHERE governor_id = ?').get(id)) { db.prepare('UPDATE city_state SET governor_id = ? WHERE settlement_id = ? AND governor_id IS NULL').run(id, v.city_id); db.prepare('UPDATE character_life SET residence_id = ? WHERE character_id = ?').run(v.city_id, id); }
    db.prepare("UPDATE character_vacancies SET status = 'preenchida' WHERE id = ?").run(v.id);
    notifications.push({ icon: '🪑', category: 'success', message: `${name} assumiu o cargo de ${v.role}, vago desde ${v.former_name}.` });
  }
}



// ------------------------------------------------------------------
// Sucessao do GOVERNANTE no nivel dos personagens (ligada a Dinastia/Politica)
// ------------------------------------------------------------------
function syncRuler(kid, day, notifications) {
  const k = db.prepare('SELECT ruler_name FROM kingdoms WHERE id = ?').get(kid);
  const pol = db.prepare('SELECT ruler_age FROM politics WHERE kingdom_id = ?').get(kid);
  const cur = db.prepare("SELECT * FROM characters WHERE kingdom_id = ? AND role = 'Governante' AND status = 'ativo' ORDER BY id DESC").get(kid);
  if (cur && cur.name === k.ruler_name) { if (pol && pol.ruler_age && pol.ruler_age !== cur.age) db.prepare('UPDATE characters SET age = ? WHERE id = ?').run(pol.ruler_age, cur.id); return null; }
  const dm = db.prepare("SELECT * FROM dynasty_members WHERE kingdom_id = ? AND role = 'governante' AND status = 'vivo' AND name = ?").get(kid, k.ruler_name)
    || db.prepare("SELECT * FROM dynasty_members WHERE kingdom_id = ? AND role = 'governante' AND status = 'vivo' ORDER BY id DESC").get(kid);
  const oldDm = cur ? db.prepare('SELECT * FROM dynasty_members WHERE kingdom_id = ? AND name = ? ORDER BY id DESC').get(kid, cur.name) : null;
  const reason = !cur ? 'novo' : (oldDm && oldDm.status === 'falecido') ? 'morte' : (oldDm && oldDm.status === 'deposto') ? 'golpe' : 'eleicao';
  try { if (dm) require('./dynastyEngine').ensureRulerLineage(kid, dm.id, day); } catch (e) { console.error('lineage', e.message); }
  const dmFresh = dm ? db.prepare('SELECT * FROM dynasty_members WHERE id = ?').get(dm.id) : null; if (dm) Object.assign(dm, dmFresh);
  const fromHeir = !!(dm && oldDm && (dm.father_id === oldDm.id || dm.mother_id === oldDm.id));
  const sex = dm ? dm.sex : 'M'; const age = (dm && dm.age) || (pol && pol.ruler_age) || 40;
  let attrs = {};
  if (fromHeir && cur) { const a = attrsOf(cur); for (const [kk, v] of Object.entries(a)) attrs[kk] = clamp(Math.round(v * 0.75 + ri(0, 14)), 8, 95); }
  else { for (const kk of CC.ALL_ATTRS) attrs[kk] = ['lideranca', 'administracao', 'diplomacia'].includes(kk) ? ri(55, 85) : ri(15, 55); }
  const bio = fromHeir ? `${k.ruler_name} subiu ao trono depois de ${cur.name}, herdando o reino e as expectativas de uma dinastia.` : `${k.ruler_name} assumiu o governo ${reason === 'golpe' ? 'após um golpe' : reason === 'eleicao' ? 'após uma eleição' : 'do reino'}.`;
  const id = db.prepare("INSERT INTO characters (kingdom_id, name, role, icon, loyalty, reputation, age, sex, personality, attributes_json, bio, wealth, influence, status, birthplace) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'ativo',?)")
    .run(kid, k.ruler_name, 'Governante', '👑', 100, cur ? (fromHeir ? Math.round(cur.reputation * 0.7) : ri(30, 50)) : 50, age, sex, pick(CC.PERSONALITIES), JSON.stringify(attrs), bio, cur ? Math.floor(cur.wealth * 0.6) : 200, 80, (cur && cur.birthplace) || 'a capital').lastInsertRowid;
  Life().ensureLife(id);
  if (dm) {
    db.prepare("DELETE FROM character_relatives WHERE character_id = ? AND relation IN ('pai','mãe','esposa','marido','filho','filha','irmão','irmã')").run(id);
    const add = (relation, m) => db.prepare('INSERT INTO character_relatives (character_id, relation, name, sex, age, status, occupation, note) VALUES (?,?,?,?,?,?,?,?)').run(id, relation, m.name, m.sex, m.age, m.status === 'vivo' ? 'vivo' : 'falecido', m.role || null, 'da família real');
    const dmGet = (x) => (x ? db.prepare('SELECT * FROM dynasty_members WHERE id = ?').get(x) : null);
    const f = dmGet(dm.father_id), mo = dmGet(dm.mother_id), sp = dmGet(dm.spouse_id);
    if (f) add('pai', f); if (mo) add('mãe', mo); if (sp) add(sp.sex === 'F' ? 'esposa' : 'marido', sp);
    for (const ch of db.prepare('SELECT * FROM dynasty_members WHERE kingdom_id = ? AND (father_id = ? OR mother_id = ?)').all(kid, dm.id, dm.id)) add(ch.sex === 'F' ? 'filha' : 'filho', ch);
    const sibs = db.prepare('SELECT * FROM dynasty_members WHERE kingdom_id = ? AND id != ? AND ((father_id IS NOT NULL AND father_id = ?) OR (mother_id IS NOT NULL AND mother_id = ?))').all(kid, dm.id, dm.father_id, dm.mother_id);
    for (const sb of sibs) add(sb.sex === 'F' ? 'irmã' : 'irmão', sb);
    db.prepare("UPDATE character_life SET marital = ? WHERE character_id = ?").run(sp && sp.status === 'vivo' ? 'casado' : 'solteiro', id);
  }
  if (cur) {
    db.prepare("UPDATE characters SET status = ? WHERE id = ?").run(reason === 'morte' ? 'falecido' : 'emigrou', cur.id);
    db.prepare('UPDATE character_life SET heir_id = ?, died_day = ?, death_cause = ? WHERE character_id = ?').run(id, reason === 'morte' ? day : null, reason === 'morte' ? 'velhice ou doença' : null, cur.id);
    hist(cur.id, day, reason === 'morte' ? '⚰️' : reason === 'golpe' ? '⚔️' : '🗳️', reason === 'morte' ? `Faleceu como governante aos ${cur.age} anos.` : reason === 'golpe' ? 'Foi deposto num golpe de estado.' : 'Deixou o governo após uma eleição.');
    db.prepare('UPDATE character_life SET predecessor_id = ? WHERE character_id = ?').run(cur.id, id);
  }
  hist(id, day, '👑', cur ? `Assumiu o governo, sucedendo ${cur.name} (${reason === 'morte' ? 'herança' : reason === 'golpe' ? 'golpe' : reason === 'eleicao' ? 'eleição' : 'nomeação'}).` : 'Assumiu o governo do reino.');
  if (notifications) notifications.push({ icon: '👑', category: 'info', message: `${k.ruler_name} agora também figura entre os personagens do reino como Governante${fromHeir ? ' (herdeiro de ' + cur.name + ')' : ''}.` });
  return id;
}

// ------------------------------------------------------------------
// Tick (a cada 10 dias, chamado por lifeEngine.advanceDay)
// ------------------------------------------------------------------
function tick(kid, day, notifications) {
  try { syncRuler(kid, day, notifications); } catch (e) { console.error('syncRuler', e.message); }
  try { runConspiracies(kid, day, notifications); agentsTick(kid, day, notifications); } catch (e) { console.error('conspiracies', e.message); }
  fillVacancies(kid, day, notifications);
  for (const c of db.prepare("SELECT * FROM characters WHERE kingdom_id = ? AND status = 'ativo'").all(kid)) {
    ensureSecret(c.id);
    const l = db.prepare('SELECT * FROM character_life WHERE character_id = ?').get(c.id); if (!l) continue;
    const traits = JSON.parse(l.traits_json || '[]');
    if (c.role !== 'Governante' && rnd() < deathChance(c, l, traits)) { die(kid, c, l, day, l.health < 40 ? 'doença' : (c.age >= 65 ? 'velhice' : 'enfermidade súbita'), notifications); continue; }
    runSecrets(kid, c, l, day, notifications);
  }
}
function vacancies(kid) { return db.prepare("SELECT role, former_name, since_day, fill_day FROM character_vacancies WHERE kingdom_id = ? AND status = 'vaga'").all(kid); }

module.exports = { networkPower, networkView, networkAct, conspiracyMarkers, conspiracyView, conspiracyAct, onSecretKnown, membership, syncRuler, ensureSecret, secretView, secretAct, tick, vacancies, die, findHeir };
