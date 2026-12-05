// game/mineEngine.js — "Explorar a mina": a mina ABRE numa grade de rocha. O jogador clica nos blocos para escavar (energia limitada),
// as pistas (números) mostram o que há em volta, e as recompensas vão para o cofre do reino quando a escavação termina.
// O servidor é quem sabe o que há em cada bloco (a grade sai da semente da partida; blocos fechados nunca vão para o navegador).
const db = require('../database/db');
const X = require('./explorationEngine');
const C = require('./explorationCatalog');
const E = () => require('./gameEngine');

const COLS = 8, ROWS = 6, BASE_ENERGY = 16, COOLDOWN_DAYS = 20, BLAST_COST = 3;
const MINE_TYPES = ['mina_antiga', 'deposito', 'rare_resource'];
const RES_NAME = { iron: 'ferro', stone: 'pedra', coal: 'carvão', copper: 'cobre', silver: 'prata', crystals: 'cristais', marble: 'mármore', gold: 'ouro' };
const RES_ICON = { iron: '⛓️', stone: '🪨', coal: '⚫', copper: '🟠', silver: '⚪', crystals: '💎', marble: '⬜', gold: '🪙' };
const DEPOSIT_BY_TERRAIN = { montanha: ['iron', 'stone', 'coal', 'copper'], colina: ['stone', 'copper', 'silver'], vulcanica: ['iron', 'coal', 'crystals'], deserto: ['crystals', 'stone', 'silver'], tundra: ['iron', 'stone'], planicie: ['stone', 'copper'], floresta: ['iron'] };
const KINDS = {
  rock: { icon: '🪨', name: 'Rocha' }, ore: { icon: '⛏️', name: 'Minério' }, rich: { icon: '💠', name: 'Veio rico' }, gem: { icon: '💎', name: 'Gema' }, chest: { icon: '🧰', name: 'Baú antigo' },
  rare: { icon: '🔮', name: 'Recurso raro' }, ancient: { icon: '📜', name: 'Inscrição antiga' }, torch: { icon: '🔦', name: 'Tocha' }, bat: { icon: '🦇', name: 'Morcegos' }, collapse: { icon: '💥', name: 'Desabamento' },
};
const VALUABLE = new Set(['ore', 'rich', 'gem', 'chest', 'rare', 'ancient']), HAZARD = new Set(['bat', 'collapse']);

function ensureTables() {
  db.exec(`CREATE TABLE IF NOT EXISTS mine_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL, site_id INTEGER NOT NULL, seed INTEGER NOT NULL, day_start INTEGER NOT NULL, day_end INTEGER,
    status TEXT NOT NULL DEFAULT 'aberta', energy INTEGER NOT NULL, max_energy INTEGER NOT NULL, dug_json TEXT NOT NULL DEFAULT '[]', haul_json TEXT NOT NULL DEFAULT '{}',
    blast_used INTEGER NOT NULL DEFAULT 0, log_json TEXT NOT NULL DEFAULT '[]', cost INTEGER NOT NULL DEFAULT 0, paid_json TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_mine_runs_k ON mine_runs(kingdom_id, site_id);`);
}
const kingdomDay = (k) => db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(k).current_day;
const cheb = (a, b) => Math.max(Math.abs(a.row - b.row), Math.abs(a.col - b.col));
function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** A mina inicial garantida: todo reino começa conhecendo uma mina perto da capital (antes não havia nenhuma, e não dava para "explorar mina"). */
function ensureStarterMine(kingdomId) {
  ensureTables(); X.ensureInit(kingdomId);
  const has = db.prepare(`SELECT 1 FROM kingdom_sites ks JOIN world_sites s ON s.id = ks.site_id WHERE ks.kingdom_id = ? AND s.type IN ('mina_antiga','deposito')`).get(kingdomId);
  if (has) return null;
  const k = db.prepare('SELECT territory_id FROM kingdoms WHERE id = ?').get(kingdomId); const cap = k && X.tileById(k.territory_id); if (!cap) return null;
  const day = kingdomDay(kingdomId);
  const near = db.prepare(`SELECT s.*, t.row, t.col, t.terrain FROM world_sites s JOIN territories t ON t.id = s.territory_id WHERE s.type IN ('mina_antiga','deposito') AND t.row BETWEEN ? AND ? AND t.col BETWEEN ? AND ? AND t.owner_ai_kingdom_id IS NULL`).all(cap.row - 6, cap.row + 6, cap.col - 6, cap.col + 6)
    .sort((a, b) => cheb(a, cap) - cheb(b, cap))[0];
  let siteId;
  if (near) siteId = near.id;
  else {
    const cands = db.prepare(`SELECT id, row, col, terrain FROM territories WHERE row BETWEEN ? AND ? AND col BETWEEN ? AND ? AND terrain NOT IN ('oceano','costa') AND owner_ai_kingdom_id IS NULL AND owner_kingdom_id IS NULL`).all(cap.row - 5, cap.row + 5, cap.col - 5, cap.col + 5)
      .filter((t) => cheb(t, cap) >= 2 && !db.prepare('SELECT 1 FROM world_sites WHERE territory_id = ?').get(t.id));
    if (!cands.length) return null;
    const pref = cands.filter((t) => ['montanha', 'colina', 'vulcanica'].includes(t.terrain)); const pool = pref.length ? pref : cands; const t = pool[(kingdomId * 7 + cap.row) % pool.length];
    const list = DEPOSIT_BY_TERRAIN[t.terrain] || ['stone', 'iron']; const resource = list[(kingdomId + t.col) % list.length];
    siteId = db.prepare('INSERT INTO world_sites (territory_id, type, name, data_json) VALUES (?,?,?,?)').run(t.id, 'mina_antiga', 'Mina do Velho Anão', JSON.stringify({ danger: 1, resource, size: 2 })).lastInsertRowid;
  }
  const s = db.prepare('SELECT territory_id FROM world_sites WHERE id = ?').get(siteId);
  db.prepare('INSERT OR IGNORE INTO kingdom_sites (kingdom_id, site_id, status, day) VALUES (?,?,?,?)').run(kingdomId, siteId, 'avistado', day);
  X.raiseKnowledge(kingdomId, [{ id: s.territory_id }], 4);
  return siteId;
}

function siteInfo(kingdomId, siteId) {
  const s = db.prepare('SELECT s.*, ks.status ks_status FROM world_sites s JOIN kingdom_sites ks ON ks.site_id = s.id AND ks.kingdom_id = ? WHERE s.id = ?').get(kingdomId, siteId);
  if (!s || !MINE_TYPES.includes(s.type)) return null;
  const t = X.tileById(s.territory_id); const data = JSON.parse(s.data_json || '{}'); const lv = X.knowledgeLevel(kingdomId, s.territory_id);
  return { s, t, data, lv, revealed: s.ks_status !== 'avistado' || lv >= 3 };
}
function openCost(kingdomId, t) { const k = db.prepare('SELECT territory_id FROM kingdoms WHERE id = ?').get(kingdomId); const cap = X.tileById(k.territory_id); return Math.min(120, 25 + 4 * cheb(cap, t)); }

/** Gera a grade da escavação a partir da semente (determinística: o servidor recria o mesmo mapa a cada clique). */
function makeGrid(seed, data, terrain) {
  const r = mulberry(seed), ri = (a, b) => a + Math.floor(r() * (b - a + 1)); const size = data.size || 2, res = data.resource || 'stone';
  const n = COLS * ROWS, idx = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  const plan = [['rich', size >= 3 ? 2 : 1], ['chest', 2], ['gem', 3], ['ore', 8 + size * 2], ['torch', 3], ['bat', 3], ['collapse', 2 + (size >= 3 ? 1 : 0)], ['ancient', 1]];
  if (data.type === 'rare_resource' || r() < 0.55) plan.push(['rare', 1]);
  const cells = Array.from({ length: n }, () => ({ kind: 'rock' })); let p = 0;
  for (const [kind, cnt] of plan) for (let i = 0; i < cnt && p < n; i++, p++) {
    const c = cells[idx[p]]; c.kind = kind;
    if (kind === 'ore') { c.res = res; c.amount = Math.round(ri(12, 24) * (0.8 + 0.25 * size)); }
    if (kind === 'rich') { c.res = res; c.amount = Math.round(ri(55, 80) * (0.8 + 0.3 * size)); c.gold = ri(15, 30); }
    if (kind === 'gem') c.gold = ri(35, 70);
    if (kind === 'chest') { c.gold = ri(90, 150); if (r() < 0.35) c.rare = Object.keys(C.RARE_RESOURCES)[Math.floor(r() * Object.keys(C.RARE_RESOURCES).length)]; }
    if (kind === 'rare') c.rare = data.res && C.RARE_RESOURCES[data.res] ? data.res : Object.keys(C.RARE_RESOURCES)[Math.floor(r() * Object.keys(C.RARE_RESOURCES).length)];
    if (kind === 'ancient') c.knowledge = 10;
  }
  for (let i = 0; i < n; i++) { const x = i % COLS, y = Math.floor(i / COLS); let val = 0, haz = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue; const k = cells[ny * COLS + nx].kind; if (VALUABLE.has(k)) val++; if (HAZARD.has(k)) haz++; } cells[i].val = val; cells[i].haz = haz; }
  return cells;
}
const runGrid = (row, info) => makeGrid(row.seed, { ...info.data, type: info.s.type }, info.t.terrain);

function runView(row, info, extra) {
  const grid = runGrid(row, info); const dug = new Set(JSON.parse(row.dug_json)); const haul = JSON.parse(row.haul_json);
  const cells = grid.map((c, i) => dug.has(i) ? { x: i % COLS, y: Math.floor(i / COLS), dug: true, kind: c.kind, icon: KINDS[c.kind].icon, name: KINDS[c.kind].name, amount: c.amount || 0, res: c.res || null, gold: c.gold || 0, rare: c.rare || null, val: c.val, haz: c.haz } : { x: i % COLS, y: Math.floor(i / COLS), dug: false });
  const open = row.status === 'aberta';
  return { id: row.id, siteId: row.site_id, name: info.s.name, resource: info.data.resource || null, resourceName: RES_NAME[info.data.resource] || null, terrain: info.t.terrain, cols: COLS, rows: ROWS,
    energy: row.energy, maxEnergy: row.max_energy, status: row.status, cells, haul, blastLeft: row.blast_used ? 0 : 1, blastCost: BLAST_COST, log: JSON.parse(row.log_json).slice(-14), dugCount: dug.size,
    remainingValuables: open ? undefined : grid.filter((c, i) => VALUABLE.has(c.kind) && !dug.has(i)).length, ...(extra || {}) };
}

function listMines(kingdomId) {
  ensureStarterMine(kingdomId); const day = kingdomDay(kingdomId);
  const rows = db.prepare(`SELECT ks.site_id FROM kingdom_sites ks JOIN world_sites s ON s.id = ks.site_id WHERE ks.kingdom_id = ? AND s.type IN ('mina_antiga','deposito','rare_resource') ORDER BY ks.day DESC, s.id DESC`).all(kingdomId);
  const mines = [];
  for (const { site_id } of rows) {
    const info = siteInfo(kingdomId, site_id); if (!info || !info.revealed) continue;
    const open = db.prepare("SELECT id FROM mine_runs WHERE kingdom_id = ? AND site_id = ? AND status = 'aberta'").get(kingdomId, site_id);
    const last = db.prepare("SELECT day_end FROM mine_runs WHERE kingdom_id = ? AND site_id = ? AND status != 'aberta' ORDER BY id DESC LIMIT 1").get(kingdomId, site_id);
    const wait = last && last.day_end != null ? Math.max(0, COOLDOWN_DAYS - (day - last.day_end)) : 0;
    const rival = db.prepare('SELECT ai.name FROM ai_site_claims c JOIN ai_kingdoms ai ON ai.id = c.ai_id WHERE c.site_id = ?').get(site_id);
    const runs = db.prepare("SELECT COUNT(*) c FROM mine_runs WHERE kingdom_id = ? AND site_id = ? AND status != 'aberta'").get(kingdomId, site_id).c;
    mines.push({ siteId: site_id, name: info.s.name, type: info.s.type, icon: info.s.type === 'rare_resource' ? '🔮' : info.s.type === 'mina_antiga' ? '🕳️' : '⛏️', resource: info.data.resource || null, resourceName: RES_NAME[info.data.resource] || (info.data.res && C.RARE_RESOURCES[info.data.res] ? C.RARE_RESOURCES[info.data.res].name : null),
      resourceIcon: RES_ICON[info.data.resource] || '🔮', size: info.data.size || 2, terrain: info.t.terrain, row: info.t.row, col: info.t.col, territoryId: info.t.id, cost: openCost(kingdomId, info.t), openRunId: open ? open.id : null, waitDays: wait, runs, rival: rival ? rival.name : null, canOpen: !open && wait === 0 && !rival });
  }
  return { mines, maxEnergy: BASE_ENERGY, cooldownDays: COOLDOWN_DAYS, cols: COLS, rows: ROWS, gold: db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold };
}

function openMine(kingdomId, siteId) {
  ensureTables(); ensureStarterMine(kingdomId); const info = siteInfo(kingdomId, Number(siteId));
  if (!info) throw new Error('Esta mina não é conhecida pelo seu reino.'); if (!info.revealed) throw new Error('Você ainda não sabe o que há neste local: explore a região antes.');
  const day = kingdomDay(kingdomId); if (db.prepare("SELECT 1 FROM mine_runs WHERE kingdom_id = ? AND site_id = ? AND status = 'aberta'").get(kingdomId, info.s.id)) throw new Error('A escavação desta mina já está aberta — continue de onde parou.');
  const rival = db.prepare('SELECT ai.name FROM ai_site_claims c JOIN ai_kingdoms ai ON ai.id = c.ai_id WHERE c.site_id = ?').get(info.s.id); if (rival) throw new Error(`Esta mina foi reivindicada por ${rival.name}.`);
  const last = db.prepare("SELECT day_end FROM mine_runs WHERE kingdom_id = ? AND site_id = ? AND status != 'aberta' ORDER BY id DESC LIMIT 1").get(kingdomId, info.s.id);
  if (last && last.day_end != null && day - last.day_end < COOLDOWN_DAYS) throw new Error(`A mina ainda está se recompondo: volte em ${COOLDOWN_DAYS - (day - last.day_end)} dia(s).`);
  const cost = openCost(kingdomId, info.t); const res = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId); if (res.gold < cost) throw new Error(`Faltam ${cost - res.gold} de ouro para equipar os mineiros (${cost} 🪙).`);
  const seed = (Math.floor(Math.random() * 2 ** 31) ^ (info.s.id * 2654435761) ^ day) >>> 0;
  const id = db.transaction(() => { db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(cost, kingdomId); return db.prepare('INSERT INTO mine_runs (kingdom_id, site_id, seed, day_start, energy, max_energy, cost, log_json) VALUES (?,?,?,?,?,?,?,?)').run(kingdomId, info.s.id, seed, day, BASE_ENERGY, BASE_ENERGY, cost, JSON.stringify(['⛏️ Os mineiros acenderam as lanternas e abriram a entrada da mina.'])).lastInsertRowid; })();
  return { message: `A mina "${info.s.name}" foi aberta! (−${cost} 🪙)`, run: getRun(kingdomId, id) };
}
function loadRun(kingdomId, runId) { ensureTables(); const row = db.prepare('SELECT * FROM mine_runs WHERE id = ? AND kingdom_id = ?').get(Number(runId), kingdomId); if (!row) { const e = new Error('Escavação não encontrada.'); e.status = 404; throw e; } const info = siteInfo(kingdomId, row.site_id); if (!info) throw new Error('Mina desconhecida.'); return { row, info }; }
function getRun(kingdomId, runId) { const { row, info } = loadRun(kingdomId, runId); return runView(row, info); }

function addLine(log, t) { log.push(t); return log; }
function dig(kingdomId, runId, x, y, mode) {
  const { row, info } = loadRun(kingdomId, runId); if (row.status !== 'aberta') throw new Error('Esta escavação já terminou.');
  x = Math.floor(Number(x)); y = Math.floor(Number(y)); if (!(x >= 0 && x < COLS && y >= 0 && y < ROWS)) throw new Error('Bloco inválido.');
  const blast = mode === 'blast'; if (blast && row.blast_used) throw new Error('A pólvora desta escavação já foi usada.'); const cost = blast ? BLAST_COST : 1; if (row.energy < cost) throw new Error('Os mineiros estão sem energia.');
  const grid = runGrid(row, info), dug = new Set(JSON.parse(row.dug_json)), haul = JSON.parse(row.haul_json), log = JSON.parse(row.log_json);
  const targets = []; if (blast) { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < COLS && ny < ROWS && !dug.has(ny * COLS + nx)) targets.push(ny * COLS + nx); } } else { if (dug.has(y * COLS + x)) throw new Error('Este bloco já foi escavado.'); targets.push(y * COLS + x); }
  if (!targets.length) throw new Error('Não há nada para escavar aqui.');
  let energy = row.energy - cost; const events = [];
  for (const i of targets) {
    const c = grid[i]; dug.add(i); const ev = { x: i % COLS, y: Math.floor(i / COLS), kind: c.kind, icon: KINDS[c.kind].icon, text: '' };
    if (c.kind === 'ore' || c.kind === 'rich') { haul.res = haul.res || {}; haul.res[c.res] = (haul.res[c.res] || 0) + c.amount; ev.text = `+${c.amount} ${RES_NAME[c.res]}`; if (c.gold) { haul.gold = (haul.gold || 0) + c.gold; ev.text += ` e +${c.gold} 🪙`; } if (c.kind === 'rich') ev.text = '💠 Veio rico! ' + ev.text; }
    else if (c.kind === 'gem') { haul.gold = (haul.gold || 0) + c.gold; ev.text = `💎 Gema! +${c.gold} 🪙`; }
    else if (c.kind === 'chest') { haul.gold = (haul.gold || 0) + c.gold; ev.text = `🧰 Baú antigo! +${c.gold} 🪙`; if (c.rare) { haul.rare = haul.rare || {}; haul.rare[c.rare] = (haul.rare[c.rare] || 0) + 1; ev.text += ` e ${C.RARE_RESOURCES[c.rare].icon} ${C.RARE_RESOURCES[c.rare].name}`; } }
    else if (c.kind === 'rare') { haul.rare = haul.rare || {}; haul.rare[c.rare] = (haul.rare[c.rare] || 0) + 1; ev.text = `🔮 Recurso raro: ${C.RARE_RESOURCES[c.rare].icon} ${C.RARE_RESOURCES[c.rare].name}!`; }
    else if (c.kind === 'ancient') { haul.knowledge = (haul.knowledge || 0) + c.knowledge; ev.text = `📜 Inscrição antiga: +${c.knowledge} conhecimento`; }
    else if (c.kind === 'torch') { energy += 3; ev.text = '🔦 Tocha esquecida: +3 de energia'; }
    else if (c.kind === 'bat') { energy -= 2; ev.text = '🦇 Morcegos! Os mineiros perdem 2 de energia'; }
    else if (c.kind === 'collapse') { energy -= 3; ev.text = '💥 Desabamento! Os mineiros perdem 3 de energia'; }
    else ev.text = '🪨 Só rocha.';
    events.push(ev); log.push(ev.text);
  }
  energy = Math.max(0, Math.min(row.max_energy + 3, energy));
  const left = grid.filter((c, i) => VALUABLE.has(c.kind) && !dug.has(i)).length;
  db.prepare('UPDATE mine_runs SET energy = ?, dug_json = ?, haul_json = ?, log_json = ?, blast_used = blast_used + ? WHERE id = ?').run(energy, JSON.stringify([...dug]), JSON.stringify(haul), JSON.stringify(log.slice(-40)), blast ? 1 : 0, row.id);
  let payout = null; if (energy <= 0 || left === 0) payout = finish(kingdomId, row.id, left === 0 ? 'Toda a riqueza da mina foi encontrada!' : 'Os mineiros ficaram sem energia e saíram da mina.');
  const fresh = db.prepare('SELECT * FROM mine_runs WHERE id = ?').get(row.id);
  return { events, run: runView(fresh, info, payout ? { payout } : {}), payout };
}
function leave(kingdomId, runId) { const { row } = loadRun(kingdomId, runId); if (row.status !== 'aberta') throw new Error('Esta escavação já terminou.'); const payout = finish(kingdomId, row.id, 'Você decidiu encerrar a escavação.'); const { row: r2, info } = loadRun(kingdomId, runId); return { run: runView(r2, info, { payout }), payout }; }

function finish(kingdomId, runId, why) {
  const row = db.prepare('SELECT * FROM mine_runs WHERE id = ? AND kingdom_id = ?').get(runId, kingdomId); if (!row || row.status !== 'aberta') return null;
  const info = siteInfo(kingdomId, row.site_id); const haul = JSON.parse(row.haul_json); const day = kingdomDay(kingdomId); const eff = {};
  if (haul.gold) eff.gold = haul.gold; for (const [r, n] of Object.entries(haul.res || {})) eff[r] = (eff[r] || 0) + n;
  if (Object.keys(eff).length) E().applyEffectToKingdom(kingdomId, eff);
  for (const [k, n] of Object.entries(haul.rare || {})) db.prepare('INSERT INTO rare_resources (kingdom_id, res_key, quantity) VALUES (?,?,?) ON CONFLICT(kingdom_id, res_key) DO UPDATE SET quantity = quantity + ?').run(kingdomId, k, n, n);
  if (haul.knowledge) db.prepare('UPDATE tech_state SET knowledge = knowledge + ? WHERE kingdom_id = ?').run(haul.knowledge, kingdomId);
  const dugN = JSON.parse(row.dug_json).length; const bonus = dugN >= 20 ? 1 : 0;
  db.prepare("UPDATE mine_runs SET status = 'encerrada', day_end = ?, paid_json = ? WHERE id = ?").run(day, JSON.stringify(haul), runId);
  if (info && db.prepare("SELECT status FROM kingdom_sites WHERE kingdom_id = ? AND site_id = ?").get(kingdomId, row.site_id).status !== 'investigado') {
    db.prepare("UPDATE kingdom_sites SET status = 'investigado', day = ? WHERE kingdom_id = ? AND site_id = ?").run(day, kingdomId, row.site_id);
    db.prepare('UPDATE exploration_state SET sites_investigated = sites_investigated + 1 WHERE kingdom_id = ?').run(kingdomId);
  }
  if (bonus) db.prepare('UPDATE exploration_state SET prestige = prestige + 0.5 WHERE kingdom_id = ?').run(kingdomId);
  const parts = []; if (haul.gold) parts.push(`+${haul.gold} 🪙`); for (const [r, n] of Object.entries(haul.res || {})) parts.push(`+${n} ${RES_NAME[r]}`); for (const [k, n] of Object.entries(haul.rare || {})) parts.push(`${n}x ${C.RARE_RESOURCES[k].name}`); if (haul.knowledge) parts.push(`+${haul.knowledge} conhecimento`);
  db.prepare('INSERT INTO history_events (kingdom_id, year, icon, title, category) VALUES (?,?,?,?,?)').run(kingdomId, E().getYear(day), '⛏️', `Escavação em "${info ? info.s.name : 'mina'}": ${parts.join(', ') || 'nada de valor'}.`, 'exploracao');
  return { why, haul, summary: parts.join(' · ') || 'Nada de valor desta vez.', dug: dugN, cooldownDays: COOLDOWN_DAYS };
}

module.exports = { ensureStarterMine, listMines, openMine, getRun, dig, leave, makeGrid, COLS, ROWS, BASE_ENERGY, COOLDOWN_DAYS, BLAST_COST, KINDS };
