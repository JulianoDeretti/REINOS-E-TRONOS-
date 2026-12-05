// js/arcade/corrida.js — "Corrida das Carruagens": corrida de cima contra 3 rivais com IA (desviam, pegam vácuo, trombam). 5 pistas, lama, pedras e turbo.
(function () {
  const A = (typeof module === 'object' && module.exports) ? require('./core.js') : window.KotArcade; const { rnd, ri, clamp } = A; const W = 480, H = 320;
  const LEVELS = [
    { name: 'Estrada Real', desc: 'Pista larga e limpa. Aprenda a acelerar e a usar o turbo. Chegue em 2º ou melhor.', reward: 70, rocks: 0.5, mud: 0.2, bully: 0 }, { name: 'Trilha do Moinho', desc: 'Pedras no caminho: desviar vale mais que correr.', reward: 100, rocks: 0.9, mud: 0.3, bully: 0 },
    { name: 'Pântano', desc: 'Lama que segura a carruagem. Contorne ou perca velocidade.', reward: 150, rocks: 0.8, mud: 1.0, bully: 0 }, { name: 'Estrada dos Bandidos', desc: 'Um rival agressivo tenta empurrar você para fora do caminho.', reward: 210, rocks: 1.1, mud: 0.6, bully: 1 }, { name: 'A Grande Corrida do Rei', desc: 'Final: pista cheia, rivais velozes e dois agressivos. Só o 1º lugar leva a coroa.', reward: 350, rocks: 1.3, mud: 0.9, bully: 2 },
  ];
  const BASE = { facil: 3.35, normal: 3.6, dificil: 3.85 };
  function init(seed, level, diff) { const lv = LEVELS[clamp(level - 1, 0, 4)]; const len = 12000 + 2500 * level; const s = { r: seed | 0, t: 0, level, diff, W, H, lv, len, p: { s: 0, x: 0.5, v: 0, boost: 0, bt: 0, inv: 0, hits: 0, mud: 0 }, rivals: [], obs: [], done: null, order: [], pc: 0, flash: 0 };
    for (let i = 0; i < 3; i++) s.rivals.push({ s: 40 + i * 0, x: 0.2 + 0.3 * i + 0.05, v: 0, skill: 0.88 + rnd(s) * 0.2, bully: i < lv.bully, lane: 0.2 + 0.3 * i + 0.05, fin: -1, inv: 0, boost: 0, mud: 0 });
    const n = Math.round(len / 160); for (let i = 0; i < n; i++) { const pos = 500 + rnd(s) * (len - 900), q = rnd(s); const x = 0.08 + rnd(s) * 0.84; if (q < 0.45 * lv.rocks) s.obs.push({ s: pos, x, k: 'rock' }); else if (q < 0.45 * lv.rocks + 0.2 * lv.mud) s.obs.push({ s: pos, x, k: 'mud', l: 260 }); else if (q < 0.45 * lv.rocks + 0.2 * lv.mud + 0.25) s.obs.push({ s: pos, x, k: 'pad' }); } s.obs.sort((a, b) => a.s - b.s); return s; }
  function obsHit(o, c) { const dx = Math.abs(o.x - c.x); if (o.k === 'mud') return c.s >= o.s && c.s <= o.s + o.l && dx < 0.13; return Math.abs(o.s - c.s) < 14 && dx < 0.07; }
  function hitObs(s, c, isP) { for (const o of s.obs) { if (o.s > c.s + 40) break; if (o.s + (o.l || 0) < c.s - 20) continue; if (!obsHit(o, c)) continue; if (o.k === 'rock') { if (c.inv <= 0) { c.v *= 0.4; c.inv = 45; if (isP) { c.hits++; s.flash = 8; if (s.fx) s.fx.push({ k: 'hit' }); } } } else if (o.k === 'mud') c.mud = 6; else if (o.k === 'pad' && !o.used?.[isP ? 'p' : 'r']) { o.used = o.used || {}; o.used[isP ? 'p' : 'r'] = 1; c.bt = 70; if (isP) c.boost = Math.min(100, c.boost + 25); } } }
  function step(s, m, a) {
    if (s.done) return; s.t++; const p = s.p; if (s.flash > 0) s.flash--; if (p.inv > 0) p.inv--;
    const vmax = 4.0 + (p.bt > 0 ? 2 : 0) - (p.mud > 0 ? 1.8 : 0); if (p.bt > 0) p.bt--; if (p.mud > 0) p.mud--;
    if ((m & A.B) && p.boost >= 100 && p.bt <= 0) { p.boost = 0; p.bt = 80; if (s.fx) s.fx.push({ k: 'boost' }); }
    if (s.t > 90) { if (m & A.F) p.v += 0.06; else p.v -= 0.025; if (m & A.D) p.v -= 0.12; } p.v = clamp(p.v, 0, vmax); if (p.bt > 0 && p.v < vmax) p.v += 0.1;
    const steer = (m & A.R ? 1 : 0) - (m & A.L ? 1 : 0); p.x = clamp(p.x + steer * (0.004 + 0.0035 * p.v), 0.04, 0.96); p.s += p.v; if (p.v > 3.2 && !(p.bt > 0)) p.boost = Math.min(100, p.boost + 0.04);
    hitObs(s, p, true);
    const rs = s.rivals; const lead = Math.max(p.s, ...rs.map((r) => r.s));
    for (const r of rs) { if (r.inv > 0) r.inv--; if (r.bt > 0) r.bt--; if (r.mud > 0) r.mud--; if (s.t > 90 && r.fin < 0) {
        let vm = BASE[s.diff] * r.skill + 0.1 * s.level; const gap = r.s - p.s; if (gap > 500) vm *= 0.95; else if (gap < -400) vm *= 1.04; if (r.bt > 0) vm += 1.5; if (r.mud > 0) vm -= 1.4;
        // vácuo: logo atrás de alguém no mesmo corredor ganha velocidade
        for (const o of rs.concat([p])) if (o !== r && o.s > r.s && o.s - r.s < 110 && Math.abs(o.x - r.x) < 0.08) vm += 0.25;
        r.v += (vm - r.v) * 0.05;
        // olha à frente e desvia de pedras e lama; agressivos miram no jogador quando está ao lado
        let target = r.lane; for (const o of s.obs) { if (o.s < r.s - 10) continue; if (o.s > r.s + 230) break; if (Math.abs(o.x - r.x) < 0.12 && (o.k === 'rock' || o.k === 'mud')) { target = o.x < 0.5 ? clamp(o.x + 0.16, 0.06, 0.94) : clamp(o.x - 0.16, 0.06, 0.94); if (rnd(s) < 0.02 && s.level < 3) target = r.x; break; } if (o.k === 'pad' && Math.abs(o.x - r.x) < 0.2 && s.level >= 2) { target = o.x; } }
        if (r.bully && Math.abs(p.s - r.s) < 90 && Math.abs(p.x - r.x) < 0.25) target = p.x;
        const dxs = clamp(target - r.x, -0.012, 0.012); r.x = clamp(r.x + dxs, 0.04, 0.96); r.s += r.v; hitObs(s, r, false);
        if (r.s >= s.len) { r.fin = s.t; s.order.push(r); } } }
    // trombadas
    for (const r of rs) { if (Math.abs(r.s - p.s) < 26 && Math.abs(r.x - p.x) < 0.075) { const push = r.bully ? 0.03 : 0.012; const dir = p.x >= r.x ? 1 : -1; p.x = clamp(p.x + dir * push, 0.04, 0.96); r.x = clamp(r.x - dir * 0.012, 0.04, 0.96); if (p.s < r.s) p.v *= 0.97; else r.v *= 0.97; if (r.bully && p.inv <= 0) { p.v *= 0.8; p.inv = 30; p.hits++; s.flash = 6; } } }
    if (p.s >= s.len) { const place = 1 + s.order.length; const win = place <= 2; s.done = { win, place, why: place === 1 ? 'Primeiro lugar!' : place === 2 ? 'Segundo lugar!' : 'Você chegou em ' + place + 'º lugar.', stars: win ? 1 + (place === 1 ? 1 : 0) + (place === 1 && p.hits <= 2 ? 1 : 0) : 0 }; }
  }
  const place = (s) => 1 + s.rivals.filter((r) => r.s > s.p.s).length;
  function result(s) { if (!s.done) return null; const d = s.done; return { win: d.win, score: Math.max(0, 3000 - s.t) + (5 - d.place) * 400 - s.p.hits * 50 + (d.win ? 300 : 0), stars: d.stars, why: d.why, stats: { lugar: d.place + 'º', batidas: s.p.hits, tempo: Math.round(s.t / 60) + 's' } }; }
  A.register({ id: 'corrida', name: 'Corrida das Carruagens', icon: '🏇', genre: 'Corrida', blurb: 'Corra contra 3 rivais em 5 pistas, desvie de pedras e lama e use o turbo.', controls: 'Direção: ←/→ ou A/D · Acelerar: segure ↑/W/Espaço · Frear: ↓/S · Turbo: Shift/B (barra cheia; pegue ⚡ nas pistas)', objective: 'Cruze a linha de chegada em 1º ou 2º lugar. Desvie das pedras 🪨, evite a lama 🟤 e pegue as rampas de turbo ⚡. Rivais pegam vácuo e alguns tentam empurrar você.', stars: '⭐ chegar em 2º · ⭐⭐ chegar em 1º · ⭐⭐⭐ em 1º com até 2 batidas', W, H, LEVELS, init, step, result, place, maxTicks: 60 * 240 });
})();
