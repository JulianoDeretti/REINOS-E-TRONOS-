// js/minigame-sons.js — Etapa 142 (Fase E): CADA MINIGAME COM SOM PRÓPRIO e mais vida.
// • Arcade (11 jogos): trilha curta própria de cada jogo durante a partida, contagem "3, 2, 1, JÁ!", efeitos para cada ação
//   (golpe, explosão, moeda, pulo, dano, chefe…) no "timbre" do jogo, fanfarra na vitória e lamento na derrota.
// • Minijogos das Festas (tribunal, banquete, tesouro, duelo, bardos): som por jogada, cartas/opções que entram animadas,
//   confete e selo pulando no resultado.
// • Cassino: fichas, cartas e roleta com som.
// Tudo sintetizado no navegador (sem arquivos). Respeita o volume/mudo do jogo (tecla M) e "reduzir movimento".
(function () {
  'use strict';
  const K = (window.KOT = window.KOT || {});
  let AC = null, OUT = null;
  function ctx() { try { if (!AC) { AC = new (window.AudioContext || window.webkitAudioContext)(); OUT = AC.createGain(); OUT.connect(AC.destination); } if (AC.state === 'suspended') AC.resume(); } catch { return null; } const p = K.audio && K.audio.state ? K.audio.state().prefs : { master: 0.7, sfx: 0.6, muted: false }; OUT.gain.value = p.muted ? 0 : (p.master ?? 0.7) * (p.sfx ?? 0.6); return AC; }
  const calm = () => document.documentElement.classList.contains('a11y-rm') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  function nota(f, d, tipo, v, atraso, f2) { const c = ctx(); if (!c) return; const t = c.currentTime + (atraso || 0); const o = c.createOscillator(), g = c.createGain(); o.type = tipo; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(OUT); o.start(t); o.stop(t + d + 0.02); }
  function ruido(d, v, atraso, hp, lp) { const c = ctx(); if (!c) return; const t = c.currentTime + (atraso || 0); const b = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * d)), c.sampleRate), x = b.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / x.length); const s = c.createBufferSource(); s.buffer = b; const f1 = c.createBiquadFilter(); f1.type = 'highpass'; f1.frequency.value = hp || 200; const f2 = c.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = lp || 5000; const g = c.createGain(); g.gain.setValueAtTime(v, t); s.connect(f1).connect(f2).connect(g).connect(OUT); s.start(t); }
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

  /* timbre de cada jogo: onda, tônica, escala, andamento */
  const MAJ = [0, 2, 4, 5, 7, 9, 11], MEN = [0, 2, 3, 5, 7, 8, 10], FRI = [0, 1, 3, 5, 7, 8, 10], PENT = [0, 3, 5, 7, 10];
  const PAL = {
    muralha: { w: 'square', r: 48, s: MEN, bpm: 128, nome: 'cerco' }, arena: { w: 'sawtooth', r: 50, s: FRI, bpm: 140, nome: 'arena' }, corvos: { w: 'triangle', r: 57, s: MEN, bpm: 118 },
    guardioes: { w: 'square', r: 52, s: MAJ, bpm: 112 }, corrida: { w: 'square', r: 55, s: MAJ, bpm: 150 }, masmorra: { w: 'triangle', r: 45, s: FRI, bpm: 96 },
    briga: { w: 'sawtooth', r: 47, s: PENT, bpm: 146 }, cripta: { w: 'sine', r: 43, s: FRI, bpm: 84 }, furtivo: { w: 'triangle', r: 50, s: PENT, bpm: 92 }, naval: { w: 'triangle', r: 53, s: MAJ, bpm: 104 },
    tribunal: { w: 'triangle', r: 55, s: MAJ, bpm: 90 }, banquete: { w: 'square', r: 60, s: MAJ, bpm: 120 }, tesouro: { w: 'sine', r: 62, s: PENT, bpm: 100 }, duelo: { w: 'sawtooth', r: 50, s: MEN, bpm: 130 }, bardos: { w: 'triangle', r: 64, s: MAJ, bpm: 110 },
    cassino: { w: 'sine', r: 67, s: MAJ, bpm: 100 },
  };
  const P = (id) => PAL[id] || PAL.guardioes;
  const grau = (p, i, oit) => mtof(p.r + 12 * (oit || 1) + p.s[((i % p.s.length) + p.s.length) % p.s.length] + 12 * Math.floor(i / p.s.length));

  /* efeitos por tipo de ação, no timbre do jogo */
  function fx(id, k) {
    const p = P(id), w = p.w;
    switch (k) {
      case 'coin': case 'eat': case 'fruit': case 'orb': nota(grau(p, 4), 0.07, 'square', 0.06); nota(grau(p, 7), 0.12, 'square', 0.06, 0.06); break;
      case 'boom': case 'blast': case 'bomb': case 'meteor': ruido(0.45, 0.22, 0, 60, 900); nota(90, 0.4, 'sawtooth', 0.08, 0, 40); break;
      case 'hurt': case 'die': case 'caught': nota(grau(p, 2), 0.25, w, 0.08, 0, grau(p, -3)); ruido(0.12, 0.08, 0, 800, 3000); break;
      case 'hit': case 'swing': case 'pow': case 'slam': case 'block': ruido(0.08, 0.18, 0, 1200, 6000); nota(grau(p, 0, 0), 0.09, w, 0.07); break;
      case 'ko': case 'bossdead': [0, 2, 4, 7].forEach((g, i) => nota(grau(p, g), 0.18, w, 0.07, i * 0.08)); ruido(0.5, 0.15, 0.1, 100, 1500); break;
      case 'boss': case 'bosshit': nota(grau(p, 0, 0), 0.5, 'sawtooth', 0.09, 0, grau(p, -2, 0)); break;
      case 'jump': case 'up': case 'boost': nota(grau(p, 0), 0.14, w, 0.06, 0, grau(p, 5)); break;
      case 'wave': case 'gate': case 'build': [0, 4].forEach((g, i) => nota(grau(p, g), 0.15, w, 0.06, i * 0.1)); break;
      case 'rain': case 'leak': case 'mud': case 'smoke': ruido(0.3, 0.06, 0, 300, 2500); break;
      default: nota(grau(p, 3), 0.06, w, 0.05);
    }
  }
  /* trilha curta de cada jogo (loop de 8 tempos com baixo e melodia) */
  let loop = 0, passo = 0;
  function trilha(id) {
    parar(); const p = P(id); const ms = 60000 / p.bpm / 2; passo = 0; const mel = [0, 2, 4, 2, 5, 4, 2, 1, 0, 4, 7, 5, 4, 2, 3, 1];
    loop = setInterval(() => { if (document.hidden) return; const i = passo++ % 16; if (i % 4 === 0) nota(grau(p, [0, 0, 3, 4][Math.floor(i / 4)], 0), ms / 1000 * 1.6, 'triangle', 0.045); if (i % 2 === 0) nota(grau(p, mel[i]), ms / 1000 * 0.9, p.w, 0.022); if (i % 4 === 2) ruido(0.04, 0.03, 0, 3000, 9000); }, ms);
  }
  function parar() { if (loop) clearInterval(loop); loop = 0; }
  function vitoria(id) { parar(); const p = P(id); [0, 2, 4, 7, 9, 11, 12].forEach((g, i) => nota(grau(p, g), 0.22, 'triangle', 0.08, i * 0.09)); }
  function derrota(id) { parar(); const p = P(id); [4, 3, 2, 0].forEach((g, i) => nota(grau(p, g, 0), 0.35, p.w, 0.06, i * 0.18)); }
  function contagem(host, id, fim) {
    const p = P(id); if (calm() || !host) { fim && fim(); return; }
    const o = document.createElement('div'); o.className = 'ms-conta'; host.appendChild(o); const seq = ['3', '2', '1', 'JÁ!'];
    seq.forEach((t, i) => setTimeout(() => { o.textContent = t; o.classList.remove('pop'); void o.offsetWidth; o.classList.add('pop'); nota(i === 3 ? grau(p, 7) : grau(p, 0), i === 3 ? 0.35 : 0.12, 'square', 0.07); }, i * 520));
    setTimeout(() => { o.remove(); fim && fim(); }, seq.length * 520 + 150);
  }

  /* ---------- Minijogos das Festas (DOM) ---------- */
  const FEST = [['tribunal', /tribunal|julg/i], ['banquete', /banquete|mesa|convid/i], ['tesouro', /tesouro|caça|cofre/i], ['duelo', /duelo|espada/i], ['bardos', /bard|canç|músic/i]];
  const festId = (ov) => { const t = (ov.querySelector('#mgTitle') || {}).textContent || ''; const f = FEST.find(([, re]) => re.test(t)); return f ? f[0] : 'bardos'; };
  function confete(el) { if (calm() || !el) return; const r = el.getBoundingClientRect(); for (let i = 0; i < 26; i++) { const s = document.createElement('i'); s.className = 'ms-conf'; s.style.left = (r.left + r.width / 2) + 'px'; s.style.top = (r.top + 20) + 'px'; s.style.setProperty('--dx', ((Math.random() - 0.5) * 360).toFixed(0) + 'px'); s.style.setProperty('--dy', (-120 - Math.random() * 160).toFixed(0) + 'px'); s.style.background = ['#f4d16e', '#c23b4c', '#5fb0ff', '#7ad37a', '#c58cff'][i % 5]; document.body.appendChild(s); setTimeout(() => s.remove(), 1600); } }
  const obs = new MutationObserver((ms) => {
    for (const m of ms) for (const n of m.addedNodes) {
      if (!(n instanceof HTMLElement)) continue;
      const ov = n.classList.contains('mg-overlay') ? n : n.closest && n.closest('.mg-overlay'); if (!ov) continue;
      const id = festId(ov);
      if (n.classList.contains('mg-overlay')) { trilha(id); setTimeout(() => { if (!ov.isConnected) parar(); }, 100); }
      const end = n.classList.contains('mg-end') ? n : n.querySelector && n.querySelector('.mg-end');
      if (end && !end.dataset.ms) { end.dataset.ms = '1'; const ruim = end.querySelector('.mg-badge.mg-t-fraco'); if (ruim) derrota(id); else { vitoria(id); confete(end.querySelector('.mg-badge') || end); } }
    }
    for (const m of ms) for (const n of m.removedNodes) if (n instanceof HTMLElement && n.classList.contains('mg-overlay')) parar();
  });
  obs.observe(document.body, { childList: true, subtree: true });
  document.addEventListener('click', (e) => {
    const t = e.target; if (!t.closest) return;
    const ov = t.closest('.mg-overlay'); if (ov) { const b = t.closest('button'); if (b && !b.disabled) { fx(festId(ov), b.id === 'mgClaim' ? 'coin' : 'hit'); b.classList.remove('ms-aperta'); void b.offsetWidth; b.classList.add('ms-aperta'); } return; }
    if (t.closest('[class^="cz-"], [class*=" cz-"]')) { const b = t.closest('button'); if (b) fx('cassino', /gir|roda|roleta/i.test(b.textContent) ? 'wave' : /apost|ficha/i.test(b.textContent) ? 'coin' : 'hit'); }
  }, true);
  window.KotSons = { fx, trilha, parar, vitoria, derrota, contagem, PAL };
})();
