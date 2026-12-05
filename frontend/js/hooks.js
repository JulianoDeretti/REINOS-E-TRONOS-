// js/hooks.js — Etapa 129: gancho de ciclo de vida das abas. K.onRender('painel', fn): fn roda quando a aba é aberta (um quadro depois, já visível)
// e toda vez que os dados do reino são redesenhados (kot:refreshed) enquanto a aba estiver ativa. Substitui os setTimeout "chutados" dos módulos extras.
(function () {
  'use strict';
  const K = window.KOT || (window.KOT = {}); const subs = {};
  const ativa = (p) => { const a = document.querySelector(`.dash-panel[data-panel="${p}"]`); return !!(a && a.classList.contains('active')); };
  const rodar = (p) => { for (const fn of subs[p] || []) { try { const r = fn(); if (r && typeof r.catch === 'function') r.catch((e) => console.error('onRender', p, e)); } catch (e) { console.error('onRender', p, e); } } };
  K.onRender = (painel, fn) => { (subs[painel] = subs[painel] || []).push(fn); };
  document.addEventListener('kot:panel', (e) => { if (subs[e.detail]) requestAnimationFrame(() => { if (ativa(e.detail)) rodar(e.detail); }); });
  document.addEventListener('kot:refreshed', () => { for (const p of Object.keys(subs)) if (ativa(p)) rodar(p); });
})();
