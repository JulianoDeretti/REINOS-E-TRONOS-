require('../database/dev');
// game/minigameEngine.js — Etapa 42: o servidor guarda o estado dos minijogos (com os segredos) e valida cada jogada.
// O desempenho (mestre / bom / fraco) escolhe o EFEITO da opção "🎮 Jogar" do evento; o custo de entrada já está nos efeitos de cada nível.
const db = require('../database/db');
const Core = require('../../frontend/js/minigamesCore.js');
const kDay = (kid) => db.prepare('SELECT current_day d FROM kingdoms WHERE id = ?').get(kid).d;
const jget = (s) => { try { return JSON.parse(s); } catch (_e) { __kotDev(_e); return null; } };
const TIER_LABEL = { mestre: '🏆 mestre', bom: '👍 bom', fraco: '😅 fraco' };

function eventDefOf(kid, eventId) {
  const { getEventDef } = require('./eventsCatalog'); const row = db.prepare('SELECT * FROM kingdom_events WHERE id = ? AND kingdom_id = ?').get(eventId, kid); if (!row) throw new Error('Evento não encontrado.'); if (row.status !== 'pending') throw new Error('Este evento já foi encerrado.');
  const def = getEventDef(row.event_key); const opt = def && (def.options || []).find(o => o.minigame); if (!opt) throw new Error('Este evento não tem minijogo.'); return { row, def, opt };
}
const publicRun = (run, opt) => { const st = jget(run.state_json); const res = Core.result(st); return { game: run.game, info: Core.GAMES[run.game] && { name: Core.GAMES[run.game].name, icon: Core.GAMES[run.game].icon, intro: Core.GAMES[run.game].intro, tiers: Core.GAMES[run.game].tiers }, view: Core.view(st), status: run.status, result: res.done ? { score: res.score, tier: res.tier, detail: res.detail, reward: opt && opt.minigame.tiers[res.tier] ? { tier: res.tier, text: opt.minigame.tiers[res.tier].outcome } : null } : null }; };
function start(kid, eventId) {
  const { row, def, opt } = eventDefOf(kid, eventId); let run = db.prepare('SELECT * FROM mini_runs WHERE event_id = ?').get(eventId);
  if (!run) { const seed = `${kid}:${eventId}:${def.key}`; const st = Core.init(opt.minigame.game, seed); db.prepare('INSERT INTO mini_runs (event_id, kingdom_id, game, state_json, status, created_day) VALUES (?, ?, ?, ?, ?, ?)').run(eventId, kid, opt.minigame.game, JSON.stringify(st), 'jogando', row.day); run = db.prepare('SELECT * FROM mini_runs WHERE event_id = ?').get(eventId); }
  return publicRun(run, opt);
}
function act(kid, eventId, action) {
  const { opt } = eventDefOf(kid, eventId); const run = db.prepare('SELECT * FROM mini_runs WHERE event_id = ? AND kingdom_id = ?').get(eventId, kid); if (!run) throw new Error('Comece o minijogo primeiro.'); if (run.status === 'concluido') throw new Error('Este minijogo já terminou: escolha "Jogar" no evento para receber o prêmio.');
  const r = Core.act(jget(run.state_json), action); if (r.error) throw new Error(r.error); const res = Core.result(r.state);
  db.prepare('UPDATE mini_runs SET state_json = ?, status = ?, score = ?, tier = ? WHERE event_id = ?').run(JSON.stringify(r.state), res.done ? 'concluido' : 'jogando', res.done ? res.score : null, res.done ? res.tier : null, eventId);
  return { ...publicRun(db.prepare('SELECT * FROM mini_runs WHERE event_id = ?').get(eventId), opt), feedback: r.feedback };
}
// chamado pelo gameEngine.resolveEvent quando a opção escolhida tem minijogo: devolve { effect, outcome } do nível alcançado
function resolveOption(kid, eventId, option) {
  const run = db.prepare('SELECT * FROM mini_runs WHERE event_id = ? AND kingdom_id = ?').get(eventId, kid); if (!run || run.status !== 'concluido') throw new Error('Jogue o minijogo até o fim antes de escolher esta opção.');
  const tier = run.tier || 'fraco'; const t = option.minigame.tiers[tier]; const day = kDay(kid);
  db.prepare("INSERT INTO mini_records (kingdom_id, game, plays, best, masters, last_day) VALUES (?, ?, 1, ?, ?, ?) ON CONFLICT(kingdom_id, game) DO UPDATE SET plays = plays + 1, best = MAX(best, excluded.best), masters = masters + excluded.masters, last_day = excluded.last_day").run(kid, run.game, run.score || 0, tier === 'mestre' ? 1 : 0, day);
  return { effect: t.effect, outcome: `${t.outcome} (Desempenho ${TIER_LABEL[tier]}: ${Math.round((run.score || 0) * 100)}%.)`, tier };
}
function records(kid) { const rows = db.prepare('SELECT * FROM mini_records WHERE kingdom_id = ?').all(kid); return Core.list().map(g => { const r = rows.find(x => x.game === g.key); return { game: g.key, name: g.name, icon: g.icon, intro: g.intro, plays: r ? r.plays : 0, best: r ? Math.round(r.best * 100) : 0, masters: r ? r.masters : 0 }; }); }
module.exports = { start, act, resolveOption, records, TIER_LABEL };
