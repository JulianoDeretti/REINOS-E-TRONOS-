// js/arcade/naval.js — "Mar das Tempestades": batalha naval de cima. Vire o navio para encostar de lado, solte a bordada, desvie de rochas e afunde a frota, até o Galeão Negro.
(function () {
  const A = (typeof module === 'object' && module.exports) ? require('./core.js') : window.KotArcade; const { rnd, ri, clamp, dist } = A; const W = 480, H = 320, N = 32;
  const LEVELS = [
    { name: 'Baía Calma', desc: 'Dois veleiros pequenos. Encoste de lado e dispare a bordada.', reward: 70, en: ['sloop', 'sloop'], rocks: 2 },
    { name: 'Ilhas Rochosas', desc: 'Três veleiros e várias rochas: use as ilhas como cobertura.', reward: 100, en: ['sloop', 'sloop', 'sloop'], rocks: 5 },
    { name: 'Forte do Estreito', desc: 'Canhões de forte atiram em você de longe. Passe rápido (turbo) e afunde os navios.', reward: 150, en: ['sloop', 'sloop', 'fort', 'fort'], rocks: 4 },
    { name: 'Frota Pirata', desc: 'Bergantins resistentes, que atiram dos dois lados, e um forte vigiando.', reward: 210, en: ['brig', 'brig', 'sloop', 'sloop', 'fort'], rocks: 5 },
    { name: 'O Galeão Negro', desc: 'Derrote a escolta e depois o Galeão Negro, com leques de balas e bordadas.', reward: 350, en: ['brig', 'brig', 'sloop'], boss: true, rocks: 4 },
  ];
  const EN = { sloop: { hp: 32, sp: 0.95, tr: 0.09, cd: 130, dmg: 5, r: 9, pts: 40 }, brig: { hp: 65, sp: 0.75, tr: 0.07, cd: 115, dmg: 6, r: 11, pts: 80, both: 1 }, fort: { hp: 60, sp: 0, tr: 0, cd: 190, dmg: 5, r: 12, pts: 70 }, boss: { hp: 340, sp: 0.7, tr: 0.06, cd: 105, dmg: 8, r: 18, pts: 500, both: 1, fan: 1 } };
  const HM = { facil: 0.8, normal: 1, dificil: 1.25 };
  const hd = (h) => ((Math.floor(h) % N) + N) % N;
  function init(seed, level, diff) { const lv = LEVELS[clamp(level - 1, 0, 4)]; const s = { r: seed | 0, t: 0, level, diff, W, H, lv, p: { x: 240, y: 270, h: 24, v: 0.6, hp: 100, max: 100, cdB: 0, cdG: 0, boost: 100, bt: 0, inv: 0 }, foes: [], balls: [], rocks: [], barrels: [], queue: [], score: 0, kills: 0, taken: 0, done: null, boss: lv.boss ? 1 : 0, bossOut: false, prev: 0, fx: null };
    for (let i = 0; i < lv.rocks; i++) { let x, y, tries = 0; do { x = 40 + rnd(s) * 400; y = 40 + rnd(s) * 200; tries++; } while (tries < 20 && (dist(x, y, 240, 270) < 70 || s.rocks.some((r) => dist(x, y, r.x, r.y) < 60))); s.rocks.push({ x, y, r: 13 + ri(s, 9) }); }
    lv.en.forEach((k, i) => { const e = EN[k]; let x, y, tries = 0; if (k === 'fort') { do { x = 40 + rnd(s) * 400; y = 30 + rnd(s) * 150; tries++; } while (tries < 30 && (s.rocks.some((r) => dist(x, y, r.x, r.y) < r.r + 20) || dist(x, y, 240, 270) < 130)); } else { x = 40 + rnd(s) * 400; y = 20 + rnd(s) * 60; } const hp = Math.ceil(e.hp * HM[diff] * (1 + 0.1 * (level - 1))); s.foes.push({ k, x, y, h: ri(s, N), v: e.sp, hp, max: hp, cd: 60 + i * 25 + ri(s, 50), flash: 0, side: ri(s, 2) ? 1 : -1 }); }); return s; }
  const slot = (a, b) => ((b - a + N + N / 2) % N) - N / 2; // diferença angular com sinal em passos
  function fire(s, o, k, owner, d, dir, spread) { const v = 3.1; s.balls.push({ x: o.x + A.DX[dir] * 12, y: o.y + A.DY[dir] * 12, vx: A.DX[dir] * v, vy: A.DY[dir] * v, life: 62, dmg: d, own: owner, r: spread }); if (s.fx) s.fx.push({ k: 'fire', x: o.x, y: o.y }); }
  function hitShip(s, f, d) { f.hp -= d; f.flash = 4; if (s.fx) s.fx.push({ k: 'hit', x: f.x, y: f.y }); }
  function step(s, m, a) {
    if (s.done) return; s.t++; const p = s.p; const pv = s.prev; s.prev = m; const rise = (b) => (m & b) && !(pv & b);
    if (p.inv > 0) p.inv--; if (p.cdB > 0) p.cdB--; if (p.cdG > 0) p.cdG--; if (p.bt > 0) p.bt--;
    p.h += ((m & A.R ? 1 : 0) - (m & A.L ? 1 : 0)) * 0.11; const vmax = p.bt > 0 ? 2.2 : 1.35; if (m & A.U) p.v = Math.min(vmax, p.v + 0.03); else if (m & A.D) p.v = Math.max(0.25, p.v - 0.04); else p.v = p.v > vmax ? p.v - 0.03 : p.v * 0.995 < 0.5 ? 0.5 : p.v * 0.995;
    if (rise(A.B) && p.boost >= 100) { p.boost = 0; p.bt = 90; } else if (p.bt <= 0 && p.boost < 100) p.boost = Math.min(100, p.boost + 0.12);
    const ph = hd(p.h); if (rise(A.F) && p.cdB <= 0) { p.cdB = 65; for (const sd of [-1, 1]) for (const off of [-1, 1]) { const dir = hd(ph + sd * 8); const o = { x: p.x + A.DX[ph] * off * 6, y: p.y + A.DY[ph] * off * 6 }; fire(s, o, 0, 'p', 16, dir, 0); } } if (rise(A.G) && p.cdG <= 0) { p.cdG = 40; fire(s, p, 0, 'p', 12, ph, 0); }
    shipMove(s, p, 8); if (p.hp <= 0) { s.done = { win: false, why: 'Seu navio afundou.' }; return; }
    // inimigos
    const alive = s.foes.filter((f) => f.hp > 0);
    for (const f of s.foes) { if (f.hp <= 0) continue; const e = EN[f.k]; if (f.flash > 0) f.flash--; if (f.cd > 0) f.cd--; const dd = dist(p.x, p.y, f.x, f.y); const ang = A.dirOf(p.x - f.x, p.y - f.y);
      if (f.k === 'fort') { if (f.cd <= 0 && dd < 150) { f.cd = e.cd; const j = ri(s, 3) - 1; fire(s, f, 0, 'e', e.dmg * (1 + 0.07 * (s.level - 1)), hd(ang + j), 0); } continue; }
      let want = hd(ang + f.side * 8); if (dd > 150) want = ang; else if (dd < 60) want = hd(ang + f.side * 14);
      const df = slot(hd(f.h), want); f.h += clamp(df, -1, 1) * e.tr * 1.0 * (Math.abs(df) < 1 ? Math.abs(df) : 1); f.v = e.sp; for (const o of alive) if (o !== f && dist(o.x, o.y, f.x, f.y) < 30) { f.x += (f.x - o.x) * 0.02; f.y += (f.y - o.y) * 0.02; } shipMove(s, f, e.r);
      if (f.cd <= 0 && dd < 150) { const fh = hd(f.h); const rel = slot(fh, ang); const dmg = e.dmg * (1 + 0.07 * (s.level - 1)); let shot = false; if (Math.abs(Math.abs(rel) - 8) <= 2) { const sd = rel > 0 ? 1 : -1; fire(s, f, 0, 'e', dmg, hd(fh + sd * 8), 0); if (e.both) fire(s, f, 0, 'e', dmg, hd(fh - sd * 8), 0); shot = true; } else if (e.fan && Math.abs(rel) <= 6) { for (const j of [-2, -1, 0, 1, 2]) fire(s, f, 0, 'e', dmg * 0.8, hd(ang + j), 0); shot = true; } if (shot) f.cd = e.cd * (e.fan ? 0.9 : 1); } }
    // balas
    for (const b of s.balls) { b.x += b.vx; b.y += b.vy; b.life--; if (b.x < 0 || b.x > W || b.y < 0 || b.y > H) b.life = 0; for (const r of s.rocks) if (dist(b.x, b.y, r.x, r.y) < r.r) b.life = 0;
      if (b.life <= 0) continue; if (b.own === 'p') { for (const f of s.foes) if (f.hp > 0 && dist(b.x, b.y, f.x, f.y) < EN[f.k].r + 3) { hitShip(s, f, b.dmg); b.life = 0; break; } } else if (dist(b.x, b.y, p.x, p.y) < 10 && p.inv <= 0) { p.hp -= b.dmg; s.taken += b.dmg; p.inv = 8; b.life = 0; if (s.fx) s.fx.push({ k: 'hurt' }); } }
    s.balls = s.balls.filter((b) => b.life > 0);
    for (const f of s.foes) if (f.hp <= 0 && !f.sunk) { f.sunk = 1; s.kills++; s.score += EN[f.k].pts; if (s.fx) s.fx.push({ k: 'boom', x: f.x, y: f.y }); if (rnd(s) < (f.k === 'fort' ? 0.7 : 0.4)) s.barrels.push({ x: f.x, y: f.y }); }
    s.foes = s.foes.filter((f) => f.hp > 0); for (const b of s.barrels) if (dist(b.x, b.y, p.x, p.y) < 14) { b.got = 1; p.hp = Math.min(p.max, p.hp + 22); if (s.fx) s.fx.push({ k: 'eat' }); } s.barrels = s.barrels.filter((b) => !b.got);
    if (s.boss && !s.foes.some((f) => f.k !== 'boss') && !s.bossOut) { s.bossOut = true; const hp = Math.ceil(EN.boss.hp * HM[s.diff] * 1.4); s.foes.push({ k: 'boss', x: 240, y: 30, h: 8, v: 0.7, hp, max: hp, cd: 90, flash: 0, side: 1 }); if (s.fx) s.fx.push({ k: 'wave' }); }
    if (!s.foes.length && (!s.boss || s.bossOut)) { const f = p.hp / p.max; s.done = { win: true, why: s.boss ? 'O Galeão Negro afundou!' : 'A frota inimiga afundou!', stars: 1 + (f >= 0.4 ? 1 : 0) + (f >= 0.75 ? 1 : 0) }; }
  }
  function shipMove(s, o, r) { const h = hd(o.h); const nx = o.x + A.DX[h] * o.v, ny = o.y + A.DY[h] * o.v; let hit = false; for (const rk of s.rocks) if (dist(nx, ny, rk.x, rk.y) < rk.r + r * 0.7) { hit = true; const d = dist(o.x, o.y, rk.x, rk.y) || 1; o.x += (o.x - rk.x) / d * 1.2; o.y += (o.y - rk.y) / d * 1.2; } if (hit) { if (o === s.p) { if (o.inv <= 0) { o.hp -= 4; s.taken += 4; o.inv = 30; if (s.fx) s.fx.push({ k: 'hurt' }); } o.v = Math.max(0.4, o.v * 0.5); } else o.h += 0.5; return; } o.x = nx; o.y = ny; if (o.x < 8 || o.x > W - 8) { o.x = clamp(o.x, 8, W - 8); o.h = hd(o.h) < 16 ? 16 - hd(o.h) : 48 - hd(o.h); } if (o.y < 8 || o.y > H - 8) { o.y = clamp(o.y, 8, H - 8); o.h = (32 - hd(o.h)) % 32; } }
  function result(s) { if (!s.done) return null; const d = s.done; return { win: d.win, score: s.score + (d.win ? Math.round(s.p.hp) * 8 + Math.max(0, 7000 - s.t) / 5 | 0 : 0), stars: d.win ? d.stars : 0, why: d.why, stats: { afundados: s.kills, casco: Math.round(s.p.hp) + '%', dano: Math.round(s.taken) } }; }
  A.register({ id: 'naval', name: 'Mar das Tempestades', icon: '⛵', genre: 'Naval', blurb: 'Comande um navio em 5 batalhas: bordadas, rochas, fortes e o Galeão Negro.', controls: 'Virar: ←/→ ou A/D · Acelerar/frear: ↑/↓ · Bordada (canhões dos dois lados): J/Espaço · Canhão de proa: K · Turbo: Shift/B', objective: 'Afunde todos os navios e fortes inimigos sem perder o casco. Os canhões laterais só acertam o que está ao seu lado: encoste de lado no inimigo! Barris 🛢️ consertam o casco. Na fase 5 derrote o Galeão Negro.', stars: '⭐ vencer · ⭐⭐ terminar com 40%+ de casco · ⭐⭐⭐ com 75%+ de casco', W, H, LEVELS, EN, init, step, result, maxTicks: 60 * 300 });
})();
