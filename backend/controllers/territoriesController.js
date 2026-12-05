require('../database/dev');
// controllers/territoriesController.js
const db = require('../database/db');
const Engine = require('../game/gameEngine');
const { TERRAIN_META } = require('../database/seedMap');
const { PERSONALITIES } = require('../game/aiKingdoms');
const Exploration = require('../game/explorationEngine');
const { getKingdomIdForUser } = require('./buildingsController');

const RESOURCE_ICON = {
  gold: '💰', food: '🌾', wood: '🌳', stone: '🧱', iron: '⛏️', crystals: '💎',
  coal: '⚫', copper: '🟤', silver: '🥈', marble: '⬜',
};

// Reinos militaristas defendem sua terra com mais afinco; mercantis e
// diplomaticos negociam mais facilmente.
const NEGOTIATION_ACCEPT_BASE = {
  militarista: 0.15, expansionista: 0.2, mercantil: 0.55, diplomatico: 0.45, isolacionista: 0.1,
};

function serialize(row, kingdomId) {
  let resources = [];
  try { resources = JSON.parse(row.resources_json || '[]'); } catch (_e) { __kotDev(_e); /* noop */ }

  const isAi = !!row.owner_ai_kingdom_id;
  const base = {
    id: row.id, row: row.row, col: row.col, terrain: row.terrain,
    resources: resources.map(r => ({ key: r, icon: RESOURCE_ICON[r] || '❓' })),
    fertility: row.fertility, strategicValue: row.strategic_value,
    owned: !!(row.owner_kingdom_id || row.owner_ai_kingdom_id),
    isMine: !!(kingdomId && row.owner_kingdom_id === kingdomId),
    isAi,
    aiId: row.owner_ai_kingdom_id || null,
    kingdomName: row.kingdom_name || row.ai_name || null,
    kingdomColor: row.kingdom_color || row.ai_color || null,
    personality: row.ai_personality ? (PERSONALITIES[row.ai_personality] || {}).label : null,
    claimedAt: row.claimed_at,
  };

  if (!row.owner_kingdom_id && !row.owner_ai_kingdom_id && row.terrain !== 'oceano' && kingdomId) {
    base.claimCost = Engine.computeClaimCost(kingdomId, row);
  }
  if (isAi && kingdomId) {
    base.negotiateCost = Math.round(Engine.computeClaimCost(kingdomId, row) * 2.2);
  }

  return base;
}

function baseQuery() {
  return `
    SELECT t.*, k.name AS kingdom_name, k.color AS kingdom_color,
           a.name AS ai_name, a.color AS ai_color, a.personality AS ai_personality
    FROM territories t
    LEFT JOIN kingdoms k ON k.id = t.owner_kingdom_id
    LEFT JOIN ai_kingdoms a ON a.id = t.owner_ai_kingdom_id
  `;
}

function listTerritories(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const rows = db.prepare(`${baseQuery()} ORDER BY t.row, t.col`).all();
  return res.json({ territories: rows.map(r => serialize(r, kingdomId)) });
}

function getTerritoryDetail(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const row = db.prepare(`${baseQuery()} WHERE t.id = ?`).get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Território não encontrado.' });

  const detail = serialize(row, kingdomId);
  const expl = Exploration.territoryExploration(kingdomId, row.id);
  detail.knowledge = expl.level; detail.knowledgeInfo = expl.levelInfo; detail.explorationSite = expl.site;
  if (!detail.isMine) {
    if (expl.level <= 1) {
      return res.json({ id: row.id, row: row.row, col: row.col, terrain: 'desconhecido', resources: [], owned: false, isMine: false, isAi: false,
        knowledge: 1, knowledgeInfo: expl.levelInfo, explorationSite: null });
    }
    if (expl.level === 2) { detail.resources = []; detail.fertility = null; detail.strategicValue = null; detail.owned = false; detail.isAi = false; delete detail.claimCost; delete detail.negotiateCost; detail.kingdomName = null; }
  }
  return res.json(detail);
}

function claimTerritory(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const territory = db.prepare('SELECT * FROM territories WHERE id = ?').get(req.params.id);
  if (!territory) return res.status(404).json({ error: 'Território não encontrado.' });
  if (territory.owner_kingdom_id) return res.status(409).json({ error: 'Este território já pertence a um reino.' });
  if (territory.owner_ai_kingdom_id) return res.status(409).json({ error: 'Este território pertence a outro reino. Tente negociar sua compra.' });
  if (territory.terrain === 'oceano') return res.status(400).json({ error: 'Não é possível reivindicar uma região de oceano.' });
  if (Exploration.knowledgeLevel(kingdomId, territory.id) < 3) return res.status(400).json({ error: '🧭 Você ainda não conhece bem esta região. Envie uma expedição para mapeá-la (nível 3 ou mais) antes de reivindicá-la.' });

  const cost = Engine.computeClaimCost(kingdomId, territory);
  const resources = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId);
  if (resources.gold < cost) {
    return res.status(400).json({ error: `Ouro insuficiente. É preciso de 💰 ${cost} para reivindicar esta região.` });
  }

  const kingdom = db.prepare('SELECT * FROM kingdoms WHERE id = ?').get(kingdomId);
  const terrainLabel = TERRAIN_META[territory.terrain] ? territory.terrain : territory.terrain;

  db.transaction(() => {
    db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(cost, kingdomId);
    db.prepare("UPDATE territories SET owner_kingdom_id = ?, claimed_at = datetime('now') WHERE id = ?")
      .run(kingdomId, territory.id);
    Engine.addNotification(kingdomId, kingdom.current_day, '🗺️', 'success',
      `Nova região reivindicada por 💰 ${cost} de ouro.`);
    Engine.addHistory(kingdomId, Engine.getYear(kingdom.current_day), '🗺️',
      `O reino reivindicou uma nova região (${terrainLabel}), expandindo suas fronteiras.`);
  })();

  return res.json({ message: 'Território reivindicado com sucesso.', cost, territoryId: territory.id });
}

/** Tenta comprar uma regiao de um reino de IA. Pode ser recusado. */
function negotiateTerritory(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const territory = db.prepare('SELECT * FROM territories WHERE id = ?').get(req.params.id);
  if (!territory) return res.status(404).json({ error: 'Território não encontrado.' });
  if (!territory.owner_ai_kingdom_id) return res.status(400).json({ error: 'Este território não pertence a outro reino.' });

  if (Exploration.knowledgeLevel(kingdomId, territory.id) < 3) return res.status(400).json({ error: '🧭 Mapeie melhor esta região antes de negociar por ela.' });
  const aiKingdom = db.prepare('SELECT * FROM ai_kingdoms WHERE id = ?').get(territory.owner_ai_kingdom_id);
  const cost = Math.round(Engine.computeClaimCost(kingdomId, territory) * 2.2);

  const resources = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId);
  if (resources.gold < cost) {
    return res.status(400).json({ error: `Ouro insuficiente para propor esta negociação. Seria preciso de 💰 ${cost}.` });
  }

  const acceptChance = NEGOTIATION_ACCEPT_BASE[aiKingdom.personality] ?? 0.3;
  const accepted = Math.random() < acceptChance;
  const kingdom = db.prepare('SELECT * FROM kingdoms WHERE id = ?').get(kingdomId);

  if (!accepted) {
    Engine.addNotification(kingdomId, kingdom.current_day, '🤝', 'warning',
      `O ${aiKingdom.name} recusou sua proposta pela região.`);
    return res.json({ accepted: false, message: `${aiKingdom.name} recusou a negociação. Talvez uma nova proposta tenha mais sorte no futuro.` });
  }

  db.transaction(() => {
    db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(cost, kingdomId);
    db.prepare("UPDATE territories SET owner_kingdom_id = ?, owner_ai_kingdom_id = NULL, claimed_at = datetime('now') WHERE id = ?")
      .run(kingdomId, territory.id);
    Engine.addNotification(kingdomId, kingdom.current_day, '🤝', 'success',
      `${aiKingdom.name} aceitou vender uma região por 💰 ${cost}.`);
    Engine.addHistory(kingdomId, Engine.getYear(kingdom.current_day), '🤝',
      `O reino negociou a compra de uma região com o ${aiKingdom.name}.`);
  })();

  return res.json({ accepted: true, message: `${aiKingdom.name} aceitou vender a região por 💰 ${cost}!`, cost });
}

module.exports = { listTerritories, getTerritoryDetail, claimTerritory, negotiateTerritory };
