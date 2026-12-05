// js/arcade/core.js — Etapa 133 (Fase 3): núcleo dos minigames de AÇÃO. Cada jogo é uma simulação DETERMINÍSTICA (mesma semente + mesmas teclas = mesmo resultado),
// rodada no navegador (para jogar) e no servidor (para conferir a partida antes de pagar a recompensa: sem trapaça de pontuação).
// Teclas por quadro (60 por segundo): máscara de bits + direção da mira (0–31). Só guardamos quando MUDAM (rle).
(function () {
  const A = { games: {}, TPS: 60, L: 1, R: 2, U: 4, D: 8, F: 16, G: 32, S: 64, B: 128 };
  A.register = (g) => { const inner = g.step; /* o tempo máximo faz parte das regras: acabou o tempo, é derrota (navegador e servidor iguais) */ g.step = (s, m, a) => { if (s.done) return; if (s.t >= g.maxTicks) { s.done = { win: false, score: 0, stars: 0, why: 'O tempo acabou.' }; return; } inner(s, m, a); }; A.games[g.id] = g; };
  A.rnd = (s) => { s.r = (s.r + 0x6D2B79F5) | 0; let t = Math.imul(s.r ^ (s.r >>> 15), 1 | s.r); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  A.ri = (s, n) => Math.floor(A.rnd(s) * n);
  A.seedOf = (str) => { let h = 2166136261; for (const c of String(str)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h | 0; };
  /* 32 direções (0 = direita, cresce no sentido horário da tela); tabela fixa com 3 casas para não depender da libm */
  A.DX = []; A.DY = []; for (let i = 0; i < 32; i++) { A.DX.push(Math.round(Math.cos(i * Math.PI / 16) * 1000) / 1000); A.DY.push(Math.round(Math.sin(i * Math.PI / 16) * 1000) / 1000); }
  A.dirOf = (dx, dy) => { let a = Math.atan2(dy, dx); if (a < 0) a += Math.PI * 2; return Math.round(a / (Math.PI / 16)) % 32; };
  A.dist = (ax, ay, bx, by) => Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by));
  A.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  A.DIFFS = ['facil', 'normal', 'dificil']; A.DIFF_LABEL = { facil: 'Fácil', normal: 'Normal', dificil: 'Difícil' };
  /* reproduz uma partida a partir do registro de teclas: devolve o resultado oficial */
  A.replay = (id, level, diff, seed, log, maxTicks) => {
    const g = A.games[id]; if (!g) throw new Error('Jogo desconhecido.'); const s = g.init(seed, level, diff); let i = 0, m = 0, a = 0; const lim = Math.min(maxTicks || g.maxTicks, g.maxTicks);
    for (let t = 0; t < lim; t++) { while (i < log.length && log[i][0] <= t) { m = log[i][1] | 0; a = (log[i][2] | 0) & 31; i++; } g.step(s, m, a); const r = g.result(s); if (r) return { ...r, ticks: s.t }; }
    return { win: false, score: 0, stars: 0, timeout: true, ticks: s.t };
  };
  if (typeof module === 'object' && module.exports) module.exports = A; else window.KotArcade = A;
})();
