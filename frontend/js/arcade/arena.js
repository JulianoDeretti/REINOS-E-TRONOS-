// js/arcade/arena.js — "Arena dos Campeões": luta 1×1 de lado, melhor de 3 rounds, 5 lutadores com estilos diferentes (a IA lê o que você faz e se adapta).
(function () {
  const A = (typeof module === 'object' && module.exports) ? require('./core.js') : window.KotArcade; const { rnd, ri, clamp } = A;
  const W = 480, H = 320, GY = 250, ROUND = 3600;
  const ATK = { L: { su: 5, ac: 3, re: 9, rng: 40, dmg: 6, stun: 14, bstun: 7, kb: 2, gain: 6, cost: 0 }, H: { su: 13, ac: 4, re: 17, rng: 50, dmg: 14, stun: 24, bstun: 14, kb: 5, gain: 10, cost: 0 }, S: { su: 11, ac: 7, re: 24, rng: 78, dmg: 26, stun: 30, bstun: 18, kb: 8, gain: 0, cost: 50 }, J: { su: 4, ac: 8, re: 6, rng: 36, dmg: 5, stun: 12, bstun: 6, kb: 2, gain: 5, cost: 0 } };
  const LEVELS = [
    { name: 'O Brutamontes', desc: 'Lento e pesado: dá golpes fortes, mas demora a reagir. Aprenda a bloquear e a punir.', hp: 80, dmg: 0.75, react: 30, block: 0.08, aggr: 0.45, heavy: 0.45, jump: 0.02, spec: 0, adapt: 0, reward: 70, emoji: '🪓' },
    { name: 'A Espadachim', desc: 'Rápida: sequências de golpes leves. Bloqueie e contra-ataque na recuperação.', hp: 100, dmg: 1.0, react: 13, block: 0.4, aggr: 0.85, heavy: 0.2, jump: 0.05, spec: 0, adapt: 0, reward: 100, emoji: '🗡️' },
    { name: 'O Cavaleiro de Ferro', desc: 'Muito vida e defesa. Golpes leves quase não adiantam: use o golpe pesado quando ele baixar a guarda.', hp: 140, dmg: 0.85, react: 12, block: 0.6, aggr: 0.45, heavy: 0.35, jump: 0, spec: 0.2, adapt: 0.3, reward: 150, emoji: '🛡️' },
    { name: 'A Assassina', desc: 'Pula, ataca por cima e foge. Fique atento ao que ela faz no ar!', hp: 115, dmg: 1.1, react: 8, block: 0.5, aggr: 0.8, heavy: 0.25, jump: 0.3, spec: 0.2, adapt: 0.4, reward: 210, emoji: '🥷' },
    { name: 'O Campeão do Reino', desc: 'Luta de verdade: bloqueia, pune, usa o golpe especial e aprende com você. Final!', hp: 150, dmg: 1.05, react: 6, block: 0.5, aggr: 0.65, heavy: 0.3, jump: 0.12, spec: 0.5, adapt: 1, reward: 350, emoji: '👑' },
  ];
  const DM = { facil: 0.75, normal: 1, dificil: 1.25 }, RM = { facil: 1.5, normal: 1, dificil: 0.75 }, BM = { facil: 0.6, normal: 1, dificil: 1.2 };
  const mk = (x, face, hp) => ({ x, y: 0, vy: 0, face, hp, max: hp, meter: 0, act: null, fr: 0, hit: false, stun: 0, kb: 0, block: false, ko: false, last: [], combo: 0, rc: -1, plan: [], pt: 0 });
  function init(seed, level, diff) { const lv = LEVELS[clamp(level - 1, 0, 4)]; const s = { r: seed | 0, t: 0, level, diff, W, H, lv, f: [mk(150, 1, 100), mk(330, -1, Math.round(lv.hp * (diff === 'dificil' ? 1.1 : diff === 'facil' ? 0.85 : 1)))], round: 1, wins: [0, 0], timer: ROUND, phase: 'intro', pt: 70, lost: 0, done: null, mem: { l: 0, h: 0, b: 0, j: 0, n: 0 }, flash: 0, score: 0, why: '' }; return s; }
  function resetRound(s) { const a = s.f[0], b = s.f[1]; for (const [f, x, fc] of [[a, 150, 1], [b, 330, -1]]) { f.x = x; f.y = 0; f.vy = 0; f.face = fc; f.hp = f.max; f.act = null; f.fr = 0; f.stun = 0; f.ko = false; f.block = false; f.plan = []; f.rc = -1; f.hit = false; } s.timer = ROUND; s.phase = 'intro'; s.pt = 70; }
  const grounded = (f) => f.y >= 0;
  function startAct(s, f, k) { const d = ATK[k]; if (d.cost && f.meter < d.cost) return false; f.meter -= d.cost; f.act = k; f.fr = 0; f.hit = false; if (s.fx) s.fx.push({ k: 'swing', x: f.x, y: f.y, face: f.face, t: k }); return true; }
  function hitResolve(s, i) { const f = s.f[i], o = s.f[1 - i]; const d = ATK[f.act]; if (f.hit || f.fr < d.su || f.fr >= d.su + d.ac) return; if (o.ko) return;
    const dx = (o.x - f.x) * f.face; if (dx < -6 || dx > d.rng) return; if (Math.abs(o.y - f.y) > 34 && f.act !== 'J') return; if (Math.abs(o.y - f.y) > 60) return;
    f.hit = true; const mult = i === 1 ? s.lv.dmg * DM[s.diff] : 1; let dmg = d.dmg * mult; const blocking = o.block && grounded(o) && (o.x - f.x) * o.face < 0 && !o.act;
    if (blocking) { dmg = f.act === 'S' ? dmg * 0.5 : dmg * 0.12; o.stun = d.bstun; o.kb = d.kb * 0.6 * f.face; if (f.act === 'H') o.stun += 4; o.meter = Math.min(100, o.meter + 3); if (s.fx) s.fx.push({ k: 'block', x: o.x, y: o.y }); if (i === 1) s.mem.b++; }
    else { if (o.act && o.fr < ATK[o.act].su) dmg *= 1.3; o.act = null; o.fr = 0; o.stun = d.stun; o.kb = d.kb * f.face; if (grounded(o) && f.act === 'H') { o.vy = -3; o.y = -0.1; } f.meter = Math.min(100, f.meter + d.gain); o.meter = Math.min(100, o.meter + d.gain * 0.6); f.combo++; s.flash = 3; if (s.fx) s.fx.push({ k: 'hit', x: o.x, y: o.y - 30, d: Math.round(dmg), t: f.act }); }
    o.hp -= dmg; if (i === 0) s.lost = s.lost; if (i === 1) s.lost += dmg; if (o.hp <= 0) { o.hp = 0; o.ko = true; o.act = null; o.stun = 0; }
  }
  function fighter(s, i, m) { const f = s.f[i], o = s.f[1 - i]; if (f.ko) { if (f.y < 0 || f.vy) { f.vy += 0.5; f.y += f.vy; if (f.y >= 0) { f.y = 0; f.vy = 0; } } return; }
    if (f.y < 0 || f.vy) { f.vy += 0.5; f.y += f.vy; if (f.y >= 0) { f.y = 0; f.vy = 0; } }
    if (f.stun > 0) { f.stun--; f.x = clamp(f.x + f.kb, 20, W - 20); f.kb *= 0.8; f.block = false; if (f.stun === 0) f.combo = 0; return; }
    if (f.act) { f.fr++; const d = ATK[f.act]; hitResolve(s, i); if (f.fr >= d.su + d.ac + d.re) { f.act = null; f.fr = 0; } if (f.act === 'S' && f.fr < d.su + d.ac) f.x = clamp(f.x + f.face * 2.2, 20, W - 20); return; }
    if (grounded(f)) f.face = o.x > f.x ? 1 : -1;
    f.block = !!(m & A.B) && grounded(f);
    if (!f.block) { const dx = (m & A.R ? 1 : 0) - (m & A.L ? 1 : 0); f.x = clamp(f.x + dx * 2.2, 20, W - 20); if ((m & A.U) && grounded(f)) { f.vy = -8.5; f.y = -0.1; } else if (m & A.S) startAct(s, f, 'S'); else if (m & A.G) { if (grounded(f)) startAct(s, f, 'H'); } else if (m & A.F) startAct(s, f, grounded(f) ? 'L' : 'J'); }
    // separa os lutadores
    if (Math.abs(f.x - o.x) < 22 && grounded(f) && grounded(o)) f.x += (f.x < o.x ? -1 : 1) * 1.2; f.x = clamp(f.x, 20, W - 20);
  }
  /* ---- a IA: reage ao que você faz, escolhe golpes conforme o espaço e adapta o estilo ---- */
  function aiMask(s) { const f = s.f[1], p = s.f[0], lv = s.lv; const dist = Math.abs(f.x - p.x), toP = p.x > f.x ? A.R : A.L, away = p.x > f.x ? A.L : A.R; const react = Math.round(lv.react * RM[s.diff]); const blk = clamp(lv.block * BM[s.diff] + (s.mem.b > 2 ? -0.1 : 0), 0, 0.9);
    if (f.stun > 0 || f.act || f.ko) return 0;
    // reação a golpe do jogador
    const threat = p.act && p.fr < ATK[p.act].su + ATK[p.act].ac && dist < ATK[p.act].rng + 14 && !p.ko;
    if (threat) { if (f.rc < 0) f.rc = react; else f.rc--; if (f.rc === 0) { const r = rnd(s); if (r < blk) f.plan = [[A.B, 16 + ri(s, 10)]]; else if (r < blk + 0.25 && lv.jump > 0) f.plan = [[away, 14]]; } } else f.rc = -1;
    if (!f.plan.length) { const rec = p.act && p.fr >= ATK[p.act].su + ATK[p.act].ac - 2; // jogador na recuperação -> punir
      const reach = (k) => ATK[k].rng - 6, near = (k) => dist <= reach(k);
      if (rec && dist < 58 && rnd(s) < 0.75 + (lv.adapt ? 0.2 : 0)) { const k = rnd(s) < lv.heavy + 0.2 ? 'H' : 'L'; f.plan = near(k) ? [[0, Math.max(1, Math.round(react / 3))], [k === 'H' ? A.G : A.F, 2]] : [[toP, Math.max(2, Math.round((dist - reach(k)) / 2.2))], [k === 'H' ? A.G : A.F, 2]]; }
      else if (p.block && dist < 56 && lv.adapt > 0.5 && rnd(s) < 0.7) f.plan = near('H') ? [[A.G, 2], [0, 18]] : [[toP, 6]]; /* quem fica só defendendo leva golpe pesado */
      else if (dist > 100) { const r = rnd(s); if (r < lv.jump && f.y === 0 && dist < 170) f.plan = [[A.U | toP, 10], [A.F, 2]]; else if (f.meter >= 50 && r < lv.spec && dist < 120) f.plan = [[A.S, 2]]; else f.plan = [[toP, 10 + ri(s, 14)]]; }
      else { const r = rnd(s); if (r < lv.aggr) { const rr = rnd(s); const k = f.meter >= 50 && rr < lv.spec * 0.5 ? 'S' : rr < lv.heavy ? 'H' : 'L'; const key = k === 'S' ? A.S : k === 'H' ? A.G : A.F; if (near(k)) f.plan = k === 'L' ? [[A.F, 2], [0, 4], [A.F, 2], ...(rnd(s) < 0.4 ? [[0, 3], [A.G, 2]] : [])] : [[key, 2], [0, 6]]; else f.plan = [[toP, Math.max(2, Math.ceil((dist - reach(k)) / 2.2))], [key, 2]]; } else if (r < lv.aggr + 0.2) f.plan = [[away, 10 + ri(s, 10)]]; else f.plan = [[0, 8]]; }
      f.pt = f.plan[0][1]; }
    const cur = f.plan[0]; const m = cur[0]; cur[1]--; if (cur[1] <= 0) f.plan.shift(); return m; }
  function step(s, m, a) {
    if (s.done) return; s.t++; if (s.flash > 0) s.flash--; const p = s.f[0], e = s.f[1];
    if (s.phase === 'intro') { if (--s.pt <= 0) s.phase = 'fight'; return; }
    if (s.phase === 'ko') { fighter(s, 0, 0); fighter(s, 1, 0); if (--s.pt <= 0) { if (s.wins[0] >= 2 || s.wins[1] >= 2) { const win = s.wins[0] >= 2; const sc = s.wins[0] * 500 + Math.round(p.hp * 5) + (win ? 300 : 0); s.done = { win, score: sc, stars: win ? 1 + (s.wins[1] === 0 ? 1 : 0) + (s.wins[1] === 0 && s.lost < 70 ? 1 : 0) : 0, why: win ? 'Você venceu a luta!' : 'Você perdeu a luta.' }; } else { s.round++; resetRound(s); } } return; }
    // aprende o estilo do jogador (para a IA adaptar)
    if (m & A.G) s.mem.h++; if (m & A.F) s.mem.l++; if (m & A.B) s.mem.b = s.mem.b; p.block = false;
    s.timer--; fighter(s, 0, m); fighter(s, 1, aiMask(s)); if (p.block) s.mem.b = s.mem.b + 0;
    if (p.ko || e.ko || s.timer <= 0) { let w; if (p.ko && !e.ko) w = 1; else if (e.ko && !p.ko) w = 0; else w = p.hp / p.max >= e.hp / e.max ? 0 : 1; s.wins[w]++; s.phase = 'ko'; s.pt = 100; s.koWho = w; if (s.fx) s.fx.push({ k: 'ko', w }); }
  }
  function result(s) { if (!s.done) return null; return { win: s.done.win, score: s.done.score, stars: s.done.stars, why: s.done.why, stats: { rounds: s.wins[0] + '-' + s.wins[1], dano: Math.round(s.lost) } }; }
  A.register({ id: 'arena', name: 'Arena dos Campeões', icon: '🥊', genre: 'Luta', blurb: 'Luta 1×1 em 5 duelos, melhor de 3 rounds, até o Campeão do Reino.', controls: 'Mover: ←/→ · Pular: ↑ · Golpe leve: J · Golpe pesado: K · Defender: Shift/S · Especial: L (barra azul em 50%+)', objective: 'Vença 2 rounds antes do rival (ou termine o tempo com mais vida). Derrote os 5 lutadores, do Brutamontes ao Campeão.', stars: '⭐ vencer · ⭐⭐ vencer sem perder round · ⭐⭐⭐ sem perder round e levando pouco dano', W, H, LEVELS, init, step, result, maxTicks: 3 * (ROUND + 300) + 600 });
})();
