// game/casinoGames.js — Etapa 121: REGRAS DOS JOGOS DO CASSINO (puras, sem banco): 21, roleta, pôquer (Texas hold'em limitado, 1 contra o crupiê) e truco paulista (1 contra 1, até 12 pontos).
// Todo sorteio sai de UMA semente do servidor (embaralhamento Fisher-Yates com mulberry32); o jogador vê o hash da semente (sha256) ANTES de jogar e a semente inteira DEPOIS, então pode conferir que a mesa não foi trocada.
// As funções recebem e devolvem o estado completo (com segredos); view*() é o que o jogador pode ver. Ouro, limites e prêmios ficam em game/casino.js.
const crypto = require('crypto');
const mulberry32 = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const seedNum = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const rngOf = (seed) => mulberry32(seedNum(seed));
const newSeed = () => process.env.KOT_CASINO_SEED || crypto.randomBytes(12).toString('hex');
const commit = (seed) => crypto.createHash('sha256').update(String(seed)).digest('hex');
const shuffle = (list, r) => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const SUITS = ['O', 'C', 'E', 'P']; /* ouros, copas, espadas, paus */
const clone = (o) => JSON.parse(JSON.stringify(o));

// ============================================================ 21 (blackjack)
const BJ_RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K'];
const bjDeck = (seed) => { const d = []; for (let k = 0; k < 4; k++) for (const s of SUITS) for (const r of BJ_RANKS) d.push(r + s); return shuffle(d, rngOf(seed + ':bj')); }; /* 4 baralhos de 52 */
function bjTotal(cards) { let t = 0, ases = 0; for (const c of cards) { const r = c[0]; if (r === 'A') { ases++; t += 11; } else if ('TJQK'.includes(r)) t += 10; else t += Number(r); } while (t > 21 && ases > 0) { t -= 10; ases--; } return { total: t, soft: ases > 0 }; }
const bjNatural = (c) => c.length === 2 && bjTotal(c).total === 21;
function bjStart(bet, seed = newSeed()) {
  const deck = bjDeck(seed), st = { game: 'bj', seed, commit: commit(seed), bet, paid: bet, deck, player: [deck.pop(), deck.pop()], dealer: [], status: 'play', outcome: null, payout: 0, log: [] }; st.dealer = [deck.pop(), deck.pop()];
  if (bjNatural(st.player) || bjNatural(st.dealer)) bjFinish(st); return st;
}
function bjFinish(st) {
  const p = bjTotal(st.player).total, pn = bjNatural(st.player), dn = bjNatural(st.dealer);
  if (!(pn || dn) && p <= 21) { while (bjTotal(st.dealer).total < 17) st.dealer.push(st.deck.pop()); } /* a banca para em 17 (inclusive 17 "soft") */
  const d = bjTotal(st.dealer).total; st.status = 'done';
  if (pn && !dn) { st.outcome = 'natural'; st.payout = Math.floor(st.paid * 2.5); } else if (dn && !pn) { st.outcome = 'perdeu'; st.payout = 0; } else if (pn && dn) { st.outcome = 'empate'; st.payout = st.paid; }
  else if (p > 21) { st.outcome = 'estourou'; st.payout = 0; } else if (d > 21 || p > d) { st.outcome = 'ganhou'; st.payout = st.paid * 2; } else if (p === d) { st.outcome = 'empate'; st.payout = st.paid; } else { st.outcome = 'perdeu'; st.payout = 0; }
  return st;
}
/* ações: hit | stand | double (só com 2 cartas; dobra a aposta, recebe UMA carta e para) */
function bjAct(st, a, extraPay) {
  if (st.status !== 'play') throw new Error('Esta mão já acabou.');
  if (a.type === 'hit') { st.player.push(st.deck.pop()); const t = bjTotal(st.player).total; if (t > 21) return bjFinish(st); if (t === 21) return bjFinish(st); return st; }
  if (a.type === 'stand') return bjFinish(st);
  if (a.type === 'double') { if (st.player.length !== 2) throw new Error('Só dá para dobrar com as duas primeiras cartas.'); if (extraPay) extraPay(st.bet); st.paid += st.bet; st.player.push(st.deck.pop()); return bjFinish(st); }
  throw new Error('Jogada desconhecida.');
}
const bjAllowed = (st) => st.status !== 'play' ? [] : (st.player.length === 2 ? ['hit', 'stand', 'double'] : ['hit', 'stand']);
function bjView(st) { const done = st.status === 'done'; return { game: 'bj', status: st.status, bet: st.bet, paid: st.paid, commit: st.commit, seed: done ? st.seed : undefined, player: st.player, playerTotal: bjTotal(st.player).total, dealer: done ? st.dealer : [st.dealer[0], '??'], dealerTotal: done ? bjTotal(st.dealer).total : null, outcome: st.outcome, payout: done ? st.payout : undefined, allowed: bjAllowed(st) }; }

// ============================================================ ROLETA europeia (0 a 36), um giro por rodada
const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const rolColor = (n) => n === 0 ? 'verde' : (REDS.has(n) ? 'vermelho' : 'preto');
const ROL_TYPES = { cor: ['vermelho', 'preto'], parimpar: ['par', 'impar'], faixa: ['baixo', 'alto'], duzia: [1, 2, 3], coluna: [1, 2, 3], numero: null };
function rolWins(b, n) {
  if (n === 0) return b.type === 'numero' && Number(b.pick) === 0;
  switch (b.type) { case 'cor': return rolColor(n) === b.pick; case 'parimpar': return (n % 2 === 0) === (b.pick === 'par'); case 'faixa': return b.pick === 'baixo' ? n <= 18 : n >= 19; case 'duzia': return Math.ceil(n / 12) === Number(b.pick); case 'coluna': return ((n - 1) % 3) + 1 === Number(b.pick); case 'numero': return Number(b.pick) === n; default: return false; }
}
const rolMult = (type) => ({ cor: 2, parimpar: 2, faixa: 2, duzia: 3, coluna: 3, numero: 36 }[type]); /* retorno total (aposta incluída) */
function rolValidate(bets) {
  if (!Array.isArray(bets) || !bets.length || bets.length > 12) throw new Error('Faça de 1 a 12 apostas.');
  return bets.map((b) => { const type = String(b.type), amount = Math.floor(Number(b.amount)); if (!(type in ROL_TYPES)) throw new Error('Tipo de aposta inválido.'); if (!(amount > 0)) throw new Error('Valor de aposta inválido.');
    let pick = b.pick; if (type === 'numero') { pick = Math.floor(Number(pick)); if (!(pick >= 0 && pick <= 36)) throw new Error('Número de 0 a 36.'); } else if (type === 'duzia' || type === 'coluna') { pick = Math.floor(Number(pick)); if (![1, 2, 3].includes(pick)) throw new Error('Escolha 1, 2 ou 3.'); } else if (!ROL_TYPES[type].includes(pick)) throw new Error('Escolha inválida.'); return { type, pick, amount }; });
}
function rolSpin(bets, seed = newSeed()) {
  const bs = rolValidate(bets), n = Math.floor(rngOf(seed + ':rol')() * 37), total = bs.reduce((s, b) => s + b.amount, 0); let payout = 0; const lines = bs.map((b) => { const w = rolWins(b, n), ret = w ? b.amount * rolMult(b.type) : 0; payout += ret; return { ...b, won: w, returned: ret }; });
  return { game: 'rol', seed, commit: commit(seed), bet: total, paid: total, number: n, color: rolColor(n), lines, status: 'done', payout, outcome: payout > total ? 'ganhou' : (payout === total ? 'empate' : 'perdeu') };
}
const rolView = (st) => ({ game: 'rol', status: 'done', bet: st.bet, paid: st.paid, commit: st.commit, seed: st.seed, number: st.number, color: st.color, lines: st.lines, payout: st.payout, outcome: st.outcome });

// ============================================================ PÔQUER: Texas hold'em de limite fixo, você contra o crupiê
const PK_RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'];
const pkVal = (c) => PK_RANKS.indexOf(c[0]) + 2;
const pkDeck = (seed) => { const d = []; for (const s of SUITS) for (const r of PK_RANKS) d.push(r + s); return shuffle(d, rngOf(seed + ':pk')); };
const CAT = ['carta alta', 'par', 'dois pares', 'trinca', 'sequência', 'flush', 'full house', 'quadra', 'straight flush'];
function eval5(cs) {
  const v = cs.map(pkVal).sort((a, b) => b - a), flush = cs.every((c) => c[1] === cs[0][1]), cnt = {}; for (const x of v) cnt[x] = (cnt[x] || 0) + 1;
  const groups = Object.entries(cnt).map(([k, n]) => [Number(k), n]).sort((a, b) => b[1] - a[1] || b[0] - a[0]); let straightHi = 0; const u = [...new Set(v)];
  if (u.length === 5) { if (u[0] - u[4] === 4) straightHi = u[0]; else if (u[0] === 14 && u[1] === 5 && u[4] === 2) straightHi = 5; }
  if (straightHi && flush) return [8, straightHi]; if (groups[0][1] === 4) return [7, groups[0][0], groups[1][0]]; if (groups[0][1] === 3 && groups[1] && groups[1][1] === 2) return [6, groups[0][0], groups[1][0]];
  if (flush) return [5, ...v]; if (straightHi) return [4, straightHi]; if (groups[0][1] === 3) return [3, groups[0][0], ...groups.slice(1).map((g) => g[0])];
  if (groups[0][1] === 2 && groups[1][1] === 2) return [2, groups[0][0], groups[1][0], groups[2][0]]; if (groups[0][1] === 2) return [1, groups[0][0], ...groups.slice(1).map((g) => g[0])]; return [0, ...v];
}
const cmpScore = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (a[i] || 0) - (b[i] || 0); if (d) return d; } return 0; };
function best7(cards) { let best = null; const n = cards.length; for (let a = 0; a < n - 4; a++) for (let b = a + 1; b < n - 3; b++) for (let c = b + 1; c < n - 2; c++) for (let d = c + 1; d < n - 1; d++) for (let e = d + 1; e < n; e++) { const s = eval5([cards[a], cards[b], cards[c], cards[d], cards[e]]); if (!best || cmpScore(s, best) > 0) best = s; } return best; }
const pkName = (s) => CAT[s[0]] + (s[0] === 8 && s[1] === 14 ? ' real (royal flush)' : '');
/* força aproximada (0 a 1) da mão do crupiê, usada só para ele decidir */
function pkStrength(hole, board) {
  if (!board.length) { const [x, y] = hole.map(pkVal).sort((a, b) => b - a), suited = hole[0][1] === hole[1][1]; if (x === y) return .5 + (x / 14) * .5; return clampN((x + y) / 28 * .55 + (suited ? .07 : 0) + (x - y <= 2 ? .05 : 0) + (x >= 13 ? .08 : 0), 0, .62); }
  const s = best7([...hole, ...board]), onBoard = board.length >= 5 ? best7(board) : null, helps = !onBoard || cmpScore(s, onBoard) > 0; let f = [.12, .36, .62, .74, .82, .87, .94, 1, 1][s[0]]; if (s[0] <= 1 && !helps) f = .1;
  if (s[0] === 1) { const top = Math.max(...board.map(pkVal)); if (s[1] >= top) f += .06; }
  if (board.length < 5 && s[0] <= 3) { const all = [...hole, ...board], suits = {}; for (const c of all) suits[c[1]] = (suits[c[1]] || 0) + 1; if (Math.max(...Object.values(suits)) === 4) f += .1; }
  return clampN(f, 0, 1);
}
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
const STREETS = ['pré-flop', 'flop', 'turn', 'river'];
function pkStart(bet, seed = newSeed()) {
  const d = pkDeck(seed), st = { game: 'pk', seed, commit: commit(seed), bet, paid: bet, deck: d, hole: { p: [d.pop(), d.pop()], b: [d.pop(), d.pop()] }, board: [], street: 0, put: { p: bet, b: bet }, streetPut: { p: 0, b: 0 }, raises: 0, acted: { p: false, b: false }, turn: 'p', status: 'play', outcome: null, payout: 0, log: ['Cada um põe a entrada de ' + bet + '.'], bot: 0 };
  return st;
}
const pkUnit = (st) => st.bet * (st.street >= 2 ? 2 : 1), pkOwe = (st, who) => Math.max(0, Math.max(st.streetPut.p, st.streetPut.b) - st.streetPut[who]), MAXBETS = 3;
const pkPot = (st) => st.put.p + st.put.b;
function pkAllowed(st) { if (st.status !== 'play' || st.turn !== 'p') return []; const owe = pkOwe(st, 'p'); if (owe === 0) return ['check', 'bet']; return st.raises < MAXBETS ? ['call', 'raise', 'fold'] : ['call', 'fold']; }
function pkEnd(st, winner, why) { st.status = 'done'; const pot = pkPot(st); if (winner === 'p') { st.payout = pot; st.outcome = 'ganhou'; } else if (winner === 'b') { st.payout = 0; st.outcome = 'perdeu'; } else { st.payout = Math.floor(pot / 2); st.outcome = 'empate'; } st.log.push(why); return st; }
function pkShowdown(st) { const sp = best7([...st.hole.p, ...st.board]), sb = best7([...st.hole.b, ...st.board]), c = cmpScore(sp, sb); st.showdown = { p: pkName(sp), b: pkName(sb), pScore: sp, bScore: sb }; return pkEnd(st, c > 0 ? 'p' : (c < 0 ? 'b' : 't'), `Showdown: você tem ${pkName(sp)}; o crupiê tem ${pkName(sb)}.`); }
function pkNextStreet(st) { st.street++; if (st.street > 3) return pkShowdown(st); const n = st.street === 1 ? 3 : 1; for (let i = 0; i < n; i++) st.board.push(st.deck.pop()); st.streetPut = { p: 0, b: 0 }; st.raises = 0; st.acted = { p: false, b: false }; st.turn = 'p'; st.log.push(`${STREETS[st.street]}: ${st.board.join(' ')}`); return st; }
function pkApply(st, who, type, pay) {
  const other = who === 'p' ? 'b' : 'p', owe = pkOwe(st, who), u = pkUnit(st); const put = (n) => { if (n > 0) { if (who === 'p' && pay) pay(n); st.put[who] += n; st.streetPut[who] += n; if (who === 'p') st.paid += n; } };
  if (type === 'fold') { st.log.push(who === 'p' ? 'Você desistiu.' : 'O crupiê desistiu.'); return pkEnd(st, other, who === 'p' ? 'O crupiê leva o pote.' : 'Você leva o pote.'); }
  if (type === 'check') { if (owe) throw new Error('Há aposta a cobrir: dê call, raise ou desista.'); st.acted[who] = true; st.log.push((who === 'p' ? 'Você deu' : 'O crupiê deu') + ' check.'); }
  else if (type === 'bet') { if (owe) throw new Error('Já há aposta na mesa.'); put(u); st.raises = 1; st.acted[who] = true; st.log.push(`${who === 'p' ? 'Você apostou' : 'O crupiê apostou'} ${u}.`); }
  else if (type === 'call') { if (!owe) throw new Error('Não há o que cobrir.'); put(owe); st.acted[who] = true; st.log.push(`${who === 'p' ? 'Você cobriu' : 'O crupiê cobriu'} ${owe}.`); }
  else if (type === 'raise') { if (!owe) throw new Error('Não há aposta para aumentar.'); if (st.raises >= MAXBETS) throw new Error('Limite de aumentos nesta rodada.'); put(owe + u); st.raises++; st.acted[who] = true; st.log.push(`${who === 'p' ? 'Você aumentou' : 'O crupiê aumentou'} para ${st.streetPut[who]}.`); }
  else throw new Error('Jogada desconhecida.');
  if (st.status === 'play') { const eq = st.streetPut.p === st.streetPut.b; if (eq && st.acted.p && st.acted.b) return pkNextStreet(st); st.turn = other; }
  return st;
}
function pkBot(st) {
  const r = rngOf(st.seed + ':pkb:' + st.bot++), s = pkStrength(st.hole.b, st.board), owe = pkOwe(st, 'b'), bluff = r() < .09;
  if (!owe) return (s > .5 || (bluff && s > .1)) ? 'bet' : 'check';
  if (s < .26 && !bluff && r() > .12) return 'fold'; if (s >= .68 && st.raises < MAXBETS && r() < .7) return 'raise'; return 'call';
}
function pkAct(st, a, pay) {
  if (st.status !== 'play') throw new Error('Esta mão já acabou.'); if (st.turn !== 'p') throw new Error('Não é a sua vez.'); if (!pkAllowed(st).includes(a.type)) throw new Error('Jogada não permitida agora.');
  pkApply(st, 'p', a.type, pay); let guard = 0; while (st.status === 'play' && st.turn === 'b' && guard++ < 12) pkApply(st, 'b', pkBot(st)); return st;
}
function pkView(st) { const done = st.status === 'done'; return { game: 'pk', status: st.status, bet: st.bet, paid: st.paid, commit: st.commit, seed: done ? st.seed : undefined, hole: st.hole.p, dealerHole: (done && st.showdown) ? st.hole.b : ['??', '??'], board: st.board, street: STREETS[Math.min(st.street, 3)], pot: pkPot(st), owe: pkOwe(st, 'p'), unit: pkUnit(st), raises: st.raises, allowed: pkAllowed(st), log: st.log.slice(-8), showdown: st.showdown ? { p: st.showdown.p, b: st.showdown.b } : null, outcome: st.outcome, payout: done ? st.payout : undefined, bestNow: st.board.length >= 3 ? pkName(best7([...st.hole.p, ...st.board])) : null }; }

// ============================================================ TRUCO PAULISTA, 1 x 1, até 12 pontos (baralho de 40: sem 8, 9 e 10)
const TR_ORDER = ['4', '5', '6', '7', 'Q', 'J', 'K', 'A', '2', '3']; /* do mais fraco ao mais forte; a manilha é a carta seguinte à "vira" */
const TR_COMUM = ['3', '2', 'A', 'K', 'J', 'Q', '7', '6', '5', '4']; /* força das cartas comuns, da maior para a menor */
const TR_SUIT_RANK = { O: 1, E: 2, C: 3, P: 4 }; /* manilha: ouros < espadas < copas < paus (o "zap") */
const trDeck = (seed, n) => { const d = []; for (const s of SUITS) for (const r of TR_ORDER) d.push(r + s); return shuffle(d, rngOf(seed + ':tr:' + n)); };
const manilhaOf = (vira) => TR_ORDER[(TR_ORDER.indexOf(vira[0]) + 1) % TR_ORDER.length];
const trPower = (card, man) => card[0] === man ? 100 + TR_SUIT_RANK[card[1]] : 10 - TR_COMUM.indexOf(card[0]);
const NEXT_TRUCO = { 1: 3, 3: 6, 6: 9, 9: 12 }, TRUCO_NAME = { 3: 'TRUCO', 6: 'SEIS', 9: 'NOVE', 12: 'DOZE' };
function trNewHand(st) {
  st.hand++; st.mao = st.hand === 1 ? 'p' : (st.mao === 'p' ? 'b' : 'p'); const d = trDeck(st.seed, st.hand); st.hands = { p: [d.pop(), d.pop(), d.pop()], b: [d.pop(), d.pop(), d.pop()] }; st.vira = d.pop(); st.man = manilhaOf(st.vira);
  st.mesa = []; st.rounds = []; st.turn = st.mao; st.valor = 1; st.pend = null; st.lastRaiser = null; st.log.push(`Mão ${st.hand}: a vira é ${st.vira}, a manilha é o ${st.man}. ${st.mao === 'p' ? 'Você abre' : 'O crupiê abre'}.`); return st;
}
function trStart(bet, seed = newSeed()) { const st = { game: 'tr', seed, commit: commit(seed), bet, paid: bet, score: { p: 0, b: 0 }, hand: 0, mao: 'b', log: [], status: 'play', outcome: null, payout: 0, bot: 0, zap: false }; trNewHand(st); trAdvance(st); return st; }
function trHandEnd(st, winner, why) { st.score[winner] += st.valor; st.log.push(`${why} ${winner === 'p' ? 'Você faz' : 'O crupiê faz'} ${st.valor} ponto(s). Placar ${st.score.p} x ${st.score.b}.`); if (st.score[winner] >= 12) { st.status = 'done'; st.outcome = winner === 'p' ? 'ganhou' : 'perdeu'; st.payout = winner === 'p' ? st.paid * 2 : 0; st.log.push(winner === 'p' ? 'Você venceu a partida!' : 'O crupiê venceu a partida.'); return st; } trNewHand(st); return st; }
function trRoundsWinner(r, mao) { /* devolve 'p', 'b' ou null (ainda indefinido) segundo as regras de empate */
  const w = (x) => r.filter((v) => v === x).length;
  if (r.length >= 2) { if (w('p') >= 2) return 'p'; if (w('b') >= 2) return 'b'; }
  if (r.length === 2) { if (r[0] === 't' && r[1] !== 't') return r[1]; if (r[0] !== 't' && r[1] === 't') return r[0]; }
  if (r.length === 3) { if (r[0] === 't') return r[2] !== 't' ? r[2] : mao; return r[2] !== 't' ? r[2] : r[0]; } /* 1ª e 2ª sem empate e cada um com uma: decide a 3ª; se ela empata, vale a 1ª */
  return null;
}
function trPlay(st, who, idx) {
  const hand = st.hands[who]; if (!(idx >= 0 && idx < hand.length)) throw new Error('Carta inválida.'); const card = hand.splice(idx, 1)[0]; st.mesa.push({ who, card }); st.log.push(`${who === 'p' ? 'Você jogou' : 'O crupiê jogou'} ${card}.`);
  if (st.mesa.length < 2) { st.turn = who === 'p' ? 'b' : 'p'; return st; }
  const a = st.mesa[0], b = st.mesa[1], pa = trPower(a.card, st.man), pb = trPower(b.card, st.man); let res = 't', first = st.mao; if (pa !== pb) { const win = pa > pb ? a.who : b.who; res = win; first = win; }
  if (res === 'p' && st.mesa.find((m) => m.who === 'p').card[0] === st.man && st.mesa.find((m) => m.who === 'p').card[1] === 'P') st.zap = true;
  st.rounds.push(res); st.mesa = []; st.log.push(res === 't' ? 'Empatou (a rodada "embuchou").' : (res === 'p' ? 'Você ganhou a rodada.' : 'O crupiê ganhou a rodada.'));
  const w = trRoundsWinner(st.rounds, st.mao); if (w) return trHandEnd(st, w, w === 'p' ? 'Você ganhou a mão.' : 'O crupiê ganhou a mão.'); st.turn = first; return st;
}
const trCanCall = (st, who) => st.status === 'play' && !st.pend && st.valor < 12 && st.lastRaiser !== who && st.turn === who;
function trCall(st, who) { if (!trCanCall(st, who)) throw new Error('Você não pode pedir truco agora.'); st.pend = { by: who, to: NEXT_TRUCO[st.valor] }; st.log.push(`${who === 'p' ? 'Você pediu' : 'O crupiê pediu'} ${TRUCO_NAME[st.pend.to]}!`); return st; }
function trRespond(st, who, how) {
  if (!st.pend || st.pend.by === who) throw new Error('Não há truco para responder.'); const p = st.pend;
  if (how === 'correr') { st.pend = null; st.log.push(`${who === 'p' ? 'Você correu' : 'O crupiê correu'}.`); return trHandEnd(st, p.by, 'Correu.'); }
  if (how === 'aceitar') { st.valor = p.to; st.lastRaiser = p.by; st.pend = null; if (st.valor === 12) st.sawDoze = true; st.log.push(`${who === 'p' ? 'Você aceitou' : 'O crupiê aceitou'}: a mão vale ${st.valor}.`); return st; }
  if (how === 'aumentar') { if (!NEXT_TRUCO[p.to]) throw new Error('Não dá para aumentar mais que doze.'); st.valor = p.to; st.lastRaiser = p.by; st.pend = { by: who, to: NEXT_TRUCO[p.to] }; st.log.push(`${who === 'p' ? 'Você pediu' : 'O crupiê pediu'} ${TRUCO_NAME[st.pend.to]}!`); return st; }
  throw new Error('Resposta desconhecida.');
}
/* nota 0..1 da mão do crupiê: média ponderada das cartas que ainda tem, mais o que já ganhou */
function trScore(st, who) { const hs = st.hands[who].map((c) => trPower(c, st.man)); if (!hs.length) return .2; const norm = (v) => v >= 100 ? .8 + (v - 100) * .05 : (v - 1) / 9 * .62; const sorted = hs.map(norm).sort((a, b) => b - a); let s = sorted[0] * .6 + (sorted[1] || sorted[0]) * .25 + (sorted[2] || 0) * .15; const won = st.rounds.filter((x) => x === who).length, lost = st.rounds.filter((x) => x !== who && x !== 't').length; s += won * .18 - lost * .18; return clampN(s, 0, 1); }
function trBotAct(st) {
  const r = rngOf(st.seed + ':trb:' + st.bot++), s = trScore(st, 'b');
  if (st.pend && st.pend.by === 'p') { const to = st.pend.to, thr = { 3: .42, 6: .56, 9: .68, 12: .8 }[to] + (r() - .5) * .16; if (s >= thr + .28 && NEXT_TRUCO[to] && r() < .5) return trRespond(st, 'b', 'aumentar'); return trRespond(st, 'b', s >= thr ? 'aceitar' : 'correr'); }
  if (trCanCall(st, 'b') && ((s >= .72 && r() < .45) || (r() < .06 && s > .25))) return trCall(st, 'b');
  const hand = st.hands.b, pw = hand.map((c) => trPower(c, st.man)), idxMax = pw.indexOf(Math.max(...pw)), idxMin = pw.indexOf(Math.min(...pw)); let idx;
  if (st.mesa.length === 1) { const opp = trPower(st.mesa[0].card, st.man); const winners = pw.map((v, i) => [v, i]).filter(([v]) => v > opp).sort((a, b) => a[0] - b[0]); idx = winners.length ? winners[0][1] : idxMin; }
  else if (!st.rounds.length) idx = hand.length > 2 && s > .55 ? pw.indexOf([...pw].sort((a, b) => a - b)[1]) : (s > .7 ? idxMax : idxMin); else idx = st.rounds[0] === 'b' ? idxMin : idxMax;
  return trPlay(st, 'b', idx);
}
function trAdvance(st) { let guard = 0; while (st.status === 'play' && guard++ < 40 && ((st.pend && st.pend.by === 'p') || (!st.pend && st.turn === 'b'))) trBotAct(st); return st; }
function trAllowed(st) { if (st.status !== 'play') return []; if (st.pend && st.pend.by === 'b') return NEXT_TRUCO[st.pend.to] ? ['aceitar', 'correr', 'aumentar'] : ['aceitar', 'correr']; if (st.pend || st.turn !== 'p') return []; const a = ['jogar']; if (trCanCall(st, 'p')) a.push('truco'); return a; }
function trAct(st, a) {
  if (st.status !== 'play') throw new Error('Esta partida já acabou.'); const ok = trAllowed(st); const kind = a.type === 'jogar' ? 'jogar' : a.type; if (!ok.includes(kind)) throw new Error('Jogada não permitida agora.');
  if (kind === 'jogar') trPlay(st, 'p', Math.floor(Number(a.idx))); else if (kind === 'truco') trCall(st, 'p'); else trRespond(st, 'p', kind); return trAdvance(st);
}
function trView(st) { const done = st.status === 'done'; return { game: 'tr', status: st.status, bet: st.bet, paid: st.paid, commit: st.commit, seed: done ? st.seed : undefined, hand: st.hand, score: st.score, vira: st.vira, manilha: st.man, mine: st.hands.p, botCards: st.hands.b.length, mesa: st.mesa, rounds: st.rounds, valor: st.valor, pend: st.pend, mao: st.mao, turn: st.turn, allowed: trAllowed(st), log: st.log.slice(-10), outcome: st.outcome, payout: done ? st.payout : undefined, trucoName: st.pend ? TRUCO_NAME[st.pend.to] : null, nextName: TRUCO_NAME[NEXT_TRUCO[st.valor]] || null }; }

const GAMES = { bj: { name: '21', start: bjStart, act: bjAct, view: bjView }, pk: { name: 'Pôquer', start: pkStart, act: pkAct, view: pkView }, tr: { name: 'Truco', start: trStart, act: trAct, view: trView } };
module.exports = { GAMES, newSeed, commit, rngOf, shuffle, clone, bjStart, bjAct, bjView, bjTotal, rolSpin, rolView, rolColor, rolWins, rolMult, rolValidate, pkStart, pkAct, pkView, best7, eval5, cmpScore, pkName, pkStrength, trStart, trAct, trView, trPower, manilhaOf, trRoundsWinner, trAllowed, TRUCO_NAME, NEXT_TRUCO, bjAllowed, pkAllowed };
