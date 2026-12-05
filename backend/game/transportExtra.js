// game/transportExtra.js — Etapa 117: PAINEL POR ESTRADA (trechos, manutenção, capacidade, tráfego), REPARO POR TRECHOS (quantidade),
// RIOS que fertilizam (fertilidade da casa + alimento das casas de rio que você possui) e LINHAS DE SUPRIMENTO dos exércitos no mapa.
// Estende infraEngine.js (não o substitui). Só mostra números que existem no jogo; nada é estimado por fórmula nova.
const db = require('../database/db');
const C = require('./infraCatalog');

const E = () => require('./gameEngine');
const I = () => require('./infraEngine');
const rnd = Math.random;
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const kingdomDay = (kid) => db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kid).current_day;

// ------------------------------------------------------------------
// 1. PAINEL POR ESTRADA
// ------------------------------------------------------------------
function segmentsOf(kid, routeId) {
  let kind = 'estrada'; let segs = db.prepare('SELECT * FROM road_segments WHERE kingdom_id = ? AND route_id = ? ORDER BY id').all(kid, routeId);
  if (!segs.length) { kind = 'canal'; segs = db.prepare('SELECT * FROM canal_segments WHERE kingdom_id = ? AND route_id = ? ORDER BY id').all(kid, routeId).map((s) => ({ ...s, road_type: 'canal' })); }
  return { kind, segs };
}
function routeDetail(kid, routeId) {
  const { kind, segs } = segmentsOf(kid, routeId); if (!segs.length) throw new Error('Rota não encontrada.');
  const types = {}; for (const s of segs) types[s.road_type] = (types[s.road_type] || 0) + 1;
  const capacity = Math.min(...segs.map((s) => C.ROAD_TYPES[s.road_type].capacity));
  const maint = Math.round(segs.reduce((a, s) => a + C.ROAD_TYPES[s.road_type].maint * (s.structure ? 2 : 1), 0) * 10) / 10;
  const avg = Math.round(segs.reduce((a, s) => a + s.condition, 0) / segs.length); const worst = Math.round(Math.min(...segs.map((s) => s.condition)));
  const repairable = segs.filter((s) => s.condition < 95).length;
  const rank = (s) => C.ROAD_TYPES[s.road_type].rank;
  const slowest = segs.reduce((m, s) => (rank(s) < rank(m) ? s : m), segs[0]);
  const stretches = segs.slice().sort((a, b) => a.condition - b.condition).slice(0, 12).map((s) => ({ id: s.id, row: s.row, col: s.col, type: s.road_type, typeName: C.ROAD_TYPES[s.road_type].name, icon: C.ROAD_TYPES[s.road_type].icon, condition: Math.round(s.condition), structure: s.structure || null, cost: repairCost(s) }));
  const convoys = db.prepare("SELECT COUNT(*) c FROM shipments WHERE kingdom_id = ? AND status = 'em_curso'").get(kid).c;
  return {
    id: routeId, kind, tiles: segs.length, types: Object.entries(types).map(([k, n]) => ({ key: k, name: C.ROAD_TYPES[k].name, icon: C.ROAD_TYPES[k].icon, count: n })),
    capacity, maintPerDay: maint, avgCondition: avg, worstCondition: worst, repairable, bridges: segs.filter((s) => s.structure === 'ponte').length, tunnels: segs.filter((s) => s.structure === 'tunel').length,
    weakestType: C.ROAD_TYPES[slowest.road_type].name, convoysInProgress: convoys, stretches,
    note: 'Capacidade = a do trecho mais fraco. Manutenção por dia vem do catálogo (trecho com ponte ou túnel custa o dobro).',
  };
}
function repairCost(s) {
  const rt = C.ROAD_TYPES[s.road_type]; const dmg = Math.max(0, (100 - s.condition) / 100); const out = {};
  for (const [k, v] of Object.entries(rt.cost)) out[k] = Math.max(1, Math.ceil(v * dmg * 0.35 * (s.structure ? 1.5 : 1)));
  return out;
}
// repara os N trechos em pior estado (N = quantidade escolhida); o sorteio vale para o lote inteiro
function repairStretches(kid, routeId, qty) {
  const { kind, segs } = segmentsOf(kid, routeId); if (!segs.length) throw new Error('Rota não encontrada.');
  const n = Math.max(1, Math.min(30, Math.floor(Number(qty)) || 1)); const pick = segs.filter((s) => s.condition < 95).sort((a, b) => a.condition - b.condition).slice(0, n);
  if (!pick.length) throw new Error('Nenhum trecho desta rota precisa de reparo.');
  const cost = {}; for (const s of pick) for (const [k, v] of Object.entries(repairCost(s))) cost[k] = (cost[k] || 0) + v;
  I()._h.spend(kid, cost);
  const avgDmg = pick.reduce((a, s) => a + (100 - s.condition), 0) / pick.length; const chance = clamp(Math.round(88 - avgDmg * 0.3), 40, 90); const roll = ri(1, 100); const day = kingdomDay(kid);
  const table = kind === 'canal' ? 'canal_segments' : 'road_segments'; const ids = pick.map((s) => s.id); const marks = ids.map(() => '?').join(',');
  let msg;
  if (roll <= chance) { db.prepare(`UPDATE ${table} SET condition = 100 WHERE id IN (${marks})`).run(...ids); msg = `🔧 ${pick.length} trecho(s) reparado(s) por completo (sorteio ${roll} ≤ ${chance}%).`; }
  else if (roll <= chance + 20) { db.prepare(`UPDATE ${table} SET condition = MIN(100, MAX(condition, 70)) WHERE id IN (${marks})`).run(...ids); msg = `🔧 Reparo parcial em ${pick.length} trecho(s): subiram a ≥ 70% (sorteio ${roll} ≤ ${chance + 20}%).`; }
  else { db.prepare(`UPDATE ${table} SET condition = MIN(100, condition + 8) WHERE id IN (${marks})`).run(...ids); msg = `❌ O reparo falhou em ${pick.length} trecho(s) (sorteio ${roll} > ${chance + 20}%): só +8%.`; }
  I()._h.hist(kid, day, '🔧', msg);
  return { message: `${msg} Gasto: ${Object.entries(cost).map(([k, v]) => `${v} ${k}`).join(', ')}.` };
}

// ------------------------------------------------------------------
// 2. RIOS
// ------------------------------------------------------------------
const RIVER_FERT = 8; const RIVER_FOOD_PER_TILE = 3; // alimento por casa de rio possuída, por dia (aplicado a cada 5 dias)
function migrateRivers() {
  if (db.prepare("SELECT 1 FROM dynasty_kv WHERE k = 'river_fert_v1'").get()) return;
  db.prepare('UPDATE territories SET fertility = MIN(100, COALESCE(fertility, 0) + ?) WHERE river = 1 AND terrain NOT IN (\'oceano\')').run(RIVER_FERT);
  db.prepare("INSERT OR REPLACE INTO dynasty_kv (k, v) VALUES ('river_fert_v1', '1')").run();
}
function riverTick(kid, day) {
  if (day % 5 !== 0) return; migrateRivers();
  const n = db.prepare("SELECT COUNT(*) c FROM territories WHERE owner_kingdom_id = ? AND river = 1 AND terrain != 'oceano'").get(kid).c; if (!n) return;
  E().applyEffectToKingdom(kid, { food: Math.round(n * RIVER_FOOD_PER_TILE * 5 * 10) / 10 });
}
function riversView(kid) {
  const n = db.prepare("SELECT COUNT(*) c FROM territories WHERE owner_kingdom_id = ? AND river = 1 AND terrain != 'oceano'").get(kid).c;
  return { ownedRiverTiles: n, foodPerDay: Math.round(n * RIVER_FOOD_PER_TILE * 10) / 10, fertilityBonus: RIVER_FERT };
}

// ------------------------------------------------------------------
// 3. LINHAS DE SUPRIMENTO NO MAPA
// ------------------------------------------------------------------
function line(a, b) {
  const out = []; let [r, c] = a; const dr = Math.abs(b[0] - r), dc = Math.abs(b[1] - c); const sr = r < b[0] ? 1 : -1, sc = c < b[1] ? 1 : -1; let err = dc - dr;
  for (let i = 0; i < 400; i++) { out.push([r, c]); if (r === b[0] && c === b[1]) break; const e2 = 2 * err; if (e2 > -dr) { err -= dr; c += sc; } if (e2 < dc) { err += dc; r += sr; } }
  return out;
}
function supplyLines(kid) {
  const cap = db.prepare('SELECT t.row, t.col FROM kingdoms k JOIN territories t ON t.id = k.territory_id WHERE k.id = ?').get(kid); if (!cap) return [];
  const idAt = new Map(db.prepare('SELECT id, row, col FROM territories').all().map((t) => [`${t.row},${t.col}`, t.id]));
  const out = [];
  for (const a of db.prepare("SELECT * FROM armies WHERE kingdom_id = ? AND COALESCE(is_home, 0) = 0 AND target_territory_id IS NOT NULL AND status != 'em_casa'").all(kid)) {
    const t = db.prepare('SELECT row, col FROM territories WHERE id = ?').get(a.target_territory_id); if (!t) continue;
    const ids = line([cap.row, cap.col], [t.row, t.col]).map(([r, c]) => idAt.get(`${r},${c}`)).filter(Boolean);
    const roads = new Set(db.prepare('SELECT territory_id FROM road_segments WHERE kingdom_id = ?').all(kid).map((r) => r.territory_id));
    const onRoad = ids.filter((id) => roads.has(id)).length;
    out.push({ armyId: a.id, name: a.name, status: a.status, supplies: Math.round(a.supplies), morale: Math.round(a.morale), color: a.supplies >= 60 ? '#2e9e4f' : a.supplies >= 30 ? '#e0a030' : '#c0392b', tiles: ids, toTile: ids[ids.length - 1], distance: ids.length - 1, roadShare: ids.length ? Math.round(onRoad / ids.length * 100) : 0 });
  }
  return out;
}
function advanceDay(kid, day) { riverTick(kid, day); }
module.exports = { routeDetail, repairStretches, riversView, supplyLines, advanceDay, migrateRivers, RIVER_FERT, RIVER_FOOD_PER_TILE };
