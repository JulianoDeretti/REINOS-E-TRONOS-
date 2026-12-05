// js/arcade/briga.js — "Becos do Reino": briga de rua lateral (beat'em up). Combos, chute forte, defesa, golpe giratório e chefe.
(function () {
  const A = (typeof module === 'object' && module.exports) ? require('./core.js') : window.KotArcade; const { rnd, ri, clamp } = A; const W = 480, H = 320, Y0 = 215, Y1 = 298;
  const T = (n, k) => Array(n).fill(k);
  const LEVELS = [
    { name: 'Beco do Mercado', desc: 'Ladrões comuns atacam em dupla. Aprenda o combo de 3 golpes e a defesa.', reward: 70, waves: [T(2, 'thug'), T(3, 'thug')] },
    { name: 'Cais do Porto', desc: 'Facas rápidas aparecem: defenda ou afaste-se, depois contra-ataque.', reward: 100, waves: [T(2, 'thug'), [...T(2, 'knife'), 'thug'], [...T(3, 'knife'), 'thug']] },
    { name: 'Taverna Quebrada', desc: 'O brutamontes aguenta muito e bate forte: use o chute forte e o giratório.', reward: 150, waves: [[...T(2, 'thug'), 'knife'], ['brute'], [...T(2, 'knife'), ...T(2, 'thug')], ['brute', 'thug', 'knife']] },
    { name: 'Esgotos da Capital', desc: 'Ondas longas e dois brutamontes. Gaste o especial na hora certa.', reward: 210, waves: [[...T(3, 'thug'), 'knife'], ['brute', 'knife', 'knife'], [...T(3, 'knife'), 'thug', 'thug'], ['brute', 'brute'], [...T(2, 'thug'), ...T(2, 'knife'), 'brute']] },
    { name: 'O Rei dos Becos', desc: 'Sobreviva à gangue e derrote o Rei dos Becos, que avança com investidas.', reward: 350, waves: [[...T(3, 'thug'), 'knife'], ['brute', 'thug', 'knife'], [...T(2, 'knife'), ...T(2, 'thug'), 'brute'], ['boss']] },
  ];
  const EN = { thug: { hp: 30, sp: 0.9, dmg: 11, wind: 22, rng: 30, rec: 24, pts: 30 }, knife: { hp: 18, sp: 1.5, dmg: 8, wind: 12, rng: 26, rec: 20, pts: 25 }, brute: { hp: 90, sp: 0.6, dmg: 24, wind: 30, rng: 38, rec: 30, pts: 80 }, boss: { hp: 320, sp: 0.95, dmg: 18, wind: 18, rng: 38, rec: 20, pts: 400, armor: 1 } };
  const HM = { facil: 0.8, normal: 1, dificil: 1.25 };
  const ATK = [{ su: 4, ac: 3, rc: 8, dmg: 8, rng: 34, kb: 3 }, { su: 4, ac: 3, rc: 8, dmg: 9, rng: 36, kb: 3 }, { su: 5, ac: 3, rc: 14, dmg: 14, rng: 40, kb: 9 }];
  function init(seed, level, diff) { const lv = LEVELS[clamp(level - 1, 0, 4)]; return { r: seed | 0, t: 0, level, diff, W, H, lv, Y0, Y1, p: { x: 120, y: 255, hp: 100, max: 100, face: 1, st: 'idle', fr: 0, combo: 0, cw: 0, meter: 0, inv: 0, stun: 0, kind: 0, hit: false, guard: false }, foes: [], wave: 0, queue: [], pause: 60, food: [], score: 0, kills: 0, taken: 0, done: null, prev: 0, fx: null }; }
  function spawnWave(s) { const list = s.lv.waves[s.wave]; let at = s.t; s.queue = list.map((k, i) => { at += i === 0 ? 0 : 38; return { at, k, side: i % 2 ? 1 : -1 }; }); }
  function hurtP(s, dmg, dir, ign) { const p = s.p; if (p.inv > 0 || p.st === 'down') return false; if (p.guard && p.st === 'idle' && dir !== p.face) { p.meter = Math.min(100, p.meter + 3); if (s.fx) s.fx.push({ k: 'block', x: p.x, y: p.y }); p.hp -= dmg * 0.2; if (p.hp <= 0) { p.hp = 0; } return true; } p.hp -= dmg; s.taken += dmg; p.meter = Math.min(100, p.meter + 4); if (p.st !== 'spin') { p.st = 'stun'; p.stun = 16; p.x = clamp(p.x + dir * -1 * 6, 14, 466); p.combo = 0; } p.inv = 22; if (s.fx) s.fx.push({ k: 'hurt', x: p.x, y: p.y }); return true; }
  function hitFoe(s, f, dmg, kb, dir) { const e = EN[f.k]; f.hp -= dmg; f.flash = 4; s.p.meter = Math.min(100, s.p.meter + 5 + dmg * 0.2); if (s.fx) s.fx.push({ k: 'hit', x: f.x, y: f.y - 20, d: Math.round(dmg) }); if (f.hp <= 0) { f.st = 'down'; f.fr = 0; s.kills++; s.score += e.pts; if (rnd(s) < 0.22) s.food.push({ x: f.x, y: f.y }); return; } if ((!e.armor || dmg >= 14) && !(f.grace > 0 && kb < 9)) { f.grace = 0; f.st = 'stun'; f.fr = 0; f.stun = 14 + (kb > 6 ? 10 : 0); f.x = clamp(f.x + dir * kb, 6, 474); f.wasAtk = false; } }
  function step(s, m, a) {
    if (s.done) return; s.t++; const p = s.p; const pv = s.prev; s.prev = m; const rise = (b) => (m & b) && !(pv & b); const dx = (m & A.R ? 1 : 0) - (m & A.L ? 1 : 0), dy = (m & A.D ? 1 : 0) - (m & A.U ? 1 : 0);
    if (p.inv > 0) p.inv--; if (p.cw > 0) p.cw--; else if (p.st === 'idle') p.combo = 0; p.guard = false;
    if (p.st === 'stun') { if (--p.stun <= 0) p.st = 'idle'; }
    else if (p.st === 'idle') { if (m & A.B) { p.guard = true; } else { if (dx) p.face = dx; p.x = clamp(p.x + dx * 1.7, 14, 466); p.y = clamp(p.y + dy * 1.2, Y0, Y1);
        if (rise(A.F)) { p.st = 'atk'; p.kind = p.cw > 0 ? p.combo : 0; p.fr = 0; p.hit = false; } else if (rise(A.G)) { p.st = 'atk'; p.kind = 3; p.fr = 0; p.hit = false; } else if (rise(A.S) && p.meter >= 50) { p.meter -= 50; p.st = 'spin'; p.fr = 0; p.hit = false; p.inv = 40; if (s.fx) s.fx.push({ k: 'spin' }); } } }
    else if (p.st === 'atk') { const d = p.kind === 3 ? { su: 10, ac: 4, rc: 16, dmg: 20, rng: 46, kb: 12 } : ATK[p.kind]; p.fr++; if (p.fr === d.su) { for (const f of s.foes) { if (f.st === 'down') continue; const rel = (f.x - p.x) * p.face; if (rel > -8 && rel < d.rng && Math.abs(f.y - p.y) < 15) hitFoe(s, f, d.dmg, d.kb, p.face); } p.hit = true; }
      if (p.fr >= d.su + d.ac + d.rc) { p.st = 'idle'; if (p.kind < 3) { p.combo = (p.kind + 1) % 3; p.cw = 22; } } else if (p.fr > d.su + d.ac && p.kind < 3) { if (rise(A.F)) { p.kind = (p.kind + 1) % 3; p.fr = 0; p.combo = p.kind; } } }
    else if (p.st === 'spin') { p.fr++; if (p.fr === 6 || p.fr === 14) for (const f of s.foes) { if (f.st !== 'down' && Math.abs(f.x - p.x) < 56 && Math.abs(f.y - p.y) < 26) hitFoe(s, f, 22, 9, f.x >= p.x ? 1 : -1); } if (p.fr > 26) p.st = 'idle'; }
    if (p.hp <= 0) { s.done = { win: false, why: 'Você caiu na briga.' }; return; }
    // comida
    for (const fd of s.food) if (Math.abs(fd.x - p.x) < 14 && Math.abs(fd.y - p.y) < 14) { fd.got = 1; p.hp = Math.min(p.max, p.hp + 28); if (s.fx) s.fx.push({ k: 'eat' }); } s.food = s.food.filter((f) => !f.got);
    // ondas
    if (s.wave < s.lv.waves.length) { if (!s.queue.length && !s.foes.length) { if (s.pause > 0) s.pause--; else { if (s.wave >= 0 && s.started) s.wave++; s.started = 1; if (s.wave < s.lv.waves.length) { spawnWave(s); s.pause = 50; if (s.fx) s.fx.push({ k: 'wave', n: s.wave + 1 }); } } } }
    while (s.queue.length && s.queue[0].at <= s.t) { const q = s.queue.shift(); const e = EN[q.k], hp = Math.ceil(e.hp * HM[s.diff] * (1 + 0.12 * (s.level - 1))); s.foes.push({ k: q.k, x: q.side > 0 ? W + 10 : -10, y: Y0 + rnd(s) * (Y1 - Y0), hp, max: hp, st: 'walk', fr: 0, face: -q.side, cd: 30 + ri(s, 40), stun: 0, flash: 0, lane: ri(s, 2) ? 1 : -1 }); }
    // inimigos
    let atkers = 0; for (const f of s.foes) if (f.st === 'wind' || f.st === 'act') atkers++; const maxAtk = s.level <= 1 ? 1 : s.level <= 3 ? 2 : 3;
    for (const f of s.foes) { const e = EN[f.k]; if (f.flash > 0) f.flash--; if (f.grace > 0) f.grace--; f.fr++;
      if (f.st === 'down') continue; if (f.st === 'stun') { if (--f.stun <= 0) { f.st = 'walk'; f.cd = 6; f.grace = 40; } continue; }
      if (f.st === 'walk') { const tx = p.x + (f.lane || 1) * (e.rng * 0.8), ty = p.y; const spd = e.sp * HM[s.diff] ** 0.3; const ddx = tx - f.x, ddy = ty - f.y; f.x += clamp(ddx, -spd, spd); f.y = clamp(f.y + clamp(ddy, -spd * 0.7, spd * 0.7), Y0, Y1); f.face = p.x >= f.x ? 1 : -1; if (f.cd > 0) f.cd--;
        const rel = Math.abs(p.x - f.x); if (f.cd <= 0 && rel < e.rng && Math.abs(p.y - f.y) < 11 && atkers < maxAtk && p.st !== 'down') { f.st = 'wind'; f.fr = 0; atkers++; f.face = p.x >= f.x ? 1 : -1; if (f.k === 'boss' && rel > 70) { /* investida */ } } if (f.k === 'boss' && f.cd <= 0 && rel > 110 && Math.abs(p.y - f.y) < 14 && atkers < maxAtk) { f.st = 'charge'; f.fr = 0; f.face = p.x >= f.x ? 1 : -1; atkers++; } }
      else if (f.st === 'wind') { if (f.fr >= e.wind) { f.st = 'act'; f.fr = 0; const rel = (p.x - f.x) * f.face; if (rel > -10 && rel < e.rng + 6 && Math.abs(p.y - f.y) < 16) hurtP(s, e.dmg * (1 + 0.08 * (s.level - 1)), f.face, 0); } }
      else if (f.st === 'act') { if (f.fr >= 5) { f.st = 'rec'; f.fr = 0; } }
      else if (f.st === 'rec') { if (f.fr >= e.rec) { f.st = 'walk'; f.cd = 16 + ri(s, 22); } }
      else if (f.st === 'charge') { if (f.fr < 24) { /* aviso */ } else { f.x = clamp(f.x + f.face * 5, 6, 474); if (Math.abs(p.x - f.x) < 24 && Math.abs(p.y - f.y) < 16 && f.fr < 40) { hurtP(s, 20, f.face, 0); f.fr = 40; } if (f.fr >= 44 || f.x <= 8 || f.x >= 472) { f.st = 'rec'; f.fr = 0; } } } }
    // separação
    for (let i = 0; i < s.foes.length; i++) for (let j = i + 1; j < s.foes.length; j++) { const a2 = s.foes[i], b = s.foes[j]; if (a2.st === 'down' || b.st === 'down') continue; if (Math.abs(a2.x - b.x) < 16 && Math.abs(a2.y - b.y) < 8) { const d = a2.x >= b.x ? 1 : -1; a2.x += d * 0.6; b.x -= d * 0.6; } }
    s.foes = s.foes.filter((f) => !(f.st === 'down' && f.fr > 30));
    if (s.wave >= s.lv.waves.length - 1 && s.started && !s.queue.length && !s.foes.length && s.wave === s.lv.waves.length - 1 && s.pause <= 0 && s.cleared) { /* noop */ }
    if (s.started && s.wave === s.lv.waves.length - 1 && !s.queue.length && !s.foes.length && s.pause < 50) { const f = p.hp / p.max; s.done = { win: true, why: 'A gangue foi derrotada!', stars: 1 + (f >= 0.4 ? 1 : 0) + (f >= 0.75 ? 1 : 0) }; }
  }
  function result(s) { if (!s.done) return null; const d = s.done; return { win: d.win, score: s.score + (d.win ? Math.round(s.p.hp) * 10 + Math.max(0, 6000 - s.t) / 4 | 0 : 0), stars: d.win ? d.stars : 0, why: d.why, stats: { abates: s.kills, vida: Math.round(s.p.hp) + '%', dano: Math.round(s.taken) } }; }
  A.register({ id: 'briga', name: 'Becos do Reino', icon: '🥊', genre: 'Briga', blurb: 'Briga de rua em 5 becos: combos, defesa, chute forte, giratório e o Rei dos Becos.', controls: 'Andar: ←↑↓→ ou WASD · Soco (aperte de novo para o combo de 3): J/Espaço · Chute forte: K · Defender (segure): Shift/B · Giratório (barra azul ≥ 50%): L', objective: 'Derrote todas as ondas de brigões de cada beco sem zerar a sua vida. Defender de frente reduz muito o dano; acertar e apanhar enche a barra do giratório. Na fase 5, vença o Rei dos Becos. Comida 🍗 recupera vida.', stars: '⭐ vencer · ⭐⭐ terminar com 40%+ de vida · ⭐⭐⭐ com 75%+ de vida', W, H, LEVELS, EN, init, step, result, maxTicks: 60 * 300 });
})();
