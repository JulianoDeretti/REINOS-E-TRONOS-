// js/juice.js — Etapa 132: "suco" 2D: números que sobem e descem das barras de recursos, chips que pulam, e clique em moradores da Cidade 2D.
(function () {
  'use strict';
  const calm = () => document.documentElement.classList.contains('a11y-rm') || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const num = (t) => { const n = Number(String(t).replace(/\./g, '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
  const ICON = { gold: '💰', food: '🌾', wood: '🌲', stone: '🧱', iron: '⛏️', crystals: '💎' };
  const prev = new Map();
  function float(chip, d) {
    if (calm() || !chip.isConnected) return; const r = chip.getBoundingClientRect(); const el = document.createElement('span'); el.className = 'jc-float ' + (d > 0 ? 'up' : 'down'); el.textContent = (d > 0 ? '+' : '−') + Math.abs(d).toLocaleString('pt-BR');
    el.style.left = r.left + r.width / 2 + 'px'; el.style.top = r.bottom + 'px'; document.body.appendChild(el); setTimeout(() => el.remove(), 1300);
    chip.classList.remove('jc-bump'); void chip.offsetWidth; chip.classList.add('jc-bump');
    if (d > 0 && chip.dataset.resource === 'gold' && window.KotFun && d >= 50) window.KotFun.sfx('coin');
  }
  function scan() {
    document.querySelectorAll('.resource-chip[data-resource] .amt').forEach((a) => {
      const chip = a.closest('.resource-chip'), k = chip.dataset.resource, v = num(a.textContent); if (v === null) return; const was = prev.get(k); prev.set(k, v);
      if (was !== undefined && v !== was && Math.abs(v - was) >= 1) float(chip, v - was);
    });
  }
  const bar = () => document.querySelector('.resource-chip') && document.querySelector('.resource-chip').parentNode;
  function boot() { const b = bar(); if (!b) return setTimeout(boot, 800); scan(); new MutationObserver(() => scan()).observe(b, { childList: true, subtree: true, characterData: true }); }
  boot();
  // clique em um morador da Cidade 2D: ele diz do que precisa
  function pessoaClick(ev) {
    const K = window.KOT; if (!K || !K.cidade2d || !K.cidade2d.vista) return; const cv = document.getElementById('cidade2d'); if (!cv || ev.target !== cv) return; const V = K.cidade2d.vista(); if (!V.people || !K.cidade2d.iso) return;
    const r = cv.getBoundingClientRect(); const sx = ev.clientX - r.left, sy = ev.clientY - r.top; const z = V.cam.z, ox = V.gOrigin[0], oy = V.gOrigin[1];
    const wx = (sx - V.w / 2) / z + V.cam.x - ox, wy = (sy - V.h / 2) / z + V.cam.y - oy; let best = null, bd = 18 / z;
    for (const p of V.people) { const [x, y] = K.cidade2d.iso(p.cc, p.rr); const d = Math.hypot(x - wx, y - 6 - wy); if (d < bd) { bd = d; best = p; } }
    if (!best || !best.need) return; const T = { fome: 'está com fome e procura comida', saude: 'não se sente bem e procura um hospital', fe: 'quer rezar e procura um templo', trabalho: 'vai trabalhar', lazer: 'quer se divertir' };
    const msg = best.sem ? `Um morador ${T[best.need]}, mas NÃO existe esse prédio no reino. Construa um!` : `Um morador ${T[best.need]}${best.alvo ? ' em ' + best.alvo : ''}.`;
    if (K.showToast) K.showToast('🧑 ' + msg); ev.stopPropagation();
  }
  document.addEventListener('click', pessoaClick, true);
})();
