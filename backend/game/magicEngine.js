require('../database/dev');
// game/magicEngine.js
// Motor de magia: magos (personagens), feiticos com mana e sorteio,
// rituais de descoberta de artefatos, convocacao de criaturas, portais
// dimensionais e uma guilda magica. Reaproveita o mana/cristais ja
// existentes desde a Etapa 4 e a arvore de tecnologia "magia" da Etapa 10.

const db = require('../database/db');
const M = require('./magicCatalog');
const Characters = require('./charactersCatalog');

const E = () => require('./gameEngine');
const Tech = () => require('./techEngine');
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const rnd = Math.random;
const pick = (a) => a[Math.floor(rnd() * a.length)];
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));

function hist(kingdomId, day, icon, title) {
  db.prepare('INSERT INTO history_events (kingdom_id, year, icon, title, category) VALUES (?, ?, ?, ?, ?)')
    .run(kingdomId, E().getYear(day), icon, title, 'magia');
}
const kingdomDay = (kingdomId) => db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kingdomId).current_day;

function ensureState(kingdomId) {
  if (!db.prepare('SELECT 1 FROM magic_state WHERE kingdom_id = ?').get(kingdomId)) {
    db.prepare('INSERT INTO magic_state (kingdom_id) VALUES (?)').run(kingdomId);
  }
}
function magicTechDone(kingdomId) {
  return db.prepare("SELECT COUNT(*) c FROM tech_research WHERE kingdom_id = ? AND status = 'done' AND tech_key LIKE 'magia:%'").get(kingdomId).c;
}
function manaOf(kingdomId) { return db.prepare('SELECT mana FROM resources WHERE kingdom_id = ?').get(kingdomId).mana; }

// ------------------------------------------------------------------
// Magos
// ------------------------------------------------------------------
function mageRank(experience) {
  let r = M.MAGE_RANKS[0];
  for (const p of M.MAGE_RANKS) if (experience >= p.min) r = p;
  return r;
}
function maxMages(kingdomId) {
  const n = E().getActiveWithStats(kingdomId).filter(b => b.def.category === 'magia').length;
  return 1 + n;
}
function hireMage(kingdomId, school) {
  ensureState(kingdomId);
  if (!M.SCHOOLS[school]) throw new Error('Escola mágica inválida.');
  const n = db.prepare("SELECT COUNT(*) c FROM mages WHERE kingdom_id = ? AND status = 'ativo'").get(kingdomId).c;
  if (n >= maxMages(kingdomId)) throw new Error(`Limite de ${maxMages(kingdomId)} magos. Construa mais torres, academias ou outras construções mágicas.`);
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  if (gold < 140) throw new Error('Formar um mago custa 140 de ouro.');
  const day = kingdomDay(kingdomId);
  const c = Characters.generateCitizen();
  db.prepare('UPDATE resources SET gold = gold - 140 WHERE kingdom_id = ?').run(kingdomId);
  const def = M.SCHOOLS[school];
  const character = db.prepare(`INSERT INTO characters (kingdom_id, name, role, icon, age, sex, personality, attributes_json, bio, wealth, influence, status, birthplace, loyalty, reputation)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(kingdomId, c.name, `Mago de ${def.name}`, def.icon, ri(20, 60), c.sex, c.personality, JSON.stringify(c.attributes),
    `${c.name} estuda a escola de ${def.name.toLowerCase()}.`, ri(20, 150), ri(3, 20), 'ativo', c.birthplace, ri(45, 85), ri(30, 65));
  const cid = character.lastInsertRowid;
  const mg = db.prepare('INSERT INTO mages (kingdom_id, character_id, name, age, sex, school, power, control, joined_day) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(kingdomId, cid, c.name, ri(20, 60), c.sex, school, ri(25, 60), ri(25, 60), day);
  db.prepare('INSERT INTO character_history (character_id, day, icon, title) VALUES (?, ?, ?, ?)').run(cid, day, def.icon, `Iniciou os estudos na escola de ${def.name} (${day}).`);
  return { message: `${c.name} agora serve como mago(a) da escola de ${def.name} (também na aba Personagens).`, id: mg.lastInsertRowid, name: c.name };
}

// ------------------------------------------------------------------
// Feiticos: custo de mana + sorteio de sucesso
// ------------------------------------------------------------------
function castSpell(kingdomId, mageId, spellKey) {
  ensureState(kingdomId);
  const spell = M.SPELLS.find(s => s.key === spellKey);
  if (!spell) throw new Error('Feitiço desconhecido.');
  const mage = db.prepare("SELECT * FROM mages WHERE id = ? AND kingdom_id = ? AND status = 'ativo'").get(mageId, kingdomId);
  if (!mage) throw new Error('Mago indisponível.');
  if (mage.school !== spell.school) throw new Error(`Este mago não domina a escola de ${M.SCHOOLS[spell.school].name}.`);
  const mana = manaOf(kingdomId);
  if (mana < spell.manaCost) throw new Error(`Mana insuficiente: este feitiço exige ${spell.manaCost} de mana (você tem ${mana}).`);
  const techBonus = magicTechDone(kingdomId) * 2;
  const chance = clamp(45 + mage.power * 0.5 + mage.control * 0.2 + techBonus, 10, 92);
  const roll = ri(1, 100);
  const day = kingdomDay(kingdomId);
  db.prepare('UPDATE resources SET mana = mana - ? WHERE kingdom_id = ?').run(spell.manaCost, kingdomId);
  db.prepare('UPDATE mages SET experience = experience + 5 WHERE id = ?').run(mageId);
  db.prepare('UPDATE magic_state SET spells_cast = spells_cast + 1 WHERE kingdom_id = ?').run(kingdomId);
  if (roll > chance) {
    const backfire = rnd() < 0.3;
    if (backfire) E().applyEffectToKingdom(kingdomId, { stability: -1, happiness: -0.5 });
    hist(kingdomId, day, '💥', `${mage.name} tentou lançar ${spell.name} e falhou (sorteio ${roll} > ${Math.round(chance)}%).`);
    return { message: `${spell.icon} Feitiço FALHOU (sorteio ${roll} > ${Math.round(chance)}%)${backfire ? ' — e ainda saiu pela culatra!' : '.'} A mana foi consumida mesmo assim.` };
  }
  const critical = roll <= chance * 0.25;
  const mult = critical ? 1.8 : 1;
  const eff = {};
  for (const [k, v] of Object.entries(spell.effect)) eff[k] = Math.round(v * mult * 10) / 10;
  E().applyEffectToKingdom(kingdomId, eff);
  hist(kingdomId, day, spell.icon, `${mage.name} lançou ${spell.name} com sucesso${critical ? ' de forma excepcional' : ''} (sorteio ${roll} ≤ ${Math.round(chance)}%).`);
  return { message: `${spell.icon} ${critical ? 'SUCESSO EXCEPCIONAL' : 'Sucesso'} (sorteio ${roll} ≤ ${Math.round(chance)}%)! ${Object.entries(eff).map(([k, v]) => `${k}: ${v > 0 ? '+' : ''}${v}`).join(', ')}` };
}

// ------------------------------------------------------------------
// Rituais de descoberta de artefatos
// ------------------------------------------------------------------
function discoverArtifact(kingdomId, mageId) {
  ensureState(kingdomId);
  const mage = db.prepare("SELECT * FROM mages WHERE id = ? AND kingdom_id = ? AND status = 'ativo'").get(mageId, kingdomId);
  if (!mage) throw new Error('Mago indisponível.');
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  if (gold < M.RITUAL_DISCOVERY_COST) throw new Error(`O ritual custa 💰 ${M.RITUAL_DISCOVERY_COST}.`);
  E().applyEffectToKingdom(kingdomId, { gold: -M.RITUAL_DISCOVERY_COST });
  const day = kingdomDay(kingdomId);
  const failChance = clamp(30 - mage.power * 0.2, 8, 50);
  if (ri(1, 100) <= failChance) {
    db.prepare('UPDATE magic_state SET rituals_failed = rituals_failed + 1 WHERE kingdom_id = ?').run(kingdomId);
    hist(kingdomId, day, '💨', `${mage.name} realizou um ritual de descoberta, mas nada foi encontrado.`);
    return { message: '💨 O ritual não encontrou nada desta vez.' };
  }
  const roll = rnd(); let acc = 0, rarity = M.ARTIFACT_RARITIES[0];
  for (const r of M.ARTIFACT_RARITIES) { acc += r.chance; if (roll < acc) { rarity = r; break; } }
  const names = M.ARTIFACT_NAMES[mage.school] || ['Artefato Arcano'];
  const name = pick(names);
  const power = Math.round(20 * rarity.mult);
  db.prepare('INSERT INTO magic_artifacts (kingdom_id, name, school, rarity, power, day) VALUES (?,?,?,?,?,?)').run(kingdomId, name, mage.school, rarity.key, power, day);
  db.prepare('UPDATE magic_state SET artifacts_found = artifacts_found + 1, arcane_development = arcane_development + ? WHERE kingdom_id = ?').run(rarity.mult, kingdomId);
  db.prepare('UPDATE mages SET experience = experience + 10 WHERE id = ?').run(mageId);
  hist(kingdomId, day, rarity.icon, `${mage.name} descobriu um artefato ${rarity.name.toLowerCase()}: ${name}!`);
  return { message: `${rarity.icon} Artefato ${rarity.name} descoberto: "${name}"!` };
}

// ------------------------------------------------------------------
// Convocacao de criaturas
// ------------------------------------------------------------------
function summonCreature(kingdomId, mageId, creatureKey) {
  ensureState(kingdomId);
  const creature = M.CREATURES.find(c => c.key === creatureKey);
  if (!creature) throw new Error('Criatura desconhecida.');
  const mage = db.prepare("SELECT * FROM mages WHERE id = ? AND kingdom_id = ? AND status = 'ativo'").get(mageId, kingdomId);
  if (!mage) throw new Error('Mago indisponível.');
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  if (gold < M.SUMMON_COST) throw new Error(`Convocar custa 💰 ${M.SUMMON_COST}.`);
  E().applyEffectToKingdom(kingdomId, { gold: -M.SUMMON_COST });
  const day = kingdomDay(kingdomId);
  const controlChance = clamp(70 - creature.risk * 100 + mage.control * 0.4, 15, 92);
  const roll = ri(1, 100);
  if (roll > controlChance) {
    E().applyEffectToKingdom(kingdomId, { stability: -2, happiness: -1 });
    hist(kingdomId, day, '⚠️', `A convocação de ${creature.name} saiu do controle e causou estragos antes de desaparecer!`);
    return { message: `${creature.icon} A criatura ficou FORA DE CONTROLE (sorteio ${roll} > ${Math.round(controlChance)}%) e causou danos antes de sumir.` };
  }
  db.prepare('INSERT INTO magic_creatures (kingdom_id, creature_key, name, day) VALUES (?,?,?,?)').run(kingdomId, creature.key, creature.name, day);
  db.prepare('UPDATE magic_state SET creatures_summoned = creatures_summoned + 1 WHERE kingdom_id = ?').run(kingdomId);
  db.prepare('UPDATE mages SET experience = experience + 8 WHERE id = ?').run(mageId);
  hist(kingdomId, day, creature.icon, `${mage.name} convocou com sucesso: ${creature.name}!`);
  return { message: `${creature.icon} ${creature.name} convocado(a) com sucesso (sorteio ${roll} ≤ ${Math.round(controlChance)}%)!` };
}

// ------------------------------------------------------------------
// Portais dimensionais
// ------------------------------------------------------------------
function openPortal(kingdomId, mageId) {
  ensureState(kingdomId);
  const mage = db.prepare("SELECT * FROM mages WHERE id = ? AND kingdom_id = ? AND status = 'ativo'").get(mageId, kingdomId);
  if (!mage) throw new Error('Mago indisponível.');
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  if (gold < M.PORTAL_COST) throw new Error(`Abrir um portal custa 💰 ${M.PORTAL_COST}.`);
  E().applyEffectToKingdom(kingdomId, { gold: -M.PORTAL_COST });
  const day = kingdomDay(kingdomId);
  const roll = rnd(); let acc = 0, outcome = M.PORTAL_OUTCOMES[0];
  for (const o of M.PORTAL_OUTCOMES) { acc += o.chance; if (roll < acc) { outcome = o; break; } }
  db.prepare('UPDATE magic_state SET portals_opened = portals_opened + 1 WHERE kingdom_id = ?').run(kingdomId);
  let effText = '';
  if (outcome.key === 'recursos') { E().applyEffectToKingdom(kingdomId, { gold: 200 }); effText = ' +200 ouro.'; }
  else if (outcome.key === 'criatura') { E().applyEffectToKingdom(kingdomId, { stability: -3, happiness: -1 }); effText = ' Estabilidade -3.'; }
  else if (outcome.key === 'conhecimento') {
    try { db.prepare('UPDATE tech_state SET knowledge = knowledge + 25 WHERE kingdom_id = ?').run(kingdomId); } catch (_e) { __kotDev(_e); /* noop */ }
    effText = ' Conhecimento +25.';
  } else if (outcome.key === 'dimensao') {
    try { db.prepare('UPDATE tech_state SET knowledge = knowledge + 60 WHERE kingdom_id = ?').run(kingdomId); } catch (_e) { __kotDev(_e); /* noop */ }
    const name = `Dimensão ${pick(['do Eco', 'Fragmentada', 'das Marés Astrais', 'do Véu Fino', 'Esquecida', 'Cristalina'])}`;
    db.prepare('INSERT INTO dimensions (kingdom_id, name, danger, discovered_day) VALUES (?,?,?,?)').run(kingdomId, name, ri(2, 5), day);
    effText = ` Conhecimento +60 (raro!). Uma nova dimensão foi descoberta: "${name}" — agora pode ser explorada repetidamente na aba Portais.`;
  } else if (outcome.key === 'colapso') { E().applyEffectToKingdom(kingdomId, { gold: -100, stability: -2 }); effText = ' Ouro -100, Estabilidade -2.'; }
  hist(kingdomId, day, '🌀', `Portal dimensional: ${outcome.text}${effText}`);
  return { message: `🌀 ${outcome.text}${effText}` };
}

function exploreDimension(kingdomId, dimensionId, mageId) {
  ensureState(kingdomId);
  const dim = db.prepare('SELECT * FROM dimensions WHERE id = ? AND kingdom_id = ?').get(dimensionId, kingdomId);
  if (!dim) throw new Error('Dimensão não encontrada.');
  const mage = db.prepare("SELECT * FROM mages WHERE id = ? AND kingdom_id = ? AND status = 'ativo'").get(mageId, kingdomId);
  if (!mage) throw new Error('Mago indisponível.');
  const day = kingdomDay(kingdomId);
  const successChance = clamp(60 - dim.danger * 8 + mage.power * 0.3, 15, 90);
  const roll = ri(1, 100);
  db.prepare('UPDATE dimensions SET explorations = explorations + 1 WHERE id = ?').run(dimensionId);
  if (roll > successChance) {
    E().applyEffectToKingdom(kingdomId, { stability: -1, happiness: -0.5 });
    hist(kingdomId, day, '⚠️', `Exploração em "${dim.name}" deu errado — ${mage.name} voltou ferido(a).`);
    return { message: `⚠️ A exploração deu errado (sorteio ${roll} > ${Math.round(successChance)}%). ${mage.name} voltou ferido(a).` };
  }
  const gold = ri(50, 50 * dim.danger);
  E().applyEffectToKingdom(kingdomId, { gold });
  db.prepare('UPDATE mages SET experience = experience + 6 WHERE id = ?').run(mageId);
  hist(kingdomId, day, '🌀', `${mage.name} explorou "${dim.name}" com sucesso e trouxe recursos (💰 ${gold}).`);
  return { message: `✅ Exploração bem-sucedida (sorteio ${roll} ≤ ${Math.round(successChance)}%)! 💰 ${gold} trazido(s) de "${dim.name}".` };
}

// ------------------------------------------------------------------
// Guilda magica
// ------------------------------------------------------------------
function foundGuild(kingdomId, name) {
  ensureState(kingdomId);
  const st = db.prepare('SELECT * FROM magic_state WHERE kingdom_id = ?').get(kingdomId);
  if (st.guild_name) throw new Error('Seu reino já possui uma guilda mágica.');
  const mageCount = db.prepare("SELECT COUNT(*) c FROM mages WHERE kingdom_id = ? AND status = 'ativo'").get(kingdomId).c;
  if (mageCount < 2) throw new Error('É preciso ter ao menos 2 magos para fundar uma guilda.');
  const day = kingdomDay(kingdomId);
  const finalName = (name || '').trim() || pick(M.GUILD_NAMES);
  db.prepare('UPDATE magic_state SET guild_name = ?, guild_founded_day = ? WHERE kingdom_id = ?').run(finalName, day, kingdomId);
  hist(kingdomId, day, '🏛️', `A guilda "${finalName}" foi fundada.`);
  return { message: `Guilda "${finalName}" fundada!` };
}

// ------------------------------------------------------------------
// Modificadores agregados (escolas conhecidas -> efeitos, igual religiao/cultura)
// ------------------------------------------------------------------
function getModifiers(kingdomId) {
  ensureState(kingdomId);
  const schools = new Set(db.prepare("SELECT DISTINCT school FROM mages WHERE kingdom_id = ? AND status = 'ativo'").all(kingdomId).map(m => m.school));
  const m = {};
  const mageCount = db.prepare("SELECT COUNT(*) c FROM mages WHERE kingdom_id = ? AND status = 'ativo'").get(kingdomId).c;
  const scale = clamp(mageCount / 6, 0, 1);
  for (const sc of schools) {
    const d = M.SCHOOLS[sc];
    for (const [k, v] of Object.entries(d.effect)) m[k] = (m[k] || 0) + v * scale * 0.5;
  }
  return m;
}

// ------------------------------------------------------------------
// Tick diario: regeneracao de mana extra por mago/construcao (soma ao
// que ja existia desde a Etapa 4), sem novos eventos aleatorios dedicados
// (os eventos magicos ja fazem parte do grande catalogo da Etapa 20).
// ------------------------------------------------------------------
function advanceDay(kingdomId, day) {
  const notifications = [];
  ensureState(kingdomId);
  const mageCount = db.prepare("SELECT COUNT(*) c FROM mages WHERE kingdom_id = ? AND status = 'ativo'").get(kingdomId).c;
  if (mageCount > 0) db.prepare('UPDATE resources SET mana = mana + ? WHERE kingdom_id = ?').run(mageCount, kingdomId);
  return notifications;
}

// ------------------------------------------------------------------
// Visao para a interface
// ------------------------------------------------------------------
function getOverview(kingdomId) {
  ensureState(kingdomId);
  const st = db.prepare('SELECT * FROM magic_state WHERE kingdom_id = ?').get(kingdomId);
  const mages = db.prepare("SELECT * FROM mages WHERE kingdom_id = ? AND status = 'ativo' ORDER BY experience DESC").all(kingdomId).map(mg => {
    const rank = mageRank(mg.experience);
    return { id: mg.id, characterId: mg.character_id, name: mg.name, age: mg.age, sex: mg.sex, school: mg.school, schoolName: M.SCHOOLS[mg.school].name, schoolIcon: M.SCHOOLS[mg.school].icon,
      rankKey: rank.key, rankName: rank.name, rankIcon: rank.icon, power: mg.power, control: mg.control, experience: mg.experience };
  });
  const magicalSites = db.prepare(`
    SELECT ws.id, ws.type, ws.name, t.row, t.col FROM world_sites ws
    JOIN kingdom_sites ks ON ks.site_id = ws.id AND ks.kingdom_id = ?
    JOIN territories t ON t.id = ws.territory_id
    WHERE ws.type IN ('portal', 'fenomeno_magico', 'clareira_bestas', 'clareira_monstros_marinhos')
  `).all(kingdomId).map(s => {
    const ExplCat = require('./explorationCatalog');
    const def = ExplCat.SITE_TYPES[s.type];
    return { id: s.id, type: s.type, name: s.name, icon: def ? def.icon : '✨', row: s.row, col: s.col };
  });
  const artifacts = db.prepare('SELECT * FROM magic_artifacts WHERE kingdom_id = ? ORDER BY id DESC').all(kingdomId);
  const creatures = db.prepare("SELECT * FROM magic_creatures WHERE kingdom_id = ? AND status = 'domesticada' ORDER BY id DESC").all(kingdomId).map(c => {
    const def = M.CREATURES.find(x => x.key === c.creature_key);
    return { id: c.id, name: c.name, icon: def ? def.icon : '✨', power: def ? def.power : 0, day: c.day };
  });
  return {
    mana: manaOf(kingdomId), arcaneDevelopment: Math.round(st.arcane_development * 10) / 10, magicTechDone: magicTechDone(kingdomId),
    guildName: st.guild_name, guildFoundedDay: st.guild_founded_day,
    counters: { spellsCast: st.spells_cast, artifactsFound: st.artifacts_found, creaturesSummoned: st.creatures_summoned, portalsOpened: st.portals_opened, ritualsFailed: st.rituals_failed },
    mages, maxMages: maxMages(kingdomId), schools: Object.entries(M.SCHOOLS).map(([k, v]) => ({ key: k, name: v.name, icon: v.icon })),
    dimensions: db.prepare('SELECT * FROM dimensions WHERE kingdom_id = ? ORDER BY id DESC').all(kingdomId).map(d => ({ id: d.id, name: d.name, danger: d.danger, discoveredDay: d.discovered_day, explorations: d.explorations })),
    magicalSites,
    spells: M.SPELLS.map(s => ({ ...s, schoolName: M.SCHOOLS[s.school].name, schoolIcon: M.SCHOOLS[s.school].icon })),
    artifacts, creatures, creatureCatalog: M.CREATURES, ritualCost: M.RITUAL_DISCOVERY_COST, summonCost: M.SUMMON_COST, portalCost: M.PORTAL_COST,
    modifiers: getModifiers(kingdomId),
    history: db.prepare("SELECT * FROM history_events WHERE kingdom_id = ? AND category = 'magia' ORDER BY id DESC LIMIT 40").all(kingdomId),
  };
}
function getSnapshotFields(kingdomId) {
  const st = db.prepare('SELECT * FROM magic_state WHERE kingdom_id = ?').get(kingdomId);
  if (!st) return { mageCount: 0, spellsCast: 0, artifactsFound: 0, creaturesSummoned: 0, portalsOpened: 0, hasGuild: 0 };
  return {
    mageCount: db.prepare("SELECT COUNT(*) c FROM mages WHERE kingdom_id = ? AND status = 'ativo'").get(kingdomId).c,
    spellsCast: st.spells_cast, artifactsFound: st.artifacts_found, creaturesSummoned: st.creatures_summoned, portalsOpened: st.portals_opened,
    hasGuild: st.guild_name ? 1 : 0,
  };
}

module.exports = {
  ensureState, advanceDay, getModifiers, getOverview, getSnapshotFields,
  hireMage, castSpell, discoverArtifact, summonCreature, openPortal, foundGuild, exploreDimension,
};
