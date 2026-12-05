// game/casino/board.js — jogos de TABULEIRO de informação aberta (jogador x IA). A IA pensa de verdade: busca minimax com poda alfa-beta,
// profundidade e "erro humano" conforme a dificuldade. Define: { moves(s,p), play(s,m,p), end(s,p), score(s), again(s), depth[4], cells(s,st), cols, pick?(s,st) }
const K = require('./kit'); const { base, finish, say, Z, engine, rnd, ri, lvlOf } = K;
const other = (p) => 1 - p;
function search(def, s, p, d, a, b, box) { /* devolve valor do ponto de vista do JOGADOR (0 maximiza, 1 minimiza) */
  const e = def.end(s, p); if (e) return e === 'p' ? 100000 + d : e === 'a' ? -100000 - d : 0;
  if (d <= 0 || --box.n < 0) return def.score(s);
  let ms = def.moves(s, p); if (!ms.length) return search(def, s, other(p), d - 1, a, b, box);
  if (def.order) ms = def.order(ms, s, p);
  let best = p === 0 ? -Infinity : Infinity;
  for (const m of ms) { const s2 = def.play(s, m, p); const np = def.again && def.again(s2) ? p : other(p); const v = search(def, s2, np, d - 1, a, b, box); if (p === 0) { if (v > best) best = v; if (v > a) a = v; } else { if (v < best) best = v; if (v < b) b = v; } if (b <= a) break; }
  return best;
}
function aiMove(def, st) {
  const ms = def.moves(st.s, 1); if (ms.length < 2) return ms[0];
  if (def.pick) return def.pick(st.s, st, ms);
  const noise = [0.4, 0.12, 0.02, 0][st.lvl]; if (rnd(st) < noise) return ms[ri(st, ms.length)];
  const d = def.depth[st.lvl]; let best = null, bv = Infinity; const box = { n: 60000 };
  const list = def.order ? def.order(ms, st.s, 1) : ms;
  for (const m of list) { const s2 = def.play(st.s, m, 1); const np = def.again && def.again(s2) ? 1 : 0; let v = search(def, s2, np, d - 1, -Infinity, Infinity, box); v += (rnd(st) - 0.5) * 0.01; if (v < bv) { bv = v; best = m; } }
  return best;
}
function settleIf(def, st) { const e = def.end(st.s, st.turn); if (!e) return false; finish(st, e === 'p' ? 'win' : e === 'a' ? 'lose' : 'draw', def.why ? def.why(st.s, e) : ''); return true; }
function advance(def, st) { /* roda os turnos da IA / passes até ser a vez do jogador ou acabar */
  for (let g = 0; g < 400; g++) {
    if (settleIf(def, st)) return;
    const ms = def.moves(st.s, st.turn);
    if (!ms.length) { const om = def.moves(st.s, other(st.turn)); if (!om.length) { finish(st, def.final ? def.final(st.s) : 'draw', 'Ninguém mais pode jogar.'); return; } say(st, (st.turn === 0 ? 'Você' : 'A IA') + ' não tem jogada e passa a vez.'); st.turn = other(st.turn); continue; }
    if (st.turn === 0) return;
    const m = aiMove(def, st); const s2 = def.play(st.s, m, 1); st.s = s2; say(st, 'IA: ' + (def.name_m ? def.name_m(m, st.s) : m)); st.last = m; if (!(def.again && def.again(s2))) st.turn = 0;
  }
}
function board(def) {
  return engine({
    name: def.name, icon: def.icon, family: 'Tabuleiro', blurb: def.blurb, rules: def.rules,
    start(bet, seed, diff) { const st = base(def.key, bet, seed, diff, { turn: 0 }); st.s = def.init(st); st.turn = rnd(st) < 0.5 ? 0 : 1; say(st, st.turn === 0 ? 'Você começa.' : 'A IA começa.'); advance(def, st); return st; },
    legal: (st) => (st.turn === 0 ? (def.pmoves || def.moves)(st.s, 0).map((m) => ({ m })) : []),
    apply(st, a) { const s2 = def.play(st.s, a.m, 0); st.s = s2; st.last = a.m; if (!(def.again && def.again(s2))) st.turn = 1; advance(def, st); },
    view(st) { const mv = st.status === 'play' && st.turn === 0 ? def.moves(st.s, 0) : []; const g = def.cells(st.s, st, mv); return { zones: [].concat(g), moves: def.two ? mv : undefined, two: !!def.two, turn: st.turn, hint: def.hint || '' }; },
  });
}
module.exports = { board, other, search };
