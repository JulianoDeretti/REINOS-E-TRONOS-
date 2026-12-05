// game/casino/index.js — registro dos 26 jogos novos do cassino (Etapa 133). Os 4 clássicos (21, roleta, pôquer, truco) continuam em casinoGames.js.
const B = require('./boardGames'), C1 = require('./cards1'), C2 = require('./cards2'), D = require('./diceGames');
const GAMES = { velha: B.velha, c4: B.conecta4, gomoku: B.gomoku, reversi: B.reversi, damas: B.damas, nim: B.nim, mancala: B.mancala, pontinhos: B.pontinhos, naval: B.naval,
  uno: C1.uno, pife: C1.pife, canastra: C1.canastra, sete: C1.sete, bisca: C1.bisca, duvido: C2.duvido, domino: C2.domino, memoria: C2.memoria, pokerdraw: C2.pokerdraw,
  mentirosos: D.mentirosos, geral: D.geral, porco: D.porco, jokenpo: D.jokenpo, bingo: D.bingo, mastermind: D.mastermind, pokerdados: D.pokerdados, ludo: D.ludo };
// a chave do estado (st.game) tem de ser a mesma do registro
const fix = { c4: 'c4' };
module.exports = { GAMES, KEYS: Object.keys(GAMES), has: (k) => Object.prototype.hasOwnProperty.call(GAMES, k) };
