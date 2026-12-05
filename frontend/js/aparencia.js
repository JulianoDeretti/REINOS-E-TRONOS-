// js/aparencia.js — Etapa 141 (Fase D): 5 APARÊNCIAS para o jogo inteiro. O jogador escolhe a que mais gosta e ela fica salva.
// Clássico (pergaminho e madeira), Noite (escuro), Floresta (verdes e madeira), Reino do Gelo (azuis e prata) e Brasas (carmim e ferro).
// Funciona na entrada, no cadastro, na fundação e no jogo. O botão 🎨 abre o seletor com uma prévia de cada uma.
(function () {
  'use strict';
  const H = document.documentElement; const K = (window.KOT = window.KOT || {});
  const TEMAS = [
    { id: 'classico', nome: 'Clássico', desc: 'Pergaminho, madeira e ouro.', cores: ['#ecdfb8', '#4a2c17', '#d4a827'], dark: false },
    { id: 'noite', nome: 'Noite', desc: 'Escuro e confortável para jogar à noite.', cores: ['#1e1913', '#0d0b27', '#e0b85c'], dark: true },
    { id: 'floresta', nome: 'Floresta', desc: 'Verdes profundos e madeira clara.', cores: ['#e8efd8', '#1f3a22', '#8fbf5a'], dark: false },
    { id: 'gelo', nome: 'Reino do Gelo', desc: 'Azuis frios e prata.', cores: ['#e6eef5', '#18304a', '#9fc4e8'], dark: false },
    { id: 'brasas', nome: 'Brasas', desc: 'Carmim, ferro e fogo.', cores: ['#f2e2d2', '#2a0e0e', '#e0703a'], dark: false },
  ];
  const get = () => { try { return localStorage.getItem('kot_aparencia') || ''; } catch { return ''; } };
  function aplicar(id, salvar) {
    const t = TEMAS.find((x) => x.id === id) || TEMAS[0];
    if (t.id === 'classico' || t.id === 'noite') H.removeAttribute('data-visual'); else H.setAttribute('data-visual', t.id);
    const dark = t.dark; if (K.ux && K.ux.applyTheme) K.ux.applyTheme(dark ? 'dark' : 'light'); else { H.setAttribute('data-theme', dark ? 'dark' : 'light'); try { localStorage.setItem('kot_theme', JSON.stringify(dark ? 'dark' : 'light')); } catch { /* */ } }
    if (salvar) { try { localStorage.setItem('kot_aparencia', t.id); } catch { /* */ } }
    document.querySelectorAll('.ap-op').forEach((b) => b.classList.toggle('on', b.dataset.ap === t.id));
  }
  // aplica cedo (antes de pintar) o que já estava salvo; o 🌙 antigo continua alternando Clássico/Noite
  { const s = get(); if (s && s !== 'classico' && s !== 'noite') H.setAttribute('data-visual', s); }
  document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('#uxThemeBtn')) setTimeout(() => { const d = H.getAttribute('data-theme') === 'dark'; H.removeAttribute('data-visual'); try { localStorage.setItem('kot_aparencia', d ? 'noite' : 'classico'); } catch { /* */ } }, 0); });

  let pop = null;
  function abrir() {
    if (!pop) {
      pop = document.createElement('div'); pop.id = 'apPop'; pop.className = 'ap-pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Escolher a aparência');
      pop.innerHTML = `<div class="ap-head"><b>🎨 Aparência do jogo</b><button type="button" class="ap-x" aria-label="Fechar">✕</button></div><p class="ap-sub">Escolha a que você mais gosta. Fica salva neste navegador e vale em todas as telas.</p><div class="ap-grid">${TEMAS.map((t) => `<button type="button" class="ap-op" data-ap="${t.id}"><span class="ap-prev" style="background:linear-gradient(135deg, ${t.cores[1]} 0 38%, ${t.cores[0]} 38% 100%)"><i style="background:${t.cores[2]}"></i><i style="background:${t.cores[0]};border-color:${t.cores[1]}"></i></span><b>${t.nome}</b><small>${t.desc}</small></button>`).join('')}</div>`;
      document.body.appendChild(pop);
      pop.addEventListener('click', (e) => { if (e.target.closest('.ap-x')) { pop.hidden = true; return; } const b = e.target.closest('.ap-op'); if (b) aplicar(b.dataset.ap, true); });
    }
    pop.hidden = false; const atual = get() || (H.getAttribute('data-theme') === 'dark' ? 'noite' : 'classico'); document.querySelectorAll('.ap-op').forEach((b) => b.classList.toggle('on', b.dataset.ap === atual));
  }
  function botao() {
    if (document.getElementById('apBtn')) return true;
    const ref = document.getElementById('uxThemeBtn');
    const b = document.createElement('button'); b.type = 'button'; b.id = 'apBtn'; b.title = 'Aparência do jogo (5 estilos)'; b.setAttribute('aria-label', 'Aparência do jogo'); b.textContent = '🎨';
    if (ref) { b.className = 'ux-btn'; ref.parentNode.insertBefore(b, ref); }
    else if (document.body.dataset.scene) { b.className = 'ap-flut'; document.body.appendChild(b); }
    else return false;
    b.addEventListener('click', abrir); return true;
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && pop && !pop.hidden) pop.hidden = true; });
  let n = 0; const iv = setInterval(() => { if (botao() || ++n > 30) clearInterval(iv); }, 300);
  window.KotAparencia = { TEMAS, aplicar, abrir };
})();
