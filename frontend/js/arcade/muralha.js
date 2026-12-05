// js/arcade/muralha.js — "Defesa da Muralha": atirador de cima. Defenda o portão com arcos, esquiva e chuva de flechas contra 5 fases (a última com chefe).
(function () {
  const A = (typeof module === 'object' && module.exports) ? require('./core.js') : window.KotArcade; const { rnd, ri, DX, DY, dist, clamp } = A;
  const W = 480, H = 320, GX = 240, GY = 300;
  const LEVELS = [
    { name: 'Portão de Madeira', desc: 'Goblins batem no portão. Atire neles antes que cheguem!', waves: [{ gob: 6 }, { gob: 8 }, { gob: 11 }], reward: 60 },
    { name: 'Chuva de Flechas', desc: 'Arqueiros inimigos miram no portão e em você. Cuidado com o campo aberto.', waves: [{ gob: 6, arch: 2 }, { gob: 8, arch: 3 }, { gob: 9, arch: 4 }], reward: 90 },
    { name: 'Os Brutamontes', desc: 'Brutos aguentam muitas flechas e arrombam o portão. Foco neles!', waves: [{ gob: 8, brute: 1 }, { gob: 6, arch: 3, brute: 2 }, { gob: 10, brute: 3, arch: 3 }], reward: 130 },
    { name: 'Bombardeiros', desc: 'Barris-bomba correm até o portão e explodem. Abata-os de longe!', waves: [{ gob: 8, bomb: 3 }, { arch: 4, bomb: 5, brute: 2 }, { gob: 10, bomb: 6, brute: 3, arch: 3 }], reward: 180 },
    { name: 'O Rei Troll', desc: 'O chefe final: invoca goblins, marcha até o portão e fica furioso com metade da vida.', waves: [{ gob: 8, arch: 3 }, { brute: 3, bomb: 4 }, { troll: 1 }], reward: 300 },
  ];
  const T = { gob: { hp: 3, sp: 0.75, dmg: 2, r: 8, pts: 10 }, arch: { hp: 2, sp: 0.55, dmg: 0, r: 8, pts: 15 }, brute: { hp: 14, sp: 0.38, dmg: 6, r: 12, pts: 40 }, bomb: { hp: 2, sp: 1.25, dmg: 0, r: 8, pts: 20 }, troll: { hp: 100, sp: 0.3, dmg: 6, r: 22, pts: 500 } };
  const HPM = { facil: 0.8, normal: 1, dificil: 1.35 }, SPM = { facil: 0.9, normal: 1, dificil: 1.15 };
  function init(seed, level, diff) {
    const lv = LEVELS[clamp(level - 1, 0, 4)]; const s = { r: seed | 0, t: 0, level, diff, W, H, p: { x: GX, y: 240, hp: 13, cd: 0, inv: 0, dash: 0, dashCd: 0, rapid: 0, spread: 0, ult: 0, face: 24, dx: 0, dy: 0 }, gate: { hp: 100, max: 100 }, arrows: [], shots: [], foes: [], picks: [], queue: [], wave: -1, pause: 60, kills: 0, score: 0, done: null, lv, hit: 0 };
    return s;
  }
  function startWave(s) { s.wave++; const w = s.lv.waves[s.wave]; const q = []; let off = 0; for (const k of Object.keys(w)) for (let i = 0; i < w[k]; i++) { off += 18 + ri(s, 30); q.push({ at: s.t + off, type: k }); } q.sort((a, b) => a.at - b.at); s.queue = q; s.big = s.wave + 1; if (s.fx) s.fx.push({ k: 'wave', n: s.wave + 1, of: s.lv.waves.length }); }
  function spawn(s, type) { const d = T[type]; const side = ri(s, 5); let x, y; if (side < 3) { x = 30 + rnd(s) * (W - 60); y = -14; } else if (side === 3) { x = -14; y = 20 + rnd(s) * 120; } else { x = W + 14; y = 20 + rnd(s) * 120; } const hp = Math.ceil(d.hp * HPM[s.diff]); s.foes.push({ type, x, y, hp, max: hp, cd: 30 + ri(s, 60), at: 0, ph: 0, sum: 240, enr: 0 }); }
  const dmgPlayer = (s, n) => { if (s.p.inv > 0 || s.p.dash > 0) return; s.p.hp -= n; s.p.inv = 45; s.hit = 10; if (s.fx) s.fx.push({ k: 'hurt', x: s.p.x, y: s.p.y }); };
  function killFoe(s, f) { s.kills++; s.score += T[f.type].pts; s.p.ult = Math.min(100, s.p.ult + (f.type === 'troll' ? 0 : 4)); if (s.fx) s.fx.push({ k: 'boom', x: f.x, y: f.y, t: f.type }); if (f.type !== 'troll' && rnd(s) < 0.13) { const q = rnd(s); s.picks.push({ x: f.x, y: f.y, k: q < 0.4 ? 'heart' : q < 0.7 ? 'rapid' : 'spread', ttl: 600 }); } }
  function step(s, m, a) {
    if (s.done) return; s.t++; const p = s.p;
    // jogador
    let dx = (m & A.R ? 1 : 0) - (m & A.L ? 1 : 0), dy = (m & A.D ? 1 : 0) - (m & A.U ? 1 : 0); if (dx && dy) { dx *= 0.7071; dy *= 0.7071; }
    if (p.dash > 0) { p.dash--; p.x += p.dx * 5; p.y += p.dy * 5; } else { if ((m & A.B) && p.dashCd <= 0 && (dx || dy)) { p.dash = 8; p.dashCd = 70; p.dx = dx; p.dy = dy; } else { p.x += dx * 2.3; p.y += dy * 2.3; } }
    if (p.dashCd > 0) p.dashCd--; p.x = clamp(p.x, 10, W - 10); p.y = clamp(p.y, 20, H - 40); if (p.inv > 0) p.inv--; if (s.hit > 0) s.hit--; p.face = a;
    if (p.rapid > 0) p.rapid--; if (p.spread > 0) p.spread--; if (p.cd > 0) p.cd--;
    if ((m & A.F) && p.cd <= 0) { p.cd = p.rapid > 0 ? 7 : 14; const dirs = p.spread > 0 ? [(a + 31) & 31, a, (a + 1) & 31] : [a]; for (const d of dirs) s.arrows.push({ x: p.x, y: p.y, vx: DX[d] * 7, vy: DY[d] * 7, life: 70 }); }
    if ((m & A.S) && p.ult >= 100) { p.ult = 0; if (s.fx) s.fx.push({ k: 'rain' }); for (const f of s.foes) { f.hp -= f.type === 'troll' ? 12 : 7; } s.rain = 20; }
    // ondas
    if (s.wave < s.lv.waves.length) { if (!s.queue.length && !s.foes.length) { if (s.pause > 0) s.pause--; else if (s.wave + 1 < s.lv.waves.length) { startWave(s); s.pause = 90; } else if (s.wave + 1 === s.lv.waves.length && s.wave >= 0) { s.over = true; } else if (s.wave < 0) { startWave(s); } } }
    if (s.wave < 0 && s.pause > 0) { s.pause--; if (s.pause === 0) startWave(s); }
    while (s.queue.length && s.queue[0].at <= s.t) spawn(s, s.queue.shift().type);
    // flechas do jogador
    for (const ar of s.arrows) { ar.x += ar.vx; ar.y += ar.vy; ar.life--; for (const f of s.foes) { if (f.hp > 0 && !ar.dead && dist(ar.x, ar.y, f.x, f.y) < T[f.type].r + 3) { f.hp -= 1; ar.dead = true; f.flash = 4; } } if (ar.x < -10 || ar.x > W + 10 || ar.y < -30 || ar.y > H + 10 || ar.life <= 0) ar.dead = true; }
    s.arrows = s.arrows.filter((z) => !z.dead);
    // inimigos
    for (const f of s.foes) { if (f.hp <= 0) continue; const d = T[f.type]; let sp = d.sp * SPM[s.diff]; if (f.type === 'troll' && f.hp < f.max / 2) sp *= 1.7; if (f.flash > 0) f.flash--;
      const atGate = f.y >= GY - 22 && Math.abs(f.x - GX) < 70;
      if (f.type === 'arch') { const dg = dist(f.x, f.y, GX, GY); if (dg > 140) { const nx = (GX - f.x) / dg, ny = (GY - f.y) / dg; f.x += nx * sp; f.y += ny * sp; } f.cd--; if (f.cd <= 0) { f.cd = 110 - (s.diff === 'dificil' ? 25 : 0); const tg = f.ph++ % 2 ? { x: p.x, y: p.y } : { x: GX, y: GY }; const dd = dist(f.x, f.y, tg.x, tg.y) || 1; s.shots.push({ x: f.x, y: f.y, vx: (tg.x - f.x) / dd * 2.8, vy: (tg.y - f.y) / dd * 2.8, toGate: tg.x === GX && tg.y === GY, life: 200 }); } continue; }
      if (!atGate) { const tx = GX + (f.type === 'brute' || f.type === 'troll' ? 0 : ((f.x > GX ? 1 : -1) * 20)), dd = dist(f.x, f.y, tx, GY - 18) || 1; f.x += (tx - f.x) / dd * sp; f.y += (GY - 18 - f.y) / dd * sp; }
      else { f.cd--; if (f.type === 'bomb') { s.gate.hp -= 22; f.hp = 0; s.big2 = 8; if (s.fx) s.fx.push({ k: 'blast', x: f.x, y: f.y }); continue; } if (f.cd <= 0) { f.cd = f.type === 'troll' ? 55 : 40; s.gate.hp -= d.dmg; if (s.fx) s.fx.push({ k: 'gate', x: f.x, y: GY }); } }
      if (f.type === 'bomb' && dist(f.x, f.y, p.x, p.y) < 14) { f.hp = 0; dmgPlayer(s, 3); if (s.fx) s.fx.push({ k: 'blast', x: f.x, y: f.y }); }
      else if (dist(f.x, f.y, p.x, p.y) < d.r + 7 && f.type !== 'bomb') { if (!f.hitc || f.hitc <= 0) { dmgPlayer(s, f.type === 'brute' || f.type === 'troll' ? 3 : 1); f.hitc = 50; } }
      if (f.hitc > 0) f.hitc--;
      if (f.type === 'troll') { f.sum--; if (f.sum <= 0) { f.sum = 260; for (let i = 0; i < 3; i++) { s.foes.push({ type: 'gob', x: f.x + (i - 1) * 18, y: f.y + 10, hp: Math.ceil(3 * HPM[s.diff]), max: 3, cd: 30, at: 0, ph: 0, sum: 999, enr: 0 }); } } }
    }
    for (const f of s.foes) if (f.hp <= 0 && !f.dead) { f.dead = true; if (f.type !== 'bomb' || true) killFoe(s, f); }
    s.foes = s.foes.filter((f) => !f.dead);
    // flechas inimigas
    for (const sh of s.shots) { sh.x += sh.vx; sh.y += sh.vy; sh.life--; if (dist(sh.x, sh.y, p.x, p.y) < 8) { dmgPlayer(s, 1); sh.life = 0; } else if (sh.y >= GY - 6 && Math.abs(sh.x - GX) < 60) { s.gate.hp -= 2; sh.life = 0; } }
    s.shots = s.shots.filter((z) => z.life > 0 && z.x > -20 && z.x < W + 20 && z.y > -40 && z.y < H + 20);
    for (const k of s.picks) { k.ttl--; if (dist(k.x, k.y, p.x, p.y) < 14) { if (k.k === 'heart') { p.hp = Math.min(10, p.hp + 3); s.gate.hp = Math.min(s.gate.max, s.gate.hp + 8); } else if (k.k === 'rapid') p.rapid = 600; else p.spread = 600; k.ttl = 0; } }
    s.picks = s.picks.filter((k) => k.ttl > 0); if (s.rain > 0) s.rain--;
    // fim
    if (s.gate.hp <= 0 || p.hp <= 0) { s.done = { win: false, why: s.gate.hp <= 0 ? 'O portão caiu.' : 'Você foi derrotado.' }; return; }
    if (s.over && !s.foes.length && !s.queue.length) { const g = s.gate.hp / s.gate.max, ph = p.hp / 10; s.done = { win: true, why: 'Muralha defendida!' }; s.done.stars = 1 + (g >= 0.5 ? 1 : 0) + (g >= 0.8 && ph >= 0.5 ? 1 : 0); }
  }
  function result(s) { if (!s.done) return null; const d = s.done; const sc = s.score + (d.win ? Math.max(0, s.gate.hp) * 5 + s.p.hp * 10 : 0); return { win: d.win, score: sc, stars: d.win ? d.stars : 0, why: d.why, stats: { kills: s.kills, gate: Math.max(0, s.gate.hp), hp: Math.max(0, s.p.hp) } }; }
  A.register({ id: 'muralha', name: 'Defesa da Muralha', icon: '🏹', genre: 'Tiro', blurb: 'Atire flechas e segure o portão contra 5 fases, até o Rei Troll.', controls: 'Mover: WASD/setas · Mirar: mouse (ou o toque) · Atirar: clique/Espaço · Esquiva: Shift · Chuva de flechas: E (quando a barra encher)', objective: 'Sobreviva a todas as ondas de cada fase sem deixar o portão cair. Na fase 5 derrote o Rei Troll.', stars: '⭐ vencer · ⭐⭐ portão com 50%+ · ⭐⭐⭐ portão com 80%+ e você com metade da vida', W, H, LEVELS, init, step, result, maxTicks: 60 * 220 });
  if (typeof module === 'object') module.exports = A;
})();
