require('../database/dev');
// game/cityEngine.js — a VIDA das cidades (Etapa 29): felicidade,
// estabilidade, seguranca, saude, prosperidade, nivel urbano, servicos,
// politicas locais (imposto, tributo, racao, postura), governador,
// festivais, colonos, eventos e decisoes com sorteio.

const db = require('../database/db');
const Buildings = require('./buildingsCatalog');

const E = () => require('./gameEngine');
const rnd = Math.random;
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = (a) => a[Math.floor(rnd() * a.length)];
const kingdomOfSettlement = (sid) => db.prepare('SELECT s.*, k.current_day day, k.happiness khap FROM settlements s JOIN kingdoms k ON k.id = s.kingdom_id WHERE s.id = ?').get(sid);

const LEVELS = [
  { level: 1, name: 'Povoado', icon: '🏕️', min: 0, queue: 2, housing: 350 },
  { level: 2, name: 'Vila', icon: '🏡', min: 6, queue: 3, housing: 470 },
  { level: 3, name: 'Cidade', icon: '🏘️', min: 14, queue: 4, housing: 620 },
  { level: 4, name: 'Grande Cidade', icon: '🏙️', min: 28, queue: 5, housing: 820 },
  { level: 5, name: 'Metrópole', icon: '🌆', min: 50, queue: 6, housing: 1100 },
];
const SERVICES = [
  { key: 'saude', name: 'Saúde', icon: '⚕️', cats: ['saude'], ref: 400, tip: ['casa_curandeiro', 'hospital'], why: 'reduz doenças e mortes' },
  { key: 'educacao', name: 'Educação', icon: '📚', cats: ['conhecimento'], ref: 500, tip: ['escola', 'biblioteca'], why: 'aumenta prosperidade e progresso' },
  { key: 'seguranca', name: 'Segurança', icon: '🛡️', cats: ['policia', 'militar'], ref: 450, tip: ['posto_guarda', 'torre_vigia'], why: 'evita bandidos, greves e incêndios' },
  { key: 'comercio', name: 'Comércio', icon: '🏪', cats: ['comercio'], ref: 600, tip: ['mercado'], why: 'rende ouro e prosperidade' },
  { key: 'fe', name: 'Fé', icon: '⛪', cats: ['religiao'], ref: 600, tip: ['capela', 'templo'], why: 'consola o povo e dá estabilidade' },
  { key: 'cultura', name: 'Lazer e Cultura', icon: '🎭', cats: ['cultura', 'turismo'], ref: 700, tip: ['praca', 'taverna'], why: 'eleva a felicidade' },
  { key: 'infra', name: 'Infraestrutura', icon: '🛣️', cats: ['infraestrutura', 'armazenamento'], ref: 800, tip: ['poco', 'armazem'], why: 'protege contra pragas e incêndios' },
];
const STANCES = { tolerante: { name: 'Tolerante', sec: -6, hap: 4, stab: -2 }, normal: { name: 'Equilibrada', sec: 0, hap: 0, stab: 0 }, rigida: { name: 'Rígida', sec: 8, hap: -4, stab: 3 } };
const RATIONS = { 0: { name: 'Racionamento', food: 0.8, hap: -8 }, 1: { name: 'Normal', food: 1, hap: 0 }, 2: { name: 'Farta', food: 1.2, hap: 5 } };

const Depth = () => require('./cityDepth');
function ensureCity(sid) {
  let cs = db.prepare('SELECT * FROM city_state WHERE settlement_id = ?').get(sid);
  if (!cs) {
    const s = kingdomOfSettlement(sid); if (!s) return null;
    db.prepare('INSERT INTO city_state (settlement_id, last_pop) VALUES (?, ?)').run(sid, s.population || 0);
    cs = db.prepare('SELECT * FROM city_state WHERE settlement_id = ?').get(sid);
  }
  return cs;
}
function logCity(sid, day, icon, title) { db.prepare('INSERT INTO city_log (settlement_id, day, icon, title) VALUES (?,?,?,?)').run(sid, day, icon, title); db.prepare('DELETE FROM city_log WHERE settlement_id = ? AND id NOT IN (SELECT id FROM city_log WHERE settlement_id = ? ORDER BY id DESC LIMIT 80)').run(sid, sid); }

// construcoes ativas (cidade ou capital) -> [{category, level, key}]
function activeBuildings(s) {
  if (s.is_capital) return E().getActiveWithStats(s.kingdom_id).map(b => ({ category: b.def.category, level: b.row.level, key: b.row.building_key, housing: b.stats.housing || 0 }));
  return E().getSettlementActiveWithStats(s.id).map(b => ({ category: Buildings.getDef(b.row.building_key).category, level: b.row.level, key: b.row.building_key, housing: b.stats.housing || 0 }));
}
function computeServices(s, pop, bl) {
  return SERVICES.map(sv => {
    const have = bl.filter(b => sv.cats.includes(b.category)).reduce((a, b) => a + b.level, 0);
    const need = Math.max(0.5, pop / sv.ref);
    return { key: sv.key, name: sv.name, icon: sv.icon, why: sv.why, have, need: Math.round(need * 10) / 10, coverage: Math.round(clamp(have / need, 0, 1) * 100), tip: sv.tip };
  });
}
function score(pop, bl, services) { return pop / 100 + bl.reduce((a, b) => a + b.level, 0) * 0.6 + services.reduce((a, s) => a + s.coverage / 100, 0) * 2.5; }
// o tipo escolhido na fundacao define um nivel MINIMO (uma 'Cidade' fundada nao e rebaixada a povoado)
const TYPE_MIN_LEVEL = { vila: 2 };
const minLevelFor = (type) => TYPE_MIN_LEVEL[type] || (String(type || '').startsWith('cidade') ? 3 : 1);
function levelFor(sc) { let l = LEVELS[0]; for (const x of LEVELS) if (sc >= x.min) l = x; return l; }


// ------------------------------------------------------------------
// Pacote inicial e alocacao automatica de trabalhadores
// ------------------------------------------------------------------
const STARTER = { default: ['fazenda_trigo', 'casa', 'casa'], cidade_agricola: ['fazenda_trigo', 'fazenda_trigo', 'casa'], cidade_comercial: ['fazenda_trigo', 'casa', 'mercado'], cidade_mineradora: ['fazenda_trigo', 'casa', 'pedreira'], cidade_militar: ['fazenda_trigo', 'casa', 'posto_guarda'], cidade_portuaria: ['fazenda_trigo', 'casa', 'casa'] };
function starterPack(kid, sid, type, pop) {
  pop = pop || 60;
  const extra = { cidade_comercial: ['mercado'], cidade_mineradora: ['pedreira'], cidade_militar: ['posto_guarda'], cidade_agricola: ['fazenda_trigo', 'fazenda_trigo'] }[type] || [];
  const farms = Math.min(8, Math.max(1, Math.ceil(pop * 0.4 / 24 * 0.95)));
  const houses = Math.min(9, Math.max(2, Math.ceil(Math.max(0, pop - 330) / 16) + 1));
  const keys = [...Array(farms).fill('fazenda_trigo'), ...Array(houses).fill('casa'), ...extra]; let n = 0;
  const order = lotOrder(LOTS[0], COLS[0]); const usedL = new Set();
  for (const k of keys) {
    try { Buildings.getDef(k); } catch (_e) { __kotDev(_e); continue; }
    const cat = Buildings.getDef(k).category; const placed = db.prepare('SELECT * FROM buildings WHERE settlement_id = ?').all(sid);
    const z = zoneOf(cat); const lot = clusterPick(LOTS[0], COLS[0], usedL, ZONES[z].cats, placed, z === 'agricola' || z === 'industrial'); usedL.add(lot);
    db.prepare("INSERT INTO buildings (kingdom_id, settlement_id, building_key, level, target_level, workers_assigned, days_remaining, status, position_index, cost_paid_json) VALUES (?,?,?,1,1,0,0,'active',?,'{}')").run(kid, sid, k, lot); n++;
  }
  db.prepare('UPDATE settlement_resources SET food = ?, wood = 250 WHERE settlement_id = ?').run(Math.max(600, Math.round(pop * 0.4 * 20)), sid);
  ensureCity(sid); autoAssignWorkers(sid); recomputeLevel(sid);
  logCity(sid, kingdomOfSettlement(sid).day, '🎁', `A coroa enviou um pacote inicial: ${farms} fazenda(s), ${houses} casa(s)${extra.length ? ' e ' + extra.length + ' estrutura(s) do tipo da cidade' : ''}, mais suprimentos.`);
  return n;
}
function recomputeLevel(sid) {
  const s = kingdomOfSettlement(sid); const pop = db.prepare('SELECT total FROM settlement_population WHERE settlement_id = ?').get(sid).total;
  const bl = activeBuildings(s); const lvl = levelFor(score(pop, bl, computeServices(s, pop, bl)));
  const lv = Math.max(lvl.level, minLevelFor(s.type)); db.prepare('UPDATE city_state SET level = ? WHERE settlement_id = ?').run(lv, sid); return lv;
}
function autoAssignWorkers(sid) {
  const pop = db.prepare('SELECT total FROM settlement_population WHERE settlement_id = ?').get(sid); if (!pop) return 0;
  const list = E().getSettlementActiveWithStats(sid).filter(b => b.stats.workersRequired > 0);
  let assigned = list.reduce((a, b) => a + b.row.workers_assigned, 0); let free = pop.total - assigned; let moved = 0;
  list.sort((a, b) => ((b.stats.production && b.stats.production.food) ? 1 : 0) - ((a.stats.production && a.stats.production.food) ? 1 : 0));
  for (const b of list) {
    if (free <= 0) break; const need = b.stats.workersRequired - b.row.workers_assigned; if (need <= 0) continue;
    const add = Math.min(free, need); db.prepare('UPDATE buildings SET workers_assigned = workers_assigned + ? WHERE id = ?').run(add, b.row.id); free -= add; moved += add;
  }
  return moved;
}
function reallocateWorkers(kid, sid) { Depth().assertControl(sid);
  const s = own(kid, sid); const n = autoAssignWorkers(sid);
  return { message: n ? `👷 ${n} trabalhadores desempregados foram alocados às vagas de ${s.name}.` : `Nenhuma vaga livre ou nenhum desempregado em ${s.name}.` };
}


// ------------------------------------------------------------------
// Mapa interno: lotes, zonas e vizinhanca (Etapa 30)
// ------------------------------------------------------------------
const LOTS = [24, 36, 48, 64, 80], COLS = [6, 6, 8, 8, 10];
const ZONES = {
  residencial: { name: 'Residencial', icon: '🏠', color: '#d9b38c', cats: ['moradia'] },
  agricola: { name: 'Agrícola', icon: '🌾', color: '#9cc26b', cats: ['agricultura'] },
  industrial: { name: 'Industrial', icon: '⚒️', color: '#9a9a9a', cats: ['industria', 'extracao'] },
  comercial: { name: 'Comercial', icon: '🏪', color: '#e0b84a', cats: ['comercio', 'turismo'] },
  civico: { name: 'Cívico e Militar', icon: '🏛️', color: '#7da7d9', cats: ['governo', 'conhecimento', 'saude', 'policia', 'militar', 'infraestrutura', 'armazenamento', 'exploracao'] },
  cultural: { name: 'Cultural e Religioso', icon: '⛪', color: '#c79be0', cats: ['cultura', 'religiao', 'magia'] },
};
const zoneOf = (cat) => Object.keys(ZONES).find(z => ZONES[z].cats.includes(cat)) || 'civico';
const PLEASANT = { cultura: 1, religiao: 1, saude: 1, conhecimento: 1, policia: 0.7, comercio: 0.5, turismo: 0.5 };
const NOISY = { industria: 1.5, extracao: 1.5 };
function gridFor(s, cs, nBuildings) {
  if (s.is_capital) { const total = Math.max(80, nBuildings + 24); return { total: Math.ceil(total / 12) * 12, cols: 12 }; }
  const lv = Math.max(1, Math.min(5, cs ? cs.level : 1)); return { total: Math.max(LOTS[lv - 1], nBuildings), cols: COLS[lv - 1] };
}
function lotOrder(total, cols) {
  const rows = Math.ceil(total / cols), cr = (rows - 1) / 2, cc = (cols - 1) / 2;
  return [...Array(total).keys()].sort((a, b) => (Math.hypot(Math.floor(a / cols) - cr, (a % cols) - cc) - Math.hypot(Math.floor(b / cols) - cr, (b % cols) - cc)) || a - b);
}
function clusterPick(total, cols, used, cats, rows, wantFar) {
  // escolhe um lote livre ADJACENTE a construcoes da mesma zona (formando distritos); se nao houver, o mais afastado (ou mais central)
  const order = lotOrder(total, cols); const free = order.filter(i => !used.has(i)); if (!free.length) return undefined;
  const same = rows.filter(r => { try { return cats.includes(Buildings.getDef(r.building_key).category); } catch (_e) { __kotDev(_e); return false; } });
  const adj = (i, j) => Math.abs(Math.floor(i / cols) - Math.floor(j / cols)) <= 1 && Math.abs((i % cols) - (j % cols)) <= 1 && i !== j;
  const near = free.filter(i => same.some(r => adj(i, r.position_index)));
  if (near.length) return wantFar ? near[near.length - 1] : near[0];
  return wantFar ? free[free.length - 1] : free[0];
}
function buildingRows(s) {
  return s.is_capital ? db.prepare('SELECT * FROM buildings WHERE kingdom_id = ? AND (settlement_id IS NULL OR settlement_id = ?) ORDER BY id').all(s.kingdom_id, s.id) : db.prepare('SELECT * FROM buildings WHERE settlement_id = ? ORDER BY id').all(s.id);
}
function normalizeLots(s, rows, grid) {
  const used = new Set(); const order = lotOrder(grid.total, grid.cols);
  for (const r of rows) { if (r.position_index >= 0 && r.position_index < grid.total && !used.has(r.position_index)) used.add(r.position_index); else r.position_index = -1; }
  for (const r of rows) if (r.position_index < 0) { const free = order.find(i => !used.has(i)); if (free === undefined) continue; used.add(free); r.position_index = free; db.prepare('UPDATE buildings SET position_index = ? WHERE id = ?').run(free, r.id); }
  return used;
}
function pickLot(sid, wantLot, category) {
  const s = db.prepare('SELECT * FROM settlements WHERE id = ?').get(sid); const cs = ensureCity(sid);
  const rows = buildingRows(s); const grid = gridFor(s, cs, rows.length); const used = normalizeLots(s, rows, grid);
  if (used.size >= grid.total) throw new Error(`Sem lotes livres (${used.size}/${grid.total}). Evolua construções existentes ou faça a cidade subir de nível para ganhar mais terreno.`);
  if (wantLot !== undefined && wantLot !== null && wantLot !== '') { const l = Number(wantLot); if (!(l >= 0 && l < grid.total)) throw new Error('Lote inválido.'); if (used.has(l)) throw new Error('Este lote já está ocupado.'); return l; }
  const z = zoneOf(category);
  if (z === 'residencial') return clusterPick(grid.total, grid.cols, used, ZONES.residencial.cats, rows, false);
  if (z === 'agricola' || z === 'industrial') return clusterPick(grid.total, grid.cols, used, ZONES[z].cats, rows, true);
  return clusterPick(grid.total, grid.cols, used, ZONES[z].cats, rows, false);
}
function layoutEffects(s, cs) {
  const rows = buildingRows(s).filter(r => ['active', 'building', 'queued'].includes(r.status)); const grid = gridFor(s, cs, rows.length); normalizeLots(s, rows, grid);
  const at = new Map(); for (const r of rows) { let cat; try { cat = Buildings.getDef(r.building_key).category; } catch (_e) { __kotDev(_e); cat = 'governo'; } r.cat = cat; at.set(r.position_index, r); }
  const neigh = (r) => { const out = []; const rr = Math.floor(r.position_index / grid.cols), cc = r.position_index % grid.cols; for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { if (!dr && !dc) continue; const nr = rr + dr, nc = cc + dc; if (nr < 0 || nc < 0 || nc >= grid.cols) continue; const n = at.get(nr * grid.cols + nc); if (n) out.push(n); } return out; };
  const mult = {}; let liv = 0, houses = 0; const notes = {};
  for (const r of rows) {
    if (r.status !== 'active') continue; const nb = neigh(r); let m = 1;
    if (r.cat === 'agricultura') { const k = Math.min(4, nb.filter(n => n.cat === 'agricultura' && n.status === 'active').length); m = 1 + 0.04 * k; if (k) notes.agri = (notes.agri || 0) + 1; }
    else if (r.cat === 'industria' || r.cat === 'extracao') { const k = Math.min(4, nb.filter(n => ['industria', 'extracao'].includes(n.cat)).length); m = 1 + 0.03 * k; if (k) notes.ind = (notes.ind || 0) + 1; }
    else if (r.cat === 'comercio') { const k = Math.min(4, nb.filter(n => ['comercio', 'moradia', 'turismo'].includes(n.cat)).length); m = 1 + 0.03 * k; if (k) notes.com = (notes.com || 0) + 1; }
    else if (r.cat === 'moradia') { houses++; for (const n of nb) { liv += (PLEASANT[n.cat] || 0); liv -= (NOISY[n.cat] || 0); } }
    mult[r.id] = m;
  }
  const avg = houses ? liv / houses : 0; const delta = clamp(avg * 2.5, -6, 6, 0);
  const bonuses = []; if (notes.agri) bonuses.push(`🌾 ${notes.agri} fazenda(s) em distrito agrícola (+4% por vizinha, até +16%)`); if (notes.ind) bonuses.push(`⚒️ ${notes.ind} oficina(s) agrupada(s) (+3% por vizinha)`); if (notes.com) bonuses.push(`🏪 ${notes.com} comércio(s) junto de casas/lojas (+3% por vizinho)`);
  if (houses) bonuses.push(`${delta >= 0 ? '😊' : '😷'} qualidade de vida das casas: ${delta >= 0 ? '+' : ''}${Math.round(delta * 10) / 10} de felicidade (parques/templos/hospitais ao lado ajudam; oficinas ao lado atrapalham)`);
  return { mult, delta, bonuses, grid, rows, at };
}
function getMap(s, cs) {
  const L = layoutEffects(s, cs); const cells = [];
  for (let i = 0; i < L.grid.total; i++) {
    const r = L.at.get(i);
    if (!r) { cells.push({ lot: i, free: true }); continue; }
    let def; try { def = Buildings.getDef(r.building_key); } catch (_e) { __kotDev(_e); def = { name: r.building_key, icon: '🏗️', category: 'governo' }; }
    const z = zoneOf(def.category);
    cells.push({ lot: i, free: false, id: r.id, key: r.building_key, name: def.name, icon: def.icon, category: def.category, zone: z, color: ZONES[z].color, level: r.level, status: r.status, daysLeft: r.days_remaining, bonus: r.status === 'active' ? Math.round(((L.mult[r.id] || 1) - 1) * 100) : 0 });
  }
  return { cols: L.grid.cols, total: L.grid.total, used: L.rows.length, cells, zones: Object.entries(ZONES).map(([k, v]) => ({ key: k, name: v.name, icon: v.icon, color: v.color })), livability: Math.round(L.delta * 10) / 10, bonuses: L.bonuses };
}
function moveBuilding(kid, sid, bid, lot) { Depth().assertControl(sid);
  const s = db.prepare('SELECT * FROM settlements WHERE id = ? AND kingdom_id = ?').get(sid, kid); if (!s) throw new Error('Cidade não encontrada.');
  const cs = ensureCity(sid); const rows = buildingRows(s); const grid = gridFor(s, cs, rows.length); normalizeLots(s, rows, grid);
  const b = rows.find(r => r.id === Number(bid)); if (!b) throw new Error('Construção não encontrada.');
  const l = Number(lot); if (!(l >= 0 && l < grid.total)) throw new Error('Lote inválido.');
  if (l === b.position_index) throw new Error('A construção já está neste lote.');
  const other = rows.find(r => r.position_index === l);
  db.transaction(() => { if (other) db.prepare('UPDATE buildings SET position_index = ? WHERE id = ?').run(b.position_index, other.id); db.prepare('UPDATE buildings SET position_index = ? WHERE id = ?').run(l, b.id); })();
  logCity(sid, kingdomOfSettlement(sid).day, '🧭', other ? 'Duas construções trocaram de lugar.' : 'Uma construção foi reposicionada.');
  return { message: other ? '🧭 As duas construções trocaram de lote (efeitos de vizinhança recalculados).' : '🧭 Construção reposicionada (efeitos de vizinhança recalculados).' };
}

// ------------------------------------------------------------------
// Politica da capital (afeta o reino inteiro)
// ------------------------------------------------------------------
function capitalRow(kid) { return db.prepare('SELECT * FROM settlements WHERE kingdom_id = ? AND is_capital = 1').get(kid); }
const layoutCache = new Map();
function layoutCached(sid) {
  const s = db.prepare('SELECT * FROM settlements WHERE id = ?').get(sid); if (!s) return { mult: {}, delta: 0, bonuses: [] };
  const q = s.is_capital ? db.prepare("SELECT COUNT(*) c, COALESCE(SUM(position_index),0) p, COALESCE(SUM(level),0) l, COALESCE(SUM(days_remaining),0) d, COALESCE(SUM(status = 'active'),0) a FROM buildings WHERE kingdom_id = ? AND (settlement_id IS NULL OR settlement_id = ?)").get(s.kingdom_id, s.id)
    : db.prepare("SELECT COUNT(*) c, COALESCE(SUM(position_index),0) p, COALESCE(SUM(level),0) l, COALESCE(SUM(days_remaining),0) d, COALESCE(SUM(status = 'active'),0) a FROM buildings WHERE settlement_id = ?").get(sid);
  const sig = `${q.c}:${q.p}:${q.l}:${q.d}:${q.a}`; const hit = layoutCache.get(sid); if (hit && hit.sig === sig) return hit.val;
  const val = layoutEffects(s, ensureCity(sid)); layoutCache.set(sid, { sig, val }); return val;
}
const capitalLayoutMult = (kid) => { try { const cap = capitalRow(kid); return cap ? layoutCached(cap.id).mult : {}; } catch (_e) { __kotDev(_e); return {}; } };
function capitalModifiers(kid) {
  const cap = capitalRow(kid); const m = { happiness: 0, stability: 0, goldPct: 0, crime: 0 }; if (!cap) return m;
  const cs = ensureCity(cap.id); if (!cs) return m; const day = db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kid).current_day;
  const st = cs.stance; if (st === 'tolerante') { m.happiness += 0.8; m.stability -= 0.5; m.crime += 0.6; } else if (st === 'rigida') { m.happiness -= 0.8; m.stability += 0.8; m.crime -= 0.6; }
  if (cs.festival_until > day) m.happiness += 1.5;
  m.happiness += cs.ration === 2 ? 0.8 : cs.ration === 0 ? -1.5 : 0;
  const g = cs.governor_id ? governorSkill(cs.governor_id) : 0; m.happiness += g * 1.2; m.stability += g * 1.0; m.goldPct += g * 0.5;
  try { m.happiness += layoutCached(cap.id).delta * 0.25; } catch (_e) { __kotDev(_e); /* noop */ }
  return m;
}
const capitalRationMult = (kid) => { const cap = capitalRow(kid); if (!cap) return 1; const cs = ensureCity(cap.id); return cs ? [0.85, 1, 1.1][cs.ration] : 1; };

// ------------------------------------------------------------------
// Comercio entre cidades
// ------------------------------------------------------------------
const PRICES = { food: 2, wood: 3, stone: 4, iron: 8, coal: 6, copper: 7, silver: 25, marble: 12, crystals: 30 };
const RES_NAME = { food: 'comida', wood: 'madeira', stone: 'pedra', iron: 'ferro', coal: 'carvão', copper: 'cobre', silver: 'prata', marble: 'mármore', crystals: 'cristais', gold: 'ouro' };
function stockOf(kid, nid, res) { const s = db.prepare('SELECT * FROM settlements WHERE id = ?').get(nid); if (s.is_capital) return db.prepare(`SELECT ${res} v FROM resources WHERE kingdom_id = ?`).get(kid).v; return db.prepare(`SELECT ${res} v FROM settlement_resources WHERE settlement_id = ?`).get(nid).v; }
function addStock(kid, nid, res, d) {
  const s = db.prepare('SELECT * FROM settlements WHERE id = ?').get(nid);
  if (s.is_capital) { if (res === 'gold') E().applyEffectToKingdom(kid, { gold: d }); else db.prepare(`UPDATE resources SET ${res} = MAX(0, ${res} + ?) WHERE kingdom_id = ?`).run(d, kid); }
  else db.prepare(`UPDATE settlement_resources SET ${res} = MAX(0, ${res} + ?) WHERE settlement_id = ?`).run(d, nid);
}
function daysBetween(kid, a, b) {
  try {
    const I = require('./infraEngine'); const r = I.pairRoute(kid, a, b); if (!r) return null;
    const sec = I._h.routeSecurity(kid, { avgSecurity: r.avgSecurity, coverage: r.coverage }, 0);
    return { days: Math.max(0.5, r.days), sec, via: r.via };
  } catch (e) { console.error('daysBetween', e.message); return null; }
}
function routeLimit(kid, nid) { const cs = ensureCity(nid); return 3 + (cs ? cs.level : 1); }
function createRoute(kid, fromId, toId, resource, qty) {
  if (!PRICES[resource]) throw new Error('Recurso inválido para comércio.');
  const a = db.prepare('SELECT * FROM settlements WHERE id = ? AND kingdom_id = ?').get(fromId, kid), b = db.prepare('SELECT * FROM settlements WHERE id = ? AND kingdom_id = ?').get(toId, kid);
  if (!a || !b || a.id === b.id) throw new Error('Escolha duas cidades diferentes do seu reino.');
  const q = clamp(Math.round(Number(qty) || 0), 10, 500); if (Number(qty) < 10) throw new Error('A quantidade mínima por ciclo é 10.');
  if (db.prepare("SELECT 1 FROM city_trade_routes WHERE kingdom_id = ? AND from_id = ? AND to_id = ? AND resource = ? AND status != 'encerrada'").get(kid, fromId, toId, resource)) throw new Error('Já existe uma rota igual.');
  for (const n of [a, b]) { const cnt = db.prepare("SELECT COUNT(*) c FROM city_trade_routes WHERE kingdom_id = ? AND (from_id = ? OR to_id = ?) AND status != 'encerrada'").get(kid, n.id, n.id).c; if (cnt >= routeLimit(kid, n.id)) throw new Error(`${n.name} já tem o máximo de ${routeLimit(kid, n.id)} rotas (cresce com o nível da cidade).`); }
  const dd = daysBetween(kid, fromId, toId); if (!dd) throw new Error('Não há caminho entre as duas cidades: construa estradas na aba Infraestrutura.');
  const day = db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kid).current_day;
  db.prepare('INSERT INTO city_trade_routes (kingdom_id, from_id, to_id, resource, qty, created_day) VALUES (?,?,?,?,?,?)').run(kid, fromId, toId, resource, q, day);
  logCity(a.id, day, '🛒', `Nova rota de ${RES_NAME[resource]} para ${b.name} (${q}/ciclo).`); if (!b.is_capital || true) logCity(b.id, day, '🛒', `Nova rota: receberá ${RES_NAME[resource]} de ${a.name}.`);
  return { message: `🛒 Rota criada: ${a.name} → ${b.name}, ${q} de ${RES_NAME[resource]} a cada 5 dias (viagem ~${Math.round(dd.days * 10) / 10} dias ${({ direto: 'pelo caminho direto', capital: 'via capital', mar: 'por mar ⚓', rio: 'por rio 🛶', canal: 'por canal 🌊', ar: 'pelo ar 🎈', magia: 'por teletransporte 🌀' })[dd.via] || dd.via}, preço base ${PRICES[resource]} 💰).` };
}
function routeAction(kid, rid, action) {
  const r = db.prepare('SELECT * FROM city_trade_routes WHERE id = ? AND kingdom_id = ?').get(rid, kid); if (!r) throw new Error('Rota não encontrada.');
  if (action === 'encerrar') { db.prepare("UPDATE city_trade_routes SET status = 'encerrada' WHERE id = ?").run(rid); return { message: 'Rota encerrada.' }; }
  const st = r.status === 'ativa' ? 'pausada' : 'ativa'; db.prepare('UPDATE city_trade_routes SET status = ? WHERE id = ?').run(st, rid); return { message: st === 'ativa' ? 'Rota reativada.' : 'Rota pausada.' };
}
function capitalDaily(kid, day) {
  const notifications = []; const cap = capitalRow(kid); if (!cap) return notifications;
  try { const s = kingdomOfSettlement(cap.id); runEvents(s, ensureCity(cap.id), day, notifications); } catch (e) { console.error('capitalDaily', e.message); }
  return notifications;
}
function advanceKingdom(kid, day) {
  const notifications = capitalDaily(kid, day); if (day % 5 !== 0) return notifications;
  const routes = db.prepare("SELECT * FROM city_trade_routes WHERE kingdom_id = ? AND status = 'ativa'").all(kid);
  for (const r of routes) {
    const a = db.prepare('SELECT * FROM settlements WHERE id = ?').get(r.from_id), b = db.prepare('SELECT * FROM settlements WHERE id = ?').get(r.to_id); if (!a || !b) { db.prepare("UPDATE city_trade_routes SET status = 'encerrada' WHERE id = ?").run(r.id); continue; }
    const dd = daysBetween(kid, r.from_id, r.to_id);
    const fin = (txt, loss) => db.prepare('UPDATE city_trade_routes SET last_result = ?, last_loss = ? WHERE id = ?').run(`Dia ${day}: ${txt}`, loss || 0, r.id);
    if (!dd) { fin('sem caminho (estrada destruída?)'); continue; }
    const price = PRICES[r.resource]; const stock = stockOf(kid, a.id, r.resource); let q = Math.min(r.qty, Math.floor(stock - 40));
    if (q <= 0) { fin(`${a.name} sem estoque de ${RES_NAME[r.resource]} para exportar`); continue; }
    const gold = stockOf(kid, b.id, 'gold'); q = Math.min(q, Math.floor(gold / price));
    if (q <= 0) { fin(`${b.name} sem ouro para comprar`); continue; }
    let loss = clamp((0.04 + dd.days * 0.004) * (1 - dd.sec / 130), 0.005, 0.2, 0.02); let event = '';
    if (rnd() < 0.06) { const extra = 0.15 + rnd() * 0.2; loss = Math.min(0.6, loss + extra); event = ' — bandidos atacaram a carga!'; }
    const delivered = Math.floor(q * (1 - loss)); const value = delivered * price; const freight = Math.round(q * 0.03 * dd.days);
    const tax = Math.round(value * 0.05); const revenue = value - freight - tax;
    addStock(kid, a.id, r.resource, -q); addStock(kid, b.id, r.resource, delivered); addStock(kid, b.id, 'gold', -value); addStock(kid, a.id, 'gold', revenue);
    if (!(a.is_capital || b.is_capital)) E().applyEffectToKingdom(kid, { gold: tax });
    for (const n of [a, b]) if (!n.is_capital) db.prepare('UPDATE city_state SET prosperity = MIN(100, prosperity + 0.25) WHERE settlement_id = ?').run(n.id);
    db.prepare('UPDATE city_trade_routes SET total_qty = total_qty + ?, total_gold = total_gold + ? WHERE id = ?').run(delivered, revenue, r.id);
    fin(`${delivered}/${q} ${RES_NAME[r.resource]} entregues (perda ${Math.round(loss * 100)}%), 💰 ${revenue} líquidos${event}`, loss);
    if (event) notifications.push({ icon: '🗡️', category: 'warning', message: `Rota ${a.name} → ${b.name}:${event.replace(' —', '')} Perda de ${Math.round(loss * 100)}%.` });
  }
  return notifications;
}
function routesForMap(kid) {
  const I = require('./infraEngine'); const out = [];
  for (const r of db.prepare("SELECT * FROM city_trade_routes WHERE kingdom_id = ? AND status IN ('ativa','pausada')").all(kid)) {
    const a = db.prepare('SELECT s.name, s.territory_id tid FROM settlements s WHERE s.id = ?').get(r.from_id), b = db.prepare('SELECT s.name, s.territory_id tid FROM settlements s WHERE s.id = ?').get(r.to_id); if (!a || !b) continue;
    let pr = null; try { pr = I.pairRoute(kid, r.from_id, r.to_id); } catch (_e) { __kotDev(_e); /* noop */ }
    out.push({ id: r.id, from: a.name, to: b.name, fromTile: a.tid, toTile: b.tid, resource: RES_NAME[r.resource] || r.resource, qty: r.qty, status: r.status, via: pr ? pr.via : null, dashed: !!(pr && pr.dashed), tiles: pr ? (pr.path || []) : [], lastLoss: Math.round((r.last_loss || 0) * 100) });
  }
  return out;
}
function tradeView(kid, sid) {
  const rows = db.prepare("SELECT * FROM city_trade_routes WHERE kingdom_id = ? AND status != 'encerrada' AND (from_id = ? OR to_id = ?) ORDER BY id DESC").all(kid, sid, sid);
  const nm = (id) => (db.prepare('SELECT name FROM settlements WHERE id = ?').get(id) || { name: '?' }).name;
  const routes = rows.map(r => { const dd = daysBetween(kid, r.from_id, r.to_id); return { id: r.id, fromId: r.from_id, toId: r.to_id, from: nm(r.from_id), to: nm(r.to_id), resource: r.resource, resourceName: RES_NAME[r.resource], qty: r.qty, status: r.status, days: dd ? Math.round(dd.days * 10) / 10 : null, via: dd ? dd.via : null, price: PRICES[r.resource], totalQty: Math.round(r.total_qty), totalGold: Math.round(r.total_gold), last: r.last_result, outgoing: r.from_id === sid }; });
  const nodes = db.prepare('SELECT id, name, is_capital FROM settlements WHERE kingdom_id = ? ORDER BY is_capital DESC, id').all(kid);
  const sugg = [];
  for (const res of ['food', 'wood', 'stone', 'iron']) {
    const stocks = nodes.map(n => ({ n, v: stockOf(kid, n.id, res) })); const rich = stocks.filter(x => x.v > 400).sort((x, y) => y.v - x.v)[0]; const poor = stocks.filter(x => x.v < 120).sort((x, y) => x.v - y.v)[0];
    if (rich && poor && rich.n.id !== poor.n.id && (rich.n.id === sid || poor.n.id === sid)) sugg.push({ fromId: rich.n.id, toId: poor.n.id, from: rich.n.name, to: poor.n.name, resource: res, resourceName: RES_NAME[res], qty: 60, why: `${rich.n.name} tem ${Math.round(rich.v)} e ${poor.n.name} só ${Math.round(poor.v)}` });
  }
  return { routes, suggestions: sugg, prices: Object.entries(PRICES).map(([k, v]) => ({ key: k, name: RES_NAME[k], price: v })), nodes: nodes.filter(n => n.id !== sid).map(n => ({ id: n.id, name: n.name })), limit: routeLimit(kid, sid), used: routes.length };
}

// ------------------------------------------------------------------
// Ganchos usados pelo motor de cidades (gameEngine.advanceOneSettlementDay)
// ------------------------------------------------------------------
const levelOf = (sid) => { const cs = ensureCity(sid); return LEVELS[Math.min(LEVELS.length, cs ? cs.level : 1) - 1]; };
const maxQueue = (sid) => levelOf(sid).queue;
const housingBase = (sid) => levelOf(sid).housing;
function productivity(sid) { const cs = ensureCity(sid); if (!cs) return 1; const g = cs.governor_id ? governorSkill(cs.governor_id) : 0; return clamp(0.85 + cs.happiness / 400 + g * 0.1, 0.8, 1.2, 1); }
function growthBonus(sid) { const cs = ensureCity(sid); if (!cs) return 0; return clamp((cs.happiness - 55) / 100 * 0.012 + (cs.prosperity > 60 ? 0.002 : 0), -0.012, 0.014); }
function rationMult(sid) { const cs = ensureCity(sid); if (!cs) return 1; const day = kingdomOfSettlement(sid).day; return RATIONS[cs.ration].food * (cs.festival_until > day ? 1.1 : 1); }
function taxIncome(sid, pop) { const cs = ensureCity(sid); if (!cs) return 0; return pop * cs.tax_rate / 100 * 0.25; }
function governorSkill(cid) {
  const c = db.prepare("SELECT attributes_json FROM characters WHERE id = ? AND status = 'ativo'").get(cid); if (!c) return 0;
  let a = {}; try { a = JSON.parse(c.attributes_json); } catch (_e) { __kotDev(_e); /* noop */ }
  return clamp(((a.administracao || 40) + (a.lideranca || 40)) / 200, 0, 1);
}

// ------------------------------------------------------------------
// Eventos e decisoes
// ------------------------------------------------------------------
const AUTO_EVENTS = [
  { key: 'colheita_farta', icon: '🌾', w: 3, ok: ({ sv }) => sv.alimento !== false, run: (c) => { const n = ri(120, 300) * c.k; c.res({ food: n }); return `Uma colheita farta rendeu +${n} de comida.`; } },
  { key: 'praga_ratos', icon: '🐀', w: 2, run: (c) => { const n = Math.round(ri(100, 250) * c.k * (1 - c.sv.infra * 0.6)); c.res({ food: -n }); return `Uma praga de ratos estragou ${n} de comida${c.sv.infra > 0.5 ? ' (a infraestrutura reduziu o prejuízo)' : ''}.`; } },
  { key: 'incendio', icon: '🔥', w: 2, run: (c) => { const n = Math.round(ri(40, 110) * c.k * (1 - c.sv.infra * 0.5)); c.res({ gold: -n }); c.stat({ happiness: -3 }); return `Um incêndio destruiu casas e custou 💰 ${n}.`; } },
  { key: 'imigrantes', icon: '🚶', w: 3, ok: ({ cs, pop, cap }) => pop < cap * 0.95 && cs.happiness > 50, run: (c) => { const n = Math.round(ri(15, 50) * c.kp); c.pop(n); return `${n} imigrantes se instalaram na cidade.`; } },
  { key: 'surto', icon: '🤒', w: 2, run: (c) => { const n = Math.round(c.pop0 * (0.02 + (1 - c.sv.saude) * 0.04)); c.pop(-n); c.stat({ health: -8 }); return `Um surto de doença matou ou afastou ${n} habitantes${c.sv.saude < 0.4 ? ' (faltam serviços de saúde)' : ''}.`; } },
  { key: 'festa_espontanea', icon: '🎉', w: 2, ok: ({ cs }) => cs.happiness > 50, run: (c) => { c.stat({ happiness: 5 }); return 'O povo organizou uma festa espontânea e a alegria tomou as ruas.'; } },
  { key: 'comerciante', icon: '🪙', w: 2, run: (c) => { const n = ri(40, 140) * c.k; c.res({ gold: n }); return `Um comerciante rico visitou a cidade e deixou 💰 ${n}.`; } },
  { key: 'bandidos', icon: '🗡️', w: 2, run: (c) => { if (rnd() < c.sv.seguranca * 0.8) return 'Bandidos rondaram a cidade, mas a guarda os afugentou.'; const n = ri(40, 120) * c.k; c.res({ gold: -n }); c.stat({ security: -4 }); return `Bandidos saquearam armazéns: 💰 −${n}.`; } },
];
const DECISIONS = {
  refugiados: { icon: '🧳', title: 'Refugiados pedem abrigo', text: 'Um grupo de refugiados bate às portas da cidade pedindo abrigo e comida.', options: [
    { key: 'aceitar', label: 'Acolher', chance: 70, good: { pop: 40, happiness: 1, text: 'Os refugiados foram acolhidos e já trabalham.' }, bad: { pop: 25, food: -80, happiness: -3, text: 'Acolhidos, mas trouxeram doenças e custos.' } },
    { key: 'recusar', label: 'Recusar', chance: 100, good: { happiness: -1, text: 'A cidade fechou os portões; houve murmúrios.' }, bad: {} } ] },
  greve: { icon: '✊', title: 'Greve dos trabalhadores', text: 'Os trabalhadores cruzaram os braços exigindo melhores condições.', options: [
    { key: 'negociar', label: 'Negociar (💰60)', cost: 60, chance: 65, good: { happiness: 4, stability: 2, text: 'O acordo acalmou os ânimos.' }, bad: { happiness: -3, text: 'A negociação fracassou e a greve se arrastou.' } },
    { key: 'reprimir', label: 'Reprimir', chance: 50, secBonus: 25, good: { stability: 3, happiness: -4, text: 'A guarda restabeleceu a ordem, mas o povo ficou ressentido.' }, bad: { happiness: -8, stability: -4, pop: -10, text: 'A repressão degenerou em tumulto; famílias deixaram a cidade.' } },
    { key: 'ignorar', label: 'Ignorar', chance: 100, good: { happiness: -5, stability: -4, text: 'Ignorada, a greve minou a confiança no governo.' }, bad: {} } ] },
  bandidos_estrada: { icon: '🗡️', title: 'Bandidos nas estradas', text: 'Bandos armados atacam viajantes nas estradas próximas.', options: [
    { key: 'reforcar', label: 'Reforçar guardas (💰50)', cost: 50, chance: 70, secBonus: 20, good: { security: 8, text: 'Patrulhas expulsaram os bandidos.' }, bad: { security: -2, gold: -30, text: 'As patrulhas chegaram tarde.' } },
    { key: 'ignorar', label: 'Ignorar', chance: 100, good: { security: -6, gold: -50, text: 'Os ataques continuaram e a insegurança cresceu.' }, bad: {} } ] },
  incendio_bairro: { icon: '🔥', title: 'Incêndio no bairro', text: 'Um incêndio se espalha por um bairro de casas de madeira.', options: [
    { key: 'combater', label: 'Mobilizar todos (💰40)', cost: 40, chance: 60, infraBonus: 25, good: { happiness: 2, text: 'O fogo foi contido a tempo.' }, bad: { gold: -80, pop: -15, happiness: -3, text: 'O fogo destruiu várias casas.' } },
    { key: 'esperar', label: 'Esperar o fogo baixar', chance: 100, good: { gold: -100, pop: -25, happiness: -5, text: 'O bairro queimou por inteiro.' }, bad: {} } ] },
  boato: { icon: '🗣️', title: 'Boatos de conspiração', text: 'Corre o boato de que notáveis locais conspiram contra a coroa.', options: [
    { key: 'investigar', label: 'Investigar (💰40)', cost: 40, chance: 55, good: { stability: 4, text: 'A investigação desfez o boato e puniu os culpados.' }, bad: { stability: -2, text: 'Nada foi provado e a desconfiança aumentou.' } },
    { key: 'ignorar', label: 'Ignorar', chance: 100, good: { stability: -3, text: 'O boato corroeu a autoridade local.' }, bad: {} } ] },
};

function makeCtx(s, cs) {
  const cap = !!s.is_capital; const kid = s.kingdom_id;
  const res = cap ? db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kid) : db.prepare('SELECT * FROM settlement_resources WHERE settlement_id = ?').get(s.id);
  const pop0 = cap ? db.prepare('SELECT total FROM population WHERE kingdom_id = ?').get(kid).total : db.prepare('SELECT total FROM settlement_population WHERE settlement_id = ?').get(s.id).total;
  const bl = activeBuildings(s); const sv = computeServices(s, pop0, bl); const svm = {}; for (const x of sv) svm[x.key] = x.coverage / 100;
  const k = cap ? 3 : 1, kp = cap ? Math.max(1, pop0 / 300) : 1, ks = cap ? 0.4 : 1; // a capital e maior: valores escalam; indicadores pesam menos no reino
  return {
    sid: s.id, kid, pop0, sv: svm, k, kp,
    res: (d) => { if (cap) { E().applyEffectToKingdom(kid, d); return; } const sets = Object.keys(d).map(x => `${x} = MAX(0, ${x} + ${Number(d[x])})`).join(', '); db.prepare(`UPDATE settlement_resources SET ${sets} WHERE settlement_id = ?`).run(s.id); },
    pop: (n) => {
      if (cap) { db.prepare('UPDATE population SET total = MAX(50, total + ?), unemployed = MAX(0, unemployed + ?) WHERE kingdom_id = ?').run(n, n, kid); db.prepare('UPDATE settlements SET population = (SELECT total FROM population WHERE kingdom_id = ?) WHERE id = ?').run(kid, s.id); return; }
      db.prepare('UPDATE settlement_population SET total = MAX(20, total + ?) WHERE settlement_id = ?').run(n, s.id); db.prepare('UPDATE settlements SET population = (SELECT total FROM settlement_population WHERE settlement_id = ?) WHERE id = ?').run(s.id, s.id);
    },
    stat: (d) => {
      for (const [x, v] of Object.entries(d)) {
        if (!v) continue;
        if (cap && (x === 'happiness' || x === 'stability')) { E().applyEffectToKingdom(kid, { [x]: v * ks }); continue; }
        if (['happiness', 'stability', 'security', 'health', 'prosperity'].includes(x)) db.prepare(`UPDATE city_state SET ${x} = MAX(0, MIN(100, ${x} + ?)) WHERE settlement_id = ?`).run(v, s.id);
      }
    },
    resGold: res.gold,
  };
}
function applyOutcome(c, o) { const r = {}; for (const x of ['gold', 'food']) if (o[x]) r[x] = Math.round(o[x] * c.k); if (Object.keys(r).length) c.res(r); if (o.pop) c.pop(Math.round(o.pop * c.kp)); c.stat({ happiness: o.happiness || 0, stability: o.stability || 0, security: o.security || 0 }); if (o.prosperity || o.health || o.loyalty || o.tribute || o.kgold || o.perk || o.govLoyalty || o.foral || o.next || o.fireGovernor || o.garrison || o.protest || o.vassal) Depth().applyExtras(c, o); /* Etapa 109: garrison, protest e vassal faltavam na lista: só funcionavam quando a resposta também trazia loyalty */ }
function runEvents(s, cs, day, notifications) {
  const pending = db.prepare("SELECT COUNT(*) c FROM city_decisions WHERE settlement_id = ? AND status = 'pendente'").get(s.id).c;
  // expirar decisoes
  for (const d of db.prepare("SELECT * FROM city_decisions WHERE settlement_id = ? AND status = 'pendente' AND deadline_day <= ?").all(s.id, day)) {
    const def = DECISIONS[d.kind]; const c = makeCtx(s, cs); const opt = def.options[def.options.length - 1]; applyOutcome(c, opt.good);
    db.prepare("UPDATE city_decisions SET status = 'expirada', outcome = ? WHERE id = ?").run('Sem decisão: ' + opt.good.text, d.id); logCity(s.id, day, def.icon, `${def.title}: sem decisão. ${opt.good.text}`);
    notifications.push({ icon: def.icon, category: 'warning', message: `${s.name}: ${def.title} — sem sua decisão, a situação se resolveu sozinha.` });
  }
  const popNow = s.is_capital ? db.prepare('SELECT total FROM population WHERE kingdom_id = ?').get(s.kingdom_id).total : s.population;
  if (rnd() >= 0.014 + Math.min(0.01, popNow / 100000)) return;
  const c = makeCtx(s, cs); const cap = s.is_capital ? 1e9 : db.prepare('SELECT housing_capacity FROM settlement_population WHERE settlement_id = ?').get(s.id).housing_capacity;
  if (pending < 2 && rnd() < 0.4) {
    const terr = (db.prepare('SELECT terrain FROM territories WHERE id = ?').get(s.territory_id) || {}).terrain; const dinfo = { cs, s, terrain: terr, voc: cs.vocation, voc2: cs.vocation2, level: cs.level, status: cs.status }; const kinds = []; for (const [kk, dd] of Object.entries(DECISIONS)) { if (dd.sys) continue; if (dd.when && !dd.when(dinfo)) continue; const w = dd.when ? 3 : 1; for (let i = 0; i < w; i++) kinds.push(kk); } const k = pick(kinds);
    db.prepare('INSERT INTO city_decisions (settlement_id, kind, day, deadline_day) VALUES (?,?,?,?)').run(s.id, k, day, day + 12);
    logCity(s.id, day, DECISIONS[k].icon, `${DECISIONS[k].title} — exige uma decisão.`);
    notifications.push({ icon: DECISIONS[k].icon, category: 'alert', message: `${s.name}: ${DECISIONS[k].title}! Decida em 12 dias (aba Cidades).` });
    return;
  }
  const terr2 = (db.prepare('SELECT terrain FROM territories WHERE id = ?').get(s.territory_id) || {}).terrain; const info = { cs, s, pop: c.pop0, cap, sv: c.sv, terrain: terr2, voc: cs.vocation, voc2: cs.vocation2, level: cs.level, status: cs.status };
  const pool = AUTO_EVENTS.filter(e => (!e.ok || e.ok({ ...info, sv: c.sv })) && (!e.when || e.when(info))).flatMap(e => (e.when ? [e, e, e] : [e]));
  let x = rnd() * pool.reduce((a, e) => a + e.w, 0), ev = pool[0]; for (const e of pool) { x -= e.w; if (x <= 0) { ev = e; break; } }
  const text = ev.run(c); logCity(s.id, day, ev.icon, text);
  if (['incendio', 'surto', 'bandidos', 'imigrantes'].includes(ev.key)) notifications.push({ icon: ev.icon, category: ['incendio', 'surto', 'bandidos'].includes(ev.key) ? 'warning' : 'info', message: `${s.name}: ${text}` });
}
function resolveDecision(kid, sid, did, choice) {
  const s = db.prepare('SELECT * FROM settlements WHERE id = ? AND kingdom_id = ?').get(sid, kid); if (!s) throw new Error('Cidade não encontrada.');
  const d = db.prepare("SELECT * FROM city_decisions WHERE id = ? AND settlement_id = ? AND status = 'pendente'").get(did, sid); if (!d) throw new Error('Decisão não encontrada ou já resolvida.');
  const def = DECISIONS[d.kind]; const opt = def.options.find(o => o.key === choice); if (!opt) throw new Error('Escolha inválida.');
  Depth().assertControl(sid); const cs = ensureCity(sid); const c = makeCtx(s, cs); const day = kingdomOfSettlement(sid).day;
  if (opt.costK) Depth().chargeKingdom(kid, opt.costK);
  if (opt.cost) { if (c.resGold < opt.cost) throw new Error(`Esta opção custa 💰 ${opt.cost} do tesouro ${s.is_capital ? 'do reino' : 'da cidade'} (tem ${Math.floor(c.resGold)}).${s.is_capital ? '' : ' Envie ouro da capital na aba Estoque.'}`); c.res({ gold: -opt.cost }); }
  let chance = opt.chance; if (opt.secBonus) chance += (c.sv.seguranca) * opt.secBonus; if (opt.infraBonus) chance += c.sv.infra * opt.infraBonus; chance = clamp(chance, 5, 95);
  const roll = ri(1, 100); const ok = opt.chance >= 100 || roll <= chance; const o = ok ? opt.good : (Object.keys(opt.bad).length ? opt.bad : opt.good);
  applyOutcome(c, o);
  const msg = `${def.title} — ${opt.label.replace(/\s*\(.*\)/, '')}: ${o.text}${opt.chance < 100 ? ` (sorteio ${roll} ${ok ? '≤' : '>'} ${Math.round(chance)}%)` : ''}`;
  db.prepare("UPDATE city_decisions SET status = 'resolvida', outcome = ? WHERE id = ?").run(msg, did); logCity(sid, day, ok ? '✅' : '❌', msg);
  return { message: `${ok ? '✅' : '❌'} ${msg}` };
}

// ------------------------------------------------------------------
// Tick diario (chamado ao final de advanceOneSettlementDay)
// ------------------------------------------------------------------
function afterTick(sid, name, ctx) {
  const notifications = [];
  const s = kingdomOfSettlement(sid); if (!s) return notifications;
  const cs = ensureCity(sid); const day = s.day;
  const pop = ctx.newTotal;
  const bl = activeBuildings(s); const services = computeServices(s, pop, bl); const sv = {}; for (const x of services) sv[x.key] = x.coverage / 100;
  const cap = ctx.housingCapacity; const housing = clamp(cap / Math.max(1, pop), 0, 1);
  const foodStock = db.prepare('SELECT food FROM settlement_resources WHERE settlement_id = ?').get(sid).food;
  const foodNet = ctx.deltas.food || 0; const foodOk = foodStock > 0 && !(foodNet < 0 && foodStock < Math.abs(foodNet) * 5);
  const st = STANCES[cs.stance] || STANCES.normal; const gov = cs.governor_id ? governorSkill(cs.governor_id) : 0;
  const festival = cs.festival_until > day ? 8 : 0;
  const lay = layoutEffects(s, cs);
  // alvos
  let hap = 55 + sv.saude * 6 + sv.educacao * 3 + sv.seguranca * 5 + sv.comercio * 3 + sv.fe * 4 + sv.cultura * 8 + sv.infra * 3 - (1 - housing) * 25 - (foodOk ? 0 : 18)
    - (cs.tax_rate - 10) * 0.7 + RATIONS[cs.ration].hap + st.hap + festival + gov * 9 + (s.khap - 60) * 0.15 + lay.delta + (() => { try { return require('./govEngine').regionHapBonus(sid); } catch (_e) { __kotDev(_e); return 0; } })();
  let stab = 60 + sv.seguranca * 10 + sv.fe * 6 + st.stab + gov * 10 + (cs.happiness - 50) * 0.25 - Math.max(0, cs.tax_rate - 18) * 0.8;
  let sec = 35 + sv.seguranca * 45 + st.sec + gov * 6 + (bl.filter(b => b.category === 'militar').length ? 4 : 0);
  let hlt = 45 + sv.saude * 40 + sv.infra * 5 - (1 - housing) * 15 + (foodOk ? 5 : -15);
  let pros = 30 + services.reduce((a, x) => a + x.coverage, 0) / services.length * 0.35 + (ctx.deltas.gold > 0 ? 12 : -4) + (cs.level - 1) * 4 + sv.comercio * 12 + sv.educacao * 8 + (cs.happiness - 50) * 0.2;
  const dep = Depth(); const dm = dep.modifiers(sid, cs, dep.ctxOf(sid), pop); const nb = dep.networkBonus(s.kingdom_id, sid);
  hap += dm.hap; stab += dm.stab; sec += dm.sec + nb.sec; hlt += dm.hlt; pros += dm.pros + nb.pros;
  const a = 0.06;
  const mix = (cur, t) => clamp(cur + (clamp(t, 5, 98) - cur) * a, 0, 100);
  const happiness = mix(cs.happiness, hap), stability = mix(cs.stability, stab), security = mix(cs.security, sec), health = mix(cs.health, hlt), prosperity = mix(cs.prosperity, pros);
  const sc = score(pop, bl, services); const lvl = LEVELS[Math.max(levelFor(sc).level, minLevelFor(s.type)) - 1];
  let level = cs.level; if (lvl.level > cs.level) { level = lvl.level; logCity(sid, day, lvl.icon, `${name} cresceu e agora é ${lvl.name}!`); notifications.push({ icon: lvl.icon, category: 'success', message: `${name} cresceu e agora é ${lvl.name}! (+fila de obras, +moradia)` }); }
  else if (process.env.KOT_CITY_NO_DECAY !== '1' && lvl.level < cs.level - 0 && cs.level > minLevelFor(s.type) && sc < LEVELS[cs.level - 1].min - 2) { level = cs.level - 1; logCity(sid, day, '📉', `${name} decaiu para ${LEVELS[level - 1].name}.`); }
  const dpop = pop - (cs.last_pop || pop);
  const imm = dpop > 0 ? dpop : 0, emi = dpop < 0 ? -dpop : 0;
  // tributo a cada 5 dias
  let tribute = 0, skimmed = 0; const adj = Depth().tributeAdjust(sid, cs);
  if (adj.pct > 0 && adj.take > 0 && (cs.days_alive + 1) % 5 === 0) {
    const gold = db.prepare('SELECT gold FROM settlement_resources WHERE settlement_id = ?').get(sid).gold;
    tribute = Math.floor(Math.max(0, gold - 100) * adj.pct / 100 * adj.take);
    if (tribute > 0) { skimmed = Math.floor(tribute * adj.skim); db.prepare('UPDATE settlement_resources SET gold = gold - ? WHERE settlement_id = ?').run(tribute, sid); E().applyEffectToKingdom(s.kingdom_id, { gold: tribute - skimmed }); if (skimmed > 0 && cs.days_alive % 30 < 5) logCity(sid, day, '🪙', `${adj.governor} desviou ${skimmed} de ouro do tributo.`); }
  }
  const net = { ...ctx.deltas, gold: (ctx.deltas.gold || 0) - (tribute / 5) };
  db.prepare(`UPDATE city_state SET happiness=?, stability=?, security=?, health=?, prosperity=?, level=?, immigrants=immigrants+?, emigrants=emigrants+?, tax_collected=tax_collected+?, tribute_paid=tribute_paid+?, net_json=?, last_pop=?, days_alive=days_alive+1 WHERE settlement_id=?`)
    .run(happiness, stability, security, health, prosperity, level, imm, emi, ctx.taxIncome || 0, tribute, JSON.stringify(net), pop, sid);
  const fresh = ensureCity(sid);
  if (fresh.auto_workers) autoAssignWorkers(sid);
  try { Depth().daily(sid, notifications); } catch (e) { console.error('cityDepth.daily:', e && e.stack || e); }
  runEvents(s, fresh, day, notifications);
  if (foodNet < 0 && foodStock / Math.abs(foodNet) < 12 && cs.days_alive % 20 === 0) notifications.push({ icon: '🌾', category: 'alert', message: `${name}: a comida acaba em ~${Math.max(1, Math.floor(foodStock / Math.abs(foodNet)))} dias (${Math.round(foodNet * 10) / 10}/dia). Construa ~${Math.ceil(Math.abs(foodNet) / 24)} fazenda(s) ou reduza a ração.` });
  if (happiness < 30 && (cs.days_alive % 15 === 0)) notifications.push({ icon: '😠', category: 'warning', message: `${name}: o povo está infeliz (${Math.round(happiness)}%) e os habitantes começam a partir.` });
  return notifications;
}

// ------------------------------------------------------------------
// Visao completa
// ------------------------------------------------------------------
function factors(cs, sv, s, services, housing, foodOk) {
  const f = [];
  const add = (label, v) => { if (Math.abs(v) >= 0.5) f.push({ label, value: Math.round(v * 10) / 10 }); };
  add('Base', 55); add('Saúde', sv.saude * 6); add('Educação', sv.educacao * 3); add('Segurança', sv.seguranca * 5); add('Comércio', sv.comercio * 3); add('Fé', sv.fe * 4); add('Lazer e cultura', sv.cultura * 8); add('Infraestrutura', sv.infra * 3);
  add('Falta de moradia', -(1 - housing) * 25); add('Falta de comida', foodOk ? 0 : -18); add('Imposto local', -(cs.tax_rate - 10) * 0.7); add(`Ração ${RATIONS[cs.ration].name.toLowerCase()}`, RATIONS[cs.ration].hap);
  add(`Postura ${(STANCES[cs.stance] || STANCES.normal).name.toLowerCase()}`, (STANCES[cs.stance] || STANCES.normal).hap); add('Festival', cs.festival_until > s.day ? 8 : 0); add('Governador', cs.governor_id ? governorSkill(cs.governor_id) * 9 : 0); add('Clima do reino', (s.khap - 60) * 0.15); add('Vizinhança das casas', layoutEffects(s, cs).delta);
  try { const dd = Depth(); for (const it of dd.modifiers(s.id, cs, dd.ctxOf(s.id), dd.popOf(s.id)).items) if (it.hap) f.push({ label: it.label, value: it.hap }); } catch (_e) { __kotDev(_e); /* noop */ }
  return f;
}
function getOverview(kid, sid) {
  const s = kingdomOfSettlement(sid); if (!s || s.kingdom_id !== kid) throw new Error('Assentamento não encontrado.');
  const t = db.prepare('SELECT terrain FROM territories WHERE id = ?').get(s.territory_id);
  const cap = !!s.is_capital; const day = s.day;
  let pop, unemployed, housingCap, resources, net = {};
  if (cap) {
    const p = db.prepare('SELECT * FROM population WHERE kingdom_id = ?').get(kid); pop = p.total; unemployed = p.unemployed || 0;
    resources = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kid); housingCap = p.housing_capacity || pop;
  } else {
    const p = db.prepare('SELECT * FROM settlement_population WHERE settlement_id = ?').get(sid); pop = p.total; unemployed = p.unemployed; housingCap = p.housing_capacity;
    resources = db.prepare('SELECT * FROM settlement_resources WHERE settlement_id = ?').get(sid);
  }
  const cs = ensureCity(sid);
  const bl = activeBuildings(s); const services = computeServices(s, pop, bl); const sv = {}; for (const x of services) sv[x.key] = x.coverage / 100;
  const housing = clamp(housingCap / Math.max(1, pop), 0, 1);
  const sc = score(pop, bl, services); const lvl = cap ? levelFor(sc) : LEVELS[cs.level - 1]; const nextLvl = LEVELS[lvl.level] || null;
  const types = { cabana: 0 };
  let happiness, stability, security, health, prosperity;
  if (cap) { const k = db.prepare('SELECT happiness FROM kingdoms WHERE id = ?').get(kid); happiness = k.happiness; stability = Math.round(clamp(50 + sv.seguranca * 15 + sv.fe * 8, 0, 100)); security = Math.round(clamp(35 + sv.seguranca * 45, 0, 100)); health = Math.round(clamp(45 + sv.saude * 40, 0, 100)); prosperity = Math.round(clamp(30 + services.reduce((a, x) => a + x.coverage, 0) / services.length * 0.4, 0, 100)); }
  else { happiness = cs.happiness; stability = cs.stability; security = cs.security; health = cs.health; prosperity = cs.prosperity; try { net = JSON.parse(cs.net_json || '{}'); } catch (_e) { __kotDev(_e); /* noop */ } }
  const alerts = [];
  const foodNet = net.food || 0;
  if (!cap) {
    if (resources.food <= 0) alerts.push({ level: 'alta', text: `Sem comida: o povo passa fome. Construa fazendas (cada uma alimenta ~60 pessoas) ou envie comida da capital.` });
    else if (foodNet < 0) alerts.push({ level: resources.food / Math.abs(foodNet) < 15 ? 'alta' : 'media', text: `Comida em queda: ${Math.round(foodNet * 10) / 10}/dia; acaba em ~${Math.floor(resources.food / Math.abs(foodNet))} dias. Construa ~${Math.ceil(Math.abs(foodNet) / 24)} fazenda(s).` });
    if ((net.gold || 0) < 0 && resources.gold < 100) alerts.push({ level: 'media', text: 'Tesouro da cidade quase vazio e com saldo negativo.' });
  }
  if (pop > housingCap) alerts.push({ level: 'alta', text: `Moradia lotada: ${fmt(pop)} habitantes para ${fmt(housingCap)} vagas — construa casas.` });
  if (happiness < 40) alerts.push({ level: 'alta', text: `Felicidade baixa (${Math.round(happiness)}%): reveja impostos, ração e serviços.` });
  if (unemployed > pop * 0.5 && unemployed > 30) alerts.push({ level: 'baixa', text: `${fmt(unemployed)} de mão de obra ociosa (reserva para exército, expedições e obras).` }); // Etapa 71: era aviso 'media' permanente e inatingível
  const weak = services.filter(x => x.coverage < 35 && pop > 200).sort((a, b) => a.coverage - b.coverage)[0]; if (weak) alerts.push({ level: 'baixa', text: `${weak.name} está fraca (${weak.coverage}%): ${weak.why}.` });
  const dv = cap ? null : Depth().overview(kid, sid);
  if (dv) { if (dv.choice) alerts.unshift({ level: 'media', text: `Escolha pendente: ${dv.choice.title}.` }); if (dv.status.key === 'inquieta') alerts.unshift({ level: 'media', text: `A cidade está inquieta (lealdade ${dv.loyalty.value}): reveja o tributo, o governador e as petições.` }); if (dv.status.key === 'insubmissa') alerts.unshift({ level: 'alta', text: `A cidade se recusa a pagar tributo e pode se rebelar (lealdade ${dv.loyalty.value}).` }); if (dv.status.key === 'independente') alerts.unshift({ level: 'alta', text: 'A cidade declarou independência: reconquiste, compre de volta ou aceite a vassalagem.' }); if (dv.status.key === 'ocupada') alerts.unshift({ level: 'alta', text: `A cidade foi ocupada${dv.status.occupier ? ' por ' + dv.status.occupier : ''}: reconquiste ou pague o resgate.` }); }
  const decisions = db.prepare("SELECT * FROM city_decisions WHERE settlement_id = ? AND status != 'agendada' ORDER BY (status = 'pendente') DESC, id DESC LIMIT 10").all(sid).map(d => { const def = DECISIONS[d.kind]; return { id: d.id, icon: def.icon, title: def.title, text: def.text, status: d.status, daysLeft: Math.max(0, d.deadline_day - day), outcome: d.outcome, options: d.status === 'pendente' ? def.options.map(o => ({ key: o.key, label: o.label })) : [] }; });
  let governor = null, candidates = [];
  if (cs && cs.governor_id) { const g = db.prepare('SELECT id, name, role, icon, loyalty FROM characters WHERE id = ?').get(cs.governor_id); if (g) governor = { ...g, skill: Math.round(governorSkill(g.id) * 100) }; }
  candidates = db.prepare("SELECT id, name, role, icon, attributes_json FROM characters WHERE kingdom_id = ? AND status = 'ativo' AND role != 'Governante' AND id NOT IN (SELECT governor_id FROM city_state WHERE governor_id IS NOT NULL AND settlement_id != ?)").all(kid, sid).map(c => ({ id: c.id, name: c.name, role: c.role, icon: c.icon, skill: Math.round(governorSkill(c.id) * 100) })).sort((a, b) => b.skill - a.skill).slice(0, 15);
  const residents = db.prepare('SELECT c.id, c.name, c.role, c.icon FROM character_life l JOIN characters c ON c.id = l.character_id WHERE l.residence_id = ? AND c.status = \'ativo\'').all(sid);
  const log = db.prepare('SELECT * FROM city_log WHERE settlement_id = ? ORDER BY id DESC LIMIT 40').all(sid);
  const byCat = {}; for (const b of bl) byCat[b.category] = (byCat[b.category] || 0) + 1;
  const queueNow = cap ? 0 : db.prepare('SELECT COUNT(*) c FROM buildings WHERE settlement_id = ? AND days_remaining > 0').get(sid).c;
  const stance = cs ? (STANCES[cs.stance] || STANCES.normal) : null;
  const colonist = cap ? null : (() => { const k = db.prepare('SELECT total FROM population WHERE kingdom_id = ?').get(kid).total; const w = db.prepare('SELECT COALESCE(SUM(workers_assigned),0) s FROM buildings WHERE kingdom_id = ? AND settlement_id IS NULL').get(kid).s; return { capitalUnemployed: Math.max(0, k - w), maxSend: Math.floor(Math.max(0, k - w) / 2), maxRecall: unemployed }; })();
  return {
    id: s.id, name: s.name, isCapital: cap, type: s.type, terrain: t.terrain, level: lvl.level, levelName: lvl.name, levelIcon: lvl.icon, nextLevel: nextLvl ? { name: nextLvl.name, need: nextLvl.min, score: Math.round(sc * 10) / 10, pct: Math.round(clamp((sc - lvl.min) / (nextLvl.min - lvl.min), 0, 1) * 100) } : null,
    population: { total: pop, unemployed, capacity: housingCap, growthPerDay: cap ? null : Math.round((pop - (cs.last_pop || pop)) * 100) / 100, immigrants: cs ? cs.immigrants : 0, emigrants: cs ? cs.emigrants : 0 },
    stats: { happiness: Math.round(happiness), stability: Math.round(stability), security: Math.round(security), health: Math.round(health), prosperity: Math.round(prosperity) },
    happinessFactors: cs ? factors(cs, sv, s, services, housing, !(resources.food <= 0)) : [],
    services, resources, net, alerts, decisions, policy: cs ? { capitalTax: cap ? db.prepare('SELECT tax_rate FROM kingdoms WHERE id = ?').get(kid).tax_rate : null, taxRate: cs.tax_rate, tributePct: cs.tribute_pct, ration: cs.ration, stance: cs.stance, autoWorkers: !!cs.auto_workers, festivalLeft: Math.max(0, cs.festival_until - day), taxCollected: Math.round(cs.tax_collected), tributePaid: Math.round(cs.tribute_paid) } : null,
    policyOptions: { rations: Object.entries(RATIONS).map(([k, v]) => ({ key: Number(k), name: v.name })), stances: Object.entries(STANCES).map(([k, v]) => ({ key: k, name: v.name, desc: `segurança ${v.sec >= 0 ? '+' : ''}${v.sec}, felicidade ${v.hap >= 0 ? '+' : ''}${v.hap}` })) },
    governor, candidates, residents, log, buildingsByCategory: byCat, buildingsCount: bl.length, map: getMap(s, cs), trade: tradeView(kid, sid), queue: { used: queueNow, max: cap ? null : LEVELS[lvl.level - 1].queue }, colonists: colonist, day, depth: dv,
  };
}
const fmt = (n) => Math.round(n).toLocaleString('pt-BR');

function listSummary(kid) {
  const out = {};
  for (const s of db.prepare('SELECT id, is_capital FROM settlements WHERE kingdom_id = ?').all(kid)) {
    try { const o = getOverview(kid, s.id); out[s.id] = { depth: o.depth ? { status: o.depth.status.key, loyalty: o.depth.loyalty.value, vocation: o.depth.vocation.first, vocation2: o.depth.vocation.second, choice: !!o.depth.choice, garrison: o.depth.defense.garrison } : null, level: o.level, levelName: o.levelName, levelIcon: o.levelIcon, happiness: o.stats.happiness, prosperity: o.stats.prosperity, security: o.stats.security, growth: o.population.growthPerDay, capacity: o.population.capacity, unemployed: o.population.unemployed, foodNet: o.net.food === undefined ? null : Math.round(o.net.food * 10) / 10, goldNet: o.net.gold === undefined ? null : Math.round(o.net.gold * 10) / 10, alerts: o.alerts.filter(a => a.level !== 'baixa').length, topAlert: (o.alerts.find(a => a.level !== 'baixa') || {}).text || null, /* Etapa 73: o cartão só mostra como alarme os alertas de nível alto/médio; os informativos ('baixa') ficam no detalhe da cidade */ pendingDecisions: o.decisions.filter(d => d.status === 'pendente').length, governor: o.governor ? o.governor.name : null }; } catch (_e) { __kotDev(_e); /* noop */ }
  }
  return out;
}

// ------------------------------------------------------------------
// Acoes
// ------------------------------------------------------------------
function ownAny(kid, sid) { const s = db.prepare('SELECT * FROM settlements WHERE id = ? AND kingdom_id = ?').get(sid, kid); if (!s) throw new Error('Cidade não encontrada.'); return s; }
function own(kid, sid) { const s = db.prepare('SELECT * FROM settlements WHERE id = ? AND kingdom_id = ?').get(sid, kid); if (!s || s.is_capital) throw new Error('Cidade não encontrada (a capital usa as abas do reino).'); return s; }
function setPolicy(kid, sid, o) { Depth().assertControl(sid);
  const s = ownAny(kid, sid); const cs = ensureCity(sid);
  const ration = [0, 1, 2].includes(Number(o.ration)) ? Number(o.ration) : cs.ration, stance = STANCES[o.stance] ? o.stance : cs.stance;
  if (s.is_capital) {
    db.prepare('UPDATE city_state SET ration = ?, stance = ? WHERE settlement_id = ?').run(ration, stance, sid);
    logCity(sid, kingdomOfSettlement(sid).day, '⚖️', `Políticas da capital: ração ${RATIONS[ration].name.toLowerCase()}, postura ${STANCES[stance].name.toLowerCase()}.`);
    return { message: `⚖️ Políticas da capital atualizadas: ração ${RATIONS[ration].name.toLowerCase()}, postura ${STANCES[stance].name.toLowerCase()} (valem para o reino inteiro; o imposto fica na aba Economia).` };
  }
  const aw = o.autoWorkers === undefined ? cs.auto_workers : (o.autoWorkers ? 1 : 0);
  db.prepare('UPDATE city_state SET auto_workers = ? WHERE settlement_id = ?').run(aw, sid);
  const tax = clamp(Math.round(Number(o.taxRate)), 0, 30), tri = clamp(Math.round(Number(o.tributePct)), 0, 60);
  db.prepare('UPDATE city_state SET tax_rate = ?, tribute_pct = ?, ration = ?, stance = ? WHERE settlement_id = ?').run(isNaN(tax) ? cs.tax_rate : tax, isNaN(tri) ? cs.tribute_pct : tri, ration, stance, sid);
  logCity(sid, kingdomOfSettlement(sid).day, '⚖️', `Novas políticas: imposto ${tax}%, tributo ${tri}%, ração ${RATIONS[ration].name.toLowerCase()}, postura ${STANCES[stance].name.toLowerCase()}.`);
  return { message: `⚖️ Políticas de ${s.name} atualizadas: imposto ${tax}%, tributo à capital ${tri}%, ração ${RATIONS[ration].name.toLowerCase()}, postura ${STANCES[stance].name.toLowerCase()}.` };
}
function appointGovernor(kid, sid, cid) { Depth().assertControl(sid);
  const s = ownAny(kid, sid); const cs = ensureCity(sid); const day = kingdomOfSettlement(sid).day;
  if (!cid) { db.prepare('UPDATE city_state SET governor_id = NULL WHERE settlement_id = ?').run(sid); logCity(sid, day, '🏛️', 'O governador foi dispensado.'); return { message: `Governador de ${s.name} dispensado.` }; }
  const c = db.prepare("SELECT * FROM characters WHERE id = ? AND kingdom_id = ? AND status = 'ativo'").get(cid, kid); if (!c) throw new Error('Personagem indisponível.');
  if (c.role === 'Governante') throw new Error('O governante não pode governar uma cidade.');
  if (db.prepare('SELECT 1 FROM city_state WHERE governor_id = ? AND settlement_id != ?').get(cid, sid)) throw new Error('Este personagem já governa outra cidade.');
  db.prepare('UPDATE city_state SET governor_id = ? WHERE settlement_id = ?').run(cid, sid);
  try { require('./lifeEngine').ensureLife(cid); db.prepare('UPDATE character_life SET residence_id = ? WHERE character_id = ?').run(sid, cid); db.prepare('INSERT INTO character_history (character_id, day, icon, title) VALUES (?,?,?,?)').run(cid, day, '🏛️', `Foi nomead${c.sex === 'F' ? 'a' : 'o'} governador${c.sex === 'F' ? 'a' : ''} de ${s.name}.`); } catch (_e) { __kotDev(_e); /* noop */ }
  logCity(sid, day, '🏛️', `${c.name} foi nomeado governador (habilidade ${Math.round(governorSkill(cid) * 100)}%).`);
  return { message: `🏛️ ${c.name} agora governa ${s.name} (habilidade ${Math.round(governorSkill(cid) * 100)}%).` };
}
function holdFestival(kid, sid) { Depth().assertControl(sid);
  const s = ownAny(kid, sid); const cs = ensureCity(sid); const day = kingdomOfSettlement(sid).day;
  if (cs.festival_until > day) throw new Error('Já há um festival em andamento.');
  if (s.is_capital) {
    const g = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold;
    if (g < 200) throw new Error(`O festival da capital custa 💰 200 do tesouro do reino (faltam ${Math.ceil(200 - g)}).`);
    E().applyEffectToKingdom(kid, { gold: -200, happiness: 3 }); db.prepare('UPDATE city_state SET festival_until = ? WHERE settlement_id = ?').run(day + 10, sid);
    logCity(sid, day, '🎪', 'Grande festival na capital (10 dias).'); return { message: '🎪 Festival na capital: +felicidade em todo o reino por 10 dias.' };
  }
  const g = db.prepare('SELECT gold FROM settlement_resources WHERE settlement_id = ?').get(sid).gold;
  if (g < 80) throw new Error(`O festival custa 💰 80 do tesouro da cidade (tem ${Math.floor(g)}). Envie ouro da capital na aba Estoque.`);
  db.prepare('UPDATE settlement_resources SET gold = gold - 80 WHERE settlement_id = ?').run(sid);
  db.prepare('UPDATE city_state SET festival_until = ?, happiness = MIN(100, happiness + 6) WHERE settlement_id = ?').run(day + 10, sid);
  logCity(sid, day, '🎪', 'Um grande festival foi realizado (10 dias).'); return { message: `🎪 Festival em ${s.name}: +felicidade por 10 dias (consome mais comida).` };
}
function moveColonists(kid, sid, n, dir) { Depth().assertControl(sid);
  const s = own(kid, sid); const q = Math.round(Number(n) || 0); if (q < 1) throw new Error('Informe uma quantidade.');
  const cityPop = db.prepare('SELECT * FROM settlement_population WHERE settlement_id = ?').get(sid);
  const kp = db.prepare('SELECT * FROM population WHERE kingdom_id = ?').get(kid); const w = db.prepare('SELECT COALESCE(SUM(workers_assigned),0) s FROM buildings WHERE kingdom_id = ? AND settlement_id IS NULL').get(kid).s;
  const day = kingdomOfSettlement(sid).day;
  if (dir === 'toCity') {
    const max = Math.floor(Math.max(0, kp.total - w) / 2);
    if (q > max) throw new Error(`Só há ${max} desempregados que podem partir da capital (metade dos desempregados). Você pediu ${q}.`);
    db.transaction(() => { db.prepare('UPDATE population SET total = total - ?, unemployed = MAX(0, unemployed - ?) WHERE kingdom_id = ?').run(q, q, kid); db.prepare('UPDATE settlements SET population = population - ? WHERE kingdom_id = ? AND is_capital = 1').run(q, kid); db.prepare('UPDATE settlement_population SET total = total + ?, unemployed = unemployed + ? WHERE settlement_id = ?').run(q, q, sid); db.prepare('UPDATE settlements SET population = population + ? WHERE id = ?').run(q, sid); })();
    logCity(sid, day, '🧳', `${q} colonos chegaram da capital.`); return { message: `🧳 ${q} colonos partiram da capital para ${s.name}.` };
  }
  if (q > cityPop.unemployed) throw new Error(`${s.name} só tem ${cityPop.unemployed} desempregados que podem voltar.`);
  db.transaction(() => { db.prepare('UPDATE settlement_population SET total = MAX(20, total - ?), unemployed = MAX(0, unemployed - ?) WHERE settlement_id = ?').run(q, q, sid); db.prepare('UPDATE settlements SET population = MAX(20, population - ?) WHERE id = ?').run(q, sid); db.prepare('UPDATE population SET total = total + ?, unemployed = unemployed + ? WHERE kingdom_id = ?').run(q, q, kid); db.prepare('UPDATE settlements SET population = population + ? WHERE kingdom_id = ? AND is_capital = 1').run(q, kid); })();
  logCity(sid, day, '🧳', `${q} habitantes voltaram para a capital.`); return { message: `🧳 ${q} habitantes de ${s.name} voltaram para a capital.` };
}

const layoutFor = (sid) => { try { return layoutCached(sid); } catch (_e) { __kotDev(_e); return { mult: {}, delta: 0 }; } };
try { require('./cityContent').register({ DECISIONS, AUTO_EVENTS }); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') console.error('cityContent:', e && e.stack || e); }
module.exports = { governorSkill, ZONES, zoneOf, DECISIONS, AUTO_EVENTS, applyOutcome, routesForMap, recomputeLevel, minLevelFor, capitalLayoutMult, layoutFor, capitalModifiers, capitalRationMult, advanceKingdom, createRoute, routeAction, moveBuilding, pickLot, layoutEffects, starterPack, autoAssignWorkers, reallocateWorkers, LEVELS, ensureCity, maxQueue, housingBase, productivity, growthBonus, rationMult, taxIncome, afterTick, getOverview, listSummary, setPolicy, appointGovernor, holdFestival, moveColonists, resolveDecision };
