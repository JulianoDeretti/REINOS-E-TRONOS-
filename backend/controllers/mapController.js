// controllers/mapController.js
const db = require('../database/db');
const { ROWS, COLS } = require('../database/seedMap');
const Exploration = require('../game/explorationEngine');

function getMap(req, res) {
  const myKingdom = db.prepare('SELECT id FROM kingdoms WHERE user_id = ?').get(req.userId);
  const territories = db.prepare(`
    SELECT t.id, t.row, t.col, t.terrain, t.river, t.owner_kingdom_id, t.owner_ai_kingdom_id,
           k.name AS kingdom_name, k.color AS kingdom_color,
           a.name AS ai_name, a.color AS ai_color, a.banner_symbol AS ai_symbol
    FROM territories t
    LEFT JOIN kingdoms k ON k.id = t.owner_kingdom_id
    LEFT JOIN ai_kingdoms a ON a.id = t.owner_ai_kingdom_id
    ORDER BY t.row, t.col
  `).all();

  const cities = new Map();
  if (myKingdom) for (const c of db.prepare('SELECT s.territory_id tid, s.name, s.is_capital cap, s.type, s.population pop, cs.level lvl FROM settlements s LEFT JOIN city_state cs ON cs.settlement_id = s.id WHERE s.kingdom_id = ?').all(myKingdom.id)) cities.set(c.tid, { name: c.name, capital: !!c.cap, type: c.type, pop: c.pop, level: c.lvl || 1 });
  const ports = new Set(myKingdom ? db.prepare("SELECT s.territory_id tid FROM ports p JOIN settlements s ON s.id = p.settlement_id WHERE p.kingdom_id = ? AND p.status = 'ativo'").all(myKingdom.id).map(r => r.tid) : []);
  const fog = myKingdom ? Exploration.getFog(myKingdom.id) : null; // sem reino (assistente de fundacao) o mapa e todo visivel

  return res.json({
    rows: ROWS,
    cols: COLS,
    fog: !!fog,
    territories: territories.map(t => {
      const level = fog ? (fog.levels.get(t.id) || 1) : 5;
      if (level <= 1) return { id: t.id, row: t.row, col: t.col, terrain: 'desconhecido', k: 1, owned: false, isAi: false, isMine: false };
      const base = { id: t.id, row: t.row, col: t.col, terrain: t.terrain, k: level, ...(t.river ? { river: true } : {}) };
      const isMine = !!(myKingdom && t.owner_kingdom_id === myKingdom.id);
      if (level === 2 && !isMine) { const mk = fog && fog.marks.get(t.id); return { ...base, owned: false, isAi: false, isMine: false, ...(mk ? { site: mk } : {}) }; }
      const mark = fog && fog.marks.get(t.id);
      return {
        ...base,
        owned: !!(t.owner_kingdom_id || t.owner_ai_kingdom_id),
        isAi: !!t.owner_ai_kingdom_id,
        isMine,
        ...(cities.has(t.id) ? { city: { ...cities.get(t.id), port: ports.has(t.id) } } : {}),
        kingdomName: t.kingdom_name || t.ai_name || null,
        kingdomColor: t.kingdom_color || t.ai_color || null,
        aiSymbol: t.ai_symbol || null,
        aiId: t.owner_ai_kingdom_id || null,
        ...(mark ? { site: mark } : {}),
      };
    }),
  });
}

function getTerritory(req, res) {
  const territory = db.prepare(`
    SELECT t.*, k.name AS kingdom_name, k.color AS kingdom_color, k.ruler_name,
           a.name AS ai_name, a.color AS ai_color
    FROM territories t
    LEFT JOIN kingdoms k ON k.id = t.owner_kingdom_id
    LEFT JOIN ai_kingdoms a ON a.id = t.owner_ai_kingdom_id
    WHERE t.id = ?
  `).get(req.params.id);

  if (!territory) return res.status(404).json({ error: 'Territorio nao encontrado.' });

  return res.json({
    id: territory.id,
    row: territory.row,
    col: territory.col,
    terrain: territory.terrain,
    owned: !!(territory.owner_kingdom_id || territory.owner_ai_kingdom_id),
    isAi: !!territory.owner_ai_kingdom_id,
    kingdomName: territory.kingdom_name || territory.ai_name || null,
    kingdomColor: territory.kingdom_color || territory.ai_color || null,
    rulerName: territory.ruler_name || null,
  });
}

function getOverlays(req, res) {
  const myKingdom = db.prepare('SELECT id FROM kingdoms WHERE user_id = ?').get(req.userId);
  if (!myKingdom) return res.json({ routes: [], conspiracies: [], diploLines: [] });
  let routes = [], conspiracies = [];
  try { routes = require('../game/cityEngine').routesForMap(myKingdom.id); } catch (e) { console.error('overlays.routes', e.message); }
  try { conspiracies = require('../game/lifeExtra').conspiracyMarkers(myKingdom.id); } catch (e) { console.error('overlays.consp', e.message); }
  let diploLines = [];
  try { diploLines = require('../game/diplomacyExtra').diploLines(myKingdom.id); } catch (e) { console.error('overlays.diplo', e.message); }
  let supplyLines = [];
  try { supplyLines = require('../game/transportExtra').supplyLines(myKingdom.id); } catch (e) { console.error('overlays.supply', e.message); }
  return res.json({ routes, conspiracies, diploLines, supplyLines });
}

module.exports = { getMap, getTerritory, getOverlays };
