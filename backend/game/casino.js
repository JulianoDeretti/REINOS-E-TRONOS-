require('../database/dev');
// game/casino.js — Etapa 121: O CASSINO DO REINO. Só funciona com um Cassino Real ativo (construção). Guarda a mesa no servidor (com os segredos), cobra e paga em ouro e aplica os limites.
// Limites por nível do prédio: aposta máxima e LUCRO máximo por dia de jogo ("a casa só paga até o limite do dia"): sem isso o pôquer e o truco, que dependem de habilidade, virariam fábrica de ouro.
const db = require('../database/db'); const G = require('./casinoGames'); const Secrets = require('./secrets');
const KIT = require('./casino/index'); /* Etapa 133: 26 jogos novos contra IA (tabuleiro, cartas, dados) */
const NAMES = { bj: '21', rol: 'Roleta', pk: 'Pôquer', tr: 'Truco' }; for (const k of KIT.KEYS) NAMES[k] = KIT.GAMES[k].name;
const DIFFS = ['facil', 'normal', 'dificil', 'mestre'];
const MAXB = [0, 100, 200, 400, 800, 1500, 2500, 4000, 6000, 8500, 12000], GAIN = [0, 600, 1500, 3500, 8000, 16000, 28000, 45000, 70000, 100000, 150000]; /* níveis 1 a 10 do Cassino Real */
const limits = (lvl) => ({ min: 10, max: MAXB[lvl] || 0, dailyGain: GAIN[lvl] || 0 });
const day = (kid) => db.prepare('SELECT current_day d FROM kingdoms WHERE id = ?').get(kid).d;
const goldOf = (kid) => db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold;
const level = (kid) => (db.prepare("SELECT MAX(level) l FROM buildings WHERE kingdom_id = ? AND building_key = 'cassino' AND status = 'active' AND level >= 1").get(kid) || {}).l || 0;
const daily = (kid, d) => db.prepare('SELECT wagered, net, hands FROM casino_daily WHERE kingdom_id = ? AND day = ?').get(kid, d) || { wagered: 0, net: 0, hands: 0 };
const viewOf = (st) => (KIT.has(st.game) ? KIT.GAMES[st.game].view(st) : st.game === 'rol' ? G.rolView(st) : G.GAMES[st.game].view(st));
function needCasino(kid) { const l = level(kid); if (!l) throw new Error('Construa um Cassino Real (aba Construções, categoria Turismo) para jogar.'); return l; }
function summary(row) { const st = JSON.parse(row.state_json); return { id: row.id, game: row.game, name: NAMES[row.game], status: row.status, bet: row.bet, paid: row.paid, payout: row.payout, outcome: row.outcome, view: viewOf(st) }; }

function status(kid) {
  const l = level(kid), d = day(kid), lim = limits(l), t = daily(kid, d);
  const open = db.prepare("SELECT * FROM casino_games WHERE kingdom_id = ? AND status = 'open' ORDER BY id").all(kid).map(summary);
  const recent = db.prepare("SELECT id, game, bet, paid, payout, outcome, day FROM casino_games WHERE kingdom_id = ? AND status = 'done' ORDER BY id DESC LIMIT 8").all(kid).map((r) => ({ ...r, name: NAMES[r.game], net: (r.payout || 0) - (r.paid || 0) }));
  const all = db.prepare("SELECT COUNT(*) n, COALESCE(SUM(paid),0) w, COALESCE(SUM(payout),0) b FROM casino_games WHERE kingdom_id = ? AND status = 'done'").get(kid);
  return { built: l > 0, level: l, limits: lim, today: { day: d, wagered: t.wagered, net: t.net, hands: t.hands, gainLeft: Math.max(0, Math.floor(lim.dailyGain * (1 - (() => { try { return require('./underworld').casinoControl(kid); } catch (_e) { __kotDev(_e); return 0; } })() / 200)) - Math.max(0, t.net)) }, control: (() => { try { return require('./underworld').casinoControl(kid); } catch (_e) { __kotDev(_e); return 0; } })(), gold: Math.floor(goldOf(kid)), open, recent, totals: { games: all.n, wagered: all.w, net: all.b - all.w }, games: Object.entries(NAMES).map(([k, n]) => (KIT.has(k) ? { key: k, name: n, icon: KIT.GAMES[k].icon, family: KIT.GAMES[k].family, blurb: KIT.GAMES[k].blurb, rules: KIT.GAMES[k].rules, ai: true } : { key: k, name: n })), difficulties: DIFFS };
}

function debit(kid, n) { if (n <= 0) return; const r = db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ? AND gold >= ?').run(n, kid, n); if (!r.changes) throw new Error('Ouro insuficiente para essa jogada.'); }
const credit = (kid, n) => { if (n > 0) db.prepare('UPDATE resources SET gold = gold + ? WHERE kingdom_id = ?').run(n, kid); };

/* fecha a mesa: aplica o limite diário de lucro, paga e registra; devolve os segredos descobertos */
function settle(kid, id, st, lvl) {
  const d = day(kid), lim = limits(lvl), t = daily(kid, d); let payout = st.payout, capped = false; const gain = payout - st.paid;
  if (gain > 0) { const U = require('./underworld'), ctl = U.casinoControl(kid), room = Math.max(0, Math.floor(lim.dailyGain * (1 - ctl / 200)) - Math.max(0, t.net)); /* a casa dominada por uma facção paga menos prêmio */ if (gain > room) { payout = st.paid + room; capped = true; } }
  credit(kid, payout); st.payoutPaid = payout; st.capped = capped;
  try { if (payout < st.paid) require('./underworld').onCasinoLoss(kid, st.paid - payout); } catch (_e) { __kotDev(_e); /* o submundo nunca derruba a mesa */ }
  db.prepare('UPDATE casino_games SET status = ?, state_json = ?, paid = ?, payout = ?, outcome = ?, day = ? WHERE id = ?').run('done', JSON.stringify(st), st.paid, payout, st.outcome, d, id);
  db.prepare('INSERT INTO casino_daily (kingdom_id, day, wagered, net, hands) VALUES (?, ?, ?, ?, 1) ON CONFLICT(kingdom_id, day) DO UPDATE SET wagered = wagered + excluded.wagered, net = net + excluded.net, hands = hands + 1').run(kid, d, st.paid, payout - st.paid);
  const found = []; const claim = (sid) => { try { const r = Secrets.claim(kid, sid); if (r && r.ok) found.push({ id: sid, name: r.name, label: r.label }); } catch (_e) { __kotDev(_e); /* segredo nunca derruba a mesa */ } };
  claim('cassino_primeira'); const won = st.outcome === 'ganhou' || st.outcome === 'natural';
  if (st.game === 'bj' && st.outcome === 'natural') claim('cassino_21');
  if (st.game === 'rol' && st.lines.some((l) => l.type === 'numero' && Number(l.pick) === 0 && l.won)) claim('cassino_zero');
  if (st.game === 'tr' && won && st.zap) claim('cassino_zap'); if (st.game === 'tr' && won && st.sawDoze) claim('cassino_doze');
  if (st.game === 'pk' && won && st.showdown && st.showdown.pScore[0] >= 8) claim('cassino_royal');
  if (payout - st.paid >= 500) { try { require('./gameEngine').addNotification(kid, d, '🎰', 'success', `Cassino: você ganhou ${payout - st.paid} de ouro no ${NAMES[st.game]}.`); } catch (_e) { __kotDev(_e); /* sem notificação */ } }
  return { found, capped, payout, net: payout - st.paid };
}

function start(kid, gameKey, body = {}) {
  const lvl = needCasino(kid), lim = limits(lvl); if (!NAMES[gameKey]) throw new Error('Jogo desconhecido.');
  let bet = Math.floor(Number(body.bet)); let rolBets = null;
  if (gameKey === 'rol') { rolBets = G.rolValidate(body.bets); bet = rolBets.reduce((s, b) => s + b.amount, 0); for (const b of rolBets) if (b.amount < lim.min || b.amount > lim.max) throw new Error(`Cada aposta da roleta vai de ${lim.min} a ${lim.max} de ouro neste nível.`); }
  else if (!(bet >= lim.min && bet <= lim.max)) throw new Error(`A aposta vai de ${lim.min} a ${lim.max} de ouro (nível ${lvl} do cassino).`);
  if (gameKey !== 'rol' && db.prepare("SELECT 1 x FROM casino_games WHERE kingdom_id = ? AND game = ? AND status = 'open'").get(kid, gameKey)) throw new Error('Já existe uma mesa aberta deste jogo: termine-a primeiro.');
  let out;
  db.transaction(() => {
    debit(kid, bet); const st = gameKey === 'rol' ? G.rolSpin(rolBets) : KIT.has(gameKey) ? KIT.GAMES[gameKey].start(bet, null, DIFFS.includes(body.difficulty) ? body.difficulty : 'normal') : G.GAMES[gameKey].start(bet);
    const id = db.prepare('INSERT INTO casino_games (kingdom_id, game, status, state_json, bet, paid, day) VALUES (?, ?, ?, ?, ?, ?, ?)').run(kid, gameKey, 'open', JSON.stringify(st), bet, st.paid, day(kid)).lastInsertRowid;
    out = { id }; if (st.status === 'done') out.settle = settle(kid, id, st, lvl); else db.prepare('UPDATE casino_games SET state_json = ? WHERE id = ?').run(JSON.stringify(st), id);
    out.view = viewOf(st); out.game = gameKey;
  })();
  out.gold = Math.floor(goldOf(kid)); return out;
}

function act(kid, id, action = {}) {
  const lvl = needCasino(kid), row = db.prepare('SELECT * FROM casino_games WHERE id = ? AND kingdom_id = ?').get(id, kid); if (!row) throw new Error('Mesa não encontrada.'); if (row.status !== 'open') throw new Error('Esta mesa já foi encerrada.');
  const st = JSON.parse(row.state_json), eng = KIT.has(row.game) ? KIT.GAMES[row.game] : G.GAMES[row.game]; let extra = 0, out;
  db.transaction(() => {
    const gold = goldOf(kid); const pay = (n) => { if (extra + n > gold) throw new Error('Ouro insuficiente para essa jogada: dê check, cubra o que puder ou desista.'); extra += n; };
    eng.act(st, action, pay); if (extra) debit(kid, extra);
    out = { id, game: row.game }; if (st.status === 'done') out.settle = settle(kid, id, st, lvl); else db.prepare('UPDATE casino_games SET state_json = ?, paid = ? WHERE id = ?').run(JSON.stringify(st), st.paid, id);
    out.view = viewOf(st);
  })();
  out.gold = Math.floor(goldOf(kid)); return out;
}

function get(kid, id) { const row = db.prepare('SELECT * FROM casino_games WHERE id = ? AND kingdom_id = ?').get(id, kid); if (!row) throw new Error('Mesa não encontrada.'); return { ...summary(row), gold: Math.floor(goldOf(kid)) }; }
module.exports = { status, start, act, get, limits, level, NAMES };
