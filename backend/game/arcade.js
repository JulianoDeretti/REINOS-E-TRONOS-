// game/arcade.js — Etapa 133 (Fase 3): ARCADE DO REINO. Minigames de ação (tiro, luta, nave) jogados no navegador e CONFERIDOS aqui:
// o servidor dá a semente, o navegador manda o registro das teclas e o servidor refaz a partida inteira (simulação determinística) antes de pagar.
// Assim ninguém inventa pontuação; ainda é possível usar robô, então a recompensa em ouro tem teto por dia e repetir fase vale bem menos.
const crypto = require('node:crypto'); const path = require('node:path'); const db = require('../database/db');
const A = require(path.join(__dirname, '..', '..', 'frontend', 'js', 'arcade', 'core.js'));
for (const f of ['muralha', 'arena', 'corvos', 'guardioes', 'corrida', 'masmorra', 'briga', 'naval', 'furtivo', 'cripta']) require(path.join(__dirname, '..', '..', 'frontend', 'js', 'arcade', f + '.js'));
db.exec(`CREATE TABLE IF NOT EXISTS arcade_runs (id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, game TEXT NOT NULL, level INTEGER NOT NULL, diff TEXT NOT NULL, seed INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'open', day INTEGER, result_json TEXT);
CREATE INDEX IF NOT EXISTS idx_arcade_runs_k ON arcade_runs (kingdom_id, game, status);
CREATE TABLE IF NOT EXISTS arcade_progress (kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, game TEXT NOT NULL, level INTEGER NOT NULL, stars INTEGER NOT NULL DEFAULT 0, best_score INTEGER NOT NULL DEFAULT 0, clears INTEGER NOT NULL DEFAULT 0, best_diff INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (kingdom_id, game, level));
CREATE TABLE IF NOT EXISTS arcade_daily (kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, day INTEGER NOT NULL, gold INTEGER NOT NULL DEFAULT 0, fx INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (kingdom_id, day));`);
const DAILY_CAP = 1500, DM = { facil: 0.7, normal: 1, dificil: 1.4 }, SM = [0, 1, 1.25, 1.5]; const GAMES = ['muralha', 'arena', 'corvos', 'guardioes', 'corrida', 'masmorra', 'briga', 'naval', 'furtivo', 'cripta'];
const dayOf = (kid) => db.prepare('SELECT current_day d FROM kingdoms WHERE id = ?').get(kid).d;
const prog = (kid, g) => db.prepare('SELECT level, stars, best_score, clears, best_diff FROM arcade_progress WHERE kingdom_id = ? AND game = ?').all(kid, g);
const daily = (kid, d) => db.prepare('SELECT gold, fx FROM arcade_daily WHERE kingdom_id = ? AND day = ?').get(kid, d) || { gold: 0, fx: 0 };
function status(kid) {
  const d = dayOf(kid), t = daily(kid, d);
  return { today: { day: d, gold: t.gold, cap: DAILY_CAP }, difficulties: A.DIFFS, games: GAMES.map((id) => { const g = A.games[id], pr = prog(kid, id); const cleared = new Set(pr.filter((p) => p.clears > 0).map((p) => p.level)); return { id, name: g.name, icon: g.icon, genre: g.genre, blurb: g.blurb, controls: g.controls, objective: g.objective, stars: g.stars, W: g.W, H: g.H, totalStars: pr.reduce((s, p) => s + p.stars, 0), maxStars: g.LEVELS.length * 3, levels: g.LEVELS.map((lv, i) => { const p = pr.find((x) => x.level === i + 1); return { n: i + 1, name: lv.name, desc: lv.desc, reward: lv.reward, unlocked: i === 0 || cleared.has(i), stars: p ? p.stars : 0, best: p ? p.best_score : 0, clears: p ? p.clears : 0 }; }) }; }) };
}
function start(kid, body = {}) {
  const g = A.games[body.game]; if (!g || !GAMES.includes(body.game)) throw new Error('Jogo desconhecido.'); const level = Math.floor(Number(body.level)); if (!(level >= 1 && level <= g.LEVELS.length)) throw new Error('Fase inexistente.'); const diff = A.DIFFS.includes(body.diff) ? body.diff : 'normal';
  if (level > 1 && !db.prepare('SELECT 1 x FROM arcade_progress WHERE kingdom_id = ? AND game = ? AND level = ? AND clears > 0').get(kid, body.game, level - 1)) throw new Error('Vença a fase anterior para liberar esta.');
  db.prepare("UPDATE arcade_runs SET status = 'abandoned' WHERE kingdom_id = ? AND game = ? AND status = 'open'").run(kid, body.game);
  const seed = crypto.randomInt(1, 2 ** 31 - 1); const id = db.prepare('INSERT INTO arcade_runs (kingdom_id, game, level, diff, seed, day) VALUES (?, ?, ?, ?, ?, ?)').run(kid, body.game, level, diff, seed, dayOf(kid)).lastInsertRowid;
  return { runId: id, seed, game: body.game, level, diff, maxTicks: g.maxTicks };
}
function validLog(log) { if (!Array.isArray(log) || log.length > 12000) return false; let last = -1; for (const e of log) { if (!Array.isArray(e) || e.length < 2 || e.length > 3) return false; const [t, m, a] = e; if (!Number.isInteger(t) || t < 0 || t < last || !Number.isInteger(m) || m < 0 || m > 255 || (a !== undefined && (!Number.isInteger(a) || a < 0 || a > 31))) return false; last = t; } return true; }
function finish(kid, body = {}) {
  const row = db.prepare('SELECT * FROM arcade_runs WHERE id = ? AND kingdom_id = ?').get(Number(body.runId), kid); if (!row) throw new Error('Partida não encontrada.'); if (row.status !== 'open') throw new Error('Esta partida já foi encerrada.');
  if (!validLog(body.log)) throw new Error('Registro de jogadas inválido.');
  const g = A.games[row.game]; const res = A.replay(row.game, row.level, row.diff, row.seed, body.log, g.maxTicks); let out = { win: !!res.win, score: res.score | 0, stars: res.stars | 0, why: res.why || (res.timeout ? 'O tempo acabou.' : ''), stats: res.stats || {}, ticks: res.ticks };
  const reward = { gold: 0, first: false, capped: false, happiness: 0 };
  db.transaction(() => {
    db.prepare("UPDATE arcade_runs SET status = 'done', result_json = ? WHERE id = ?").run(JSON.stringify(out), row.id);
    if (!out.win) return;
    const p = db.prepare('SELECT * FROM arcade_progress WHERE kingdom_id = ? AND game = ? AND level = ?').get(kid, row.game, row.level); const first = !p || p.clears === 0; const di = A.DIFFS.indexOf(row.diff);
    const base = g.LEVELS[row.level - 1].reward * DM[row.diff] * SM[out.stars]; let gold = Math.round(first ? base * 3 : base * 0.35); reward.first = first;
    if (!p) db.prepare('INSERT INTO arcade_progress (kingdom_id, game, level, stars, best_score, clears, best_diff) VALUES (?, ?, ?, ?, ?, 1, ?)').run(kid, row.game, row.level, out.stars, out.score, di);
    else db.prepare('UPDATE arcade_progress SET stars = MAX(stars, ?), best_score = MAX(best_score, ?), clears = clears + 1, best_diff = MAX(best_diff, ?) WHERE kingdom_id = ? AND game = ? AND level = ?').run(out.stars, out.score, di, kid, row.game, row.level);
    const d = dayOf(kid), t = daily(kid, d), room = Math.max(0, DAILY_CAP - t.gold); if (gold > room) { gold = room; reward.capped = true; } reward.gold = gold;
    if (gold > 0) { db.prepare('UPDATE resources SET gold = gold + ? WHERE kingdom_id = ?').run(gold, kid); db.prepare('INSERT INTO arcade_daily (kingdom_id, day, gold, fx) VALUES (?, ?, ?, 0) ON CONFLICT(kingdom_id, day) DO UPDATE SET gold = gold + excluded.gold').run(kid, d, gold); }
    /* o mundo reage: a primeira vitória do dia anima o povo (soldados mais orgulhosos, arena e voos viram assunto) */
    if (gold > 0 && !t.fx) { db.prepare('UPDATE kingdoms SET happiness = MIN(100, happiness + 1), stability = MIN(100, stability + ?) WHERE id = ?').run(row.game === 'muralha' ? 1 : 0, kid); db.prepare('UPDATE arcade_daily SET fx = 1 WHERE kingdom_id = ? AND day = ?').run(kid, d); reward.happiness = 1; }
  })();
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold;
  return { ok: true, result: out, reward, gold: Math.floor(gold), seed: row.seed, status: status(kid) };
}
module.exports = { status, start, finish, DAILY_CAP, GAMES, A };
