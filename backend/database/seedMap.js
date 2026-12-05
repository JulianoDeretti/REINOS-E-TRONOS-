// database/seedMap.js
// Gera o mundo com RUIDO SUAVE (elevacao, umidade, temperatura) combinado
// com CENTROS DE CONTINENTE E ILHA: em vez de uma unica massa de terra
// com borda em oceano, o mundo tem varios continentes distintos e um
// arquipelago de ilhas menores espalhadas, separados por oceano de
// verdade. Cada mundo novo usa uma seed aleatoria.
//
// Etapa 22 (corrigido): o mapa cresceu de 70x120 (8.400 territorios)
// para 90x150 (13.500 territorios) -- um aumento real de ~1,6x. A
// primeira versao desta etapa tentou 130x220 (28.600 territorios), mas
// isso deixava a tela de Mapa Completo pesada demais num navegador real
// (quase 29 mil elementos sem nenhuma virtualizacao) e quebrava o zoom
// "Ajustar a tela" (calculava celulas de poucos pixels, ilegiveis). Este
// tamanho mantem varios continentes e ilhas de verdade sem comprometer o
// desempenho da interface existente.

const db = require('./db');

const ROWS = 90;
const COLS = 150;

const TERRAIN_META = {
  floresta:   { resources: ['wood', 'food'], fertility: 55, strategic: 40 },
  montanha:   { resources: ['stone', 'iron', 'coal'], fertility: 15, strategic: 55 },
  planicie:   { resources: ['food', 'gold'], fertility: 85, strategic: 45 },
  deserto:    { resources: ['stone', 'crystals'], fertility: 10, strategic: 35 },
  oceano:     { resources: [], fertility: 0, strategic: 20 },
  pantano:    { resources: ['food', 'wood'], fertility: 40, strategic: 25 },
  tundra:     { resources: ['stone', 'iron'], fertility: 15, strategic: 30 },
  selva:      { resources: ['wood', 'food', 'crystals'], fertility: 70, strategic: 40 },
  costa:      { resources: ['food', 'gold'], fertility: 60, strategic: 65 },
  vale:       { resources: ['food', 'wood'], fertility: 90, strategic: 50 },
  colina:     { resources: ['stone', 'food'], fertility: 50, strategic: 45 },
  vulcanica:  { resources: ['iron', 'crystals', 'coal'], fertility: 20, strategic: 60 },
  congelada:  { resources: ['stone', 'silver'], fertility: 5, strategic: 30 },
  magico:     { resources: ['crystals'], fertility: 30, strategic: 90 },
  ruinas:     { resources: ['gold', 'crystals'], fertility: 20, strategic: 70 },
  antigas:    { resources: ['gold', 'stone'], fertility: 35, strategic: 75 },
  savana:     { resources: ['food', 'gold'], fertility: 45, strategic: 35 },
  recife:     { resources: ['food', 'crystals'], fertility: 25, strategic: 50 },
};

function makeNoise(cellSize) {
  const gw = Math.ceil(COLS / cellSize) + 3;
  const gh = Math.ceil(ROWS / cellSize) + 3;
  const grid = Array.from({ length: gh }, () => Array.from({ length: gw }, () => Math.random()));
  const smooth = t => t * t * (3 - 2 * t);
  return (row, col) => {
    const x = col / cellSize, y = row / cellSize;
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = smooth(x - x0), fy = smooth(y - y0);
    const a = grid[y0][x0], b = grid[y0][x0 + 1], c = grid[y0 + 1][x0], d = grid[y0 + 1][x0 + 1];
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
  };
}

function makeLandmassBias() {
  const continents = [];
  const CONTINENT_COUNT = 4 + Math.floor(Math.random() * 3); // 4 a 6 continentes
  for (let i = 0; i < CONTINENT_COUNT; i++) {
    continents.push({ row: 8 + Math.random() * (ROWS - 16), col: 8 + Math.random() * (COLS - 16), radius: 11 + Math.random() * 10 });
  }
  const islands = [];
  const ISLAND_COUNT = 12 + Math.floor(Math.random() * 10); // 12 a 21 ilhas
  for (let i = 0; i < ISLAND_COUNT; i++) {
    islands.push({ row: Math.random() * ROWS, col: Math.random() * COLS, radius: 2 + Math.random() * 4 });
  }
  return (row, col) => {
    let best = 0;
    for (const c of continents) {
      const d = Math.hypot(row - c.row, col - c.col);
      const influence = Math.max(0, 1 - d / c.radius);
      if (influence > best) best = influence;
    }
    for (const isl of islands) {
      const d = Math.hypot(row - isl.row, col - isl.col);
      const influence = Math.max(0, 1 - d / isl.radius) * 0.85;
      if (influence > best) best = influence;
    }
    return best;
  };
}

function buildTerrainGrid() {
  const elev1 = makeNoise(18), elev2 = makeNoise(7), elev3 = makeNoise(3);
  const moist1 = makeNoise(14), moist2 = makeNoise(5);
  const temp1 = makeNoise(20);
  const landBias = makeLandmassBias();
  const rows = [];
  for (let r = 0; r < ROWS; r++) {
    const line = [];
    for (let c = 0; c < COLS; c++) {
      const land = landBias(r, c);
      const noiseElev = (elev1(r, c) * 0.6 + elev2(r, c) * 0.28 + elev3(r, c) * 0.12);
      const e = land * 0.72 + noiseElev * 0.42;
      const m = moist1(r, c) * 0.65 + moist2(r, c) * 0.35;
      const latitude = Math.abs(r / (ROWS - 1) - 0.5) * 2;
      const t = 1 - latitude * 0.85 + (temp1(r, c) - 0.5) * 0.35;
      line.push(pickTerrain(e, m, t));
    }
    rows.push(line);
  }
  return rows;
}

function pickTerrain(e, m, t) {
  if (e < 0.34) return 'oceano';
  if (e < 0.385) { if (t > 0.6 && Math.random() < 0.3) return 'recife'; return 'costa'; }
  const rare = Math.random();
  if (rare < 0.004) return 'magico';
  if (rare < 0.007) return 'ruinas';
  if (rare < 0.010) return 'antigas';
  if (e > 0.74) { if (t < 0.25) return 'congelada'; if (rare > 0.985) return 'vulcanica'; return 'montanha'; }
  if (t < 0.22) return m > 0.5 ? 'congelada' : 'tundra';
  if (t < 0.32) return 'tundra';
  if (t > 0.78 && m < 0.3) return 'deserto';
  if (t > 0.68 && m >= 0.3 && m < 0.42) return 'savana';
  if (t > 0.62 && m > 0.68) return 'selva';
  if (m > 0.66 && e < 0.48) return 'pantano';
  if (e > 0.62) return 'colina';
  if (m > 0.55) return 'floresta';
  if (m > 0.47 && e < 0.52) return 'vale';
  return 'planicie';
}


// ---- Etapa 28: rios ----
function carveRivers() {
  const rows = db.prepare('SELECT id, row, col, terrain FROM territories').all();
  const byKey = new Map(rows.map(t => [t.row * 1000 + t.col, t]));
  const isWater = (t) => t.terrain === 'oceano' || t.terrain === 'recife';
  const dist = new Map(); const queue = [];
  for (const t of rows) if (isWater(t)) { dist.set(t.row * 1000 + t.col, 0); queue.push(t); }
  const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]];
  for (let qi = 0; qi < queue.length; qi++) {
    const t = queue[qi]; const d = dist.get(t.row * 1000 + t.col);
    for (const [dr, dc] of DIRS) { const k = (t.row + dr) * 1000 + t.col + dc; const n = byKey.get(k); if (n && !dist.has(k)) { dist.set(k, d + 1); queue.push(n); } }
  }
  const sources = rows.filter(t => ['montanha', 'colina', 'vulcanica'].includes(t.terrain) && (dist.get(t.row * 1000 + t.col) || 0) >= 7).sort(() => Math.random() - 0.5);
  const river = new Set(); const chosen = [];
  for (const src of sources) {
    if (chosen.length >= 45) break;
    if (chosen.some(c => Math.max(Math.abs(c.row - src.row), Math.abs(c.col - src.col)) < 6)) continue;
    chosen.push(src);
    let cur = src; const path = []; const seen = new Set();
    for (let step = 0; step < 400; step++) {
      const ck = cur.row * 1000 + cur.col; path.push(ck); seen.add(ck);
      const cd = dist.get(ck);
      if (cd <= 1) break;
      const opts = [];
      for (const [dr, dc] of DIRS) {
        const k = (cur.row + dr) * 1000 + cur.col + dc; const n = byKey.get(k);
        if (!n || isWater(n) || seen.has(k)) continue;
        const nd = dist.get(k); if (nd === undefined) continue;
        opts.push({ n, k, nd });
      }
      if (!opts.length) break;
      const best = Math.min(...opts.map(o => o.nd));
      const good = opts.filter(o => o.nd <= Math.max(best, cd - 1) || (o.nd <= cd && Math.random() < 0.3));
      const pool = good.length ? good : opts.filter(o => o.nd === best);
      cur = pool[Math.floor(Math.random() * pool.length)].n;
    }
    for (const k of path) river.add(k);
  }
  const upd = db.prepare('UPDATE territories SET river = 1 WHERE id = ?');
  db.transaction(() => { for (const k of river) { const t = byKey.get(k); if (t && !isWater(t)) upd.run(t.id); } })();
  return river.size;
}

function seedMap() {
  const count = db.prepare('SELECT COUNT(*) AS c FROM territories').get().c;
  if (count > 0) {
    if (db.prepare('SELECT COUNT(*) c FROM territories WHERE river = 1').get().c === 0) { const n = carveRivers(); console.log(`🌊 ${n} regiões de rio traçadas no mundo existente.`); }
    return migrateExistingTerritories();
  }

  const insert = db.prepare(`
    INSERT INTO territories (row, col, terrain, resources_json, fertility, strategic_value)
    VALUES (@row, @col, @terrain, @resources_json, @fertility, @strategic_value)
  `);
  const insertMany = db.transaction((rows) => { for (const r of rows) insert.run(r); });

  const grid = buildTerrainGrid();
  const rows = [];
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const terrain = grid[row][col];
      const meta = TERRAIN_META[terrain];
      rows.push({ row, col, terrain, resources_json: JSON.stringify(meta.resources), fertility: meta.fertility, strategic_value: meta.strategic });
    }
  }
  insertMany(rows);
  const nRiver = carveRivers();
  console.log(`🌊 ${nRiver} regiões de rio traçadas.`);
  console.log(`🗺️  Mapa gerado: ${rows.length} territorios (${ROWS}x${COLS}), ${Object.keys(TERRAIN_META).length} tipos de terreno, múltiplos continentes e ilhas.`);
}

function migrateExistingTerritories() {
  const needsMigration = db.prepare("SELECT COUNT(*) c FROM territories WHERE resources_json = '[]' AND terrain != 'oceano'").get().c;
  if (needsMigration === 0) return;
  const rows = db.prepare('SELECT id, terrain FROM territories').all();
  const update = db.prepare('UPDATE territories SET resources_json=?, fertility=?, strategic_value=? WHERE id=?');
  db.transaction(() => {
    for (const t of rows) {
      const meta = TERRAIN_META[t.terrain] || TERRAIN_META.planicie;
      update.run(JSON.stringify(meta.resources), meta.fertility, meta.strategic, t.id);
    }
  })();
}

module.exports = { seedMap, ROWS, COLS, TERRAIN_META };
