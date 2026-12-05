require('../database/dev');
// game/diplomacyEngine.js
// Motor de diplomacia: relacoes multidimensionais com cada reino de IA
// (confianca/respeito/medo), diplomatas, embaixadas, tratados (incluindo
// alianca bilateral e guerra/paz), negociacoes com sorteio, presentes,
// eventos, conselho internacional e titulos. Usa require preguicoso dos
// outros motores para evitar dependencia circular.

const db = require('../database/db');
const D = require('./diplomacyCatalog');
const Characters = require('./charactersCatalog');

const E = () => require('./gameEngine');
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const rnd = Math.random;
const pick = (a) => a[Math.floor(rnd() * a.length)];
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));

function hist(kingdomId, day, icon, title) {
  db.prepare('INSERT INTO history_events (kingdom_id, year, icon, title, category) VALUES (?, ?, ?, ?, ?)')
    .run(kingdomId, E().getYear(day), icon, title, 'diplomacia');
}
const notif = (list, icon, category, message) => list.push({ icon, category, message });
const kingdomDay = (kingdomId) => db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kingdomId).current_day;
const aiRow = (id) => db.prepare('SELECT * FROM ai_kingdoms WHERE id = ?').get(id);
const allAi = () => db.prepare('SELECT * FROM ai_kingdoms').all();

function ensureState(kingdomId) {
  if (!db.prepare('SELECT 1 FROM diplomacy_state WHERE kingdom_id = ?').get(kingdomId)) {
    db.prepare('INSERT INTO diplomacy_state (kingdom_id) VALUES (?)').run(kingdomId);
    const day = kingdomDay(kingdomId);
    createDiplomat(kingdomId, day, pick(Object.keys(D.DIPLOMAT_SPECIALTIES)), 'inicial');
  }
  for (const ai of allAi()) ensureRelation(kingdomId, ai.id);
}
function ensureRelation(kingdomId, aiKingdomId) {
  if (!db.prepare('SELECT 1 FROM diplomacy_relations WHERE kingdom_id = ? AND ai_kingdom_id = ?').get(kingdomId, aiKingdomId)) {
    db.prepare('INSERT INTO diplomacy_relations (kingdom_id, ai_kingdom_id, trust, respect, fear) VALUES (?,?,?,?,?)')
      .run(kingdomId, aiKingdomId, ri(40, 60), ri(30, 50), ri(10, 30));
  }
  return db.prepare('SELECT * FROM diplomacy_relations WHERE kingdom_id = ? AND ai_kingdom_id = ?').get(kingdomId, aiKingdomId);
}
function stanceOf(trust, atWar) {
  if (atWar) return { key: 'guerra', name: 'Em Guerra', icon: '⚔️' };
  return D.STANCES.find(s => trust < s.max) || D.STANCES[D.STANCES.length - 1];
}

function createDiplomat(kingdomId, day, specialty, origin) {
  const spec = D.DIPLOMAT_SPECIALTIES[specialty];
  const c = Characters.generateCitizen();
  const skill = ri(30, 70);
  const character = db.prepare(`INSERT INTO characters (kingdom_id, name, role, icon, age, sex, personality, attributes_json, bio, wealth, influence, status, birthplace, loyalty, reputation)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(kingdomId, c.name, spec.name, spec.icon, ri(25, 60), c.sex, c.personality, JSON.stringify(c.attributes),
    `${c.name} representa o reino nas cortes estrangeiras como ${spec.name.toLowerCase()}.`, ri(30, 250), ri(5, 25), 'ativo', c.birthplace, ri(45, 85), ri(30, 65));
  const cid = character.lastInsertRowid;
  const m = db.prepare('INSERT INTO diplomats (kingdom_id, character_id, name, age, sex, specialty, skill, joined_day) VALUES (?,?,?,?,?,?,?,?)')
    .run(kingdomId, cid, c.name, ri(25, 60), c.sex, specialty, skill, day);
  db.prepare('INSERT INTO character_history (character_id, day, icon, title) VALUES (?, ?, ?, ?)').run(cid, day, spec.icon, `Entrou para o reino como ${spec.name.toLowerCase()} (${origin}).`);
  return { id: m.lastInsertRowid, name: c.name };
}
function maxDiplomats(kingdomId) {
  const n = E().getActiveWithStats(kingdomId).filter(b => ['prefeitura', 'salao_conselho', 'castelo_administrativo', 'ministerio'].includes(b.def.key)).length;
  const embassies = db.prepare('SELECT COUNT(*) c FROM diplomacy_relations WHERE kingdom_id = ? AND embassy_level > 0').get(kingdomId).c;
  return 2 + n + embassies;
}
function hireDiplomat(kingdomId, specialty) {
  ensureState(kingdomId);
  if (!D.DIPLOMAT_SPECIALTIES[specialty]) throw new Error('Especialidade inválida.');
  const n = db.prepare("SELECT COUNT(*) c FROM diplomats WHERE kingdom_id = ? AND status IN ('ativo','designado')").get(kingdomId).c;
  if (n >= maxDiplomats(kingdomId)) throw new Error(`Limite de ${maxDiplomats(kingdomId)} diplomatas. Construa prefeituras/ministérios ou embaixadas para ter mais.`);
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  if (gold < 140) throw new Error('Contratar um diplomata custa 140 de ouro.');
  db.prepare('UPDATE resources SET gold = gold - 140 WHERE kingdom_id = ?').run(kingdomId);
  const r = createDiplomat(kingdomId, kingdomDay(kingdomId), specialty, 'contratado');
  return { message: `${r.name} agora serve o reino como diplomata (também na aba Personagens).` };
}
function diplomatBonus(diplomatId, kind) {
  if (!diplomatId) return 0;
  const m = db.prepare('SELECT * FROM diplomats WHERE id = ?').get(diplomatId);
  if (!m) return 0;
  const spec = D.DIPLOMAT_SPECIALTIES[m.specialty];
  return spec.bonus === kind ? m.skill * 0.01 : m.skill * 0.003;
}

function treatyMods(kingdomId, aiKingdomId) {
  const rows = db.prepare("SELECT * FROM treaties WHERE kingdom_id = ? AND ai_kingdom_id = ? AND status = 'ativo'").all(kingdomId, aiKingdomId);
  const m = { tariffDelta: 0, aggressionMult: 1, stabilityShield: 0, knowledgePct: 0, happiness: 0, travelSafety: 0, hasAlliance: false, hasNonAggression: false };
  for (const r of rows) {
    const def = D.TREATY_TYPES[r.type];
    if (!def) continue;
    for (const [k, v] of Object.entries(def.effects)) {
      if (k === 'aggressionMult') m.aggressionMult = Math.min(m.aggressionMult, v);
      else m[k] = (m[k] || 0) + v;
    }
    if (r.type === 'alianca') m.hasAlliance = true;
    if (r.type === 'nao_agressao') m.hasNonAggression = true;
  }
  return m;
}
function getModifiers(kingdomId) {
  ensureState(kingdomId);
  let stabilityShield = 0; let happiness = 0; let knowledgePct = 0;
  for (const ai of allAi()) {
    const mods = treatyMods(kingdomId, ai.id);
    stabilityShield = Math.max(stabilityShield, mods.stabilityShield);
    happiness += mods.happiness; knowledgePct += mods.knowledgePct;
  }
  const orgMods = organizationModifiers(kingdomId);
  stabilityShield = Math.max(stabilityShield, orgMods.stabilityShield || 0);
  happiness += orgMods.happiness || 0; knowledgePct += orgMods.knowledgePct || 0;
  const st = db.prepare('SELECT influence FROM diplomacy_state WHERE kingdom_id = ?').get(kingdomId);
  return { stabilityShield, happiness, knowledgePct, goldPct: Math.min(2, (st ? st.influence : 0) * 0.015) };
}
function tradeTariffDelta(kingdomId, aiKingdomId) {
  return treatyMods(kingdomId, aiKingdomId).tariffDelta + (sanctionModifiers(kingdomId, aiKingdomId).tariffDelta || 0) + (organizationModifiers(kingdomId).tariffDelta || 0)
    + (() => { try { return require('./infraEngine').tariffDelta(kingdomId, aiKingdomId); } catch (_e) { __kotDev(_e); return 0; } })();
}
function isAtWar(kingdomId, aiKingdomId) {
  const r = db.prepare('SELECT at_war FROM diplomacy_relations WHERE kingdom_id = ? AND ai_kingdom_id = ?').get(kingdomId, aiKingdomId);
  return !!(r && r.at_war);
}

function buildEmbassy(kingdomId, aiKingdomId, diplomatId) {
  ensureState(kingdomId);
  const ai = aiRow(aiKingdomId); if (!ai) throw new Error('Reino não encontrado.');
  const rel = ensureRelation(kingdomId, aiKingdomId);
  const nextLevel = rel.embassy_level + 1;
  const def = D.EMBASSY_LEVELS.find(l => l.level === nextLevel);
  if (!def) throw new Error('Sua embaixada já está no nível máximo.');
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  if (gold < def.cost) throw new Error(`Custo: ${def.cost} de ouro.`);
  let diplomat = null;
  if (diplomatId) { diplomat = db.prepare("SELECT * FROM diplomats WHERE id = ? AND kingdom_id = ? AND status = 'ativo'").get(diplomatId, kingdomId); if (!diplomat) throw new Error('Diplomata indisponível.'); }
  db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(def.cost, kingdomId);
  db.prepare('UPDATE diplomacy_relations SET embassy_level = ?, embassy_diplomat_id = ? WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(nextLevel, diplomat ? diplomat.id : rel.embassy_diplomat_id, kingdomId, aiKingdomId);
  if (diplomat) db.prepare("UPDATE diplomats SET status = 'designado' WHERE id = ?").run(diplomat.id);
  db.prepare('UPDATE diplomacy_state SET embassies_built = embassies_built + 1 WHERE kingdom_id = ?').run(kingdomId);
  const day = kingdomDay(kingdomId);
  hist(kingdomId, day, def.icon, `${def.name} estabelecida em ${ai.name}.`);
  return { message: `${def.name} estabelecida em ${ai.name}! Gera confiança automaticamente todo dia.` };
}

function sendGift(kingdomId, aiKingdomId, kind, amount) {
  ensureState(kingdomId);
  const ai = aiRow(aiKingdomId); if (!ai) throw new Error('Reino não encontrado.');
  const def = D.GIFT_TYPES[kind]; if (!def) throw new Error('Tipo de presente inválido.');
  const amt = Math.max(10, Math.round(Number(amount) || 0));
  const res = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kingdomId);
  const resKey = kind === 'ouro' ? 'gold' : 'food';
  if ((res[resKey] || 0) < amt) throw new Error(`Você não tem ${amt} disponível para o presente.`);
  db.prepare(`UPDATE resources SET ${resKey} = ${resKey} - ? WHERE kingdom_id = ?`).run(amt, kingdomId);
  const gain = def.trustGain(amt);
  adjustRelation(kingdomId, aiKingdomId, { trust: gain });
  db.prepare('UPDATE diplomacy_state SET gifts_sent = gifts_sent + 1 WHERE kingdom_id = ?').run(kingdomId);
  const day = kingdomDay(kingdomId);
  hist(kingdomId, day, def.icon, `${def.name} enviado a ${ai.name}.`);
  return { message: `Presente enviado a ${ai.name}: confiança +${Math.round(gain * 10) / 10}.` };
}

function adjustRelation(kingdomId, aiKingdomId, delta) {
  ensureRelation(kingdomId, aiKingdomId);
  const day = kingdomDay(kingdomId);
  db.prepare('UPDATE diplomacy_relations SET trust = MIN(100, MAX(0, trust + ?)), respect = MIN(100, MAX(0, respect + ?)), fear = MIN(100, MAX(0, fear + ?)), last_interaction_day = ? WHERE kingdom_id = ? AND ai_kingdom_id = ?')
    .run(delta.trust || 0, delta.respect || 0, delta.fear || 0, day, kingdomId, aiKingdomId);
  if (delta.trust) db.prepare('UPDATE ai_kingdoms SET relation = MIN(100, MAX(0, relation + ?)) WHERE id = ?').run(Math.round(delta.trust), aiKingdomId);
}

function signTreaty(kingdomId, aiKingdomId, type) {
  ensureState(kingdomId);
  const ai = aiRow(aiKingdomId); if (!ai) throw new Error('Reino não encontrado.');
  const def = D.TREATY_TYPES[type]; if (!def) throw new Error('Tipo de tratado inválido.');
  const rel = ensureRelation(kingdomId, aiKingdomId);
  if (def.onlyAtWar && !rel.at_war) throw new Error('Este tratado só se aplica durante uma guerra.');
  if (def.onlyAtWar && (type === 'paz' || type === 'cessar_fogo')) { const ref = require('./rivals').peaceRefusal(kingdomId, aiKingdomId); if (ref) throw new Error(ref.text); } // Etapa 60: rancor profundo recusa a paz
  if (!def.onlyAtWar) { const dl = require('./rivals').treatyTrustDelta(kingdomId, aiKingdomId); const need = Math.max(0, def.minTrust + dl.value); if (rel.trust < need) throw new Error(`Confiança insuficiente: é preciso pelo menos ${need}${dl.value ? ` (${def.minTrust} ${dl.value > 0 ? '+' : '−'} ${Math.abs(dl.value)}: ${dl.reason})` : ''} (atual: ${Math.round(rel.trust)}).`); }
  const active = db.prepare("SELECT 1 FROM treaties WHERE kingdom_id = ? AND ai_kingdom_id = ? AND type = ? AND status = 'ativo'").get(kingdomId, aiKingdomId, type);
  if (active) throw new Error('Este tratado já está em vigor.');
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  if (gold < def.cost) throw new Error(`Custo diplomático: ${def.cost} de ouro.`);
  const day = kingdomDay(kingdomId);
  db.transaction(() => {
    if (def.cost) db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(def.cost, kingdomId);
    db.prepare('INSERT INTO treaties (kingdom_id, ai_kingdom_id, type, started_day, deadline_day) VALUES (?,?,?,?,?)')
      .run(kingdomId, aiKingdomId, type, day, def.days ? day + def.days : null);
    if (type === 'paz') {
      db.prepare('UPDATE diplomacy_relations SET at_war = 0 WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(kingdomId, aiKingdomId);
      db.prepare('UPDATE diplomacy_state SET wars_ended = wars_ended + 1 WHERE kingdom_id = ?').run(kingdomId);
    }
    if (type === 'cessar_fogo') db.prepare('UPDATE diplomacy_relations SET at_war = 0 WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(kingdomId, aiKingdomId);
    db.prepare('UPDATE diplomacy_state SET treaties_signed = treaties_signed + 1 WHERE kingdom_id = ?').run(kingdomId);
  })();
  adjustRelation(kingdomId, aiKingdomId, { trust: type === 'alianca' ? 8 : 3, respect: 3 });
  hist(kingdomId, day, def.icon, `${def.name} assinado com ${ai.name}.`);
  return { message: `${def.name} assinado com ${ai.name}${def.days ? ` — válido por ${def.days} dias` : ''}.` };
}
function breakTreaty(kingdomId, id) {
  const t = db.prepare("SELECT * FROM treaties WHERE id = ? AND kingdom_id = ? AND status = 'ativo'").get(id, kingdomId);
  if (!t) throw new Error('Tratado não encontrado.');
  const ai = aiRow(t.ai_kingdom_id);
  const day = kingdomDay(kingdomId);
  db.prepare("UPDATE treaties SET status = 'quebrado', broken_day = ? WHERE id = ?").run(day, id);
  db.prepare('UPDATE diplomacy_state SET treaties_broken = treaties_broken + 1 WHERE kingdom_id = ?').run(kingdomId);
  adjustRelation(kingdomId, t.ai_kingdom_id, { trust: -20, respect: -10 });
  db.prepare('UPDATE politics SET reputation = MAX(0, reputation - 5) WHERE kingdom_id = ?').run(kingdomId);
  hist(kingdomId, day, '💥', `${D.TREATY_TYPES[t.type].name} com ${ai ? ai.name : '???'} foi quebrado.`);
  return { message: `Tratado quebrado. A confiança de ${ai ? ai.name : 'o reino'} despencou, e sua reputação caiu.` };
}

function declareWar(kingdomId, aiKingdomId) {
  ensureState(kingdomId);
  const ai = aiRow(aiKingdomId); if (!ai) throw new Error('Reino não encontrado.');
  const rel = ensureRelation(kingdomId, aiKingdomId);
  if (rel.at_war) throw new Error('Vocês já estão em guerra.');
  require('./govEngine').requireApproval(kingdomId, 'guerra', `a guerra contra ${ai.name}`);
  const day = kingdomDay(kingdomId);
  db.transaction(() => {
    db.prepare('UPDATE diplomacy_relations SET at_war = 1, war_started_day = ?, wars_count = wars_count + 1 WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(day, kingdomId, aiKingdomId);
    db.prepare("UPDATE treaties SET status = 'quebrado', broken_day = ? WHERE kingdom_id = ? AND ai_kingdom_id = ? AND status = 'ativo' AND type != 'cessar_fogo'").run(day, kingdomId, aiKingdomId);
    db.prepare('UPDATE diplomacy_state SET wars_declared = wars_declared + 1 WHERE kingdom_id = ?').run(kingdomId);
  })();
  adjustRelation(kingdomId, aiKingdomId, { trust: -30, fear: 15 });
  db.prepare('UPDATE kingdoms SET stability = MAX(0, stability - 8) WHERE id = ?').run(kingdomId);
  hist(kingdomId, day, '⚔️', `Guerra declarada contra ${ai.name}!`);
  return { message: `Guerra declarada contra ${ai.name}. Rotas e caravanas com este reino ficam bloqueadas, e há risco de incursões na fronteira. Proponha um Cessar-Fogo ou Paz quando quiser encerrar.` };
}

const NEGOTIATION_TYPES = {
  pedir_ouro: { label: 'Pedir ajuda em ouro', base: 25 },
  pedir_recursos: { label: 'Pedir recursos', base: 30 },
  oferecer_paz: { label: 'Oferecer paz (sem tratado formal)', base: 50 },
  pedir_tecnologia: { label: 'Pedir compartilhamento de conhecimento', base: 20 },
};
function negotiate(kingdomId, aiKingdomId, kind) {
  ensureState(kingdomId);
  const ai = aiRow(aiKingdomId); if (!ai) throw new Error('Reino não encontrado.');
  const type = NEGOTIATION_TYPES[kind]; if (!type) throw new Error('Tipo de negociação inválido.');
  const rel = ensureRelation(kingdomId, aiKingdomId);
  const mods = [{ label: 'Base', value: type.base }, { label: 'Confiança', value: Math.round((rel.trust - 50) * 0.5) }, { label: 'Respeito', value: Math.round((rel.respect - 50) * 0.2) }];
  if (rel.at_war) mods.push({ label: 'Em guerra', value: -25 });
  const chance = clamp(mods.reduce((s, m) => s + m.value, 0), 5, 90);
  const roll = Math.round(rnd() * 100);
  const day = kingdomDay(kingdomId);
  const good = roll < chance;
  let effectMsg = '';
  if (good) {
    if (kind === 'pedir_ouro') { const g = ri(60, 180); E().applyEffectToKingdom(kingdomId, { gold: g }); effectMsg = `+💰 ${g}`; }
    if (kind === 'pedir_recursos') { const r = pick(['wood', 'stone', 'iron', 'food']); const amt = ri(80, 200); E().applyEffectToKingdom(kingdomId, { [r]: amt }); effectMsg = `+${amt} ${r}`; }
    if (kind === 'pedir_tecnologia') { const kn = ri(15, 40); db.prepare('UPDATE tech_state SET knowledge = knowledge + ? WHERE kingdom_id = ?').run(kn, kingdomId); effectMsg = `+${kn} conhecimento`; }
    if (kind === 'oferecer_paz' && rel.at_war) { db.prepare('UPDATE diplomacy_relations SET at_war = 0 WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(kingdomId, aiKingdomId); effectMsg = 'guerra encerrada informalmente'; }
    adjustRelation(kingdomId, aiKingdomId, { trust: 2 });
    hist(kingdomId, day, '🤝', `Negociação bem-sucedida com ${ai.name} (${type.label}).`);
    return { message: `Negociação BEM-SUCEDIDA com ${ai.name} (sorteio ${roll} < ${Math.round(chance)}%)! ${effectMsg}`, chance: Math.round(chance), mods };
  }
  adjustRelation(kingdomId, aiKingdomId, { trust: -2 });
  return { message: `Negociação FRACASSOU (sorteio ${roll} ≥ ${Math.round(chance)}%). ${ai.name} recusou o pedido.`, chance: Math.round(chance), mods };
}

function resolveDemand(kingdomId, demandId, action) {
  const d = db.prepare("SELECT * FROM diplomacy_demands WHERE id = ? AND kingdom_id = ? AND status = 'pending'").get(demandId, kingdomId);
  if (!d) throw new Error('Não encontrada ou já resolvida.');
  const ai = aiRow(d.ai_kingdom_id);
  const def = D.DECISIONS.find(x => x.key === d.demand_key);
  const opt = def.options.find(x => x.key === action);
  if (!opt) throw new Error('Ação inválida.');
  const day = kingdomDay(kingdomId);
  if (opt.cost) {
    const res = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kingdomId);
    for (const [k, v] of Object.entries(opt.cost)) if ((res[k] || 0) < v) throw new Error(`Recursos insuficientes (${v} ${k}).`);
    E().applyEffectToKingdom(kingdomId, Object.fromEntries(Object.entries(opt.cost).map(([k, v]) => [k, -v])));
  }
  const roll = Math.round(rnd() * 100);
  const good = roll < opt.base;
  const eff = good ? opt.good : (opt.bad || {});
  adjustRelation(kingdomId, d.ai_kingdom_id, { trust: eff.trust || 0 });
  if (eff.influence) db.prepare('UPDATE diplomacy_state SET influence = influence + ? WHERE kingdom_id = ?').run(eff.influence, kingdomId);
  db.prepare("UPDATE diplomacy_demands SET status = 'resolved' WHERE id = ?").run(demandId);
  const text = good ? opt.goodText : (opt.badText || opt.goodText);
  hist(kingdomId, day, def.icon, `${def.title(ai.name)}: ${text}`);
  return { message: text };
}

function joinCouncil(kingdomId) {
  ensureState(kingdomId);
  const st = db.prepare('SELECT influence FROM diplomacy_state WHERE kingdom_id = ?').get(kingdomId);
  if (st.influence < 20) throw new Error('É preciso pelo menos 20 de influência diplomática para ser aceito no Conselho dos Reinos.');
  if (db.prepare('SELECT 1 FROM org_council WHERE kingdom_id = ?').get(kingdomId)) throw new Error('Seu reino já é membro.');
  const day = kingdomDay(kingdomId);
  db.prepare('INSERT INTO org_council (kingdom_id, joined_day) VALUES (?,?)').run(kingdomId, day);
  hist(kingdomId, day, '🏛️', 'O reino se juntou ao Conselho dos Reinos.');
  return { message: 'Seu reino agora é membro do Conselho dos Reinos! Isso soma prestígio ao longo do tempo.' };
}

// ------------------------------------------------------------------
// Etapa 23: sancoes internacionais
// ------------------------------------------------------------------
function imposeSanction(kingdomId, aiKingdomId, type) {
  ensureState(kingdomId);
  const def = D.SANCTION_TYPES[type];
  if (!def) throw new Error('Tipo de sanção inválido.');
  const ai = aiRow(aiKingdomId);
  if (!ai) throw new Error('Reino não encontrado.');
  if (db.prepare("SELECT 1 FROM diplomacy_sanctions WHERE kingdom_id = ? AND ai_kingdom_id = ? AND type = ? AND status = 'ativa'").get(kingdomId, aiKingdomId, type)) {
    throw new Error('Esta sanção já está ativa contra este reino.');
  }
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  if (gold < D.SANCTION_COST) throw new Error(`Impor uma sanção custa 💰 ${D.SANCTION_COST} (gastos diplomáticos e burocráticos).`);
  E().applyEffectToKingdom(kingdomId, { gold: -D.SANCTION_COST });
  const day = kingdomDay(kingdomId);
  db.prepare('INSERT INTO diplomacy_sanctions (kingdom_id, ai_kingdom_id, type, imposed_by, day) VALUES (?,?,?,?,?)').run(kingdomId, aiKingdomId, type, 'jogador', day);
  db.prepare('UPDATE diplomacy_state SET sanctions_imposed = sanctions_imposed + 1 WHERE kingdom_id = ?').run(kingdomId);
  adjustRelation(kingdomId, aiKingdomId, { trust: -8, respect: -3 });
  hist(kingdomId, day, def.icon, `${def.name} imposta contra ${ai.name}.`);
  return { message: `${def.icon} ${def.name} imposta contra ${ai.name}. Isso prejudica a confiança entre os reinos.` };
}
function liftSanction(kingdomId, sanctionId) {
  const s = db.prepare("SELECT * FROM diplomacy_sanctions WHERE id = ? AND kingdom_id = ? AND status = 'ativa'").get(sanctionId, kingdomId);
  if (!s) throw new Error('Sanção não encontrada.');
  db.prepare("UPDATE diplomacy_sanctions SET status = 'suspensa' WHERE id = ?").run(sanctionId);
  adjustRelation(kingdomId, s.ai_kingdom_id, { trust: 4 });
  return { message: 'Sanção suspensa — a relação pode começar a se recuperar.' };
}
function sanctionModifiers(kingdomId, aiKingdomId) {
  const rows = db.prepare("SELECT type FROM diplomacy_sanctions WHERE kingdom_id = ? AND ai_kingdom_id = ? AND status = 'ativa' AND imposed_by = 'jogador'").all(kingdomId, aiKingdomId);
  const incoming = db.prepare("SELECT type FROM diplomacy_sanctions WHERE kingdom_id = ? AND ai_kingdom_id = ? AND status = 'ativa' AND imposed_by = 'ia'").all(kingdomId, aiKingdomId);
  const mods = {};
  for (const r of [...rows, ...incoming]) {
    const def = D.SANCTION_TYPES[r.type];
    for (const [k, v] of Object.entries(def.effect)) mods[k] = (mods[k] || 0) + v;
  }
  return mods;
}

// ------------------------------------------------------------------
// Etapa 23: casamento diplomatico
// ------------------------------------------------------------------
function requestMarriage(kingdomId, aiKingdomId) {
  ensureState(kingdomId);
  const ai = aiRow(aiKingdomId);
  if (!ai) throw new Error('Reino não encontrado.');
  const rel = ensureRelation(kingdomId, aiKingdomId);
  if (rel.trust < D.MARRIAGE_MIN_TRUST) throw new Error(`É preciso ao menos ${D.MARRIAGE_MIN_TRUST} de confiança para propor um casamento diplomático (atual: ${Math.round(rel.trust)}).`);
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  if (gold < D.MARRIAGE_COST) throw new Error(`Um casamento diplomático custa 💰 ${D.MARRIAGE_COST} em dote e cerimônia.`);
  const chance = clamp(40 + (rel.trust - D.MARRIAGE_MIN_TRUST) * 1.2, 20, 90);
  const roll = ri(1, 100);
  const day = kingdomDay(kingdomId);
  if (roll > chance) {
    hist(kingdomId, day, '💔', `A proposta de casamento diplomático com ${ai.name} foi recusada.`);
    return { message: `💔 Proposta recusada (sorteio ${roll} > ${Math.round(chance)}%). Tente melhorar a confiança antes de propor de novo.` };
  }
  E().applyEffectToKingdom(kingdomId, { gold: -D.MARRIAGE_COST });
  db.prepare('INSERT INTO diplomacy_marriages (kingdom_id, ai_kingdom_id, day) VALUES (?,?,?)').run(kingdomId, aiKingdomId, day);
  db.prepare('UPDATE diplomacy_state SET marriages_made = marriages_made + 1 WHERE kingdom_id = ?').run(kingdomId);
  adjustRelation(kingdomId, aiKingdomId, { trust: 15, respect: 8, fear: -5 });
  hist(kingdomId, day, '💍', `Um casamento diplomático uniu a corte real à de ${ai.name}.`);
  return { message: `💍 Casamento diplomático concluído (sorteio ${roll} ≤ ${Math.round(chance)}%)! A relação com ${ai.name} melhorou bastante.` };
}

// ------------------------------------------------------------------
// Etapa 23: ajuda internacional (pedir e enviar)
// ------------------------------------------------------------------
function requestAid(kingdomId, aiKingdomId, aidType, tier) {
  ensureState(kingdomId);
  const def = D.AID_TYPES[aidType];
  if (!def) throw new Error('Tipo de ajuda inválido.');
  const ai = aiRow(aiKingdomId);
  if (!ai) throw new Error('Reino não encontrado.');
  const rel = ensureRelation(kingdomId, aiKingdomId);
  const t = clamp(Number(tier) || 0, 0, def.amounts.length - 1);
  const amount = def.amounts[t];
  const chance = clamp(rel.trust - 10, 10, 85);
  const roll = ri(1, 100);
  const day = kingdomDay(kingdomId);
  if (roll > chance) {
    hist(kingdomId, day, '❌', `${ai.name} recusou o pedido de ajuda (${def.name}).`);
    return { message: `❌ ${ai.name} recusou o pedido (sorteio ${roll} > ${Math.round(chance)}%). Relações fracas dificultam pedidos de ajuda.` };
  }
  if (aidType === 'tropas') db.prepare('UPDATE army_units SET quantity = quantity + 20 WHERE kingdom_id = ? AND unit_key = ?').run(kingdomId, 'soldado');
  else if (aidType === 'medicos') E().applyEffectToKingdom(kingdomId, { happiness: 3 });
  else E().applyEffectToKingdom(kingdomId, { [aidType === 'ouro' ? 'gold' : 'food']: amount });
  db.prepare('INSERT INTO diplomacy_aid_log (kingdom_id, ai_kingdom_id, direction, aid_type, amount, day) VALUES (?,?,?,?,?,?)').run(kingdomId, aiKingdomId, 'recebida', aidType, amount, day);
  db.prepare('UPDATE diplomacy_state SET aid_received = aid_received + 1 WHERE kingdom_id = ?').run(kingdomId);
  adjustRelation(kingdomId, aiKingdomId, { trust: -2 }); // pedir ajuda custa um pouco de orgulho/dependencia
  hist(kingdomId, day, def.icon, `${ai.name} enviou ajuda: ${def.name}.`);
  return { message: `${def.icon} Ajuda concedida (sorteio ${roll} ≤ ${Math.round(chance)}%)! ${ai.name} enviou ${def.name.toLowerCase()}.` };
}
function sendAid(kingdomId, aiKingdomId, aidType, tier) {
  ensureState(kingdomId);
  const def = D.AID_TYPES[aidType];
  if (!def) throw new Error('Tipo de ajuda inválido.');
  const ai = aiRow(aiKingdomId);
  if (!ai) throw new Error('Reino não encontrado.');
  const t = clamp(Number(tier) || 0, 0, def.amounts.length - 1);
  const amount = def.amounts[t];
  const day = kingdomDay(kingdomId);
  if (aidType === 'tropas') {
    const avail = db.prepare("SELECT quantity FROM army_units WHERE kingdom_id = ? AND unit_key = 'soldado'").get(kingdomId);
    if (!avail || avail.quantity < 20) throw new Error('Você precisa de ao menos 20 soldados para enviar como apoio.');
    db.prepare("UPDATE army_units SET quantity = quantity - 20 WHERE kingdom_id = ? AND unit_key = 'soldado'").run(kingdomId);
  } else if (aidType === 'medicos') {
    const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
    if (gold < 150) throw new Error('Enviar médicos custa 💰 150.');
    E().applyEffectToKingdom(kingdomId, { gold: -150 });
  } else {
    const resKey = aidType === 'ouro' ? 'gold' : 'food';
    const have = db.prepare(`SELECT ${resKey} v FROM resources WHERE kingdom_id = ?`).get(kingdomId).v;
    if (have < amount) throw new Error(`Você não tem ${amount} de ${def.name.toLowerCase()} para enviar.`);
    E().applyEffectToKingdom(kingdomId, { [resKey]: -amount });
  }
  db.prepare('INSERT INTO diplomacy_aid_log (kingdom_id, ai_kingdom_id, direction, aid_type, amount, day) VALUES (?,?,?,?,?,?)').run(kingdomId, aiKingdomId, 'enviada', aidType, amount, day);
  db.prepare('UPDATE diplomacy_state SET aid_sent = aid_sent + 1 WHERE kingdom_id = ?').run(kingdomId);
  adjustRelation(kingdomId, aiKingdomId, { trust: 6, respect: 3 });
  hist(kingdomId, day, def.icon, `Ajuda enviada a ${ai.name}: ${def.name}.`);
  return { message: `${def.icon} Ajuda enviada a ${ai.name}! A relação melhorou.` };
}

// ------------------------------------------------------------------
// Etapa 23: espionagem diplomatica dedicada
// ------------------------------------------------------------------
function diplomaticSpy(kingdomId, aiKingdomId, missionKey) {
  ensureState(kingdomId);
  const mission = D.DIPLOMATIC_SPY_MISSIONS[missionKey];
  if (!mission) throw new Error('Missão inválida.');
  const ai = aiRow(aiKingdomId);
  if (!ai) throw new Error('Reino não encontrado.');
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  if (gold < mission.cost) throw new Error(`Custo da missão: 💰 ${mission.cost}.`);
  E().applyEffectToKingdom(kingdomId, { gold: -mission.cost });
  const day = kingdomDay(kingdomId);
  const roll = ri(1, 100), chance = 55;
  if (roll > chance) {
    const discovered = rnd() < 0.4;
    if (discovered) { adjustRelation(kingdomId, aiKingdomId, { trust: -10, fear: 5 }); hist(kingdomId, day, '🚨', `Espiões foram descobertos espionando ${ai.name}!`); return { message: `🚨 Missão FRACASSADA e os espiões foram DESCOBERTOS (sorteio ${roll} > ${chance}%). A relação com ${ai.name} piorou.` }; }
    return { message: `${mission.icon} Missão fracassada (sorteio ${roll} > ${chance}%), mas os agentes não foram identificados.` };
  }
  if (missionKey === 'descobrir_tratados') {
    const treaties = db.prepare("SELECT type FROM treaties WHERE ai_kingdom_id = ? AND status = 'ativo' AND kingdom_id != ?").all(aiKingdomId, kingdomId);
    return { message: `${mission.icon} Sucesso! ${ai.name} possui ${treaties.length} tratado(s) ativo(s) com outros reinos (detalhes não simulados por reino).` };
  }
  if (missionKey === 'sabotar_negociacao') {
    adjustRelation(kingdomId, aiKingdomId, { respect: -4 });
    hist(kingdomId, day, mission.icon, `Negociações de ${ai.name} com outros reinos foram sabotadas.`);
    return { message: `${mission.icon} Sabotagem bem-sucedida (sorteio ${roll} ≤ ${chance}%)! A reputação de ${ai.name} com outros reinos foi abalada.` };
  }
  if (missionKey === 'roubar_documentos') {
    const gain = ri(40, 120);
    E().applyEffectToKingdom(kingdomId, { gold: gain });
    return { message: `${mission.icon} Documentos roubados e vendidos por 💰 ${gain}!` };
  }
  return { message: 'Missão concluída.' };
}

// ------------------------------------------------------------------
// Etapa 23: disputas de fronteira
// ------------------------------------------------------------------
function runBorderDisputes(kingdomId, day, notifications) {
  const myTiles = db.prepare('SELECT id, row, col FROM territories WHERE owner_kingdom_id = ?').all(kingdomId);
  if (!myTiles.length) return;
  for (const t of myTiles) {
    const neighborAi = db.prepare('SELECT owner_ai_kingdom_id FROM territories WHERE owner_ai_kingdom_id IS NOT NULL AND ABS(row - ?) <= 1 AND ABS(col - ?) <= 1 LIMIT 1').get(t.row, t.col);
    if (!neighborAi) continue;
    const aiId = neighborAi.owner_ai_kingdom_id;
    const hasFronteira = db.prepare("SELECT 1 FROM treaties WHERE kingdom_id = ? AND ai_kingdom_id = ? AND type = 'fronteira' AND status = 'ativo'").get(kingdomId, aiId);
    const mult = hasFronteira ? 0.3 : 1;
    if (db.prepare("SELECT 1 FROM border_disputes WHERE kingdom_id = ? AND ai_kingdom_id = ? AND status = 'pendente'").get(kingdomId, aiId)) continue;
    if (rnd() < D.BORDER_DISPUTE_CHANCE * mult) {
      const ai = aiRow(aiId);
      db.prepare('INSERT INTO border_disputes (kingdom_id, ai_kingdom_id, territory_id, day) VALUES (?,?,?,?)').run(kingdomId, aiId, t.id, day);
      const text = `Uma disputa de fronteira surgiu com ${ai.name} perto de (${t.row + 1},${t.col + 1}).`;
      hist(kingdomId, day, '🗺️', text); notifications.push({ icon: '🗺️', category: 'warning', message: text });
      break; // uma disputa por dia e suficiente
    }
  }
}
function resolveBorderDispute(kingdomId, disputeId, action) {
  const dispute = db.prepare("SELECT * FROM border_disputes WHERE id = ? AND kingdom_id = ? AND status = 'pendente'").get(disputeId, kingdomId);
  if (!dispute) throw new Error('Disputa não encontrada.');
  const ai = aiRow(dispute.ai_kingdom_id);
  const day = kingdomDay(kingdomId);
  if (action === 'negociar') {
    const rel = ensureRelation(kingdomId, dispute.ai_kingdom_id);
    const chance = clamp(40 + (rel.trust - 50) * 0.6, 15, 85);
    const roll = ri(1, 100);
    db.prepare("UPDATE border_disputes SET status = 'resolvida' WHERE id = ?").run(disputeId);
    db.prepare('UPDATE diplomacy_state SET disputes_resolved = disputes_resolved + 1 WHERE kingdom_id = ?').run(kingdomId);
    if (roll <= chance) {
      adjustRelation(kingdomId, dispute.ai_kingdom_id, { trust: 4 });
      hist(kingdomId, day, '🤝', `A disputa de fronteira com ${ai.name} foi resolvida pacificamente.`);
      return { message: `🤝 Disputa resolvida por negociação (sorteio ${roll} ≤ ${Math.round(chance)}%)!` };
    }
    adjustRelation(kingdomId, dispute.ai_kingdom_id, { trust: -5, respect: -2 });
    return { message: `❌ A negociação fracassou (sorteio ${roll} > ${Math.round(chance)}%). A relação piorou levemente.` };
  }
  if (action === 'ignorar') {
    db.prepare("UPDATE border_disputes SET status = 'ignorada' WHERE id = ?").run(disputeId);
    adjustRelation(kingdomId, dispute.ai_kingdom_id, { trust: -2, fear: 1 });
    return { message: 'Disputa ignorada — a tensão na fronteira permanece.' };
  }
  throw new Error('Ação inválida.');
}

// ------------------------------------------------------------------
// Etapa 24: organizacoes internacionais multiplas e votaveis, com peso
// de voto proporcional (influencia + exercito + populacao)
// ------------------------------------------------------------------
function orgMemberWeight(kingdomId) {
  const st = db.prepare('SELECT influence FROM diplomacy_state WHERE kingdom_id = ?').get(kingdomId);
  const army = db.prepare('SELECT COALESCE(SUM(quantity),0) s FROM army_units WHERE kingdom_id = ?').get(kingdomId).s;
  const pop = db.prepare('SELECT total FROM population WHERE kingdom_id = ?').get(kingdomId);
  return Math.round((10 + (st ? st.influence : 0) * 0.5 + army * 0.05 + (pop ? pop.total : 0) / 500) * 10) / 10;
}
function aiOrgWeight(ai) {
  const territories = db.prepare('SELECT COUNT(*) c FROM territories WHERE owner_ai_kingdom_id = ?').get(ai.id).c;
  return Math.round((10 + (ai.tech_level || 10) * 0.5 + territories * 0.3) * 10) / 10;
}
function joinOrganization(kingdomId, orgKey) {
  ensureState(kingdomId);
  const def = D.ORGANIZATIONS[orgKey];
  if (!def) throw new Error('Organização inválida.');
  if (db.prepare('SELECT 1 FROM org_memberships WHERE kingdom_id = ? AND org_key = ?').get(kingdomId, orgKey)) throw new Error('Seu reino já é membro.');
  const st = db.prepare('SELECT influence FROM diplomacy_state WHERE kingdom_id = ?').get(kingdomId);
  if (st.influence < def.minInfluence) throw new Error(`É preciso pelo menos ${def.minInfluence} de influência diplomática para ingressar em ${def.name}.`);
  const day = kingdomDay(kingdomId);
  db.prepare('INSERT INTO org_memberships (kingdom_id, org_key, joined_day) VALUES (?,?,?)').run(kingdomId, orgKey, day);
  hist(kingdomId, day, def.icon, `O reino se juntou à ${def.name}.`);
  return { message: `${def.icon} Seu reino agora é membro da ${def.name}!` };
}
function leaveOrganization(kingdomId, orgKey) {
  if (!db.prepare('SELECT 1 FROM org_memberships WHERE kingdom_id = ? AND org_key = ?').get(kingdomId, orgKey)) throw new Error('Seu reino não é membro desta organização.');
  db.prepare('DELETE FROM org_memberships WHERE kingdom_id = ? AND org_key = ?').run(kingdomId, orgKey);
  return { message: 'Seu reino deixou a organização.' };
}
function organizationModifiers(kingdomId) {
  const m = {};
  for (const row of db.prepare('SELECT org_key FROM org_memberships WHERE kingdom_id = ?').all(kingdomId)) {
    const def = D.ORGANIZATIONS[row.org_key];
    if (!def) continue;
    for (const [k, v] of Object.entries(def.effect)) m[k] = (m[k] || 0) + v;
  }
  return m;
}
function proposeResolution(kingdomId, orgKey, templateKey, targetAiId) {
  ensureState(kingdomId);
  const orgDef = D.ORGANIZATIONS[orgKey];
  if (!orgDef) throw new Error('Organização inválida.');
  if (!db.prepare('SELECT 1 FROM org_memberships WHERE kingdom_id = ? AND org_key = ?').get(kingdomId, orgKey)) throw new Error('Você precisa ser membro para propor uma resolução.');
  const tplDef = D.RESOLUTION_TEMPLATES[templateKey];
  if (!tplDef) throw new Error('Tipo de resolução inválido.');
  if (tplDef.needsTarget && !targetAiId) throw new Error('Esta resolução exige um reino-alvo.');
  if (db.prepare("SELECT COUNT(*) c FROM org_resolutions WHERE kingdom_id = ? AND org_key = ? AND status = 'votando'").get(kingdomId, orgKey).c >= 2) {
    throw new Error('Já existem resoluções demais em votação nesta organização (máximo 2 simultâneas).');
  }
  if (tplDef.cost) {
    const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
    if (gold < tplDef.cost) throw new Error(`Propor esta resolução custa 💰 ${tplDef.cost}.`);
    E().applyEffectToKingdom(kingdomId, { gold: -tplDef.cost });
  }
  const day = kingdomDay(kingdomId);
  const r = db.prepare('INSERT INTO org_resolutions (kingdom_id, org_key, template_key, target_ai_id, day, deadline_day) VALUES (?,?,?,?,?,?)')
    .run(kingdomId, orgKey, templateKey, targetAiId || null, day, day + D.RESOLUTION_VOTE_DAYS);
  db.prepare('UPDATE diplomacy_state SET resolutions_proposed = resolutions_proposed + 1 WHERE kingdom_id = ?').run(kingdomId);
  hist(kingdomId, day, tplDef.icon, `Resolução proposta na ${orgDef.name}: ${tplDef.name}.`);
  return { message: `${tplDef.icon} Resolução proposta! A votação dura ${D.RESOLUTION_VOTE_DAYS} dias.`, id: r.lastInsertRowid };
}
function voteResolution(kingdomId, resolutionId, choice) {
  const res = db.prepare("SELECT * FROM org_resolutions WHERE id = ? AND kingdom_id = ? AND status = 'votando'").get(resolutionId, kingdomId);
  if (!res) throw new Error('Resolução não encontrada ou já encerrada.');
  if (res.player_vote) throw new Error('Você já votou nesta resolução.');
  if (!['sim', 'nao'].includes(choice)) throw new Error('Voto inválido.');
  db.prepare('UPDATE org_resolutions SET player_vote = ? WHERE id = ?').run(choice, resolutionId);
  return { message: `Voto registrado: ${choice === 'sim' ? 'A FAVOR' : 'CONTRA'}.` };
}
function runOrgResolutions(kingdomId, day, notifications) {
  for (const res of db.prepare("SELECT * FROM org_resolutions WHERE kingdom_id = ? AND status = 'votando' AND deadline_day <= ?").all(kingdomId, day)) {
    const orgDef = D.ORGANIZATIONS[res.org_key];
    const tplDef = D.RESOLUTION_TEMPLATES[res.template_key];
    const target = res.target_ai_id ? aiRow(res.target_ai_id) : null;
    let yesWeight = 0, noWeight = 0;
    const playerW = orgMemberWeight(kingdomId);
    if (res.player_vote === 'sim') yesWeight += playerW; else if (res.player_vote === 'nao') noWeight += playerW;
    for (const ai of require('./diplomacyExtra').votingAis(res.org_key, allAi())) { // Etapa 116: só as IAs que são membros votam
      const w = aiOrgWeight(ai);
      let yesChance = 0.5;
      if (target && ai.id === target.id) yesChance = 0.02; // quase nunca vota contra si mesmo
      else if (res.template_key === 'fundo_ajuda') yesChance = 0.7;
      else if (res.template_key === 'admitir_membro') yesChance = 0.55;
      if (rnd() < yesChance) yesWeight += w; else noWeight += w;
    }
    const passed = yesWeight > noWeight;
    db.prepare('UPDATE org_resolutions SET status = ?, yes_weight = ?, no_weight = ? WHERE id = ?')
      .run(passed ? 'aprovada' : 'rejeitada', Math.round(yesWeight * 10) / 10, Math.round(noWeight * 10) / 10, res.id);
    if (passed) {
      db.prepare('UPDATE diplomacy_state SET resolutions_passed = resolutions_passed + 1 WHERE kingdom_id = ?').run(kingdomId);
      if (res.template_key === 'sancao_coletiva' && target) {
        try { imposeSanction(kingdomId, target.id, 'embargo_comercial'); } catch (_e) { __kotDev(_e); /* ja sancionado ou sem ouro: tudo bem, a resolucao ainda passou */ }
      } else if (res.template_key === 'fundo_ajuda') {
        E().applyEffectToKingdom(kingdomId, { gold: 150 }); // retorno do fundo ao reino (simplificado)
      } else if (res.template_key === 'condenar_agressao' && target) {
        adjustRelation(kingdomId, target.id, { respect: -3 });
      }
    }
    const text = `Resolução "${tplDef.name}" na ${orgDef.name} foi ${passed ? 'APROVADA' : 'REJEITADA'} (${Math.round(yesWeight)} a favor, ${Math.round(noWeight)} contra).`;
    hist(kingdomId, day, passed ? '✅' : '❌', text);
    notifications.push({ icon: passed ? '✅' : '❌', category: passed ? 'success' : 'info', message: text });
  }
}

// ------------------------------------------------------------------
// Etapa 24: refugiados e migracao internacional (sistema dedicado)
// ------------------------------------------------------------------
function runRefugeeWaves(kingdomId, day, notifications) {
  if (db.prepare("SELECT COUNT(*) c FROM refugee_waves WHERE kingdom_id = ? AND status = 'pendente'").get(kingdomId).c >= 2) return;
  for (const ai of allAi()) {
    const rel = db.prepare('SELECT at_war FROM diplomacy_relations WHERE kingdom_id = ? AND ai_kingdom_id = ?').get(kingdomId, ai.id);
    const inCrisis = (rel && rel.at_war) || rnd() < 0.08; // guerra conhecida OU uma crise interna aleatoria e invisivel ao jogador
    if (!inCrisis) continue;
    if (rnd() < D.REFUGEE_WAVE_CHANCE) {
      const size = ri(D.REFUGEE_SIZE_RANGE[0], D.REFUGEE_SIZE_RANGE[1]);
      db.prepare('INSERT INTO refugee_waves (kingdom_id, origin_ai_id, size, day) VALUES (?,?,?,?)').run(kingdomId, ai.id, size, day);
      const text = `Uma leva de ${size} refugiados de ${ai.name} chegou às fronteiras, fugindo de uma crise.`;
      hist(kingdomId, day, '🧳', text); notifications.push({ icon: '🧳', category: 'warning', message: text });
      break; // uma onda por dia e suficiente
    }
  }
}
function respondToRefugees(kingdomId, waveId, action) {
  const wave = db.prepare("SELECT * FROM refugee_waves WHERE id = ? AND kingdom_id = ? AND status = 'pendente'").get(waveId, kingdomId);
  if (!wave) throw new Error('Leva de refugiados não encontrada.');
  const ai = aiRow(wave.origin_ai_id);
  const day = kingdomDay(kingdomId);
  if (action === 'aceitar') {
    E().applyEffectToKingdom(kingdomId, { population: wave.size, happiness: -0.5 });
    db.prepare("UPDATE refugee_waves SET status = 'aceita' WHERE id = ?").run(waveId);
    db.prepare('UPDATE diplomacy_state SET refugees_accepted = refugees_accepted + 1 WHERE kingdom_id = ?').run(kingdomId);
    adjustRelation(kingdomId, wave.origin_ai_id, { trust: 6, respect: 4 });
    hist(kingdomId, day, '🏠', `${wave.size} refugiados de ${ai.name} foram acolhidos.`);
    return { message: `🏠 ${wave.size} refugiados acolhidos! A população cresceu, mas a moradia pode ficar apertada.` };
  }
  if (action === 'limitar') {
    const half = Math.round(wave.size / 2);
    E().applyEffectToKingdom(kingdomId, { population: half });
    db.prepare("UPDATE refugee_waves SET status = 'limitada' WHERE id = ?").run(waveId);
    db.prepare('UPDATE diplomacy_state SET refugees_accepted = refugees_accepted + 1 WHERE kingdom_id = ?').run(kingdomId);
    adjustRelation(kingdomId, wave.origin_ai_id, { trust: 2 });
    return { message: `🚧 Apenas ${half} refugiados foram aceitos; o restante seguiu para outro reino.` };
  }
  if (action === 'recusar') {
    db.prepare("UPDATE refugee_waves SET status = 'recusada' WHERE id = ?").run(waveId);
    db.prepare('UPDATE diplomacy_state SET refugees_rejected = refugees_rejected + 1 WHERE kingdom_id = ?').run(kingdomId);
    adjustRelation(kingdomId, wave.origin_ai_id, { trust: -4, respect: -2 });
    hist(kingdomId, day, '🚪', `Refugiados de ${ai.name} foram recusados nas fronteiras.`);
    return { message: '🚪 Refugiados recusados — a relação com o reino de origem piorou levemente.' };
  }
  throw new Error('Ação inválida.');
}

// ------------------------------------------------------------------
// Etapa 24: diplomacia municipal (pacto entre uma cidade do jogador e
// um reino de IA vizinho)
// ------------------------------------------------------------------
function signCityPact(kingdomId, settlementId, aiKingdomId) {
  ensureState(kingdomId);
  const settlement = db.prepare('SELECT s.*, t.row, t.col FROM settlements s JOIN territories t ON t.id = s.territory_id WHERE s.id = ? AND s.kingdom_id = ?').get(settlementId, kingdomId);
  if (!settlement) throw new Error('Cidade não encontrada.');
  const ai = aiRow(aiKingdomId);
  if (!ai) throw new Error('Reino não encontrado.');
  const nearby = db.prepare('SELECT 1 FROM territories WHERE owner_ai_kingdom_id = ? AND ABS(row - ?) <= 4 AND ABS(col - ?) <= 4 LIMIT 1').get(aiKingdomId, settlement.row, settlement.col);
  if (!nearby) throw new Error('Este reino não tem território perto o suficiente desta cidade.');
  if (db.prepare('SELECT 1 FROM settlement_pacts WHERE settlement_id = ?').get(settlementId)) throw new Error('Esta cidade já possui um pacto municipal ativo.');
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  if (gold < D.CITY_PACT_COST) throw new Error(`O pacto custa 💰 ${D.CITY_PACT_COST}.`);
  E().applyEffectToKingdom(kingdomId, { gold: -D.CITY_PACT_COST });
  const day = kingdomDay(kingdomId);
  db.prepare('INSERT INTO settlement_pacts (settlement_id, ai_kingdom_id, day) VALUES (?,?,?)').run(settlementId, aiKingdomId, day);
  db.prepare('UPDATE diplomacy_state SET city_pacts_signed = city_pacts_signed + 1 WHERE kingdom_id = ?').run(kingdomId);
  adjustRelation(kingdomId, aiKingdomId, { trust: 3 });
  hist(kingdomId, day, '🏘️', `${settlement.name} firmou um pacto municipal com ${ai.name}.`);
  return { message: `🏘️ ${settlement.name} agora tem um pacto municipal com ${ai.name}: comércio local mais barato e população mais feliz.` };
}
function breakCityPact(kingdomId, settlementId) {
  const settlement = db.prepare('SELECT id, name FROM settlements WHERE id = ? AND kingdom_id = ?').get(settlementId, kingdomId);
  if (!settlement) throw new Error('Cidade não encontrada.');
  if (!db.prepare('SELECT 1 FROM settlement_pacts WHERE settlement_id = ?').get(settlementId)) throw new Error('Esta cidade não tem pacto municipal.');
  db.prepare('DELETE FROM settlement_pacts WHERE settlement_id = ?').run(settlementId);
  return { message: `Pacto municipal de ${settlement.name} encerrado.` };
}

function runTreaties(kingdomId, day, notifications) {
  for (const t of db.prepare("SELECT * FROM treaties WHERE kingdom_id = ? AND status = 'ativo' AND deadline_day IS NOT NULL").all(kingdomId)) {
    if (day > t.deadline_day) {
      db.prepare("UPDATE treaties SET status = 'expirado' WHERE id = ?").run(t.id);
      const ai = aiRow(t.ai_kingdom_id);
      hist(kingdomId, day, '📜', `${D.TREATY_TYPES[t.type].name} com ${ai ? ai.name : '???'} expirou.`);
      notif(notifications, '📜', 'info', `${D.TREATY_TYPES[t.type].name} com ${ai ? ai.name : 'um reino'} expirou.`);
    }
  }
}
function runEmbassies(kingdomId) {
  for (const rel of db.prepare('SELECT * FROM diplomacy_relations WHERE kingdom_id = ? AND embassy_level > 0').all(kingdomId)) {
    const def = D.EMBASSY_LEVELS[rel.embassy_level - 1];
    adjustRelation(kingdomId, rel.ai_kingdom_id, { trust: def.trustPerDay, respect: def.trustPerDay * 0.4 });
  }
}
// Etapa 71 — TENSÃO DO MEIO E DO FIM DO JOGO. Antes: a IA declarava guerra com chance fixa e as incursões custavam 30–90 de ouro e 2–6 de estabilidade em QUALQUER era, irrisório contra rendas de dezenas de milhares por dia;
// as simulações mostravam 0 guerras em 86 anos (o bot também suprime a agressão assinando tratados). Agora a chance de a IA declarar guerra cresce com a ERA (×1,0 nas eras 1–2, ×1,3, ×1,8, ×2,4) e com o DOMÍNIO do jogador (até ×1,5),
// e o dano das incursões acompanha a era (estabilidade ×(1+0,4·(era−1)), no máximo ×2) e o tamanho do reino (ouro ×min(25, max(1, população/2000))×(1+0,4·(era−1))). Tratados, escudo de aliados e tropas em casa continuam reduzindo o dano. KOT_TENSION=0 desliga.
const ERA_THREAT = [1, 1, 1.3, 1.8, 2.4];
function tensionOf(kingdomId) {
  const one = { era: 1, eraMult: 1, dom: 1, diff: 1, total: 1, stab: 1, raid: 1 }; if (process.env.KOT_TENSION === '0') return one;
  let era = 1, pop = 1000; try { era = require('./campaignEngine').ensureState(kingdomId).era || 1; } catch (_e) { __kotDev(_e); /* sem campanha */ } try { pop = (db.prepare('SELECT total t FROM population WHERE kingdom_id = ?').get(kingdomId) || { t: 1000 }).t; } catch (_e) { __kotDev(_e); /* sem população */ }
  // Etapa 71b: a chance de guerra segue a DIFICULDADE escolhida (mesma régua das crises: tranquilo ×0,6, normal ×1, difícil ×1,4, brutal ×1,9, sandbox ×0,3). A medição na era 4 (estabilidade mínima 78, nenhum risco de derrota) mostrou que a tensão base não ameaça um reino passivo; quem quer risco real escolhe Difícil ou Brutal.
  let diff = 1; try { const C = require('./campaignCatalog'); diff = (C.DIFFICULTIES[require('./campaignEngine').ensureState(kingdomId).difficulty] || C.DIFFICULTIES.normal).crisisMult; } catch (_e) { __kotDev(_e); diff = 1; }
  const eraMult = ERA_THREAT[Math.min(ERA_THREAT.length, Math.max(1, era)) - 1]; let dom = 1; try { dom = require('./worldAI').dominanceMult(kingdomId); } catch (_e) { __kotDev(_e); /* sem IA */ }
  return { era, eraMult, dom, diff, total: eraMult * dom * diff, stab: Math.min(2, 1 + 0.4 * (era - 1)), raid: Math.min(25, Math.max(1, pop / 2000)) * (1 + 0.4 * (era - 1)) }; // tetos: estabilidade ×2 e tamanho ×25 (pop. 50 mil), para o saque não virar dezenas de milhares em reinos de 200 mil
}
// Etapa 75: chance de uma incursão sem tropas em casa tomar uma região de fronteira: 0 nas eras 1 e 2; 8% × (era − 2) × dificuldade da era 3 em diante (era 3: 8%, era 4: 16%, era 5: 24%; Brutal ×1,9), reduzida pelo escudo de aliados, no máximo 40%. KOT_RAID_LOSS=sempre força 100% (só para teste); KOT_TENSION=0 desliga.
function raidTerritoryChance(ten, shield) {
  if (process.env.KOT_TENSION === '0' || ten.era < 3) return 0; if (process.env.KOT_RAID_LOSS === 'sempre') return 1;
  return Math.min(0.4, 0.08 * (ten.era - 2) * ten.diff * (1 - Math.min(1, shield || 0)));
}
function runWars(kingdomId, day, notifications) {
  const ten = tensionOf(kingdomId);
  for (const rel of db.prepare('SELECT * FROM diplomacy_relations WHERE kingdom_id = ? AND at_war = 1').all(kingdomId)) {
    const ai = aiRow(rel.ai_kingdom_id);
    if (!ai) continue;
    if (require('./dominion').isConquered(kingdomId, ai.id)) continue; // Etapa 126
    const aggro = { militarista: 0.05, expansionista: 0.035, mercantil: 0.015, diplomatico: 0.01, isolacionista: 0.008 }[ai.personality] || 0.02;
    if (rnd() < aggro) {
      // Etapa 15: se houver tropas em casa, resolve uma BATALHA de verdade; senao, cai no saque abstrato de sempre
      let real = null;
      try { real = require('./militaryEngine').defendHome(kingdomId, ai, day); } catch (_e) { __kotDev(_e); real = null; }
      if (real) { notif(notifications, real.wonDefense ? '🛡️' : '💀', real.wonDefense ? 'success' : 'alert', real.message); continue; }
      const shield = getModifiers(kingdomId).stabilityShield;
      const lossStability = Math.round(ri(2, 6) * ten.stab * (1 - shield));
      const lossGold = Math.round(ri(30, 90) * ten.raid * (1 - shield));
      E().applyEffectToKingdom(kingdomId, { stability: -lossStability, gold: -lossGold });
      // Etapa 75: SEM tropas em casa, nas eras 3 a 5 a incursão pode TOMAR uma região de fronteira (nunca a capital nem cidades). Antes só havia perda de território quando se tinha tropas e se perdia a batalha: quem não tinha exército nunca perdia terra.
      const pLoss = raidTerritoryChance(ten, shield); let lostTile = null; if (pLoss > 0 && rnd() < pLoss) { try { lostTile = require('./militaryEngine').loseBorderTerritory(kingdomId, ai); } catch (_e) { __kotDev(_e); lostTile = null; } }
      const text = `Incursão na fronteira com ${ai.name}: −${lossStability} de estabilidade e 💰 ${lossGold} em saques${shield > 0 ? ` (aliados reduziram o impacto em ${Math.round(shield * 100)}%)` : ''}.${lostTile ? ` ${ai.name} OCUPOU uma região de fronteira (${lostTile.row + 1},${lostTile.col + 1})! Tropas em casa, tratados e aliados reduzem esse risco.` : ''}`;
      hist(kingdomId, day, '⚔️', text);
      notif(notifications, '⚔️', 'alert', text);
    }
  }
}
// Etapa 74: PROTEÇÃO DE NOVATO. Medido em 30 reinos novos sem exército, 7 (23%) sofriam uma guerra declarada pela IA em até 45 dias (14 reinos × chance diária de 0,02% a 0,12%): o jogador era atacado antes de poder formar tropas. Nos primeiros 120 dias a IA NÃO declara guerra sozinha (o jogador pode declarar a qualquer momento; KOT_GRACE=0 desliga).
const NEWBIE_GRACE_DAYS = 120;
function checkAutoWarOrPeace(kingdomId, day, notifications) {
  const ten = tensionOf(kingdomId);
  for (const ai of allAi()) {
    if (require('./dominion').isConquered(kingdomId, ai.id)) continue; // Etapa 126: domínio conquistado não declara guerra nem faz as pazes sozinho
    const rel = ensureRelation(kingdomId, ai.id);
    const mods = treatyMods(kingdomId, ai.id);
    if (!rel.at_war) {
      if (day < NEWBIE_GRACE_DAYS && process.env.KOT_GRACE !== '0') continue;
      const base = { militarista: 0.0012, expansionista: 0.0009 }[ai.personality] || 0.0002;
      const threat = rel.trust < 20 ? 1.8 : 1;
      if (rnd() < Math.min(0.05, base * threat * ten.total * mods.aggressionMult * require('./custom').mult(kingdomId, 'aggression') * require('./reputation').aggressionMult(kingdomId) * (() => { try { return require('./govWorld').aiAggression(kingdomId, ai.id) * require('./worldAI').aggressionFactor(kingdomId, ai.id); } catch (_e) { __kotDev(_e); return 1; } })())) {
        db.prepare('UPDATE diplomacy_relations SET at_war = 1, war_started_day = ?, wars_count = wars_count + 1 WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(day, kingdomId, ai.id);
        const text = `${ai.name} DECLAROU GUERRA ao seu reino, citando a deterioração das relações!`;
        hist(kingdomId, day, '⚔️', text); notif(notifications, '⚔️', 'alert', text);
      }
    } else if (rnd() < 0.01 && rel.trust > 55) {
      db.prepare('UPDATE diplomacy_relations SET at_war = 0 WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(kingdomId, ai.id);
      const text = `${ai.name} aceitou encerrar a guerra informalmente, sem tratado formal.`;
      hist(kingdomId, day, '🕊️', text); notif(notifications, '🕊️', 'success', text);
    }
  }
}
function relationDrift(kingdomId) {
  for (const ai of allAi()) {
    const rel = ensureRelation(kingdomId, ai.id);
    const delta = (50 - rel.trust) * 0.003;
    db.prepare('UPDATE diplomacy_relations SET trust = MIN(100, MAX(0, trust + ?)) WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(delta, kingdomId, ai.id);
  }
}
function maybeSpawnDemand(kingdomId, day, notifications) {
  const pending = db.prepare("SELECT COUNT(*) c FROM diplomacy_demands WHERE kingdom_id = ? AND status = 'pending'").get(kingdomId).c;
  if (pending >= 3 || rnd() >= 0.02) return;
  const ai = pick(allAi());
  if (!ai) return;
  const def = pick(D.DECISIONS);
  db.prepare('INSERT INTO diplomacy_demands (kingdom_id, ai_kingdom_id, demand_key, day) VALUES (?,?,?,?)').run(kingdomId, ai.id, def.key, day);
  notif(notifications, def.icon, 'alert', def.title(ai.name));
}
function maybeAutoEvent(kingdomId, day, notifications) {
  if (rnd() >= 0.03) return;
  const ai = pick(allAi());
  if (!ai) return;
  const ev = pick(D.AUTO_EVENTS);
  adjustRelation(kingdomId, ai.id, { trust: ev.effect.trust || 0 });
  if (ev.effect.gold) E().applyEffectToKingdom(kingdomId, { gold: ev.effect.gold });
  if (ev.effect.influence) db.prepare('UPDATE diplomacy_state SET influence = influence + ? WHERE kingdom_id = ?').run(ev.effect.influence, kingdomId);
  const text = ev.text(ai.name);
  hist(kingdomId, day, ev.icon, text);
  notif(notifications, ev.icon, ev.effect.trust >= 0 ? 'info' : 'warning', text);
}
function updateInfluence(kingdomId) {
  const pop = db.prepare('SELECT total FROM population WHERE kingdom_id = ?').get(kingdomId);
  const own = db.prepare('SELECT COUNT(*) c FROM territories WHERE owner_kingdom_id = ?').get(kingdomId);
  const treaties = db.prepare("SELECT COUNT(*) c FROM treaties WHERE kingdom_id = ? AND status = 'ativo'").get(kingdomId).c;
  const tech = db.prepare("SELECT COUNT(*) c FROM tech_research WHERE kingdom_id = ? AND status = 'done'").get(kingdomId).c;
  const target = Math.min(100, (pop.total / 200) + own.c * 0.3 + treaties * 3 + tech * 0.3);
  const st = db.prepare('SELECT influence FROM diplomacy_state WHERE kingdom_id = ?').get(kingdomId);
  const influence = st.influence + (target - st.influence) * 0.03;
  db.prepare('UPDATE diplomacy_state SET influence = ? WHERE kingdom_id = ?').run(influence, kingdomId);
}
function advanceDay(kingdomId, day) {
  const notifications = [];
  ensureState(kingdomId);
  runEmbassies(kingdomId);
  runTreaties(kingdomId, day, notifications);
  runWars(kingdomId, day, notifications);
  checkAutoWarOrPeace(kingdomId, day, notifications);
  relationDrift(kingdomId);
  updateInfluence(kingdomId);
  maybeSpawnDemand(kingdomId, day, notifications);
  maybeAutoEvent(kingdomId, day, notifications);
  require('./diplomacyExtra').advanceDay(kingdomId, day, notifications);
  runBorderDisputes(kingdomId, day, notifications);
  runOrgResolutions(kingdomId, day, notifications);
  runRefugeeWaves(kingdomId, day, notifications);
  const rels = db.prepare('SELECT trust FROM diplomacy_relations WHERE kingdom_id = ?').all(kingdomId);
  const avgTrust = rels.length ? rels.reduce((s, r) => s + r.trust, 0) / rels.length : 50;
  if (avgTrust > 55) db.prepare('UPDATE diplomacy_state SET prestige = prestige + ? WHERE kingdom_id = ?').run((avgTrust - 55) * 0.004, kingdomId);
  // reputacao internacional: media ponderada de confianca+respeito, menos sancoes sofridas/impostas
  const sanctionsActive = db.prepare("SELECT COUNT(*) c FROM diplomacy_sanctions WHERE kingdom_id = ? AND status = 'ativa'").get(kingdomId).c;
  const relsFull = db.prepare('SELECT trust, respect FROM diplomacy_relations WHERE kingdom_id = ?').all(kingdomId);
  const avgRespect = relsFull.length ? relsFull.reduce((s, r) => s + r.respect, 0) / relsFull.length : 40;
  const targetRep = clamp((avgTrust * 0.5 + avgRespect * 0.5) - sanctionsActive * 2, 0, 100);
  db.prepare('UPDATE diplomacy_state SET reputation = reputation + (? - reputation) * 0.03 WHERE kingdom_id = ?').run(targetRep, kingdomId);
  return notifications;
}

function snapshotForTitles(kingdomId) {
  const st = db.prepare('SELECT * FROM diplomacy_state WHERE kingdom_id = ?').get(kingdomId);
  return {
    treatiesActive: db.prepare("SELECT COUNT(*) c FROM treaties WHERE kingdom_id = ? AND status = 'ativo'").get(kingdomId).c,
    alliancesActive: db.prepare("SELECT COUNT(*) c FROM treaties WHERE kingdom_id = ? AND status = 'ativo' AND type = 'alianca'").get(kingdomId).c,
    embassiesBuilt: st.embassies_built, peacesMediated: st.peaces_mediated, prestige: st.prestige,
  };
}
function getOverview(kingdomId) {
  ensureState(kingdomId);
  const st = db.prepare('SELECT * FROM diplomacy_state WHERE kingdom_id = ?').get(kingdomId);
  const day = kingdomDay(kingdomId);
  const relations = allAi().map(ai => {
    const rel = ensureRelation(kingdomId, ai.id);
    const stance = stanceOf(rel.trust, !!rel.at_war);
    const mods = treatyMods(kingdomId, ai.id);
    const embassy = rel.embassy_level > 0 ? D.EMBASSY_LEVELS[rel.embassy_level - 1] : null;
    return { id: ai.id, name: ai.name, color: ai.color, symbol: ai.banner_symbol, personality: ai.personality,
      trust: Math.round(rel.trust), respect: Math.round(rel.respect), fear: Math.round(rel.fear), stance,
      atWar: !!rel.at_war, embassyLevel: rel.embassy_level, embassyName: embassy ? embassy.name : null,
      hasAlliance: mods.hasAlliance, hasNonAggression: mods.hasNonAggression, tariffDelta: mods.tariffDelta,
      magicSchool: ai.magic_school, magicLevel: ai.magic_level };
  });
  const diplomats = db.prepare("SELECT * FROM diplomats WHERE kingdom_id = ? AND status IN ('ativo','designado') ORDER BY skill DESC").all(kingdomId).map(m => ({
    id: m.id, characterId: m.character_id, name: m.name, age: m.age, sex: m.sex, specialty: m.specialty, specialtyName: D.DIPLOMAT_SPECIALTIES[m.specialty].name, icon: D.DIPLOMAT_SPECIALTIES[m.specialty].icon,
    skill: m.skill, experience: m.experience, status: m.status }));
  const treaties = db.prepare('SELECT * FROM treaties WHERE kingdom_id = ? ORDER BY (status = \'ativo\') DESC, id DESC').all(kingdomId).map(t => {
    const ai = aiRow(t.ai_kingdom_id); const def = D.TREATY_TYPES[t.type];
    return { id: t.id, aiName: ai ? ai.name : '???', aiColor: ai ? ai.color : '#888', type: t.type, name: def.name, icon: def.icon, status: t.status,
      daysLeft: t.deadline_day ? Math.max(0, t.deadline_day - day) : null, desc: def.desc };
  });
  const demands = db.prepare("SELECT * FROM diplomacy_demands WHERE kingdom_id = ? AND status = 'pending' ORDER BY id DESC").all(kingdomId).map(d => {
    const ai = aiRow(d.ai_kingdom_id); const def = D.DECISIONS.find(x => x.key === d.demand_key);
    return { id: d.id, aiName: ai.name, icon: def.icon, title: def.title(ai.name), text: def.text(ai.name),
      options: def.options.map(o => ({ key: o.key, label: o.label, cost: o.cost || null })) };
  });
  const treatyCatalog = Object.entries(D.TREATY_TYPES).map(([k, t]) => ({ key: k, name: t.name, icon: t.icon, days: t.days, cost: t.cost, minTrust: t.minTrust, onlyAtWar: !!t.onlyAtWar, desc: t.desc }));
  const inCouncil = !!db.prepare('SELECT 1 FROM org_council WHERE kingdom_id = ?').get(kingdomId);
  const councilMembers = db.prepare('SELECT ai.name, ai.color, ai.banner_symbol FROM ai_kingdoms ai').all();
  const titles = D.TITLES.filter(t => t.check(snapshotForTitles(kingdomId)));
  const sanctions = db.prepare("SELECT * FROM diplomacy_sanctions WHERE kingdom_id = ? AND status = 'ativa' ORDER BY id DESC").all(kingdomId).map(s => {
    const ai = aiRow(s.ai_kingdom_id); const def = D.SANCTION_TYPES[s.type];
    return { id: s.id, aiName: ai ? ai.name : '???', type: s.type, name: def.name, icon: def.icon, imposedBy: s.imposed_by, day: s.day };
  });
  const marriages = db.prepare('SELECT * FROM diplomacy_marriages WHERE kingdom_id = ? ORDER BY id DESC').all(kingdomId).map(m => {
    const ai = aiRow(m.ai_kingdom_id); return { id: m.id, aiName: ai ? ai.name : '???', day: m.day };
  });
  const aidLog = db.prepare('SELECT * FROM diplomacy_aid_log WHERE kingdom_id = ? ORDER BY id DESC LIMIT 20').all(kingdomId).map(a => {
    const ai = aiRow(a.ai_kingdom_id); const def = D.AID_TYPES[a.aid_type];
    return { id: a.id, aiName: ai ? ai.name : '???', direction: a.direction, typeName: def.name, icon: def.icon, amount: a.amount, day: a.day };
  });
  const borderDisputes = db.prepare("SELECT * FROM border_disputes WHERE kingdom_id = ? AND status = 'pendente' ORDER BY id DESC").all(kingdomId).map(bd => {
    const ai = aiRow(bd.ai_kingdom_id); const t = db.prepare('SELECT row, col FROM territories WHERE id = ?').get(bd.territory_id);
    return { id: bd.id, aiName: ai ? ai.name : '???', aiId: bd.ai_kingdom_id, row: t ? t.row : null, col: t ? t.col : null, day: bd.day };
  });
  return {
    influence: Math.round(st.influence), prestige: Math.round(st.prestige * 10) / 10, reputation: Math.round(st.reputation),
    counters: { treatiesSigned: st.treaties_signed, treatiesBroken: st.treaties_broken, warsDeclared: st.wars_declared, warsEnded: st.wars_ended,
      peacesMediated: st.peaces_mediated, embassiesBuilt: st.embassies_built, giftsSent: st.gifts_sent,
      marriagesMade: st.marriages_made, sanctionsImposed: st.sanctions_imposed, aidSent: st.aid_sent, aidReceived: st.aid_received, disputesResolved: st.disputes_resolved },
    relations, diplomats, maxDiplomats: maxDiplomats(kingdomId), treaties, treatyCatalog, demands,
    negotiationTypes: Object.entries(NEGOTIATION_TYPES).map(([k, v]) => ({ key: k, label: v.label })),
    embassyLevels: D.EMBASSY_LEVELS, giftTypes: Object.entries(D.GIFT_TYPES).map(([k, v]) => ({ key: k, name: v.name, icon: v.icon })),
    specialties: Object.entries(D.DIPLOMAT_SPECIALTIES).map(([k, v]) => ({ key: k, name: v.name, icon: v.icon })),
    council: { inCouncil, members: councilMembers.map(m => ({ name: m.name, color: m.color, symbol: m.banner_symbol })) },
    titles, atWarCount: relations.filter(r => r.atWar).length,
    sanctionCatalog: Object.entries(D.SANCTION_TYPES).map(([k, v]) => ({ key: k, name: v.name, icon: v.icon, desc: v.desc })), sanctions, sanctionCost: D.SANCTION_COST,
    marriageCost: D.MARRIAGE_COST, marriageMinTrust: D.MARRIAGE_MIN_TRUST, marriages,
    aidTypes: Object.entries(D.AID_TYPES).map(([k, v]) => ({ key: k, name: v.name, icon: v.icon, amounts: v.amounts })), aidLog,
    diplomaticSpyMissions: Object.entries(D.DIPLOMATIC_SPY_MISSIONS).map(([k, v]) => ({ key: k, name: v.name, icon: v.icon, cost: v.cost, desc: v.desc })),
    borderDisputes,
    organizations: Object.entries(D.ORGANIZATIONS).map(([k, v]) => ({
      key: k, name: v.name, icon: v.icon, desc: v.desc, minInfluence: v.minInfluence,
      isMember: !!db.prepare('SELECT 1 FROM org_memberships WHERE kingdom_id = ? AND org_key = ?').get(kingdomId, k),
    })),
    myOrgWeight: orgMemberWeight(kingdomId),
    resolutionTemplates: Object.entries(D.RESOLUTION_TEMPLATES).map(([k, v]) => ({ key: k, name: v.name, icon: v.icon, desc: v.desc, needsTarget: v.needsTarget, cost: v.cost || 0 })),
    resolutions: db.prepare('SELECT * FROM org_resolutions WHERE kingdom_id = ? ORDER BY (status = \'votando\') DESC, id DESC LIMIT 20').all(kingdomId).map(r => {
      const orgDef = D.ORGANIZATIONS[r.org_key]; const tplDef = D.RESOLUTION_TEMPLATES[r.template_key]; const target = r.target_ai_id ? aiRow(r.target_ai_id) : null;
      return { id: r.id, orgName: orgDef.name, orgIcon: orgDef.icon, templateName: tplDef.name, templateIcon: tplDef.icon,
        targetName: target ? target.name : null, status: r.status, playerVote: r.player_vote, yesWeight: r.yes_weight, noWeight: r.no_weight,
        daysLeft: Math.max(0, r.deadline_day - day) };
    }),
    refugeeWaves: db.prepare("SELECT * FROM refugee_waves WHERE kingdom_id = ? AND status = 'pendente' ORDER BY id DESC").all(kingdomId).map(w => {
      const ai = aiRow(w.origin_ai_id); return { id: w.id, aiName: ai ? ai.name : '???', size: w.size, day: w.day };
    }),
    cityPactCost: D.CITY_PACT_COST,
    history: db.prepare("SELECT * FROM history_events WHERE kingdom_id = ? AND category = 'diplomacia' ORDER BY id DESC LIMIT 40").all(kingdomId),
  };
}
function getSnapshotFields(kingdomId) {
  const st = db.prepare('SELECT * FROM diplomacy_state WHERE kingdom_id = ?').get(kingdomId);
  if (!st) return { treatiesSigned: 0, alliancesActive: 0, embassiesBuilt: 0, diplomacyInfluence: 0, diplomacyPrestige: 0, diplomatsCount: 0, maxTrust: 0, warsEnded: 0,
    orgsJoined: 0, resolutionsPassed: 0, refugeesAccepted: 0, cityPactsSigned: 0 };
  const s = snapshotForTitles(kingdomId);
  const rels = db.prepare('SELECT trust FROM diplomacy_relations WHERE kingdom_id = ?').all(kingdomId);
  return {
    treatiesSigned: st.treaties_signed, alliancesActive: s.alliancesActive, embassiesBuilt: st.embassies_built,
    diplomacyInfluence: Math.round(st.influence), diplomacyPrestige: Math.floor(st.prestige),
    diplomatsCount: db.prepare("SELECT COUNT(*) c FROM diplomats WHERE kingdom_id = ? AND status IN ('ativo','designado')").get(kingdomId).c,
    maxTrust: rels.length ? Math.round(Math.max(...rels.map(r => r.trust))) : 0, warsEnded: st.wars_ended,
    marriagesMade: st.marriages_made, sanctionsImposed: st.sanctions_imposed, aidSent: st.aid_sent,
    disputesResolved: st.disputes_resolved, reputation: Math.round(st.reputation),
    orgsJoined: db.prepare('SELECT COUNT(*) c FROM org_memberships WHERE kingdom_id = ?').get(kingdomId).c,
    resolutionsPassed: st.resolutions_passed, refugeesAccepted: st.refugees_accepted, cityPactsSigned: st.city_pacts_signed,
  };
}

module.exports = {
  ERA_THREAT, tensionOf,
  ensureState, advanceDay, getModifiers, tradeTariffDelta, isAtWar, getOverview, getSnapshotFields,
  hireDiplomat, buildEmbassy, sendGift, signTreaty, breakTreaty, declareWar, negotiate, resolveDemand, joinCouncil,
  imposeSanction, liftSanction, sanctionModifiers, requestMarriage, requestAid, sendAid, diplomaticSpy, resolveBorderDispute,
  joinOrganization, leaveOrganization, proposeResolution, voteResolution, respondToRefugees, signCityPact, breakCityPact,
  orgMemberWeight, aiOrgWeight, adjustRelation,
};
try { require('./rivals').install(module.exports); } catch (_e) { __kotDev(_e); /* os rivais são um complemento: nunca impedem a diplomacia de carregar */ }
