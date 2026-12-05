// js/panorama-real.js — Etapa 141 (Fase D): o panorama do reino pintado com mais realismo.
// Céu em camadas com brilho do sol e névoa no horizonte, montanhas com relevo e neve, florestas ao longe, rio com reflexo,
// campos cultivados, castelo de pedra com volume (torres redondas, ameias, portão, bandeiras ao vento), casas de enxaimel,
// árvores com luz e sombra, nuvens volumosas, aves e luzes acesas à noite. Mantém as mesmas classes clicáveis (sol, lua, gato, carroça…).
(function () {
  'use strict';
  const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rngOf = (seed) => { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const mix = (a, b, t) => { const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const A = p(a), B = p(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  // estações: 0 primavera, 1 verão, 2 outono, 3 inverno
  const SEA = [
    { hill: ['#7fae5a', '#5f8f43', '#46763a'], field: ['#9fc06a', '#c9b45a', '#86a84f'], leaf: ['#5f9a4a', '#4a8540', '#77b25c'], far: '#8aa0b8' },
    { hill: ['#8fae4a', '#6f9438', '#557a2e'], field: ['#d8c25a', '#b8b04a', '#9ab04a'], leaf: ['#3f7a35', '#4f8a3a', '#2f6a2c'], far: '#8ea6bd' },
    { hill: ['#a8a04a', '#8a8238', '#6e6a30'], field: ['#c8913a', '#b8742a', '#d8b05a'], leaf: ['#c8742a', '#d89a3a', '#a8522a'], far: '#9aa4b4' },
    { hill: ['#e8eef2', '#cfd8de', '#b4c0c8'], field: ['#f2f5f7', '#dfe6ea', '#e9eef1'], leaf: ['#e8f0f4', '#cfd8dc', '#b8c4ca'], far: '#b8c4d2' },
  ];
  function sky(h) { // [topo, meio, horizonte, luz]
    if (h < 5 || h >= 21) return ['#060a1e', '#101a3e', '#1e2a54', '#3a4a7a'];
    if (h < 7) return ['#2a3a6e', '#c87a6a', '#f2b27a', '#ffd9a0'];
    if (h < 17) return ['#3f7cc4', '#7fb2e0', '#cfe4f2', '#fff6d8'];
    if (h < 19.5) return ['#3a5a9a', '#e09a6a', '#f6c47a', '#ffe0a0'];
    return ['#1a2250', '#5a4a7a', '#b0707a', '#e8a07a'];
  }
  // cumes por deslocamento de ponto médio (relevo fractal, como montanhas de verdade)
  function ridge(r, y0, amp, n, W) {
    const N = 64; let ys = new Array(N + 1).fill(0); ys[0] = r() * amp * 0.5; ys[N] = r() * amp * 0.5;
    for (let step = N; step > 1; step >>= 1) { const sc = amp * (step / N) * 1.4; for (let i = 0; i < N; i += step) { const m = i + step / 2; ys[m] = (ys[i] + ys[i + step]) / 2 + (r() - 0.35) * sc; } }
    const mx = Math.max(...ys), mn = Math.min(...ys); ys = ys.map((v) => (v - mn) / Math.max(1, mx - mn) * amp);
    let d = `M0 ${(y0 - ys[0]).toFixed(1)}`; for (let i = 1; i <= N; i++) d += ` L${((i / N) * W).toFixed(1)} ${(y0 - ys[i]).toFixed(1)}`; return d;
  }

  function scene(o) {
    const W = 1000, H = 240, r = rngOf(hash(String(o.seed))), si = o.si || 0, S = SEA[si], night = o.hour < 5.5 || o.hour >= 20, dusk = !night && (o.hour < 7 || o.hour > 17);
    const [c0, c1, c2, cl] = sky(o.hour), out = [];
    const ang = night ? ((o.hour >= 20 ? o.hour - 20 : o.hour + 4) / 9.5) : (o.hour - 5.5) / 14.5; const a = Math.max(0, Math.min(1, ang)); const sx = 80 + a * (W - 160), sy = 150 - Math.sin(a * Math.PI) * 112;
    const dim = (c) => (night ? mix(c, '#0c1430', 0.62) : dusk ? mix(c, '#7a4a3a', 0.18) : c);
    out.push(`<svg class="pano-svg pano-real" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Panorama do reino: ${esc(o.season[0])}, ${night ? 'noite' : 'dia'}, ${o.houses} casas e um castelo de era ${o.era}" xmlns="http://www.w3.org/2000/svg"><defs>
      <linearGradient id="rSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c0}"/><stop offset=".55" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>
      <radialGradient id="rSun" cx="${(sx / W).toFixed(3)}" cy="${(sy / H).toFixed(3)}" r=".5"><stop offset="0" stop-color="${cl}" stop-opacity="${night ? 0.25 : 0.75}"/><stop offset=".35" stop-color="${cl}" stop-opacity="${night ? 0.08 : 0.25}"/><stop offset="1" stop-color="${cl}" stop-opacity="0"/></radialGradient>
      <linearGradient id="rHaze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c2}" stop-opacity="0"/><stop offset="1" stop-color="${c2}" stop-opacity=".75"/></linearGradient>
      <linearGradient id="rMtn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${dim(mix(S.far, '#ffffff', 0.15))}"/><stop offset="1" stop-color="${dim(mix(S.far, c2, 0.5))}"/></linearGradient>
      <linearGradient id="rMtn2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${dim('#5e6f86')}"/><stop offset="1" stop-color="${dim(mix('#4a5a52', S.hill[2], 0.5))}"/></linearGradient>
      <linearGradient id="rHill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${dim(S.hill[0])}"/><stop offset="1" stop-color="${dim(S.hill[2])}"/></linearGradient>
      <linearGradient id="rRiver" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${dim(mix(c1, '#3a6a9a', 0.4))}"/><stop offset="1" stop-color="${dim('#2a4a6a')}"/></linearGradient>
      <linearGradient id="rStone" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${dim('#e2d8c2')}"/><stop offset=".55" stop-color="${dim('#c8bca2')}"/><stop offset="1" stop-color="${dim('#8e846e')}"/></linearGradient>
      <linearGradient id="rTower" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${dim('#a89e86')}"/><stop offset=".35" stop-color="${dim('#eae0ca')}"/><stop offset="1" stop-color="${dim('#857b65')}"/></linearGradient>
      <linearGradient id="rRoof" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${dim('#7a1f26')}"/><stop offset=".4" stop-color="${dim('#c23b3f')}"/><stop offset="1" stop-color="${dim('#5a161b')}"/></linearGradient>
      <linearGradient id="rCloud" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="${night ? '#6a7090' : dusk ? '#e0a890' : '#c8d2de'}"/></linearGradient>
      <pattern id="rBricks" width="10" height="6" patternUnits="userSpaceOnUse"><path d="M0 0H10M0 3H10M0 0V3M5 3V6" stroke="#5a5040" stroke-width=".35" opacity=".45" fill="none"/></pattern>
      <linearGradient id="rLado" x1="0" y1="0" x2="1" y2="0.35"><stop offset="0" stop-color="#ffffff" stop-opacity="${night ? 0.02 : 0.12}"/><stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".18"/></linearGradient>
      <radialGradient id="rVig" cx=".5" cy=".55" r=".75"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="${night ? 0.5 : 0.28}"/></radialGradient>
      <radialGradient id="rWin"><stop offset="0" stop-color="#ffe9a0"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient>
    </defs><rect width="${W}" height="${H}" fill="url(#rSky)"/><rect width="${W}" height="${H}" fill="url(#rSun)"/>`);
    if (night) { for (let i = 0; i < 70; i++) out.push(`<circle class="pano-star" style="animation-delay:${(r() * 3).toFixed(1)}s" cx="${(r() * W).toFixed(0)}" cy="${(r() * 130).toFixed(0)}" r="${(0.4 + r() * 1.1).toFixed(1)}" fill="#fff" opacity="${(0.5 + r() * 0.5).toFixed(2)}"/>`); out.push(`<path d="M0 60 Q300 20 600 70 T1000 40" stroke="#c8d4ff" stroke-width="26" opacity=".05" fill="none"/>`); }
    out.push(night ? `<circle cx="${sx}" cy="${sy}" r="34" fill="#f4eed0" opacity=".12"/><circle class="pano-moon" style="cursor:pointer" cx="${sx}" cy="${sy}" r="19" fill="#f4eed0"/><circle cx="${sx - 5}" cy="${sy - 4}" r="4" fill="#d8d0b0" opacity=".6"/><circle cx="${sx + 6}" cy="${sy + 5}" r="3" fill="#d8d0b0" opacity=".5"/>`
      : `<circle cx="${sx}" cy="${sy}" r="46" fill="${cl}" opacity=".22"/><circle class="pano-sun" style="cursor:pointer" cx="${sx}" cy="${sy}" r="17" fill="#fff6c8"/>${!dusk ? Array.from({ length: 5 }, (_, i) => `<path d="M${sx} ${sy} L${sx - 160 + i * 80} 240 L${sx - 120 + i * 80} 240Z" fill="#fff8d8" opacity=".045"/>`).join('') : ''}`);
    // nuvens volumosas
    for (let i = 0; i < 4; i++) { const cx = 80 + i * 260 + r() * 60, cy = 30 + r() * 46, s = 0.7 + r() * 0.6; out.push(`<g class="pano-cloud" style="animation-duration:${55 + i * 15}s;animation-delay:-${i * 17}s" opacity="${night ? 0.22 : 0.92}"><g transform="translate(${cx.toFixed(0)} ${cy.toFixed(0)}) scale(${s.toFixed(2)})"><ellipse cx="0" cy="6" rx="58" ry="12" fill="url(#rCloud)"/><circle cx="-26" cy="-2" r="16" fill="url(#rCloud)"/><circle cx="2" cy="-10" r="22" fill="url(#rCloud)"/><circle cx="30" cy="-1" r="15" fill="url(#rCloud)"/></g></g>`); }
    // aves
    if (!night) for (let i = 0; i < 5; i++) { const x = 600 + r() * 300, y = 50 + r() * 40; out.push(`<path class="pano-bird" style="animation-delay:-${(r() * 4).toFixed(1)}s" d="M${x.toFixed(0)} ${y.toFixed(0)} q4 -4 8 0 q4 -4 8 0" stroke="${dusk ? '#3a2a2a' : '#2a3040'}" stroke-width="1.3" fill="none"/>`); }
    // montanhas: distantes (com neve) e próximas
    const far = ridge(r, 160, 88, 14, W); const farP = `${far} L${W} ${H} L0 ${H}Z`;
    out.push(`<clipPath id="rNeve"><rect width="${W}" height="${(160 - 88 * 0.8 + r() * 5).toFixed(0)}"/></clipPath><path d="${farP}" fill="url(#rMtn)"/><path d="${farP}" fill="${night ? '#a8b2d4' : '#f4f7fb'}" opacity=".9" clip-path="url(#rNeve)"/><path d="${farP}" fill="url(#rLado)"/>`);
    out.push(`<rect y="100" width="${W}" height="80" fill="url(#rHaze)"/>`);
    { const p2 = `${ridge(r, 182, 52, 22, W)} L${W} ${H} L0 ${H}Z`; out.push(`<path d="${p2}" fill="url(#rMtn2)"/><path d="${p2}" fill="url(#rLado)"/>`); }
    // floresta distante (silhuetas)
    { let f = ''; for (let x = -10; x < W + 10; x += 7 + r() * 5) { const y = 178 + Math.sin(x / 90) * 6 + r() * 4, h = 10 + r() * 9; f += `M${x.toFixed(0)} ${y.toFixed(0)} l4 ${-h.toFixed(0)} l4 ${h.toFixed(0)}Z`; } out.push(`<path d="${f}" fill="${dim(mix(S.leaf[1], '#2a3a3a', 0.45))}" opacity=".9"/>`); }
    // colinas e campos
    out.push(`<path d="M0 194 Q160 170 320 190 T640 186 T1000 182 V${H} H0z" fill="url(#rHill)"/>`);
    for (let i = 0; i < 7; i++) { const x = r() * W, w = 60 + r() * 90, y = 196 + r() * 12, col = dim(S.field[i % 3]); out.push(`<path d="M${x.toFixed(0)} ${y.toFixed(0)} l${w.toFixed(0)} -4 l10 10 l-${w.toFixed(0)} 4z" fill="${col}" opacity=".85"/><path d="M${(x + 6).toFixed(0)} ${(y + 2).toFixed(0)} l${(w - 4).toFixed(0)} -4 M${(x + 8).toFixed(0)} ${(y + 5).toFixed(0)} l${(w - 4).toFixed(0)} -4" stroke="${mix(col, '#3a3020', 0.4)}" stroke-width=".6" opacity=".5"/>`); }
    // rio com reflexo
    out.push(`<path d="M1000 198 C820 204 760 214 640 216 C520 218 470 226 360 230 C250 234 120 236 -10 240 L-10 246 C120 242 250 240 360 238 C480 234 530 226 640 224 C770 222 830 212 1000 206Z" fill="url(#rRiver)"/><path class="pano-river-shine" d="M900 203 C840 207 790 213 700 217 M520 224 C460 228 420 231 360 233" stroke="${night ? '#8090c0' : '#ffffff'}" stroke-width="1" opacity=".45" fill="none"/>`);
    // árvores com luz e sombra
    const arvore = (x, y, s, conifera) => { const L = S.leaf, sh = `<ellipse cx="${(x + 6 * s).toFixed(1)}" cy="${(y + 1).toFixed(1)}" rx="${(12 * s).toFixed(1)}" ry="${(3 * s).toFixed(1)}" fill="#000" opacity=".22"/>`;
      if (conifera || si === 3) return sh + `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(2)})"><rect x="-2" y="-8" width="4" height="9" fill="${dim('#4a2e18')}"/><path d="M0 -46 L-14 -8 H14Z" fill="${dim(L[1])}"/><path d="M0 -46 L-14 -8 H0Z" fill="${dim(mix(L[1], '#ffffff', 0.18))}"/><path d="M0 -34 L-11 -18 H11Z" fill="${dim(L[0])}" opacity=".8"/></g>`;
      return sh + `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(2)})"><path d="M-2 0 L-1.5 -16 L1.5 -16 L2 0Z" fill="${dim('#5a3a1e')}"/><circle cx="-7" cy="-20" r="9" fill="${dim(L[1])}"/><circle cx="7" cy="-21" r="9" fill="${dim(mix(L[1], '#000000', 0.15))}"/><circle cx="0" cy="-29" r="11" fill="${dim(L[0])}"/><circle cx="-4" cy="-32" r="5" fill="${dim(mix(L[0], '#ffffff', 0.25))}" opacity=".7"/></g>`; };
    const trees = []; for (let i = 0; i < 14; i++) { const x = 15 + r() * 970; if (x > 380 && x < 620) continue; trees.push([x, 210 + r() * 22, 0.5 + r() * 0.5, r() < 0.45]); } trees.sort((p, q) => p[1] - q[1]); trees.forEach((t) => out.push(arvore(...t)));
    // castelo de pedra
    out.push(castelo(500, 202, Math.min(6, o.era || 1), night, dim));
    // casas de enxaimel
    const rr = rngOf(hash(o.seed + 'h')); const casas = [];
    for (let i = 0; i < o.houses; i++) { const side = i % 2 ? 1 : -1, k = Math.floor(i / 2), x = 500 + side * (118 + k * 50 + rr() * 16); if (x < 30 || x > 970) continue; casas.push([x, 210 + rr() * 14, 26 + rr() * 10, 18 + rr() * 8, i]); }
    casas.sort((p, q) => p[1] - q[1]).forEach(([x, y, w, h, i]) => { const roof = ['#8a3b2a', '#a0522d', '#6a3a2a', '#7a4a2a'][i % 4];
      out.push(`<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)})"><ellipse cx="4" cy="1" rx="${(w / 2 + 6).toFixed(0)}" ry="3" fill="#000" opacity=".2"/><rect x="${-w / 2}" y="${-h}" width="${w}" height="${h}" fill="${dim('#efe3c4')}"/><rect x="${w / 6}" y="${-h}" width="${w / 3}" height="${h}" fill="#000" opacity=".12"/><path d="M${-w / 2} ${-h} H${w / 2} M${-w / 2} ${-h / 2} H${w / 2} M${-w / 2 + 3} ${-h} V0 M${w / 2 - 3} ${-h} V0 M${-w / 2 + 3} ${-h} L${-w / 6} ${-h / 2}" stroke="${dim('#5a3a1e')}" stroke-width="1.4"/><path d="M${-w / 2 - 4} ${-h + 1} L0 ${-h - 14} L${w / 2 + 4} ${-h + 1}z" fill="${dim(roof)}"/><path d="M0 ${-h - 14} L${w / 2 + 4} ${-h + 1} H${w / 4}z" fill="#000" opacity=".2"/><rect x="-3" y="${-h + 5}" width="6" height="6" fill="${night ? '#ffd86a' : dim('#4a5060')}"/>${night ? `<circle cx="0" cy="${-h + 8}" r="9" fill="url(#rWin)" opacity=".6"/>` : ''}${si >= 2 && i % 2 === 0 ? `<rect x="${w / 4}" y="${-h - 16}" width="4" height="9" fill="${dim('#6a5a4a')}"/><circle class="pano-smoke" style="animation-delay:-${(i * 0.7).toFixed(1)}s" cx="${w / 4 + 2}" cy="${-h - 20}" r="3.4" fill="#d8d8d8" opacity=".55"/>` : ''}</g>`); });
    // estrada e carroça, gato, maravilhas
    out.push(`<path d="M-10 236 Q250 216 480 222 T1010 228" stroke="${dim('#b8965a')}" stroke-width="8" fill="none" opacity=".85"/><path d="M-10 236 Q250 216 480 222 T1010 228" stroke="${dim('#d8bc84')}" stroke-width="2" fill="none" stroke-dasharray="6 10" opacity=".6"/><g class="pano-cart"><rect x="0" y="-9" width="22" height="9" fill="#8a5a2a"/><path d="M0 -9 Q11 -18 22 -9" fill="#e8dcc0"/><circle cx="4" cy="1" r="3.4" fill="#4a3a2a"/><circle cx="18" cy="1" r="3.4" fill="#4a3a2a"/><path d="M22 -6 l9 0 l3 -5" stroke="#6a4a2a" stroke-width="2" fill="none"/><ellipse cx="38" cy="-5" rx="6" ry="4" fill="#7a5a3a"/></g>`);
    out.push(`<g class="pano-cat" style="cursor:pointer" transform="translate(92 226)"><title>Um gato preguiçoso</title><path class="pano-tail" d="M-10 -6q-9-2-6-11" stroke="#d98a3a" stroke-width="3.2" fill="none" stroke-linecap="round"/><ellipse cx="0" cy="-5" rx="10" ry="6.5" fill="#d98a3a"/><circle cx="9" cy="-11" r="5.4" fill="#d98a3a"/><path d="M5.5 -15l1.6-4.4 2.6 3.2zM10 -15.5l2.8-4 1.2 4.6z" fill="#d98a3a"/><circle cx="10.4" cy="-11.4" r="1" fill="#222"/><path d="M-4 -3v5M3 -3v5" stroke="#b8742a" stroke-width="2"/></g>`);
    { const w = o.wonders || []; w.forEach((p, i) => { const x = 60 + i * (880 / Math.max(6, w.length)); out.push(`<g class="pano-wonder" style="cursor:pointer" data-react="${p.icon}" data-name="${esc(p.name)}" transform="translate(${Math.round(x)} 168)"><title>${esc(p.name)} — ${esc(p.desc)}</title><ellipse cx="0" cy="8" rx="20" ry="5" fill="rgba(0,0,0,.28)"/><rect x="-15" y="-4" width="30" height="11" rx="2" fill="#cdbf9f" stroke="#6a5f48"/><text x="0" y="-6" font-size="30" text-anchor="middle">${p.icon}</text></g>`); }); }
    if (si === 0) for (let i = 0; i < 16; i++) out.push(`<circle class="pano-petal" style="animation-delay:-${(r() * 9).toFixed(1)}s;animation-duration:${(7 + r() * 5).toFixed(1)}s" cx="${(r() * W).toFixed(0)}" cy="${(r() * 60).toFixed(0)}" r="2.4" fill="#f6b6cf"/>`);
    if (si === 3) for (let i = 0; i < 40; i++) out.push(`<circle class="pano-snow" style="animation-delay:-${(r() * 8).toFixed(1)}s;animation-duration:${(5 + r() * 5).toFixed(1)}s" cx="${(r() * W).toFixed(0)}" cy="${(r() * 40).toFixed(0)}" r="1.8" fill="#fff"/>`);
    out.push(`<rect width="${W}" height="${H}" fill="url(#rVig)" pointer-events="none"/>`);
    const u = 'k' + Math.floor(Math.random() * 1e9).toString(36); // ids únicos: dois panoramas na mesma página não trocam as cores
    return (out.join('') + '</svg>').replace(/id="r([A-Z]\w*)"/g, `id="r$1${u}"`).replace(/url\(#r([A-Z]\w*)\)/g, `url(#r$1${u})`);
  }
  function castelo(cx, cy, e, night, dim) {
    const w = 84 + e * 14, h = 50 + e * 7; let s = `<g transform="translate(${cx} ${cy})"><ellipse cx="6" cy="2" rx="${w / 2 + 40}" ry="6" fill="#000" opacity=".25"/>`;
    s += `<rect x="${-w / 2}" y="${-h}" width="${w}" height="${h}" fill="url(#rStone)"/><rect x="${-w / 2}" y="${-h}" width="${w}" height="${h}" fill="url(#rBricks)"/>`;
    const n = 7 + e, mw = w / n; for (let i = 0; i < n; i += 1) s += `<rect x="${(-w / 2 + i * mw + 1).toFixed(1)}" y="${-h - 7}" width="${(mw * 0.6).toFixed(1)}" height="7" fill="url(#rStone)"/>`;
    s += `<path d="M-11 0 V-20 Q0 -32 11 -20 V0Z" fill="${dim('#2a1a0c')}"/><path d="M-9 -2 V-19 Q0 -29 9 -19 V-2" stroke="${dim('#6a5a4a')}" stroke-width="1" fill="none"/>${[-6, -2, 2, 6].map((x) => `<path d="M${x} -26 V-2" stroke="${dim('#5a4a3a')}" stroke-width=".8"/>`).join('')}`;
    for (const x of [-w / 4, w / 4]) s += `<rect x="${x - 3}" y="${-h + 12}" width="6" height="10" rx="3" fill="${night ? '#ffd86a' : dim('#2a2a34')}"/>${night ? `<circle cx="${x}" cy="${-h + 17}" r="10" fill="url(#rWin)" opacity=".7"/>` : ''}`;
    const torre = (x, hh, rr) => { let t = `<rect x="${x - rr}" y="${-hh}" width="${rr * 2}" height="${hh}" fill="url(#rTower)"/><rect x="${x - rr}" y="${-hh}" width="${rr * 2}" height="${hh}" fill="url(#rBricks)"/>`; for (let i = 0; i < 4; i++) t += `<rect x="${x - rr + i * (rr / 2) + 0.5}" y="${-hh - 6}" width="${rr / 3}" height="6" fill="url(#rTower)"/>`;
      t += `<path d="M${x - rr - 3} ${-hh - 6} L${x} ${-hh - 6 - rr * 2.4} L${x + rr + 3} ${-hh - 6}Z" fill="url(#rRoof)"/><line x1="${x}" y1="${-hh - 6 - rr * 2.4}" x2="${x}" y2="${-hh - 18 - rr * 2.4}" stroke="#3a2a1a" stroke-width="1.2"/><path class="pano-flag" d="M${x} ${-hh - 18 - rr * 2.4} q7 2 14 0 q-3 4 0 7 q-7 2 -14 0z" fill="#c23b4c"/>`;
      t += `<rect x="${x - 2.5}" y="${-hh + 14}" width="5" height="9" rx="2.5" fill="${night ? '#ffd86a' : dim('#2a2a34')}"/>${night ? `<circle cx="${x}" cy="${-hh + 18}" r="9" fill="url(#rWin)" opacity=".7"/>` : ''}`; return t; };
    s += torre(-w / 2, h + 26, 12) + torre(w / 2, h + 26, 12); if (e >= 2) s += torre(0, h + 46, 14); if (e >= 4) s += torre(-w / 4, h + 14, 9) + torre(w / 4, h + 14, 9);
    return s + '</g>';
  }
  window.KotPanoReal = scene;
})();
