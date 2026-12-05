require('../database/dev');
// game/infraEngine.js
// Infraestrutura (Fase 27): rede de estradas no mapa (com pontes, tuneis e
// ferrovias), roteamento natural pelo terreno, conectividade das cidades,
// manutencao e desastres com sorteio, portos e navios, instalacoes
// logisticas, comboios internos, pedagio e taxas, comunicacao, magia de
// transporte e infraestrutura dos reinos de IA. Integra-se ao comercio
// (caravanas e tarifas), ao exercito (alcance), a seguranca (crime) e aos
// eventos (prazo de resposta) das fases anteriores.

const db = require('../database/db');
const C = require('./infraCatalog');
const T = require('./techCatalog');

const E = () => require('./gameEngine');
const rnd = Math.random;
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = (a) => a[Math.floor(rnd() * a.length)];
const kingdomDay = (kid) => db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kid).current_day;
const RES_NAME = { gold: 'ouro', food: 'comida', wood: 'madeira', stone: 'pedra', iron: 'ferro', crystals: 'cristais', coal: 'carvão', copper: 'cobre', silver: 'prata', marble: 'mármore', mana: 'mana' };
const tkey = (r, c) => r * 1000 + c;
const structInfo = (st) => (st === 'tunel' ? C.TUNNEL : st === 'vau' ? C.FORD : (C.BRIDGE_TYPES[st] || { costMult: 1, daysMult: 1, decay: 1 }));
const X = () => require('./infraExtra');

function hist(kid, day, icon, title) {
  db.prepare('INSERT INTO history_events (kingdom_id, year, icon, title, category) VALUES (?, ?, ?, ?, ?)').run(kid, E().getYear(day), icon, title, 'infraestrutura');
}
const notif = (list, icon, category, message) => list.push({ icon, category, message });
const inc = (kid, col, n = 1) => db.prepare(`UPDATE infra_state SET ${col} = ${col} + ? WHERE kingdom_id = ?`).run(n, kid);
function bump(kid, network) {
  db.prepare(`UPDATE infra_state SET rev = rev + 1${network ? ', network_version = network_version + 1' : ''} WHERE kingdom_id = ?`).run(kid);
}
const stateOf = (kid) => db.prepare('SELECT * FROM infra_state WHERE kingdom_id = ?').get(kid);
function ensureState(kid) {
  if (!db.prepare('SELECT 1 FROM infra_state WHERE kingdom_id = ?').get(kid)) db.prepare('INSERT INTO infra_state (kingdom_id) VALUES (?)').run(kid);
  const strat = Object.keys(C.AI_STRATEGIES);
  for (const ai of db.prepare('SELECT id FROM ai_kingdoms WHERE infra_level IS NULL').all()) {
    db.prepare('UPDATE ai_kingdoms SET infra_level = ?, infra_strategy = ? WHERE id = ?').run(ri(5, 40), pick(strat), ai.id);
  }
}
const techLevel = (kid) => { let l = 0; for (const k of doneTechs(kid)) l += (T.BY_KEY[k] ? T.BY_KEY[k].tier : 0); return l; };
const doneTechs = (kid) => new Set(db.prepare("SELECT tech_key FROM tech_research WHERE kingdom_id = ? AND status = 'done'").all(kid).map(r => r.tech_key));
const techName = (k) => (T.BY_KEY[k] ? T.BY_KEY[k].name : k);
function spend(kid, cost) {
  const res = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kid);
  const missing = Object.entries(cost).filter(([k, v]) => (res[k] || 0) < v);
  if (missing.length) throw new Error(`Faltam recursos: ${missing.map(([k, v]) => `${Math.ceil(v - (res[k] || 0))} de ${RES_NAME[k] || k} (tem ${Math.floor(res[k] || 0)}, precisa ${v})`).join('; ')}.`);
  const sets = Object.keys(cost).map(k => `${k} = ${k} - ${Number(cost[k])}`).join(', ');
  if (sets) db.prepare(`UPDATE resources SET ${sets} WHERE kingdom_id = ?`).run(kid);
}
const addCost = (a, b, mult = 1) => { for (const [k, v] of Object.entries(b)) a[k] = (a[k] || 0) + v * mult; return a; };
const ceilCost = (c) => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, Math.ceil(v)]));
function maxProjects(kid) {
  let max = 2;
  try { max = require('../controllers/buildingsController').getMaxSimultaneousConstructions(kid); } catch (_e) { __kotDev(_e); /* noop */ }
  return Math.max(1, Math.floor(max / 2));
}

// ------------------------------------------------------------------
// Nos (capital + cidades) e geometria
// ------------------------------------------------------------------
function getNodes(kid) {
  return db.prepare(`SELECT s.id, s.name, s.is_capital isCapital, s.territory_id territoryId, s.population, t.row, t.col, t.terrain, t.river
    FROM settlements s JOIN territories t ON t.id = s.territory_id WHERE s.kingdom_id = ? ORDER BY s.is_capital DESC, s.id`).all(kid);
}
function ownNode(kid, id) {
  const n = getNodes(kid).find(x => x.id === Number(id));
  if (!n) throw new Error('Cidade não encontrada.');
  return n;
}
function loadWindow(r0, r1, c0, c1) {
  const rows = db.prepare('SELECT id, row, col, terrain, river, owner_ai_kingdom_id ai, fertility, strategic_value sv FROM territories WHERE row BETWEEN ? AND ? AND col BETWEEN ? AND ?').all(r0, r1, c0, c1);
  const m = new Map();
  for (const r of rows) m.set(tkey(r.row, r.col), r);
  return m;
}
function bbox(points, pad) {
  const rs = points.map(p => p.row), cs = points.map(p => p.col);
  return [Math.max(0, Math.min(...rs) - pad), Math.max(...rs) + pad, Math.max(0, Math.min(...cs) - pad), Math.max(...cs) + pad];
}
class Heap {
  constructor() { this.a = []; }
  push(c, v) { const a = this.a; a.push([c, v]); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() {
    const a = this.a; if (!a.length) return null; const top = a[0]; const last = a.pop();
    if (a.length) { a[0] = last; let i = 0; for (;;) { let l = 2 * i + 1, r = l + 1, m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } }
    return top;
  }
  get size() { return this.a.length; }
}
const DIRS = [[-1, 0, 1], [1, 0, 1], [0, -1, 1], [0, 1, 1], [-1, -1, 1.414], [-1, 1, 1.414], [1, -1, 1.414], [1, 1, 1.414]];
function dijkstra(win, startKey, goalKeys, costFn, anyGoal) {
  const starts = Array.isArray(startKey) ? startKey : [startKey];
  const dist = new Map(), prev = new Map(); const h = new Heap();
  for (const k of starts) { dist.set(k, 0); h.push(0, k); }
  const remaining = goalKeys ? new Set(goalKeys) : null;
  while (h.size) {
    const [d, k] = h.pop();
    if (d > dist.get(k)) continue;
    if (remaining) { if (anyGoal ? remaining.has(k) : false) { dist.hit = k; break; } remaining.delete(k); if (!anyGoal && !remaining.size) break; }
    const r = Math.floor(k / 1000), c = k % 1000;
    for (const [dr, dc, w] of DIRS) {
      const nk = tkey(r + dr, c + dc); const nt = win.get(nk); if (!nt) continue;
      const cost = costFn(nt, win.get(k));
      if (!isFinite(cost)) continue;
      const nd = d + cost * w;
      if (nd < (dist.has(nk) ? dist.get(nk) : Infinity)) { dist.set(nk, nd); prev.set(nk, k); h.push(nd, nk); }
    }
  }
  return { dist, prev };
}
function pathTo(prev, startKey, goalKey) {
  const out = []; let k = goalKey;
  while (k !== undefined && k !== startKey) { out.push(k); k = prev.get(k); }
  if (k !== startKey) return null;
  out.push(startKey); return out.reverse();
}
function pathBack(prev, goalKey) { const out = []; let k = goalKey; while (k !== undefined) { out.push(k); k = prev.get(k); } return out; }
function loadCanals(kid) { const m = new Map(); for (const c of db.prepare('SELECT * FROM canal_segments WHERE kingdom_id = ?').all(kid)) m.set(tkey(c.row, c.col), c); return m; }
function waterKind(kid, n) {
  const nb = db.prepare('SELECT terrain, river FROM territories WHERE ABS(row - ?) <= 1 AND ABS(col - ?) <= 1').all(n.row, n.col);
  if (n.terrain === 'costa' || n.terrain === 'recife' || nb.some(t => t.terrain === 'oceano' || t.terrain === 'recife' || t.terrain === 'costa')) return 'mar';
  if (n.river || nb.some(t => t.river)) return 'rio';
  if (db.prepare('SELECT 1 FROM canal_segments WHERE kingdom_id = ? AND ABS(row - ?) <= 1 AND ABS(col - ?) <= 1').get(kid, n.row, n.col)) return 'rio';
  return null;
}
function waterPath(kid, a, b, canals) {
  const [r0, r1, c0, c1] = bbox([a, b], 24);
  const win = loadWindow(r0, r1, c0, c1);
  const isW = (t) => C.WATER.has(t.terrain) || t.river || canals.has(tkey(t.row, t.col));
  const cost = (t) => (!isW(t) ? Infinity : canals.has(tkey(t.row, t.col)) ? 0.2 : t.river ? 0.35 : t.terrain === 'recife' ? 0.4 : 0.25);
  const near = (n) => { const out = []; for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { const t = win.get(tkey(n.row + dr, n.col + dc)); if (t && isW(t)) out.push(tkey(t.row, t.col)); } return out; };
  const starts = near(a), goals = near(b);
  if (!starts.length || !goals.length) return null;
  const { dist, prev } = dijkstra(win, starts, goals, (t) => cost(t), true);
  const hit = dist.hit; if (hit === undefined) return null;
  const path = pathBack(prev, hit); const kinds = { mar: 0, rio: 0, canal: 0 };
  for (const k of path) { const t = win.get(k); if (canals.has(k)) kinds.canal++; else if (t.river) kinds.rio++; else kinds.mar++; }
  const via = kinds.mar > 0 ? 'mar' : kinds.canal > 0 ? 'canal' : 'rio';
  return { days: dist.get(hit) + 1, via, tiles: path.length, path: path.map(k => win.get(k).id).reverse() };
}
// ------------------------------------------------------------------
// Estradas: condicao, velocidade efetiva, rede
// ------------------------------------------------------------------
function railOk(kid) { return !stateOf(kid).rail_starved; }
function effMult(seg, railFuelOk) {
  const t = C.ROAD_TYPES[seg.road_type]; if (!t) return 1;
  if (seg.condition < 8) return 1; // estrada em ruinas nao ajuda
  let m = t.mult;
  if (t.fuel && !railFuelOk) m = C.ROAD_TYPES.trilha.mult;
  return Math.min(1, m / (0.35 + 0.65 * seg.condition / 100));
}
function loadSegments(kid) {
  const m = new Map();
  for (const s of db.prepare('SELECT * FROM road_segments WHERE kingdom_id = ?').all(kid)) m.set(tkey(s.row, s.col), s);
  return m;
}
const netCache = new Map();
function analyze(kid) {
  if (!stateOf(kid)) ensureState(kid);
  const st = stateOf(kid);
  const hit = netCache.get(kid);
  const sigRow = db.prepare('SELECT COUNT(*) c, COALESCE(MAX(id),0) m FROM settlements WHERE kingdom_id = ?').get(kid); const sig = `${sigRow.c}:${sigRow.m}`;
  if (hit && hit.version === st.network_version && hit.sig === sig) return hit.value;
  const nodes = getNodes(kid);
  const result = { nodes: [], roadScore: 0, isolated: 0, connected: 0, segCount: 0 };
  if (!nodes.length) { netCache.set(kid, { version: st.network_version, sig, value: result }); return result; }
  const segs = loadSegments(kid); const canals = loadCanals(kid);
  result.segCount = segs.size;
  const cap = nodes.find(n => n.isCapital) || nodes[0];
  const [r0, r1, c0, c1] = bbox(nodes, 14);
  const win = loadWindow(r0, r1, c0, c1);
  const fuel = !st.rail_starved;
  const baseCost = (nt) => (C.WATER.has(nt.terrain) ? Infinity : C.TERRAIN_MOVE[nt.terrain] * C.BASE_DAYS_PER_TILE * (nt.ai ? 1.4 : 1) * (nt.river || canals.has(tkey(nt.row, nt.col)) ? 1.5 : 1));
  const roadCost = (nt) => {
    const seg = segs.get(tkey(nt.row, nt.col));
    if (C.WATER.has(nt.terrain)) return seg && seg.structure && seg.structure.startsWith('ponte') ? C.BASE_DAYS_PER_TILE * effMult(seg, fuel) : Infinity;
    const wet = nt.river || canals.has(tkey(nt.row, nt.col));
    const base = (seg && seg.structure === 'tunel' ? 1 : C.TERRAIN_MOVE[nt.terrain]) * C.BASE_DAYS_PER_TILE * (nt.ai ? 1.4 : 1) * (wet && !(seg && seg.structure) ? 1.5 : 1);
    return seg ? base * effMult(seg, fuel) : base;
  };
  const goals = nodes.map(n => tkey(n.row, n.col));
  const withRoads = dijkstra(win, tkey(cap.row, cap.col), goals, roadCost);
  const without = dijkstra(win, tkey(cap.row, cap.col), goals, baseCost);
  const ports = new Set(db.prepare("SELECT settlement_id FROM ports WHERE kingdom_id = ? AND status = 'ativo'").all(kid).map(p => p.settlement_id));
  const towers = new Set(db.prepare("SELECT settlement_id FROM facilities WHERE kingdom_id = ? AND kind = 'torre_teletransporte' AND status = 'ativo'").all(kid).map(f => f.settlement_id));
  const airStations = new Set(db.prepare("SELECT f.settlement_id FROM facilities f WHERE f.kingdom_id = ? AND f.kind = 'porto_aereo' AND f.status = 'ativo' AND EXISTS (SELECT 1 FROM aircraft a WHERE a.facility_id = f.id AND a.status != 'perdido')").all(kid).map(f => f.settlement_id));
  let qSum = 0, qN = 0;
  for (const n of nodes) {
    const key = tkey(n.row, n.col);
    const entry = { id: n.id, name: n.name, isCapital: !!n.isCapital, row: n.row, col: n.col, population: n.population, days: 0, baseDays: 0, reachable: true, coverage: 0, avgSecurity: 0, tiles: 0, via: 'terra', quality: 1 };
    if (!n.isCapital) {
      const d = withRoads.dist.get(key), b = without.dist.get(key);
      entry.reachable = d !== undefined; entry.days = d !== undefined ? d : null; entry.baseDays = b !== undefined ? b : null;
      if (entry.reachable) {
        const path = pathTo(withRoads.prev, tkey(cap.row, cap.col), key) || [];
        let withRoad = 0, secSum = 0, rankSum = 0;
        for (const pk of path) { const seg = segs.get(pk); if (seg && seg.condition >= 8) { withRoad++; secSum += (C.ROAD_TYPES[seg.road_type] || { security: 0 }).security; rankSum += (C.ROAD_TYPES[seg.road_type] || { rank: 0 }).rank; } }
        entry.tiles = path.length; entry.coverage = path.length ? withRoad / path.length : 0; entry.avgSecurity = withRoad ? secSum / withRoad : 0; entry.avgRank = withRoad ? rankSum / withRoad : 0;
      }
      if (towers.has(n.id) && towers.has(cap.id)) { entry.days = 1; entry.reachable = true; entry.via = 'magia'; entry.coverage = 1; entry.avgSecurity = 7; }
      else {
        if (ports.has(n.id) && ports.has(cap.id)) {
          const wp = waterPath(kid, cap, n, canals);
          if (wp && (!entry.reachable || wp.days < entry.days)) { entry.days = Math.round(wp.days * 10) / 10; entry.reachable = true; entry.via = wp.via; entry.coverage = 0.6; entry.avgSecurity = 3; }
        }
        if (airStations.has(n.id) && airStations.has(cap.id)) {
          const ad = Math.max(1, Math.max(Math.abs(n.row - cap.row), Math.abs(n.col - cap.col)) * 0.14 + 0.5);
          if (!entry.reachable || ad < entry.days) { entry.days = Math.round(ad * 10) / 10; entry.reachable = true; entry.via = 'ar'; entry.coverage = 0.8; entry.avgSecurity = 4; }
        }
      }
      if (entry.reachable) {
        const base = entry.baseDays || entry.days * 2;
        entry.quality = clamp(1 - entry.days / Math.max(entry.days, base), 0, 1);
        qSum += entry.quality; qN++; result.connected += entry.coverage >= 0.5 ? 1 : 0;
      } else { entry.quality = 0; result.isolated++; qN++; }
    }
    result.nodes.push(entry);
  }
  result.roadScore = qN ? qSum / qN : clamp(segs.size / 40, 0, 1) * 0.4;
  netCache.set(kid, { version: st.network_version, sig, value: result });
  return result;
}

// Rota REAL entre duas cidades quaisquer (nao so ate a capital): melhor entre o caminho direto
// pelo mapa/estradas e o trajeto passando pela capital.
const pairCache = new Map();
// linha reta entre duas cidades (ar e teletransporte), como ids de territorio
function lineIds(a, b) {
  const out = []; const n = Math.max(Math.abs(a.row - b.row), Math.abs(a.col - b.col)); const q = db.prepare('SELECT id FROM territories WHERE row = ? AND col = ?');
  for (let i = 0; i <= n; i++) { const r = Math.round(a.row + (b.row - a.row) * i / (n || 1)), c = Math.round(a.col + (b.col - a.col) * i / (n || 1)); const t = q.get(r, c); if (t) out.push(t.id); }
  return out;
}
function pairRoute(kid, aId, bId) {
  if (!stateOf(kid)) ensureState(kid);
  const st = stateOf(kid); const sigRow = db.prepare('SELECT COUNT(*) c, COALESCE(MAX(id),0) m FROM settlements WHERE kingdom_id = ?').get(kid);
  const key = `${kid}:${st.network_version}:${sigRow.c}:${sigRow.m}:${Math.min(aId, bId)}-${Math.max(aId, bId)}`;
  if (pairCache.has(key)) return pairCache.get(key);
  if (pairCache.size > 400) pairCache.clear();
  const nodes = getNodes(kid); const a = nodes.find(n => n.id === aId), b = nodes.find(n => n.id === bId); if (!a || !b) return null;
  const segs = loadSegments(kid); const canals = loadCanals(kid); const fuel = !st.rail_starved;
  const [r0, r1, c0, c1] = bbox([a, b], 14); const win = loadWindow(r0, r1, c0, c1);
  const roadCost = (nt) => {
    const seg = segs.get(tkey(nt.row, nt.col));
    if (C.WATER.has(nt.terrain)) return seg && seg.structure && seg.structure.startsWith('ponte') ? C.BASE_DAYS_PER_TILE * effMult(seg, fuel) : Infinity;
    const wet = nt.river || canals.has(tkey(nt.row, nt.col));
    const base = (seg && seg.structure === 'tunel' ? 1 : C.TERRAIN_MOVE[nt.terrain]) * C.BASE_DAYS_PER_TILE * (nt.ai ? 1.4 : 1) * (wet && !(seg && seg.structure) ? 1.5 : 1);
    return seg ? base * effMult(seg, fuel) : base;
  };
  const sk = tkey(a.row, a.col), gk = tkey(b.row, b.col);
  const { dist, prev } = dijkstra(win, sk, [gk], roadCost);
  let best = null;
  if (dist.has(gk)) {
    const path = pathTo(prev, sk, gk) || []; let withRoad = 0, sec = 0;
    for (const pk of path) { const seg = segs.get(pk); if (seg && seg.condition >= 8) { withRoad++; sec += (C.ROAD_TYPES[seg.road_type] || { security: 0 }).security; } }
    best = { days: dist.get(gk), coverage: path.length ? withRoad / path.length : 0, avgSecurity: withRoad ? sec / withRoad : 0, via: 'direto', path: path.map(k => win.get(k).id) };
  }
  // atalhos: portos (mar/rio/canal), portos aereos com aeronaves e torres de teletransporte
  const act = (sql) => new Set(db.prepare(sql).all(kid).map(r => r.settlement_id));
  const portsOn = act("SELECT settlement_id FROM ports WHERE kingdom_id = ? AND status = 'ativo'");
  if (portsOn.has(aId) && portsOn.has(bId)) { const wp = waterPath(kid, a, b, canals); if (wp && (!best || wp.days < best.days)) best = { days: wp.days, coverage: 0.6, avgSecurity: 3, via: wp.via, path: wp.path }; }
  const airOn = act("SELECT f.settlement_id FROM facilities f WHERE f.kingdom_id = ? AND f.kind = 'porto_aereo' AND f.status = 'ativo' AND EXISTS (SELECT 1 FROM aircraft a WHERE a.facility_id = f.id AND a.status != 'perdido')");
  if (airOn.has(aId) && airOn.has(bId)) { const ad = Math.max(1, Math.max(Math.abs(a.row - b.row), Math.abs(a.col - b.col)) * 0.14 + 0.5); if (!best || ad < best.days) best = { days: ad, coverage: 0.8, avgSecurity: 4, via: 'ar', path: lineIds(a, b), dashed: true }; }
  const magOn = act("SELECT settlement_id FROM facilities WHERE kingdom_id = ? AND kind = 'torre_teletransporte' AND status = 'ativo'");
  if (magOn.has(aId) && magOn.has(bId)) best = { days: 1, coverage: 1, avgSecurity: 7, via: 'magia', path: lineIds(a, b), dashed: true };
  const net = analyze(kid); const na = net.nodes.find(n => n.id === aId), nb = net.nodes.find(n => n.id === bId);
  if (na && nb && na.reachable && nb.reachable) {
    const da = na.isCapital ? 0 : na.days, db2 = nb.isCapital ? 0 : nb.days; const viaDays = da + db2;
    if (!best || viaDays < best.days) { const capNode = nodes.find(n => n.isCapital); let viaPath = []; if (capNode && !na.isCapital && !nb.isCapital) { const p1 = pairRoute(kid, aId, capNode.id), p2 = pairRoute(kid, capNode.id, bId); viaPath = [...((p1 && p1.path) || []), ...((p2 && p2.path) || [])]; }
    best = { days: viaDays, coverage: ((na.isCapital ? 1 : na.coverage) + (nb.isCapital ? 1 : nb.coverage)) / 2, avgSecurity: Math.min(na.isCapital ? 99 : na.avgSecurity, nb.isCapital ? 99 : nb.avgSecurity), via: 'capital', path: viaPath }; }
  }
  pairCache.set(key, best); return best;
}

// ------------------------------------------------------------------
// Planejamento de rotas (cotacao)
// ------------------------------------------------------------------
function bridgeFor(rank) { return Object.entries(C.BRIDGE_TYPES).find(([, b]) => b.maxRank >= rank)[0]; }
const terrainBuild = (terrain) => (C.WATER.has(terrain) ? 1 : 0.8 * C.TERRAIN_MOVE[terrain] + 0.2);
function quoteRoute(kid, fromId, toId, roadType, opts = {}) {
  ensureState(kid);
  const rt = C.ROAD_TYPES[roadType]; if (!rt) throw new Error('Tipo de estrada inválido.');
  if (rt.tech && !doneTechs(kid).has(rt.tech)) throw new Error(`🔒 ${rt.name} requer a tecnologia "${techName(rt.tech)}".`);
  const a = ownNode(kid, fromId), b = ownNode(kid, toId);
  if (a.id === b.id) throw new Error('Escolha dois pontos diferentes.');
  const isCanal = !!rt.water;
  const allowBridges = !!opts.bridges, allowTunnels = !!opts.tunnels;
  const [r0, r1, c0, c1] = bbox([a, b], 12);
  const win = loadWindow(r0, r1, c0, c1);
  const segs = loadSegments(kid); const canals = loadCanals(kid);
  const wetTile = (nt) => C.WATER.has(nt.terrain) || nt.river || canals.has(tkey(nt.row, nt.col));
  const costFn = (nt) => {
    if (nt.ai) return Infinity;
    const key = tkey(nt.row, nt.col);
    if (isCanal) { if (wetTile(nt)) return 0.05; return terrainBuild(nt.terrain) * (nt.terrain === 'montanha' || nt.terrain === 'vulcanica' ? 2 : 1); }
    const seg = segs.get(key);
    let c;
    if (C.WATER.has(nt.terrain)) c = allowBridges ? 12 : Infinity;
    else if (nt.river || canals.has(key)) c = allowBridges ? 3 : 2;
    else if ((nt.terrain === 'montanha' || nt.terrain === 'vulcanica') && allowTunnels) c = 6;
    else c = terrainBuild(nt.terrain);
    if (!isFinite(c)) return c;
    if (seg && C.ROAD_TYPES[seg.road_type].rank >= rt.rank) return 0.05;
    return seg ? c * 0.7 : c;
  };
  const { prev, dist } = dijkstra(win, tkey(a.row, a.col), [tkey(b.row, b.col)], costFn);
  if (!dist.has(tkey(b.row, b.col))) throw new Error(isCanal ? 'Não há caminho viável para o canal (território estrangeiro no meio).' : (allowBridges ? 'Não há caminho viável entre os pontos (território estrangeiro ou travessia de água grande demais).' : 'Não há caminho por terra. Marque "permitir pontes" para atravessar águas estreitas.'));
  const keys = pathTo(prev, tkey(a.row, a.col), tkey(b.row, b.col));
  let waterRun = 0, maxRun = 0;
  const tiles = keys.map(k => {
    const t = win.get(k); const seg = segs.get(k);
    const ocean = C.WATER.has(t.terrain); const riverTile = !ocean && (t.river || canals.has(k));
    waterRun = ocean ? waterRun + 1 : 0; maxRun = Math.max(maxRun, waterRun);
    if (isCanal) return { id: t.id, row: t.row, col: t.col, terrain: t.terrain, structure: null, existing: null, build: !wetTile(t) };
    let structure = null;
    if (ocean) structure = bridgeFor(rt.rank);
    else if (riverTile) structure = allowBridges ? bridgeFor(rt.rank) : 'vau';
    else if ((t.terrain === 'montanha' || t.terrain === 'vulcanica') && allowTunnels) structure = 'tunel';
    const have = seg ? C.ROAD_TYPES[seg.road_type].rank : 0;
    const ss = seg && seg.structure;
    const okStruct = !structure || (ss && (ss === structure || (structure.startsWith('ponte') && ss.startsWith('ponte')) || (structure === 'vau' && (ss === 'vau' || ss.startsWith('ponte')))));
    return { id: t.id, row: t.row, col: t.col, terrain: t.terrain, structure, existing: seg ? seg.road_type : null, build: !seg || have < rt.rank || !okStruct };
  });
  if (!isCanal && maxRun > C.MAX_WATER_RUN) throw new Error(`A travessia de água tem ${maxRun} regiões seguidas; o máximo para uma ponte é ${C.MAX_WATER_RUN}.`);
  let list = tiles;
  if (opts.limit && Number(opts.limit) > 0) list = tiles.slice(0, Math.max(1, Math.floor(Number(opts.limit))));
  const disc = 1 - Math.min(0.2, (() => { try { return X().buildDiscount(kid); } catch (_e) { __kotDev(_e); return 0; } })());
  const cost = {}; let daysSum = 0, bridges = 0, tunnels = 0, fords = 0, newTiles = 0; const byTerrain = {};
  for (const t of list) {
    if (!t.build) continue;
    newTiles++;
    const tb = terrainBuild(t.terrain);
    const sm = t.structure ? structInfo(t.structure) : null;
    addCost(cost, rt.cost, tb * (sm ? sm.costMult : 1) * disc);
    daysSum += rt.days * tb * (sm ? sm.daysMult : 1);
    if (t.structure === 'tunel') tunnels++; else if (t.structure === 'vau') fords++; else if (t.structure) bridges++;
    const label = isCanal ? 'escavado' : (C.TERRAIN_ROAD_NAME[t.terrain] || 'comum');
    byTerrain[label] = (byTerrain[label] || 0) + 1;
  }
  const crew = 1 + Math.min(3, maxProjects(kid) * 0.5);
  const daysTotal = newTiles ? Math.max(2, Math.ceil(daysSum / crew)) : 0;
  const finalCost = ceilCost(cost);
  const res = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kid);
  const missing = Object.entries(finalCost).filter(([k, v]) => (res[k] || 0) < v).map(([k, v]) => ({ resource: k, need: v, have: Math.floor(res[k] || 0), lack: Math.ceil(v - (res[k] || 0)) }));
  let maxTiles = 0; { const acc = {}; for (const t of tiles) { if (t.build) { const tb = terrainBuild(t.terrain); const sm = t.structure ? structInfo(t.structure) : null; const step = {}; addCost(step, rt.cost, tb * (sm ? sm.costMult : 1) * disc); const next = { ...acc }; addCost(next, step); if (Object.entries(next).some(([k, v]) => Math.ceil(v) > (res[k] || 0))) break; Object.assign(acc, next); } maxTiles++; } }
  return {
    from: { id: a.id, name: a.name }, to: { id: b.id, name: b.name }, roadType, roadName: rt.name, isCanal, length: list.length, totalLength: tiles.length, newTiles, reusedTiles: list.length - newTiles,
    cost: finalCost, days: daysTotal, bridges, tunnels, fords, byTerrain, missing, affordable: missing.length === 0, maxAffordableTiles: maxTiles, discount: Math.round((1 - disc) * 100),
    maintenancePer5Days: Math.round(newTiles * rt.maint * 10) / 10, crew: Math.round(crew * 10) / 10, projectSlots: { used: db.prepare("SELECT COUNT(*) c FROM infra_projects WHERE kingdom_id = ? AND status = 'em_obra'").get(kid).c, max: maxProjects(kid) },
    tiles: list, name: `${rt.name} ${a.name} → ${b.name}`,
  };
}
function buildRoute(kid, fromId, toId, roadType, opts = {}) {
  const q = quoteRoute(kid, fromId, toId, roadType, opts);
  if (!q.newTiles) throw new Error('Já existe uma estrada igual ou melhor em todo o trajeto.');
  const running = db.prepare("SELECT COUNT(*) c FROM infra_projects WHERE kingdom_id = ? AND status = 'em_obra'").get(kid).c;
  if (running >= q.projectSlots.max) throw new Error(`Todas as ${q.projectSlots.max} frentes de obra estão ocupadas. Construa mais casas de construtores para aumentar a capacidade.`);
  spend(kid, q.cost);
  const day = kingdomDay(kid);
  const id = db.prepare('INSERT INTO infra_projects (kingdom_id, name, road_type, from_node, to_node, tiles_json, cost_json, days_total, days_left, start_day, length, bridges, tunnels) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .run(kid, q.name, roadType, q.from.id, q.to.id, JSON.stringify(q.tiles.filter(t => t.build).map(t => ({ id: t.id, row: t.row, col: t.col, structure: t.structure }))), JSON.stringify(q.cost), q.days, q.days, day, q.newTiles, q.bridges, q.tunnels).lastInsertRowid;
  hist(kid, day, C.ROAD_TYPES[roadType].icon, `Começou a obra: ${q.name} (${q.newTiles} regiões, ${q.days} dias).`);
  bump(kid, false);
  return { message: `${C.ROAD_TYPES[roadType].icon} Obra iniciada: ${q.name} — ${q.newTiles} regiões (${q.bridges} ponte(s), ${q.tunnels} túnel(is)), pronta em ~${q.days} dias.`, id };
}
function completeProject(kid, p, day, notifications) {
  const tiles = JSON.parse(p.tiles_json);
  if (p.road_type === 'canal') {
    const insC = db.prepare('INSERT INTO canal_segments (kingdom_id, territory_id, row, col, condition, route_id, built_day) VALUES (?,?,?,?,100,?,?) ON CONFLICT(kingdom_id, territory_id) DO UPDATE SET condition = 100, route_id = excluded.route_id');
    for (const t of tiles) insC.run(kid, t.id, t.row, t.col, p.id, day);
  } else {
    const ins = db.prepare(`INSERT INTO road_segments (kingdom_id, territory_id, row, col, road_type, structure, condition, route_id, built_day) VALUES (?,?,?,?,?,?,100,?,?)
      ON CONFLICT(kingdom_id, territory_id) DO UPDATE SET road_type = excluded.road_type, structure = COALESCE(excluded.structure, structure), condition = 100, route_id = excluded.route_id`);
    for (const t of tiles) ins.run(kid, t.id, t.row, t.col, p.road_type, t.structure, p.id, day);
  }
  db.prepare("UPDATE infra_projects SET status = 'concluida', days_left = 0 WHERE id = ?").run(p.id);
  inc(kid, 'tiles_built', tiles.length); inc(kid, 'projects_done'); inc(kid, 'bridges_built', p.bridges); inc(kid, 'tunnels_built', p.tunnels);
  bump(kid, true);
  const rt = C.ROAD_TYPES[p.road_type];
  const text = `${rt.icon} OBRA CONCLUÍDA: ${p.name} (${tiles.length} regiões${p.bridges ? `, ${p.bridges} ponte(s)` : ''}${p.tunnels ? `, ${p.tunnels} túnel(is)` : ''}).`;
  hist(kid, day, rt.icon, text); notif(notifications, rt.icon, 'success', text);
}
function cancelProject(kid, id) {
  const p = db.prepare("SELECT * FROM infra_projects WHERE id = ? AND kingdom_id = ? AND status = 'em_obra'").get(id, kid);
  if (!p) throw new Error('Obra não encontrada.');
  const cost = JSON.parse(p.cost_json); const refund = {};
  for (const [k, v] of Object.entries(cost)) refund[k] = Math.floor(v * 0.4 * (p.days_left / p.days_total + 0.2));
  const sets = Object.keys(refund).map(k => `${k} = ${k} + ${refund[k]}`).join(', ');
  if (sets) db.prepare(`UPDATE resources SET ${sets} WHERE kingdom_id = ?`).run(kid);
  db.prepare("UPDATE infra_projects SET status = 'cancelada' WHERE id = ?").run(p.id);
  bump(kid, false);
  return { message: `Obra cancelada. Parte dos materiais foi devolvida (${Object.entries(refund).map(([k, v]) => `${v} ${RES_NAME[k] || k}`).join(', ')}).` };
}
function repairRoute(kid, routeId) {
  let table = 'road_segments';
  let segs = db.prepare('SELECT * FROM road_segments WHERE kingdom_id = ? AND route_id = ?').all(kid, routeId);
  if (!segs.length) { table = 'canal_segments'; segs = db.prepare('SELECT * FROM canal_segments WHERE kingdom_id = ? AND route_id = ?').all(kid, routeId); }
  if (!segs.length) throw new Error('Rota não encontrada.');
  const damaged = segs.filter(s => s.condition < 95);
  if (!damaged.length) throw new Error('Esta rota não precisa de reparos.');
  const cost = {}; let avgDmg = 0;
  for (const s of damaged) { const rt = C.ROAD_TYPES[s.road_type || 'canal']; const dmg = (100 - s.condition) / 100; avgDmg += dmg; addCost(cost, rt.cost, dmg * 0.35 * (s.structure ? structInfo(s.structure).costMult * 0.5 : 1)); }
  avgDmg = (avgDmg / damaged.length) * 100;
  const fc = ceilCost(cost); if (!Object.keys(fc).length) fc.gold = 5;
  spend(kid, fc);
  const chance = clamp(88 - avgDmg * 0.3, 40, 90), roll = ri(1, 100), day = kingdomDay(kid);
  let msg;
  if (roll <= chance) { db.prepare(`UPDATE ${table} SET condition = 100 WHERE kingdom_id = ? AND route_id = ? AND condition < 95`).run(kid, routeId); inc(kid, 'repairs_ok'); msg = `🔧 Reparo bem-sucedido (sorteio ${roll} ≤ ${Math.round(chance)}%): ${damaged.length} trecho(s) restaurado(s).`; }
  else if (roll <= chance + 20) { db.prepare(`UPDATE ${table} SET condition = MIN(100, MAX(condition, 70)) WHERE kingdom_id = ? AND route_id = ? AND condition < 95`).run(kid, routeId); inc(kid, 'repairs_ok'); msg = `🔧 Reparo parcial (sorteio ${roll}): os trechos foram levados a ~70% de condição.`; }
  else { db.prepare(`UPDATE ${table} SET condition = MIN(100, condition + 8) WHERE kingdom_id = ? AND route_id = ? AND condition < 95`).run(kid, routeId); inc(kid, 'repairs_failed'); msg = `❌ O reparo FALHOU (sorteio ${roll} > ${Math.round(chance + 20)}%): o material foi perdido e a melhora foi mínima.`; }
  hist(kid, day, '🔧', msg); bump(kid, true);
  return { message: msg };
}
function setPolicy(kid, o) {
  ensureState(kid);
  const m = clamp(Math.round(Number(o.maintLevel)), 0, 2, 1), toll = clamp(Math.round(Number(o.tollPct) || 0), 0, 30), port = clamp(Math.round(Number(o.portTaxPct) || 0), 0, 30), border = clamp(Math.round(Number(o.borderTaxPct) || 0), 0, 30);
  db.prepare('UPDATE infra_state SET maint_level = ?, toll_pct = ?, port_tax_pct = ?, border_tax_pct = ? WHERE kingdom_id = ?').run(isNaN(m) ? 1 : m, toll, port, border, kid);
  bump(kid, false);
  return { message: `Política atualizada: manutenção ${C.MAINT_LEVELS[isNaN(m) ? 1 : m].name}, pedágio ${toll}%, taxa de porto ${port}%, taxa de fronteira ${border}%.` };
}

// ------------------------------------------------------------------
// Portos e navios
// ------------------------------------------------------------------
function isCoastal(node) {
  if (node.terrain === 'costa' || node.terrain === 'recife') return true;
  const n = db.prepare("SELECT COUNT(*) c FROM territories WHERE ABS(row - ?) <= 1 AND ABS(col - ?) <= 1 AND terrain IN ('oceano','recife','costa')").get(node.row, node.col).c;
  return n > 0 && node.terrain !== 'desconhecido';
}
function buildPort(kid, nodeId) {
  ensureState(kid);
  const n = ownNode(kid, nodeId);
  const kind = waterKind(kid, n);
  if (!kind) throw new Error(`${n.name} não fica perto de água: portos exigem litoral, rio ou canal.`);
  if (kind === 'rio' && !doneTechs(kid).has('transporte_transporte_fluvial')) throw new Error(`🔒 Portos fluviais exigem a tecnologia "${techName('transporte_transporte_fluvial')}".`);
  const ex = db.prepare("SELECT * FROM ports WHERE kingdom_id = ? AND settlement_id = ?").get(kid, n.id);
  const day = kingdomDay(kid);
  if (!ex) {
    const lv = C.PORT_LEVELS[1]; spend(kid, lv.cost);
    db.prepare('INSERT INTO ports (kingdom_id, settlement_id, level, target_level, status, days_left, built_day, kind) VALUES (?,?,?,?,?,?,?,?)').run(kid, n.id, 0, 1, 'em_obra', lv.days, day, kind);
    hist(kid, day, kind === 'rio' ? '🛶' : '⚓', `Começou a construção de um ${kind === 'rio' ? 'porto fluvial' : 'cais'} em ${n.name}.`); bump(kid, false);
    return { message: `${kind === 'rio' ? '🛶 Porto fluvial' : '⚓ Cais'} iniciado em ${n.name} (${lv.days} dias).` };
  }
  if (ex.status === 'em_obra') throw new Error('Já há obra em andamento neste porto.');
  if (ex.level >= C.PORT_LEVELS.length - 1) throw new Error('Este já é um Grande Porto.');
  const next = ex.level + 1; const lv = C.PORT_LEVELS[next];
  if (ex.kind === 'rio' && next > C.RIVER_PORT_MAX_LEVEL) throw new Error(`Portos fluviais só vão até o nível ${C.RIVER_PORT_MAX_LEVEL} (${C.PORT_LEVELS[C.RIVER_PORT_MAX_LEVEL].name}).`);
  if (next >= 4 && !doneTechs(kid).has('navegacao_navegacao_costeira')) throw new Error(`🔒 Portos regionais exigem "${techName('navegacao_navegacao_costeira')}".`);
  spend(kid, lv.cost);
  db.prepare("UPDATE ports SET target_level = ?, status = 'em_obra', days_left = ? WHERE id = ?").run(next, lv.days, ex.id);
  hist(kid, day, '⚓', `${n.name}: ampliação para ${lv.name} iniciada.`); bump(kid, false);
  return { message: `⚓ Ampliação para ${lv.name} iniciada em ${n.name} (${lv.days} dias).` };
}
function setPortSpecialty(kid, portId, specialty) {
  const p = db.prepare("SELECT * FROM ports WHERE id = ? AND kingdom_id = ? AND status = 'ativo'").get(portId, kid);
  if (!p) throw new Error('Porto não encontrado.');
  const sp = C.PORT_SPECIALTIES[specialty]; if (!sp) throw new Error('Especialização inválida.');
  if (p.level < 3) throw new Error('Especializar exige um Porto Comercial (nível 3) ou maior.');
  if (sp.needsMage && db.prepare("SELECT COUNT(*) c FROM mages WHERE kingdom_id = ? AND status = 'ativo'").get(kid).c < 1) throw new Error('Um porto mágico exige ao menos um mago ativo.');
  if (p.specialty === specialty) throw new Error('Esta já é a especialização atual.');
  spend(kid, { gold: C.PORT_SPECIALTY_COST });
  db.prepare('UPDATE ports SET specialty = ? WHERE id = ?').run(specialty, p.id); bump(kid, false);
  return { message: `${sp.icon} Porto especializado: ${sp.name}.` };
}
function shipAvailable(kid, def, port) {
  if (def.tech && !doneTechs(kid).has(def.tech)) return { ok: false, why: `🔒 requer "${techName(def.tech)}"` };
  if (port.level < def.minPort) return { ok: false, why: `exige porto nível ${def.minPort} (${C.PORT_LEVELS[def.minPort].name})` };
  if (port.kind === 'rio' && !def.river) return { ok: false, why: 'não navega em rios (só em porto marítimo)' };
  return { ok: true };
}
function buildShips(kid, portId, type, qty) {
  const port = db.prepare("SELECT * FROM ports WHERE id = ? AND kingdom_id = ? AND status = 'ativo'").get(portId, kid);
  if (!port) throw new Error('Porto não encontrado ou ainda em obras.');
  const def = C.SHIP_TYPES[type]; if (!def) throw new Error('Tipo de navio inválido.');
  const av = shipAvailable(kid, def, port); if (!av.ok) throw new Error(`${def.name}: ${av.why}.`);
  const n = clamp(Math.round(Number(qty) || 1), 1, 50);
  const cap = C.PORT_LEVELS[port.level].ships;
  const have = db.prepare("SELECT COUNT(*) c FROM ships WHERE port_id = ? AND status != 'perdido'").get(port.id).c;
  if (have + n > cap) throw new Error(`O porto comporta ${cap} navios (tem ${have}). Você pode adicionar no máximo ${Math.max(0, cap - have)}.`);
  const total = {}; addCost(total, def.cost, n);
  const res = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kid);
  const missing = Object.entries(total).filter(([k, v]) => (res[k] || 0) < v);
  if (missing.length) {
    const maxN = Math.min(...Object.entries(def.cost).map(([k, v]) => Math.floor((res[k] || 0) / v)));
    throw new Error(`Custo total de ${n}× ${def.name}: ${Object.entries(total).map(([k, v]) => `${v} ${RES_NAME[k] || k}`).join(', ')}. Faltam: ${missing.map(([k, v]) => `${Math.ceil(v - (res[k] || 0))} de ${RES_NAME[k] || k}`).join(', ')}. Com os recursos atuais você pode construir no máximo ${Math.max(0, maxN)}.`);
  }
  spend(kid, total);
  const day = kingdomDay(kid);
  const names = ['Estrela do Mar', 'Gaivota', 'Maré Alta', 'Coroa das Ondas', 'Bravura', 'Aurora', 'Vento Sul', 'Fortuna', 'Esperança', 'Tridente'];
  for (let i = 0; i < n; i++) db.prepare('INSERT INTO ships (kingdom_id, port_id, type, name, built_day) VALUES (?,?,?,?,?)').run(kid, port.id, type, `${pick(names)} ${ri(2, 99)}`, day);
  hist(kid, day, def.icon, `${n}× ${def.name} entraram em serviço.`); bump(kid, false);
  return { message: `${def.icon} ${n}× ${def.name} construído(s) (💰 ${total.gold || 0}).` };
}
function sendShipMission(kid, shipId, kind) {
  const ship = db.prepare("SELECT * FROM ships WHERE id = ? AND kingdom_id = ? AND status = 'porto'").get(shipId, kid);
  if (!ship) throw new Error('Navio indisponível (já está em missão ou foi perdido).');
  const m = C.SHIP_MISSIONS[kind]; if (!m) throw new Error('Missão inválida.');
  const port = db.prepare('SELECT * FROM ports WHERE id = ?').get(ship.port_id);
  if (m.fluvial && (!port || port.kind !== 'rio')) throw new Error('O comércio fluvial só pode partir de um porto fluvial.');
  if (m.sea && port && port.kind === 'rio') throw new Error('Esta missão exige um porto marítimo; navios de rio fazem comércio fluvial ou pesca.');
  if (ship.condition < 25) throw new Error('O navio está em péssimo estado: repare-o antes de zarpar.');
  const def = C.SHIP_TYPES[ship.type]; const day = kingdomDay(kid);
  const days = Math.max(2, Math.round(m.days / def.speed));
  db.prepare("UPDATE ships SET status = 'missao', mission = ?, mission_end = ? WHERE id = ?").run(kind, day + days, ship.id);
  bump(kid, false);
  return { message: `${m.icon} ${ship.name} zarpou em ${m.name}; retorna em ~${days} dias.` };
}
function repairShip(kid, shipId) {
  const ship = db.prepare("SELECT * FROM ships WHERE id = ? AND kingdom_id = ? AND status = 'porto'").get(shipId, kid);
  if (!ship) throw new Error('Navio indisponível.');
  if (ship.condition > 90) throw new Error('O navio está em boas condições.');
  const def = C.SHIP_TYPES[ship.type]; const cost = { gold: Math.ceil(def.cost.gold * 0.15 * (100 - ship.condition) / 100) + 5, wood: Math.ceil((def.cost.wood || 0) * 0.1 * (100 - ship.condition) / 100) };
  if (!cost.wood) delete cost.wood;
  spend(kid, cost);
  const roll = ri(1, 100);
  if (roll <= 85) db.prepare('UPDATE ships SET condition = MIN(100, condition + 60) WHERE id = ?').run(ship.id); else db.prepare('UPDATE ships SET condition = MIN(100, condition + 15) WHERE id = ?').run(ship.id);
  bump(kid, false);
  return { message: roll <= 85 ? `🔧 ${ship.name} foi reparado (sorteio ${roll} ≤ 85%).` : `❌ O reparo de ${ship.name} deu pouco resultado (sorteio ${roll} > 85%).` };
}
function resolveMission(kid, ship, day, notifications) {
  const def = C.SHIP_TYPES[ship.type]; const m = C.SHIP_MISSIONS[ship.mission];
  const port = db.prepare('SELECT * FROM ports WHERE id = ?').get(ship.port_id);
  const lighthouse = db.prepare("SELECT COALESCE(SUM(level),0) s FROM facilities WHERE kingdom_id = ? AND kind = 'farol' AND status = 'ativo'").get(kid).s;
  const escorts = db.prepare("SELECT COUNT(*) c FROM ships WHERE kingdom_id = ? AND type IN ('navio_escolta','navio_guerra') AND status = 'porto'").get(kid).c;
  const chance = clamp((port && port.kind === 'rio' ? 70 : 62) + ship.condition * 0.12 + lighthouse * C.FACILITY_TYPES.farol.shipSafety * 0.5 + Math.min(10, escorts * 3) - def.risk * 8, 25, 92);
  const roll = ri(1, 100);
  let text, dmg = ri(3, 9), lost = false;
  const cap = def.capacity;
  const prof = (v) => Math.round(v);
  const share = 1 + (port && port.specialty === 'comercial' ? 0.25 : 0);
  if (roll <= chance) {
    if (ship.mission === 'comercio_fluvial') { const g = prof(cap * 0.3 * (0.8 + rnd() * 0.6) * share); E().applyEffectToKingdom(kid, { gold: g }); text = `🛶 ${ship.name} voltou do comércio fluvial com 💰 ${g} (sorteio ${roll} ≤ ${Math.round(chance)}%).`; }
    else if (ship.mission === 'comercio_costeiro') { const g = prof(cap * 0.35 * (0.8 + rnd() * 0.6) * share); E().applyEffectToKingdom(kid, { gold: g }); text = `✅ ${ship.name} voltou do comércio costeiro com 💰 ${g} (sorteio ${roll} ≤ ${Math.round(chance)}%).`; }
    else if (ship.mission === 'pesca') { const f = prof(cap * 0.5 * (0.8 + rnd() * 0.6)); E().applyEffectToKingdom(kid, { food: f }); text = `🎣 ${ship.name} trouxe 🌾 ${f} de pescado (sorteio ${roll} ≤ ${Math.round(chance)}%).`; }
    else { const k = prof(12 + cap / 25); try { db.prepare('UPDATE tech_state SET knowledge = knowledge + ? WHERE kingdom_id = ?').run(k, kid); } catch (_e) { __kotDev(_e); /* noop */ } let extra = ''; if (rnd() < 0.25) { const g = ri(100, 300); E().applyEffectToKingdom(kid, { gold: g }); extra = ` e um tesouro de 💰 ${g}`; } text = `🧭 ${ship.name} retornou da exploração costeira com +${k} de conhecimento${extra} (sorteio ${roll} ≤ ${Math.round(chance)}%).`; }
  } else {
    const bad = rnd();
    if (port && port.kind === 'rio') {
      if (bad < 0.5) { dmg = ri(12, 28); text = `🏜️ ${ship.name} encalhou num banco de areia (sorteio ${roll} > ${Math.round(chance)}%): voltou avariado e sem lucro.`; }
      else { dmg = ri(8, 18); const gl = Math.min(100, Math.round(cap * 0.15)); E().applyEffectToKingdom(kid, { gold: -gl }); text = `🗡️ Bandidos fluviais atacaram ${ship.name}: perda de 💰 ${gl} (sorteio ${roll} > ${Math.round(chance)}%).`; }
    } else if (bad < 0.45) { dmg = ri(18, 35); text = `⛈️ Uma tempestade castigou ${ship.name} (sorteio ${roll} > ${Math.round(chance)}%): voltou avariado e sem lucro.`; }
    else if (bad < 0.8) { dmg = ri(10, 22); const gl = Math.min(150, Math.round(cap * 0.2)); E().applyEffectToKingdom(kid, { gold: -gl }); text = `🏴‍☠️ Piratas atacaram ${ship.name}: perda de 💰 ${gl} em carga (sorteio ${roll} > ${Math.round(chance)}%).`; }
    else if (rnd() < 0.55 - lighthouse * 0.08) { lost = true; text = `💀 NAUFRÁGIO! ${ship.name} afundou com toda a tripulação (sorteio ${roll} > ${Math.round(chance)}%).`; }
    else { dmg = ri(25, 45); text = `🌊 ${ship.name} encalhou e sofreu graves avarias (sorteio ${roll} > ${Math.round(chance)}%).`; }
    inc(kid, 'missions_fail');
  }
  if (roll <= chance) inc(kid, 'missions_ok');
  if (lost) { db.prepare("UPDATE ships SET status = 'perdido' WHERE id = ?").run(ship.id); inc(kid, 'ships_lost'); }
  else db.prepare("UPDATE ships SET status = 'porto', mission = NULL, mission_end = NULL, condition = MAX(5, condition - ?) WHERE id = ?").run(dmg, ship.id);
  hist(kid, day, def.icon, text); notif(notifications, def.icon, lost ? 'alert' : roll <= chance ? 'success' : 'warning', text);
}

// ------------------------------------------------------------------
// Instalacoes logisticas
// ------------------------------------------------------------------
function buildFacility(kid, nodeId, kind) {
  ensureState(kid);
  const def = C.FACILITY_TYPES[kind]; if (!def) throw new Error('Instalação inválida.');
  const n = ownNode(kid, nodeId);
  if (def.tech && !doneTechs(kid).has(def.tech)) throw new Error(`🔒 ${def.name} requer a tecnologia "${techName(def.tech)}".`);
  if (def.needsCoast && waterKind(kid, n) !== 'mar') throw new Error('Um farol só pode ser construído no litoral.');
  if (def.needsMage && db.prepare("SELECT COUNT(*) c FROM mages WHERE kingdom_id = ? AND status = 'ativo'").get(kid).c < 1) throw new Error('Esta instalação exige ao menos um mago ativo no reino.');
  const tl = techLevel(kid);
  if (def.minTechLevel && tl < def.minTechLevel) throw new Error(`🔒 ${def.name} exige uma civilização mais avançada (desenvolvimento tecnológico ${def.minTechLevel}+; o seu é ${Math.floor(tl)}).`);
  const ex = db.prepare('SELECT * FROM facilities WHERE kingdom_id = ? AND settlement_id = ? AND kind = ?').get(kid, n.id, kind);
  const day = kingdomDay(kid);
  if (!ex) {
    spend(kid, def.cost);
    db.prepare('INSERT INTO facilities (kingdom_id, settlement_id, kind, level, target_level, status, days_left, built_day) VALUES (?,?,?,?,?,?,?,?)').run(kid, n.id, kind, 0, 1, 'em_obra', def.days, day);
    hist(kid, day, def.icon, `${def.name} em construção em ${n.name}.`); bump(kid, false);
    return { message: `${def.icon} ${def.name} em construção em ${n.name} (${def.days} dias).` };
  }
  if (ex.status === 'em_obra') throw new Error('Já há obra em andamento nesta instalação.');
  if (ex.level >= C.FACILITY_MAX_LEVEL) throw new Error('Esta instalação já está no nível máximo.');
  const next = ex.level + 1;
  if (def.levelMinTech && tl < def.levelMinTech[next - 1]) throw new Error(`🔒 ${def.levelNames[next - 1]} exige desenvolvimento tecnológico ${def.levelMinTech[next - 1]}+ (o seu é ${Math.floor(tl)}).`);
  const cost = {}; addCost(cost, def.cost, next * 0.8);
  spend(kid, ceilCost(cost));
  db.prepare("UPDATE facilities SET target_level = ?, status = 'em_obra', days_left = ? WHERE id = ?").run(next, Math.ceil(def.days * 0.7), ex.id);
  hist(kid, day, def.icon, `${def.name} de ${n.name}: ampliação para nível ${next}${def.levelNames ? ' (' + def.levelNames[next - 1] + ')' : ''}.`); bump(kid, false);
  return { message: `${def.icon} ${def.name} de ${n.name}: ampliação para o nível ${next}${def.levelNames ? ' — ' + def.levelNames[next - 1] : ''} iniciada.` };
}
function facilityAgg(kid) {
  const a = { mod: {}, comm: 0, security: 0, shipments: 0, border: 0, military: 0, shipSafety: 0, counter: 0, count: 0 };
  for (const f of db.prepare("SELECT * FROM facilities WHERE kingdom_id = ? AND status = 'ativo' AND level > 0").all(kid)) {
    const d = C.FACILITY_TYPES[f.kind]; if (!d) continue;
    a.count++;
    for (const [k, v] of Object.entries(d.mod || {})) a.mod[k] = (a.mod[k] || 0) + v * f.level;
    a.comm += (d.comm || 0) * f.level; a.security += (d.security || 0) * f.level; a.shipments += (d.shipments || 0) * f.level;
    a.border += (d.border || 0) * f.level; a.military += (d.military || 0) * f.level; a.shipSafety += (d.shipSafety || 0) * f.level;
    a.counter += (d.counter || 0) * f.level;
  }
  return a;
}

// ------------------------------------------------------------------
// Comboios internos (capital <-> cidades)
// ------------------------------------------------------------------
function routeSecurity(kid, entry, guards) {
  const crime = (() => { try { return require('./securityEngine').computeCrimeRate(kid); } catch (_e) { __kotDev(_e); return 50; } })();
  const fa = facilityAgg(kid);
  const atWar = db.prepare('SELECT COUNT(*) c FROM diplomacy_relations WHERE kingdom_id = ? AND at_war = 1').get(kid).c;
  const sec = 45 + (entry.avgSecurity || 0) * 3 + fa.security * 0.8 + (guards || 0) * 4 - crime * 0.25 - (atWar ? 6 : 0) - (1 - (entry.coverage || 0)) * 10;
  return Math.round(clamp(sec, 0, 100));
}
function quoteShipment(kid, nodeId, resource, qty, guards) {
  ensureState(kid);
  const n = ownNode(kid, nodeId); if (n.isCapital) throw new Error('Escolha uma cidade (a capital é a origem/destino).');
  if (!C.VEHICLE_CAPACITY || !RES_NAME[resource] || resource === 'gold') throw new Error('Recurso inválido para comboio.');
  const q = clamp(Math.round(Number(qty) || 0), 1, 5000); const g = clamp(Math.round(Number(guards) || 0), 0, 20);
  const net = analyze(kid); const entry = net.nodes.find(x => x.id === n.id);
  if (!entry || !entry.reachable) throw new Error(`${n.name} está ISOLADA: não há caminho (nem estrada, nem mar, nem magia). Construa estradas ou pontes.`);
  const fa = facilityAgg(kid);
  const days = Math.max(1, Math.ceil(entry.days / (1 + fa.shipments)));
  const vehicles = Math.ceil(q / C.VEHICLE_CAPACITY);
  let freight = 0; try { freight = X().freightDiscount(kid); } catch (_e) { __kotDev(_e); /* noop */ }
  const cost = Math.ceil(vehicles * (C.SHIPMENT_BASE_COST + days * C.SHIPMENT_DAY_COST) * (1 - Math.min(0.5, fa.shipments + freight)) + g * C.GUARD_COST);
  const sec = routeSecurity(kid, entry, g);
  return { node: { id: n.id, name: n.name }, resource, quantity: q, vehicles, guards: g, days, cost, security: sec, securityLabel: C.secLabel(sec), via: entry.via, coverage: Math.round(entry.coverage * 100) };
}
function createShipment(kid, nodeId, direction, resource, qty, guards) {
  if (!['toCity', 'toCapital'].includes(direction)) throw new Error('Direção inválida.');
  const q = quoteShipment(kid, nodeId, resource, qty, guards);
  const res = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kid);
  const src = direction === 'toCity' ? res : db.prepare('SELECT * FROM settlement_resources WHERE settlement_id = ?').get(q.node.id);
  if (!src || (src[resource] || 0) < q.quantity) throw new Error(`A origem só tem ${Math.floor(src ? src[resource] || 0 : 0)} de ${RES_NAME[resource]} (você pediu ${q.quantity}).`);
  if (res.gold < q.cost) throw new Error(`O frete custa 💰 ${q.cost} (faltam ${Math.ceil(q.cost - res.gold)}).`);
  const day = kingdomDay(kid);
  db.transaction(() => {
    db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(q.cost, kid);
    if (direction === 'toCity') db.prepare(`UPDATE resources SET ${resource} = ${resource} - ? WHERE kingdom_id = ?`).run(q.quantity, kid);
    else db.prepare(`UPDATE settlement_resources SET ${resource} = ${resource} - ? WHERE settlement_id = ?`).run(q.quantity, q.node.id);
    db.prepare('INSERT INTO shipments (kingdom_id, settlement_id, direction, resource, quantity, vehicles, guards, day_start, travel_days, security, log_json) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
      .run(kid, q.node.id, direction, resource, q.quantity, q.vehicles, q.guards, day, q.days, q.security, JSON.stringify([`Dia ${day}: partiu com ${q.quantity} de ${RES_NAME[resource]} (${q.vehicles} carroça(s), ${q.guards} guarda(s)).`]));
  })();
  bump(kid, false);
  return { message: `🛒 Comboio a caminho: ${q.quantity} de ${RES_NAME[resource]} ${direction === 'toCity' ? 'para' : 'de'} ${q.node.name}, ${q.days} dia(s), rota ${q.securityLabel.name.toLowerCase()} (${q.security}).` };
}
function processShipments(kid, day, notifications) {
  for (const s of db.prepare("SELECT * FROM shipments WHERE kingdom_id = ? AND status = 'em_curso'").all(kid)) {
    const log = JSON.parse(s.log_json); let elapsed = s.elapsed + 1, travel = s.travel_days, loss = s.loss_pct, status = s.status;
    const p = 0.08 * (1 - s.security / 115);
    if (rnd() < p) {
      const r = rnd();
      if (r < 0.4) { const l = Math.max(5, ri(25, 55) - s.guards * 7); loss = Math.min(95, loss + l); log.push(`Dia ${day}: 🗡️ BANDIDOS atacaram! ${l}% da carga foi roubada${s.guards ? ' (os guardas reduziram o prejuízo)' : ''}.`); }
      else if (r < 0.65) { const l = ri(8, 22); loss = Math.min(95, loss + l); travel += 1; log.push(`Dia ${day}: 💥 Acidente na estrada: ${l}% da carga danificada e +1 dia de atraso.`); }
      else { const d = ri(1, 2); travel += d; log.push(`Dia ${day}: 🌧️ Atraso (+${d} dia(s)): estrada ruim ou mau tempo.`); }
    }
    if (rnd() < 0.003 * (1 - s.security / 120)) { status = 'perdida'; log.push(`Dia ${day}: ☠️ O comboio foi dado como PERDIDO.`); inc(kid, 'shipments_lost'); notif(notifications, '☠️', 'alert', `Um comboio de ${RES_NAME[s.resource]} se perdeu na estrada.`); }
    else if (elapsed >= travel) {
      const got = Math.floor(s.quantity * (1 - loss / 100)); let delivered = got;
      if (s.direction === 'toCity') {
        const cur = db.prepare('SELECT * FROM settlement_resources WHERE settlement_id = ?').get(s.settlement_id) || {};
        const space = Math.max(0, E().SETTLEMENT_STORAGE_CAP - (cur[s.resource] || 0)); delivered = Math.min(got, space);
        db.prepare(`UPDATE settlement_resources SET ${s.resource} = ${s.resource} + ? WHERE settlement_id = ?`).run(delivered, s.settlement_id);
        if (delivered < got) { db.prepare(`UPDATE resources SET ${s.resource} = ${s.resource} + ? WHERE kingdom_id = ?`).run(got - delivered, kid); log.push(`Dia ${day}: 📦 O armazém da cidade encheu; ${got - delivered} voltaram à capital.`); }
      } else db.prepare(`UPDATE resources SET ${s.resource} = ${s.resource} + ? WHERE kingdom_id = ?`).run(got, kid);
      status = 'entregue'; inc(kid, 'shipments_done');
      log.push(`Dia ${day}: ✅ Entregue: ${delivered} de ${RES_NAME[s.resource]} (perda ${Math.round(loss)}%).`);
      notif(notifications, '🛒', loss > 30 ? 'warning' : 'success', `Comboio entregue: ${delivered} de ${RES_NAME[s.resource]} (perda ${Math.round(loss)}%).`);
    }
    db.prepare('UPDATE shipments SET elapsed = ?, travel_days = ?, loss_pct = ?, status = ?, log_json = ? WHERE id = ?').run(elapsed, travel, loss, status, JSON.stringify(log.slice(-8)), s.id);
  }
}

// ------------------------------------------------------------------
// Modificadores agregados (com cache por revisao)
// ------------------------------------------------------------------
const modCache = new Map();
function networkLinks(kid) {
  const segs = db.prepare('SELECT row, col FROM road_segments WHERE kingdom_id = ?').all(kid);
  const links = [];
  if (!segs.length) return links;
  for (const ai of db.prepare('SELECT id FROM ai_kingdoms').all()) {
    const tiles = db.prepare('SELECT row, col FROM territories WHERE owner_ai_kingdom_id = ?').all(ai.id);
    if (tiles.some(t => segs.some(s => Math.max(Math.abs(s.row - t.row), Math.abs(s.col - t.col)) <= 5))) links.push(ai.id);
  }
  return links;
}
function getModifiers(kid) {
  const st = stateOf(kid);
  if (!st) return { stability: 0, happiness: 0, goldPct: 0, knowledgePct: 0, crime: 0, tariffDelta: 0, caravanSpeedLand: 1, caravanSpeedSea: 1, warRange: 0, commDays: 0, commLevel: 0, roadScore: 0, isolated: 0, links: [] };
  const hit = modCache.get(kid);
  if (hit && hit.rev === st.rev) return hit.value;
  const net = analyze(kid); const fa = facilityAgg(kid);
  const ports = db.prepare("SELECT * FROM ports WHERE kingdom_id = ? AND status = 'ativo' AND condition >= 30").all(kid);
  const ships = db.prepare("SELECT type FROM ships WHERE kingdom_id = ? AND status != 'perdido'").all(kid);
  const fleetCap = ships.reduce((s, x) => s + C.SHIP_TYPES[x.type].capacity, 0);
  const shipSpeed = ships.length ? ships.reduce((s, x) => s + C.SHIP_TYPES[x.type].speed, 0) / ships.length : 0;
  const m = { stability: 0, happiness: 0, goldPct: 0, knowledgePct: 0, crime: 0 };
  m.goldPct += net.roadScore * 1.8 + (fa.mod.goldPct || 0) - net.isolated * 0.25;
  for (const p of ports) { m.goldPct += p.level * 0.3 * (p.specialty === 'comercial' ? 1.5 : 1); if (p.specialty === 'exploracao') m.knowledgePct += p.level * 0.15; }
  m.goldPct += Math.min(2.5, fleetCap / 4000);
  if (st.toll_pct <= 3) m.goldPct += 0.3;
  m.stability += (fa.mod.stability || 0) + Math.min(0.8, fa.military * 0.05) + fa.comm * 0.08;
  m.happiness += (fa.mod.happiness || 0) + net.roadScore * 0.5 - net.isolated * 0.2;
  m.knowledgePct += fa.mod.knowledgePct || 0;
  m.crime += (fa.mod.crime || 0);
  try { const ex = X().modifiers(kid); m.happiness += ex.happiness; m.goldPct += ex.goldPct; m.crime += ex.crime; m.stability += ex.stability; } catch (_e) { __kotDev(_e); /* noop */ }
  const taxLoad = (st.toll_pct - 5) + (st.port_tax_pct - 5) + (st.border_tax_pct - 5);
  if (st.toll_pct + st.port_tax_pct + st.border_tax_pct > 45) m.crime += (st.toll_pct + st.port_tax_pct + st.border_tax_pct - 45) * 0.06; // contrabando
  const links = networkLinks(kid);
  const maxMilitary = db.prepare("SELECT road_type FROM road_segments WHERE kingdom_id = ?").all(kid).reduce((s, r) => s + C.ROAD_TYPES[r.road_type].military, 0);
  const rail = db.prepare("SELECT COUNT(*) c FROM road_segments WHERE kingdom_id = ? AND road_type = 'ferrovia'").get(kid).c;
  const value = {
    stability: m.stability, happiness: m.happiness, goldPct: m.goldPct, knowledgePct: m.knowledgePct, crime: m.crime,
    tariffDelta: clamp(-(net.roadScore * 4 + ports.length * 1.0 + fa.border * 0.4) + taxLoad * 0.15, -10, 12, 0),
    caravanSpeedLand: 1 + net.roadScore * 0.6 + Math.min(0.3, rail / 60), caravanSpeedSea: 1 + Math.min(0.5, ports.length * 0.05 + shipSpeed * 0.08),
    warRange: Math.min(8, Math.floor(maxMilitary / 25 + fa.military * 1.5 + rail / 15)), commLevel: Math.round(fa.comm * 10) / 10, commDays: Math.min(3, Math.floor(fa.comm)),
    roadScore: net.roadScore, isolated: net.isolated, links, fleetCap, shipCount: ships.length,
  };
  for (const k of ['stability', 'happiness', 'goldPct', 'knowledgePct', 'crime']) value[k] = Math.round(value[k] * 100) / 100;
  modCache.set(kid, { rev: st.rev, value });
  return value;
}
function tariffDelta(kid, aiId) { const m = getModifiers(kid); let toll = 0; try { toll = X().tollFor(kid, aiId) * 0.4; } catch (_e) { __kotDev(_e); /* noop */ } return m.tariffDelta + (m.links.includes(aiId) ? -2 : 0) + toll; }
function caravanSpeedFactor(kid, sea, aiId) {
  const m = getModifiers(kid); const ai = aiId ? db.prepare('SELECT infra_level FROM ai_kingdoms WHERE id = ?').get(aiId) : null;
  return (sea ? m.caravanSpeedSea : m.caravanSpeedLand) * (1 + (ai && ai.infra_level ? ai.infra_level * 0.002 : 0));
}
function routeRiskBonus(kid, sea) { const m = getModifiers(kid); return Math.round(sea ? Math.min(6, m.caravanSpeedSea * 2 - 2) : (m.roadScore * 8 + m.commLevel)); }
const commDays = (kid) => { try { return getModifiers(kid).commDays; } catch (_e) { __kotDev(_e); return 0; } };
const warRangeBonus = (kid) => { try { return getModifiers(kid).warRange; } catch (_e) { __kotDev(_e); return 0; } };

// ------------------------------------------------------------------
// Territorio: valor
// ------------------------------------------------------------------
function tileValue(kid, t, segs, nodes, ports, facs) {
  let v = ((t.fertility || 0) + (t.sv || 0)) / 2;
  const seg = segs.get(tkey(t.row, t.col));
  if (seg) v += (seg.condition / 100) * C.ROAD_TYPES[seg.road_type].commerce * 6 + (seg.structure ? 3 : 0);
  let near = 0;
  for (const p of ports) if (Math.max(Math.abs(p.row - t.row), Math.abs(p.col - t.col)) <= 3) near += 6 * p.level;
  for (const f of facs) if (Math.max(Math.abs(f.row - t.row), Math.abs(f.col - t.col)) <= 3) near += 3 * f.level;
  v += Math.min(30, near);
  if (t.river) v += 6;
  const nd = nodes.find(n => n.row === t.row && n.col === t.col); if (nd) v += 10 + nd.population / 100;
  return Math.round(v);
}
function getTerritoryValues(kid) {
  const nodes = getNodes(kid); const segs = loadSegments(kid);
  const portsRaw = db.prepare("SELECT p.level, s.territory_id FROM ports p JOIN settlements s ON s.id = p.settlement_id WHERE p.kingdom_id = ? AND p.status = 'ativo'").all(kid);
  const ports = portsRaw.map(p => ({ ...db.prepare('SELECT row, col FROM territories WHERE id = ?').get(p.territory_id), level: p.level }));
  const facRaw = db.prepare("SELECT f.level, s.territory_id FROM facilities f JOIN settlements s ON s.id = f.settlement_id WHERE f.kingdom_id = ? AND f.status = 'ativo'").all(kid);
  const facs = facRaw.map(f => ({ ...db.prepare('SELECT row, col FROM territories WHERE id = ?').get(f.territory_id), level: f.level }));
  const ids = new Set([...nodes.map(n => n.territoryId), ...[...segs.values()].map(s => s.territory_id)]);
  const rows = []; const get = db.prepare('SELECT id, row, col, terrain, river, fertility, strategic_value sv FROM territories WHERE id = ?');
  for (const id of [...ids].slice(0, 400)) { const t = get.get(id); if (t) rows.push({ id: t.id, row: t.row, col: t.col, terrain: t.terrain, value: tileValue(kid, t, segs, nodes, ports, facs), hasRoad: segs.has(tkey(t.row, t.col)), city: (nodes.find(n => n.territoryId === t.id) || {}).name || null }); }
  return rows.sort((a, b) => b.value - a.value);
}

// ------------------------------------------------------------------
// Tick
// ------------------------------------------------------------------
function advanceDay(kid, day) {
  const notifications = [];
  ensureState(kid);
  let changed = false;
  for (const p of db.prepare("SELECT * FROM infra_projects WHERE kingdom_id = ? AND status = 'em_obra'").all(kid)) {
    if (p.days_left <= 1) completeProject(kid, p, day, notifications); else db.prepare('UPDATE infra_projects SET days_left = days_left - 1 WHERE id = ?').run(p.id);
    changed = true;
  }
  for (const pt of db.prepare("SELECT * FROM ports WHERE kingdom_id = ? AND status = 'em_obra'").all(kid)) {
    if (pt.days_left <= 1) {
      db.prepare("UPDATE ports SET level = target_level, status = 'ativo', days_left = 0, condition = 100 WHERE id = ?").run(pt.id);
      const n = db.prepare('SELECT name FROM settlements WHERE id = ?').get(pt.settlement_id);
      const t = `⚓ ${C.PORT_LEVELS[pt.target_level].name} concluído em ${n ? n.name : '?'}.`; hist(kid, day, '⚓', t); notif(notifications, '⚓', 'success', t);
    } else db.prepare('UPDATE ports SET days_left = days_left - 1 WHERE id = ?').run(pt.id);
    changed = true;
  }
  for (const f of db.prepare("SELECT * FROM facilities WHERE kingdom_id = ? AND status = 'em_obra'").all(kid)) {
    if (f.days_left <= 1) {
      db.prepare("UPDATE facilities SET level = target_level, status = 'ativo', days_left = 0 WHERE id = ?").run(f.id);
      const d = C.FACILITY_TYPES[f.kind]; const n = db.prepare('SELECT name FROM settlements WHERE id = ?').get(f.settlement_id);
      const t = `${d.icon} ${d.name} (nível ${f.target_level}) concluído em ${n ? n.name : '?'}.`; hist(kid, day, d.icon, t); notif(notifications, d.icon, 'success', t);
    } else db.prepare('UPDATE facilities SET days_left = days_left - 1 WHERE id = ?').run(f.id);
    changed = true;
  }
  for (const sh of db.prepare("SELECT * FROM ships WHERE kingdom_id = ? AND status = 'missao' AND mission_end <= ?").all(kid, day)) { resolveMission(kid, sh, day, notifications); changed = true; }
  processShipments(kid, day, notifications);
  try { X().advanceDay(kid, day, notifications); } catch (e) { console.error('infraExtra.advanceDay', e.message); }
  if (changed) { bump(kid, true); }
  if (day % 5 === 0) cycle(kid, day, notifications);
  return notifications;
}
function cycle(kid, day, notifications) {
  const st = stateOf(kid);
  const segs = db.prepare('SELECT * FROM road_segments WHERE kingdom_id = ?').all(kid);
  const maint = C.MAINT_LEVELS[st.maint_level] || C.MAINT_LEVELS[1];
  // combustivel das ferrovias
  const railTiles = segs.filter(s => s.road_type === 'ferrovia').length;
  if (railTiles) {
    const need = Math.ceil(railTiles * C.ROAD_TYPES.ferrovia.fuel.coal);
    const coal = db.prepare('SELECT coal FROM resources WHERE kingdom_id = ?').get(kid).coal;
    if (coal >= need) { db.prepare('UPDATE resources SET coal = coal - ? WHERE kingdom_id = ?').run(need, kid); if (st.rail_starved) { db.prepare('UPDATE infra_state SET rail_starved = 0 WHERE kingdom_id = ?').run(kid); bump(kid, true); notif(notifications, '🚂', 'success', 'As ferrovias voltaram a funcionar: o carvão chegou.'); } }
    else if (!st.rail_starved) { db.prepare('UPDATE infra_state SET rail_starved = 1 WHERE kingdom_id = ?').run(kid); bump(kid, true); notif(notifications, '🚂', 'alert', `FALTA DE CARVÃO: as locomotivas pararam (precisam de ${need} por ciclo). As ferrovias rendem como trilhas até o carvão voltar.`); }
  } else if (st.rail_starved) db.prepare('UPDATE infra_state SET rail_starved = 0 WHERE kingdom_id = ?').run(kid);
  // manutencao: custo e decaimento
  let cost = 0;
  for (const s of segs) cost += C.ROAD_TYPES[s.road_type].maint * (s.structure ? 2 : 1);
  cost += db.prepare('SELECT COUNT(*) c FROM canal_segments WHERE kingdom_id = ?').get(kid).c * C.ROAD_TYPES.canal.maint;
  for (const pt of db.prepare("SELECT level FROM ports WHERE kingdom_id = ? AND status = 'ativo'").all(kid)) cost += C.PORT_LEVELS[pt.level].maint * 0.3;
  for (const f of db.prepare("SELECT kind, level FROM facilities WHERE kingdom_id = ? AND status = 'ativo'").all(kid)) cost += C.FACILITY_TYPES[f.kind].maint * f.level * 0.5;
  for (const sh of db.prepare("SELECT type FROM ships WHERE kingdom_id = ? AND status != 'perdido'").all(kid)) cost += C.SHIP_TYPES[sh.type].maint * 0.5;
  cost = Math.round(cost * maint.factor * 10) / 10;
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold;
  let funded = maint.factor === 0 ? false : true;
  if (cost > 0 && maint.factor > 0) {
    if (gold >= cost) { E().applyEffectToKingdom(kid, { gold: -cost }); inc(kid, 'maint_spent', cost); }
    else { funded = false; notif(notifications, '⚠️', 'warning', `Sem ouro para a manutenção da infraestrutura (precisava de ${cost}): as estruturas vão se desgastar mais rápido.`); }
  }
  const decayMult = funded ? maint.decayMult : 1.0;
  const upd = db.prepare('UPDATE road_segments SET condition = ? WHERE id = ?');
  const tinfo = db.prepare('SELECT terrain, river FROM territories WHERE id = ?');
  const ter = new Map(); const riv = new Map();
  let worst = 100;
  for (const s of segs) {
    if (!ter.has(s.territory_id)) { const ti = tinfo.get(s.territory_id); ter.set(s.territory_id, ti.terrain); riv.set(s.territory_id, ti.river); }
    const terr = ter.get(s.territory_id);
    const rt = C.ROAD_TYPES[s.road_type];
    const sd = s.structure ? structInfo(s.structure).decay : 1;
    const dec = 0.5 * rt.decay * (C.TERRAIN_DECAY[terr] || 1) * decayMult * sd * (0.8 + rnd() * 0.4);
    const nc = Math.max(0, s.condition - dec); s.condition = nc; worst = Math.min(worst, nc); upd.run(nc, s.id);
  }
  // canais: desgaste e assoreamento (sorteio)
  for (const cs of db.prepare('SELECT * FROM canal_segments WHERE kingdom_id = ?').all(kid)) {
    let nc = Math.max(0, cs.condition - 0.5 * C.ROAD_TYPES.canal.decay * decayMult * (0.8 + rnd() * 0.4));
    if (rnd() < 0.0008 * (1 + (100 - nc) / 60)) { nc = Math.max(2, nc - ri(25, 55)); notif(notifications, '🌊', 'warning', `ASSOREAMENTO: um trecho do canal em (${cs.row + 1},${cs.col + 1}) foi obstruído por sedimentos.`); inc(kid, 'disasters'); }
    db.prepare('UPDATE canal_segments SET condition = ? WHERE id = ?').run(nc, cs.id);
  }
  // desastres (sorteio)
  const disasters = { enchente: 0, deslizamento: 0, incendio: 0, colapso: 0, destruidos: 0 };
  const sample = segs.length > 600 ? segs.filter(() => rnd() < 600 / segs.length) : segs;
  const del = db.prepare('DELETE FROM road_segments WHERE id = ?');
  const where = [];
  for (const s of sample) {
    const terr = ter.get(s.territory_id); const kind0 = riv.get(s.territory_id) ? 'enchente' : (C.TERRAIN_DISASTER[terr] || 'enchente');
    const p = 0.0007 * (1 + (100 - s.condition) / 60) * (s.structure ? 1.5 : 1) * (riv.get(s.territory_id) ? 1.6 : 1) * (segs.length > 600 ? segs.length / 600 : 1);
    if (rnd() >= p) continue;
    const kind = s.structure && s.condition < 30 && rnd() < 0.5 ? 'colapso' : kind0;
    const sev = rnd();
    inc(kid, 'disasters');
    if (sev < 0.15 && (s.structure || s.condition < 40)) { del.run(s.id); disasters.destruidos++; disasters[kind]++; where.push(`(${s.row + 1},${s.col + 1})`); }
    else { const dmg = sev < 0.55 ? ri(15, 30) : ri(35, 60); upd.run(Math.max(2, s.condition - dmg), s.id); disasters[kind]++; where.push(`(${s.row + 1},${s.col + 1})`); }
  }
  const tot = disasters.enchente + disasters.deslizamento + disasters.incendio + disasters.colapso;
  if (tot) {
    const parts = [['enchente', '🌊 enchente(s)'], ['deslizamento', '⛰️ deslizamento(s)'], ['incendio', '🔥 incêndio(s)'], ['colapso', '💥 colapso(s) de ponte/túnel']].filter(([k]) => disasters[k]).map(([k, l]) => `${disasters[k]} ${l}`).join(', ');
    const text = `DESASTRE NA INFRAESTRUTURA: ${parts} perto de ${where.slice(0, 3).join(', ')}${disasters.destruidos ? ` — ${disasters.destruidos} trecho(s) DESTRUÍDO(S)` : ''}.`;
    hist(kid, day, '🌊', text); notif(notifications, '🌊', 'alert', text);
  }
  // sabotagem em guerra
  const war = db.prepare('SELECT ai_kingdom_id id FROM diplomacy_relations WHERE kingdom_id = ? AND at_war = 1').all(kid);
  for (const w of war) {
    if (rnd() >= 0.025 || !segs.length) continue;
    const enemy = db.prepare('SELECT row, col FROM territories WHERE owner_ai_kingdom_id = ?').all(w.id);
    const exposed = segs.filter(sg => enemy.some(t => Math.max(Math.abs(sg.row - t.row), Math.abs(sg.col - t.col)) <= 8));
    if (!exposed.length) continue; // so estradas perto do inimigo podem ser sabotadas
    const s = pick(exposed); upd.run(Math.max(2, s.condition - ri(40, 70)), s.id); inc(kid, 'sabotages');
    const ai = db.prepare('SELECT name FROM ai_kingdoms WHERE id = ?').get(w.id);
    const text = `SABOTAGEM: agentes de ${ai ? ai.name : 'um inimigo'} danificaram a estrada em (${s.row + 1},${s.col + 1}).`; hist(kid, day, '💣', text); notif(notifications, '💣', 'alert', text);
  }
  if (worst < 35 && !tot && day % 30 === 0) notif(notifications, '🛠️', 'warning', `MANUTENÇÃO NECESSÁRIA: há trechos de estrada com menos de ${Math.round(worst)}% de condição.`);
  // receitas: pedagio, taxa de porto, fronteira
  const net = analyze(kid); const mods = getModifiers(kid); const fa = facilityAgg(kid);
  const pop = (db.prepare('SELECT total FROM population WHERE kingdom_id = ?').get(kid) || { total: 500 }).total;
  const volume = Math.max(5, pop / 40) * (0.5 + 1.5 * net.roadScore);
  const ports = db.prepare("SELECT level, specialty FROM ports WHERE kingdom_id = ? AND status = 'ativo'").all(kid);
  const roadFactor = Math.min(1, net.segCount / 10); // sem estradas nao ha o que pedagiar
  let income = volume * st.toll_pct / 10 * roadFactor;
  income += ports.reduce((s, p) => s + C.PORT_LEVELS[p.level].tax * st.port_tax_pct / 5 * (p.specialty === 'comercial' ? 1.3 : 1), 0);
  income += volume * st.border_tax_pct / 10 * (fa.border > 0 ? Math.min(2, 0.5 + fa.border * 0.3) : 0.3) * roadFactor;
  income = Math.round(income * 10) / 10;
  if (income >= 1) { E().applyEffectToKingdom(kid, { gold: Math.round(income) }); inc(kid, 'income_total', income); }
  // efeitos dos portos
  for (const p of ports) {
    if (p.specialty === 'pesqueiro') db.prepare('UPDATE resources SET food = food + ? WHERE kingdom_id = ?').run(p.level * 4, kid);
    else if (p.specialty === 'magico') db.prepare('UPDATE resources SET mana = mana + ? WHERE kingdom_id = ?').run(p.level * 2, kid);
    else if (p.specialty === 'exploracao') { try { db.prepare('UPDATE tech_state SET knowledge = knowledge + ? WHERE kingdom_id = ?').run(p.level * 0.8, kid); } catch (_e) { __kotDev(_e); /* noop */ } }
  }
  // magia de transporte: custo em mana e falhas
  for (const f of db.prepare("SELECT * FROM facilities WHERE kingdom_id = ? AND kind = 'torre_teletransporte'").all(kid)) {
    const upkeep = C.FACILITY_TYPES.torre_teletransporte.mana * f.level; const mana = db.prepare('SELECT mana FROM resources WHERE kingdom_id = ?').get(kid).mana;
    if (f.status === 'ativo') {
      if (mana >= upkeep && rnd() >= 0.04) db.prepare('UPDATE resources SET mana = mana - ? WHERE kingdom_id = ?').run(upkeep, kid);
      else { db.prepare("UPDATE facilities SET status = 'inativo' WHERE id = ?").run(f.id); bump(kid, true); notif(notifications, '🌀', 'warning', mana < upkeep ? 'Uma torre de teletransporte se apagou: faltou mana.' : 'Uma torre de teletransporte sofreu uma INSTABILIDADE e desligou.'); }
    } else if (f.status === 'inativo' && mana >= upkeep * 2) { db.prepare("UPDATE facilities SET status = 'ativo' WHERE id = ?").run(f.id); bump(kid, true); notif(notifications, '🌀', 'success', 'Uma torre de teletransporte foi reativada.'); }
  }
  // IA: infraestrutura evolui independentemente
  for (const ai of db.prepare('SELECT id, name, infra_level, infra_strategy FROM ai_kingdoms').all()) {
    let lv = ai.infra_level || 10;
    lv = clamp(lv + rnd() * 0.35 * (ai.infra_strategy === 'estradas' || ai.infra_strategy === 'comercio' ? 1.4 : 1));
    if (rnd() < 0.01) { const d = ri(6, 18); lv = Math.max(2, lv - d); const rel = db.prepare('SELECT embassy_level FROM diplomacy_relations WHERE kingdom_id = ? AND ai_kingdom_id = ?').get(kid, ai.id); if (rel && rel.embassy_level > 0) notif(notifications, '🌊', 'info', `${ai.name} sofreu um desastre de infraestrutura (−${d} de desenvolvimento).`); }
    db.prepare('UPDATE ai_kingdoms SET infra_level = ? WHERE id = ?').run(lv, ai.id);
  }
  for (const aiId of mods.links) db.prepare('UPDATE diplomacy_relations SET trust = MIN(100, trust + 0.05) WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(kid, aiId);
  try { X().cycle(kid, day, notifications); } catch (e) { console.error('infraExtra.cycle', e.message); }
  bump(kid, true);
}

// ------------------------------------------------------------------
// Visao geral
// ------------------------------------------------------------------
function getOverview(kid) {
  ensureState(kid);
  const day = kingdomDay(kid); const st = stateOf(kid); const net = analyze(kid); const mods = getModifiers(kid); const fa = facilityAgg(kid);
  const done = doneTechs(kid); const nodes = getNodes(kid);
  const segRows = db.prepare('SELECT s.* FROM road_segments s WHERE s.kingdom_id = ?').all(kid);
  const byType = {}; for (const s of segRows) byType[s.road_type] = (byType[s.road_type] || 0) + 1;
  const canalRows = db.prepare('SELECT * FROM canal_segments WHERE kingdom_id = ?').all(kid);
  const routes = db.prepare("SELECT * FROM infra_projects WHERE kingdom_id = ? AND status = 'concluida' ORDER BY id DESC LIMIT 40").all(kid).map(p => {
    const sg = p.road_type === 'canal' ? canalRows.filter(s => s.route_id === p.id) : segRows.filter(s => s.route_id === p.id); const rt = C.ROAD_TYPES[p.road_type];
    return { id: p.id, name: p.name, roadType: p.road_type, icon: rt.icon, color: rt.color, tiles: sg.length, planned: p.length, bridges: sg.filter(s => s.structure && s.structure.startsWith('ponte')).length, tunnels: sg.filter(s => s.structure === 'tunel').length,
      condition: sg.length ? Math.round(sg.reduce((a, s) => a + s.condition, 0) / sg.length) : 0, worst: sg.length ? Math.round(Math.min(...sg.map(s => s.condition))) : 0 };
  });
  const projects = db.prepare("SELECT * FROM infra_projects WHERE kingdom_id = ? AND status = 'em_obra' ORDER BY id").all(kid).map(p => ({
    id: p.id, name: p.name, icon: C.ROAD_TYPES[p.road_type].icon, daysTotal: p.days_total, daysLeft: p.days_left, progress: Math.round((1 - p.days_left / p.days_total) * 100), tiles: p.length, bridges: p.bridges, tunnels: p.tunnels, cost: JSON.parse(p.cost_json) }));
  const portRows = db.prepare('SELECT p.*, s.name sname, s.territory_id tid FROM ports p JOIN settlements s ON s.id = p.settlement_id WHERE p.kingdom_id = ?').all(kid);
  const ships = db.prepare('SELECT * FROM ships WHERE kingdom_id = ? AND status != ? ORDER BY id DESC').all(kid, 'perdido');
  const ports = portRows.map(p => {
    const lv = C.PORT_LEVELS[p.status === 'em_obra' ? p.target_level : p.level]; const sp = C.PORT_SPECIALTIES[p.specialty];
    const myShips = ships.filter(s => s.port_id === p.id);
    const next = p.level < C.PORT_LEVELS.length - 1 ? C.PORT_LEVELS[p.level + 1] : null;
    return { id: p.id, settlementId: p.settlement_id, kind: p.kind, condition: Math.round(p.condition), city: p.sname, level: p.level, targetLevel: p.target_level, name: lv.name, status: p.status, daysLeft: p.days_left, specialty: p.specialty, specialtyName: sp.name, specialtyIcon: sp.icon,
      shipCapacity: C.PORT_LEVELS[Math.max(1, p.level)].ships, ships: myShips.length, cargoCapacity: C.PORT_LEVELS[Math.max(1, p.level)].capacity, tax: C.PORT_LEVELS[Math.max(1, p.level)].tax, next: next ? { name: next.name, cost: next.cost, days: next.days } : null, tid: p.tid };
  });
  const shipView = ships.map(s => { const d = C.SHIP_TYPES[s.type]; const port = portRows.find(p => p.id === s.port_id); return { id: s.id, name: s.name, type: s.type, typeName: d.name, icon: d.icon, capacity: d.capacity, speed: d.speed, crew: d.crew, maint: d.maint, purpose: d.purpose, condition: Math.round(s.condition), status: s.status, mission: s.mission ? C.SHIP_MISSIONS[s.mission].name : null, missionDaysLeft: s.mission_end ? Math.max(0, s.mission_end - day) : null, port: port ? port.sname : '?', portId: s.port_id }; });
  const facilities = db.prepare('SELECT f.*, s.name sname FROM facilities f JOIN settlements s ON s.id = f.settlement_id WHERE f.kingdom_id = ? ORDER BY f.id DESC').all(kid).map(f => { const d = C.FACILITY_TYPES[f.kind]; return { id: f.id, kind: f.kind, name: d.name, icon: d.icon, city: f.sname, settlementId: f.settlement_id, level: f.level, targetLevel: f.target_level, status: f.status, daysLeft: f.days_left, desc: d.desc }; });
  const shipments = db.prepare('SELECT * FROM shipments WHERE kingdom_id = ? ORDER BY id DESC LIMIT 25').all(kid).map(s => { const n = nodes.find(x => x.id === s.settlement_id); return { id: s.id, city: n ? n.name : '?', direction: s.direction, resource: s.resource, resourceName: RES_NAME[s.resource], quantity: s.quantity, vehicles: s.vehicles, guards: s.guards, status: s.status, travelDays: s.travel_days, elapsed: s.elapsed, lossPct: Math.round(s.loss_pct), security: Math.round(s.security), securityLabel: C.secLabel(s.security), log: JSON.parse(s.log_json) }; });
  const intelSet = new Set(db.prepare('SELECT ai_kingdom_id id FROM infra_intel WHERE kingdom_id = ? AND until_day > ?').all(kid, day).map(x => x.id));
  const ainfra = db.prepare('SELECT a.id, a.name, a.banner_symbol symbol, a.infra_level, a.infra_strategy, COALESCE(r.embassy_level, 0) emb FROM ai_kingdoms a LEFT JOIN diplomacy_relations r ON r.ai_kingdom_id = a.id AND r.kingdom_id = ?').all(kid).map(a => ({
    aiId: a.id, aiName: a.name, symbol: a.symbol, known: a.emb > 0 || intelSet.has(a.id), level: (a.emb > 0 || intelSet.has(a.id)) ? Math.round(a.infra_level) : null, strategy: (a.emb > 0 || intelSet.has(a.id)) ? C.AI_STRATEGIES[a.infra_strategy] : null, linked: mods.links.includes(a.id), toll: (() => { try { return X().tollFor(kid, a.id); } catch (_e) { __kotDev(_e); return 0; } })() }));
  const tvals = getTerritoryValues(kid);
  const mapTiles = segRows.map(s => ({ id: s.territory_id, row: s.row, col: s.col, type: s.road_type, structure: s.structure, condition: Math.round(s.condition) }));
  const nodeTile = (sid) => { const n = nodes.find(x => x.id === sid); return n ? n.territoryId : null; };
  const crimeRate = (() => { try { return Math.round(require('./securityEngine').computeCrimeRate(kid)); } catch (_e) { __kotDev(_e); return 50; } })();
  return {
    day, policy: { maintLevel: st.maint_level, tollPct: st.toll_pct, portTaxPct: st.port_tax_pct, borderTaxPct: st.border_tax_pct, maintLevels: Object.entries(C.MAINT_LEVELS).map(([k, v]) => ({ level: Number(k), name: v.name })) },
    network: { roadScore: Math.round(net.roadScore * 100), segments: segRows.length, byType, connected: net.connected, isolated: net.isolated, nodes: net.nodes.map(n => ({ ...n, days: n.days === null ? null : Math.round(n.days * 10) / 10, baseDays: n.baseDays === null || n.baseDays === undefined ? null : Math.round(n.baseDays * 10) / 10, coverage: Math.round(n.coverage * 100), quality: Math.round(n.quality * 100), securityLabel: n.isCapital ? null : C.secLabel(routeSecurity(kid, n, 0)) })) },
    modifiers: { goldPct: mods.goldPct, stability: mods.stability, happiness: mods.happiness, knowledgePct: mods.knowledgePct, crime: mods.crime, tariffDelta: Math.round(mods.tariffDelta * 10) / 10, warRange: mods.warRange, commLevel: mods.commLevel, commDays: mods.commDays, caravanSpeedLand: Math.round(mods.caravanSpeedLand * 100) / 100, caravanSpeedSea: Math.round(mods.caravanSpeedSea * 100) / 100 },
    projects, routes, ports, ships: shipView, facilities, shipments, aiInfra: ainfra, territoryValues: tvals.slice(0, 15), avgValue: tvals.length ? Math.round(tvals.reduce((s, x) => s + x.value, 0) / tvals.length) : 0, totalValue: tvals.reduce((s, x) => s + x.value, 0),
    counters: { tilesBuilt: st.tiles_built, projectsDone: st.projects_done, bridges: st.bridges_built, tunnels: st.tunnels_built, repairsOk: st.repairs_ok, repairsFailed: st.repairs_failed, disasters: st.disasters, sabotages: st.sabotages, shipmentsDone: st.shipments_done, shipmentsLost: st.shipments_lost, missionsOk: st.missions_ok, missionsFail: st.missions_fail, shipsLost: st.ships_lost, income: Math.round(st.income_total), maintSpent: Math.round(st.maint_spent) },
    railStarved: !!st.rail_starved, crimeRate, projectSlots: { used: projects.length, max: maxProjects(kid) },
    catalog: {
      roads: Object.entries(C.ROAD_TYPES).map(([k, v]) => ({ key: k, name: v.name, icon: v.icon, cost: v.cost, days: v.days, mult: v.mult, maint: v.maint, capacity: v.capacity, security: v.security, commerce: v.commerce, military: v.military, color: v.color, locked: !!(v.tech && !done.has(v.tech)), tech: v.tech ? techName(v.tech) : null, fuel: v.fuel || null })),
      bridges: Object.entries(C.BRIDGE_TYPES).map(([k, v]) => ({ key: k, name: v.name, icon: v.icon, costMult: v.costMult })),
      ports: C.PORT_LEVELS.slice(1).map((p, i) => ({ level: i + 1, ...p })), specialties: Object.entries(C.PORT_SPECIALTIES).map(([k, v]) => ({ key: k, ...v })), specialtyCost: C.PORT_SPECIALTY_COST,
      ships: Object.entries(C.SHIP_TYPES).map(([k, v]) => ({ key: k, name: v.name, icon: v.icon, capacity: v.capacity, speed: v.speed, crew: v.crew, maint: v.maint, cost: v.cost, minPort: v.minPort, purpose: v.purpose, mana: v.mana || 0, locked: !!(v.tech && !done.has(v.tech)), tech: v.tech ? techName(v.tech) : null })),
      missions: Object.entries(C.SHIP_MISSIONS).map(([k, v]) => ({ key: k, ...v })),
      facilities: Object.entries(C.FACILITY_TYPES).map(([k, v]) => ({ key: k, name: v.name, icon: v.icon, cost: v.cost, days: v.days, maint: v.maint, desc: v.desc, locked: !!(v.tech && !done.has(v.tech)), tech: v.tech ? techName(v.tech) : null, needsCoast: !!v.needsCoast, needsMage: !!v.needsMage })),
      resources: Object.entries(RES_NAME).filter(([k]) => k !== 'gold').map(([k, v]) => ({ key: k, name: v })),
    },
    history: db.prepare("SELECT * FROM history_events WHERE kingdom_id = ? AND category = 'infraestrutura' ORDER BY id DESC LIMIT 60").all(kid),
    mapExtras: { ports: ports.filter(p => p.status === 'ativo').map(p => ({ tid: p.tid, level: p.level })), facilities: facilities.filter(f => f.status === 'ativo').map(f => ({ tid: nodeTile(f.settlementId), icon: f.icon })) },
    mapTiles: mapTiles.concat(db.prepare('SELECT territory_id id, row, col, condition FROM canal_segments WHERE kingdom_id = ?').all(kid).map(c => ({ id: c.id, row: c.row, col: c.col, type: 'canal', structure: null, condition: Math.round(c.condition) }))),
    nodes: nodes.map(n => { const wk = waterKind(kid, n); return { id: n.id, name: n.name, isCapital: !!n.isCapital, coastal: !!wk, waterKind: wk, terrain: n.terrain, population: n.population, river: !!n.river }; }),
    extra: X().overview(kid),
  };
}
function getTerritoryValuesFor(kid, ids) {
  const nodes = getNodes(kid); const segs = loadSegments(kid);
  const portsRaw = db.prepare("SELECT p.level, s.territory_id FROM ports p JOIN settlements s ON s.id = p.settlement_id WHERE p.kingdom_id = ? AND p.status = 'ativo'").all(kid);
  const g = db.prepare('SELECT row, col FROM territories WHERE id = ?');
  const ports = portsRaw.map(p => ({ ...g.get(p.territory_id), level: p.level }));
  const facs = db.prepare("SELECT f.level, s.territory_id FROM facilities f JOIN settlements s ON s.id = f.settlement_id WHERE f.kingdom_id = ? AND f.status = 'ativo'").all(kid).map(f => ({ ...g.get(f.territory_id), level: f.level }));
  const get = db.prepare('SELECT id, row, col, terrain, river, fertility, strategic_value sv FROM territories WHERE id = ?');
  return ids.map(id => { const t = get.get(id); return t ? { id, value: tileValue(kid, t, segs, nodes, ports, facs) } : null; }).filter(Boolean);
}
function getSnapshotFields(kid) {
  const st = stateOf(kid);
  if (!st) return { infRoadTiles: 0, infProjects: 0, infBridges: 0, infTunnels: 0, infPorts: 0, infPortLevel: 0, infShips: 0, infFacilities: 0, infConnected: 0, infRail: 0, infShipments: 0, infRepairs: 0, infIntl: 0, infValue: 0, infRoyal: 0, infMissions: 0, infComm: 0 };
  const net = analyze(kid); const mods = getModifiers(kid);
  return {
    infRoadTiles: db.prepare('SELECT COUNT(*) c FROM road_segments WHERE kingdom_id = ?').get(kid).c, infProjects: st.projects_done, infBridges: st.bridges_built, infTunnels: st.tunnels_built,
    infPorts: db.prepare("SELECT COUNT(*) c FROM ports WHERE kingdom_id = ? AND status = 'ativo'").get(kid).c, infPortLevel: db.prepare("SELECT COALESCE(MAX(level),0) m FROM ports WHERE kingdom_id = ?").get(kid).m,
    infShips: db.prepare("SELECT COUNT(*) c FROM ships WHERE kingdom_id = ? AND status != 'perdido'").get(kid).c, infFacilities: db.prepare("SELECT COUNT(*) c FROM facilities WHERE kingdom_id = ? AND status = 'ativo'").get(kid).c,
    infConnected: net.connected, infRail: db.prepare("SELECT COUNT(*) c FROM road_segments WHERE kingdom_id = ? AND road_type = 'ferrovia'").get(kid).c, infShipments: st.shipments_done, infRepairs: st.repairs_ok,
    infIntl: mods.links.length, infValue: Math.round(getTerritoryValues(kid).reduce((s, x) => s + x.value, 0)), infRoyal: db.prepare("SELECT COUNT(*) c FROM road_segments WHERE kingdom_id = ? AND road_type IN ('real','imperial')").get(kid).c,
    infMissions: st.missions_ok, infComm: Math.round(mods.commLevel * 10) / 10,
    ...(() => { try { return X().snapshot(kid); } catch (_e) { __kotDev(_e); return {}; } })(),
  };
}

module.exports = {
  ensureState, advanceDay, getModifiers, getOverview, getSnapshotFields, tariffDelta, caravanSpeedFactor, routeRiskBonus, commDays, warRangeBonus,
  quoteRoute, buildRoute, cancelProject, repairRoute, setPolicy, buildPort, setPortSpecialty, buildShips, sendShipMission, repairShip,
  buildFacility, quoteShipment, createShipment, analyze, pairRoute, getTerritoryValuesFor,
  _h: { routeSecurity, stateOf, ensureState, inc, bump, hist, notif, spend, getNodes, ownNode, analyze, facilityAgg, doneTechs, techName, kingdomDay, techLevel, waterKind, maxProjects },
};
