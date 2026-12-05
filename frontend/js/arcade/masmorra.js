// js/arcade/masmorra.js — "Masmorra dos Tesouros": plataforma lateral. Corra, pule, ataque com a espada, pise nos inimigos, colete moedas e chegue à porta. A fase 5 tem um chefe.
(function () {
  const A = (typeof module === 'object' && module.exports) ? require('./core.js') : window.KotArcade; const { rnd, ri, clamp } = A; const W = 480, H = 320, TS = 16, TH = 20;
  const LEVELS = [
    { name: 'Entrada da Caverna', desc: 'Corredores, buracos e degraus. Pegue as moedas e chegue à porta.', reward: 70, mix: ['flat', 'gap', 'step'], mobs: ['slime'] }, { name: 'Poços de Espinhos', desc: 'Espinhos no chão e lesmas patrulhando. Pule na hora certa!', reward: 100, mix: ['flat', 'gap', 'step', 'spikes'], mobs: ['slime'] },
    { name: 'Pontes Suspensas', desc: 'Plataformas sobre o abismo e esqueletos que atiram ossos.', reward: 150, mix: ['flat', 'gap', 'spikes', 'plat', 'step'], mobs: ['slime', 'skel'] }, { name: 'Covil dos Morcegos', desc: 'Morcegos voam em ondas e há torres para escalar.', reward: 210, mix: ['flat', 'gap', 'spikes', 'plat', 'tower', 'step'], mobs: ['slime', 'skel', 'bat'] },
    { name: 'O Golem de Pedra', desc: 'Cruze a masmorra e enfrente o Golem: ele pula e cria ondas de choque.', reward: 350, mix: ['flat', 'gap', 'spikes', 'plat', 'tower', 'step'], mobs: ['slime', 'skel', 'bat'], boss: true },
  ];
  const HM = { facil: 0.8, normal: 1, dificil: 1.3 }, LIV = { facil: 4, normal: 3, dificil: 3 };
  const tri = (t, per, amp) => { const k = ((t % per) + per) % per; const h = per / 2; return (k < h ? k / h : 2 - k / h) * 2 * amp - amp; };
  function gen(s, lv, level) {
    const Wt = 80 + 26 * level, T = new Uint8Array(Wt * TH); const set = (x, y, v) => { if (x >= 0 && x < Wt && y >= 0 && y < TH) T[y * Wt + x] = v; }; const col = (x, top) => { for (let y = top; y < TH; y++) set(x, y, 1); };
    const coins = [], mobs = [], checks = []; let x = 0, g = 16; const addCoin = (cx, cy) => coins.push({ x: cx * TS + 8, y: cy * TS + 8, got: false });
    for (; x < 10; x++) col(x, g); const endX = Wt - (lv.boss ? 34 : 14);
    while (x < endX) { const type = lv.mix[ri(s, lv.mix.length)]; const len = 5 + ri(s, 7);
      if (type === 'flat') { for (let i = 0; i < len; i++, x++) { col(x, g); if (i % 3 === 1 && rnd(s) < 0.6) addCoin(x, g - 2); } if (len > 6 && rnd(s) < 0.8) { const m = lv.mobs[ri(s, lv.mobs.length)]; if (m !== 'bat') mobs.push({ k: m, x: (x - len / 2) * TS, y: (g - 1) * TS, x0: (x - len) * TS, x1: (x - 1) * TS }); else mobs.push({ k: 'bat', x: (x - 3) * TS, y: (g - 5) * TS, x0: (x - 3) * TS, y0: (g - 5) * TS }); } }
      else if (type === 'gap') { const w = 2 + ri(s, 2); for (let i = 0; i < 3; i++, x++) col(x, g); for (let i = 0; i < w; i++, x++) { if (i === Math.floor(w / 2)) addCoin(x, g - 4); } for (let i = 0; i < 3; i++, x++) col(x, g); }
      else if (type === 'step') { const ng = clamp(g + (rnd(s) < 0.5 ? -1 : 1) * (1 + ri(s, 2)), 12, 17); for (let i = 0; i < len; i++, x++) { col(x, ng); if (i === 2) addCoin(x, ng - 2); } g = ng; }
      else if (type === 'spikes') { for (let i = 0; i < 3; i++, x++) col(x, g); const w = 2 + ri(s, 2); for (let i = 0; i < w; i++, x++) { col(x, g); set(x, g - 1, 2); if (i === 0) addCoin(x, g - 3); } for (let i = 0; i < 3; i++, x++) col(x, g); }
      else if (type === 'plat') { for (let i = 0; i < 3; i++, x++) col(x, g); const n = 3 + ri(s, 3); let py = g - 3; for (let k = 0; k < n; k++) { const w = 2 + ri(s, 2); for (let i = 0; i < w; i++) { set(x + i, py, 1); } addCoin(x + 1, py - 2); x += w + 2 + ri(s, 2); py = clamp(py + (ri(s, 3) - 1) * 2, g - 5, g - 2); } for (let i = 0; i < 3; i++, x++) col(x, g); }
      else if (type === 'tower') { for (let i = 0; i < 3; i++, x++) col(x, g); const h = 2 + ri(s, 2); col(x, g - h); col(x + 1, g - h); addCoin(x, g - h - 2); x += 2; for (let i = 0; i < 3; i++, x++) col(x, g); }
      if (x % 28 < 6 && (!checks.length || x - checks[checks.length - 1] > 40)) checks.push(x * TS); }
    for (; x < Wt; x++) col(x, g);
    for (let xx = Wt - 10; xx < Wt; xx++) { for (let y = 0; y < g; y++) set(xx, y, 0); col(xx, g); } /* última parte sempre plana: a porta nunca fica num buraco */
    const door = { x: (Wt - 5) * TS, y: (g - 2) * TS }; let boss = null; if (lv.boss) { boss = { x: (endX + 22) * TS, y: (g - 3) * TS, vx: 0, vy: 0, hp: Math.ceil(14 * HM[s.diff]), max: Math.ceil(14 * HM[s.diff]), t: 0, inv: 0, face: -1, air: false, wave: 0, aL: endX * TS }; door.x = (Wt - 4) * TS; }
    return { Wt, T, coins, mobs, door, boss, checks: [0].concat(checks), ground: g };
  }
  function init(seed, level, diff) { const lv = LEVELS[clamp(level - 1, 0, 4)]; const s = { r: seed | 0, t: 0, level, diff, W, H, lv, TS, TH }; const L = gen(s, lv, level); Object.assign(s, L);
    s.mobs = L.mobs.map((m) => ({ ...m, vx: m.k === 'slime' ? 0.5 : m.k === 'skel' ? 0.35 : 0, vy: 0, hp: m.k === 'skel' ? 2 : 1, cd: 60 + ri(s, 60), dead: false, face: -1 })); s.bones = []; s.waves = [];
    s.p = { x: 24, y: (L.ground - 1) * TS, vx: 0, vy: 0, hp: 5, face: 1, ground: false, coy: 0, jb: 0, sw: 0, swcd: 0, inv: 0, jh: false }; s.lives = LIV[diff]; s.check = 0; s.coinsGot = 0; s.kills = 0; s.deaths = 0; s.done = null; s.camX = 0; s.prev = 0; s.score = 0; return s; }
  const solid = (s, tx, ty) => (ty >= TH ? false : (tx < 0 || tx >= s.Wt) ? tx < 0 : ty < 0 ? false : s.T[ty * s.Wt + tx] === 1);
  const spike = (s, tx, ty) => tx >= 0 && tx < s.Wt && ty >= 0 && ty < TH && s.T[ty * s.Wt + tx] === 2;
  function boxHit(s, x, y, w, h) { for (let ty = Math.floor(y / TS); ty <= Math.floor((y + h - 0.01) / TS); ty++) for (let tx = Math.floor(x / TS); tx <= Math.floor((x + w - 0.01) / TS); tx++) if (solid(s, tx, ty)) return true; return false; }
  function moveBody(s, b, w, h) { b.x += b.vx; if (boxHit(s, b.x, b.y, w, h)) { b.x -= b.vx; const sg = Math.sign(b.vx) || 1; while (!boxHit(s, b.x + sg * 0.5, b.y, w, h)) b.x += sg * 0.5; b.vx = 0; b.wall = true; } else b.wall = false;
    b.y += b.vy; b.grounded = false; if (boxHit(s, b.x, b.y, w, h)) { const sg = Math.sign(b.vy) || 1; b.y -= b.vy; while (!boxHit(s, b.x, b.y + sg * 0.5, w, h)) b.y += sg * 0.5; if (b.vy > 0) b.grounded = true; b.vy = 0; } }
  function die(s) { s.deaths++; s.lives--; if (s.fx) s.fx.push({ k: 'die' }); if (s.lives <= 0) { s.done = { win: false, why: 'Acabaram as vidas.' }; return; } const c = s.checks[s.check]; const p = s.p; p.x = c + 8; p.y = (s.ground - 6) * TS; p.vx = p.vy = 0; p.hp = 3; p.inv = 120; for (let y = 0; y < TH; y++) { /* acha o chão sob o checkpoint */ if (solid(s, Math.floor(p.x / TS), y)) { p.y = (y - 1) * TS - 2; break; } } }
  function hurt(s, dir) { const p = s.p; if (p.inv > 0) return; p.hp--; p.inv = 90; p.vy = -4; p.vx = dir * 2.5; if (s.fx) s.fx.push({ k: 'hurt' }); if (p.hp <= 0) die(s); }
  function step(s, m, a) {
    if (s.done) return; s.t++; const p = s.p; const pv = s.prev; s.prev = m; const rise = (bit) => (m & bit) && !(pv & bit);
    const dx = (m & A.R ? 1 : 0) - (m & A.L ? 1 : 0); if (dx) p.face = dx; const acc = p.ground ? 0.5 : 0.3; if (dx) p.vx = clamp(p.vx + dx * acc, -2.1, 2.1); else p.vx *= p.ground ? 0.7 : 0.92; if (Math.abs(p.vx) < 0.05) p.vx = 0;
    if (rise(A.U)) p.jb = 6; if (p.jb > 0) p.jb--; if (p.ground) p.coy = 6; else if (p.coy > 0) p.coy--;
    if (p.jb > 0 && p.coy > 0) { p.vy = -7.6; p.jb = 0; p.coy = 0; p.ground = false; if (s.fx) s.fx.push({ k: 'jump' }); } if (!(m & A.U) && p.vy < -3) p.vy = -3;
    p.vy = Math.min(9, p.vy + 0.42); const pb = { x: p.x, y: p.y, vx: p.vx, vy: p.vy }; moveBody(s, pb, 10, 14); p.x = pb.x; p.y = pb.y; p.vx = pb.vx; p.vy = pb.vy; p.ground = pb.grounded; p.x = Math.max(0, p.x);
    if (p.inv > 0) p.inv--; if (p.swcd > 0) p.swcd--; if (p.sw > 0) p.sw--; if (rise(A.F) && p.swcd <= 0) { p.sw = 12; p.swcd = 20; if (s.fx) s.fx.push({ k: 'swing' }); }
    if (p.y > TH * TS + 30) die(s); if (s.done) return;
    // espinhos
    const cx = Math.floor((p.x + 5) / TS), cy = Math.floor((p.y + 13) / TS); if (spike(s, cx, cy) || spike(s, Math.floor(p.x / TS), cy)) hurt(s, -p.face);
    // checkpoints
    for (let i = s.check + 1; i < s.checks.length; i++) if (p.x >= s.checks[i]) s.check = i;
    // moedas
    for (const c of s.coins) if (!c.got && Math.abs(c.x - (p.x + 5)) < 10 && Math.abs(c.y - (p.y + 7)) < 12) { c.got = true; s.coinsGot++; s.score += 10; if (s.fx) s.fx.push({ k: 'coin', x: c.x, y: c.y }); }
    const swordBox = p.sw > 0 ? { x: p.face > 0 ? p.x + 8 : p.x - 24, y: p.y - 2, w: 26, h: 18 } : null; const ov = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    // inimigos
    for (const e of s.mobs) { if (e.dead) continue; const w = 12, h = e.k === 'bat' ? 10 : 14;
      if (e.k === 'slime' || e.k === 'skel') { e.vy = Math.min(9, e.vy + 0.42); const sp = e.k === 'slime' ? 0.5 : 0.35; e.vx = e.vx === 0 ? sp : e.vx; const ahead = e.vx > 0 ? e.x + w + 1 : e.x - 1; const ty = Math.floor((e.y + h + 2) / TS); if (e.grounded && (!solid(s, Math.floor(ahead / TS), ty) || e.wall || e.x < e.x0 || e.x > e.x1)) { e.vx = -Math.sign(e.vx) * sp; } const b = { x: e.x, y: e.y, vx: e.vx, vy: e.vy }; moveBody(s, b, w, h); e.x = b.x; e.y = b.y; e.vy = b.vy; e.grounded = b.grounded; if (b.wall) e.vx = -e.vx; e.face = Math.sign(e.vx) || e.face;
        if (e.k === 'skel') { e.cd--; if (e.cd <= 0 && Math.abs(p.x - e.x) < 140 && Math.abs(p.y - e.y) < 24) { e.cd = 130; s.bones.push({ x: e.x + 6, y: e.y + 4, vx: (p.x > e.x ? 1 : -1) * 1.8, life: 140 }); } } }
      else if (e.k === 'bat') { e.x = e.x0 + tri(s.t + e.x0, 240, 48); e.y = e.y0 + tri(s.t + 60, 90, 14); }
      const eb = { x: e.x, y: e.y, w, h };
      if (swordBox && ov(swordBox, eb) && !e.hitT) { e.hp--; e.hitT = 14; if (e.hp <= 0) { e.dead = true; s.kills++; s.score += 20; if (s.fx) s.fx.push({ k: 'boom', x: e.x, y: e.y }); } } if (e.hitT > 0) e.hitT--;
      if (!e.dead && ov({ x: p.x, y: p.y, w: 10, h: 14 }, eb)) { if (p.vy > 1 && p.y + 14 < e.y + 8) { e.hp--; p.vy = -5.5; if (e.hp <= 0) { e.dead = true; s.kills++; s.score += 20; if (s.fx) s.fx.push({ k: 'boom', x: e.x, y: e.y }); } else e.hitT = 14; } else hurt(s, p.x < e.x ? -1 : 1); } }
    for (const b of s.bones) { b.x += b.vx; b.life--; if (Math.abs(b.x - (p.x + 5)) < 8 && Math.abs(b.y - (p.y + 7)) < 9) { hurt(s, -Math.sign(b.vx)); b.life = 0; } if (solid(s, Math.floor(b.x / TS), Math.floor(b.y / TS))) b.life = 0; } s.bones = s.bones.filter((b) => b.life > 0);
    // chefe
    const B = s.boss; if (B && B.hp > 0) { B.t++; if (B.inv > 0) B.inv--; B.vy = Math.min(9, B.vy + 0.42); const sp = B.hp < B.max / 2 ? 0.95 : 0.65; if (!B.air) { B.face = p.x < B.x ? -1 : 1; B.vx = Math.abs(p.x - B.x) > 24 ? B.face * sp : 0; } if (B.grounded && B.t % (B.hp < B.max / 2 ? 110 : 160) === 0) { B.vy = -8.2; B.air = true; B.vx = B.face * 1.2; } const bb = { x: B.x, y: B.y, vx: B.vx, vy: B.vy }; const wasAir = B.air; moveBody(s, bb, 28, 32); B.x = clamp(bb.x, B.aL, B.aL + 31 * TS - 40); B.y = bb.y; B.vy = bb.vy; B.grounded = bb.grounded; if (B.grounded && wasAir && B.vy === 0 && B.air) { B.air = false; s.waves.push({ x: B.x, y: B.y + 22, vx: -2.2, life: 110 }, { x: B.x + 28, y: B.y + 22, vx: 2.2, life: 110 }); if (s.fx) s.fx.push({ k: 'slam' }); }
      const box = { x: B.x, y: B.y, w: 28, h: 32 }; if (swordBox && ov(swordBox, box) && B.inv <= 0) { B.hp--; B.inv = 22; if (s.fx) s.fx.push({ k: 'bosshit' }); }
      if (ov({ x: p.x, y: p.y, w: 10, h: 14 }, box)) { if (p.vy > 1 && p.y + 14 < B.y + 12 && B.inv <= 0) { B.hp -= 2; B.inv = 30; p.vy = -6.5; } else hurt(s, p.x < B.x ? -1 : 1); } if (B.hp <= 0) { s.score += 500; s.kills++; if (s.fx) s.fx.push({ k: 'bossdead' }); } }
    for (const w of s.waves) { w.x += w.vx; w.life--; if (Math.abs(w.x - (p.x + 5)) < 7 && p.y + 14 > w.y - 6 && p.y < w.y + 8) { hurt(s, -Math.sign(w.vx)); w.life = 0; } } s.waves = s.waves.filter((w) => w.life > 0);
    // porta
    const open = !s.boss || s.boss.hp <= 0; if (open && Math.abs(p.x + 5 - (s.door.x + 8)) < 12 && Math.abs(p.y - s.door.y) < 28) { const tot = s.coins.length || 1; const f = s.coinsGot / tot; s.done = { win: true, why: 'Você chegou à porta!', stars: 1 + (f >= 0.7 ? 1 : 0) + (f >= 0.95 && s.deaths === 0 ? 1 : 0) }; }
  }
  function result(s) { if (!s.done) return null; const d = s.done; return { win: d.win, score: s.score + (d.win ? s.lives * 200 + Math.max(0, 3000 - s.t) : 0), stars: d.win ? d.stars : 0, why: d.why, stats: { moedas: s.coinsGot + '/' + s.coins.length, abates: s.kills, mortes: s.deaths } }; }
  A.register({ id: 'masmorra', name: 'Masmorra dos Tesouros', icon: '🗡️', genre: 'Plataforma', blurb: 'Corra, pule, lute e colete tesouros em 5 masmorras, até o Golem de Pedra.', controls: 'Mover: ←/→ ou A/D · Pular: ↑/W (segure para pular mais alto) · Espada: J/Espaço · Pise nos inimigos para derrotá-los', objective: 'Chegue à porta de cada masmorra recolhendo moedas, sem perder as vidas. Caiu num buraco ou perdeu os 3 corações? Volta ao último checkpoint 🚩. Na fase 5, derrote o Golem antes de usar a porta.', stars: '⭐ chegar à porta · ⭐⭐ 70%+ das moedas · ⭐⭐⭐ 95%+ das moedas sem morrer', W, H, LEVELS, init, step, result, maxTicks: 60 * 420 });
})();
