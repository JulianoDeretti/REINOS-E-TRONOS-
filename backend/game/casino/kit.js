// game/casino/kit.js — Etapa 133: base comum dos 26 NOVOS jogos do cassino (todos contra uma IA).
// Cada jogo define { name, icon, family, blurb, rules, start, legal, apply, view }. Este arquivo cuida do resto:
//  - sorteio auditável (semente com hash antes e semente aberta depois), dificuldade (4 níveis) e pagamento;
//  - validação: a jogada do jogador TEM de ser uma das jogadas legais (ninguém burla regra pelo navegador);
//  - formato único de tela (zonas de cartas/grade/botões) para o navegador desenhar qualquer jogo.
const C = require('../casinoGames');
const DIFFS = ['facil', 'normal', 'dificil', 'mestre']; const DIFF_LABEL = { facil: 'Fácil', normal: 'Normal', dificil: 'Difícil', mestre: 'Mestre' };
const MULT = [1.7, 2, 2.2, 2.5]; /* retorno TOTAL (aposta incluída) ao vencer; empate devolve a aposta */
const lvlOf = (d) => Math.max(0, DIFFS.indexOf(d)); const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const rnd = (st) => C.rngOf(st.seed + ':' + (st.n = (st.n || 0) + 1))(); const ri = (st, n) => Math.floor(rnd(st) * n); const pick = (st, a) => a[ri(st, a.length)];
const shuf = (st, a) => C.shuffle(a, () => rnd(st)); const clone = C.clone;
function base(game, bet, seed, diff, extra) { const d = DIFFS.includes(diff) ? diff : 'normal'; const s = seed || C.newSeed(); return { game, seed: s, commit: C.commit(s), bet, paid: bet, diff: d, lvl: lvlOf(d), status: 'play', outcome: null, payout: 0, n: 0, log: [], ...extra }; }
function finish(st, res, why) { st.status = 'done'; st.why = why || ''; if (res === 'win') { st.outcome = 'ganhou'; st.payout = Math.floor(st.paid * MULT[st.lvl]); } else if (res === 'draw') { st.outcome = 'empate'; st.payout = st.paid; } else { st.outcome = 'perdeu'; st.payout = 0; } return st; }
const say = (st, t) => { st.log.push(t); if (st.log.length > 14) st.log.shift(); };
// ---- peças de tela
const Z = {
  cards: (label, items, o = {}) => ({ kind: 'cards', label, items, ...o }), grid: (label, cols, cells, o = {}) => ({ kind: 'grid', label, cols, cells, ...o }),
  btns: (label, items) => ({ kind: 'btns', label, items }),
  pick: (label, items, o = {}) => ({ kind: 'pick', label, items, ...o }), slots: (label, n, options, o = {}) => ({ kind: 'slots', label, n, options, ...o }), text: (label, lines) => ({ kind: 'text', label, lines }),
};
const SUITS = ['O', 'C', 'E', 'P']; const SUIT_SYM = { O: '♦', C: '♥', E: '♠', P: '♣' }; const RED = { O: 1, C: 1 };
const cardItem = (c, act, cls) => { if (!c) return { t: '🂠', cls: 'back' }; const r = c[0] === 'T' ? '10' : c[0]; return { t: r + SUIT_SYM[c[1]], cls: (RED[c[1]] ? 'r' : 'k') + (cls ? ' ' + cls : ''), act: act || null }; };
const back = () => ({ t: '🂠', cls: 'back' });
function engine(def) {
  return {
    name: def.name, icon: def.icon, family: def.family, blurb: def.blurb, rules: def.rules, kit: true,
    start: (bet, seed, diff) => { const st = def.start(bet, seed, diff); return st; },
    act: (st, action) => { if (st.status !== 'play') throw new Error('Esta partida já acabou.'); const ok = def.valid ? def.valid(st, action) : def.legal(st).some((a) => same(a, action)); if (!ok) throw new Error('Jogada inválida neste momento.'); def.apply(st, action); return st; },
    legal: (st) => (st.status === 'play' ? def.legal(st) : []),
    view: (st) => { const done = st.status === 'done'; return { game: st.game, kit: true, status: st.status, bet: st.bet, paid: st.paid, commit: st.commit, seed: done ? st.seed : undefined, diff: st.diff, diffLabel: DIFF_LABEL[st.diff], mult: MULT[st.lvl], outcome: st.outcome, payout: done ? st.payout : undefined, why: done ? st.why : undefined, log: st.log.slice(-8), title: def.name, icon: def.icon, rules: def.rules, ...def.view(st) }; },
  };
}
module.exports = { DIFFS, DIFF_LABEL, MULT, lvlOf, same, rnd, ri, pick, shuf, clone, base, finish, say, Z, SUITS, SUIT_SYM, cardItem, back, engine, C };
