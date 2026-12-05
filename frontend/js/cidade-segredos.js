// js/cidade-segredos.js — Etapa 121: dia e noite e SEGREDOS ESCONDIDOS na cidade 2D (gato, poço, baú, espantalho, fantasma, dragão, óvni) + brasão do cabeçalho.
// Tudo é desenhado nos ganchos de K.cidade2d.ganchos; cada segredo vale uma vez por reino (K.fx.unlock → servidor paga o prêmio).
(function () {
  const K = window.KOT; if (!K) return;
  let tries = 0; (function esperar() { if (K.cidade2d && K.cidade2d.ganchos && K.fx) return iniciar(); if (++tries < 80) setTimeout(esperar, 250); })();
  function iniciar() {
    const GAN = K.cidade2d.ganchos, iso = K.cidade2d.iso, V = () => K.cidade2d.vista();
    const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
    const now = () => performance.now() / 1000, calm = () => document.documentElement.classList.contains('a11y-rm') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    const toast = (m) => { try { K.showToast(m); } catch { /* sem aviso */ } };
    const S = { noite: null, fx: [], fala: null, achados: new Set(), offD: 0, offO: 0 };
    const hora = () => new Date().getHours(), ehNoite = () => (S.noite == null ? (hora() >= 19 || hora() < 6) : S.noite);
    const capital = () => V().dom && V().dom.id === 'capital';
    const found = (id) => { try { return K.fx.found().includes(id); } catch { return false; } };
    const unlock = (id, msg, emoji, x, y) => { S.fx.push({ t: now(), x, y, e: emoji || '✨' }); const novo = (() => { try { return K.fx.unlock(id) !== false; } catch { return false; } })(); if (msg) toast(msg); S.achados.add(id); return novo; };

    /* ---------------- lugares (determinísticos pelo reino) ---------------- */
    function lugares() {
      const v = V(), k = String((K.state && K.state.kingdom && (K.state.kingdom.id || K.state.kingdom.name)) || 'reino'), G = v.G, livres = [], ocup = new Set(v.objs.filter((o) => o.tipo === 'b').map((o) => o.c + ',' + o.r));
      for (const l of v.lots) if (!ocup.has(l.c + ',' + l.r)) livres.push(l);
      const pick = (arr, salt) => arr.length ? arr[hash(k + salt) % arr.length] : null, casa = v.objs.find((o) => o.tipo === 'b' && o.b.category === 'moradia'), cap = v.objs.find((o) => o.tipo === 'b' && o.b.category === 'religiao');
      const poco = pick(livres, 'poco'), resto = livres.filter((l) => l !== poco), esp = pick(resto, 'esp'), m = (G - 1) / 2;
      return { gato: casa ? { c: casa.c, r: casa.r, b: casa.b } : null, poco, esp, bau: { c: -2.1, r: 2 + (hash(k + 'bau') % Math.max(2, G - 4)) }, fant: cap ? { c: cap.c, r: cap.r } : { c: m, r: G - 1.6 } };
    }
    let cacheKey = '', L = null; const lug = () => { const v = V(), key = v.G + ':' + v.objs.length + ':' + v.dom.id; if (key !== cacheKey) { cacheKey = key; L = lugares(); } return L; };

    /* ---------------- desenhos ---------------- */
    const gatoPos = (l) => { const [x, y] = iso(l.c, l.r); return [x + 9, y - 42 - Math.min(12, (l.b.level || 1) * 1.2)]; };
    function desenhaGato(g, ts, anim, l) { const [x, y] = gatoPos(l), pulo = S.fx.find((f) => f.e === '🐈' && now() - f.t < .8), dy = pulo ? -Math.sin((now() - pulo.t) / .8 * Math.PI) * 14 : 0, w = anim ? Math.sin(ts * 2.4) * 3 : 0; g.save(); g.translate(x, y + dy); g.fillStyle = '#d98c3f'; g.beginPath(); g.ellipse(0, 0, 7, 4, 0, 0, 7); g.fill(); g.beginPath(); g.arc(7, -3, 3.4, 0, 7); g.fill(); g.beginPath(); g.moveTo(5.2, -5.5); g.lineTo(5.6, -9); g.lineTo(7.4, -6); g.moveTo(8.6, -6); g.lineTo(9.6, -9); g.lineTo(10, -5); g.fill(); g.strokeStyle = '#d98c3f'; g.lineWidth = 2; g.beginPath(); g.moveTo(-6, 0); g.quadraticCurveTo(-11, -4 + w, -10, -9 + w); g.stroke(); g.fillStyle = '#2a1a0c'; g.fillRect(7, -4, 1, 1); g.restore(); }
    function desenhaPoco(g, l) { const [x, y] = iso(l.c, l.r); g.save(); g.translate(x, y); g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.ellipse(0, 3, 13, 5, 0, 0, 7); g.fill(); g.fillStyle = '#9a9483'; g.beginPath(); g.ellipse(0, 0, 10, 4.6, 0, 0, 7); g.fill(); g.fillRect(-10, -9, 20, 9); g.beginPath(); g.ellipse(0, -9, 10, 4.6, 0, 0, 7); g.fill(); g.fillStyle = '#2f6fa8'; g.beginPath(); g.ellipse(0, -9, 7, 3, 0, 0, 7); g.fill(); g.strokeStyle = '#6b4a2b'; g.lineWidth = 2; g.beginPath(); g.moveTo(-9, -9); g.lineTo(-9, -24); g.moveTo(9, -9); g.lineTo(9, -24); g.stroke(); g.fillStyle = '#a4443a'; g.beginPath(); g.moveTo(-13, -23); g.lineTo(0, -32); g.lineTo(13, -23); g.closePath(); g.fill(); g.restore(); }
    function desenhaBau(g, ts, anim, l) { const [x, y] = iso(l.c, l.r), br = anim ? .5 + .5 * Math.sin(ts * 3) : .6; g.save(); g.translate(x, y); g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(0, 2, 9, 3.4, 0, 0, 7); g.fill(); g.fillStyle = '#7a4a22'; g.fillRect(-7, -8, 14, 8); g.fillStyle = '#94602d'; g.beginPath(); g.moveTo(-7, -8); g.quadraticCurveTo(0, -16, 7, -8); g.fill(); g.fillStyle = '#e4b93a'; g.fillRect(-1.2, -9, 2.4, 4); g.globalAlpha = .35 + br * .4; g.fillStyle = '#fff2a8'; g.beginPath(); g.arc(7, -14, 1.6, 0, 7); g.arc(-8, -3, 1.2, 0, 7); g.fill(); g.restore(); }
    function desenhaEsp(g, ts, anim, l) { const [x, y] = iso(l.c, l.r), b = anim ? Math.sin(ts * 1.6) * 2 : 0; g.save(); g.translate(x, y); g.strokeStyle = '#6b4a2b'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(0, 2); g.lineTo(0, -20); g.moveTo(-10 + b, -15); g.lineTo(10 + b, -15); g.stroke(); g.fillStyle = '#c9a76a'; g.beginPath(); g.arc(0, -24, 4.4, 0, 7); g.fill(); g.fillStyle = '#5b3b22'; g.fillRect(-7, -29, 14, 2.4); g.fillRect(-4, -34, 8, 6); g.fillStyle = '#2a1a0c'; g.fillRect(-2, -25, 1.2, 1.2); g.fillRect(1, -25, 1.2, 1.2); g.fillStyle = '#b3262e'; g.fillRect(-4, -14, 8, 7); g.restore(); const f = S.fala; if (f && now() - f.t < 3.6) { g.save(); g.translate(x, y - 46); g.fillStyle = '#fffdf4'; g.strokeStyle = '#2a1a0c'; g.lineWidth = 1.2; g.font = '9px sans-serif'; const w = Math.max(104, g.measureText(f.txt).width + 14); g.beginPath(); g.roundRect ? g.roundRect(-w / 2, -16, w, 22, 6) : g.rect(-w / 2, -16, w, 22); g.fill(); g.stroke(); g.fillStyle = '#2a1a0c'; g.font = '9px sans-serif'; g.textAlign = 'center'; g.fillText(f.txt, 0, -1); g.restore(); } }
    function fantasmaPos(l, ts) { const [x, y] = iso(l.c, l.r); return [x + Math.sin(ts * .7) * 14, y - 52 + Math.sin(ts * 1.6) * 5]; }
    function desenhaFant(g, ts, anim, l) { const [x, y] = fantasmaPos(l, anim ? ts : 0); g.save(); g.globalAlpha = .55 + (anim ? Math.sin(ts * 2) * .12 : 0); g.fillStyle = '#e8f6ff'; g.beginPath(); g.arc(x, y, 9, Math.PI, 0); g.lineTo(x + 9, y + 12); for (let i = 3; i >= 0; i--) g.lineTo(x + 9 - (18 / 4) * (4 - i) + (i % 2 ? 0 : 0), y + 12 - (i % 2 ? 4 : 0)); g.closePath(); g.fill(); g.fillStyle = '#1b1b3a'; g.beginPath(); g.arc(x - 3, y - 1, 1.7, 0, 7); g.arc(x + 3, y - 1, 1.7, 0, 7); g.fill(); g.restore(); }
    const dragaoPos = (ts0) => { const ts = ts0 + S.offD, ph = ts % 52, ativo = ph < 11, u = calm() ? Math.floor(ph / 11 * 6) / 6 : ph / 11; /* com "reduzir movimento" o dragão não desliza: salta de ponto em ponto a cada ~2 s */ if (!ativo) return null; const v = V(), hw = v.w / 2 / v.cam.z, hh = v.h / 2 / v.cam.z; return [v.cam.x - v.gOrigin[0] + (-1.15 + 2.3 * u) * hw, v.cam.y - v.gOrigin[1] - hh * .55 + Math.sin(u * 7) * 26 / v.cam.z]; };
    function desenhaDragao(g, ts, anim) { const p = dragaoPos(ts); if (!p) return; const [x, y] = p, a = anim ? Math.sin(ts * 7) : .3; g.save(); g.translate(x, y); g.fillStyle = '#3b6b3a'; g.beginPath(); g.ellipse(0, 0, 26, 8, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(24, -2); g.quadraticCurveTo(40, -14, 46, -6); g.lineTo(38, 0); g.fill(); g.beginPath(); g.moveTo(-24, 0); g.quadraticCurveTo(-46, 8, -58, -4); g.lineTo(-52, 6); g.quadraticCurveTo(-38, 14, -22, 5); g.fill(); g.fillStyle = '#6fae4f'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(-4 * s, -3); g.lineTo(-22 * s * .6, -26 - a * 14); g.lineTo(20 * s * .5 + s * 14, -10 - a * 10); g.lineTo(6 * s, 0); g.closePath(); g.fill(); } g.fillStyle = '#ffd77a'; g.beginPath(); g.arc(40, -6, 1.6, 0, 7); g.fill(); g.restore(); }
    const ovniPos = (ts0) => { const ts = ts0 + S.offO, ph = ts % 73, ativo = ph < 8; if (!ativo) return null; const v = V(), hw = v.w / 2 / v.cam.z, hh = v.h / 2 / v.cam.z; return [v.cam.x - v.gOrigin[0] + (1.15 - 2.3 * (calm() ? Math.floor(ph / 8 * 6) / 6 : ph / 8)) * hw, v.cam.y - v.gOrigin[1] - hh * .45 + Math.sin(ph * 2) * 18 / v.cam.z]; };
    function desenhaOvni(g, ts) { const p = ovniPos(ts); if (!p || !ehNoite()) return; const [x, y] = p; g.save(); g.translate(x, y); g.fillStyle = 'rgba(160,255,200,.18)'; g.beginPath(); g.moveTo(-8, 4); g.lineTo(8, 4); g.lineTo(22, 80); g.lineTo(-22, 80); g.fill(); g.fillStyle = '#9aa4b8'; g.beginPath(); g.ellipse(0, 0, 20, 5.6, 0, 0, 7); g.fill(); g.fillStyle = '#7ff0ff'; g.beginPath(); g.ellipse(0, -4, 8, 6, 0, Math.PI, 0); g.fill(); for (let i = -2; i <= 2; i++) { g.fillStyle = i % 2 ? '#ffd77a' : '#ff7a9a'; g.fillRect(i * 7 - 1, 0, 2.4, 2.4); } g.restore(); }

    /* ---------------- ganchos ---------------- */
    GAN.desenho.push((g, ts, anim) => {
      if (!capital()) return; const l = lug(); if (!l) return; const t = now();
      if (l.poco) desenhaPoco(g, l.poco); if (l.esp) desenhaEsp(g, t, anim, l.esp); desenhaBau(g, t, anim, l.bau); if (l.gato) desenhaGato(g, t, anim, l.gato);
      if (ehNoite()) desenhaFant(g, t, anim, l.fant); desenhaDragao(g, t, anim); desenhaOvni(g, t);
      S.fx = S.fx.filter((f) => t - f.t < 1.4); for (const f of S.fx) { const u = (t - f.t) / 1.4; g.save(); g.globalAlpha = 1 - u; g.font = '16px serif'; g.textAlign = 'center'; g.fillText(f.e, f.x, f.y - 12 - u * 34); g.restore(); }
    });
    /* noite: tom azulado sobre tudo, mais forte no meio da noite (acompanha o relógio real; janelas e fogos já brilham nos próprios sprites) */
    GAN.pos.push((g, w, h) => { if (!ehNoite()) return; g.save(); g.fillStyle = 'rgba(14,16,70,.30)'; g.fillRect(0, 0, w, h); const gr = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .25, w / 2, h / 2, Math.max(w, h) * .7); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(4,4,30,.4)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.restore(); });
    const perto = (rx, ry, x, y, r) => Math.hypot(rx - x, ry - y) <= Math.max(r, 11 / Math.max(.4, V().cam.z));
    GAN.clique.push((rx, ry) => {
      if (!capital()) return false; const l = lug(), t = now(); if (!l) return false;
      const dp = dragaoPos(t); if (dp && perto(rx, ry, dp[0], dp[1], 44)) { unlock('dragaoceu', '🐉 Um dragão passageiro acenou com a asa!', '🐉', dp[0], dp[1]); return true; }
      const op = ovniPos(t); if (ehNoite() && op && perto(rx, ry, op[0], op[1], 26)) { unlock('ovni', '🛸 Visitantes de longe piscaram as luzes para você.', '🛸', op[0], op[1]); return true; }
      if (ehNoite()) { const [fx, fy] = fantasmaPos(l.fant, t); if (perto(rx, ry, fx, fy, 14)) { unlock('fantasma', '👻 Buuu! O fantasma da capela sorri e some.', '👻', fx, fy); return true; } }
      if (l.gato) { const [gx, gy] = gatoPos(l.gato); if (perto(rx, ry, gx + 3, gy - 2, 12)) { unlock('gatotelhado', '🐈 Miau! O gato do telhado esticou o corpo e voltou a dormir.', '🐈', gx, gy); return true; } }
      if (l.poco) { const [px, py] = iso(l.poco.c, l.poco.r); if (perto(rx, ry, px, py - 12, 16)) { unlock('poco', '⛲ Uma moeda caiu no poço… plim! Faça um desejo.', '🪙', px, py - 20); return true; } }
      if (l.esp) { const [ex, ey] = iso(l.esp.c, l.esp.r); if (perto(rx, ry, ex, ey - 18, 15)) { const falas = ['Bom dia, majestade!', 'Cuidado com os corvos…', 'Tá chovendo? Eu nem sinto.', 'Eu sou só palha, mas torço por você.']; S.fala = { t: now(), txt: falas[(S.achados.size + Math.floor(t)) % falas.length] }; unlock('espantalho', null, '🌾', ex, ey - 30); return true; } }
      const [bx, by] = iso(l.bau.c, l.bau.r); if (perto(rx, ry, bx, by - 6, 14)) { unlock('bauflor', '🧰 Um baú esquecido entre as árvores! Havia ouro dentro.', '🧰', bx, by - 12); return true; }
      return false;
    });

    /* brasão do cabeçalho: 7 cliques seguidos */
    let cl = []; document.addEventListener('click', (e) => { const el = e.target && e.target.closest && e.target.closest('#khBrasao'); if (!el) return; const n = Date.now(); cl = cl.filter((x) => n - x < 6000); cl.push(n); if (cl.length >= 7) { cl = []; try { K.fx.unlock('brasao7'); } catch { /* segue */ } toast('🛡️ O brasão brilhou! Orgulho heráldico.'); el.classList.add('cen-hit'); setTimeout(() => el.classList.remove('cen-hit'), 700); } });

    const tela = (x, y) => { const v = V(), r = v.cv.getBoundingClientRect(), [ox, oy] = v.gOrigin; return { x: r.left + ((x + ox) - v.cam.x) * v.cam.z + v.w / 2, y: r.top + ((y + oy) - v.cam.y) * v.cam.z + v.h / 2 }; };
    K.cidadeSegredos = { tela, fase: (q, n) => { if (q === 'ovni') S.offO = n - (now() % 73); else S.offD = n - (now() % 52); }, noite: (v) => { S.noite = v; try { K.cidade2d.rebuild(); } catch { /* sem cidade */ } }, lugares: () => (capital() ? lug() : null), dragaoPos: () => dragaoPos(now()), ovniPos: () => ovniPos(now()), ehNoite, achados: () => [...S.achados], posTela: (id) => { const v = V(), l = lug(); if (!l) return null; const t = now(); let p = null; if (id === 'gato' && l.gato) { const [x, y] = gatoPos(l.gato); p = [x + 3, y - 2]; } else if (id === 'poco' && l.poco) { const [x, y] = iso(l.poco.c, l.poco.r); p = [x, y - 12]; } else if (id === 'espantalho' && l.esp) { const [x, y] = iso(l.esp.c, l.esp.r); p = [x, y - 18]; } else if (id === 'bau') { const [x, y] = iso(l.bau.c, l.bau.r); p = [x, y - 6]; } else if (id === 'fantasma') p = fantasmaPos(l.fant, t); return p ? tela(p[0], p[1]) : null; } };
    if (!window.__csTick) window.__csTick = setInterval(() => { if (calm() && V().cv && V().cv.offsetParent !== null && !document.hidden) K.cidade2d.redesenhar(); }, 2000); /* em movimento reduzido a cidade só redesenha por evento: um tique lento mostra os saltos */
    try { K.cidade2d.rebuild(); } catch { /* sem cidade */ }
  }
})();
