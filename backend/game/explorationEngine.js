// game/explorationEngine.js
// Motor de exploracao: nevoa de guerra (5 niveis), segredos do mundo,
// expedicoes (com sorteios, eventos e decisoes), cadeias de descobertas,
// cartografia, bestiario, artefatos, recursos raros, projetos e missoes.
// Usa require preguicoso dos outros motores (sem dependencia circular).

const db = require('../database/db');
const C = require('./explorationCatalog');
const T = require('./techCatalog');
const Buildings = require('./buildingsCatalog');
const PolCat = require('./politicsCatalog');
const Characters = require('./charactersCatalog');

const E = () => require('./gameEngine');
const TE = () => require('./techEngine');
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const rnd = Math.random;
const pick = (a) => a[Math.floor(rnd() * a.length)];
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const SPECIES_BY_KEY = Object.fromEntries(C.SPECIES.map(s => [s.key, s]));
const ARTIFACT_BY_KEY = Object.fromEntries(C.ARTIFACTS.map(a => [a.key, a]));
const TERRAIN_DANGER = { oceano: 3, montanha: 3, deserto: 3, congelada: 4, vulcanica: 4, selva: 3, pantano: 3, magico: 3, tundra: 2, floresta: 2, colina: 1, planicie: 1, vale: 1, costa: 2, antigas: 3, ruinas: 3 };

function hist(kingdomId, day, icon, title) {
  db.prepare('INSERT INTO history_events (kingdom_id, year, icon, title, category) VALUES (?, ?, ?, ?, ?)')
    .run(kingdomId, E().getYear(day), icon, title, 'exploracao');
}
const notif = (list, icon, category, message) => list.push({ icon, category, message });
const kingdomDay = (kingdomId) => db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kingdomId).current_day;

// ------------------------------------------------------------------
// Territorio e conhecimento
// ------------------------------------------------------------------
const tileById = (id) => db.prepare('SELECT id, row, col, terrain FROM territories WHERE id = ?').get(id);
const tilesIn = (row, col, r) => db.prepare('SELECT id, row, col, terrain FROM territories WHERE row BETWEEN ? AND ? AND col BETWEEN ? AND ?').all(row - r, row + r, col - r, col + r);
const cheb = (a, b) => Math.max(Math.abs(a.row - b.row), Math.abs(a.col - b.col));

function raiseKnowledge(kingdomId, tiles, levelFn) {
  const up = db.prepare('INSERT INTO region_knowledge (kingdom_id, territory_id, level) VALUES (?,?,?) ON CONFLICT(kingdom_id, territory_id) DO UPDATE SET level = MAX(level, excluded.level)');
  db.transaction(() => { for (const t of tiles) { const lv = typeof levelFn === 'function' ? levelFn(t) : levelFn; if (lv >= 2) up.run(kingdomId, t.id, lv); } })();
}
function knowledgeLevel(kingdomId, territoryId) {
  const r = db.prepare('SELECT level FROM region_knowledge WHERE kingdom_id = ? AND territory_id = ?').get(kingdomId, territoryId);
  return r ? r.level : 1;
}
function syncOwned(kingdomId) {
  db.prepare('INSERT INTO region_knowledge (kingdom_id, territory_id, level) SELECT ?, id, 5 FROM territories WHERE owner_kingdom_id = ? ON CONFLICT(kingdom_id, territory_id) DO UPDATE SET level = 5').run(kingdomId, kingdomId);
}

// ------------------------------------------------------------------
// Segredos do mundo (sitios)
// ------------------------------------------------------------------
const DEPOSIT_BY_TERRAIN = { montanha: ['iron', 'stone', 'coal', 'copper'], colina: ['stone', 'copper', 'silver'], vulcanica: ['iron', 'coal', 'crystals'], deserto: ['crystals', 'stone', 'silver'], tundra: ['iron', 'stone'], planicie: ['stone', 'copper'], floresta: ['iron'] };
const RARE_BY_TERRAIN = { vulcanica: ['minerio_vulcanico', 'fragmento_draconico', 'ferro_negro'], magico: ['cristal_arcano', 'cristal_de_mana', 'pedra_lunar', 'cristal_astral'], oceano: ['perola_abissal'], congelada: ['minerio_celestial', 'cristal_astral'], montanha: ['ferro_negro', 'minerio_celestial'], antigas: ['essencia_espiritual', 'metal_vivo'], floresta: ['madeira_ancestral'] };
const RES_MOD = { iron: 'ironPct', stone: 'stonePct', coal: 'coalPct', copper: 'copperPct', silver: 'silverPct', crystals: 'crystalsPct', gold: 'goldPct' };
const RES_NAME = { iron: 'ferro', stone: 'pedra', coal: 'carvão', copper: 'cobre', silver: 'prata', crystals: 'cristais', marble: 'mármore', gold: 'ouro' };

function siteWeight(type, terrain) {
  const def = C.SITE_TYPES[type];
  if (terrain === 'oceano' && def.w.oceano === undefined) return 0;
  if (def.sea && !['oceano', 'costa'].includes(terrain)) return 0;
  return def.weight * (def.w[terrain] !== undefined ? def.w[terrain] : 0.25);
}
function pickSiteType(terrain, only) {
  const types = (only || Object.keys(C.SITE_TYPES)).map(t => [t, siteWeight(t, terrain)]).filter(x => x[1] > 0);
  if (!types.length) return null;
  let r = rnd() * types.reduce((s, x) => s + x[1], 0);
  for (const [t, w] of types) { r -= w; if (r <= 0) return t; }
  return types[0][0];
}
function makeSiteData(type, terrain) {
  const d = { danger: ri(1, 3) + (['portal', 'civilizacao', 'toca_criatura'].includes(type) ? 1 : 0) };
  if (type === 'deposito' || type === 'mina_antiga') { d.resource = pick(DEPOSIT_BY_TERRAIN[terrain] || ['stone', 'iron']); d.size = ri(1, 3); }
  if (type === 'toca_criatura') { const c = C.SPECIES.filter(s => s.kind === 'fauna' && s.terrains.includes(terrain)); d.species = (c.length ? pick(c) : pick(C.SPECIES.filter(s => s.kind === 'fauna'))).key; d.danger = SPECIES_BY_KEY[d.species].danger; }
  if (type === 'flora_rara') { const c = C.SPECIES.filter(s => s.kind === 'flora' && s.terrains.includes(terrain)); d.species = (c.length ? pick(c) : pick(C.SPECIES.filter(s => s.kind === 'flora'))).key; }
  if (type === 'rare_resource') d.res = pick(RARE_BY_TERRAIN[terrain] || Object.keys(C.RARE_RESOURCES));
  if (type === 'artefato_local') d.artifact = pick(C.ARTIFACTS).key;
  if (type === 'tesouro') d.gold = ri(150, 600);
  if (type === 'naufragio') d.gold = ri(100, 400);
  if (type === 'civilizacao') d.civ = `${pick(C.SITE_NAMES_A)}-${pick(C.SITE_NAMES_B)}`;
  return d;
}
function siteName(type) {
  const base = { deposito: 'Veio de', mina_antiga: 'Mina de', ruina: 'Ruínas de', cidade_abandonada: 'Cidade perdida de', templo: 'Templo de', inscricao: 'Inscrições de', mapa_antigo: 'Mapa de', artefato_local: 'Câmara de', civilizacao: 'Vestígios de', tecnologia_perdida: 'Oficina de', tesouro: 'Tesouro de', toca_criatura: 'Covil de', flora_rara: 'Jardim de', fonte: 'Fonte de', rare_resource: 'Depósito de', portal: 'Portal de', fenomeno_magico: 'Clarão de', naufragio: 'Naufrágio de' }[type] || 'Local de';
  return `${base} ${pick(C.SITE_NAMES_A)}-${pick(C.SITE_NAMES_B)}`;
}
function seedWorldSites() {
  if (db.prepare('SELECT COUNT(*) c FROM world_sites').get().c > 0) return;
  const tiles = db.prepare('SELECT id, row, col, terrain FROM territories').all();
  const ins = db.prepare('INSERT INTO world_sites (territory_id, type, name, data_json) VALUES (?,?,?,?)');
  const P = { oceano: 0.015, magico: 0.3, ruinas: 0.35, antigas: 0.35, vulcanica: 0.14, montanha: 0.08, costa: 0.05 };
  let n = 0;
  db.transaction(() => {
    for (const t of tiles) {
      if (rnd() >= (P[t.terrain] !== undefined ? P[t.terrain] : 0.055)) continue;
      const type = pickSiteType(t.terrain, Object.keys(C.SITE_TYPES).filter(x => !['inscricao', 'templo', 'civilizacao', 'tecnologia_perdida'].includes(x) || rnd() < 0.15));
      if (!type) continue;
      ins.run(t.id, type, siteName(type), JSON.stringify(makeSiteData(type, t.terrain))); n++;
    }
  })();
  if (n) console.log(`🗝️  ${n} segredos espalhados pelo mundo.`);
}
function spawnFollowUp(kingdomId, parent, nextType, day) {
  const pt = tileById(parent.territory_id);
  const cands = tilesIn(pt.row, pt.col, 12).filter(t => cheb(t, pt) >= 4 && siteWeight(nextType, t.terrain) > 0 && !db.prepare('SELECT 1 FROM world_sites WHERE territory_id = ?').get(t.id));
  if (!cands.length) return null;
  const t = pick(cands);
  const data = makeSiteData(nextType, t.terrain);
  const r = db.prepare('INSERT INTO world_sites (territory_id, type, name, data_json, parent_id) VALUES (?,?,?,?,?)').run(t.id, nextType, siteName(nextType), JSON.stringify(data), parent.id);
  db.prepare('INSERT OR IGNORE INTO kingdom_sites (kingdom_id, site_id, status, day) VALUES (?,?,?,?)').run(kingdomId, r.lastInsertRowid, 'avistado', day);
  raiseKnowledge(kingdomId, [t], 2);
  return { id: r.lastInsertRowid, tile: t, type: nextType };
}

// ------------------------------------------------------------------
// Inicializacao
// ------------------------------------------------------------------
function ensureInit(kingdomId) {
  seedWorldSites();
  if (db.prepare('SELECT 1 FROM exploration_state WHERE kingdom_id = ?').get(kingdomId)) return;
  const k = db.prepare('SELECT territory_id FROM kingdoms WHERE id = ?').get(kingdomId);
  if (!k) return;
  db.prepare('INSERT INTO exploration_state (kingdom_id) VALUES (?)').run(kingdomId);
  const cap = tileById(k.territory_id);
  if (cap) raiseKnowledge(kingdomId, tilesIn(cap.row, cap.col, 7), t => (cheb(t, cap) <= 4 ? 4 : 3));
  syncOwned(kingdomId);
  const day = kingdomDay(kingdomId);
  hist(kingdomId, day, '🗺️', 'O reino começou a mapear as terras ao seu redor; o resto do mundo permanece desconhecido.');
  for (let i = 0; i < 2; i++) createExplorer(kingdomId, day, pick(['explorador', 'guia', 'cartografo', 'aventureiro']), 'inicial', 35, 60);
}

// ------------------------------------------------------------------
// Exploradores (personagens integrados ao sistema geral)
// ------------------------------------------------------------------
function createExplorer(kingdomId, day, specialty, origin, minSkill = 30, maxSkill = 75) {
  const spec = C.SPECIALTIES[specialty];
  const c = Characters.generateCitizen();
  const skills = {};
  for (const s of C.SKILLS) skills[s] = ri(12, 42);
  skills[spec.main] = ri(minSkill, maxSkill);
  skills.exploracao = Math.max(skills.exploracao, ri(minSkill - 10, maxSkill - 10));
  const character = db.prepare(`INSERT INTO characters (kingdom_id, name, role, icon, age, sex, personality, attributes_json, bio, wealth, influence, status, birthplace, loyalty, reputation)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(kingdomId, c.name, spec.name, spec.icon, ri(22, 55), c.sex, c.personality, JSON.stringify(c.attributes),
    `${c.name} vive para explorar terras desconhecidas como ${spec.name.toLowerCase()}.`, ri(10, 100), ri(2, 20), 'ativo', c.birthplace, ri(45, 85), ri(20, 60));
  const cid = character.lastInsertRowid;
  const e = db.prepare(`INSERT INTO explorers (kingdom_id, character_id, name, age, sex, specialty, skills_json, courage, luck, joined_day) VALUES (?,?,?,?,?,?,?,?,?,?)`)
    .run(kingdomId, cid, c.name, ri(22, 55), c.sex, specialty, JSON.stringify(skills), ri(30, 85), ri(20, 80), day);
  db.prepare('INSERT INTO character_history (character_id, day, icon, title) VALUES (?, ?, ?, ?)').run(cid, day, spec.icon, `Entrou para o reino como ${spec.name.toLowerCase()} (${origin}).`);
  return { id: e.lastInsertRowid, name: c.name };
}
const explorerSkills = (row) => JSON.parse(row.skills_json);
const maxExplorers = (kingdomId) => 4 + outpostTotals(kingdomId).count * 2;

function hireExplorer(kingdomId, specialty) {
  ensureInit(kingdomId);
  if (!C.SPECIALTIES[specialty]) throw new Error('Especialidade inválida.');
  const n = db.prepare("SELECT COUNT(*) c FROM explorers WHERE kingdom_id = ? AND status IN ('ativo','em_expedicao')").get(kingdomId).c;
  if (n >= maxExplorers(kingdomId)) throw new Error(`Limite de ${maxExplorers(kingdomId)} exploradores. Postos avançados aumentam o limite.`);
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  if (gold < 120) throw new Error('Contratar um explorador custa 120 de ouro.');
  db.prepare('UPDATE resources SET gold = gold - 120 WHERE kingdom_id = ?').run(kingdomId);
  const r = createExplorer(kingdomId, kingdomDay(kingdomId), specialty, 'contratado');
  return { message: `${r.name} agora serve o reino como ${C.SPECIALTIES[specialty].name.toLowerCase()} (também aparece na aba Personagens).` };
}

// ------------------------------------------------------------------
// Bonus de tecnologia e postos avancados
// ------------------------------------------------------------------
function techCount(kingdomId, cats) {
  const done = new Set(db.prepare("SELECT tech_key FROM tech_research WHERE kingdom_id = ? AND status = 'done'").all(kingdomId).map(r => r.tech_key));
  return { n: T.TECHS.filter(t => cats.includes(t.category) && done.has(t.key)).length, done };
}
function techSkillBonus(kingdomId, skill) {
  const m = { medicina: [['medicina'], 1.5], engenharia: [['engenharia', 'construcao'], 1.2], navegacao: [['navegacao'], 1.5], combate: [['militar', 'defesa'], 1.2], magia: [['magia'], 2], ciencia: [['ciencia'], 1.2], exploracao: [['exploracao', 'navegacao'], 1.0], cartografia: [['navegacao'], 1.5], sobrevivencia: [['agricultura', 'medicina'], 0.6] }[skill];
  if (!m) return 0;
  return techCount(kingdomId, m[0]).n * m[1];
}
function outpostTotals(kingdomId) {
  const tot = { range: 0, safety: 0, speed: 0, reveal: 0, mapAccuracy: 0, count: 0 };
  for (const b of E().getActiveWithStats(kingdomId)) {
    const ex = b.def.exploration; if (!ex) continue;
    tot.count++;
    for (const k of Object.keys(ex)) tot[k] = (tot[k] || 0) + ex[k] * b.row.level;
  }
  return tot;
}
function maxRange(kingdomId, transport) {
  return transport.range + techCount(kingdomId, ['navegacao', 'transporte']).n * 1.5 + outpostTotals(kingdomId).range;
}
function ownedTiles(kingdomId) { return db.prepare('SELECT id, row, col FROM territories WHERE owner_kingdom_id = ?').all(kingdomId); }
function distanceFromKingdom(kingdomId, tile) {
  const own = ownedTiles(kingdomId);
  if (!own.length) return 0;
  return Math.min(...own.map(o => cheb(o, tile)));
}
function mapAccuracyAt(kingdomId, tile) {
  let best = 0;
  for (const m of db.prepare('SELECT * FROM exp_maps WHERE kingdom_id = ?').all(kingdomId)) {
    if (cheb({ row: m.center_row, col: m.center_col }, tile) <= m.radius) best = Math.max(best, m.accuracy);
  }
  return best;
}

// ------------------------------------------------------------------
// Expedicoes: criacao
// ------------------------------------------------------------------
function transportAvailable(kingdomId, key) {
  const t = C.TRANSPORTS[key];
  if (!t.tech) return { ok: true };
  const done = techCount(kingdomId, []).done;
  return done.has(t.tech) ? { ok: true } : { ok: false, tech: T.BY_KEY[t.tech].name };
}
function launchExpedition(kingdomId, o) {
  ensureInit(kingdomId);
  const type = C.EXPEDITION_TYPES[o.type]; const transport = C.TRANSPORTS[o.transport];
  if (!type) throw new Error('Tipo de expedição inválido.');
  if (!transport) throw new Error('Transporte inválido.');
  const av = transportAvailable(kingdomId, o.transport);
  if (!av.ok) throw new Error(`🔒 Este transporte requer a tecnologia "${av.tech}".`);
  const target = tileById(o.targetId);
  if (!target) throw new Error('Destino inválido.');
  const sea = ['oceano', 'costa'].includes(target.terrain);
  if (transport.sea && !transport.land && !sea) throw new Error('Barcos e navios só alcançam mares e costas.');
  if (!transport.sea && target.terrain === 'oceano') throw new Error('Para o mar aberto é preciso um barco, navio ou meio mágico.');
  const members = Math.max(3, Math.min(40, Math.round(Number(o.members) || 0)));
  const supplyLevel = ['minimo', 'normal', 'farto'].includes(o.supply) ? o.supply : 'normal';
  const equipment = o.equipment === 'reforcado' ? 'reforcado' : 'basico';
  const dist = distanceFromKingdom(kingdomId, target);
  const range = maxRange(kingdomId, transport);
  if (dist > range) throw new Error(`Destino a ${dist} regiões — fora do alcance (${Math.floor(range)}). Melhore o transporte, pesquise navegação/transporte ou construa postos avançados.`);
  const leader = db.prepare("SELECT * FROM explorers WHERE id = ? AND kingdom_id = ? AND status = 'ativo'").get(o.leaderId, kingdomId);
  if (!leader) throw new Error('Escolha um líder disponível.');
  const companions = (o.companions || []).map(Number).filter(id => id !== leader.id).slice(0, 3)
    .map(id => db.prepare("SELECT * FROM explorers WHERE id = ? AND kingdom_id = ? AND status = 'ativo'").get(id, kingdomId)).filter(Boolean);
  const pop = db.prepare('SELECT * FROM population WHERE kingdom_id = ?').get(kingdomId);
  pop.unemployed = availableUnemployed(kingdomId);
  if (pop.unemployed < members) throw new Error(`Só há ${pop.unemployed} desempregados disponíveis para a expedição (os integrantes saem da população temporariamente).`);

  const day = kingdomDay(kingdomId);
  const mapAcc = mapAccuracyAt(kingdomId, target);
  const speed = transport.speed * (1 + techCount(kingdomId, ['navegacao', 'transporte']).n * 0.03 + outpostTotals(kingdomId).speed / 100 + (mapAcc / 100) * 0.25);
  const travel = Math.max(1, Math.ceil(Math.max(1, dist) / speed));
  const total = travel * 2 + 3;
  const factor = { minimo: 0.85, normal: 1.1, farto: 1.4 }[supplyLevel];
  const supplies = members * total * factor * transport.supply;
  const cost = { gold: Math.round((40 + members * 14) * type.costMult) + transport.gold + (equipment === 'reforcado' ? 60 : 0), food: Math.ceil(members * total * 0.35 * factor), mana: transport.mana, iron: equipment === 'reforcado' ? 15 : 0 };
  const res = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kingdomId);
  for (const [k, v] of Object.entries(cost)) if (v > 0 && res[k] < v) throw new Error(`Recursos insuficientes: faltam ${k === 'gold' ? 'ouro' : k === 'food' ? 'comida' : k === 'mana' ? 'mana' : 'ferro'} (${v} necessário).`);

  const name = (o.name || '').trim() || `${type.name} a (${target.row + 1},${target.col + 1})`;
  const exp = db.transaction(() => {
    for (const [k, v] of Object.entries(cost)) if (v > 0) db.prepare(`UPDATE resources SET ${k} = ${k} - ? WHERE kingdom_id = ?`).run(v, kingdomId);
    db.prepare('UPDATE population SET total = MAX(50, total - ?), unemployed = MAX(0, unemployed - ?) WHERE kingdom_id = ?').run(members, members, kingdomId);
    const r = db.prepare(`INSERT INTO expeditions (kingdom_id, name, type, transport, target_territory_id, leader_id, members, alive, supplies, supply_level, equipment, day_start, travel_days, total_days, companions_json)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(kingdomId, name, o.type, o.transport, target.id, leader.id, members, members, supplies, supplyLevel, equipment, day, travel, total, JSON.stringify(companions.map(c => c.id)));
    db.prepare("UPDATE explorers SET status = 'em_expedicao' WHERE id IN (" + [leader, ...companions].map(() => '?').join(',') + ')').run(...[leader, ...companions].map(x => x.id));
    for (const p of [leader, ...companions]) if (p.character_id) db.prepare('INSERT INTO character_history (character_id, day, icon, title) VALUES (?, ?, ?, ?)').run(p.character_id, day, '🧭', `Partiu na expedição "${name}".`);
    return r.lastInsertRowid;
  })();
  logExp(exp, day, '🧭', `Dia 1 — A expedição "${name}" partiu com ${members} pessoas (${transport.name}), rumo a (${target.row + 1},${target.col + 1}). Viagem estimada: ${travel} dia(s) de ida.`);
  hist(kingdomId, day, type.icon, `Partiu a expedição "${name}" (${type.name}).`);
  return { message: `Expedição "${name}" partiu! Ida em ~${travel} dias, duração total ~${total}. Acompanhe o diário na aba Expedições.`, id: exp };
}
function availableUnemployed(kingdomId) {
  const pop = db.prepare('SELECT total FROM population WHERE kingdom_id = ?').get(kingdomId);
  const workers = db.prepare('SELECT COALESCE(SUM(workers_assigned),0) s FROM buildings WHERE kingdom_id = ? AND settlement_id IS NULL').get(kingdomId).s;
  return Math.max(0, pop.total - workers);
}
function logExp(expId, day, icon, text) { db.prepare('INSERT INTO expedition_log (expedition_id, day, icon, text) VALUES (?,?,?,?)').run(expId, day, icon, text); }

// ------------------------------------------------------------------
// Contexto de rolagem
// ------------------------------------------------------------------
function teamInfo(exp) {
  const ids = [exp.leader_id, ...JSON.parse(exp.companions_json || '[]')];
  const rows = ids.map(id => db.prepare('SELECT * FROM explorers WHERE id = ?').get(id)).filter(Boolean);
  return { leader: rows[0], all: rows, alive: rows.filter(r => r.status === 'em_expedicao') };
}
function skillValue(exp, skill) {
  if (!skill) return 0;
  const team = teamInfo(exp);
  let v = 0; const alive = team.alive;
  if (alive[0]) v += (explorerSkills(alive[0])[skill] || 0) * 0.25;
  const best = Math.max(0, ...alive.slice(1).map(r => explorerSkills(r)[skill] || 0));
  v += best * 0.15;
  return v + techSkillBonus(exp.kingdom_id, skill);
}
function rollChance(exp, skill, base, extra = 0) {
  const mods = [{ label: 'Base', value: base }];
  const sv = Math.round(skillValue(exp, skill));
  if (skill) mods.push({ label: `Habilidade (${C.SKILL_LABELS[skill] || skill}) e tecnologia`, value: sv });
  const size = Math.min(6, Math.round(exp.alive * 0.2));
  if (size) mods.push({ label: 'Tamanho da equipe', value: size });
  if (exp.equipment === 'reforcado') mods.push({ label: 'Equipamento reforçado', value: 4 });
  const sup = exp.supplies < exp.alive * 2 ? -10 : 0;
  if (sup) mods.push({ label: 'Suprimentos baixos', value: sup });
  if (exp.injured > 0) mods.push({ label: 'Feridos', value: -Math.min(10, Math.round((exp.injured / Math.max(1, exp.alive)) * 20)) });
  const lk = Math.round((((teamInfo(exp).leader || {}).luck || 50) - 50) / 20);
  if (lk) mods.push({ label: 'Sorte do líder', value: lk });
  if (extra) mods.push({ label: 'Outros fatores', value: extra });
  return { mods, chance: clamp(mods.reduce((s, m) => s + m.value, 0), 10, 92) };
}

// ------------------------------------------------------------------
// Efeitos em expedicoes
// ------------------------------------------------------------------
function killMembers(exp, n, day, notifications) {
  const dead = Math.min(exp.alive, n);
  if (!dead) return 0;
  exp.alive -= dead; exp.injured = Math.min(exp.injured, exp.alive);
  const team = teamInfo(exp);
  if (team.alive.length && rnd() < Math.min(0.35, (dead / Math.max(1, exp.alive + dead)) * 0.9)) {
    const victim = pick(team.alive);
    db.prepare("UPDATE explorers SET status = 'morto' WHERE id = ?").run(victim.id);
    db.prepare('UPDATE exploration_state SET explorers_lost = explorers_lost + 1 WHERE kingdom_id = ?').run(exp.kingdom_id);
    if (victim.character_id) {
      db.prepare("UPDATE characters SET status = 'falecido' WHERE id = ?").run(victim.character_id);
      db.prepare('INSERT INTO character_history (character_id, day, icon, title) VALUES (?, ?, ?, ?)').run(victim.character_id, day, '⚰️', `Morreu durante a expedição "${exp.name}".`);
    }
    logExp(exp.id, day, '⚰️', `${victim.name} (${C.SPECIALTIES[victim.specialty].name}) morreu durante a expedição.`);
    hist(exp.kingdom_id, day, '⚰️', `${victim.name} morreu durante a expedição "${exp.name}".`);
    notif(notifications, '⚰️', 'alert', `${victim.name} morreu durante a expedição "${exp.name}".`);
    if (exp.leader_id === victim.id) { const next = team.alive.find(r => r.id !== victim.id); if (next) exp.leader_id = next.id; }
  }
  return dead;
}
function applyEffects(exp, eff, day, notifications) {
  const parts = [];
  if (eff.dead) { const d = killMembers(exp, eff.dead, day, notifications); if (d) parts.push(`${d} morto(s)`); }
  if (eff.injured) { exp.injured = Math.min(exp.alive, exp.injured + eff.injured); parts.push(`${eff.injured} ferido(s)`); }
  if (eff.injuredHeal) { exp.injured = Math.max(0, exp.injured - eff.injuredHeal); parts.push('feridos tratados'); }
  if (eff.supplies) { exp.supplies = Math.max(0, exp.supplies + eff.supplies); parts.push(`suprimentos ${eff.supplies > 0 ? '+' : ''}${eff.supplies}`); }
  if (eff.days) {
    if (exp.revealed === 0) exp.travel_days = Math.max(1, exp.travel_days + eff.days);
    exp.total_days = Math.max(Math.ceil(exp.elapsed) + 1, exp.total_days + eff.days);
    parts.push(`${eff.days > 0 ? '+' : ''}${eff.days} dia(s)`);
  }
  const haul = JSON.parse(exp.haul_json);
  for (const k of ['gold', 'food', 'knowledge', 'rare', 'fame']) if (eff[k]) { haul[k] = (haul[k] || 0) + eff[k]; if (k === 'gold' || k === 'food' || k === 'knowledge') parts.push(`${eff[k] > 0 ? '+' : ''}${eff[k]} ${k === 'gold' ? 'ouro' : k === 'food' ? 'comida' : 'conhecimento'}`); }
  exp.haul_json = JSON.stringify(haul);
  if (eff.species) { const s = discoverSpecies(exp.kingdom_id, tileById(exp.target_territory_id).terrain, day, notifications, exp); if (s) { parts.push(`espécie: ${s.name}`); } }
  if (eff.reveal) { const t = tileById(exp.target_territory_id); raiseKnowledge(exp.kingdom_id, tilesIn(t.row, t.col, 2 + eff.reveal), x => (cheb(x, t) <= 1 ? 4 : 3)); parts.push('região revelada'); }
  if (eff.site) { const t = tileById(exp.target_territory_id); const type = pickSiteType(t.terrain); if (type) { const id = db.prepare('INSERT INTO world_sites (territory_id, type, name, data_json) VALUES (?,?,?,?)').run(t.id, type, siteName(type), JSON.stringify(makeSiteData(type, t.terrain))).lastInsertRowid; db.prepare('INSERT OR IGNORE INTO kingdom_sites (kingdom_id, site_id, status, day) VALUES (?,?,?,?)').run(exp.kingdom_id, id, 'avistado', day); db.prepare('UPDATE exploration_state SET sites_found = sites_found + 1 WHERE kingdom_id = ?').run(exp.kingdom_id); parts.push('novo local avistado'); } }
  if (eff.abort) abortExpedition(exp, day);
  return parts.join(', ');
}
function save(exp) {
  db.prepare(`UPDATE expeditions SET alive=?, injured=?, supplies=?, elapsed=?, travel_days=?, total_days=?, revealed=?, haul_json=?, pending_json=?, status=?, leader_id=?, waiting_days=?, result_text=?, day_end=? WHERE id=?`)
    .run(exp.alive, exp.injured, exp.supplies, exp.elapsed, exp.travel_days, exp.total_days, exp.revealed, exp.haul_json, exp.pending_json || null, exp.status, exp.leader_id, exp.waiting_days || 0, exp.result_text || null, exp.day_end || null, exp.id);
}
function abortExpedition(exp, day) {
  if (exp.revealed >= 2) return;
  if (exp.revealed === 0) { const back = Math.max(1, Math.ceil(exp.elapsed)); exp.travel_days = back * 2; exp.total_days = back * 2; exp.revealed = 2; }
  else { exp.total_days = Math.ceil(exp.elapsed + exp.travel_days); exp.revealed = 3; }
  logExp(exp.id, day, '↩️', 'A expedição decidiu retornar.');
}

// ------------------------------------------------------------------
// Especies, artefatos, recursos raros
// ------------------------------------------------------------------
function discoverSpecies(kingdomId, terrain, day, notifications, exp, forcedKey) {
  const known = new Set(db.prepare('SELECT species_key FROM kingdom_species WHERE kingdom_id = ?').all(kingdomId).map(r => r.species_key));
  let s;
  if (forcedKey) s = SPECIES_BY_KEY[forcedKey];
  else { const c = C.SPECIES.filter(x => x.terrains.includes(terrain) && !known.has(x.key) && x.rarity <= 4 + (rnd() < 0.1 ? 1 : 0)); if (!c.length) return null; s = pick(c); }
  if (!s) return null;
  if (known.has(s.key)) { db.prepare('UPDATE kingdom_species SET encounters = encounters + 1 WHERE kingdom_id = ? AND species_key = ?').run(kingdomId, s.key); return s; }
  db.prepare('INSERT INTO kingdom_species (kingdom_id, species_key, discovered_day) VALUES (?,?,?)').run(kingdomId, s.key, day);
  db.prepare('UPDATE exploration_state SET prestige = prestige + ? WHERE kingdom_id = ?').run(0.5 + s.rarity * 0.3, kingdomId);
  if (exp) logExp(exp.id, day, s.icon, `Nova ${s.kind === 'fauna' ? 'criatura' : 'planta'} catalogada: ${s.name}.`);
  notif(notifications, s.icon, 'success', `Nova espécie catalogada: ${s.name}!`);
  if (s.rarity >= 4) hist(kingdomId, day, s.icon, `Uma espécie lendária foi descoberta: ${s.name}.`);
  return s;
}
function grantArtifact(kingdomId, day, key, notifications, exp) {
  const owned = new Set(db.prepare('SELECT art_key FROM exp_artifacts WHERE kingdom_id = ?').all(kingdomId).map(r => r.art_key));
  let a = key && ARTIFACT_BY_KEY[key];
  if (!a || owned.has(a.key)) { const c = C.ARTIFACTS.filter(x => !owned.has(x.key)); if (!c.length) return null; a = pick(c); }
  db.prepare('INSERT INTO exp_artifacts (kingdom_id, art_key, day) VALUES (?,?,?)').run(kingdomId, a.key, day);
  db.prepare('UPDATE exploration_state SET prestige = prestige + ? WHERE kingdom_id = ?').run(2 + a.rarity, kingdomId);
  if (exp) logExp(exp.id, day, a.icon, `ARTEFATO ENCONTRADO: ${a.name} (${a.origin}).`);
  hist(kingdomId, day, a.icon, `Foi encontrado o artefato "${a.name}".`);
  notif(notifications, a.icon, 'success', `Artefato encontrado: ${a.name}!`);
  return a;
}
function addRare(kingdomId, key, n) {
  db.prepare('INSERT INTO rare_resources (kingdom_id, res_key, quantity) VALUES (?,?,?) ON CONFLICT(kingdom_id, res_key) DO UPDATE SET quantity = quantity + ?').run(kingdomId, key, n, n);
}

// ------------------------------------------------------------------
// Investigacao de sitios (cadeias de descobertas)
// ------------------------------------------------------------------
function siteContext(exp, site) {
  const def = C.SITE_TYPES[site.type]; const data = JSON.parse(site.data_json);
  const type = C.EXPEDITION_TYPES[exp.type];
  const skill = type.skill;
  const fam = type.families.includes('todos') || type.families.includes(site.type);
  const extra = (fam ? 12 : 0) - def.rarity * 4 - (data.danger || 1) * 2 + Math.round(mapAccuracyAt(exp.kingdom_id, tileById(site.territory_id)) * 0.06) + (def.magical && !hasMage(exp) ? -25 : 0);
  return { def, data, ...rollChance(exp, skill, 45, extra) };
}
function hasMage(exp) { return teamInfo(exp).alive.some(r => r.specialty === 'mago') || exp.type === 'magica' || techCount(exp.kingdom_id, []).done.has('magia_estudo_de_cristais'); }

function investigateSite(exp, site, day, notifications) {
  const ctx = siteContext(exp, site);
  const { def, data } = ctx;
  const roll = Math.round(rnd() * 100); const ch = Math.round(ctx.chance);
  let tier = roll < ch * 0.3 ? 'grande' : roll < ch ? 'sucesso' : roll < ch + (100 - ch) * 0.35 ? 'parcial' : roll < ch + (100 - ch) * 0.75 ? 'fracasso' : 'grave';
  const rival = db.prepare('SELECT ai_id FROM ai_site_claims WHERE site_id = ?').get(site.id);
  if (rival && (tier === 'grande' || tier === 'sucesso') && rnd() < 0.25) {
    const ai = db.prepare('SELECT name FROM ai_kingdoms WHERE id = ?').get(rival.ai_id);
    db.prepare("UPDATE kingdom_sites SET status = 'perdido' WHERE kingdom_id = ? AND site_id = ?").run(exp.kingdom_id, site.id);
    logExp(exp.id, day, '🏴', `${def.icon} ${site.name}: o ${ai ? ai.name : 'um reino rival'} chegou primeiro e reivindicou o local (sorteio ${roll} vs ${ch}%).`);
    return;
  }
  const m = tier === 'grande' ? 2 : tier === 'sucesso' ? 1 : tier === 'parcial' ? 0.5 : 0;
  const head = `${def.icon} ${site.name} (sorteio ${roll} vs ${ch}%)`;
  const eff = {}; const notes = [];
  const success = m >= 1;

  if (m > 0) {
    switch (site.type) {
      case 'deposito': eff.food = 0; { const amt = Math.round(data.size * 60 * m); addHaulRes(exp, data.resource, amt); notes.push(`veio de ${RES_NAME[data.resource]} mapeado (+${amt} amostras)`); } break;
      case 'mina_antiga': { const r = rnd(); if (r < 0.2) notes.push('a mina estava vazia'); else if (r < 0.5) { addHaulRes(exp, data.resource, Math.round(data.size * 30 * m)); notes.push('pequena quantidade de minério'); } else if (r < 0.75) { addHaulRes(exp, data.resource, Math.round(data.size * 90 * m)); eff.gold = Math.round(60 * m); notes.push('GRANDE quantidade de minério'); } else if (r < 0.85) { eff.rare = 1; notes.push('RECURSO RARO no fundo da mina'); } else if (r < 0.95) { eff.dead = 1; eff.injured = 2; notes.push('a mina era instável: desabamento'); } else { eff.knowledge = 20; notes.push('tecnologia mineradora antiga encontrada'); } } break;
      case 'ruina': case 'cidade_abandonada': eff.knowledge = Math.round(ri(12, 25) * m); eff.gold = Math.round(ri(40, 120) * m); if (rnd() < 0.2 * m) eff.artifactChance = 1; if (rnd() < 0.1) { eff.injured = 2; notes.push('doença nas ruínas'); } break;
      case 'inscricao': eff.knowledge = Math.round(15 * m); break;
      case 'mapa_antigo': eff.knowledge = Math.round(10 * m); { const t = tileById(site.territory_id); raiseKnowledge(exp.kingdom_id, tilesIn(t.row, t.col, 4), 2); } break;
      case 'templo': eff.knowledge = Math.round(20 * m); eff.gold = Math.round(100 * m); if (rnd() < 0.3 * m) eff.artifactChance = 1; break;
      case 'artefato_local': if (success) eff.artifactKey = data.artifact; else eff.knowledge = 8; break;
      case 'civilizacao': eff.knowledge = Math.round(50 * m); eff.fame = 2; notes.push(`vestígios da civilização de ${data.civ}`); break;
      case 'tecnologia_perdida': eff.knowledge = Math.round(40 * m); if (success) eff.lostTech = 1; break;
      case 'tesouro': eff.gold = Math.round(data.gold * m); if (rnd() < 0.25 * m) eff.artifactChance = 1; break;
      case 'toca_criatura': eff.species = data.species; eff.knowledge = Math.round(10 * m); if (success) eff.food = Math.round(30 * m); break;
      case 'flora_rara': eff.species = data.species; eff.food = Math.round(40 * m); eff.injuredHeal = 1; break;
      case 'fonte': eff.supplies = 10; eff.knowledge = 5; break;
      case 'rare_resource': eff.rareKey = data.res; eff.rareN = Math.max(1, Math.round(m + (tier === 'grande' ? 1 : 0))); break;
      case 'portal': if (success) { eff.rare = 1; eff.knowledge = 40; eff.fame = 3; notes.push('o portal levou a um bolsão mágico'); } else eff.knowledge = 10; break;
      case 'fenomeno_magico': eff.knowledge = Math.round(25 * m); eff.mana = Math.round(20 * m); if (rnd() < 0.15) eff.injured = 1; break;
      case 'naufragio': eff.gold = Math.round(data.gold * m); eff.knowledge = 8; if (rnd() < 0.2 * m) eff.artifactChance = 1; break;
      default: break;
    }
  }
  // falhas
  if (tier === 'fracasso') { eff.supplies = (eff.supplies || 0) - 3; if (site.type === 'toca_criatura') eff.injured = 2; }
  if (tier === 'grave') { const d = data.danger || 1; eff.dead = (eff.dead || 0) + Math.max(1, Math.round(d * 0.6)); eff.injured = (eff.injured || 0) + 2; eff.supplies = (eff.supplies || 0) - 4; }

  // aplicar
  const haul = JSON.parse(exp.haul_json);
  if (eff.rareKey) { haul.rareItems = haul.rareItems || {}; haul.rareItems[eff.rareKey] = (haul.rareItems[eff.rareKey] || 0) + eff.rareN; notes.push(`${eff.rareN}x ${C.RARE_RESOURCES[eff.rareKey].name}`); delete eff.rareKey; }
  if (eff.mana) { haul.mana = (haul.mana || 0) + eff.mana; delete eff.mana; }
  exp.haul_json = JSON.stringify(haul);
  if (eff.artifactChance || eff.artifactKey) { const a = grantArtifact(exp.kingdom_id, day, eff.artifactKey, notifications, exp); if (a) notes.push(`artefato: ${a.name}`); }
  if (eff.lostTech) { const t = TE().recoverLostTechPublic(exp.kingdom_id, day, notifications); if (t) notes.push(`TECNOLOGIA PERDIDA recuperada: ${t.name}`); }
  if (eff.species) { const s = discoverSpecies(exp.kingdom_id, tileById(site.territory_id).terrain, day, notifications, exp, eff.species); if (s) notes.push(`espécie: ${s.name}`); eff.species = 0; }
  const rest = applyEffects(exp, { dead: eff.dead, injured: eff.injured, injuredHeal: eff.injuredHeal, supplies: eff.supplies, gold: eff.gold, food: eff.food, knowledge: eff.knowledge, rare: eff.rare, fame: eff.fame }, day, notifications);
  const tierText = { grande: 'GRANDE SUCESSO', sucesso: 'Sucesso', parcial: 'Sucesso parcial', fracasso: 'Fracasso', grave: 'FRACASSO GRAVE' }[tier];
  logExp(exp.id, day, tier === 'grave' || tier === 'fracasso' ? '⚠️' : def.icon, `${head}: ${tierText}. ${[...notes, rest].filter(Boolean).join('; ')}.`);

  if (success) {
    db.prepare("INSERT INTO kingdom_sites (kingdom_id, site_id, status, day) VALUES (?,?,'investigado',?) ON CONFLICT(kingdom_id, site_id) DO UPDATE SET status='investigado', day=excluded.day").run(exp.kingdom_id, site.id, day);
    db.prepare('UPDATE exploration_state SET sites_investigated = sites_investigated + 1, prestige = prestige + ? WHERE kingdom_id = ?').run(def.rarity * 0.5, exp.kingdom_id);
    const idx = C.CHAIN.indexOf(site.type);
    if (idx >= 0 && idx < C.CHAIN.length - 1) {
      const next = spawnFollowUp(exp.kingdom_id, site, C.CHAIN[idx + 1], day);
      if (next) {
        db.prepare('UPDATE exploration_state SET sites_found = sites_found + 1 WHERE kingdom_id = ?').run(exp.kingdom_id);
        logExp(exp.id, day, '🔗', `PISTA: a descoberta aponta para ${C.SITE_TYPES[next.type].name.toLowerCase()} em (${next.tile.row + 1},${next.tile.col + 1}).`);
        notif(notifications, '🔗', 'info', `Uma pista de ${site.name} aponta para outro local em (${next.tile.row + 1},${next.tile.col + 1}). Envie uma expedição!`);
      }
    }
    if (['civilizacao', 'tecnologia_perdida', 'artefato_local', 'portal'].includes(site.type) || def.rarity >= 4) hist(exp.kingdom_id, day, def.icon, `${site.name}: ${site.type === 'civilizacao' ? `foram descobertos vestígios da civilização perdida de ${data.civ}` : 'grande descoberta registrada'}.`);
  } else if (tier === 'parcial') {
    db.prepare("INSERT OR IGNORE INTO kingdom_sites (kingdom_id, site_id, status, day) VALUES (?,?,'avistado',?)").run(exp.kingdom_id, site.id, day);
  }
}
function addHaulRes(exp, resource, amount) {
  const haul = JSON.parse(exp.haul_json);
  haul.resources = haul.resources || {}; haul.resources[resource] = (haul.resources[resource] || 0) + amount;
  exp.haul_json = JSON.stringify(haul);
}

// ------------------------------------------------------------------
// Chegada: revelar a regiao e detectar sitios
// ------------------------------------------------------------------
function arrive(exp, day, notifications) {
  const t = tileById(exp.target_territory_id);
  const type = C.EXPEDITION_TYPES[exp.type];
  const cartSkill = skillValue(exp, 'cartografia') + skillValue(exp, type.skill);
  const level = clamp(3 + (cartSkill >= 22 ? 1 : 0) + (type.reveal >= 1.2 ? 1 : 0), 3, 5);
  const radius = clamp(1 + Math.floor(cartSkill / 15) + (techCount(exp.kingdom_id, []).done.has('navegacao_cartografia') ? 1 : 0) + (type.reveal >= 1.2 ? 1 : 0) + Math.floor(outpostTotals(exp.kingdom_id).reveal / 3), 1, 6);
  const area = tilesIn(t.row, t.col, radius);
  const before = new Map(db.prepare('SELECT territory_id, level FROM region_knowledge WHERE kingdom_id = ?').all(exp.kingdom_id).map(r => [r.territory_id, r.level]));
  raiseKnowledge(exp.kingdom_id, area, x => (x.id === t.id ? level : (cheb(x, t) <= Math.ceil(radius / 2) ? 3 : 2)));
  // recompensa pela AREA NOVA descoberta: ouro e conhecimento proporcionais às regiões que o reino não conhecia
  { const fresh = area.filter(a => (before.get(a.id) || 1) <= 1).length; const mapped = area.filter(a => (before.get(a.id) || 1) < 3 && knowledgeLevel(exp.kingdom_id, a.id) >= 3).length;
    const h = JSON.parse(exp.haul_json); h.newTiles = fresh; h.mapped = mapped; h.areaGold = Math.min(160, fresh * 4 + mapped * 2); h.gold = (h.gold || 0) + h.areaGold; if (fresh >= 8) h.knowledge = (h.knowledge || 0) + Math.floor(fresh / 4); exp.haul_json = JSON.stringify(h); }
  logExp(exp.id, day, '🗺️', `Dia ${Math.ceil(exp.elapsed)} — A expedição chegou a (${t.row + 1},${t.col + 1}) (${t.terrain}). ${area.length} regiões avistadas; o destino ficou ${C.KNOWLEDGE_LEVELS[level].name.toLowerCase()}.`);
  let found = 0;
  const sites = db.prepare('SELECT * FROM world_sites WHERE territory_id IN (' + area.map(a => a.id).join(',') + ')').all();
  const per = skillValue(exp, 'percepcao') + skillValue(exp, 'exploracao');
  for (const s of sites) {
    if (db.prepare('SELECT 1 FROM kingdom_sites WHERE kingdom_id = ? AND site_id = ?').get(exp.kingdom_id, s.id)) continue;
    const def = C.SITE_TYPES[s.type];
    const fam = type.families.includes('todos') || type.families.includes(s.type);
    let ch = 35 + per * 0.8 + (fam ? 25 : 0) - def.rarity * 4;
    if (def.magical && !hasMage(exp)) ch *= 0.1;
    if (s.territory_id === t.id) ch = Math.max(ch, 90);
    if (rnd() * 100 < ch) {
      db.prepare('INSERT INTO kingdom_sites (kingdom_id, site_id, status, day) VALUES (?,?,?,?)').run(exp.kingdom_id, s.id, 'avistado', day);
      found++;
      const tt = tileById(s.territory_id);
      logExp(exp.id, day, '❔', `Uma estrutura misteriosa foi avistada em (${tt.row + 1},${tt.col + 1}).`);
    }
  }
  if (found) db.prepare('UPDATE exploration_state SET sites_found = sites_found + ? WHERE kingdom_id = ?').run(found, exp.kingdom_id);
  if (['naturalista', 'cacador'].some(sp => teamInfo(exp).alive.some(r => r.specialty === sp)) || ['cientifica', 'caca', 'medica'].includes(exp.type) ? rnd() < 0.4 : rnd() < 0.15) discoverSpecies(exp.kingdom_id, t.terrain, day, notifications, exp);
  if (level >= 4 || found) hist(exp.kingdom_id, day, '🗺️', `A expedição "${exp.name}" explorou uma nova região (${t.terrain}).`);
}

// ------------------------------------------------------------------
// Dia de uma expedicao
// ------------------------------------------------------------------
function hazardChance(exp, terrain) {
  const dist = distanceFromKingdom(exp.kingdom_id, tileById(exp.target_territory_id));
  const ot = outpostTotals(exp.kingdom_id);
  const safety = (exp.equipment === 'reforcado' ? 6 : 0) + ot.safety + techSkillBonus(exp.kingdom_id, 'medicina') * 0.2 + techSkillBonus(exp.kingdom_id, 'combate') * 0.3 + skillValue(exp, 'sobrevivencia') * 0.3 + Math.min(4, exp.alive * 0.1);
  const low = exp.supplies < exp.alive * 2 ? 0.1 : 0;
  return clamp(0.10 + (TERRAIN_DANGER[terrain] || 1) * 0.03 + dist * 0.0015 + low - safety / 100, 0.04, 0.5);
}
function pendingDecision(exp, terrain, day) {
  const cands = C.DECISIONS.filter(d => !d.terr || d.terr.includes(terrain)).filter(d => !(d.key === 'navio_abandonado') || ['oceano', 'costa'].includes(terrain));
  if (!cands.length) return false;
  const d = pick(cands);
  exp.pending_json = JSON.stringify({ key: d.key });
  exp.waiting_days = 0;
  logExp(exp.id, day, d.icon, `⚠️ DECISÃO: ${d.title} — ${d.text}`);
  return true;
}
function autoEvent(exp, terrain, day, notifications) {
  const cands = C.AUTO_EVENTS.filter(e => !e.terr || e.terr.includes(terrain));
  let r = rnd() * cands.reduce((s, e) => s + e.w, 0), ev = cands[0];
  for (const e of cands) { r -= e.w; if (r <= 0) { ev = e; break; } }
  const { chance } = rollChance(exp, ev.skill, ev.kind === 'ruim' ? 45 : 40);
  const roll = Math.round(rnd() * 100);
  const good = roll < chance;
  const eff = good ? ev.good : ev.bad;
  const parts = applyEffects(exp, eff, day, notifications);
  const outcome = ev.kind === 'ruim' ? (good ? 'a equipe minimizou o problema' : 'o problema foi sério') : (good ? 'aproveitaram bem' : 'nada de útil resultou');
  logExp(exp.id, day, ev.icon, `${ev.text} (sorteio ${roll} vs ${Math.round(chance)}%: ${outcome}${parts ? ' — ' + parts : ''}).`);
}
function decisionOptions(exp) {
  const p = exp.pending_json ? JSON.parse(exp.pending_json) : null; if (!p) return null;
  const d = C.DECISIONS.find(x => x.key === p.key);
  return { ...d, options: d.options.map(o => ({ key: o.key, label: o.label, skill: o.skill ? C.SKILL_LABELS[o.skill] : null, chance: o.skill ? Math.round(rollChance(exp, o.skill, o.base).chance) : 100, mods: o.skill ? rollChance(exp, o.skill, o.base).mods : [] })) };
}
function resolveDecision(exp, optKey, day, notifications, auto) {
  const p = JSON.parse(exp.pending_json); const d = C.DECISIONS.find(x => x.key === p.key);
  const o = d.options.find(x => x.key === optKey) || d.options[d.options.length - 1];
  let good = true, roll = 0, chance = 100;
  if (o.skill) { chance = Math.round(rollChance(exp, o.skill, o.base).chance); roll = Math.round(rnd() * 100); good = roll < chance; }
  const grave = !good && roll > chance + (100 - chance) * 0.75;
  let eff = good ? o.good : { ...o.bad };
  if (grave && eff.dead) eff = { ...eff, dead: eff.dead + 1 };
  const parts = applyEffects(exp, eff, day, notifications);
  logExp(exp.id, day, good ? '✅' : '❌', `${auto ? '(sem decisão do líder em 5 dias) ' : ''}${d.title}: escolheu "${o.label}" — ${good ? o.goodText : o.badText}${o.skill ? ` (sorteio ${roll} vs ${chance}%)` : ''}${parts ? ' — ' + parts : ''}.`);
  exp.pending_json = null; exp.waiting_days = 0;
}

function processExpeditionDay(exp, day, notifications) {
  const target = tileById(exp.target_territory_id);
  if (exp.pending_json) {
    exp.waiting_days++;
    if (exp.waiting_days >= 5) { const d = C.DECISIONS.find(x => x.key === JSON.parse(exp.pending_json).key); resolveDecision(exp, d.options[d.options.length - 1].key, day, notifications, true); }
    save(exp); return;
  }
  const prev = exp.elapsed;
  exp.elapsed += 1 - Math.min(0.3, (exp.injured / Math.max(1, exp.alive)) * 0.3);
  // suprimentos
  exp.supplies = Math.max(0, exp.supplies - exp.alive * (1 + (TERRAIN_DANGER[target.terrain] >= 3 ? 0.2 : 0)));
  if (exp.supplies <= 0) {
    logExp(exp.id, day, '🍞', 'Os suprimentos acabaram! A fome enfraquece a expedição.');
    if (rnd() < 0.5) { const d = killMembers(exp, 1, day, notifications); if (d) logExp(exp.id, day, '💀', 'Um integrante morreu de fome e exaustão.'); }
    exp.injured = Math.min(exp.alive, exp.injured + 1);
    if (exp.revealed < 2) abortExpedition(exp, day);
  }
  if (exp.alive <= 0) { finishExpedition(exp, day, notifications, true); return; }
  if (exp.revealed === 0 && exp.elapsed >= exp.travel_days) { exp.revealed = 1; arrive(exp, day, notifications); }
  if (exp.revealed === 1 && prev < exp.travel_days + 2 && exp.elapsed >= exp.travel_days + 2) {
    const site = db.prepare('SELECT * FROM world_sites WHERE territory_id = ?').get(exp.target_territory_id);
    if (site) {
      db.prepare("INSERT OR IGNORE INTO kingdom_sites (kingdom_id, site_id, status, day) VALUES (?,?,'avistado',?)").run(exp.kingdom_id, site.id, day);
      const ks = db.prepare('SELECT status FROM kingdom_sites WHERE kingdom_id = ? AND site_id = ?').get(exp.kingdom_id, site.id);
      if (ks.status !== 'investigado' && ks.status !== 'perdido') investigateSite(exp, site, day, notifications);
    }
  }
  if (exp.alive <= 0) { finishExpedition(exp, day, notifications, true); return; }
  if (exp.elapsed >= exp.total_days) { finishExpedition(exp, day, notifications, false); return; }
  if (rnd() < hazardChance(exp, target.terrain)) {
    if (rnd() < 0.35 && exp.revealed < 2 && pendingDecision(exp, target.terrain, day)) {
      notif(notifications, '⚠️', 'alert', `A expedição "${exp.name}" precisa de uma decisão do líder!`);
    } else autoEvent(exp, target.terrain, day, notifications);
  }
  if (exp.alive <= 0) { finishExpedition(exp, day, notifications, true); return; }
  save(exp);
}

function finishExpedition(exp, day, notifications, lost) {
  const team = teamInfo(exp);
  const haul = JSON.parse(exp.haul_json);
  if (lost || exp.alive <= 0) {
    exp.status = 'perdida'; exp.day_end = day;
    exp.result_text = 'Toda a expedição foi perdida.';
    for (const r of team.all) if (r.status === 'em_expedicao') {
      db.prepare("UPDATE explorers SET status = 'desaparecido' WHERE id = ?").run(r.id);
      if (r.character_id) { db.prepare("UPDATE characters SET status = 'desaparecido' WHERE id = ?").run(r.character_id); db.prepare('INSERT INTO character_history (character_id, day, icon, title) VALUES (?, ?, ?, ?)').run(r.character_id, day, '❓', `Desapareceu na expedição "${exp.name}".`); }
    }
    db.prepare('UPDATE exploration_state SET expeditions_lost = expeditions_lost + 1, prestige = MAX(0, prestige - 2) WHERE kingdom_id = ?').run(exp.kingdom_id);
    logExp(exp.id, day, '💀', 'Nenhum sobrevivente retornou. A expedição foi dada como perdida.');
    hist(exp.kingdom_id, day, '💀', `A expedição "${exp.name}" desapareceu sem deixar rastros.`);
    notif(notifications, '💀', 'alert', `A expedição "${exp.name}" foi PERDIDA. ${exp.members} pessoas não voltaram.`);
    save(exp); return;
  }
  const deadTotal = exp.members - exp.alive;
  // entrega do que foi trazido
  const eff = {};
  if (haul.gold) eff.gold = haul.gold;
  if (haul.food) eff.food = haul.food;
  for (const [r, n] of Object.entries(haul.resources || {})) eff[r] = (eff[r] || 0) + n;
  if (haul.mana) eff.mana = haul.mana;
  if (Object.keys(eff).length) E().applyEffectToKingdom(exp.kingdom_id, eff);
  if (haul.knowledge) db.prepare('UPDATE tech_state SET knowledge = knowledge + ? WHERE kingdom_id = ?').run(haul.knowledge, exp.kingdom_id);
  const rareLines = [];
  for (const [k, n] of Object.entries(haul.rareItems || {})) { addRare(exp.kingdom_id, k, n); rareLines.push(`${n}x ${C.RARE_RESOURCES[k].name}`); }
  for (let i = 0; i < (haul.rare || 0); i++) { const k = pick(Object.keys(C.RARE_RESOURCES)); addRare(exp.kingdom_id, k, 1); rareLines.push(`1x ${C.RARE_RESOURCES[k].name}`); }
  // populacao volta
  db.prepare('UPDATE population SET total = total + ?, unemployed = unemployed + ? WHERE kingdom_id = ?').run(exp.alive, exp.alive, exp.kingdom_id);
  // exploradores
  for (const r of team.all) if (r.status === 'em_expedicao') {
    const skills = explorerSkills(r); const main = C.SPECIALTIES[r.specialty].main; skills[main] = Math.min(100, (skills[main] || 30) + 1);
    const fame = 1 + (haul.fame || 0) + (deadTotal === 0 ? 1 : 0);
    db.prepare("UPDATE explorers SET status = 'ativo', experience = experience + 12, fame = fame + ?, expeditions_done = expeditions_done + 1, skills_json = ? WHERE id = ?").run(fame, JSON.stringify(skills), r.id);
    if (r.character_id) db.prepare('INSERT INTO character_history (character_id, day, icon, title) VALUES (?, ?, ?, ?)').run(r.character_id, day, '🏁', `Retornou da expedição "${exp.name}".`);
  }
  const success = (exp.revealed === 1 || exp.revealed === 3);
  db.prepare('UPDATE exploration_state SET expeditions_done = expeditions_done + 1, prestige = prestige + ? WHERE kingdom_id = ?').run(success ? 1.5 + (haul.fame || 0) : 0.3, exp.kingdom_id);
  exp.status = success ? 'concluida' : 'retornou';
  exp.day_end = day;
  const lines = [`${exp.alive}/${exp.members} retornaram`];
  if (deadTotal) lines.push(`${deadTotal} morto(s)`);
  if (haul.gold) lines.push(`${haul.gold > 0 ? "+" : ""}${haul.gold} ouro`); if (haul.knowledge) lines.push(`+${haul.knowledge} conhecimento`);
  for (const [r, n] of Object.entries(haul.resources || {})) lines.push(`+${n} ${RES_NAME[r] || r}`);
  if (rareLines.length) lines.push(rareLines.join(', '));
  exp.result_text = lines.join(' · ');
  logExp(exp.id, day, '🏁', `Dia ${Math.ceil(exp.elapsed)} — A expedição retornou. ${exp.result_text}.`);
  hist(exp.kingdom_id, day, '🏁', `A expedição "${exp.name}" retornou: ${exp.result_text}.`);
  notif(notifications, '🏁', deadTotal ? 'warning' : 'success', `Expedição "${exp.name}" retornou: ${exp.result_text}.`);
  save(exp);
  checkMissions(exp.kingdom_id, day, notifications);
}

// ------------------------------------------------------------------
// Decisao do jogador / retorno forcado
// ------------------------------------------------------------------
function decideExpedition(kingdomId, expId, optKey) {
  const exp = db.prepare("SELECT * FROM expeditions WHERE id = ? AND kingdom_id = ? AND status = 'em_curso'").get(expId, kingdomId);
  if (!exp || !exp.pending_json) throw new Error('Não há decisão pendente nesta expedição.');
  const day = kingdomDay(kingdomId); const notifications = [];
  resolveDecision(exp, optKey, day, notifications, false);
  if (exp.alive <= 0) finishExpedition(exp, day, notifications, true); else save(exp);
  for (const n of notifications) E().addNotification(kingdomId, day, n.icon, n.category, n.message);
  const last = db.prepare('SELECT text FROM expedition_log WHERE expedition_id = ? ORDER BY id DESC LIMIT 1').get(expId);
  return { message: last ? last.text : 'Decisão registrada.' };
}
function recallExpedition(kingdomId, expId) {
  const exp = db.prepare("SELECT * FROM expeditions WHERE id = ? AND kingdom_id = ? AND status = 'em_curso'").get(expId, kingdomId);
  if (!exp) throw new Error('Expedição não encontrada.');
  if (exp.revealed >= 2) throw new Error('A expedição já está retornando.');
  const day = kingdomDay(kingdomId);
  if (exp.pending_json) { exp.pending_json = null; exp.waiting_days = 0; }
  abortExpedition(exp, day); save(exp);
  return { message: 'A expedição foi chamada de volta e retornará com o que já conseguiu.' };
}

// ------------------------------------------------------------------
// Cartografia
// ------------------------------------------------------------------
const MAP_KINDS = { regional: '🗺️ Regional', continental: '🌍 Continental', maritimo: '⚓ Marítimo', politico: '🏛️ Político', militar: '⚔️ Militar', comercial: '🛒 Comercial', geologico: '⛏️ Geológico', recursos: '💎 De recursos', climatico: '🌦️ Climático', magico: '🔮 Mágico', historico: '📜 Histórico', rotas: '🧭 De rotas' };
function computeAccuracy(kingdomId, row, col, radius, cartographerId) {
  const tiles = tilesIn(row, col, radius);
  const lv = db.prepare('SELECT territory_id, level FROM region_knowledge WHERE kingdom_id = ? AND territory_id IN (' + tiles.map(t => t.id).join(',') + ')').all(kingdomId);
  const avg = lv.reduce((s, r) => s + r.level, 0) / Math.max(1, tiles.length) + (tiles.length - lv.length) * 1 / Math.max(1, tiles.length);
  let acc = 15 + avg * 9 + techCount(kingdomId, ['navegacao']).n * 3 + outpostTotals(kingdomId).mapAccuracy;
  if (cartographerId) { const c = db.prepare('SELECT skills_json FROM explorers WHERE id = ? AND kingdom_id = ?').get(cartographerId, kingdomId); if (c) acc += (JSON.parse(c.skills_json).cartografia || 0) * 0.3; }
  return clamp(acc, 10, 99);
}
function createMap(kingdomId, o) {
  ensureInit(kingdomId);
  if (!MAP_KINDS[o.kind]) throw new Error('Tipo de mapa inválido.');
  const t = tileById(o.centerId);
  if (!t) throw new Error('Região inválida.');
  if (knowledgeLevel(kingdomId, t.id) < 2) throw new Error('Só é possível mapear regiões que ao menos foram avistadas.');
  const radius = clamp(Math.round(Number(o.radius) || 5), 3, 12);
  const cost = 50 + radius * 12;
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  if (gold < cost) throw new Error(`Criar este mapa custa ${cost} de ouro.`);
  const day = kingdomDay(kingdomId);
  const acc = computeAccuracy(kingdomId, t.row, t.col, radius, o.cartographerId);
  db.transaction(() => {
    db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(cost, kingdomId);
    db.prepare('INSERT INTO exp_maps (kingdom_id, name, kind, center_row, center_col, radius, accuracy, created_day, updated_day) VALUES (?,?,?,?,?,?,?,?,?)')
      .run(kingdomId, `Mapa ${MAP_KINDS[o.kind].replace(/^\S+\s/, '')} de (${t.row + 1},${t.col + 1})`, o.kind, t.row, t.col, radius, acc, day, day);
    db.prepare('UPDATE exploration_state SET maps_made = maps_made + 1, prestige = prestige + 0.5 WHERE kingdom_id = ?').run(kingdomId);
  })();
  if (o.kind === 'recursos') revealDeposits(kingdomId, t, radius, acc, day);
  hist(kingdomId, day, '🗺️', `Foi criado um mapa (${o.kind}) com ${Math.round(acc)}% de precisão.`);
  return { message: `Mapa criado com ${Math.round(acc)}% de precisão. Expedições dentro da área viajam mais rápido e com menos riscos.` };
}
function revealDeposits(kingdomId, t, radius, acc, day) {
  const sites = db.prepare('SELECT s.* FROM world_sites s JOIN territories t ON t.id = s.territory_id WHERE t.row BETWEEN ? AND ? AND t.col BETWEEN ? AND ? AND s.type IN (\'deposito\',\'mina_antiga\',\'rare_resource\')').all(t.row - radius, t.row + radius, t.col - radius, t.col + radius);
  for (const s of sites) if (rnd() * 100 < acc) db.prepare('INSERT OR IGNORE INTO kingdom_sites (kingdom_id, site_id, status, day) VALUES (?,?,?,?)').run(kingdomId, s.id, 'avistado', day);
}
function updateMap(kingdomId, mapId, cartographerId) {
  const m = db.prepare('SELECT * FROM exp_maps WHERE id = ? AND kingdom_id = ?').get(mapId, kingdomId);
  if (!m) throw new Error('Mapa não encontrado.');
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  if (gold < 30) throw new Error('Atualizar um mapa custa 30 de ouro.');
  const day = kingdomDay(kingdomId);
  const acc = Math.max(m.accuracy, computeAccuracy(kingdomId, m.center_row, m.center_col, m.radius, cartographerId));
  db.prepare('UPDATE resources SET gold = gold - 30 WHERE kingdom_id = ?').run(kingdomId);
  db.prepare('UPDATE exp_maps SET accuracy = ?, updated_day = ? WHERE id = ?').run(acc, day, mapId);
  if (m.kind === 'recursos') revealDeposits(kingdomId, { row: m.center_row, col: m.center_col }, m.radius, acc, day);
  return { message: `Mapa atualizado: precisão ${Math.round(acc)}%.` };
}

// ------------------------------------------------------------------
// Artefatos e projetos
// ------------------------------------------------------------------
function decideArtifact(kingdomId, id, action) {
  const a = db.prepare("SELECT * FROM exp_artifacts WHERE id = ? AND kingdom_id = ? AND status IN ('guardado','exibido','estudado')").get(id, kingdomId);
  if (!a) throw new Error('Artefato não encontrado.');
  const def = ARTIFACT_BY_KEY[a.art_key]; const day = kingdomDay(kingdomId);
  const set = (st) => db.prepare('UPDATE exp_artifacts SET status = ? WHERE id = ?').run(st, id);
  if (action === 'guardar') { set('guardado'); return { message: `${def.name} guardado no tesouro (seus poderes seguem ativos).` }; }
  if (action === 'exibir') {
    if (!E().getBuildingsRaw(kingdomId).some(b => ['museu', 'grande_biblioteca'].includes(b.building_key) && b.status === 'active')) throw new Error('É preciso um Museu ou Grande Biblioteca ativo para exibir artefatos.');
    set('exibido'); db.prepare('UPDATE exploration_state SET prestige = prestige + 1 WHERE kingdom_id = ?').run(kingdomId);
    return { message: `${def.name} agora é exibido ao público: prestígio +1 e efeitos ampliados em 25%.` };
  }
  if (action === 'estudar') {
    if (a.status === 'estudado') throw new Error('Este artefato já foi estudado.');
    db.prepare('UPDATE tech_state SET knowledge = knowledge + ? WHERE kingdom_id = ?').run(30 + def.rarity * 10, kingdomId);
    set('estudado'); let extra = '';
    if (rnd() < 0.2 + def.rarity * 0.05) { const t = TE().recoverLostTechPublic(kingdomId, day, []); if (t) extra = ` O estudo revelou uma técnica esquecida: ${t.name}!`; }
    return { message: `Estudo concluído: +${30 + def.rarity * 10} de conhecimento.${extra}` };
  }
  if (action === 'vender') { const g = def.rarity * 250 + ri(0, 150); E().applyEffectToKingdom(kingdomId, { gold: g }); set('vendido'); return { message: `${def.name} vendido por ${g} de ouro (seus poderes se foram).` }; }
  if (action === 'presentear') { db.prepare('UPDATE politics SET reputation = MIN(100, reputation + ?) WHERE kingdom_id = ?').run(2 + def.rarity, kingdomId); db.prepare('UPDATE exploration_state SET prestige = prestige + 1 WHERE kingdom_id = ?').run(kingdomId); set('presenteado'); return { message: `${def.name} foi presenteado como gesto diplomático: reputação em alta.` }; }
  throw new Error('Ação inválida.');
}
function startProject(kingdomId, key) {
  const p = C.PROJECTS.find(x => x.key === key);
  if (!p) throw new Error('Projeto desconhecido.');
  if (db.prepare('SELECT 1 FROM exp_projects WHERE kingdom_id = ? AND project_key = ?').get(kingdomId, key)) throw new Error('Este projeto já foi construído.');
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  const kn = db.prepare('SELECT knowledge FROM tech_state WHERE kingdom_id = ?').get(kingdomId);
  if (gold < p.cost.gold) throw new Error(`Custo em ouro: ${p.cost.gold}.`);
  if (!kn || kn.knowledge < p.cost.knowledge) throw new Error(`Conhecimento necessário: ${p.cost.knowledge}.`);
  for (const [rk, n] of Object.entries(p.cost.rare)) { const r = db.prepare('SELECT quantity FROM rare_resources WHERE kingdom_id = ? AND res_key = ?').get(kingdomId, rk); if (!r || r.quantity < n) throw new Error(`Faltam recursos raros: ${n}x ${C.RARE_RESOURCES[rk].name}.`); }
  db.transaction(() => {
    db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(p.cost.gold, kingdomId);
    db.prepare('UPDATE tech_state SET knowledge = knowledge - ? WHERE kingdom_id = ?').run(p.cost.knowledge, kingdomId);
    for (const [rk, n] of Object.entries(p.cost.rare)) db.prepare('UPDATE rare_resources SET quantity = quantity - ? WHERE kingdom_id = ? AND res_key = ?').run(n, kingdomId, rk);
    db.prepare('INSERT INTO exp_projects (kingdom_id, project_key) VALUES (?,?)').run(kingdomId, key);
    db.prepare('UPDATE exploration_state SET prestige = prestige + 5 WHERE kingdom_id = ?').run(kingdomId);
  })();
  hist(kingdomId, kingdomDay(kingdomId), p.icon, `Maravilha concluída: ${p.name}.`);
  return { message: `${p.name} construído! Seus efeitos permanentes já estão ativos.` };
}

// ------------------------------------------------------------------
// Modificadores (somados aos da tecnologia)
// ------------------------------------------------------------------
function getModifiers(kingdomId) {
  const m = {};
  const add = (k, v) => { m[k] = (m[k] || 0) + v; };
  if (!db.prepare('SELECT 1 FROM exploration_state WHERE kingdom_id = ?').get(kingdomId)) return m;
  const dep = {};
  for (const r of db.prepare("SELECT s.data_json, s.type FROM kingdom_sites k JOIN world_sites s ON s.id = k.site_id WHERE k.kingdom_id = ? AND k.status = 'investigado' AND s.type IN ('deposito','mina_antiga')").all(kingdomId)) {
    const res = JSON.parse(r.data_json).resource; if (res) dep[res] = (dep[res] || 0) + 1;
  }
  for (const [res, n] of Object.entries(dep)) if (RES_MOD[res]) add(RES_MOD[res], Math.min(15, n * 3));
  for (const r of db.prepare('SELECT res_key, quantity FROM rare_resources WHERE kingdom_id = ? AND quantity > 0').all(kingdomId)) {
    const d = C.RARE_RESOURCES[r.res_key]; if (!d) continue;
    const sc = Math.min(r.quantity, 5) / 5; for (const [k, v] of Object.entries(d.effects)) add(k, v * sc);
  }
  for (const a of db.prepare("SELECT art_key, status FROM exp_artifacts WHERE kingdom_id = ? AND status IN ('guardado','exibido','estudado')").all(kingdomId)) {
    const d = ARTIFACT_BY_KEY[a.art_key]; if (!d) continue;
    for (const [k, v] of Object.entries(d.effects)) add(k, v * (a.status === 'exibido' ? 1.25 : 1));
  }
  for (const p of db.prepare('SELECT project_key FROM exp_projects WHERE kingdom_id = ?').all(kingdomId)) {
    const d = C.PROJECTS.find(x => x.key === p.project_key); if (d) for (const [k, v] of Object.entries(d.effects)) add(k, v);
  }
  const st = db.prepare('SELECT prestige FROM exploration_state WHERE kingdom_id = ?').get(kingdomId);
  add('goldPct', Math.min(3, st.prestige * 0.02));
  return m;
}

// ------------------------------------------------------------------
// Missoes procedurais
// ------------------------------------------------------------------
const countSpecies = (k) => db.prepare('SELECT COUNT(*) c FROM kingdom_species WHERE kingdom_id = ?').get(k).c;
const countDeposits = (k) => db.prepare("SELECT COUNT(*) c FROM kingdom_sites ks JOIN world_sites s ON s.id = ks.site_id WHERE ks.kingdom_id = ? AND ks.status = 'investigado' AND s.type IN ('deposito','mina_antiga')").get(k).c;
const countArtifacts = (k) => db.prepare('SELECT COUNT(*) c FROM exp_artifacts WHERE kingdom_id = ?').get(k).c;

function generateMission(kingdomId, day) {
  const cap = ownedTiles(kingdomId)[0]; if (!cap) return;
  const kind = pick(['mapear', 'mapear', 'investigar', 'especie', 'deposito', 'artefato']);
  let m = null;
  if (kind === 'mapear') {
    const cands = tilesIn(cap.row, cap.col, 16).filter(t => cheb(t, cap) >= 6 && t.terrain !== 'oceano' && knowledgeLevel(kingdomId, t.id) <= 2);
    if (!cands.length) return;
    const t = pick(cands);
    m = { kind, title: `Mapear a região de (${t.row + 1},${t.col + 1})`, description: 'Chegue a essa região e mapeie-a (nível de conhecimento 3 ou mais).', target: t.id, reward: { gold: 120 + cheb(t, cap) * 12, knowledge: 15 } };
  } else if (kind === 'investigar') {
    const s = db.prepare("SELECT s.* FROM kingdom_sites ks JOIN world_sites s ON s.id = ks.site_id WHERE ks.kingdom_id = ? AND ks.status = 'avistado' ORDER BY RANDOM() LIMIT 1").get(kingdomId);
    if (!s) return;
    const t = tileById(s.territory_id);
    m = { kind, title: `Investigar a estrutura avistada em (${t.row + 1},${t.col + 1})`, description: 'Envie uma expedição e investigue o local com sucesso.', site: s.id, target: t.id, reward: { gold: 180, knowledge: 25 } };
  } else if (kind === 'especie') m = { kind, title: 'Catalogar uma nova espécie', description: 'Descubra uma criatura ou planta desconhecida.', reward: { gold: 150, knowledge: 20 }, baseline: countSpecies(kingdomId) };
  else if (kind === 'deposito') m = { kind, title: 'Encontrar um novo veio de recursos', description: 'Investigue com sucesso um depósito ou mina.', reward: { gold: 200, knowledge: 15 }, baseline: countDeposits(kingdomId) };
  else if (kind === 'artefato') { if (countArtifacts(kingdomId) >= 8) return; m = { kind, title: 'Recuperar um artefato antigo', description: 'Encontre um artefato em ruínas, templos ou tesouros.', reward: { gold: 300, knowledge: 30 }, baseline: countArtifacts(kingdomId) }; }
  if (!m) return;
  db.prepare('INSERT INTO exp_missions (kingdom_id, kind, title, description, target_territory_id, site_id, reward_json, deadline_day, baseline) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(kingdomId, m.kind, m.title, m.description, m.target || null, m.site || null, JSON.stringify(m.reward), day + 70, m.baseline || 0);
}
function checkMissions(kingdomId, day, notifications) {
  for (const m of db.prepare("SELECT * FROM exp_missions WHERE kingdom_id = ? AND status = 'aberta'").all(kingdomId)) {
    let done = false;
    if (m.kind === 'mapear') done = knowledgeLevel(kingdomId, m.target_territory_id) >= 3;
    else if (m.kind === 'investigar') { const ks = db.prepare('SELECT status FROM kingdom_sites WHERE kingdom_id = ? AND site_id = ?').get(kingdomId, m.site_id); done = ks && ks.status === 'investigado'; }
    else if (m.kind === 'especie') done = countSpecies(kingdomId) > m.baseline;
    else if (m.kind === 'deposito') done = countDeposits(kingdomId) > m.baseline;
    else if (m.kind === 'artefato') done = countArtifacts(kingdomId) > m.baseline;
    if (done) {
      const r = JSON.parse(m.reward_json);
      E().applyEffectToKingdom(kingdomId, { gold: r.gold });
      db.prepare('UPDATE tech_state SET knowledge = knowledge + ? WHERE kingdom_id = ?').run(r.knowledge || 0, kingdomId);
      db.prepare("UPDATE exp_missions SET status = 'concluida' WHERE id = ?").run(m.id);
      db.prepare('UPDATE exploration_state SET missions_done = missions_done + 1, prestige = prestige + 2 WHERE kingdom_id = ?').run(kingdomId);
      hist(kingdomId, day, '📌', `Missão de exploração cumprida: ${m.title}.`);
      notif(notifications, '📌', 'success', `Missão concluída: ${m.title} (+${r.gold} ouro, +${r.knowledge || 0} conhecimento).`);
    } else if (day > m.deadline_day) db.prepare("UPDATE exp_missions SET status = 'expirada' WHERE id = ?").run(m.id);
  }
}

// ------------------------------------------------------------------
// Tick diario / IA
// ------------------------------------------------------------------
function advanceDay(kingdomId, day) {
  const notifications = [];
  ensureInit(kingdomId);
  syncOwned(kingdomId);
  for (const exp of db.prepare("SELECT * FROM expeditions WHERE kingdom_id = ? AND status = 'em_curso'").all(kingdomId)) processExpeditionDay(exp, day, notifications);
  // vigilancia passiva dos postos avancados a cada 10 dias
  if (day % 10 === 0) {
    const cap = ownedTiles(kingdomId)[0];
    for (const b of E().getActiveWithStats(kingdomId)) {
      const ex = b.def.exploration; if (!ex || !ex.reveal) continue;
      let center = cap;
      if (b.row.settlement_id) { const s = db.prepare('SELECT t.row, t.col FROM settlements s JOIN territories t ON t.id = s.territory_id WHERE s.id = ?').get(b.row.settlement_id); if (s) center = s; }
      if (!center) continue;
      const r = ex.reveal * b.row.level + 1;
      raiseKnowledge(kingdomId, tilesIn(center.row, center.col, r), t => (cheb(t, center) <= Math.ceil(r / 2) ? 3 : 2));
    }
  }
  // mapas perdem precisao com o tempo (estacoes cartograficas ajudam)
  if (day % 5 === 0) db.prepare('UPDATE exp_maps SET accuracy = MAX(10, accuracy - 0.15) WHERE kingdom_id = ?').run(kingdomId);
  // missoes
  if (day % 7 === 0) {
    const open = db.prepare("SELECT COUNT(*) c FROM exp_missions WHERE kingdom_id = ? AND status = 'aberta'").get(kingdomId).c;
    if (open < 3) generateMission(kingdomId, day);
    checkMissions(kingdomId, day, notifications);
  }
  // novos exploradores: fama atrai aventureiros
  const famous = db.prepare("SELECT COALESCE(SUM(fame),0) f FROM explorers WHERE kingdom_id = ? AND status IN ('ativo','em_expedicao')").get(kingdomId).f;
  const cnt = db.prepare("SELECT COUNT(*) c FROM explorers WHERE kingdom_id = ? AND status IN ('ativo','em_expedicao')").get(kingdomId).c;
  if (cnt < maxExplorers(kingdomId) && rnd() < 0.0015 + famous * 0.0002) {
    const r = createExplorer(kingdomId, day, pick(Object.keys(C.SPECIALTIES)), 'atraído pela fama', 40, 80);
    notif(notifications, '🧭', 'info', `${r.name}, um(a) explorador(a), foi atraído(a) pela fama do reino e se juntou a ele.`);
  }
  return notifications;
}
function advanceAi(days) {
  const ais = db.prepare('SELECT * FROM ai_kingdoms').all();
  const total = db.prepare('SELECT COUNT(*) c FROM world_sites').get().c;
  if (!ais.length || !total) return;
  db.transaction(() => {
    for (const ai of ais) {
      db.prepare('UPDATE ai_kingdoms SET explored = explored + ? WHERE id = ?').run(0.25 * days * (0.5 + rnd()), ai.id);
      for (let d = 0; d < days; d++) if (rnd() < 0.012) {
        const s = db.prepare('SELECT id FROM world_sites WHERE id NOT IN (SELECT site_id FROM ai_site_claims) ORDER BY RANDOM() LIMIT 1').get();
        if (s) db.prepare('INSERT INTO ai_site_claims (site_id, ai_id, day) VALUES (?,?,0)').run(s.id, ai.id);
      }
    }
  })();
}

// ------------------------------------------------------------------
// Visao para a interface
// ------------------------------------------------------------------
function fameTitle(f) { return f >= 60 ? 'Lendário' : f >= 30 ? 'Famoso' : f >= 12 ? 'Renomado' : f >= 4 ? 'Conhecido' : ''; }
function siteView(kingdomId, ks, s) {
  const t = tileById(s.territory_id); const def = C.SITE_TYPES[s.type]; const data = JSON.parse(s.data_json);
  const lv = knowledgeLevel(kingdomId, s.territory_id);
  const revealed = ks.status !== 'avistado' || lv >= 3;
  const rival = db.prepare('SELECT ai.name FROM ai_site_claims c JOIN ai_kingdoms ai ON ai.id = c.ai_id WHERE c.site_id = ?').get(s.id);
  return { id: s.id, status: ks.status, row: t.row, col: t.col, territoryId: t.id, terrain: t.terrain, knowledge: lv,
    type: revealed ? s.type : null, icon: revealed ? def.icon : '❔', typeName: revealed ? def.name : 'Estrutura misteriosa', name: ks.status === 'avistado' && lv < 4 ? 'Local não identificado' : s.name,
    rarity: revealed ? def.rarity : null, magical: !!def.magical, rival: rival ? rival.name : null,
    detail: ks.status === 'investigado' && data.resource ? `Recurso: ${RES_NAME[data.resource]}` : (ks.status === 'investigado' && data.civ ? `Civilização de ${data.civ}` : null) };
}
function getOverview(kingdomId) {
  ensureInit(kingdomId);
  const st = db.prepare('SELECT * FROM exploration_state WHERE kingdom_id = ?').get(kingdomId);
  const day = kingdomDay(kingdomId);
  const levels = db.prepare('SELECT level, COUNT(*) c FROM region_knowledge WHERE kingdom_id = ? GROUP BY level').all(kingdomId);
  const totalTiles = db.prepare('SELECT COUNT(*) c FROM territories').get().c;
  const byLevel = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }; for (const l of levels) byLevel[l.level] = l.c;
  byLevel[1] = totalTiles - (byLevel[2] + byLevel[3] + byLevel[4] + byLevel[5]);
  const explorers = db.prepare("SELECT * FROM explorers WHERE kingdom_id = ? AND status IN ('ativo','em_expedicao') ORDER BY fame DESC, id").all(kingdomId).map(r => ({ id: r.id, characterId: r.character_id, name: r.name, age: r.age, sex: r.sex, specialty: r.specialty, specialtyName: C.SPECIALTIES[r.specialty].name, icon: C.SPECIALTIES[r.specialty].icon,
    skills: explorerSkills(r), main: C.SKILL_LABELS[C.SPECIALTIES[r.specialty].main], mainValue: explorerSkills(r)[C.SPECIALTIES[r.specialty].main], courage: r.courage, luck: r.luck, experience: r.experience, fame: r.fame, title: fameTitle(r.fame), status: r.status, expeditionsDone: r.expeditions_done }));
  const lostExplorers = db.prepare("SELECT name, specialty, status, fame FROM explorers WHERE kingdom_id = ? AND status IN ('morto','desaparecido') ORDER BY id DESC LIMIT 10").all(kingdomId);
  const expRows = db.prepare('SELECT * FROM expeditions WHERE kingdom_id = ? ORDER BY (status = \'em_curso\') DESC, id DESC LIMIT 14').all(kingdomId);
  const expeditions = expRows.map(e => {
    const t = tileById(e.target_territory_id); const leader = db.prepare('SELECT name FROM explorers WHERE id = ?').get(e.leader_id);
    const log = db.prepare('SELECT day, icon, text FROM expedition_log WHERE expedition_id = ? ORDER BY id DESC LIMIT 40').all(e.id).reverse();
    return { id: e.id, name: e.name, type: e.type, typeName: C.EXPEDITION_TYPES[e.type].name, typeIcon: C.EXPEDITION_TYPES[e.type].icon, transport: C.TRANSPORTS[e.transport].name, transportIcon: C.TRANSPORTS[e.transport].icon,
      target: { row: t.row, col: t.col, terrain: t.terrain }, leader: leader ? leader.name : '—', members: e.members, alive: e.alive, injured: e.injured, supplies: Math.round(e.supplies), status: e.status,
      progress: Math.min(100, Math.round((e.elapsed / e.total_days) * 100)), elapsed: Math.floor(e.elapsed), totalDays: e.total_days,
      phase: e.status !== 'em_curso' ? null : (e.revealed >= 2 ? 'volta' : e.elapsed <= e.travel_days ? 'ida' : e.elapsed <= e.travel_days + 3 ? 'exploracao' : 'volta'),
      decision: e.status === 'em_curso' ? decisionOptions(e) : null, result: e.result_text, haul: JSON.parse(e.haul_json || '{}'), dayStart: e.day_start, log };
  });
  const sites = db.prepare('SELECT ks.status, ks.day, s.* FROM kingdom_sites ks JOIN world_sites s ON s.id = ks.site_id WHERE ks.kingdom_id = ? ORDER BY ks.day DESC, s.id DESC').all(kingdomId).map(r => siteView(kingdomId, { status: r.status }, r));
  const maps = db.prepare('SELECT * FROM exp_maps WHERE kingdom_id = ? ORDER BY id DESC').all(kingdomId).map(m => ({ id: m.id, name: m.name, kind: m.kind, kindName: MAP_KINDS[m.kind], row: m.center_row, col: m.center_col, radius: m.radius, accuracy: Math.round(m.accuracy), age: day - m.updated_day, label: m.accuracy >= 90 ? 'Mapa completo' : m.accuracy >= 60 ? 'Mapa atualizado' : 'Mapa antigo' }));
  const speciesRows = db.prepare('SELECT * FROM kingdom_species WHERE kingdom_id = ?').all(kingdomId);
  const known = Object.fromEntries(speciesRows.map(r => [r.species_key, r]));
  const bestiary = C.SPECIES.map(s => {
    const k = known[s.key];
    if (!k) return { key: s.key, kind: s.kind, known: false, name: '???', icon: '❔', rarity: s.rarity };
    const lv = k.encounters >= 3 ? 3 : k.encounters >= 2 ? 2 : 1;
    return { key: s.key, kind: s.kind, known: true, level: lv, encounters: k.encounters, name: s.name, icon: s.icon, rarity: s.rarity, danger: s.danger, habitat: s.habitat, terrains: s.terrains,
      behavior: lv >= 2 ? s.behavior : null, diet: lv >= 2 ? s.diet : null, size: lv >= 2 ? s.size : null, weakness: lv >= 2 ? s.weakness : null, utility: lv >= 3 ? s.utility : null, resources: lv >= 3 ? s.resources : null };
  });
  const artifacts = db.prepare('SELECT * FROM exp_artifacts WHERE kingdom_id = ? ORDER BY id DESC').all(kingdomId).map(a => { const d = ARTIFACT_BY_KEY[a.art_key]; return { id: a.id, name: d.name, icon: d.icon, origin: d.origin, rarity: d.rarity, effects: d.effects, limit: d.limit, status: a.status, day: a.day }; });
  const rare = C.RARE_RESOURCES; const rareOwned = Object.fromEntries(db.prepare('SELECT res_key, quantity FROM rare_resources WHERE kingdom_id = ?').all(kingdomId).map(r => [r.res_key, r.quantity]));
  const rareList = Object.entries(rare).map(([k, v]) => ({ key: k, name: v.name, icon: v.icon, desc: v.desc, effects: v.effects, quantity: rareOwned[k] || 0 }));
  const projDone = new Set(db.prepare('SELECT project_key FROM exp_projects WHERE kingdom_id = ?').all(kingdomId).map(r => r.project_key));
  const projects = C.PROJECTS.map(p => ({ key: p.key, name: p.name, icon: p.icon, desc: p.desc, cost: p.cost, effects: p.effects, done: projDone.has(p.key), rareNeeded: Object.entries(p.cost.rare).map(([k, n]) => ({ name: rare[k].name, icon: rare[k].icon, n, have: rareOwned[k] || 0 })) }));
  const missions = db.prepare("SELECT * FROM exp_missions WHERE kingdom_id = ? ORDER BY (status = 'aberta') DESC, id DESC LIMIT 20").all(kingdomId).map(m => ({ id: m.id, kind: m.kind, title: m.title, description: m.description, reward: JSON.parse(m.reward_json), deadline: m.deadline_day, status: m.status, targetId: m.target_territory_id }));
  const transports = Object.entries(C.TRANSPORTS).map(([k, t]) => { const av = transportAvailable(kingdomId, k); return { key: k, name: t.name, icon: t.icon, speed: t.speed, gold: t.gold, mana: t.mana, range: Math.floor(maxRange(kingdomId, t)), sea: t.sea, land: t.land, available: av.ok, tech: av.tech || null }; });
  const ot = outpostTotals(kingdomId);
  const pop = { unemployed: availableUnemployed(kingdomId) };
  const landKnown = db.prepare("SELECT COUNT(*) c FROM region_knowledge rk JOIN territories t ON t.id = rk.territory_id WHERE rk.kingdom_id = ? AND rk.level >= 3 AND t.terrain != 'oceano'").get(kingdomId).c;
  const landTotal = db.prepare("SELECT COUNT(*) c FROM territories WHERE terrain != 'oceano'").get().c;
  const ais = db.prepare('SELECT id, name, color, banner_symbol, explored FROM ai_kingdoms').all().map(a => ({ id: a.id, name: a.name, color: a.color, symbol: a.banner_symbol, explored: Math.round(a.explored), claims: db.prepare('SELECT COUNT(*) c FROM ai_site_claims WHERE ai_id = ?').get(a.id).c }));
  const cap = ownedTiles(kingdomId)[0];
  return {
    knownPercent: Math.round((landKnown / landTotal) * 1000) / 10, byLevel, totalTiles, levels: C.KNOWLEDGE_LEVELS, prestige: Math.round(st.prestige * 10) / 10,
    counters: { expeditionsDone: st.expeditions_done, expeditionsLost: st.expeditions_lost, sitesFound: st.sites_found, sitesInvestigated: st.sites_investigated, mapsMade: st.maps_made, missionsDone: st.missions_done, explorersLost: st.explorers_lost },
    explorers, lostExplorers, maxExplorers: maxExplorers(kingdomId), expeditions, sites, maps, bestiary, artifacts, rare: rareList, projects, missions,
    types: Object.entries(C.EXPEDITION_TYPES).map(([k, t]) => ({ key: k, name: t.name, icon: t.icon, desc: t.desc, costMult: t.costMult, skill: C.SKILL_LABELS[t.skill] })),
    transports, specialties: Object.entries(C.SPECIALTIES).map(([k, s]) => ({ key: k, name: s.name, icon: s.icon })), mapKinds: MAP_KINDS,
    outposts: ot, unemployed: pop.unemployed, capital: cap ? { row: cap.row, col: cap.col } : null, skillLabels: C.SKILL_LABELS,
    kingdoms: ais, modifiers: getModifiers(kingdomId),
    history: db.prepare("SELECT * FROM history_events WHERE kingdom_id = ? AND category = 'exploracao' ORDER BY id DESC LIMIT 40").all(kingdomId),
  };
}

// dados para o mapa
function getFog(kingdomId) {
  ensureInit(kingdomId); syncOwned(kingdomId);
  const levels = new Map(db.prepare('SELECT territory_id, level FROM region_knowledge WHERE kingdom_id = ?').all(kingdomId).map(r => [r.territory_id, r.level]));
  const marks = new Map();
  for (const r of db.prepare('SELECT ks.status, s.id, s.type, s.territory_id FROM kingdom_sites ks JOIN world_sites s ON s.id = ks.site_id WHERE ks.kingdom_id = ?').all(kingdomId)) {
    const lv = levels.get(r.territory_id) || 1; const def = C.SITE_TYPES[r.type];
    const revealed = r.status !== 'avistado' || lv >= 3;
    marks.set(r.territory_id, { icon: revealed ? def.icon : '❔', status: r.status, type: revealed ? r.type : null, deposit: revealed && ['deposito', 'mina_antiga', 'rare_resource'].includes(r.type) });
  }
  return { levels, marks };
}
function territoryExploration(kingdomId, territoryId) {
  const level = knowledgeLevel(kingdomId, territoryId);
  const s = db.prepare('SELECT s.*, ks.status FROM world_sites s JOIN kingdom_sites ks ON ks.site_id = s.id AND ks.kingdom_id = ? WHERE s.territory_id = ?').get(kingdomId, territoryId);
  return { level, levelInfo: C.KNOWLEDGE_LEVELS[level], site: s ? siteView(kingdomId, { status: s.status }, s) : null };
}

function getSnapshotFields(kingdomId) {
  const st = db.prepare('SELECT * FROM exploration_state WHERE kingdom_id = ?').get(kingdomId);
  if (!st) return { expeditionsDone: 0, expeditionsLost: 0, sitesFound: 0, sitesInvestigated: 0, mapsMade: 0, explorationMissions: 0, exploredLandPct: 0, speciesCount: 0, artifactsCount: 0, rareTypes: 0, projectsCount: 0, explorationPrestige: 0, depositsFound: 0, ruinsInvestigated: 0, explorersCount: 0, maxExplorerFame: 0 };
  const landKnown = db.prepare("SELECT COUNT(*) c FROM region_knowledge rk JOIN territories t ON t.id = rk.territory_id WHERE rk.kingdom_id = ? AND rk.level >= 3 AND t.terrain != 'oceano'").get(kingdomId).c;
  const landTotal = db.prepare("SELECT COUNT(*) c FROM territories WHERE terrain != 'oceano'").get().c;
  return {
    expeditionsDone: st.expeditions_done, expeditionsLost: st.expeditions_lost, sitesFound: st.sites_found, sitesInvestigated: st.sites_investigated, mapsMade: st.maps_made, explorationMissions: st.missions_done,
    exploredLandPct: Math.floor((landKnown / landTotal) * 100), speciesCount: countSpecies(kingdomId), artifactsCount: countArtifacts(kingdomId),
    rareTypes: db.prepare('SELECT COUNT(*) c FROM rare_resources WHERE kingdom_id = ? AND quantity > 0').get(kingdomId).c,
    projectsCount: db.prepare('SELECT COUNT(*) c FROM exp_projects WHERE kingdom_id = ?').get(kingdomId).c, explorationPrestige: Math.floor(st.prestige),
    depositsFound: countDeposits(kingdomId),
    ruinsInvestigated: db.prepare("SELECT COUNT(*) c FROM kingdom_sites ks JOIN world_sites s ON s.id = ks.site_id WHERE ks.kingdom_id = ? AND ks.status = 'investigado' AND s.type IN ('ruina','cidade_abandonada','templo','civilizacao')").get(kingdomId).c,
    explorersCount: db.prepare("SELECT COUNT(*) c FROM explorers WHERE kingdom_id = ? AND status IN ('ativo','em_expedicao')").get(kingdomId).c,
    maxExplorerFame: db.prepare('SELECT COALESCE(MAX(fame),0) f FROM explorers WHERE kingdom_id = ?').get(kingdomId).f,
  };
}

module.exports = {
  ensureInit, seedWorldSites, advanceDay, advanceAi, getOverview, getFog, territoryExploration, knowledgeLevel, getModifiers, getSnapshotFields,
  launchExpedition, decideExpedition, recallExpedition, hireExplorer, createMap, updateMap, decideArtifact, startProject, raiseKnowledge, tileById,
};
