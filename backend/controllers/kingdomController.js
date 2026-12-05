require('../database/dev');
// controllers/kingdomController.js
const db = require('../database/db');
const Sec = require('../middleware/security');
const Engine = require('../game/gameEngine');
const Governments = require('../game/governmentsCatalog');
const { generateStartingCharacters } = require('../game/charactersCatalog');
const Origins = require('../game/originCatalog'); const Origins2 = require('../game/originSetup');

const INITIAL_RESOURCES = { gold: 5000, food: 3000, wood: 2000, stone: 1500, iron: 500, crystals: 50 };
const INITIAL_POPULATION = { total: 1000, farmers: 500, workers: 250, merchants: 100, nobles: 20, guards: 100, others: 30 };

function serializeKingdom(kingdomId) {
  const kingdom = db.prepare('SELECT * FROM kingdoms WHERE id = ?').get(kingdomId);
  if (!kingdom) return null;
  const capital = db.prepare('SELECT * FROM capitals WHERE kingdom_id = ?').get(kingdomId);
  const resources = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kingdomId);
  const population = db.prepare('SELECT * FROM population WHERE kingdom_id = ?').get(kingdomId);
  const territory = db.prepare('SELECT * FROM territories WHERE id = ?').get(kingdom.territory_id);
  const history = db.prepare(
    'SELECT id, year, icon, title, created_at FROM history_events WHERE kingdom_id = ? ORDER BY id ASC'
  ).all(kingdomId);
  const gov = Governments.getGovernment(kingdom.government);

  let protests = { active: 0, maxStage: 0 }; try { protests = require('../game/cityProtests').summary(kingdomId); } catch (_e) { __kotDev(_e); /* sem protestos */ }
  return {
    protests, // Etapa 101: quantas cidades protestam e o estágio mais alto (a música de revolta usa)
    id: kingdom.id,
    name: kingdom.name,
    rulerName: kingdom.ruler_name,
    government: kingdom.government,
    governmentLabel: gov?.name || kingdom.government,
    governmentIcon: gov?.icon || '🏛️',
    color: kingdom.color,
    banner: {
      symbol: kingdom.banner_symbol,
      background: kingdom.banner_bg,
      pattern: kingdom.banner_pattern,
      background2: kingdom.banner_bg2 || '',
      division: kingdom.banner_division || 'inteira',
      border: kingdom.banner_border || 'nenhuma', borderColor: kingdom.banner_border_color || '', base: kingdom.banner_base || 'nenhuma', symbol2: kingdom.banner_symbol2 || '', size: kingdom.banner_size || 'medio', shape: kingdom.banner_shape || 'retangular', patternColor: kingdom.banner_pattern_color || '',
    },
    identity: { origin: kingdom.origin || '', rulerPast: kingdom.ruler_past || '', tradition: kingdom.tradition || '', dynasty: kingdom.dynasty || '', motto: kingdom.motto || '' },
    stability: kingdom.stability,
    happiness: kingdom.happiness,
    taxRate: kingdom.tax_rate,
    day: kingdom.current_day,
    season: Engine.getSeason(kingdom.current_day),
    seasonLabel: Engine.SEASON_LABELS[Engine.getSeason(kingdom.current_day)],
    year: Engine.getYear(kingdom.current_day), seasonNotes: Engine.SEASON_NOTES[Engine.getSeason(kingdom.current_day)], ...require('../game/calendar').fields(kingdom.current_day),
    createdAt: kingdom.created_at,
    capital: capital ? { name: capital.name, level: capital.level, population: capital.population } : null,
    territory: territory ? { id: territory.id, row: territory.row, col: territory.col, terrain: territory.terrain } : null,
    resources: resources ? {
      gold: resources.gold, food: resources.food, wood: resources.wood,
      stone: resources.stone, iron: resources.iron, crystals: resources.crystals,
      coal: resources.coal, copper: resources.copper, silver: resources.silver, marble: resources.marble,
      mana: resources.mana,
    } : null,
    population: population ? {
      total: population.total, farmers: population.farmers, workers: population.workers,
      merchants: population.merchants, nobles: population.nobles, guards: population.guards, others: population.others,
    } : null,
    history,
  };
}

function getKingdom(req, res) {
  const kingdom = db.prepare('SELECT id FROM kingdoms WHERE user_id = ?').get(req.userId);
  if (!kingdom) {
    return res.status(404).json({ error: 'Voce ainda nao possui um reino.' });
  }
  return res.json(serializeKingdom(kingdom.id));
}

function createKingdom(req, res) {
  const existing = db.prepare('SELECT id FROM kingdoms WHERE user_id = ?').get(req.userId);
  if (existing) {
    return res.status(409).json({ error: 'Voce ja possui um reino fundado.' });
  }

  const { name, rulerName, capitalName, government, color, bannerSymbol, bannerBg, bannerPattern, territoryId } = req.body || {};

  let cleanName, cleanRuler, cleanCapital;
  try { cleanName = Sec.sanitizeText(name, { label: 'Nome do reino', max: 40 }); cleanRuler = Sec.sanitizeText(rulerName, { label: 'Nome do governante', max: 40 }); cleanCapital = Sec.sanitizeText(capitalName, { label: 'Nome da capital', max: 40 }); Sec.assertBanner({ ...(req.body || {}), bannerSymbol, bannerBg, bannerPattern }); } catch (e) { return res.status(400).json({ error: e.message }); }
  if (!Governments.isValidGovernment(government)) return res.status(400).json({ error: 'Escolha uma forma de governo valida.' });
  if (!color || !/^#[0-9a-fA-F]{6}$/.test(color)) return res.status(400).json({ error: 'Escolha uma cor valida para o reino.' });
  if (!bannerSymbol) return res.status(400).json({ error: 'Escolha um simbolo para a bandeira.' });
  try { Sec.assertBanner(req.body || {}); } catch (e) { return res.status(400).json({ error: e.message }); } // Etapa 104: catálogo único
  if (!territoryId) return res.status(400).json({ error: 'Escolha um territorio inicial no mapa.' });

  const territory = db.prepare('SELECT * FROM territories WHERE id = ?').get(territoryId);
  if (!territory) return res.status(404).json({ error: 'Territorio nao encontrado.' });
  if (territory.owner_kingdom_id) return res.status(409).json({ error: 'Esse territorio ja foi ocupado por outro reino.' });
  if (territory.terrain === 'oceano') return res.status(400).json({ error: 'Nao e possivel fundar um reino no oceano.' });

  let extra; try { extra = Origins.validate(req.body); } catch (err) { return res.status(400).json({ error: err.message }); }
  if (extra.origin && Origins.ORIGINS[extra.origin].coastal && !['costa', 'recife'].includes(territory.terrain)) { /* só um aviso na história: colonos de além-mar preferem a costa, mas não é proibido */ }
  const gov = Governments.getGovernment(government);
  const resources = { ...INITIAL_RESOURCES };
  const population = { ...INITIAL_POPULATION };
  // Etapa 92: origem, passado do governante e tradição ajustam o ponto de partida (cada bônus tem um custo; nada fica negativo)
  const dl = Origins.startDeltas(extra); for (const [k, v] of Object.entries(dl.res)) resources[k] = Math.max(0, resources[k] + v); for (const [k, v] of Object.entries(dl.pop)) population[k] = Math.max(0, population[k] + v); population.total = population.farmers + population.workers + population.merchants + population.nobles + population.guards + population.others;
  // estabilidade inicial ja reflete o "sabor" do governo escolhido
  const stability = Math.max(30, Math.min(100, 100 + (gov.effects.stability || 0) * 3 + dl.stab));

  const createTx = db.transaction(() => {
    const kingdomResult = db.prepare(`
      INSERT INTO kingdoms (user_id, name, ruler_name, capital_name, government, color, banner_symbol, banner_bg, banner_pattern, territory_id, stability, origin, ruler_past, tradition, dynasty, motto, banner_bg2, banner_division, banner_border, banner_border_color, banner_base, banner_symbol2, banner_size, banner_shape, banner_pattern_color)
      VALUES (@user_id, @name, @ruler_name, @capital_name, @government, @color, @banner_symbol, @banner_bg, @banner_pattern, @territory_id, @stability, @origin, @ruler_past, @tradition, @dynasty, @motto, @banner_bg2, @banner_division, @banner_border, @banner_border_color, @banner_base, @banner_symbol2, @banner_size, @banner_shape, @banner_pattern_color)
    `).run({
      user_id: req.userId,
      name: cleanName,
      ruler_name: cleanRuler,
      capital_name: cleanCapital,
      government,
      color,
      banner_symbol: bannerSymbol,
      banner_bg: bannerBg || color,
      banner_pattern: bannerPattern || 'solid',
      territory_id: territoryId,
      stability,
      origin: extra.origin || '', ruler_past: extra.rulerPast || '', tradition: extra.tradition || '', dynasty: extra.dynasty || '', motto: extra.motto || '', banner_bg2: extra.bannerBg2 || '', banner_division: extra.bannerDivision || 'inteira',
      banner_border: extra.bannerBorder || 'nenhuma', banner_border_color: extra.bannerBorderColor || '', banner_base: extra.bannerBase || 'nenhuma', banner_symbol2: extra.bannerSymbol2 || '', banner_size: extra.bannerSize || 'medio', banner_shape: extra.bannerShape || 'retangular', banner_pattern_color: extra.bannerPatternColor || '',
    });

    const kingdomId = kingdomResult.lastInsertRowid;

    db.prepare('UPDATE territories SET owner_kingdom_id = ?, claimed_at = datetime(\'now\') WHERE id = ?').run(kingdomId, territoryId);

    db.prepare(`INSERT INTO capitals (kingdom_id, name, level, population) VALUES (?, ?, 1, ?)`)
      .run(kingdomId, cleanCapital, population.total);

    db.prepare(`
      INSERT INTO settlements (kingdom_id, territory_id, name, type, is_capital, population)
      VALUES (?, ?, ?, 'capital', 1, ?)
    `).run(kingdomId, territoryId, cleanCapital, population.total);

    db.prepare(`
      INSERT INTO resources (kingdom_id, gold, food, wood, stone, iron, crystals)
      VALUES (@kingdom_id, @gold, @food, @wood, @stone, @iron, @crystals)
    `).run({ kingdom_id: kingdomId, ...resources });

    db.prepare(`
      INSERT INTO population (kingdom_id, total, farmers, workers, merchants, nobles, guards, others)
      VALUES (@kingdom_id, @total, @farmers, @workers, @merchants, @nobles, @guards, @others)
    `).run({ kingdom_id: kingdomId, ...population });

    const addEvent = db.prepare(
      'INSERT INTO history_events (kingdom_id, year, icon, title) VALUES (?, 1, ?, ?)'
    );
    addEvent.run(kingdomId, '👑', `O Reino de ${cleanName} foi fundado por ${cleanRuler}.`);
    addEvent.run(kingdomId, '🏰', `A capital de ${cleanCapital} foi estabelecida.`);
    addEvent.run(kingdomId, '🌾', 'As primeiras plantacoes foram iniciadas.');
    addEvent.run(kingdomId, gov.icon, `Governo de ${gov.name} escolhido para reger o reino.`);

    const addCharacter = db.prepare(`
      INSERT INTO characters (kingdom_id, name, role, icon, age, sex, personality, attributes_json, bio, wealth, influence, status, birthplace, loyalty, reputation)
      VALUES (@kingdom_id, @name, @role, @icon, @age, @sex, @personality, @attributes_json, @bio, @wealth, @influence, @status, @birthplace, @loyalty, @reputation)
    `);
    const addCharHistory = db.prepare(
      'INSERT INTO character_history (character_id, day, icon, title) VALUES (?, 1, ?, ?)'
    );
    const startingCharacters = generateStartingCharacters(cleanRuler);
    for (const c of startingCharacters) {
      const result = addCharacter.run({
        kingdom_id: kingdomId, name: c.name, role: c.role, icon: c.icon, age: c.age, sex: c.sex,
        personality: c.personality, attributes_json: JSON.stringify(c.attributes), bio: c.bio,
        wealth: c.wealth, influence: c.influence, status: c.status, birthplace: c.birthplace,
        loyalty: c.loyalty, reputation: c.reputation,
      });
      const label = c.role === 'Governante' ? `Assumiu o trono do reino de ${cleanName}.` : `Entrou para o reino como ${c.role}.`;
      addCharHistory.run(result.lastInsertRowid, '📜', label);
    }

    if (dl.hap) db.prepare('UPDATE kingdoms SET happiness = MAX(0, MIN(100, happiness + ?)) WHERE id = ?').run(dl.hap, kingdomId);
    for (const [src, label] of [[Origins.ORIGINS[extra.origin], 'Origem'], [Origins.PASTS[extra.rulerPast], 'Passado do governante'], [Origins.TRADITIONS[extra.tradition], 'Tradição do povo']]) if (src) addEvent.run(kingdomId, src.icon, `${label}: ${src.name}. ${src.story || src.text}`);
    if (extra.dynasty) addEvent.run(kingdomId, '👑', `A dinastia ${extra.dynasty} assumiu o trono${extra.motto ? `, sob o lema “${extra.motto}”` : ''}.`);
    // Etapa 72: a capacidade de moradia nascia 0 e só era calculada no 1º dia; a primeira tela mostrava "Falta moradia" (alarme falso) e "capacidade 0".
    try { const cap = Engine.computeHousingCapacity(Engine.getActiveWithStats(kingdomId), kingdomId); db.prepare('UPDATE population SET housing_capacity = ? WHERE kingdom_id = ?').run(cap, kingdomId); } catch (_e) { __kotDev(_e); /* o 1º dia calcula de novo */ }
    return kingdomId;
  });

  const kingdomId = createTx();
  let avisos = []; try { avisos = Origins2.afterCreate(kingdomId, extra, cleanRuler); } catch (err) { console.error('criação do reino (extras):', err && err.stack || err); avisos = ['Algumas escolhas de identidade não puderam ser aplicadas. O reino foi fundado normalmente.']; }

  if (req.body && req.body.custom) { try { require('../game/custom').set(kingdomId, req.body.custom); } catch (e) { avisos.push('Configurações personalizadas ignoradas: ' + e.message); } }
  return res.status(201).json({ ...serializeKingdom(kingdomId), warnings: avisos });
}

function updateKingdom(req, res) {
  const kingdom = db.prepare('SELECT * FROM kingdoms WHERE user_id = ?').get(req.userId);
  if (!kingdom) return res.status(404).json({ error: 'Voce ainda nao possui um reino.' });

  const { name, rulerName, color, bannerSymbol, bannerBg, bannerPattern } = req.body || {}; let hx; try { hx = Origins.validate({ dynasty: (req.body || {}).dynasty, motto: (req.body || {}).motto, bannerBg2: (req.body || {}).bannerBg2, bannerDivision: (req.body || {}).bannerDivision, bannerBorder: (req.body || {}).bannerBorder, bannerBorderColor: (req.body || {}).bannerBorderColor, bannerBase: (req.body || {}).bannerBase, bannerSymbol2: (req.body || {}).bannerSymbol2, bannerSize: (req.body || {}).bannerSize, bannerShape: (req.body || {}).bannerShape, bannerPatternColor: (req.body || {}).bannerPatternColor }); } catch (err) { return res.status(400).json({ error: err.message }); }

  let nm = kingdom.name, rn = kingdom.ruler_name;
  try { if (name && String(name).trim()) nm = Sec.sanitizeText(name, { label: 'Nome do reino', max: 40 }); if (rulerName && String(rulerName).trim()) rn = Sec.sanitizeText(rulerName, { label: 'Nome do governante', max: 40 }); Sec.assertBanner({ bannerSymbol, bannerBg, bannerPattern }); } catch (e) { return res.status(400).json({ error: e.message }); }
  const updated = {
    name: nm,
    ruler_name: rn,
    color: color && /^#[0-9a-fA-F]{6}$/.test(color) ? color : kingdom.color,
    banner_symbol: bannerSymbol || kingdom.banner_symbol,
    banner_bg: bannerBg || kingdom.banner_bg,
    banner_pattern: bannerPattern || kingdom.banner_pattern,
    dynasty: hx.dynasty !== undefined ? hx.dynasty : kingdom.dynasty, motto: hx.motto !== undefined ? hx.motto : kingdom.motto, banner_bg2: hx.bannerBg2 !== undefined ? hx.bannerBg2 : kingdom.banner_bg2, banner_division: hx.bannerDivision || kingdom.banner_division,
    banner_border: hx.bannerBorder || kingdom.banner_border, banner_border_color: (req.body || {}).bannerBorderColor === '' ? '' : (hx.bannerBorderColor !== undefined ? hx.bannerBorderColor : kingdom.banner_border_color), /* "" volta para a cor automática */ banner_base: hx.bannerBase || kingdom.banner_base, banner_symbol2: (req.body || {}).bannerSymbol2 === '' ? '' : (hx.bannerSymbol2 || kingdom.banner_symbol2), banner_size: hx.bannerSize || kingdom.banner_size, banner_shape: hx.bannerShape || kingdom.banner_shape, banner_pattern_color: (req.body || {}).bannerPatternColor === '' ? '' : (hx.bannerPatternColor !== undefined ? hx.bannerPatternColor : kingdom.banner_pattern_color),
  };

  db.prepare(`
    UPDATE kingdoms SET name = @name, ruler_name = @ruler_name, color = @color,
      banner_symbol = @banner_symbol, banner_bg = @banner_bg, banner_pattern = @banner_pattern,
      dynasty = @dynasty, motto = @motto, banner_bg2 = @banner_bg2, banner_division = @banner_division,
      banner_border = @banner_border, banner_border_color = @banner_border_color, banner_base = @banner_base, banner_symbol2 = @banner_symbol2, banner_size = @banner_size, banner_shape = @banner_shape, banner_pattern_color = @banner_pattern_color
    WHERE id = @id
  `).run({ ...updated, id: kingdom.id });

  return res.json(serializeKingdom(kingdom.id));
}

module.exports = { getKingdom, createKingdom, updateKingdom, serializeKingdom };
