// js/arcade/guardioes.js — "Guardiões do Vale": defesa de torres em tempo real. Monte arqueiros, canhões, magos e balistas, melhore-os, use o meteoro e segure 5 vales.
(function () {
  const A = (typeof module === 'object' && module.exports) ? require('./core.js') : window.KotArcade; const { clamp, dist } = A; const W = 480, H = 320;
  /* cada fase: caminho (pontos) e 8 vagas de torre ao lado do caminho */
  const MAPS = [
    { path: [[-10, 60], [120, 60], [120, 160], [300, 160], [300, 60], [400, 60], [400, 250], [490, 250]], slots: [[70, 100], [170, 110], [210, 200], [260, 110], [350, 110], [350, 200], [450, 150], [200, 20]] },
    { path: [[-10, 270], [90, 270], [90, 120], [210, 120], [210, 250], [340, 250], [340, 70], [490, 70]], slots: [[50, 200], [150, 190], [150, 70], [270, 180], [270, 300], [390, 160], [420, 30], [30, 100]] },
    { path: [[240, -10], [240, 80], [80, 80], [80, 220], [380, 220], [380, 120], [490, 120]], slots: [[160, 40], [160, 140], [30, 150], [230, 170], [300, 260], [330, 170], [430, 180], [430, 70]] },
    { path: [[-10, 160], [70, 160], [70, 40], [170, 40], [170, 280], [270, 280], [270, 40], [370, 40], [370, 200], [490, 200]], slots: [[30, 90], [120, 100], [120, 230], [220, 160], [320, 160], [320, 260], [430, 120], [420, 260]] },
    { path: [[-10, 40], [400, 40], [400, 120], [80, 120], [80, 200], [400, 200], [400, 280], [490, 280]], slots: [[200, 80], [300, 80], [240, 160], [140, 160], [320, 160], [200, 240], [300, 240], [440, 160]] },
  ];
  const LEVELS = [
    { name: 'Estrada do Vale', desc: 'Soldados em fila. Aprenda a montar arqueiros e canhões.', waves: 8, reward: 70 }, { name: 'Serpente de Pedra', desc: 'Corredores rápidos aparecem: use magos para freá-los.', waves: 9, reward: 100 },
    { name: 'Passo dos Tanques', desc: 'Tanques blindados: balistas e canhões melhorados são a resposta.', waves: 10, reward: 150 }, { name: 'Labirinto Sombrio', desc: 'Ondas mistas e pouco espaço. Pense onde cada torre vale mais.', waves: 11, reward: 210 }, { name: 'O Ogro Rei', desc: 'Última defesa: o Ogro Rei vem na onda final com uma horda.', waves: 12, reward: 350 },
  ];
  const TOW = [
    { n: 'Arqueiro', ico: '🏹', cost: [50, 40, 60], rng: [70, 80, 90], cd: [24, 20, 16], dmg: [3, 5, 8] }, { n: 'Canhão', ico: '💣', cost: [80, 60, 90], rng: [60, 68, 76], cd: [70, 62, 54], dmg: [8, 14, 22] },
    { n: 'Mago', ico: '🔮', cost: [70, 55, 80], rng: [66, 74, 82], cd: [45, 40, 34], dmg: [2, 3, 4] }, { n: 'Balista', ico: '🎯', cost: [110, 80, 120], rng: [110, 125, 140], cd: [110, 95, 80], dmg: [18, 30, 50] },
  ];
  const EN = { sold: { hp: 12, sp: 0.55, gold: 8, r: 7 }, run: { hp: 8, sp: 1.05, gold: 7, r: 6 }, tank: { hp: 60, sp: 0.36, gold: 20, r: 10, arm: 1 }, boss: { hp: 650, sp: 0.3, gold: 150, r: 16, arm: 1, life: 10 } };
  const LM = { facil: 20, normal: 15, dificil: 10 }, HM = { facil: 0.85, normal: 1, dificil: 1.2 };
  function plen(path) { const seg = []; let acc = 0; for (let i = 0; i < path.length - 1; i++) { const l = dist(path[i][0], path[i][1], path[i + 1][0], path[i + 1][1]); seg.push([acc, l]); acc += l; } return { seg, total: acc }; }
  function posAt(s, d) { const P = s.map.path; for (let i = 0; i < s.pl.seg.length; i++) { const [a, l] = s.pl.seg[i]; if (d <= a + l) { const t = (d - a) / l; return [P[i][0] + (P[i + 1][0] - P[i][0]) * t, P[i][1] + (P[i + 1][1] - P[i][1]) * t]; } } const e = P[P.length - 1]; return [e[0], e[1]]; }
  function waveList(level, w, n) { const L = [], c = (t, k, gap) => { for (let i = 0; i < k; i++) L.push({ t, gap }); }; const boss = level === 5 && w === n;
    c('sold', 6 + 2 * w + level * 3, 22); if (level >= 2 && w >= 2) c('run', 4 + 2 * w + level * 2, 14); if (level >= 3 && w >= 3) c('tank', 1 + (w >> 2) + (level >= 4 ? 1 : 0), 70); if (level >= 4 && w % 3 === 0) c('run', 4, 14); if (boss) { c('tank', 3, 60); L.push({ t: 'boss', gap: 120 }); } return L; }
  function init(seed, level, diff) { const lv = LEVELS[clamp(level - 1, 0, 4)], map = MAPS[level - 1]; const s = { r: seed | 0, t: 0, level, diff, W, H, lv, map, pl: plen(map.path), gold: 190, lives: LM[diff], max: LM[diff], towers: Array(8).fill(null), foes: [], shots: [], wave: 0, n: lv.waves, queue: [], nextAt: 300, spawnAt: 0, meteor: 0, kills: 0, score: 0, done: null, rain: [], early: 0, sel: 0, bl: 0 }; return s; }
  const stat = (t, k) => TOW[t.k][k][Math.min(2, t.lv)];
  function dmgFoe(s, f, d) { const a = EN[f.type].arm || 0; f.hp -= Math.max(1, d - a); f.flash = 3; }
  function step(s, m, a) {
    if (s.done) return; s.t++; const slot = a & 7, type = (a >> 3) & 3; s.sel = slot; s.selType = type;
    // pulsos (borda de subida): só age quando a tecla acabou de ser apertada
    const pv = s.prev | 0; s.prev = m; const rise = (bit) => (m & bit) && !(pv & bit);
    if (rise(A.F)) { const t = s.towers[slot]; if (!t) { const c = TOW[type].cost[0]; if (s.gold >= c) { s.gold -= c; s.towers[slot] = { k: type, lv: 0, cd: 10, spent: c }; if (s.fx) s.fx.push({ k: 'build', slot }); } } else if (t.lv < 2) { const c = TOW[t.k].cost[t.lv + 1]; if (s.gold >= c) { s.gold -= c; t.lv++; t.spent += c; if (s.fx) s.fx.push({ k: 'up', slot }); } } }
    if (rise(A.G)) { const t = s.towers[slot]; if (t) { s.gold += Math.floor(t.spent * 0.6); s.towers[slot] = null; } }
    if (rise(A.S) && s.meteor <= 0) { let best = null, bd = -1; for (const f of s.foes) if (f.d > bd) { bd = f.d; best = f; } if (best) { s.meteor = 1500; const [x, y] = posAt(s, best.d); s.rain.push({ x, y, t: 30 }); for (const f of s.foes) { const [fx, fy] = posAt(s, f.d); if (dist(x, y, fx, fy) < 44) dmgFoe(s, f, 70); } if (s.fx) s.fx.push({ k: 'meteor', x, y }); } }
    if (rise(A.B) && s.wave < s.n && !s.queue.length && s.nextAt - s.t > 60) { s.gold += 12 + Math.min(20, Math.floor((s.nextAt - s.t) / 30)); s.nextAt = s.t; }
    if (s.meteor > 0) s.meteor--;
    // ondas
    if (!s.queue.length && s.wave < s.n && s.t >= s.nextAt) { s.wave++; const list = waveList(s.level, s.wave, s.n); let at = s.t; s.queue = list.map((e) => { at += e.gap; return { at, t: e.t }; }); s.nextAt = s.t + 900; if (s.fx) s.fx.push({ k: 'wave', n: s.wave }); }
    while (s.queue.length && s.queue[0].at <= s.t) { const q = s.queue.shift(); const e = EN[q.t]; const hp = Math.ceil(e.hp * HM[s.diff] * (1 + 0.4 * (s.level - 1) + 0.1 * s.wave)); s.foes.push({ type: q.t, d: 0, hp, max: hp, slow: 0, flash: 0 }); }
    // torres
    s.towers.forEach((t, i) => { if (!t) return; if (t.cd > 0) { t.cd--; return; } const [tx, ty] = s.map.slots[i], R = stat(t, 'rng'); let best = null, bd = -1; for (const f of s.foes) { if (f.hp <= 0) continue; const [fx, fy] = posAt(s, f.d); if (dist(tx, ty, fx, fy) <= R && f.d > bd) { bd = f.d; best = f; } } if (!best) return; t.cd = stat(t, 'cd'); const d = stat(t, 'dmg'); const [bx, by] = posAt(s, best.d);
      if (t.k === 1) { for (const f of s.foes) { const [fx, fy] = posAt(s, f.d); if (dist(bx, by, fx, fy) < 30) dmgFoe(s, f, d); } } else { dmgFoe(s, best, d); if (t.k === 2) best.slow = 90; }
      s.shots.push({ x1: tx, y1: ty, x2: bx, y2: by, k: t.k, life: 6 }); });
    // inimigos
    for (const f of s.foes) { if (f.flash > 0) f.flash--; const sp = EN[f.type].sp * (1 + 0.07 * (s.level - 1)) * (f.slow > 0 ? 0.5 : 1); if (f.slow > 0) f.slow--; f.d += sp; if (f.d >= s.pl.total) { s.lives -= EN[f.type].life || 1; f.hp = -999; f.leak = true; if (s.fx) s.fx.push({ k: 'leak' }); } }
    for (const f of s.foes) if (f.hp <= 0 && !f.leak && !f.dead) { f.dead = true; s.gold += EN[f.type].gold; s.kills++; s.score += 10; if (s.fx) { const [x, y] = posAt(s, f.d); s.fx.push({ k: 'boom', x, y }); } }
    s.foes = s.foes.filter((f) => f.hp > 0); s.shots = s.shots.filter((z) => --z.life > 0); s.rain = s.rain.filter((z) => --z.t > 0);
    if (s.lives <= 0) { s.done = { win: false, why: 'Os inimigos romperam as defesas.' }; return; }
    if (s.wave >= s.n && !s.queue.length && !s.foes.length) { const lf = s.lives / s.max; s.done = { win: true, why: 'Vale defendido!', stars: 1 + (lf >= 0.6 ? 1 : 0) + (lf >= 0.9 ? 1 : 0) }; }
  }
  function result(s) { if (!s.done) return null; const d = s.done; return { win: d.win, score: s.score + (d.win ? s.lives * 50 + Math.floor(s.gold / 2) : 0), stars: d.win ? d.stars : 0, why: d.why, stats: { abates: s.kills, vidas: Math.max(0, s.lives), ondas: s.wave + '/' + s.n } }; }
  A.register({ id: 'guardioes', name: 'Guardiões do Vale', icon: '🏰', genre: 'Defesa', blurb: 'Construa torres, melhore-as e use o meteoro para segurar 5 vales — até o Ogro Rei.', controls: 'Clique numa vaga para construir (escolha a torre antes) · Clique na torre para melhorá-la (até nível 3) · Escolha a torre nas teclas 1–4 · Vender a torre selecionada: tecla V · Meteoro: tecla M · Chamar a próxima onda antes: tecla N (dá ouro extra)', objective: 'Impeça que os inimigos cheguem ao fim do caminho durante todas as ondas. Cada inimigo que passa custa vidas. Na fase 5 derrote o Ogro Rei.', stars: '⭐ vencer · ⭐⭐ terminar com 60%+ das vidas · ⭐⭐⭐ com 90%+ das vidas', W, H, LEVELS, MAPS, TOW, EN, posAt, init, step, result, maxTicks: 60 * 480 });
})();
