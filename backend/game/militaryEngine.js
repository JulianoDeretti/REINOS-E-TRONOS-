require('../database/dev');
// game/militaryEngine.js
// Motor de guerra: generais, exercitos, ordens de ataque e resolucao de
// batalha multifatorial (composicao, general, terreno, tecnologia, moral,
// suprimentos, fortificacoes e sorteio) -- mesmo padrao de probabilidade
// usado em todas as fases anteriores. Escopo: batalhas decisivas de UMA
// rodada (sem cerco plurianual) e defesa automatica do território natal
// durante guerras declaradas na Fase 13.

const db = require('../database/db');
const W = require('./warCatalog');
const Units = require('./militaryUnitsCatalog');
const Buildings = require('./buildingsCatalog');
const Characters = require('./charactersCatalog');

const E = () => require('./gameEngine');
const Diplomacy = () => require('./diplomacyEngine');
const Exploration = () => require('./explorationEngine');
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const rnd = Math.random;
const pick = (a) => a[Math.floor(rnd() * a.length)];
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));

function hist(kingdomId, day, icon, title) {
  db.prepare('INSERT INTO history_events (kingdom_id, year, icon, title, category) VALUES (?, ?, ?, ?, ?)')
    .run(kingdomId, E().getYear(day), icon, title, 'guerra');
}
const notif = (list, icon, category, message) => list.push({ icon, category, message });
const kingdomDay = (kingdomId) => db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kingdomId).current_day;
const aiRow = (id) => db.prepare('SELECT * FROM ai_kingdoms WHERE id = ?').get(id);

// ------------------------------------------------------------------
// Inicializacao
// ------------------------------------------------------------------
function ensureState(kingdomId) {
  if (!db.prepare('SELECT 1 FROM war_state WHERE kingdom_id = ?').get(kingdomId)) {
    db.prepare('INSERT INTO war_state (kingdom_id) VALUES (?)').run(kingdomId);
  }
  ensureHomeArmy(kingdomId);
}
function ensureHomeArmy(kingdomId) {
  let home = db.prepare('SELECT * FROM armies WHERE kingdom_id = ? AND is_home = 1').get(kingdomId);
  if (!home) {
    const day = kingdomDay(kingdomId);
    db.prepare("INSERT INTO armies (kingdom_id, name, status, is_home, created_day, composition_json) VALUES (?,?,?,?,?,?)")
      .run(kingdomId, 'Guarda da Capital', 'em_casa', 1, day, '{}');
    home = db.prepare('SELECT * FROM armies WHERE kingdom_id = ? AND is_home = 1').get(kingdomId);
  }
  return home;
}

// ------------------------------------------------------------------
// Generais (personagens, como os demais especialistas do reino)
// ------------------------------------------------------------------
function createGeneral(kingdomId, day, specialty, origin, min = 30, max = 70) {
  const spec = W.GENERAL_SPECIALTIES[specialty];
  const c = Characters.generateCitizen();
  const character = db.prepare(`INSERT INTO characters (kingdom_id, name, role, icon, age, sex, personality, attributes_json, bio, wealth, influence, status, birthplace, loyalty, reputation)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(kingdomId, c.name, spec.name, spec.icon, ri(28, 62), c.sex, c.personality, JSON.stringify(c.attributes),
    `${c.name} comanda as tropas do reino como ${spec.name.toLowerCase()}.`, ri(50, 300), ri(10, 30), 'ativo', c.birthplace, ri(45, 85), ri(30, 65));
  const cid = character.lastInsertRowid;
  const g = db.prepare('INSERT INTO generals (kingdom_id, character_id, name, age, sex, specialty, leadership, strategy, tactics, joined_day) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run(kingdomId, cid, c.name, ri(28, 62), c.sex, specialty, ri(min, max), ri(min, max), ri(min, max), day);
  db.prepare('INSERT INTO character_history (character_id, day, icon, title) VALUES (?, ?, ?, ?)').run(cid, day, spec.icon, `Nomeado(a) general do reino (${spec.name.toLowerCase()}, ${origin}).`);
  return { id: g.lastInsertRowid, name: c.name };
}
function maxGenerals(kingdomId) {
  const n = E().getActiveWithStats(kingdomId).filter(b => ['quartel', 'academia_guarda', 'fortaleza', 'cidadela'].includes(b.def.key)).length;
  return 2 + n;
}
function appointGeneral(kingdomId, specialty) {
  ensureState(kingdomId);
  if (!W.GENERAL_SPECIALTIES[specialty]) throw new Error('Especialidade inválida.');
  const n = db.prepare("SELECT COUNT(*) c FROM generals WHERE kingdom_id = ? AND status IN ('ativo','em_campanha')").get(kingdomId).c;
  if (n >= maxGenerals(kingdomId)) throw new Error(`Limite de ${maxGenerals(kingdomId)} generais. Construa quartéis, academias ou fortalezas para nomear mais.`);
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  if (gold < 200) throw new Error('Nomear um general custa 200 de ouro.');
  db.prepare('UPDATE resources SET gold = gold - 200 WHERE kingdom_id = ?').run(kingdomId);
  const r = createGeneral(kingdomId, kingdomDay(kingdomId), specialty, 'nomeado');
  return { message: `${r.name} foi nomeado(a) general do reino (também na aba Personagens).` };
}

// ------------------------------------------------------------------
// Exercitos: composicao a partir do estoque total de unidades do reino
// ------------------------------------------------------------------
function ownedUnits(kingdomId) {
  const rows = db.prepare('SELECT unit_key, quantity FROM army_units WHERE kingdom_id = ?').all(kingdomId);
  return Object.fromEntries(rows.map(r => [r.unit_key, r.quantity]));
}
function assignedUnits(kingdomId, excludeArmyId) {
  const armies = db.prepare('SELECT id, composition_json FROM armies WHERE kingdom_id = ?').all(kingdomId);
  const totals = {};
  for (const a of armies) {
    if (excludeArmyId && a.id === excludeArmyId) continue;
    const comp = JSON.parse(a.composition_json || '{}');
    for (const [k, v] of Object.entries(comp)) totals[k] = (totals[k] || 0) + v;
  }
  return totals;
}
function availableUnits(kingdomId, excludeArmyId) {
  const owned = ownedUnits(kingdomId);
  const assigned = assignedUnits(kingdomId, excludeArmyId);
  const avail = {};
  for (const k of Object.keys(owned)) avail[k] = Math.max(0, owned[k] - (assigned[k] || 0));
  return avail;
}
function createArmy(kingdomId, name, generalId, composition, mageId) {
  ensureState(kingdomId);
  const avail = availableUnits(kingdomId, null);
  const comp = {};
  for (const [key, qtyRaw] of Object.entries(composition || {})) {
    const qty = Math.max(0, Math.round(Number(qtyRaw) || 0));
    if (qty <= 0) continue;
    Units.getUnit(key); // valida a chave
    if (qty > (avail[key] || 0)) throw new Error(`Você só tem ${avail[key] || 0} de ${Units.getUnit(key).name} disponíveis (não alocados a outro exército).`);
    comp[key] = qty;
  }
  if (!Object.keys(comp).length) throw new Error('Escolha ao menos uma unidade para o exército.');
  if (generalId) {
    const g = db.prepare("SELECT * FROM generals WHERE id = ? AND kingdom_id = ? AND status = 'ativo'").get(generalId, kingdomId);
    if (!g) throw new Error('General indisponível.');
  }
  if (mageId) {
    const mg = db.prepare("SELECT * FROM mages WHERE id = ? AND kingdom_id = ? AND status = 'ativo'").get(mageId, kingdomId);
    if (!mg) throw new Error('Mago indisponível.');
  }
  const day = kingdomDay(kingdomId);
  const r = db.prepare('INSERT INTO armies (kingdom_id, name, general_id, composition_json, status, created_day, mage_id) VALUES (?,?,?,?,?,?,?)')
    .run(kingdomId, (name || '').trim() || 'Novo Exército', generalId || null, JSON.stringify(comp), 'em_casa', day, mageId || null);
  if (generalId) db.prepare("UPDATE generals SET status = 'em_campanha' WHERE id = ?").run(generalId);
  db.prepare('UPDATE war_state SET armies_created = armies_created + 1 WHERE kingdom_id = ?').run(kingdomId);
  return { message: `Exército "${(name || '').trim() || 'Novo Exército'}" formado com ${Object.values(comp).reduce((a, b) => a + b, 0)} unidades.`, id: r.lastInsertRowid };
}
function disbandArmy(kingdomId, armyId) {
  const a = db.prepare('SELECT * FROM armies WHERE id = ? AND kingdom_id = ?').get(armyId, kingdomId);
  if (!a) throw new Error('Exército não encontrado.');
  if (a.is_home) throw new Error('A Guarda da Capital não pode ser dissolvida.');
  if (a.status === 'em_campanha') throw new Error('Este exército está em campanha e não pode ser dissolvido agora.');
  db.prepare('DELETE FROM armies WHERE id = ?').run(armyId);
  if (a.general_id) db.prepare("UPDATE generals SET status = 'ativo' WHERE id = ?").run(a.general_id);
  return { message: 'Exército dissolvido; as unidades voltam a ficar disponíveis para outros exércitos.' };
}

// ------------------------------------------------------------------
// Forca de combate (composicao vs composicao, com vantagens)
// ------------------------------------------------------------------
function powerOf(composition, opposingComposition, sideBonus = 0) {
  let atk = 0, def = 0, speed = 0, n = 0;
  const oppCats = {};
  for (const [k, qty] of Object.entries(opposingComposition || {})) { const u = Units.getUnit(k); oppCats[u.category] = (oppCats[u.category] || 0) + qty; }
  const oppTotal = Object.values(oppCats).reduce((a, b) => a + b, 0) || 1;
  for (const [k, qty] of Object.entries(composition || {})) {
    const u = Units.getUnit(k);
    let mult = 1;
    const c = W.COUNTER[u.category];
    if (c && oppCats[c.strongVs]) mult += c.bonus * (oppCats[c.strongVs] / oppTotal);
    if (c && oppCats[c.weakVs]) mult -= (W.COUNTER[c.weakVs] ? W.COUNTER[c.weakVs].bonus : 0.3) * 0.6 * (oppCats[c.weakVs] / oppTotal);
    atk += u.attack * qty * Math.max(0.5, mult);
    def += u.defense * qty * Math.max(0.5, mult);
    speed += u.speed * qty; n += qty;
  }
  return { attack: Math.round(atk * (1 + sideBonus)), defense: Math.round(def * (1 + sideBonus)), avgSpeed: n ? speed / n : 0, count: n };
}
function techMult(kingdomId) {
  const done = new Set(db.prepare("SELECT tech_key FROM tech_research WHERE kingdom_id = ? AND status = 'done'").all(kingdomId).map(r => r.tech_key));
  const n = require('./techCatalog').TECHS.filter(t => ['militar', 'defesa', 'metalurgia'].includes(t.category) && done.has(t.key)).length;
  return 1 + n * 0.02;
}
function fortressBonus(kingdomId) {
  let bonus = 0;
  for (const b of E().getActiveWithStats(kingdomId)) if (W.FORTRESS_BONUS[b.def.key]) bonus += W.FORTRESS_BONUS[b.def.key] * b.row.level;
  return bonus;
}
function generalBonus(generalId, kind) {
  if (!generalId) return 0;
  const g = db.prepare('SELECT * FROM generals WHERE id = ?').get(generalId);
  if (!g) return 0;
  const spec = W.GENERAL_SPECIALTIES[g.specialty];
  const skill = (g.leadership + g.strategy + g.tactics) / 300; // 0..1
  let bonus = (kind === 'attack' ? (spec.atkBonus || 0) : (spec.defBonus || 0)) * (0.5 + skill);
  return bonus;
}


// ------------------------------------------------------------------
// Mercenarios (complemento da Etapa 15): contratacao instantanea, sem
// exigir construcao nem populacao disponivel -- so ouro, com sobretaxa.
// ------------------------------------------------------------------
const MERC_MARKUP = 2.0;
function mercenaryCost(unitKey, qty) {
  const u = Units.getUnit(unitKey);
  let gold = 0;
  for (const [res, amt] of Object.entries(u.cost)) gold += res === 'gold' ? amt : amt * 2;
  return Math.round(gold * MERC_MARKUP * qty);
}
function hireMercenary(kingdomId, unitKey, quantity) {
  ensureState(kingdomId);
  const qty = Math.max(1, Math.round(Number(quantity) || 0));
  let unit;
  try { unit = Units.getUnit(unitKey); } catch (_e) { __kotDev(_e); throw new Error('Unidade militar desconhecida.'); }
  if (unit.noRecruit) throw new Error('Esta unidade não se contrata: são tropas emprestadas por um vassalo.');
  const cost = mercenaryCost(unitKey, qty);
  const res = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId);
  if (res.gold < cost) throw new Error(`Contratar ${qty}x ${unit.name} como mercenário custa 💰 ${cost} (você tem ${Math.floor(res.gold)}).`);
  const day = kingdomDay(kingdomId);
  db.transaction(() => {
    db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(cost, kingdomId);
    const existing = db.prepare('SELECT * FROM army_units WHERE kingdom_id = ? AND unit_key = ?').get(kingdomId, unitKey);
    if (existing) db.prepare('UPDATE army_units SET quantity = quantity + ?, is_mercenary = 1 WHERE id = ?').run(qty, existing.id);
    else db.prepare('INSERT INTO army_units (kingdom_id, unit_key, quantity, is_mercenary) VALUES (?, ?, ?, 1)').run(kingdomId, unitKey, qty);
  })();
  hist(kingdomId, day, unit.icon, `${qty}x ${unit.name} mercenário(s) contratado(s).`);
  return { message: `${qty}x ${unit.name} mercenário(s) contratado(s) por 💰 ${cost} — já disponíveis, sem exigir população ou quartel.` };
}

// ------------------------------------------------------------------
// Mobilizacao (complemento da Etapa 15): politica de recrutamento
// ------------------------------------------------------------------
const MOBILIZATION_LEVELS = {
  normal: { name: 'Normal', recruitDiscount: 0, happiness: 0, goldPct: 0, foodPct: 0 },
  alerta: { name: 'Alerta', recruitDiscount: 0.1, happiness: -0.3, goldPct: -0.01, foodPct: 0 },
  parcial: { name: 'Mobilização Parcial', recruitDiscount: 0.2, happiness: -1, goldPct: -0.03, foodPct: -0.02 },
  total: { name: 'Mobilização Total', recruitDiscount: 0.35, happiness: -2.5, goldPct: -0.08, foodPct: -0.05 },
};
function setMobilization(kingdomId, level) {
  ensureState(kingdomId);
  if (!MOBILIZATION_LEVELS[level]) throw new Error('Nível de mobilização inválido.');
  db.prepare('UPDATE war_state SET mobilization = ? WHERE kingdom_id = ?').run(level, kingdomId);
  return { message: `Mobilização alterada para "${MOBILIZATION_LEVELS[level].name}".` };
}
function mobilizationOf(kingdomId) {
  const st = db.prepare('SELECT mobilization FROM war_state WHERE kingdom_id = ?').get(kingdomId);
  return (st && MOBILIZATION_LEVELS[st.mobilization]) || MOBILIZATION_LEVELS.normal;
}

// ------------------------------------------------------------------
// Ataque: exercito do jogador ataca territorio de um reino de IA
// ------------------------------------------------------------------
function distanceToTile(kingdomId, tile) {
  const own = db.prepare('SELECT row, col FROM territories WHERE owner_kingdom_id = ?').all(kingdomId);
  if (!own.length) return 99;
  return Math.min(...own.map(o => Math.max(Math.abs(o.row - tile.row), Math.abs(o.col - tile.col))));
}
const NAVAL_KEYS = new Set(['barco_guerra', 'galeao_guerra', 'navio_linha']);
function splitNaval(comp) {
  const land = {}, naval = {};
  for (const [k, qty] of Object.entries(comp || {})) (NAVAL_KEYS.has(k) ? naval : land)[k] = qty;
  return { land, naval };
}
function aiDefensePower(ai, day) {
  let power = 40 + (ai.tech_level || 10) * 1.3 + ({ militarista: 35, expansionista: 20, mercantil: 5, diplomatico: 8, isolacionista: 15 }[ai.personality] || 10) + ri(-10, 15);
  if (ai.defense_debuff_until && day && ai.defense_debuff_until > day) power *= 0.7; // sabotado pela espionagem militar
  return power;
}
function attackTerritory(kingdomId, armyId, territoryId, stanceKey, opts = {}) {
  ensureState(kingdomId);
  const army = db.prepare("SELECT * FROM armies WHERE id = ? AND kingdom_id = ?").get(armyId, kingdomId);
  if (!army) throw new Error('Exército não encontrado.');
  if (army.is_home) throw new Error('A Guarda da Capital defende o reino e não pode partir em campanha.');
  if (army.status === 'em_campanha') throw new Error('Este exército já está em campanha.');
  const comp = JSON.parse(army.composition_json || '{}');
  if (!Object.keys(comp).length) throw new Error('Este exército não tem unidades.');
  const territory = Exploration().tileById(territoryId);
  if (!territory) throw new Error('Território não encontrado.');
  const full = db.prepare('SELECT * FROM territories WHERE id = ?').get(territoryId);
  if (!full.owner_ai_kingdom_id) throw new Error('Este território não pertence a um reino de IA.');
  const ai = aiRow(full.owner_ai_kingdom_id);
  if (!Diplomacy().isAtWar(kingdomId, ai.id)) throw new Error(`Você precisa estar em GUERRA com ${ai.name} para atacar seu território (declare guerra na aba Diplomacia).`);
  const dist = distanceToTile(kingdomId, territory);
  let rangeBonus = 0; try { rangeBonus = require('./infraEngine').warRangeBonus(kingdomId); } catch (_e) { __kotDev(_e); /* noop */ }
  if (dist > 20 + rangeBonus) throw new Error(`Este território está longe demais (${dist} regiões; alcance atual ${20 + rangeBonus}) para o exército alcançar nesta campanha. Estradas militares, fortalezas e depósitos aumentam o alcance.`);
  const isNavalTarget = ['oceano', 'costa'].includes(territory.terrain);
  const { land, naval } = splitNaval(comp);
  if (isNavalTarget && !Object.keys(naval).length) throw new Error('Este território é marítimo — o exército precisa de unidades navais (barco de guerra, galeão, navio de linha).');
  if (!isNavalTarget && !Object.keys(land).length) throw new Error('Este território é terrestre — o exército precisa de unidades de terra (as navais não lutam aqui).');

  const day = kingdomDay(kingdomId);
  const needsSiege = !isNavalTarget && ((ai.tech_level || 0) >= W.SIEGE_THRESHOLD_TECH || ai.personality === 'militarista');
  if (needsSiege) return startSiege(kingdomId, army, ai, full, day, stanceKey);
  const Tac = require('./tacticalEngine'); const command = opts.command !== undefined && opts.command !== null ? !!opts.command : Tac.offenseMode(kingdomId) === 'comandar';
  if (command) return Tac.createOffensive(kingdomId, { armyId: army.id, territoryId: full.id, aiId: ai.id, stanceKey: stanceKey || null, naval: isNavalTarget, comp: isNavalTarget ? naval : land });
  const result = resolveBattle(kingdomId, army, ai, full, day, stanceKey, isNavalTarget ? naval : land, isNavalTarget);
  return result;
}
function resolveBattle(kingdomId, army, ai, territory, day, stanceKey, compOverride, isNaval, siegeDefenseOverride, tac) {
  // tac (opcional): resultado de uma batalha TATICA comandada { tier, ratio, lost: {unidade: baixas}, events } — substitui o sorteio; todo o resto (baixas reais, general, conquista, prisioneiros, relatorio) é igual
  const comp = compOverride || JSON.parse(army.composition_json || '{}');
  const stance = W.BATTLE_STANCES[stanceKey] || null;
  const events = [];
  // poder defensor: nivel tecnologico do reino de IA + personalidade + tamanho territorial, sem composicao explicita
  const aiPower = siegeDefenseOverride !== undefined ? siegeDefenseOverride : aiDefensePower(ai, day);
  const defCompProxy = isNaval
    ? { barco_guerra: Math.round(aiPower * 0.5), galeao_guerra: Math.round(aiPower * 0.35), navio_linha: Math.round(aiPower * 0.15) }
    : { soldado: Math.round(aiPower * 0.5), arqueiro: Math.round(aiPower * 0.3), cavaleiro: Math.round(aiPower * 0.2) };
  const atkP = powerOf(comp, defCompProxy, generalBonus(army.general_id, 'attack'));
  const defP = powerOf(defCompProxy, comp, 0);

  let attackScore = atkP.attack * techMult(kingdomId) * (army.morale / 100) * (army.supplies / 100);
  // Etapa 114: a organização militar do regime e o apoio dos militares também valem no ATAQUE (antes só contavam na defesa da capital)
  try { const mp = require('./govWorld').milPower(kingdomId); attackScore *= mp; if (Math.abs(mp - 1) >= 0.03) events.push({ icon: '🎖️', text: `Organização militar do regime: ${mp > 1 ? '+' : ''}${Math.round((mp - 1) * 100)}% de força no ataque.` }); } catch (_e) { __kotDev(_e); /* noop */ }
  // Etapa 115: bênção de batalha e guerra santa (religionExtra) somam ao ataque
  try { const bm = require('./religionExtra').battleMod(kingdomId, ai && ai.id); attackScore *= bm.mult; for (const n of bm.notes) events.push({ icon: n.slice(0, 2), text: n.slice(3) }); } catch (e) { console.error('religionExtra.battleMod', e.message); }
  let defenseScore = defP.defense * (1 + (isNaval ? 0 : (W.TERRAIN_DEFENSE[territory.terrain] || 0)));
  attackScore *= 1 - (isNaval ? 0 : (W.TERRAIN_ATTACK_PENALTY[territory.terrain] || 0));
  let mageNote = '';
  if (army.mage_id && !tac) {
    const mage = db.prepare('SELECT * FROM mages WHERE id = ?').get(army.mage_id);
    if (mage) {
      const Magic = require('./magicCatalog');
      const schoolDef = Magic.SCHOOLS[mage.school];
      const castChance = clamp(40 + mage.power * 0.5, 10, 85);
      const castRoll = ri(1, 100);
      if (castRoll <= castChance) {
        const combatBonus = (schoolDef.effect.combatPower || 0.04) + mage.power / 400;
        attackScore *= 1 + combatBonus;
        mageNote = ` ${schoolDef.icon} ${mage.name} apoiou a batalha com magia de ${schoolDef.name} (sorteio ${castRoll} ≤ ${Math.round(castChance)}%).`;
        events.push({ icon: schoolDef.icon, text: `${mage.name} lançou magia de apoio antes do combate.` });
      } else {
        mageNote = ` ${schoolDef.icon} ${mage.name} tentou apoiar com magia, mas o feitiço falhou (sorteio ${castRoll} > ${Math.round(castChance)}%).`;
      }
    }
  }
  if (stance && !tac) {
    attackScore *= stance.atkMult; defenseScore *= (1 / stance.defMult);
    if (stance.ambushChance && rnd() < stance.ambushChance) { attackScore *= 1.25; events.push({ icon: '🌀', text: 'O flanqueamento pegou o inimigo de surpresa!' }); }
  }

  // eventos aleatorios de batalha
  for (let i = 0; i < 2; i++) {
    if (!tac && rnd() < 0.35) {
      const ev = pick(W.BATTLE_EVENTS);
      if (ev.side === 'attacker' || ev.side === 'both') attackScore *= (1 + ev.mod);
      if (ev.side === 'defender' || ev.side === 'both') defenseScore *= (1 + ev.mod);
      events.push(ev);
    }
  }

  const total = attackScore + defenseScore;
  const ratio = tac ? tac.ratio / 100 : (total > 0 ? attackScore / total : 0.5);
  const roll = clamp(ratio * 100 + (tac ? 0 : ri(-14, 14)), 2, 98) / 100;
  const tier = tac ? W.RESULT_TIERS.find(t => t.key === tac.tier) : (W.RESULT_TIERS.find(t => roll >= t.min) || W.RESULT_TIERS[W.RESULT_TIERS.length - 1]);
  if (tac) for (const e of (tac.events || [])) events.push(e);

  const decisive = tier.key === 'vitoria_decisiva' || tier.key === 'derrota_decisiva';
  const won = tier.key === 'vitoria_decisiva' || tier.key === 'vitoria';
  const ownLossPct = won ? (decisive ? ri(4, 12) : ri(10, 22)) : (decisive ? ri(35, 55) : ri(20, 38));
  const newComp = {}; const lossesReport = [];
  let totalLost = 0, totalBefore = 0;
  for (const [k, qty] of Object.entries(comp)) {
    totalBefore += qty;
    const lost = tac ? Math.min(qty, Math.max(0, Math.round((tac.lost || {})[k] || 0))) : Math.min(qty, Math.round(qty * (ownLossPct / 100)));
    const remain = qty - lost;
    if (remain > 0) newComp[k] = remain;
    if (lost > 0) lossesReport.push({ unit: Units.getUnit(k).name, icon: Units.getUnit(k).icon, lost });
    totalLost += lost;
  }
  // remove as baixas do estoque total do reino (army_units)
  db.transaction(() => {
    for (const [k, qty] of Object.entries(comp)) {
      const lost = qty - (newComp[k] || 0);
      if (lost > 0) db.prepare('UPDATE army_units SET quantity = MAX(0, quantity - ?) WHERE kingdom_id = ? AND unit_key = ?').run(lost, kingdomId, k);
    }
  })();
  // reincorpora a parte da composicao que nao entrou neste combate (ex.: navios ao lutar em terra)
  if (compOverride) {
    const fullComp = JSON.parse(army.composition_json || '{}');
    for (const [k, qty] of Object.entries(fullComp)) if (!(k in comp)) newComp[k] = qty;
  }

  // general: ferido, experiencia, vitorias/derrotas
  let generalNote = '';
  if (army.general_id) {
    if (!won && rnd() < 0.12) {
      db.prepare("UPDATE generals SET status = 'ferido' WHERE id = ?").run(army.general_id);
      generalNote = ' O general ficou ferido e precisará se recuperar.';
    } else if (!won && decisive && rnd() < 0.05) {
      db.prepare("UPDATE generals SET status = 'morto' WHERE id = ?").run(army.general_id);
      const g = db.prepare('SELECT character_id FROM generals WHERE id = ?').get(army.general_id);
      if (g.character_id) db.prepare("UPDATE characters SET status = 'falecido' WHERE id = ?").run(g.character_id);
      db.prepare('UPDATE war_state SET generals_lost = generals_lost + 1 WHERE kingdom_id = ?').run(kingdomId);
      generalNote = ' O general MORREU em combate.';
    } else {
      db.prepare('UPDATE generals SET status = ?, experience = experience + ?, victories = victories + ?, defeats = defeats + ? WHERE id = ?')
        .run('ativo', won ? 8 : 4, won ? 1 : 0, won ? 0 : 1, army.general_id);
    }
  }

  let captured = false;
  if (won && totalLost < totalBefore) {
    db.prepare("UPDATE territories SET owner_kingdom_id = ?, owner_ai_kingdom_id = NULL, claimed_at = datetime('now') WHERE id = ?").run(kingdomId, territory.id);
    db.prepare('INSERT OR REPLACE INTO territory_unrest (kingdom_id, territory_id, day_conquered, unrest) VALUES (?,?,?,60)').run(kingdomId, territory.id, day);
    captured = true;
  }
  // prisioneiros de guerra
  let prisonersCaptured = 0;
  if (won && rnd() < W.PRISONER_CAPTURE_CHANCE) {
    prisonersCaptured = ri(3, decisive ? 25 : 12);
    db.prepare('INSERT INTO prisoners (kingdom_id, count) VALUES (?, ?) ON CONFLICT(kingdom_id) DO UPDATE SET count = count + ?').run(kingdomId, prisonersCaptured, prisonersCaptured);
  }

  db.transaction(() => {
    db.prepare('UPDATE armies SET composition_json = ?, status = ?, morale = ?, general_id = CASE WHEN ? THEN NULL ELSE general_id END WHERE id = ?')
      .run(JSON.stringify(newComp), Object.keys(newComp).length ? 'em_casa' : 'destruido', clamp(army.morale + (won ? 8 : -18)), army.general_id && (db.prepare('SELECT status FROM generals WHERE id = ?').get(army.general_id) || {}).status === 'morto' ? 1 : 0, army.id);
    if (army.general_id) {
      const gStatus = db.prepare('SELECT status FROM generals WHERE id = ?').get(army.general_id).status;
      if (gStatus !== 'morto') db.prepare("UPDATE generals SET status = 'ativo' WHERE id = ?").run(army.general_id);
    }
  })();

  db.prepare('UPDATE war_state SET battles_fought = battles_fought + 1, battles_won = battles_won + ?, battles_lost = battles_lost + ?, territories_conquered = territories_conquered + ? WHERE kingdom_id = ?')
    .run(won ? 1 : 0, won ? 0 : 1, captured ? 1 : 0, kingdomId);

  const report = {
    tier: tier.key, tierLabel: tier.label, tierIcon: tier.icon, ratio: Math.round(ratio * 100),
    attackerBefore: totalBefore, attackerLost: totalLost, attackerLosses: lossesReport,
    territory: { row: territory.row, col: territory.col, terrain: territory.terrain },
    aiName: ai.name, events: events.map(e => ({ icon: e.icon, text: e.text })), captured, generalNote, mageNote, prisonersCaptured, isNaval: !!isNaval, stance: stance ? stance.name : null,
  };
  db.prepare('INSERT INTO battles (kingdom_id, day, army_id, ai_kingdom_id, territory_id, mode, result, report_json, territory_captured) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(kingdomId, day, army.id, ai.id, territory.id, isNaval ? 'ataque_naval' : 'ataque', tier.key, JSON.stringify(report), captured ? 1 : 0);

  const msg = `${tier.icon} ${tier.label} contra ${ai.name} em (${territory.row + 1},${territory.col + 1})! ${totalLost}/${totalBefore} baixas.${captured ? ' Território CONQUISTADO!' : ''}${prisonersCaptured ? ` ${prisonersCaptured} prisioneiros capturados.` : ''}${generalNote}${mageNote}`;
  hist(kingdomId, day, tier.icon, `Batalha: ${tier.label} contra ${ai.name}${captured ? ' — território conquistado' : ''}.`);
  return { message: msg, report };
}

// ------------------------------------------------------------------
// Defesa: chamada pelo diplomacyEngine durante uma guerra ativa
// Retorna null se nao houve batalha real (usa o dano abstrato padrao),
// ou um relatorio se a Guarda da Capital efetivamente lutou.
// ------------------------------------------------------------------
// Etapa 75: a regra de PERDER UMA REGIÃO DE FRONTEIRA, extraída de defendHome para valer também nas incursões sem tropas em casa (diplomacyEngine.runWars): a capital e as cidades NUNCA são a região perdida
// (senão uma única derrota encerraria a campanha); a escolhida é a mais próxima do atacante.
function loseBorderTerritory(kingdomId, ai) {
  const myTiles = db.prepare('SELECT id, row, col FROM territories WHERE owner_kingdom_id = ? AND id NOT IN (SELECT territory_id FROM settlements WHERE kingdom_id = ?) AND id NOT IN (SELECT territory_id FROM kingdoms WHERE id = ?)').all(kingdomId, kingdomId, kingdomId);
  const aiTiles = db.prepare('SELECT row, col FROM territories WHERE owner_ai_kingdom_id = ?').all(ai.id);
  if (!myTiles.length || !aiTiles.length) return null;
  let best = myTiles[0], bestD = Infinity;
  for (const t of myTiles) for (const a of aiTiles) { const d = Math.max(Math.abs(t.row - a.row), Math.abs(t.col - a.col)); if (d < bestD) { bestD = d; best = t; } }
  db.prepare("UPDATE territories SET owner_ai_kingdom_id = ?, owner_kingdom_id = NULL, claimed_at = datetime('now') WHERE id = ?").run(ai.id, best.id);
  db.prepare('UPDATE war_state SET territories_lost = territories_lost + 1 WHERE kingdom_id = ?').run(kingdomId);
  try { db.prepare('INSERT INTO lost_territories (kingdom_id, territory_id, ai_id, day) VALUES (?, ?, ?, ?)').run(kingdomId, best.id, ai.id, kingdomDay(kingdomId)); } catch (_e) { __kotDev(_e); /* o resgate é um extra: nunca derruba a perda */ }
  return { row: best.row, col: best.col };
}
// Etapa 76 — RESGATE POR OURO: uma região tomada numa incursão pode ser comprada de volta (antes só se reconquistava guerreando). Custo = 3× o custo de reivindicá-la, ×1,5 enquanto se está em guerra com quem a tomou.
function ransomCostOf(kingdomId, territoryRow, aiId) {
  const E = require('./gameEngine'); const atWar = !!db.prepare('SELECT 1 x FROM diplomacy_relations WHERE kingdom_id = ? AND ai_kingdom_id = ? AND at_war = 1').get(kingdomId, aiId);
  return Math.round(E.computeClaimCost(kingdomId, territoryRow) * 3 * (atWar ? 1.5 : 1));
}
function listLostTerritories(kingdomId) {
  const out = [];
  for (const r of db.prepare('SELECT * FROM lost_territories WHERE kingdom_id = ? ORDER BY id').all(kingdomId)) {
    const t = db.prepare('SELECT * FROM territories WHERE id = ?').get(r.territory_id); if (!t || t.owner_ai_kingdom_id !== r.ai_id) { db.prepare('DELETE FROM lost_territories WHERE id = ?').run(r.id); continue; } // já mudou de mãos (reconquistada ou tomada por outro)
    const ai = db.prepare('SELECT name FROM ai_kingdoms WHERE id = ?').get(r.ai_id) || { name: 'um reino' };
    out.push({ territoryId: t.id, row: t.row, col: t.col, terrain: t.terrain, aiId: r.ai_id, aiName: ai.name, lostDay: r.day, cost: ransomCostOf(kingdomId, t, r.ai_id) });
  }
  return { lost: out, gold: Math.floor((db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId) || { gold: 0 }).gold) };
}
function ransomTerritory(kingdomId, territoryId) {
  const tid = Number(territoryId); const item = listLostTerritories(kingdomId).lost.find((x) => x.territoryId === tid); if (!item) throw new Error('Esta região não está entre as que você perdeu (ou já mudou de mãos).');
  const res = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId); if (res.gold < item.cost) throw new Error(`Resgatar esta região custa ${item.cost} de ouro (você tem ${Math.floor(res.gold)}).`);
  const day = kingdomDay(kingdomId);
  db.transaction(() => {
    db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(item.cost, kingdomId);
    db.prepare("UPDATE territories SET owner_kingdom_id = ?, owner_ai_kingdom_id = NULL, claimed_at = datetime('now') WHERE id = ?").run(kingdomId, tid);
    db.prepare('DELETE FROM lost_territories WHERE kingdom_id = ? AND territory_id = ?').run(kingdomId, tid);
    db.prepare('UPDATE diplomacy_relations SET trust = MIN(100, trust + 3) WHERE kingdom_id = ? AND ai_kingdom_id = ? AND at_war = 0').run(kingdomId, item.aiId);
  })();
  hist(kingdomId, day, '', `A região (${item.row + 1},${item.col + 1}) foi resgatada de ${item.aiName} por ${item.cost} de ouro.`);
  return { message: `Região (${item.row + 1},${item.col + 1}) resgatada de ${item.aiName} por ${item.cost} de ouro.`, cost: item.cost };
}
function defendHome(kingdomId, ai, day) {
  ensureState(kingdomId);
  const home = ensureHomeArmy(kingdomId);
  const comp = availableUnits(kingdomId, null); // tudo que nao esta em campanha defende a capital
  const totalHome = Object.values(comp).reduce((a, b) => a + b, 0);
  if (totalHome <= 0) return null; // sem tropas em casa: cai no dano abstrato do diplomacyEngine

  const aiPower = 30 + (ai.tech_level || 10) * 1.1 + ({ militarista: 30, expansionista: 18 }[ai.personality] || 8) + ri(-8, 12);
  const atkCompProxy = { soldado: Math.round(aiPower * 0.5), arqueiro: Math.round(aiPower * 0.3), cavaleiro: Math.round(aiPower * 0.2) };
  try { const Tac = require('./tacticalEngine'); if (Tac.shouldCommand(kingdomId)) { const b = Tac.createDefense(kingdomId, ai, day, atkCompProxy); return { wonDefense: true, pending: true, message: b.message }; } } catch (e) { console.error('tactical.defense', e.message); }
  const capital = db.prepare('SELECT t.terrain FROM kingdoms k JOIN territories t ON t.id = k.territory_id WHERE k.id = ?').get(kingdomId);

  const defP = powerOf(comp, atkCompProxy, generalBonus(home.general_id, 'defense') + fortressBonus(kingdomId));
  const atkP = powerOf(atkCompProxy, comp, 0);
  let defenseScore = defP.defense * (1 + (W.TERRAIN_DEFENSE[capital ? capital.terrain : 'planicie'] || 0) + fortressBonus(kingdomId));
  try { defenseScore *= require('./govWorld').milPower(kingdomId); } catch (_e) { __kotDev(_e); /* noop */ }
  let attackScore = atkP.attack;

  const total = attackScore + defenseScore;
  const ratio = total > 0 ? attackScore / total : 0.4;
  const roll = clamp(ratio * 100 + ri(-12, 12), 2, 98) / 100;
  const tier = W.RESULT_TIERS.find(t => roll >= t.min) || W.RESULT_TIERS[W.RESULT_TIERS.length - 1];
  const wonDefense = tier.key === 'derrota' || tier.key === 'derrota_decisiva'; // "derrota" do atacante (a IA) = defesa bem sucedida
  const decisive = tier.key === 'vitoria_decisiva' || tier.key === 'derrota_decisiva';
  const homeLossPct = wonDefense ? ri(2, 8) : (decisive ? ri(25, 45) : ri(12, 25));
  let lostUnits = 0;
  // as baixas sao proporcionais ao PODER DO ATACANTE (antes eram % do exercito inteiro: incursoes pequenas sangravam um exercito grande ate zero)
  const atkUnits = Object.values(atkCompProxy).reduce((a, b) => a + b, 0);
  const lossCap = Math.max(1, Math.ceil(atkUnits * (wonDefense ? 0.06 : (decisive ? 1.0 : 0.6))));
  const wantLoss = Math.min(Math.round(totalHome * homeLossPct / 100), lossCap); const lossFrac = totalHome > 0 ? wantLoss / totalHome : 0;
  db.transaction(() => {
    for (const [k, qty] of Object.entries(comp)) {
      const lost = Math.min(qty, Math.round(qty * lossFrac));
      if (lost > 0) { db.prepare('UPDATE army_units SET quantity = MAX(0, quantity - ?) WHERE kingdom_id = ? AND unit_key = ?').run(lost, kingdomId, k); lostUnits += lost; }
    }
  })();
  let territoryLost = null;
  if (!wonDefense && decisive) territoryLost = loseBorderTerritory(kingdomId, ai);
  db.prepare('UPDATE war_state SET battles_fought = battles_fought + 1, battles_won = battles_won + ?, battles_lost = battles_lost + ? WHERE kingdom_id = ?')
    .run(wonDefense ? 1 : 0, wonDefense ? 0 : 1, kingdomId);
  const label = wonDefense ? `A Guarda da Capital REPELIU o ataque de ${ai.name}!`
    : `A Guarda da Capital foi derrotada por ${ai.name} na defesa da capital.${territoryLost ? ` ${ai.name} ocupou uma região de fronteira (${territoryLost.row + 1},${territoryLost.col + 1})!` : ''}`;
  const report = { tier: tier.key, tierLabel: tier.label, tierIcon: tier.icon, defenderBefore: totalHome, defenderLost: lostUnits, aiName: ai.name, wonDefense, territoryLost };
  db.prepare('INSERT INTO battles (kingdom_id, day, army_id, ai_kingdom_id, territory_id, mode, result, report_json) VALUES (?,?,?,?,?,?,?,?)')
    .run(kingdomId, day, home.id, ai.id, null, 'defesa', tier.key, JSON.stringify(report));
  hist(kingdomId, day, wonDefense ? '🛡️' : '💀', label);
  return { message: `${tier.icon} ${label} ${lostUnits}/${totalHome} baixas.`, wonDefense, lostUnits };
}

// ------------------------------------------------------------------
// Visao para a interface
// ------------------------------------------------------------------
function compositionView(comp) {
  return Object.entries(comp || {}).map(([k, qty]) => { const u = Units.getUnit(k); return { key: k, name: u.name, icon: u.icon, category: u.category, qty, attack: u.attack * qty, defense: u.defense * qty }; });
}
function getOverview(kingdomId) {
  ensureState(kingdomId);
  const st = db.prepare('SELECT * FROM war_state WHERE kingdom_id = ?').get(kingdomId);
  const avail = availableUnits(kingdomId, null);
  const generals = db.prepare("SELECT * FROM generals WHERE kingdom_id = ? AND status IN ('ativo','em_campanha','ferido') ORDER BY (leadership+strategy+tactics) DESC").all(kingdomId).map(g => ({
    id: g.id, characterId: g.character_id, name: g.name, age: g.age, sex: g.sex, specialty: g.specialty, specialtyName: W.GENERAL_SPECIALTIES[g.specialty].name, icon: W.GENERAL_SPECIALTIES[g.specialty].icon,
    leadership: g.leadership, strategy: g.strategy, tactics: g.tactics, experience: g.experience, victories: g.victories, defeats: g.defeats, status: g.status }));
  const armies = db.prepare('SELECT * FROM armies WHERE kingdom_id = ? ORDER BY is_home DESC, id').all(kingdomId).map(a => {
    const comp = JSON.parse(a.composition_json || '{}');
    const general = a.general_id ? db.prepare('SELECT name, specialty FROM generals WHERE id = ?').get(a.general_id) : null;
    const mage = a.mage_id ? db.prepare('SELECT name, school FROM mages WHERE id = ?').get(a.mage_id) : null;
    const power = powerOf(comp, {}, 0);
    return { id: a.id, name: a.name, isHome: !!a.is_home, status: a.status, morale: Math.round(a.morale), supplies: Math.round(a.supplies),
      general: general ? { name: general.name, icon: W.GENERAL_SPECIALTIES[general.specialty].icon } : null,
      mage: mage ? { name: mage.name, icon: require('./magicCatalog').SCHOOLS[mage.school].icon } : null,
      composition: compositionView(comp), totalUnits: Object.values(comp).reduce((s, v) => s + v, 0), attack: power.attack, defense: power.defense };
  });
  const relations = db.prepare('SELECT ai_kingdom_id, at_war FROM diplomacy_relations WHERE kingdom_id = ? AND at_war = 1').all(kingdomId);
  const warTargets = relations.map(r => { const ai = aiRow(r.ai_kingdom_id); return ai ? { id: ai.id, name: ai.name, color: ai.color, symbol: ai.banner_symbol, techLevel: Math.round(ai.tech_level || 0), personality: ai.personality, magicSchool: ai.magic_school, magicLevel: ai.magic_level } : null; }).filter(Boolean);
  const battles = db.prepare('SELECT * FROM battles WHERE kingdom_id = ? ORDER BY id DESC LIMIT 20').all(kingdomId).map(b => ({ id: b.id, day: b.day, mode: b.mode, result: b.result, captured: !!b.territory_captured, report: JSON.parse(b.report_json) }));
  const fortress = Math.round(fortressBonus(kingdomId) * 100);
  const sieges = db.prepare("SELECT * FROM sieges WHERE kingdom_id = ? AND status = 'ativo'").all(kingdomId).map(s => {
    const ai = aiRow(s.ai_kingdom_id); const t = db.prepare('SELECT row, col, terrain FROM territories WHERE id = ?').get(s.territory_id);
    const army = db.prepare('SELECT name, supplies FROM armies WHERE id = ?').get(s.army_id);
    return { id: s.id, aiName: ai ? ai.name : '???', territory: t, armyName: army ? army.name : '???', armySupplies: army ? Math.round(army.supplies) : 0,
      daysElapsed: s.days_elapsed, defenseRemaining: Math.round(s.defense_remaining), maxDays: W.SIEGE.maxDays };
  });
  const prisoners = prisonersOf(kingdomId);
  const unrest = db.prepare('SELECT * FROM territory_unrest WHERE kingdom_id = ?').all(kingdomId).map(u => {
    const t = db.prepare('SELECT row, col FROM territories WHERE id = ?').get(u.territory_id);
    return { territoryId: u.territory_id, row: t.row, col: t.col, unrest: Math.round(u.unrest), daysSince: 0 };
  });
  return {
    counters: { battlesFought: st.battles_fought, battlesWon: st.battles_won, battlesLost: st.battles_lost, territoriesConquered: st.territories_conquered,
      territoriesLost: st.territories_lost, armiesCreated: st.armies_created, generalsLost: st.generals_lost },
    availableUnits: Object.entries(avail).filter(([, q]) => q > 0).map(([k, q]) => { const u = Units.getUnit(k); return { key: k, name: u.name, icon: u.icon, category: u.category, qty: q, attack: u.attack, defense: u.defense }; }),
    generals, maxGenerals: maxGenerals(kingdomId), armies, warTargets, battles, fortressBonusPct: fortress,
    specialties: Object.entries(W.GENERAL_SPECIALTIES).map(([k, v]) => ({ key: k, name: v.name, icon: v.icon })),
    counterInfo: W.COUNTER, stances: Object.entries(W.BATTLE_STANCES).map(([k, v]) => ({ key: k, name: v.name, icon: v.icon, desc: v.desc })),
    sieges, prisoners, unrest, spyMissions: Object.entries(W.SPY_MISSIONS).map(([k, v]) => ({ key: k, name: v.name, icon: v.icon, cost: v.cost, desc: v.desc })),
    mobilization: mobilizationOf(kingdomId).name, mobilizationLevels: Object.entries(W.MOBILIZATION_LEVELS || MOBILIZATION_LEVELS).map(([k, v]) => ({ key: k, name: v.name })),
    history: db.prepare("SELECT * FROM history_events WHERE kingdom_id = ? AND category = 'guerra' ORDER BY id DESC LIMIT 40").all(kingdomId),
  };
}
function getSnapshotFields(kingdomId) {
  const st = db.prepare('SELECT * FROM war_state WHERE kingdom_id = ?').get(kingdomId);
  if (!st) return { battlesFought: 0, battlesWon: 0, territoriesConquered: 0, armiesCreated: 0, generalsCount: 0, prisonersCount: 0, siegesWon: 0 };
  return {
    battlesFought: st.battles_fought, battlesWon: st.battles_won, territoriesConquered: st.territories_conquered, armiesCreated: st.armies_created,
    generalsCount: db.prepare("SELECT COUNT(*) c FROM generals WHERE kingdom_id = ? AND status IN ('ativo','em_campanha','ferido')").get(kingdomId).c,
    prisonersCount: prisonersOf(kingdomId).count, siegesWon: db.prepare("SELECT COUNT(*) c FROM sieges WHERE kingdom_id = ? AND status = 'vencido'").get(kingdomId).c,
  };
}

// ------------------------------------------------------------------
// Tick diario: recuperacao de moral/suprimentos, cura de generais feridos
// ------------------------------------------------------------------

// ------------------------------------------------------------------
// Cercos plurianuais (Etapa 17)
// ------------------------------------------------------------------
function startSiege(kingdomId, army, ai, territory, day, stanceKey) {
  const defensePower = aiDefensePower(ai, day);
  db.prepare("UPDATE armies SET status = 'em_campanha' WHERE id = ?").run(army.id);
  const r = db.prepare('INSERT INTO sieges (kingdom_id, army_id, ai_kingdom_id, territory_id, started_day, defense_remaining) VALUES (?,?,?,?,?,?)')
    .run(kingdomId, army.id, ai.id, territory.id, day, defensePower);
  hist(kingdomId, day, '🏰', `Cerco iniciado a um território de ${ai.name} em (${territory.row + 1},${territory.col + 1}).`);
  return { message: `🏰 Este território é fortemente defendido — um CERCO foi iniciado em vez de uma batalha única. O exército consumirá suprimentos até a defesa ceder, o exército recuar por falta de suprimentos, ou você ordenar um assalto na aba Cercos.`, siege: true, siegeId: r.lastInsertRowid };
}
function assaultSiege(kingdomId, siegeId, stanceKey, opts = {}) {
  const s = db.prepare("SELECT * FROM sieges WHERE id = ? AND kingdom_id = ? AND status = 'ativo'").get(siegeId, kingdomId);
  if (!s) throw new Error('Cerco não encontrado.');
  const army = db.prepare('SELECT * FROM armies WHERE id = ?').get(s.army_id);
  const ai = aiRow(s.ai_kingdom_id);
  const territory = db.prepare('SELECT * FROM territories WHERE id = ?').get(s.territory_id);
  const day = kingdomDay(kingdomId);
  const Tac = require('./tacticalEngine'); const command = opts.command !== undefined && opts.command !== null ? !!opts.command : Tac.offenseMode(kingdomId) === 'comandar';
  if (command) return Tac.createOffensive(kingdomId, { armyId: army.id, territoryId: territory.id, aiId: ai.id, stanceKey: stanceKey || null, naval: false, comp: JSON.parse(army.composition_json || '{}'), siegeId, defenseOverride: s.defense_remaining });
  const result = resolveBattle(kingdomId, army, ai, territory, day, stanceKey, null, false, s.defense_remaining);
  db.prepare("UPDATE sieges SET status = 'concluido' WHERE id = ?").run(siegeId);
  return result;
}
function abandonSiege(kingdomId, siegeId) {
  const s = db.prepare("SELECT * FROM sieges WHERE id = ? AND kingdom_id = ? AND status = 'ativo'").get(siegeId, kingdomId);
  if (!s) throw new Error('Cerco não encontrado.');
  db.prepare("UPDATE sieges SET status = 'abandonado' WHERE id = ?").run(siegeId);
  db.prepare("UPDATE armies SET status = 'em_casa' WHERE id = ?").run(s.army_id);
  return { message: 'O exército recuou do cerco e retorna para casa.' };
}
function runSieges(kingdomId, day, notifications) {
  for (const s of db.prepare("SELECT * FROM sieges WHERE kingdom_id = ? AND status = 'ativo'").all(kingdomId)) {
    const army = db.prepare('SELECT * FROM armies WHERE id = ?').get(s.army_id);
    const ai = aiRow(s.ai_kingdom_id);
    if (!army || !ai) { db.prepare("UPDATE sieges SET status = 'abandonado' WHERE id = ?").run(s.id); continue; }
    let logiMult = 1; try { logiMult = require('./infraExtra').supplyDrainMult(kingdomId, s.territory_id); } catch (_e) { __kotDev(_e); /* noop */ }
    const newSupplies = Math.max(0, army.supplies - W.SIEGE.attackerSupplyDrainPerDay * logiMult);
    let newDefense = Math.max(0, s.defense_remaining * (1 - W.SIEGE.defenderDefenseDecayPerDay));
    db.prepare('UPDATE armies SET supplies = ? WHERE id = ?').run(newSupplies, army.id);
    // escaramuca ocasional (pequenas baixas dos dois lados, sem resolver o cerco)
    if (rnd() < W.SIEGE.skirmishChance) {
      const comp = JSON.parse(army.composition_json || '{}');
      const lossPct = ri(1, 5);
      const newComp = {}; let lost = 0;
      for (const [k, qty] of Object.entries(comp)) { const l = Math.round(qty * lossPct / 100); const remain = qty - l; if (remain > 0) newComp[k] = remain; lost += l; if (l > 0) db.prepare('UPDATE army_units SET quantity = MAX(0, quantity - ?) WHERE kingdom_id = ? AND unit_key = ?').run(l, kingdomId, k); }
      db.prepare('UPDATE armies SET composition_json = ? WHERE id = ?').run(JSON.stringify(newComp), army.id);
      newDefense = Math.max(0, newDefense - ri(1, 4));
      if (lost) notif(notifications, '⚔️', 'info', `Escaramuça no cerco a ${ai.name}: ${lost} baixas de cada lado.`);
    }
    db.prepare('UPDATE sieges SET days_elapsed = days_elapsed + 1, defense_remaining = ? WHERE id = ?').run(newDefense, s.id);
    const territory = db.prepare('SELECT * FROM territories WHERE id = ?').get(s.territory_id);
    if (newDefense <= 2) {
      // defensor cede: conquista automatica
      db.prepare("UPDATE territories SET owner_kingdom_id = ?, owner_ai_kingdom_id = NULL, claimed_at = datetime('now') WHERE id = ?").run(kingdomId, territory.id);
      db.prepare('INSERT OR REPLACE INTO territory_unrest (kingdom_id, territory_id, day_conquered, unrest) VALUES (?,?,?,60)').run(kingdomId, territory.id, day);
      db.prepare("UPDATE sieges SET status = 'vencido' WHERE id = ?").run(s.id);
      db.prepare("UPDATE armies SET status = 'em_casa' WHERE id = ?").run(army.id);
      db.prepare('UPDATE war_state SET territories_conquered = territories_conquered + 1, battles_won = battles_won + 1 WHERE kingdom_id = ?').run(kingdomId);
      const text = `Após ${s.days_elapsed + 1} dias de cerco, o território de ${ai.name} em (${territory.row + 1},${territory.col + 1}) CAIU!`;
      hist(kingdomId, day, '🏆', text); notif(notifications, '🏆', 'success', text);
    } else if (newSupplies <= 0) {
      db.prepare("UPDATE sieges SET status = 'fracassado' WHERE id = ?").run(s.id);
      db.prepare("UPDATE armies SET status = 'em_casa' WHERE id = ?").run(army.id);
      db.prepare('UPDATE war_state SET battles_lost = battles_lost + 1 WHERE kingdom_id = ?').run(kingdomId);
      const text = `O cerco a ${ai.name} fracassou: o exército ficou sem suprimentos e recuou.`;
      hist(kingdomId, day, '💀', text); notif(notifications, '💀', 'alert', text);
    } else if (s.days_elapsed + 1 >= W.SIEGE.maxDays) {
      db.prepare("UPDATE sieges SET status = 'abandonado' WHERE id = ?").run(s.id);
      db.prepare("UPDATE armies SET status = 'em_casa' WHERE id = ?").run(army.id);
      notif(notifications, '⌛', 'warning', `O cerco a ${ai.name} se arrastou demais e foi abandonado.`);
    }
  }
}

// ------------------------------------------------------------------
// Prisioneiros de guerra (Etapa 17)
// ------------------------------------------------------------------
function prisonersOf(kingdomId) { return db.prepare('SELECT * FROM prisoners WHERE kingdom_id = ?').get(kingdomId) || { count: 0, in_labor: 0 }; }
function ransomPrisoners(kingdomId, amount) {
  const p = prisonersOf(kingdomId);
  const n = Math.max(1, Math.min(p.count, Math.round(Number(amount) || 0)));
  if (n > p.count) throw new Error(`Você só tem ${p.count} prisioneiros.`);
  const gold = n * W.PRISONER_RANSOM_GOLD;
  db.prepare('UPDATE prisoners SET count = count - ? WHERE kingdom_id = ?').run(n, kingdomId);
  E().applyEffectToKingdom(kingdomId, { gold });
  return { message: `${n} prisioneiro(s) resgatado(s) por 💰 ${gold}.` };
}
function assignPrisonersLabor(kingdomId, amount) {
  const p = prisonersOf(kingdomId);
  const n = Math.max(1, Math.min(p.count - p.in_labor, Math.round(Number(amount) || 0)));
  if (n <= 0) throw new Error('Não há prisioneiros livres para trabalho forçado.');
  db.prepare('UPDATE prisoners SET in_labor = in_labor + ? WHERE kingdom_id = ?').run(n, kingdomId);
  return { message: `${n} prisioneiro(s) postos em trabalho forçado — pequeno bônus de produção enquanto durar.` };
}
function releasePrisoners(kingdomId, amount) {
  const p = prisonersOf(kingdomId);
  const n = Math.max(1, Math.min(p.count, Math.round(Number(amount) || 0)));
  db.prepare('UPDATE prisoners SET count = count - ?, in_labor = MAX(0, in_labor - ?) WHERE kingdom_id = ?').run(n, n, kingdomId);
  try { db.prepare('UPDATE politics SET reputation = MIN(100, reputation + ?) WHERE kingdom_id = ?').run(Math.min(6, n), kingdomId); } catch (_e) { __kotDev(_e); /* noop */ }
  return { message: `${n} prisioneiro(s) libertado(s) — a reputação do reino melhora.` };
}

// ------------------------------------------------------------------
// Espionagem militar dedicada (Etapa 17)
// ------------------------------------------------------------------
function militarySpy(kingdomId, aiKingdomId, missionKey) {
  ensureState(kingdomId);
  const mission = W.SPY_MISSIONS[missionKey];
  if (!mission) throw new Error('Missão inválida.');
  const ai = aiRow(aiKingdomId);
  if (!ai) throw new Error('Reino não encontrado.');
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  if (gold < mission.cost) throw new Error(`Custo da missão: 💰 ${mission.cost}.`);
  E().applyEffectToKingdom(kingdomId, { gold: -mission.cost });
  const day = kingdomDay(kingdomId);
  const chance = 55;
  const roll = ri(1, 100);
  if (roll > chance) {
    try { require('./diplomacyEngine').getOverview && null; } catch (_e) { __kotDev(_e); /* noop */ }
    return { message: `${mission.icon} Missão FRACASSADA (sorteio ${roll} > ${chance}). Os agentes voltaram sem informações.` };
  }
  if (missionKey === 'reconhecer') {
    const power = Math.round(aiDefensePower(ai, day) * (0.85 + rnd() * 0.3));
    return { message: `${mission.icon} Reconhecimento bem-sucedido: a força defensiva estimada de ${ai.name} é de aproximadamente ${power}.`, estimate: power };
  }
  if (missionKey === 'sabotar') {
    db.prepare('UPDATE ai_kingdoms SET defense_debuff_until = ? WHERE id = ?').run(day + 20, ai.id);
    hist(kingdomId, day, '💣', `Fortificações de ${ai.name} sabotadas por espiões.`);
    return { message: `${mission.icon} Sabotagem bem-sucedida! As defesas de ${ai.name} ficam enfraquecidas por 20 dias.` };
  }
  return { message: 'Missão concluída.' };
}

// ------------------------------------------------------------------
// Resistencia em territorio recem-conquistado (Etapa 17)
// ------------------------------------------------------------------
function runUnrest(kingdomId, day, notifications) {
  for (const u of db.prepare('SELECT * FROM territory_unrest WHERE kingdom_id = ?').all(kingdomId)) {
    const age = day - u.day_conquered;
    if (age > W.UNREST_DAYS) { db.prepare('DELETE FROM territory_unrest WHERE kingdom_id = ? AND territory_id = ?').run(kingdomId, u.territory_id); continue; }
    const decayed = Math.max(0, u.unrest - 1.5);
    db.prepare('UPDATE territory_unrest SET unrest = ? WHERE kingdom_id = ? AND territory_id = ?').run(decayed, kingdomId, u.territory_id);
    if (rnd() < W.UNREST_REVOLT_BASE * (decayed / 60)) {
      const t = db.prepare('SELECT row, col FROM territories WHERE id = ?').get(u.territory_id);
      E().applyEffectToKingdom(kingdomId, { stability: -2 });
      const text = `Revolta na região recém-conquistada (${t.row + 1},${t.col + 1}): a população local resiste à ocupação.`;
      hist(kingdomId, day, '🔥', text); notif(notifications, '🔥', 'warning', text);
    }
  }
}

function advanceDay(kingdomId, day) {
  const notifications = [];
  ensureState(kingdomId);
  for (const a of db.prepare("SELECT * FROM armies WHERE kingdom_id = ? AND status = 'em_casa'").all(kingdomId)) {
    db.prepare('UPDATE armies SET morale = MIN(100, morale + 0.5), supplies = MIN(100, supplies + 1) WHERE id = ?').run(a.id);
  }
  for (const g of db.prepare("SELECT * FROM generals WHERE kingdom_id = ? AND status = 'ferido'").all(kingdomId)) {
    if (rnd() < 0.08) { db.prepare("UPDATE generals SET status = 'ativo' WHERE id = ?").run(g.id); notif(notifications, '⚕️', 'success', `General ${g.name} se recuperou dos ferimentos.`); }
  }
  runSieges(kingdomId, day, notifications);
  runUnrest(kingdomId, day, notifications);
  return notifications;
}

function getModifiers(kingdomId) {
  const mob = mobilizationOf(kingdomId);
  const labor = prisonersOf(kingdomId).in_labor;
  return { happiness: mob.happiness, goldPct: mob.goldPct * 100 + Math.min(5, labor * 0.15), foodPct: mob.foodPct * 100 };
}

module.exports = {
  loseBorderTerritory, listLostTerritories, ransomTerritory,
  ensureState, ensureHomeArmy, advanceDay, getOverview, getSnapshotFields, getModifiers,
  appointGeneral, createArmy, disbandArmy, attackTerritory, defendHome,
  hireMercenary, mercenaryCost, setMobilization, mobilizationOf, MOBILIZATION_LEVELS,
  resolveBattle, aiDefensePower, generalBonus, techMult, splitNaval, NAVAL_KEYS,
  assaultSiege, abandonSiege, prisonersOf, ransomPrisoners, assignPrisonersLabor, releasePrisoners, militarySpy,
};
