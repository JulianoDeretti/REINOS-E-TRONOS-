// js/mapa-vida.js — Etapa 138: o mapa ganha VIDA. Baleias, golfinhos e barcos no mar, cervos na floresta, camelos no deserto,
// girafas na savana, cabras nas montanhas, pinguins no gelo, um dragão no vulcão, aves cruzando o céu e sombras de nuvens.
// Clique num animal: ele pula e conta uma curiosidade. Vale para o mapa da fundação e para o Mapa do Mundo.
// Respeita "reduzir movimento" (os bichos ficam parados) e nunca anda sobre regiões desconhecidas.
(function () {
  'use strict';
  const reduced = () => document.documentElement.classList.contains('a11y-rm') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const FAUNA = [
    { e: '🐋', t: ['oceano'], n: 3, fala: 'Uma baleia! Os pescadores dizem que ela guia os barcos perdidos de volta ao porto.' },
    { e: '🐬', t: ['oceano', 'costa', 'recife'], n: 4, fala: 'Golfinhos brincando na espuma: sinal de mar calmo para o comércio.' },
    { e: '⛵', t: ['oceano', 'costa'], n: 4, fala: 'Um veleiro mercante. Portos atraem navios como este — e ouro.' },
    { e: '🐠', t: ['recife'], n: 2, fala: 'Peixes do recife. Dizem que há pérolas escondidas entre os corais.' },
    { e: '🦌', t: ['floresta', 'vale'], n: 4, fala: 'Um cervo. Florestas dão madeira, caça… e às vezes bandidos escondidos.' },
    { e: '🐗', t: ['floresta', 'selva'], n: 2, fala: 'Um javali! Caçadores do reino adoram uma floresta dessas.' },
    { e: '🐫', t: ['deserto'], n: 3, fala: 'Uma caravana de camelos: atravessa o deserto levando especiarias.' },
    { e: '🦒', t: ['savana'], n: 3, fala: 'Uma girafa espiando o horizonte. Savanas são boas para gado e pastores.' },
    { e: '🐐', t: ['montanha', 'colina'], n: 3, fala: 'Uma cabra montesa. Montanhas guardam pedra, ferro… e minas a explorar.' },
    { e: '🐄', t: ['planicie', 'vale'], n: 4, fala: 'Uma vaca pastando. Planícies férteis viram fazendas e muita comida.' },
    { e: '🐧', t: ['congelada', 'tundra'], n: 2, fala: 'Pinguins! Ninguém sabe como vieram parar aqui.' },
    { e: '🐊', t: ['pantano'], n: 2, fala: 'Um crocodilo no pântano. Melhor não construir a capital aqui…' },
    { e: '🐒', t: ['selva'], n: 2, fala: 'Um macaco curioso. A selva esconde ruínas antigas.' },
    { e: '🐉', t: ['vulcanica'], n: 1, fala: 'UM DRAGÃO dormindo no vulcão. Talvez seja melhor não acordá-lo.' },
    { e: '🦄', t: ['magico'], n: 1, fala: 'Um unicórnio em terra mágica. Cristais e mana brotam por aqui.' },
    { e: '🦉', t: ['ruinas', 'antigas'], n: 1, fala: 'Uma coruja nas ruínas. Ela parece saber algo que você não sabe.' },
  ];
  const AVES = ['🦅', '🕊️', '🦆', '🐦'];
  const ALL = new Set(FAUNA.flatMap((f) => f.t));

  function mk(grid) {
    if (!grid || !grid.children.length) return null;
    let L = grid.querySelector(':scope > .mv-layer');
    if (L) return L;
    if (getComputedStyle(grid).position === 'static') grid.style.position = 'relative';
    L = document.createElement('div'); L.className = 'mv-layer'; L.setAttribute('aria-hidden', 'true'); grid.appendChild(L);
    return L;
  }
  const terrainOf = (c) => { const m = /terrain-([a-z]+)/.exec(c.className); return m ? m[1] : ''; };

  function popula(grid) {
    const L = mk(grid); if (!L || L.dataset.on === '1') return;
    const cells = [...grid.querySelectorAll(':scope > .territory-cell')]; if (cells.length < 20) return;
    const byT = {}; const cols = Math.max(1, Math.round(grid.scrollWidth / Math.max(1, cells[0].offsetWidth)));
    cells.forEach((c, i) => { const t = terrainOf(c); if (!ALL.has(t) || c.classList.contains('fog')) return; (byT[t] = byT[t] || []).push(i); });
    L.dataset.on = '1'; L.innerHTML = ''; const bichos = [];
    for (const f of FAUNA) {
      const pool = f.t.flatMap((t) => byT[t] || []); if (!pool.length) continue;
      for (let k = 0; k < f.n; k++) {
        const el = document.createElement('div'); el.className = 'mv-a'; el.textContent = f.e; el.title = 'Clique!'; el.dataset.fala = f.fala;
        const b = { el, f, i: pool[Math.floor(Math.random() * pool.length)], ok: new Set(f.t) }; L.appendChild(el); bichos.push(b);
      }
    }
    for (let k = 0; k < 3; k++) { const n = document.createElement('div'); n.className = 'mv-nuvem'; n.style.top = (12 + k * 30) + '%'; n.style.animationDelay = (-k * 23) + 's'; n.style.animationDuration = (70 + k * 15) + 's'; L.appendChild(n); }
    const ave = document.createElement('div'); ave.className = 'mv-ave'; ave.textContent = AVES[Math.floor(Math.random() * AVES.length)]; L.appendChild(ave);
    const pos = (b, instant) => {
      const c = cells[b.i]; if (!c) return; const s = c.offsetWidth;
      b.el.style.fontSize = Math.max(9, s * 0.72) + 'px'; if (instant) b.el.style.transition = 'none';
      b.el.style.transform = `translate(${c.offsetLeft + s * 0.14}px, ${c.offsetTop + s * 0.05}px)` + (b.dir < 0 ? ' scaleX(-1)' : '');
      if (instant) { void b.el.offsetWidth; b.el.style.transition = ''; }
    };
    bichos.forEach((b) => pos(b, true));
    const passo = () => {
      if (!L.isConnected) return clearInterval(L._iv);
      if (reduced()) return;
      /* poucos bichos por vez: o mapa parado quase não mexe na página (economia de bateria e de processamento) */
      const vez = bichos.slice().sort(() => Math.random() - 0.5).slice(0, 2);
      for (const b of vez) {
        const r = Math.floor(b.i / cols), c = b.i % cols, viz = [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].filter(([y, x]) => y >= 0 && x >= 0 && x < cols).map(([y, x]) => y * cols + x).filter((j) => cells[j] && b.ok.has(terrainOf(cells[j])) && !cells[j].classList.contains('fog'));
        if (!viz.length) continue; const j = viz[Math.floor(Math.random() * viz.length)]; b.dir = (j % cols) < c ? -1 : 1; b.i = j; pos(b);
      }
    };
    L._iv = setInterval(passo, 1400); L._pos = () => bichos.forEach((b) => pos(b, true));
  }

  // clique num bicho: ele pula e fala
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('.mv-a'); if (!a) return; e.stopPropagation(); e.preventDefault();
    a.classList.remove('pula'); void a.offsetWidth; a.classList.add('pula');
    document.querySelectorAll('.mv-fala').forEach((x) => x.remove());
    const r = a.getBoundingClientRect(); const d = document.createElement('div'); d.className = 'mv-fala'; d.setAttribute('role', 'status'); d.textContent = a.textContent + ' ' + a.dataset.fala;
    d.style.left = Math.min(window.innerWidth - 280, Math.max(8, r.left - 120)) + 'px'; d.style.top = Math.max(8, r.top - 64) + 'px'; document.body.appendChild(d);
    try { if (window.KotFun && KotFun.sfx) KotFun.sfx('step'); else if (window.KOT && KOT.fun && KOT.fun.sfx) KOT.fun.sfx('click'); } catch { /* sem som */ }
    setTimeout(() => d.remove(), 4200);
  }, true);

  // acompanha os mapas: cria a camada quando o mapa aparece e reposiciona ao dar zoom
  function tick() {
    for (const id of ['fullMapGrid', 'territoryGrid']) {
      const g = document.getElementById(id); if (!g || !g.offsetParent) continue;
      const L = g.querySelector(':scope > .mv-layer');
      if (!L) popula(g);
      else { const w = g.firstElementChild && g.firstElementChild.offsetWidth; if (w && L._w !== w) { L._w = w; if (L._pos) L._pos(); } }
    }
  }
  setInterval(tick, 1500);
  window.KotMapaVida = { refresh: tick };
})();
