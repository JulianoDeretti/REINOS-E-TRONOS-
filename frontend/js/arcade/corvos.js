// js/arcade/corvos.js — "Voo dos Corvos": nave-dragão de rolagem horizontal. 5 fases com ondas, torres, tanques e um chefe por fase.
(function () {
  const A = (typeof module === 'object' && module.exports) ? require('./core.js') : window.KotArcade; const { rnd, ri, DX, DY, dist, clamp } = A;
  const W = 480, H = 320;
  const LEVELS = [
    { name: 'Planícies do Sul', desc: 'Morcegos e caças. Pegue o ⚡ para melhorar o tiro. Chefe: o Corvo Gigante.', mix: ['bat', 'bat', 'fighter'], boss: 'corvo', reward: 70 },
    { name: 'Floresta Sombria', desc: 'Rasantes vindos de cima e de baixo, torres no chão. Chefe: a Árvore Viva.', mix: ['bat', 'swoop', 'fighter', 'turret'], boss: 'arvore', reward: 100 },
    { name: 'Montanhas Geladas', desc: 'Tanques lançam anéis de tiros: ache as brechas. Chefe: o Golem de Gelo.', mix: ['swoop', 'fighter', 'turret', 'tank'], boss: 'golem', reward: 150 },
    { name: 'Castelo Sombrio', desc: 'Tudo ao mesmo tempo e tiros em espiral. Chefe: o Mago Negro.', mix: ['swoop', 'fighter', 'turret', 'tank', 'bat'], boss: 'mago', reward: 210 },
    { name: 'Covil do Dragão Negro', desc: 'A batalha final: três fases de ataque do Dragão Negro.', mix: ['swoop', 'fighter', 'tank', 'turret'], boss: 'dragao', reward: 350 },
  ];
  const T = { bat: { hp: 1, pts: 10, r: 9 }, fighter: { hp: 3, pts: 25, r: 11 }, swoop: { hp: 2, pts: 20, r: 10 }, turret: { hp: 5, pts: 35, r: 11 }, tank: { hp: 14, pts: 80, r: 16 } };
  const HPM = { facil: 0.8, normal: 1, dificil: 1.3 }, BS = { facil: 0.8, normal: 1, dificil: 1.2 };
  const tri = (t, per, amp) => { const k = ((t % per) + per) % per; const h = per / 2; return (k < h ? k / h : 2 - k / h) * 2 * amp - amp; };
  function build(s, lv) { const ev = []; const n = 12 + lv * 2; let t = 150; const mix = LEVELS[lv - 1].mix;
    for (let i = 0; i < n; i++) { const type = mix[ri(s, mix.length)]; const y = 40 + ri(s, H - 110);
      if (type === 'bat') { const c = 4 + ri(s, 3); for (let k = 0; k < c; k++) ev.push({ at: t + k * 22, type, y, ph: ri(s, 60) }); t += 90; }
      else if (type === 'fighter') { const c = 2 + ri(s, 2); for (let k = 0; k < c; k++) ev.push({ at: t + k * 26, type, y: clamp(y + (k - 1) * 40, 30, H - 40) }); t += 100; }
      else if (type === 'swoop') { const c = 3 + ri(s, 2); const up = ri(s, 2); for (let k = 0; k < c; k++) ev.push({ at: t + k * 24, type, y: up ? 10 : H - 10, up }); t += 100; }
      else if (type === 'turret') { const top = ri(s, 2); ev.push({ at: t, type, y: top ? 26 : H - 26 }); ev.push({ at: t + 70, type, y: top ? 26 : H - 26 }); t += 90; }
      else { ev.push({ at: t, type: 'tank', y: 60 + ri(s, H - 140) }); t += 150; }
      if (i % 5 === 4) ev.push({ at: t, type: 'pow', y: 60 + ri(s, H - 130), k: i % 10 === 4 ? 'bolt' : ri(s, 2) ? 'heart' : 'bomb' });
    } s.bossAt = t + 220; return ev; }
  function init(seed, level, diff) { const s = { r: seed | 0, t: 0, level, diff, W, H, lv: LEVELS[clamp(level - 1, 0, 4)], p: { x: 70, y: 160, lives: 7, inv: 0, cd: 0, pw: 1, bombs: 3, hit: 0 }, sh: [], foes: [], bul: [], pows: [], ev: [], boss: null, bossIn: false, kills: 0, score: 0, done: null, deaths: 0, bombFx: 0 }; s.ev = build(s, level); return s; }
  const T_HP = (s, k) => Math.max(1, Math.ceil(T[k].hp * HPM[s.diff]));
  function enemyShot(s, f, vx, vy) { if (s.bul.length < 240) s.bul.push({ x: f.x, y: f.y, vx: vx * BS[s.diff], vy: vy * BS[s.diff] }); }
  const aimed = (s, f, sp) => { const d = dist(f.x, f.y, s.p.x, s.p.y) || 1; return [(s.p.x - f.x) / d * sp, (s.p.y - f.y) / d * sp]; };
  function spawn(s, e) { if (e.type === 'pow') { s.pows.push({ x: W + 10, y: e.y, k: e.k }); return; } const hp = T_HP(s, e.type); const f = { type: e.type, x: W + 20, y: e.y, hp, max: hp, t: 0, ph: e.ph || 0, up: e.up, cd: 40 + ri(s, 40) }; if (e.type === 'turret') f.x = W + 20; s.foes.push(f); }
  function bossInit(s) { const k = s.lv.boss; const base = { corvo: 70, arvore: 100, golem: 140, mago: 170, dragao: 260 }[k]; const hp = Math.ceil(base * HPM[s.diff]); s.boss = { kind: k, x: W + 60, y: 160, hp, max: hp, t: 0, cd: 60, ang: 0, ph: 1, r: 26 }; s.bossIn = true; s.bul.length = 0; if (s.fx) s.fx.push({ k: 'boss' }); }
  function bossStep(s) { const b = s.boss; b.t++; if (b.x > 380) { b.x -= 1.4; return; } b.y = 160 + tri(b.t, 240, 90); const pct = b.hp / b.max; b.ph = pct > 0.6 ? 1 : pct > 0.3 ? 2 : 3; b.cd--; if (b.cd > 0) return;
    const ring = (n, sp, off) => { for (let i = 0; i < n; i++) { const d = (Math.floor(i * 32 / n) + off) & 31; enemyShot(s, b, DX[d] * sp, DY[d] * sp); } };
    switch (b.kind) {
      case 'corvo': if (b.ph === 1) { const [vx, vy] = aimed(s, b, 2.6); for (let k = -1; k <= 1; k++) enemyShot(s, b, vx, vy + k * 0.7); b.cd = 70; } else { ring(8, 2, b.t & 3); b.cd = b.ph === 2 ? 80 : 60; if (b.ph === 3) { const [vx, vy] = aimed(s, b, 3); enemyShot(s, b, vx, vy); } } break;
      case 'arvore': { for (let k = 0; k < 4; k++) enemyShot(s, b, -2.2, (k - 1.5) * 0.9); b.cd = b.ph === 1 ? 80 : 55; if (b.ph >= 2) { const [vx, vy] = aimed(s, b, 3); enemyShot(s, b, vx, vy); } if (b.ph === 3 && s.foes.length < 6) s.foes.push({ type: 'bat', x: b.x - 20, y: b.y, hp: T_HP(s, 'bat'), max: 1, t: 0, ph: b.t, cd: 999 }); break; }
      case 'golem': ring(b.ph === 1 ? 10 : 14, 1.9, (b.t >> 3) & 3); b.cd = b.ph === 3 ? 55 : 85; if (b.ph >= 2) { const [vx, vy] = aimed(s, b, 3.2); enemyShot(s, b, vx, vy); } break;
      case 'mago': b.ang = (b.ang + 3) & 31; for (let k = 0; k < (b.ph === 1 ? 2 : 3); k++) { const d = (b.ang + k * (32 / (b.ph === 1 ? 2 : 3)) | 0) & 31; enemyShot(s, b, DX[d] * 2.1, DY[d] * 2.1); } b.cd = b.ph === 3 ? 6 : 9; break;
      case 'dragao': if (b.ph === 1) { const [vx, vy] = aimed(s, b, 3); for (let k = -2; k <= 2; k++) enemyShot(s, b, vx, vy + k * 0.55); b.cd = 60; } else if (b.ph === 2) { b.ang = (b.ang + 2) & 31; for (let k = 0; k < 4; k++) { const d = (b.ang + k * 8) & 31; enemyShot(s, b, DX[d] * 2.2, DY[d] * 2.2); } b.cd = 8; } else { if ((b.t % 180) < 90) { b.ang = (b.ang + 3) & 31; for (let k = 0; k < 4; k++) { const d = (b.ang + k * 8) & 31; enemyShot(s, b, DX[d] * 2.4, DY[d] * 2.4); } b.cd = 6; } else { ring(12, 2.2, b.t & 7); const [vx, vy] = aimed(s, b, 3.4); enemyShot(s, b, vx, vy); b.cd = 50; } } break;
    } }
  function hurt(s) { const p = s.p; if (p.inv > 0) return; p.lives--; p.inv = 120; p.hit = 20; p.pw = Math.max(1, p.pw - 1); s.deaths++; s.bul.length = 0; if (s.fx) s.fx.push({ k: 'hurt', x: p.x, y: p.y }); }
  function step(s, m, a) {
    if (s.done) return; s.t++; const p = s.p;
    let dx = (m & A.R ? 1 : 0) - (m & A.L ? 1 : 0), dy = (m & A.D ? 1 : 0) - (m & A.U ? 1 : 0); if (dx && dy) { dx *= 0.7071; dy *= 0.7071; } p.x = clamp(p.x + dx * 2.7, 12, W - 90); p.y = clamp(p.y + dy * 2.7, 14, H - 14); if (p.inv > 0) p.inv--; if (p.hit > 0) p.hit--; if (p.cd > 0) p.cd--;
    if ((m & A.F) && p.cd <= 0) { p.cd = p.pw >= 3 ? 7 : 9; const lines = p.pw === 1 ? [0] : p.pw === 2 ? [-6, 6] : [-8, 0, 8]; for (const o of lines) s.sh.push({ x: p.x + 14, y: p.y + o, vx: 8, vy: p.pw >= 3 && o ? o * 0.06 : 0 }); }
    if ((m & A.B) && p.bombs > 0 && !s.bombLock) { p.bombs--; s.bombLock = 30; s.bul.length = 0; s.bombFx = 14; for (const f of s.foes) f.hp -= 6; if (s.boss && s.boss.x <= 380) s.boss.hp -= 14; if (s.fx) s.fx.push({ k: 'bomb' }); } if (s.bombLock > 0) s.bombLock--; if (s.bombFx > 0) s.bombFx--;
    while (s.ev.length && s.ev[0].at <= s.t) spawn(s, s.ev.shift());
    if (!s.bossIn && !s.ev.length && s.t >= s.bossAt) bossInit(s);
    for (const b of s.sh) { b.x += b.vx; b.y += b.vy; if (b.x > W + 10 || b.y < -10 || b.y > H + 10) b.dead = true; else { for (const f of s.foes) if (!b.dead && f.hp > 0 && dist(b.x, b.y, f.x, f.y) < T[f.type].r + 4) { f.hp--; b.dead = true; f.flash = 3; } if (!b.dead && s.boss && s.boss.hp > 0 && dist(b.x, b.y, s.boss.x, s.boss.y) < s.boss.r + 6 && s.boss.x <= 400) { s.boss.hp--; b.dead = true; s.boss.flash = 3; } } }
    s.sh = s.sh.filter((b) => !b.dead);
    for (const f of s.foes) { f.t++; if (f.flash > 0) f.flash--; const tp = f.type;
      if (tp === 'bat') { f.x -= 2; f.y += tri(f.t + f.ph, 70, 1) * 1.6; }
      else if (tp === 'fighter') { f.x -= f.t < 60 ? 1.6 : 0.9; f.cd--; if (f.cd <= 0) { f.cd = 85; const [vx, vy] = aimed(s, f, 2.6); enemyShot(s, f, vx, vy); } }
      else if (tp === 'swoop') { f.x -= 2.2; f.y += (f.up ? 1 : -1) * (f.t < 50 ? 1.5 : -0.4); }
      else if (tp === 'turret') { f.x -= 1; f.cd--; if (f.cd <= 0) { f.cd = 100; const [vx, vy] = aimed(s, f, 2.4); for (let k = -1; k <= 1; k++) enemyShot(s, f, vx, vy + k * 0.6); } }
      else if (tp === 'tank') { f.x -= f.t < 100 ? 0.8 : 0.3; f.cd--; if (f.cd <= 0) { f.cd = 120; for (let i = 0; i < 8; i++) { const d = (i * 4 + (f.t >> 4)) & 31; enemyShot(s, f, DX[d] * 1.8, DY[d] * 1.8); } } }
      if (f.x < -30 || f.y < -30 || f.y > H + 30) f.gone = true; if (dist(f.x, f.y, p.x, p.y) < T[tp].r + 8) { hurt(s); if (tp !== 'tank') f.hp = 0; } }
    for (const f of s.foes) if (f.hp <= 0 && !f.dead) { f.dead = true; s.kills++; s.score += T[f.type].pts; if (s.fx) s.fx.push({ k: 'boom', x: f.x, y: f.y }); }
    s.foes = s.foes.filter((f) => !f.dead && !f.gone);
    if (s.boss) { if (s.boss.flash > 0) s.boss.flash--; bossStep(s); if (dist(s.boss.x, s.boss.y, p.x, p.y) < s.boss.r + 8 && s.boss.x <= 400) hurt(s); if (s.boss.hp <= 0) { s.score += 1000 + s.level * 200; s.bul.length = 0; const hp = p.lives; s.done = { win: true, stars: 1 + (s.deaths <= 2 ? 1 : 0) + (s.deaths === 0 ? 1 : 0), why: 'Chefe derrotado!' }; return; } }
    for (const b of s.bul) { b.x += b.vx; b.y += b.vy; if (b.x < -10 || b.x > W + 10 || b.y < -10 || b.y > H + 10) b.dead = true; else if (dist(b.x, b.y, p.x, p.y) < 5.5) { b.dead = true; hurt(s); } }
    s.bul = s.bul.filter((b) => !b.dead);
    for (const w of s.pows) { w.x -= 1.2; if (dist(w.x, w.y, p.x, p.y) < 16) { w.got = true; if (w.k === 'bolt') p.pw = Math.min(3, p.pw + 1); else if (w.k === 'heart') p.lives = Math.min(5, p.lives + 1); else p.bombs = Math.min(4, p.bombs + 1); if (s.fx) s.fx.push({ k: 'pow', k2: w.k }); } if (w.x < -20) w.got = true; }
    s.pows = s.pows.filter((w) => !w.got);
    if (p.lives <= 0) s.done = { win: false, stars: 0, why: 'O dragão caiu.' };
  }
  function result(s) { if (!s.done) return null; const d = s.done; const sc = s.score + (d.win ? s.p.lives * 150 : 0); return { win: d.win, score: sc, stars: d.stars, why: d.why, stats: { abates: s.kills, vidas: Math.max(0, s.p.lives), acertos: s.deaths } }; }
  A.register({ id: 'corvos', name: 'Voo dos Corvos', icon: '🐉', genre: 'Nave', blurb: 'Voe com seu dragão, desvie das balas e derrube o chefe de cada uma das 5 fases.', controls: 'Mover: WASD/setas · Atirar: segurar Espaço/J · Bomba: B/K (limpa os tiros e fere os inimigos)', objective: 'Chegue ao chefe de cada fase e derrube-o sem perder as 5 vidas. Pegue ⚡ (tiro melhor), ❤️ (vida) e 💣 (bomba).', stars: '⭐ vencer · ⭐⭐ levando até 2 acertos · ⭐⭐⭐ sem ser acertado', W, H, LEVELS, init, step, result, maxTicks: 60 * 360 });
})();
