// js/fun.js — Etapa 131: KotFun — pequenas alegrias reutilizáveis (som, confete, cerimônia) para cadastro e fundação do reino.
// Tudo respeita "movimento reduzido" (sem partículas, cerimônia curta) e o mudo do jogo (localStorage 'kot_audio'.muted).
(function () {
  const H = document.documentElement; const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const calm = () => H.classList.contains('a11y-rm') || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const muted = () => { try { return !!(JSON.parse(localStorage.getItem('kot_audio') || '{}').muted); } catch (_e) { return false; } };
  let ctx = null; const last = {};
  function tone(f, dur, type, vol, delay) {
    if (muted()) return; try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); const t = ctx.currentTime + (delay || 0); const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type || 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol || 0.1, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.12)); o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + (dur || 0.12) + 0.03); } catch (_e) { /* sem áudio */ }
  }
  const SFX = { pop: () => tone(660, 0.07, 'triangle', 0.09), coin: () => { tone(988, 0.07, 'square', 0.07); tone(1319, 0.14, 'square', 0.07, 0.07); }, whoosh: () => { tone(220, 0.25, 'sawtooth', 0.04); tone(330, 0.25, 'sawtooth', 0.03, 0.05); },
    dice: () => [500, 420, 560, 480].forEach((f, i) => tone(f, 0.05, 'square', 0.05, i * 0.07)), step: () => { tone(392, 0.12, 'triangle', 0.1); tone(523, 0.16, 'triangle', 0.1, 0.08); }, fanfare: () => [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, 'triangle', 0.13, i * 0.11)) };
  function sfx(n) { const now = Date.now(); if (last[n] && now - last[n] < 60) return; last[n] = now; if (SFX[n]) SFX[n](); }
  let cv = null, cx = null, parts = [], raf = 0;
  function loop() { cx.clearRect(0, 0, cv.width, cv.height); parts = parts.filter((p) => p.l > 0); for (const p of parts) { p.x += p.vx; p.y += p.vy; p.vy += 0.18; p.vx *= 0.99; p.l -= 1; p.r += p.vr; cx.save(); cx.globalAlpha = Math.min(1, p.l / 25); cx.translate(p.x, p.y); cx.rotate(p.r); cx.fillStyle = p.c; cx.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * 0.6); cx.restore(); } if (parts.length) raf = requestAnimationFrame(loop); else { raf = 0; cv.remove(); cv = null; } }
  function confetti(x, y, n, cores) {
    if (calm()) return; if (!cv) { cv = document.createElement('canvas'); cv.id = 'kotConfetti'; cv.setAttribute('aria-hidden', 'true'); cv.width = innerWidth; cv.height = innerHeight; cv.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:5000'; document.body.appendChild(cv); cx = cv.getContext('2d'); }
    const pal = cores || ['#d4af37', '#f5e6a8', '#c0392b', '#3b6fb6', '#6aa84f', '#fff']; for (let i = 0; i < (n || 40); i++) { const a = Math.random() * Math.PI * 2, v = 2 + Math.random() * 6; parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 4, l: 50 + Math.random() * 40, c: pal[i % pal.length], s: 5 + Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4 }); }
    if (!raf) raf = requestAnimationFrame(loop);
  }
  function shake(el) { if (!el || calm()) return; el.classList.remove('fun-shake'); void el.offsetWidth; el.classList.add('fun-shake'); setTimeout(() => el.classList.remove('fun-shake'), 500); }
  // Cerimônia em tela cheia: título, bandeira/coroa que sobe e etapas que se completam. Clique ou Esc para pular. Resolve quando termina.
  function ceremony(o) {
    return new Promise((resolve) => {
      const steps = o.steps || []; const fast = calm(); const per = fast ? 140 : (o.per || 650);
      const ov = document.createElement('div'); ov.className = 'fun-ceremony'; ov.setAttribute('role', 'status'); ov.setAttribute('aria-live', 'polite');
      ov.innerHTML = `<div class="fc-box"><div class="fc-emblem ${o.flag ? 'has-flag' : ''}">${o.flag || '<span class="fc-crown">👑</span>'}</div><h2 class="fc-title">${esc(o.title)}</h2><p class="fc-sub">${esc(o.sub || '')}</p><ul class="fc-steps">${steps.map((s) => `<li><span class="fc-tick" aria-hidden="true">⏳</span>${esc(s)}</li>`).join('')}</ul><div class="fc-bar"><i></i></div><button type="button" class="fc-skip">Pular animação</button></div>`;
      document.body.appendChild(ov); requestAnimationFrame(() => ov.classList.add('on')); sfx('whoosh'); let fim = false; const lis = [...ov.querySelectorAll('.fc-steps li')], bar = ov.querySelector('.fc-bar i');
      const terminar = () => { if (fim) return; fim = true; ov.classList.add('out'); setTimeout(() => { ov.remove(); resolve(); }, fast ? 50 : 350); };
      ov.querySelector('.fc-skip').addEventListener('click', terminar); document.addEventListener('keydown', function esc2(e) { if (e.key === 'Escape') { document.removeEventListener('keydown', esc2); terminar(); } });
      lis.forEach((li, i) => setTimeout(() => { if (fim) return; li.classList.add('on'); li.querySelector('.fc-tick').textContent = '✔'; bar.style.width = Math.round(((i + 1) / lis.length) * 100) + '%'; sfx(i === lis.length - 1 ? 'fanfare' : 'coin'); if (i === lis.length - 1) { const r = ov.querySelector('.fc-emblem').getBoundingClientRect(); confetti(r.left + r.width / 2, r.top + r.height / 2, 70); } }, per * (i + 1)));
      setTimeout(terminar, per * (lis.length + 1) + (fast ? 100 : 700));
    });
  }
  window.KotFun = { sfx, confetti, shake, ceremony, calm, esc };
})();
