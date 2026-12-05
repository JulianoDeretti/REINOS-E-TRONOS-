require('../database/dev');
// game/techEngine.js
// Motor de tecnologia: conhecimento, pesquisa (com sorteio e riscos),
// pesquisadores, educacao, invencoes/patentes, descobertas, tecnologias
// perdidas, eras e espionagem cientifica. Usa require preguicoso do
// gameEngine para evitar dependencia circular.

const db = require('../database/db');
const T = require('./techCatalog');
const Buildings = require('./buildingsCatalog');
const PolCat = require('./politicsCatalog');

const E = () => require('./gameEngine');
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const rnd = Math.random;
const pick = (a) => a[Math.floor(rnd() * a.length)];

function hist(kingdomId, day, icon, title) {
  db.prepare('INSERT INTO history_events (kingdom_id, year, icon, title, category) VALUES (?, ?, ?, ?, ?)')
    .run(kingdomId, E().getYear(day), icon, title, 'ciencia');
}
const notif = (list, icon, category, message) => list.push({ icon, category, message });

function ensureState(kingdomId) {
  if (!db.prepare('SELECT 1 FROM tech_state WHERE kingdom_id = ?').get(kingdomId)) {
    db.prepare('INSERT INTO tech_state (kingdom_id) VALUES (?)').run(kingdomId);
  }
}

// ---------------------------------------------------------------- Etapa 136: conclusões (pop-up) e RECOMPENSA da pesquisa
function ensureCompletions() {
  db.exec(`CREATE TABLE IF NOT EXISTS tech_completions (
    id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL, tech_key TEXT NOT NULL, day INTEGER NOT NULL, source TEXT NOT NULL DEFAULT 'pesquisa',
    reward_json TEXT NOT NULL DEFAULT '{}', extra_json TEXT NOT NULL DEFAULT '{}', seen INTEGER NOT NULL DEFAULT 0
  ); CREATE INDEX IF NOT EXISTS idx_tech_completions_k ON tech_completions(kingdom_id, seen);`);
}
// Recompensa temática: vem do TIPO da tecnologia (o 1º e o 2º efeito da categoria) e cresce com o custo. ~40% do ouro investido volta em bens do tema (nunca mais que isso),
// mais 20% do conhecimento gasto. Tecnologias de felicidade/estabilidade rendem +1 (até +3) ponto em vez de bens.
const REWARD_MAP = {
  foodPct: { res: 'food', mult: 1.5, icon: '🌾', label: 'comida' }, woodPct: { res: 'wood', mult: 1.2, icon: '🪵', label: 'madeira' }, stonePct: { res: 'stone', mult: 1.0, icon: '🪨', label: 'pedra' },
  ironPct: { res: 'iron', mult: 0.8, icon: '⛓️', label: 'ferro' }, coalPct: { res: 'coal', mult: 0.8, icon: '⚫', label: 'carvão' }, copperPct: { res: 'copper', mult: 0.6, icon: '🟠', label: 'cobre' },
  silverPct: { res: 'silver', mult: 0.4, icon: '⚪', label: 'prata' }, crystalsPct: { res: 'crystals', mult: 0.3, icon: '💎', label: 'cristais' }, manaPct: { res: 'mana', mult: 0.5, icon: '🔮', label: 'mana' },
  goldPct: { res: 'gold', mult: 1.0, icon: '🪙', label: 'ouro' }, maintenancePct: { res: 'gold', mult: 0.7, icon: '🪙', label: 'ouro' }, growth: { res: 'food', mult: 1.0, icon: '🌾', label: 'comida' },
  buildSpeed: { res: 'stone', mult: 0.8, icon: '🪨', label: 'pedra' }, knowledgePct: { res: 'knowledge', mult: 0, icon: '📚', label: 'conhecimento' },
  happiness: { stat: 'happiness', icon: '😊', label: 'felicidade' }, health: { stat: 'happiness', icon: '😊', label: 'felicidade' }, stability: { stat: 'stability', icon: '🛡️', label: 'estabilidade' }, corruption: { stat: 'stability', icon: '🛡️', label: 'estabilidade' },
};
function rewardFor(techKey, source) {
  const t = T.BY_KEY[techKey]; if (!t) return { items: [], text: '' };
  const factor = source === 'secundaria' ? 0.5 : 1; const base = Math.max(15, Math.round(t.costGold * 0.4 * factor));
  const keys = Object.keys(T.CATS[t.category].eff || {}); const items = []; const seen = new Set();
  for (let i = 0; i < keys.length && items.length < 2; i++) {
    const m = REWARD_MAP[keys[i]]; if (!m) continue; const k = m.res || m.stat; if (seen.has(k)) continue; seen.add(k);
    const share = items.length === 0 ? 1 : 0.5; // o efeito principal rende tudo; o segundo, metade
    if (m.stat) items.push({ key: m.stat, amount: Math.min(3, 1 + Math.floor(t.tier / 3)) * (factor < 1 ? 1 : 1), icon: m.icon, label: m.label, kind: 'stat' });
    else if (m.res === 'knowledge') items.push({ key: 'knowledge', amount: Math.max(8, Math.round(t.costKnowledge * 0.5 * share * factor)), icon: m.icon, label: m.label, kind: 'knowledge' });
    else items.push({ key: m.res, amount: Math.max(5, Math.round(base * m.mult * share)), icon: m.icon, label: m.label, kind: 'res' });
  }
  if (!items.length) items.push({ key: 'gold', amount: base, icon: '🪙', label: 'ouro', kind: 'res' });
  const kn = Math.max(4, Math.round(t.costKnowledge * 0.2 * factor)); if (!items.some((i) => i.key === 'knowledge')) items.push({ key: 'knowledge', amount: kn, icon: '📚', label: 'conhecimento', kind: 'knowledge' });
  return { items, text: items.map((i) => `${i.kind === 'stat' ? '+' : '+'}${i.amount} ${i.label}`).join(', ') };
}
function applyReward(kingdomId, reward) {
  const eff = {}; let knowledge = 0;
  for (const i of reward.items) { if (i.kind === 'knowledge') knowledge += i.amount; else eff[i.key] = (eff[i.key] || 0) + i.amount; }
  if (Object.keys(eff).length) E().applyEffectToKingdom(kingdomId, eff);
  if (knowledge) db.prepare('UPDATE tech_state SET knowledge = knowledge + ? WHERE kingdom_id = ?').run(knowledge, kingdomId);
}
function recordCompletion(kingdomId, day, techKey, source, reward, extra) {
  ensureCompletions();
  db.prepare('INSERT INTO tech_completions (kingdom_id, tech_key, day, source, reward_json, extra_json) VALUES (?,?,?,?,?,?)').run(kingdomId, techKey, day, source, JSON.stringify(reward), JSON.stringify(extra || {}));
}
function completionsView(kingdomId, onlyUnseen = true) {
  ensureCompletions(); const done = doneKeys(kingdomId); const st = getState(kingdomId); const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  const active = new Set(db.prepare("SELECT tech_key FROM tech_research WHERE kingdom_id = ? AND status = 'active'").all(kingdomId).map((r) => r.tech_key));
  const rows = db.prepare(`SELECT * FROM tech_completions WHERE kingdom_id = ? ${onlyUnseen ? 'AND seen = 0' : ''} ORDER BY id DESC LIMIT 8`).all(kingdomId).reverse();
  const slots = researchSlots(institutions(kingdomId));
  return rows.map((r) => {
    const t = T.BY_KEY[r.tech_key]; if (!t) return null; const un = T.TECH_UNLOCKS[t.key]; const reward = JSON.parse(r.reward_json || '{}'); const extra = JSON.parse(r.extra_json || '{}');
    const next = T.TECHS.filter((x) => !done.has(x.key) && !active.has(x.key) && x.requires.includes(t.key) && x.requires.every((q) => done.has(q))).slice(0, 3)
      .map((x) => ({ key: x.key, name: x.name, icon: x.icon, costGold: x.costGold, costKnowledge: x.costKnowledge, days: x.days, affordable: gold >= x.costGold && st.knowledge >= x.costKnowledge }));
    return { id: r.id, key: t.key, name: t.name, icon: t.icon, tier: t.tier, category: t.category, categoryName: t.categoryName, description: t.description, effects: t.effects, source: r.source, day: r.day,
      unlocks: un ? { buildings: un.buildings.map((b) => Buildings.getDef(b).name), units: un.units } : null, reward, ...extra, next, freeSlots: Math.max(0, slots - active.size), slots, activeCount: active.size };
  }).filter(Boolean);
}
function markCompletionsSeen(kingdomId, ids) {
  ensureCompletions(); if (Array.isArray(ids) && ids.length) { const q = db.prepare('UPDATE tech_completions SET seen = 1 WHERE kingdom_id = ? AND id = ?'); for (const id of ids) q.run(kingdomId, Number(id)); }
  else db.prepare('UPDATE tech_completions SET seen = 1 WHERE kingdom_id = ?').run(kingdomId);
  return { ok: true };
}
const getState = (kingdomId) => { ensureState(kingdomId); return db.prepare('SELECT * FROM tech_state WHERE kingdom_id = ?').get(kingdomId); };

function doneKeys(kingdomId) {
  return new Set(db.prepare("SELECT tech_key FROM tech_research WHERE kingdom_id = ? AND status = 'done'").all(kingdomId).map(r => r.tech_key));
}
function techLevelOf(done) { let l = 0; for (const k of done) l += (T.BY_KEY[k] ? T.BY_KEY[k].tier : 0); return l; }
function eraIndexFor(level) { let idx = 0; T.ERAS.forEach((e, i) => { if (level >= e.min) idx = i; }); return idx; }
function magicEra(done) {
  const magic = T.TECHS.filter(t => t.category === 'magia' && done.has(t.key)).length;
  const eng = T.TECHS.filter(t => t.category === 'engenharia' && done.has(t.key)).length;
  if (magic >= 6 && eng >= 3) return { key: 'magitecnologica', name: 'Era Magitecnológica', icon: '🔮' };
  if (magic >= 4) return { key: 'magica', name: 'Era Mágica', icon: '✨' };
  return null;
}

// ------------------------------------------------------------------
// Contexto de instituicoes
// ------------------------------------------------------------------
function institutions(kingdomId) {
  const active = E().getActiveWithStats(kingdomId);
  let knowledge = 0, preserves = 0, labs = 0, unis = 0, institutes = 0, schools = 0;
  for (const b of active) {
    const eff = b.stats.workersRequired > 0 ? Math.min(1, b.row.workers_assigned / b.stats.workersRequired) : 1;
    knowledge += (b.stats.knowledge || 0) * (0.4 + 0.6 * eff);
    if (b.def.preserves) preserves++;
    if (b.def.key === 'laboratorio') labs++;
    if (b.def.key === 'universidade') unis++;
    if (b.def.key === 'instituto_pesquisa') institutes++;
    if ((b.stats.knowledge || 0) > 0) schools++;
  }
  return { knowledge, preserves, labs, unis, institutes, schools, count: labs + unis + institutes };
}

function educationOf(kingdomId, inst, popTotal, done) {
  const law = db.prepare("SELECT option_key FROM laws WHERE kingdom_id = ? AND law_key = 'educacao_publica'").get(kingdomId);
  const lawBonus = law ? ({ universal: 20, parcial: 8, privada: -5 }[law.option_key] || 0) : 8;
  const eduTechs = T.TECHS.filter(t => (t.category === 'educacao' || t.category === 'ciencia') && done.has(t.key)).length;
  const coverage = inst.knowledge / Math.max(1, popTotal / 100);
  const index = clamp(5 + coverage * 22 + lawBonus + eduTechs * 3);
  const names = ['Sem educação', 'Educação básica', 'Educação intermediária', 'Educação avançada', 'Ensino especializado', 'Ensino superior'];
  const center = (index / 100) * 5;
  const w = names.map((_, i) => Math.exp(-Math.pow(i - center, 2) / (2 * 1.1 * 1.1)));
  const sum = w.reduce((a, b) => a + b, 0);
  const levels = names.map((n, i) => ({ name: n, percent: Math.round((w[i] / sum) * 1000) / 10, count: Math.round(popTotal * w[i] / sum) }));
  return { index: Math.round(index), levels, lawBonus };
}

// ------------------------------------------------------------------
// Modificadores constantes (usados pelo gameEngine todo dia)
// ------------------------------------------------------------------
const MOD_KEYS = ['foodPct', 'woodPct', 'stonePct', 'ironPct', 'coalPct', 'copperPct', 'silverPct', 'crystalsPct', 'manaPct', 'goldPct',
  'buildSpeed', 'maintenancePct', 'happiness', 'stability', 'growth', 'knowledgePct', 'health', 'corruption'];

function getModifiers(kingdomId) {
  const m = Object.fromEntries(MOD_KEYS.map(k => [k, 0]));
  const done = doneKeys(kingdomId);
  for (const k of done) { const t = T.BY_KEY[k]; if (t) for (const [ek, v] of Object.entries(t.effects)) m[ek] = (m[ek] || 0) + v; }
  try {
    const pop = db.prepare('SELECT total FROM population WHERE kingdom_id = ?').get(kingdomId);
    if (pop) {
      const edu = educationOf(kingdomId, institutions(kingdomId), pop.total, done);
      m.eduIndex = edu.index;
      m.goldPct += (edu.index / 100) * 5;   // populacao educada e mais produtiva
    }
  } catch (_e) { __kotDev(_e); /* noop */ }
  try { const xm = require('./explorationEngine').getModifiers(kingdomId); for (const [k, v] of Object.entries(xm)) m[k] = (m[k] || 0) + v; } catch (_e) { __kotDev(_e); /* noop */ }
  try { const em = require('./campaignEngine').eraModifiers(kingdomId); for (const [k, v] of Object.entries(em)) m[k] = (m[k] || 0) + v; } catch (_e) { __kotDev(_e); /* noop */ } // Etapa 46: Era da Magia
  try { const sp = require('./buildingSpecials').getModifiers(kingdomId); for (const [k, v] of Object.entries(sp)) m[k] = (m[k] || 0) + v; } catch (_e) { __kotDev(_e); /* noop */ } // Etapa 45: efeitos únicos das construções de tier V
  try { m.knowledgePct += require('./dynastyEngine').getModifiers(kingdomId).knowledgePct || 0; } catch (_e) { __kotDev(_e); /* noop */ }
  try { m.knowledgePct += require('./religionEngine').getModifiers(kingdomId).knowledgePct || 0; } catch (_e) { __kotDev(_e); /* noop */ }
  try { m.knowledgePct += require('./infraEngine').getModifiers(kingdomId).knowledgePct || 0; } catch (_e) { __kotDev(_e); /* noop */ }
  return m;
}

// ------------------------------------------------------------------
// Bloqueios por tecnologia
// ------------------------------------------------------------------
function buildingLockedBy(kingdomId, def) {
  if (!def.requiresTech) return null;
  if (doneKeys(kingdomId).has(def.requiresTech)) return null;
  return T.BY_KEY[def.requiresTech];
}
function unitLockedBy(kingdomId, unitKey) {
  const k = T.UNIT_TECH[unitKey];
  if (!k || doneKeys(kingdomId).has(k)) return null;
  return T.BY_KEY[k];
}

// ------------------------------------------------------------------
// Pesquisadores
// ------------------------------------------------------------------
function newResearcher(kingdomId, day, specialty, origin, minSkill = 30, maxSkill = 75) {
  const p = PolCat.randomPerson();
  db.prepare('INSERT INTO researchers (kingdom_id, name, age, sex, specialty, skill, experience, loyalty, origin, joined_day) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run(kingdomId, p.name, PolCat.randInt(24, 60), p.sex, specialty || pick(T.CAT_KEYS), PolCat.randInt(minSkill, maxSkill), PolCat.randInt(0, 20), PolCat.randInt(45, 85), origin, day);
  return p.name;
}
function maxResearchers(inst) { return 3 + inst.count * 2 + Math.floor(inst.schools / 2); }
function researchSlots(inst) { return Math.min(4, 1 + (inst.unis ? 1 : 0) + (inst.labs ? 1 : 0) + (inst.institutes ? 1 : 0)); }

function hireResearcher(kingdomId, specialty) {
  ensureState(kingdomId);
  if (!T.CATS[specialty]) throw new Error('Especialidade inválida.');
  const inst = institutions(kingdomId);
  const count = db.prepare("SELECT COUNT(*) c FROM researchers WHERE kingdom_id = ? AND status = 'ativo'").get(kingdomId).c;
  if (count >= maxResearchers(inst)) throw new Error(`Limite de ${maxResearchers(inst)} pesquisadores. Construa escolas, universidades ou laboratórios para contratar mais.`);
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  if (gold < 150) throw new Error('Contratar um pesquisador custa 150 de ouro.');
  const day = db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kingdomId).current_day;
  db.prepare('UPDATE resources SET gold = gold - 150 WHERE kingdom_id = ?').run(kingdomId);
  const name = newResearcher(kingdomId, day, specialty, 'contratado');
  hist(kingdomId, day, '🎓', `${name} foi contratado(a) como pesquisador(a) de ${T.CATS[specialty].name}.`);
  return { message: `${name} agora pesquisa ${T.CATS[specialty].name} (salário de 2 ouro/dia).` };
}

// ------------------------------------------------------------------
// Pesquisa
// ------------------------------------------------------------------
function techStatus(t, done, active) {
  if (done.has(t.key)) return 'done';
  if (active.has(t.key)) return 'active';
  return t.requires.every(r => done.has(r)) ? 'available' : 'locked';
}
function startResearch(kingdomId, techKey, researcherId) {
  const st = getState(kingdomId);
  const t = T.BY_KEY[techKey];
  if (!t) throw new Error('Tecnologia desconhecida.');
  const done = doneKeys(kingdomId);
  const activeRows = db.prepare("SELECT * FROM tech_research WHERE kingdom_id = ? AND status = 'active'").all(kingdomId);
  if (done.has(techKey)) throw new Error('Esta tecnologia já foi pesquisada.');
  if (activeRows.some(r => r.tech_key === techKey)) throw new Error('Esta pesquisa já está em andamento.');
  const missing = t.requires.filter(r => !done.has(r));
  if (missing.length) throw new Error(`Requer: ${missing.map(r => T.BY_KEY[r].name).join(', ')}.`);
  const inst = institutions(kingdomId);
  const slots = researchSlots(inst);
  if (activeRows.length >= slots) throw new Error(`Você só pode conduzir ${slots} pesquisa(s) ao mesmo tempo (universidades, laboratórios e institutos aumentam o limite).`);
  const res = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId);
  if (res.gold < t.costGold) throw new Error(`Custo em ouro: ${t.costGold}.`);
  if (st.knowledge < t.costKnowledge) throw new Error(`Conhecimento insuficiente: ${t.costKnowledge} necessário (você tem ${Math.floor(st.knowledge)}).`);
  if (researcherId) {
    const r = db.prepare("SELECT * FROM researchers WHERE id = ? AND kingdom_id = ? AND status = 'ativo'").get(researcherId, kingdomId);
    if (!r) throw new Error('Pesquisador não encontrado.');
    if (activeRows.some(a => a.researcher_id === r.id)) throw new Error('Este pesquisador já está em outra pesquisa.');
  }
  const day = db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kingdomId).current_day;
  db.transaction(() => {
    db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(t.costGold, kingdomId);
    db.prepare('UPDATE tech_state SET knowledge = knowledge - ? WHERE kingdom_id = ?').run(t.costKnowledge, kingdomId);
    db.prepare('INSERT OR REPLACE INTO tech_research (kingdom_id, tech_key, status, days_remaining, days_total, researcher_id, started_day, source) VALUES (?,?,?,?,?,?,?,?)')
      .run(kingdomId, techKey, 'active', t.days, t.days, researcherId || null, day, 'pesquisa');
  })();
  hist(kingdomId, day, t.icon, `Iniciada a pesquisa "${t.name}".`);
  return { message: `Pesquisa de ${t.name} iniciada (${t.days} dias de trabalho, ajustados por orçamento e pesquisador).` };
}
function cancelResearch(kingdomId, techKey) {
  const r = db.prepare("SELECT * FROM tech_research WHERE kingdom_id = ? AND tech_key = ? AND status = 'active'").get(kingdomId, techKey);
  if (!r) throw new Error('Pesquisa não encontrada.');
  const t = T.BY_KEY[techKey];
  db.transaction(() => {
    db.prepare('UPDATE resources SET gold = gold + ? WHERE kingdom_id = ?').run(Math.round(t.costGold * 0.3), kingdomId);
    db.prepare('DELETE FROM tech_research WHERE id = ?').run(r.id);
  })();
  return { message: `Pesquisa interrompida. Devolvemos 30% do ouro (${Math.round(t.costGold * 0.3)}); o conhecimento investido se perdeu.` };
}
function setSettings(kingdomId, budget, priority) {
  ensureState(kingdomId);
  if (budget !== undefined) {
    if (!T.BUDGETS[budget]) throw new Error('Orçamento inválido.');
    db.prepare('UPDATE tech_state SET budget = ? WHERE kingdom_id = ?').run(budget, kingdomId);
  }
  if (priority !== undefined) {
    if (priority && !T.CATS[priority]) throw new Error('Prioridade inválida.');
    db.prepare('UPDATE tech_state SET priority = ? WHERE kingdom_id = ?').run(priority || '', kingdomId);
  }
  return { message: 'Política de pesquisa atualizada.' };
}

function speedFor(kingdomId, techRow, st, gov, edu, funded) {
  const t = T.BY_KEY[techRow.tech_key];
  let speed = T.BUDGETS[st.budget].speed * (funded ? 1 : 0.5);
  const parts = [`orçamento ${T.BUDGETS[st.budget].label} ×${T.BUDGETS[st.budget].speed}`];
  if (techRow.researcher_id) {
    const r = db.prepare("SELECT * FROM researchers WHERE id = ? AND status = 'ativo'").get(techRow.researcher_id);
    if (r) { let f = 1 + r.skill / 200 + (r.specialty === t.category ? 0.25 : 0); speed *= f; parts.push(`pesquisador ×${f.toFixed(2)}`); }
  }
  if (st.priority) { const f = st.priority === t.category ? 1.3 : 0.9; speed *= f; parts.push(`prioridade ×${f}`); }
  if (gov.includes(t.category)) { speed *= 1.2; parts.push('governo favorece ×1.2'); }
  speed *= 1 + edu / 400;
  try { const gm = require('./govEngine').researchMult(kingdomId); if (gm !== 1) { speed *= gm; parts.push(`regime ×${gm.toFixed(2)}`); } } catch (_e) { __kotDev(_e); /* noop */ }
  return { speed, parts };
}
function govFavored(kingdomId) {
  const k = db.prepare('SELECT government FROM kingdoms WHERE id = ?').get(kingdomId);
  const gov = require('./governmentsCatalog').getGovernment(k.government) || {};
  return [...(T.GOV_FAVORED[gov.category] || []), ...(T.GOV_FAVORED[k.government] || [])];
}

// ------------------------------------------------------------------
// Conclusao de pesquisa (sorteio com modificadores)
// ------------------------------------------------------------------
function successChance(kingdomId, techRow, inst) {
  const t = T.BY_KEY[techRow.tech_key];
  const st = getState(kingdomId);
  const k = db.prepare('SELECT stability FROM kingdoms WHERE id = ?').get(kingdomId);
  const mods = [{ label: 'Base', value: 70 }];
  if (techRow.researcher_id) { const r = db.prepare('SELECT skill FROM researchers WHERE id = ?').get(techRow.researcher_id); if (r) mods.push({ label: 'Pesquisador', value: Math.round(r.skill * 0.2) }); }
  if (inst.count) mods.push({ label: 'Instituições', value: inst.count * 2 });
  mods.push({ label: `Orçamento ${T.BUDGETS[st.budget].label}`, value: { baixo: 0, moderado: 3, alto: 6, muito_alto: 9 }[st.budget] });
  mods.push({ label: 'Estabilidade', value: Math.round((k.stability - 50) * 0.15) });
  mods.push({ label: `Complexidade (nível ${t.tier})`, value: -t.tier * 3 });
  if (t.risky) mods.push({ label: 'Pesquisa arriscada', value: -8 });
  const final = clamp(mods.reduce((s, m) => s + m.value, 0), 25, 95);
  return { mods, final };
}

function markDone(kingdomId, day, techKey, source) {
  db.prepare(`INSERT INTO tech_research (kingdom_id, tech_key, status, days_remaining, days_total, started_day, done_day, source)
              VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(kingdom_id, tech_key) DO UPDATE SET status='done', days_remaining=0, done_day=excluded.done_day, source=excluded.source`)
    .run(kingdomId, techKey, 'done', 0, 0, day, day, source);
}

function checkEra(kingdomId, day, notifications) {
  const st = getState(kingdomId);
  const done = doneKeys(kingdomId);
  const idx = eraIndexFor(techLevelOf(done));
  if (idx > st.era_index) {
    db.prepare('UPDATE tech_state SET era_index = ? WHERE kingdom_id = ?').run(idx, kingdomId);
    const era = T.ERAS[idx];
    const boom = rnd() < 0.5;
    if (boom) E().applyEffectToKingdom(kingdomId, { gold: 300, happiness: 2 });
    else E().applyEffectToKingdom(kingdomId, { happiness: -3, stability: -2 });
    const text = `${era.icon} O reino entrou na ${era.name}! ` + (boom ? 'Novas oportunidades geraram um surto de prosperidade (+300 ouro).' : 'A transição gerou DESEMPREGO TECNOLÓGICO e inquietação; escolas técnicas ajudam a requalificar trabalhadores.');
    hist(kingdomId, day, era.icon, text); notif(notifications, era.icon, 'alert', text);
  }
}

function createInvention(kingdomId, day, category, notifications) {
  const names = T.INVENTION_NAMES[category] || ['Invento Engenhoso', 'Aparato Curioso'];
  const name = `${pick(names)} de ${pick(PolCat.randomPerson().name.split(' ').slice(-1))}`;
  db.prepare('INSERT INTO inventions (kingdom_id, name, category, day) VALUES (?,?,?,?)').run(kingdomId, name, category, day);
  hist(kingdomId, day, '💡', `Nova invenção: ${name}.`);
  notif(notifications, '💡', 'success', `Nova invenção: ${name}! Decida o que fazer com ela na aba Tecnologia → Invenções.`);
}

function recoverLostTech(kingdomId, day, notifications) {
  const done = doneKeys(kingdomId);
  const active = new Set(db.prepare("SELECT tech_key FROM tech_research WHERE kingdom_id = ? AND status = 'active'").all(kingdomId).map(r => r.tech_key));
  const cands = T.TECHS.filter(t => !done.has(t.key) && !active.has(t.key) && t.tier <= 4 && t.requires.every(r => done.has(r) || (T.BY_KEY[r] && T.BY_KEY[r].tier <= 1)));
  if (!cands.length) return null;
  const t = pick(cands);
  markDone(kingdomId, day, t.key, 'perdida');
  db.prepare('UPDATE tech_state SET lost_recovered = lost_recovered + 1 WHERE kingdom_id = ?').run(kingdomId);
  hist(kingdomId, day, '📜', `Tecnologia esquecida recuperada: ${t.name}.`);
  notif(notifications, '📜', 'success', `TECNOLOGIA PERDIDA RECUPERADA: ${t.name}!`);
  return t;
}

function recoverLostTechPublic(kingdomId, day, notifications) { ensureState(kingdomId); return recoverLostTech(kingdomId, day, notifications || []); }

function completeResearch(kingdomId, row, day, notifications) {
  const t = T.BY_KEY[row.tech_key];
  const inst = institutions(kingdomId);
  const { mods, final } = successChance(kingdomId, row, inst);
  const roll = Math.round(rnd() * 100);
  const info = `(sorteio ${roll} vs chance ${final}%)`;
  const researcher = row.researcher_id ? db.prepare('SELECT * FROM researchers WHERE id = ?').get(row.researcher_id) : null;

  if (roll < final) {
    const eraBefore = getState(kingdomId).era_index;
    markDone(kingdomId, day, t.key, 'pesquisa');
    if (researcher) db.prepare('UPDATE researchers SET experience = experience + 8, skill = MIN(100, skill + 2), discoveries = discoveries + 1 WHERE id = ?').run(researcher.id);
    hist(kingdomId, day, t.icon, `Pesquisa concluída: ${t.name}.`);
    const extra = { roll, chance: final, researcher: researcher ? researcher.name : null };
    const un = T.TECH_UNLOCKS[t.key];
    if (rnd() < 0.12) { // tecnologia secundaria
      const done = doneKeys(kingdomId);
      const sec = T.TECHS.filter(x => x.category === t.category && !done.has(x.key) && x.tier <= t.tier + 1 && x.requires.every(r => done.has(r)));
      if (sec.length) { const s2 = pick(sec); markDone(kingdomId, day, s2.key, 'secundaria'); hist(kingdomId, day, s2.icon, `Tecnologia secundária descoberta: ${s2.name}.`); extra.secondary = { key: s2.key, name: s2.name, icon: s2.icon }; const rw2 = rewardFor(s2.key, 'secundaria'); applyReward(kingdomId, rw2); extra.secondaryReward = rw2; }
    }
    const invCount = db.prepare('SELECT COUNT(*) c FROM inventions WHERE kingdom_id = ?').get(kingdomId).c;
    if (rnd() < 0.18) { createInvention(kingdomId, day, t.category, notifications); const nv = db.prepare('SELECT name FROM inventions WHERE kingdom_id = ? ORDER BY id DESC LIMIT 1').get(kingdomId); if (nv && db.prepare('SELECT COUNT(*) c FROM inventions WHERE kingdom_id = ?').get(kingdomId).c > invCount) extra.invention = nv.name; }
    if (rnd() < 0.12) triggerDiscovery(kingdomId, day, notifications, true);
    const reward = rewardFor(t.key, 'pesquisa'); applyReward(kingdomId, reward);
    checkEra(kingdomId, day, notifications);
    const stNow = getState(kingdomId); if (stNow.era_index > eraBefore) { const e = T.ERAS[stNow.era_index]; extra.era = { name: e.name, icon: e.icon }; }
    recordCompletion(kingdomId, day, t.key, 'pesquisa', reward, extra);
    const unlockTxt = un ? ` Libera: ${[...un.buildings.map(b => Buildings.getDef(b).name), ...un.units].join(', ')}.` : '';
    notif(notifications, t.icon, 'success', `🔬 PESQUISA CONCLUÍDA: ${t.name} (${t.categoryName}, nível ${t.tier})! Recompensa: ${reward.text}.${unlockTxt}${extra.secondary ? ` Bônus: descoberta inesperada de ${extra.secondary.name}!` : ''} Escolha a próxima pesquisa para não deixar a academia parada.`);
    return;
  }
  const r = rnd();
  const modsText = mods.map(m => `${m.label} ${m.value > 0 ? '+' : ''}${m.value}%`).join('; ');
  if (r < 0.5) {
    db.prepare('UPDATE tech_research SET days_remaining = ?, days_total = ? WHERE id = ?').run(Math.ceil(t.days * 0.3), Math.ceil(t.days * 0.3), row.id);
    notif(notifications, '⏳', 'warning', `Pesquisa de ${t.name} ATRASADA ${info}: mais ${Math.ceil(t.days * 0.3)} dias. (${modsText})`);
  } else if (r < 0.8) {
    E().applyEffectToKingdom(kingdomId, { gold: -Math.round(t.costGold * 0.2) });
    db.prepare('UPDATE tech_research SET days_remaining = ?, days_total = ? WHERE id = ?').run(Math.ceil(t.days * 0.6), Math.ceil(t.days * 0.6), row.id);
    notif(notifications, '❌', 'warning', `Pesquisa de ${t.name} FALHOU ${info}. Experimento refeito: mais ${Math.ceil(t.days * 0.6)} dias e ${Math.round(t.costGold * 0.2)} ouro perdidos.`);
  } else {
    E().applyEffectToKingdom(kingdomId, { gold: -100, removeWorkers: 5, happiness: -1 });
    db.prepare('UPDATE tech_research SET days_remaining = ?, days_total = ? WHERE id = ?').run(Math.ceil(t.days * 0.5), Math.ceil(t.days * 0.5), row.id);
    if (researcher) {
      db.prepare('UPDATE researchers SET loyalty = MAX(0, loyalty - 12) WHERE id = ?').run(researcher.id);
    }
    const txt = `ACIDENTE na pesquisa de ${t.name} ${info}: ferimentos, 100 ouro em danos e mais ${Math.ceil(t.days * 0.5)} dias.`;
    hist(kingdomId, day, '💥', txt); notif(notifications, '💥', 'alert', txt);
  }
}

// ------------------------------------------------------------------
// Descobertas aleatorias
// ------------------------------------------------------------------
function triggerDiscovery(kingdomId, day, notifications, forceGood) {
  const inst = institutions(kingdomId);
  const nRes = db.prepare("SELECT COUNT(*) c FROM researchers WHERE kingdom_id = ? AND status = 'ativo'").get(kingdomId).c;
  const pool = T.DISCOVERIES.filter(d => d.key !== 'acidente_lab' || inst.labs > 0 || nRes > 0);
  const weights = pool.map(d => (d.key === 'acidente_lab' ? 0.4 : 1));
  let r = rnd() * weights.reduce((a, b) => a + b, 0), d = pool[0];
  for (let i = 0; i < pool.length; i++) { r -= weights[i]; if (r <= 0) { d = pool[i]; break; } }
  const p = clamp(d.p * 100 + nRes * 2 + inst.count * 2, 5, 95) / 100;
  const good = forceGood ? true : rnd() < p;
  const eff = good ? d.good : d.bad;
  const text = good ? d.goodText : d.badText;
  if (!text) return;
  const engineEff = {};
  for (const k of ['gold', 'food', 'iron', 'crystals', 'marble', 'silver', 'happiness', 'stability', 'population', 'removeWorkers']) if (eff[k] !== undefined) engineEff[k] = eff[k];
  if (Object.keys(engineEff).length) E().applyEffectToKingdom(kingdomId, engineEff);
  if (eff.knowledge) db.prepare('UPDATE tech_state SET knowledge = MAX(0, knowledge + ?) WHERE kingdom_id = ?').run(eff.knowledge, kingdomId);
  if (eff.reputation) db.prepare('UPDATE politics SET reputation = MIN(100, MAX(0, reputation + ?)) WHERE kingdom_id = ?').run(eff.reputation, kingdomId);
  if (eff.invention) createInvention(kingdomId, day, pick(Object.keys(T.INVENTION_NAMES)), notifications);
  if (eff.researcher) newResearcher(kingdomId, day, null, 'atraido', 60, 90);
  if (eff.lostTech) recoverLostTech(kingdomId, day, notifications);
  db.prepare('INSERT INTO tech_discoveries (kingdom_id, day, icon, title, text, good) VALUES (?,?,?,?,?,?)').run(kingdomId, day, d.icon, d.title, text, good ? 1 : 0);
  db.prepare('UPDATE tech_state SET discoveries_count = discoveries_count + 1 WHERE kingdom_id = ?').run(kingdomId);
  hist(kingdomId, day, d.icon, `${d.title}: ${text}`);
  notif(notifications, d.icon, good ? 'success' : 'warning', `${d.title}: ${text}`);
}

// ------------------------------------------------------------------
// Invencoes e patentes
// ------------------------------------------------------------------
function decideInvention(kingdomId, id, action) {
  const inv = db.prepare("SELECT * FROM inventions WHERE id = ? AND kingdom_id = ? AND status = 'nova'").get(id, kingdomId);
  if (!inv) throw new Error('Invenção não encontrada ou já decidida.');
  const day = db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kingdomId).current_day;
  const upd = (status, income, msg, eff) => {
    db.prepare('UPDATE inventions SET status = ?, income = ? WHERE id = ?').run(status, income, id);
    if (eff) E().applyEffectToKingdom(kingdomId, eff);
    hist(kingdomId, day, '💡', `${inv.name}: ${msg}`);
    return { message: `${inv.name}: ${msg}` };
  };
  if (action === 'patentear') {
    const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
    if (gold < 100) throw new Error('O registro da patente custa 100 de ouro.');
    E().applyEffectToKingdom(kingdomId, { gold: -100 });
    return upd('patenteada', 6, 'patenteada — rende cerca de 6 ouro por dia em royalties.');
  }
  if (action === 'licenciar') return upd('licenciada', 3, 'licenciada a outros — 3 ouro por dia e mais reputação.', { reputation: 1 });
  if (action === 'vender') { const g = Math.round(250 + rnd() * 250); return upd('vendida', 0, `vendida por ${g} de ouro.`, { gold: g }); }
  if (action === 'secreto') return upd('secreta', 0, 'mantida em segredo — gera +1 de conhecimento por dia.');
  if (action === 'compartilhar') return upd('compartilhada', 0, 'compartilhada com aliados — reputação e estabilidade aumentam.', { reputation: 3, stability: 1 });
  throw new Error('Ação inválida.');
}

// ------------------------------------------------------------------
// Espionagem cientifica
// ------------------------------------------------------------------
const FOCUS_BY_PERSONALITY = { militarista: 'militar', mercantil: 'comercio', expansionista: 'navegacao', diplomatico: 'governo', isolacionista: 'agricultura' };
function aiOverview(kingdomId) {
  const rows = db.prepare('SELECT * FROM ai_kingdoms').all();
  const upd = db.prepare('UPDATE ai_kingdoms SET tech_focus = ? WHERE id = ?');
  return rows.map(k => {
    if (!k.tech_focus) { k.tech_focus = FOCUS_BY_PERSONALITY[k.personality] || 'agricultura'; upd.run(k.tech_focus, k.id); }
    const era = T.ERAS[eraIndexFor(k.tech_level)];
    return { id: k.id, name: k.name, color: k.color, symbol: k.banner_symbol, personality: k.personality, level: Math.round(k.tech_level), focus: k.tech_focus, focusName: T.CATS[k.tech_focus].name, focusIcon: T.CATS[k.tech_focus].icon, era: era.name, eraIcon: era.icon };
  });
}
function spy(kingdomId, aiId) {
  const st = getState(kingdomId);
  const k = db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kingdomId);
  if (k.current_day - st.last_spy_day < 8) throw new Error('Seus espiões precisam de 8 dias entre missões.');
  const ai = aiOverview(kingdomId).find(a => a.id === Number(aiId));
  if (!ai) throw new Error('Reino não encontrado.');
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  if (gold < 200) throw new Error('A missão de espionagem custa 200 de ouro.');
  db.prepare('UPDATE resources SET gold = gold - 200 WHERE kingdom_id = ?').run(kingdomId);
  db.prepare('UPDATE tech_state SET last_spy_day = ? WHERE kingdom_id = ?').run(k.current_day, kingdomId);
  const inst = institutions(kingdomId);
  const chance = clamp(40 + inst.schools * 3 + (ai.personality === 'isolacionista' ? -10 : 0) + (ai.personality === 'diplomatico' ? 8 : 0), 15, 80);
  const roll = Math.round(rnd() * 100);
  const done = doneKeys(kingdomId);
  const myLevel = techLevelOf(done);
  if (roll < chance) {
    const maxTier = Math.floor(ai.level / 12) + 1;
    const cands = T.TECHS.filter(t => !done.has(t.key) && t.tier <= maxTier && t.requires.every(r => done.has(r)))
      .sort((a, b) => (a.category === ai.focus ? -1 : 0) - (b.category === ai.focus ? -1 : 0) || a.tier - b.tier);
    if (ai.level <= myLevel * 0.5 || !cands.length) return { message: `Missão bem-sucedida (sorteio ${roll} < ${chance}%), mas ${ai.name} não tem nada que você já não tenha superado.` };
    const t = cands[0];
    markDone(kingdomId, k.current_day, t.key, 'roubada');
    db.prepare('UPDATE tech_state SET spies_done = spies_done + 1 WHERE kingdom_id = ?').run(kingdomId);
    hist(kingdomId, k.current_day, '🕵️', `Espiões roubaram a tecnologia "${t.name}" de ${ai.name}.`);
    checkEra(kingdomId, k.current_day, []);
    return { message: `Espionagem BEM-SUCEDIDA (sorteio ${roll} < ${chance}%): você obteve "${t.name}" de ${ai.name}!` };
  }
  const r2 = rnd();
  if (r2 < 0.4) {
    db.prepare('UPDATE politics SET reputation = MAX(0, reputation - 4) WHERE kingdom_id = ?').run(kingdomId);
    hist(kingdomId, k.current_day, '🕵️', `Espiões flagrados em ${ai.name}: incidente diplomático.`);
    return { message: `Espiões FLAGRADOS (sorteio ${roll} ≥ ${chance}%): incidente diplomático e −4 de reputação.` };
  }
  return { message: `A missão FALHOU (sorteio ${roll} ≥ ${chance}%): os espiões voltaram de mãos vazias.` };
}

// ------------------------------------------------------------------
// Tick diario
// ------------------------------------------------------------------
function advanceDay(kingdomId, day) {
  const notifications = [];
  ensureState(kingdomId);
  const st = getState(kingdomId);
  const pop = db.prepare('SELECT total FROM population WHERE kingdom_id = ?').get(kingdomId);
  const k = db.prepare('SELECT stability FROM kingdoms WHERE id = ?').get(kingdomId);
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  const done = doneKeys(kingdomId);
  const inst = institutions(kingdomId);
  const edu = educationOf(kingdomId, inst, pop.total, done);
  const mods = getModifiers(kingdomId);
  const researchers = db.prepare("SELECT * FROM researchers WHERE kingdom_id = ? AND status = 'ativo'").all(kingdomId);
  const invRows = db.prepare("SELECT * FROM inventions WHERE kingdom_id = ? AND status IN ('patenteada','licenciada','secreta')").all(kingdomId);

  // 1) conhecimento do dia
  const fromRes = researchers.reduce((s, r) => s + r.skill / 40, 0);
  const fromInv = invRows.filter(i => i.status === 'secreta').length;
  const popular = 0.5 + pop.total / 1000; // saber popular basico
  const production = (popular + inst.knowledge + fromRes + fromInv) * (1 + mods.knowledgePct / 100);
  db.prepare('UPDATE tech_state SET knowledge = knowledge + ? WHERE kingdom_id = ?').run(production, kingdomId);

  // 2) custos: orcamento + salarios
  const active = db.prepare("SELECT * FROM tech_research WHERE kingdom_id = ? AND status = 'active'").all(kingdomId);
  const salary = researchers.length * 2;
  const budgetCost = active.length ? T.BUDGETS[st.budget].dailyCost : 0;
  const totalCost = salary + budgetCost;
  const funded = gold >= totalCost;
  if (totalCost > 0) E().applyEffectToKingdom(kingdomId, { gold: -Math.min(gold, totalCost) });
  if (!funded && day % 10 === 0) notif(notifications, '🔬', 'warning', 'Faltou ouro para o orçamento de pesquisa: o ritmo caiu pela metade.');

  // 3) renda de invencoes
  const income = invRows.reduce((s, i) => s + i.income, 0);
  if (income > 0) E().applyEffectToKingdom(kingdomId, { gold: Math.round(income) });

  // 4) progresso das pesquisas
  const favored = govFavored(kingdomId);
  for (const row of active) {
    const { speed } = speedFor(kingdomId, row, st, favored, edu.index, funded);
    const left = row.days_remaining - speed;
    if (left <= 0) completeResearch(kingdomId, row, day, notifications);
    else db.prepare('UPDATE tech_research SET days_remaining = ? WHERE id = ?').run(left, row.id);
  }

  // 4b) academia parada: sem nada sendo pesquisado há tempo (aviso a cada 10 dias, só se houver algo para pesquisar)
  if (day % 10 === 0 && !db.prepare("SELECT 1 FROM tech_research WHERE kingdom_id = ? AND status = 'active'").get(kingdomId)) {
    const doneNow = doneKeys(kingdomId); const avail = T.TECHS.filter(x => !doneNow.has(x.key) && x.requires.every(r => doneNow.has(r)));
    if (avail.length) notif(notifications, '🔬', 'warning', `Nenhuma pesquisa em andamento! Há ${avail.length} tecnologia(s) disponíveis (ex.: ${avail.slice(0, 2).map(x => x.name).join(', ')}). Abra Tecnologia e escolha uma — pesquisas concluídas rendem recompensa.`);
  }

  // 5) descobertas aleatorias
  const discP = Math.min(0.03, 0.003 + researchers.length * 0.0015 + inst.labs * 0.002 + inst.institutes * 0.003);
  if (rnd() < discP) triggerDiscovery(kingdomId, day, notifications, false);

  // 6) fuga / atracao de cerebros, formandos
  const bad = k.stability < 35 || st.budget === 'baixo' || gold < 30;
  if (researchers.length && bad && rnd() < 0.005 * researchers.length) {
    const r = pick(researchers);
    db.prepare("UPDATE researchers SET status = 'saiu' WHERE id = ?").run(r.id);
    db.prepare('UPDATE tech_research SET researcher_id = NULL WHERE researcher_id = ?').run(r.id);
    const t = `FUGA DE CÉREBROS: ${r.name} deixou o reino por falta de condições (estabilidade, orçamento ou salários).`;
    hist(kingdomId, day, '🧳', t); notif(notifications, '🧳', 'warning', t);
  }
  if (!bad && (st.budget === 'alto' || st.budget === 'muito_alto') && inst.count > 0 && researchers.length < maxResearchers(inst) && rnd() < 0.004) {
    const name = newResearcher(kingdomId, day, null, 'atraido', 50, 85);
    const t = `${name}, um cientista estrangeiro, foi atraído pelo ambiente de pesquisa do reino.`;
    hist(kingdomId, day, '🎓', t); notif(notifications, '🎓', 'success', t);
  }
  if (edu.index >= 35 && inst.schools > 0 && researchers.length < maxResearchers(inst) && rnd() < 0.003 + edu.index / 30000) {
    const name = newResearcher(kingdomId, day, null, 'formado', 30, 65);
    const t = `${name} se formou nas escolas do reino e virou pesquisador(a).`;
    hist(kingdomId, day, '🎓', t); notif(notifications, '🎓', 'info', t);
  }

  // 7) conhecimento perdido
  if (done.size >= 6 && rnd() < 0.0015 / (1 + inst.preserves * 0.8)) {
    const leaves = [...done].map(k2 => T.BY_KEY[k2]).filter(t => t && t.tier >= 2 && !T.TECHS.some(o => done.has(o.key) && o.requires.includes(t.key)));
    if (leaves.length) {
      const t = pick(leaves);
      db.prepare('DELETE FROM tech_research WHERE kingdom_id = ? AND tech_key = ?').run(kingdomId, t.key);
      db.prepare('UPDATE tech_state SET tech_lost = tech_lost + 1 WHERE kingdom_id = ?').run(kingdomId);
      const txt = `CONHECIMENTO PERDIDO: a técnica "${t.name}" foi esquecida. Arquivos e bibliotecas protegem contra isso.`;
      hist(kingdomId, day, '🔥', txt); notif(notifications, '🔥', 'alert', txt);
    }
  }
  return notifications;
}

// ------------------------------------------------------------------
// Visao para a interface
// ------------------------------------------------------------------
function getOverview(kingdomId) {
  ensureState(kingdomId);
  const st = getState(kingdomId);
  const pop = db.prepare('SELECT total FROM population WHERE kingdom_id = ?').get(kingdomId);
  const done = doneKeys(kingdomId);
  const rows = db.prepare('SELECT * FROM tech_research WHERE kingdom_id = ?').all(kingdomId);
  const rowBy = Object.fromEntries(rows.map(r => [r.tech_key, r]));
  const active = new Set(rows.filter(r => r.status === 'active').map(r => r.tech_key));
  const inst = institutions(kingdomId);
  const edu = educationOf(kingdomId, inst, pop.total, done);
  const mods = getModifiers(kingdomId);
  const researchers = db.prepare("SELECT * FROM researchers WHERE kingdom_id = ? AND status = 'ativo' ORDER BY skill DESC").all(kingdomId);
  const assigned = Object.fromEntries(rows.filter(r => r.status === 'active' && r.researcher_id).map(r => [r.researcher_id, r.tech_key]));
  const favored = govFavored(kingdomId);
  const funded = true;
  const level = techLevelOf(done);
  const eraIdx = eraIndexFor(level);
  const nextEra = T.ERAS[eraIdx + 1] || null;
  const fromRes = researchers.reduce((s, r) => s + r.skill / 40, 0);
  const inv = db.prepare('SELECT * FROM inventions WHERE kingdom_id = ? ORDER BY id DESC').all(kingdomId);
  const techs = T.TECHS.map(t => {
    const status = techStatus(t, done, active);
    const r = rowBy[t.key];
    const un = T.TECH_UNLOCKS[t.key];
    return { key: t.key, name: t.name, icon: t.icon, category: t.category, categoryName: t.categoryName, tier: t.tier, status, combo: t.combo, risky: t.risky,
      costGold: t.costGold, costKnowledge: t.costKnowledge, days: t.days, effects: t.effects, description: t.description,
      requires: t.requires.map(k => ({ key: k, name: T.BY_KEY[k].name, done: done.has(k) })),
      unlocks: un ? { buildings: un.buildings.map(b => Buildings.getDef(b).name), units: un.units } : null,
      source: r && r.status === 'done' ? r.source : null, daysRemaining: r && r.status === 'active' ? Math.ceil(r.days_remaining) : 0, daysTotal: r ? r.days_total : 0 };
  });
  const activeList = rows.filter(r => r.status === 'active').map(r => {
    const t = T.BY_KEY[r.tech_key]; const sp = speedFor(kingdomId, r, st, favored, edu.index, funded);
    const ch = successChance(kingdomId, r, inst);
    const rs = r.researcher_id ? db.prepare('SELECT name FROM researchers WHERE id = ?').get(r.researcher_id) : null;
    return { key: t.key, name: t.name, icon: t.icon, daysRemaining: Math.ceil(r.days_remaining), daysTotal: r.days_total, speed: Math.round(sp.speed * 100) / 100, speedParts: sp.parts,
      chance: ch.final, chanceMods: ch.mods, researcher: rs ? rs.name : null, risky: t.risky };
  });
  return {
    knowledge: Math.floor(st.knowledge), knowledgePerDay: Math.round(((0.5 + pop.total / 1000 + inst.knowledge + fromRes + inventionsSecret(kingdomId)) * (1 + mods.knowledgePct / 100)) * 10) / 10,
    knowledgeBreakdown: { popular: Math.round((0.5 + pop.total / 1000) * 10) / 10, instituicoes: Math.round(inst.knowledge * 10) / 10, pesquisadores: Math.round(fromRes * 10) / 10, bonusPct: Math.round(mods.knowledgePct) },
    techLevel: level, techsDone: done.size, techsTotal: T.TECHS.length,
    era: { ...T.ERAS[eraIdx], index: eraIdx, magic: magicEra(done), next: nextEra ? { name: nextEra.name, icon: nextEra.icon, need: nextEra.min - level } : null },
    settings: { budget: st.budget, priority: st.priority, budgets: T.BUDGETS, dailyCost: (activeList.length ? T.BUDGETS[st.budget].dailyCost : 0) + researchers.length * 2 },
    slots: researchSlots(inst), institutions: inst, favored: favored.map(c => T.CATS[c] && T.CATS[c].name).filter(Boolean),
    categories: T.CAT_KEYS.map(c => ({ key: c, name: T.CATS[c].name, icon: T.CATS[c].icon, done: T.TECHS.filter(t => t.category === c && done.has(t.key)).length, total: T.CATS[c].list.length })),
    techs, active: activeList, education: edu,
    researchers: researchers.map(r => ({ id: r.id, name: r.name, age: r.age, sex: r.sex, specialty: r.specialty, specialtyName: T.CATS[r.specialty].name, specialtyIcon: T.CATS[r.specialty].icon,
      skill: r.skill, experience: r.experience, loyalty: r.loyalty, discoveries: r.discoveries, origin: r.origin, assignedTo: assigned[r.id] ? T.BY_KEY[assigned[r.id]].name : null })),
    maxResearchers: maxResearchers(inst),
    inventions: inv, discoveries: db.prepare('SELECT * FROM tech_discoveries WHERE kingdom_id = ? ORDER BY id DESC LIMIT 25').all(kingdomId),
    kingdoms: aiOverview(kingdomId),
    history: db.prepare("SELECT * FROM history_events WHERE kingdom_id = ? AND category = 'ciencia' ORDER BY id DESC LIMIT 40").all(kingdomId),
    completions: completionsView(kingdomId, true),
    modifiers: mods, counters: { discoveries: st.discoveries_count, spies: st.spies_done, lostRecovered: st.lost_recovered, techLost: st.tech_lost },
  };
}

function inventionsSecret(kingdomId) { return db.prepare("SELECT COUNT(*) c FROM inventions WHERE kingdom_id = ? AND status = 'secreta'").get(kingdomId).c; }

function getSnapshotFields(kingdomId) {
  const st = db.prepare('SELECT * FROM tech_state WHERE kingdom_id = ?').get(kingdomId);
  const done = doneKeys(kingdomId);
  const level = techLevelOf(done);
  const byCat = {};
  for (const k of done) { const t = T.BY_KEY[k]; if (t) byCat[t.category] = (byCat[t.category] || 0) + 1; }
  return {
    techsDone: done.size, techLevel: level, eraIndex: eraIndexFor(level), knowledge: st ? Math.floor(st.knowledge) : 0, techByCategory: byCat,
    researchersCount: db.prepare("SELECT COUNT(*) c FROM researchers WHERE kingdom_id = ? AND status = 'ativo'").get(kingdomId).c,
    inventionsCount: db.prepare('SELECT COUNT(*) c FROM inventions WHERE kingdom_id = ?').get(kingdomId).c,
    patentsCount: db.prepare("SELECT COUNT(*) c FROM inventions WHERE kingdom_id = ? AND status IN ('patenteada','licenciada')").get(kingdomId).c,
    discoveriesCount: st ? st.discoveries_count : 0, lostRecovered: st ? st.lost_recovered : 0, spiesDone: st ? st.spies_done : 0,
  };
}

module.exports = {
  completionsView, markCompletionsSeen, rewardFor,
  ensureState, getModifiers, advanceDay, getOverview, getSnapshotFields, startResearch, cancelResearch, setSettings, hireResearcher,
  recoverLostTechPublic, decideInvention, spy, buildingLockedBy, unitLockedBy, aiOverview, eraIndexFor,
};
