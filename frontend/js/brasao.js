// js/brasao.js — Etapas 119–120: BRASÃO DE ARMAS do reino, desenhado em SVG (sem imagens). Mesma ideia da bandeira.js: determinístico (mesmo reino, mesmo brasão), sem Math.random,
// e nada que o usuário digita entra cru no SVG (nome escapado, cores só #rrggbb ou do catálogo). Etapa 120: acabamento realista e medieval — esmaltes com degradê metálico e grão,
// escudo com aro de aço e rebites, elmo de torneio com viseira e gorjal, torse (rolo de tecido), paquife de acanto com nervuras, coroa conforme o regime e cargas de animais (leão, águia, dragão).
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.KOTBrasao = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const HEX = /^#[0-9a-fA-F]{6}$/;
  /* esmaltes tradicionais: dois METAIS (ouro, prata) e cinco CORES; a regra heráldica é não pôr cor sobre cor nem metal sobre metal */
  const METAIS = { ouro: '#e4b93a', prata: '#eceff4' };
  const CORES = { goles: '#b3262e', blau: '#1f4f9a', sinopla: '#2f7a3f', purpura: '#6a2a8a', sable: '#1c1a24' };
  const PARTICOES = ['inteira', 'quartelado', 'partido', 'cortado', 'cruz', 'bandado', 'chefe', 'aspa'];
  const CARGAS = ['cruz', 'torre', 'coroa', 'estrela', 'lua', 'espada', 'arvore', 'flor', 'grade', 'leao', 'aguia', 'dragao', 'castelo', 'machado', 'chaves', 'ferradura'];
  const NOMES = { cruz: 'Cruz', torre: 'Torre', coroa: 'Coroa', estrela: 'Estrela', lua: 'Lua', espada: 'Espada', arvore: 'Árvore', flor: 'Flor-de-lis', grade: 'Grade de castelo', leao: 'Leão rampante', aguia: 'Águia', dragao: 'Dragão', castelo: 'Castelo', machado: 'Machados', chaves: 'Chaves cruzadas', ferradura: 'Ferradura' };
  const COROAS = ['plumas', 'baronete', 'conde', 'duque', 'rei', 'imperador', 'louros', 'mitra'];
  /* o regime do reino decide o que coroa o elmo (as 19 formas de governo do jogo) */
  const COROA_POR_GOVERNO = { monarquia_absoluta: 'rei', monarquia_constitucional: 'rei', monarquia_eletiva: 'conde', imperio: 'imperador', aristocracia: 'duque', plutocracia: 'baronete', teocracia: 'mitra', republica: 'louros', democracia_direta: 'louros', democracia_representativa: 'louros', presidencialismo: 'louros', parlamentarismo: 'louros', semipresidencialismo: 'louros', federacao: 'louros', ditadura: 'plumas', totalitarismo: 'plumas', tecnocracia: 'plumas', cleptocracia: 'baronete', anarquia: 'plumas' };
  const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const lum = (h) => { const [r, g, b] = rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const mix = (a, b, t) => { const A = rgb(a), B = rgb(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  const f1 = (n) => (Math.round(n * 10) / 10).toString();
  const SHIELD = 'M80 128 H220 V214 C220 262 186 292 150 314 C114 292 80 262 80 214 Z';
  const EDGE = '#14102a', ACO = ['#f4f6fa', '#b9bfca', '#6f7686'];

  function esmalte(color) { if (!HEX.test(color || '')) return CORES.goles; const L = rgb(color); let best = CORES.goles, d = 1e9; for (const c of Object.values(CORES)) { const C = rgb(c); const dd = (C[0] - L[0]) ** 2 + (C[1] - L[1]) ** 2 + (C[2] - L[2]) ** 2; if (dd < d) { d = dd; best = c; } } return best; }

  /* ---------- peças de desenho ---------- */
  /* membro com contorno: o traço largo escuro por baixo e o traço da cor por cima dão um contorno limpo em qualquer ângulo */
  const limb = (d, w, fill, op = '') => `<path d="${d}" fill="none" stroke="${EDGE}" stroke-width="${f1(w + 2.4)}" stroke-linecap="round" stroke-linejoin="round"${op}/><path d="${d}" fill="none" stroke="${fill}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${op}/>`;
  const blob = (el, fill) => el.replace('/>', ` fill="${fill}" stroke="${EDGE}" stroke-width="1.5" stroke-linejoin="round"/>`);

  function carga(kind, x, y, s, fill, detalhe) {
    const T = `transform="translate(${x} ${y}) scale(${s})"`, sw = f1(1.5 / s), d = detalhe; /* d: cor do traço de detalhe (escura sobre cor clara e vice-versa) */
    const P = (dd, extra = '') => `<path d="${dd}" fill="${fill}" stroke="${EDGE}" stroke-width="${sw}" stroke-linejoin="round"${extra}/>`;
    switch (kind) {
      case 'cruz': return `<g ${T}>${P('M-4 -20 H4 L5 -5 L20 -4 V4 L5 5 L4 20 H-4 L-5 5 L-20 4 V-4 L-5 -5 Z')}<path d="M0 -15 V15 M-15 0 H15" stroke="${d}" stroke-width=".7" opacity=".5"/></g>`;
      case 'torre': return `<g ${T}>${P('M-12 18 V-6 H-14 V-16 H-8 V-12 H-3 V-16 H3 V-12 H8 V-16 H14 V-6 H12 V18 Z')}<path d="M-4 18 V8 C-4 3 4 3 4 8 V18 Z" fill="${EDGE}"/><path d="M-12 -2 H12 M-12 6 H-5 M5 6 H12 M-12 12 H-6 M6 12 H12" stroke="${d}" stroke-width=".6" opacity=".5"/></g>`;
      case 'coroa': return `<g ${T}>${P('M-16 12 L-19 -11 L-8 -1 L0 -15 L8 -1 L19 -11 L16 12 Z')}${P('M-16 12 H16 V18 H-16 Z')}<circle cx="-19" cy="-12" r="2.2" fill="${fill}" stroke="${EDGE}" stroke-width="${sw}"/><circle cx="0" cy="-16.5" r="2.2" fill="${fill}" stroke="${EDGE}" stroke-width="${sw}"/><circle cx="19" cy="-12" r="2.2" fill="${fill}" stroke="${EDGE}" stroke-width="${sw}"/><circle cx="0" cy="15" r="1.6" fill="${EDGE}"/></g>`;
      case 'estrela': { const p = []; for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8 - Math.PI / 2, r = i % 2 ? 7 : 21; p.push(f1(Math.cos(a) * r) + ' ' + f1(Math.sin(a) * r)); } return `<g ${T}>${P('M' + p.join(' L') + ' Z')}<circle r="3" fill="${d}" opacity=".35"/></g>`; }
      case 'lua': return `<g ${T}>${P('M7 -19 A19 19 0 1 0 7 19 A24 24 0 0 1 7 -19 Z')}</g>`;
      case 'espada': return `<g ${T}>${P('M-2.4 -21 L2.4 -21 L3.2 9 H11 V13.5 H3.2 V17 H6 V21 H-6 V17 H-3.2 V13.5 H-11 V9 H-3.2 Z')}<path d="M0 -18 V8" stroke="${d}" stroke-width=".8" opacity=".55"/></g>`;
      case 'arvore': return `<g ${T}>${P('M-3 21 V3 H3 V21 Z')}${[[0, -8, 11], [-10, 1, 8], [10, 1, 8], [-5, -2, 7], [5, -2, 7]].map(([a, b, r]) => `<circle cx="${a}" cy="${b}" r="${r}" fill="${fill}" stroke="${EDGE}" stroke-width="${sw}"/>`).join('')}<circle cx="0" cy="-6" r="9" fill="${fill}"/></g>`;
      case 'flor': return `<g ${T}>${P('M0 -21 C9 -11 9 -1 0 7 C-9 -1 -9 -11 0 -21 Z')}${P('M-3 7 H3 V13 H-3 Z M-13 10 H13 V15 H-13 Z')}${P('M-3 4 C-7 -4 -17 -6 -18 2 C-18 9 -9 10 -4 8 Z')}${P('M3 4 C7 -4 17 -6 18 2 C18 9 9 10 4 8 Z')}</g>`;
      case 'grade': { let g = ''; for (let i = -12; i <= 12; i += 8) g += `<path d="M${i} -16 V16"/>`; for (let j = -10; j <= 10; j += 10) g += `<path d="M-15 ${j} H15"/>`; return `<g transform="translate(${x} ${y}) scale(${s})" fill="none"><path d="M-15 -16 H15 V9 C15 14 6 18 0 20 C-6 18 -15 14 -15 9 Z" stroke="${EDGE}" stroke-width="6.2"/><g stroke="${EDGE}" stroke-width="6" stroke-linecap="round">${g}</g><path d="M-15 -16 H15 V9 C15 14 6 18 0 20 C-6 18 -15 14 -15 9 Z" stroke="${fill}" stroke-width="2.8"/><g stroke="${fill}" stroke-width="3" stroke-linecap="round">${g}</g></g>`; }
      case 'castelo': return `<g ${T}>${P('M-20 18 V-2 H-16 V-9 H-12 V-5 H-8 V-9 H-4 V-5 H0 V-14 H3 V-18 H5 V-14 H7 V-18 H9 V-14 H12 V-18 H14 V-14 H16 V-5 H20 V18 Z')}${P('M-20 18 V-2 H-16 V-9 H-12 V-5 H-8 V-9 H-4 V-5 H0 V18 Z', ' opacity=".18"')}<path d="M-6 18 V9 C-6 3 6 3 6 9 V18 Z" fill="${EDGE}"/><path d="M-13 3 V8 M12 -9 V-3 M5 -9 V-3" stroke="${EDGE}" stroke-width="2.2"/></g>`;
      case 'machado': { const m = (r) => `<g transform="rotate(${r})">${P('M-1.6 -22 H1.6 V22 H-1.6 Z')}${P('M1.6 -20 C14 -23 17 -9 1.6 -4 Z')}</g>`; return `<g ${T}>${m(-28)}${m(28)}</g>`; }
      case 'chaves': { const k = (r) => `<g transform="rotate(${r})">${P('M-1.8 -4 H1.8 V22 H-1.8 Z')}<circle cx="0" cy="-13" r="7.5" fill="${fill}" stroke="${EDGE}" stroke-width="${sw}"/><circle cx="0" cy="-13" r="3.2" fill="${EDGE}"/>${P('M1.8 12 H8 V16 H1.8 Z M1.8 18 H6 V22 H1.8 Z')}</g>`; return `<g ${T}>${k(-30)}${k(30)}</g>`; }
      case 'ferradura': return `<g ${T}>${P('M-14 20 V16 H-8 C-8 16 -14 8 -14 -2 C-14 -16 -7 -21 0 -21 C7 -21 14 -16 14 -2 C14 8 8 16 8 16 H14 V20 H5 C5 20 9 12 9 -2 C9 -12 5 -15 0 -15 C-5 -15 -9 -12 -9 -2 C-9 12 -5 20 -5 20 Z')}${[[-11.5, 10], [-11.5, 0], [-10, -9], [11.5, 10], [11.5, 0], [10, -9]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="1.1" fill="${EDGE}"/>`).join('')}</g>`;
      case 'leao': { /* leão rampante voltado para a esquerda: juba em anel, corpo erguido, duas patas dianteiras, duas traseiras e cauda em S com tufo */
        const juba = [[-9, -21], [-3, -24], [3, -21], [6, -15], [4, -9], [-12, -16], [-10, -9]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="4.6" fill="${fill}" stroke="${EDGE}" stroke-width="${sw}"/>`).join('');
        return `<g ${T}>${limb('M9 6 C18 7 22 -2 17 -8', 2.6, fill)}<circle cx="17" cy="-9.5" r="3.4" fill="${fill}" stroke="${EDGE}" stroke-width="${sw}"/>${limb('M2 8 C-2 14 -4 19 -10 22', 6, fill)}${limb('M8 9 C12 15 10 20 15 22', 5.4, fill)}`
          + blob('<path d="M-3 -8 C-9 0 -4 12 4 14 C12 14 14 4 11 -4 C9 -10 2 -12 -3 -8 Z"/>', fill) + limb('M6 -4 C13 -8 16 -14 14 -20', 4.2, fill) + limb('M-2 -2 C-9 -4 -14 -8 -17 -14', 4.4, fill) + juba
          + blob('<ellipse cx="-6" cy="-14" rx="6.6" ry="6"/>', fill) + `<path d="M-11 -13 L-19 -11 L-12 -8.6 Z" fill="${fill}" stroke="${EDGE}" stroke-width="${sw}" stroke-linejoin="round"/><path d="M-12 -9.4 Q-15 -6 -11 -5.6" fill="none" stroke="#b3262e" stroke-width="1.5" stroke-linecap="round"/><circle cx="-8.4" cy="-15.6" r="1.3" fill="${EDGE}"/><path d="M-17 -14 l-3 -2 M-17 -14 l-3.4 .6 M-10 22 l-3 .4 M-10 22 l-2 -2" stroke="#b3262e" stroke-width="1.2" stroke-linecap="round"/><path d="M1 -2 C4 4 3 9 0 12 M6 -2 C8 3 8 7 6 10" fill="none" stroke="${d}" stroke-width=".8" opacity=".5"/></g>`; }
      case 'aguia': { /* águia de asas erguidas: penas em leque saindo dos ombros, corpo, cauda curta, cabeça de perfil e garras */
        const asa = (m) => `<g transform="scale(${m} 1) translate(4 -5)">${[[-4, 26], [-16, 30], [-30, 30], [-44, 26], [-58, 22], [-72, 17], [8, 20]].map(([r, l]) => `<g transform="rotate(${r})"><ellipse cx="${f1(l / 2 + 1)}" cy="0" rx="${f1(l / 2)}" ry="3.2" fill="${fill}" stroke="${EDGE}" stroke-width="${sw}"/><path d="M3 0 H${l - 2}" stroke="${d}" stroke-width=".6" opacity=".5"/></g>`).join('')}</g>`;
        return `<g ${T}>${[-14, 0, 14].map((r) => `<g transform="translate(0 10) rotate(${r})"><ellipse cx="0" cy="8" rx="3.2" ry="8" fill="${fill}" stroke="${EDGE}" stroke-width="${sw}"/></g>`).join('')}${asa(1)}${asa(-1)}${blob('<ellipse cx="0" cy="3" rx="6.6" ry="11"/>', fill)}${blob('<circle cx="-1.5" cy="-11" r="4.4"/>', fill)}<path d="M-5.4 -12.6 L-11.4 -10.4 L-5.8 -8.4 Z" fill="${METAIS.ouro}" stroke="${EDGE}" stroke-width="${sw}" stroke-linejoin="round"/><circle cx="-3" cy="-12.4" r="1" fill="${EDGE}"/>${limb('M-3 12 L-6 19 M-6 19 L-10 21 M-6 19 L-6 23 M-6 19 L-3 23', 2.2, fill)}${limb('M3 12 L6 19 M6 19 L10 21 M6 19 L6 23 M6 19 L3 23', 2.2, fill)}<path d="M-3 0 Q0 5 3 0 M-3.6 5 Q0 10 3.6 5" fill="none" stroke="${d}" stroke-width=".8" opacity=".5"/></g>`; }
      case 'dragao': { /* dragão (serpe alada): asa de morcego, corpo em S, cabeça com chifres e língua, patas com garras, cauda com ponta de flecha e espinhos */
        return `<g ${T}><path d="M0 -6 C2 -20 12 -30 26 -27 C23 -23 25 -19 22 -15 C20 -17 17 -15 16 -11 C13 -13 10 -10 9 -6 Z" fill="${fill}" stroke="${EDGE}" stroke-width="${sw}" stroke-linejoin="round"/><path d="M0 -6 L24 -26 M0 -6 L22 -15 M0 -6 L16 -11" stroke="${EDGE}" stroke-width=".9" fill="none"/>`
          + limb('M10 7 C20 11 25 3 21 -2', 3, fill) + `<path d="M21 -2 L25 -8 L27 0 Z" fill="${fill}" stroke="${EDGE}" stroke-width="${sw}" stroke-linejoin="round"/>`
          + limb('M-8 -13 C-14 -6 -4 -1 -2 5 C0 11 7 12 10 7', 7, fill) + limb('M-3 3 C-9 5 -13 8 -17 6', 3, fill) + limb('M4 10 C3 15 0 19 -4 21', 3.4, fill) + limb('M9 10 C11 15 13 18 17 21', 3.4, fill)
          + blob('<ellipse cx="-10" cy="-17" rx="6.2" ry="4.2" transform="rotate(-14 -10 -17)"/>', fill) + `<path d="M-14 -20 L-19 -27 L-11 -21 Z M-8 -21 L-8 -28 L-4 -21 Z" fill="${fill}" stroke="${EDGE}" stroke-width="${sw}" stroke-linejoin="round"/><path d="M-15.4 -14.6 L-21 -13 M-15.4 -14.6 L-20 -11" fill="none" stroke="#b3262e" stroke-width="1.4" stroke-linecap="round"/><circle cx="-11.6" cy="-18" r="1.2" fill="${EDGE}"/><path d="M-6 -11 l2 -3.4 l2 3.4 M-3 -3 l2 -3.4 l2 3.4 M2 1 l2 -3.4 l2 3.4" fill="none" stroke="${EDGE}" stroke-width="1" stroke-linejoin="round"/></g>`; }
      default: return '';
    }
  }

  /* campo do escudo e posições das cargas; "sobre" diz em qual esmalte a carga fica (para escolher a cor que contrasta) */
  function campo(part, g1, g2) {
    const R = (d, f) => `<path d="${d}" fill="${f}"/>`; let svg = R(SHIELD, g1), pos = [];
    switch (part) {
      case 'quartelado': svg += R('M150 128 H222 V214 H150 Z', g2) + R('M78 214 H150 V318 H78 Z', g2); pos = [[115, 168, .82, 1], [185, 168, .82, 2], [115, 252, .82, 2], [185, 252, .82, 1]]; break;
      case 'partido': svg += R('M150 128 H230 V320 H150 Z', g2); pos = [[115, 205, 1.05, 1], [185, 205, 1.05, 2]]; break;
      case 'cortado': svg += R('M70 214 H230 V320 H70 Z', g2); pos = [[150, 168, 1.0, 1], [150, 256, .95, 2]]; break;
      case 'cruz': svg += R('M141 128 H159 V320 H141 Z M70 196 H230 V214 H70 Z', g2); pos = [[113, 162, .86, 1], [187, 162, .86, 1], [113, 255, .86, 1], [187, 255, .86, 1]]; break;
      case 'bandado': svg += R('M80 128 L220 212 V246 L80 162 Z', g2); pos = [[188, 164, .9, 1], [112, 258, .9, 1]]; break;
      case 'chefe': svg += R('M70 120 H230 V168 H70 Z', g2); pos = [[150, 150, .62, 2], [150, 246, 1.35, 1]]; break;
      case 'aspa': svg += R('M80 128 L96 128 L220 292 L204 292 Z M220 128 L204 128 L80 292 L96 292 Z', g2); pos = [[150, 160, .72, 1], [150, 262, .62, 1]]; break;
      default: pos = [[150, 206, 2.15, 1]];
    }
    return { svg, pos: pos.map(([x, y, s, sobre]) => ({ x, y, s, sobre })) };
  }

  /* folha de acanto serrilhada, eixo no +x; len/larg em unidades do desenho */
  function folha(x, y, rot, len, w, c1, c2) {
    const top = `Q${f1(len * .22)} ${f1(-w * 1.5)} ${f1(len * .38)} ${f1(-w * .55)} Q${f1(len * .46)} ${f1(-w * 1.55)} ${f1(len * .66)} ${f1(-w * .5)} Q${f1(len * .76)} ${f1(-w * 1.05)} ${f1(len)} 0`;
    const bot = `Q${f1(len * .76)} ${f1(w * .9)} ${f1(len * .62)} ${f1(w * .4)} Q${f1(len * .42)} ${f1(w * 1.2)} ${f1(len * .3)} ${f1(w * .35)} Q${f1(len * .14)} ${f1(w * .95)} 0 0`;
    return `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(rot)})"><path d="M0 0 ${top} ${bot} Z" fill="${c1}" stroke="${EDGE}" stroke-width="1.1" stroke-linejoin="round"/><path d="M${f1(len * .1)} 0 ${`Q${f1(len * .3)} ${f1(-w * .7)} ${f1(len * .62)} ${f1(-w * .3)} Q${f1(len * .78)} ${f1(-w * .45)} ${f1(len * .92)} 0`} ${`Q${f1(len * .6)} ${f1(w * .3)} ${f1(len * .3)} ${f1(w * .2)} Z`}" fill="${c2}" opacity=".9"/><path d="M0 0 Q${f1(len * .5)} ${f1(-w * .18)} ${f1(len * .94)} 0" fill="none" stroke="${EDGE}" stroke-width=".8" opacity=".7"/></g>`;
  }

  /* paquife: folhagem de acanto em volutas dos dois lados do elmo; o lado esquerdo é calculado e o direito é o espelho */
  function paquife(c1, c2) {
    const P = [[128, 80], [98, 56], [66, 62], [46, 90], [48, 126], [66, 154], [60, 192], [70, 228], [92, 254], [96, 280], [84, 296]]; let out = '';
    for (let i = 0; i < P.length - 1; i++) {
      const [a, b] = P[i], [a2, b2] = P[i + 1], ang = (Math.atan2(b2 - b, a2 - a) * 180) / Math.PI, len = 40 - i * 2.2, w = 9 - i * .35;
      out += folha(a, b, ang - 38, len, w, c1, c2) + folha(a, b, ang - 6, len * .9, w * .9, i % 2 ? c1 : c2, i % 2 ? c2 : c1);
    }
    return `<g>${out}${folha(84, 296, 150, 24, 6, c1, c2)}</g>`;
  }

  function torse(c1, c2) { let g = ''; for (let i = 0; i < 7; i++) { const x = 124 + i * 8.7, y = 60 - Math.sin((i / 6) * Math.PI) * 1.4; g += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="6.4" ry="5.2" fill="${i % 2 ? c2 : c1}" stroke="${EDGE}" stroke-width="1.1" transform="rotate(${(i - 3) * 6} ${f1(x)} ${f1(y)})"/>`; } return g; }

  function elmo(id, tinta, mini) {
    const rebite = (x, y) => `<circle cx="${x}" cy="${y}" r="1.9" fill="url(#${id}Aco)" stroke="${EDGE}" stroke-width=".8"/>`;
    return `<g stroke="${EDGE}" stroke-width="1.5" stroke-linejoin="round"><path d="M118 130 C113 108 116 92 122 82 C126 64 138 54 150 54 C162 54 174 64 178 82 C184 92 187 108 182 130 C172 124 160 122 150 122 C140 122 128 124 118 130 Z" fill="url(#${id}AcoH)"/>`
      + `<path d="M146 55 C147 80 147 104 146 122 L154 122 C153 104 153 80 154 55 Z" fill="#fff" opacity=".28" stroke="none"/><path d="M124 90 H176 L174 103 C168 108 132 108 126 103 Z" fill="#100d1c"/>`
      + `<path d="M130 90 V105 M138 90 V107 M146 90 V108 M154 90 V108 M162 90 V107 M170 90 V105" stroke="#7b8294" stroke-width="2.2" fill="none"/><path d="M125 92 H175" stroke="#fff" stroke-width=".8" opacity=".35" fill="none"/>`
      + (mini ? '' : `<path d="M123 118 C134 126 166 126 177 118" fill="none" stroke="#6f7686" stroke-width="1.2"/>` + [[137, 114], [143, 116], [157, 116], [163, 114]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1" fill="#100d1c" stroke="none"/>`).join('') + rebite(124, 86) + rebite(176, 86) + rebite(122, 112) + rebite(178, 112))
      + `<path d="M116 126 C128 120 172 120 184 126 L186 134 C172 128 128 128 114 134 Z" fill="url(#${id}Ouro)"/><path d="M118 130 C130 125 170 125 182 130" fill="none" stroke="${tinta}" stroke-width="2.2"/></g>`;
  }

  /* o que coroa o elmo (sobre o torse), conforme o regime */
  function coroaDe(tipo, id, c1, c2) {
    const O = `url(#${id}Ouro)`, S = `stroke="${EDGE}" stroke-width="1.2" stroke-linejoin="round"`, perola = (x, y) => `<circle cx="${x}" cy="${y}" r="2.1" fill="#f6f2e8" ${S}/>`;
    const aro = `<path d="M124 56 H176 L174 48 H126 Z" fill="${O}" ${S}/><path d="M126 50 H174" stroke="#fff" stroke-width=".8" opacity=".5"/>`;
    switch (tipo) {
      case 'baronete': return aro + [128, 139, 150, 161, 172].map((x) => perola(x, 44)).join('');
      case 'conde': return aro + `<path d="M126 48 L132 34 L140 48 L150 30 L160 48 L168 34 L174 48 Z" fill="${O}" ${S}/>` + [132, 150, 168].map((x) => perola(x, x === 150 ? 27 : 31)).join('');
      case 'duque': return aro + `<path d="M126 48 L127 36 L134 40 L138 30 L144 40 L150 28 L156 40 L162 30 L166 40 L173 36 L174 48 Z" fill="${O}" ${S}/>` + `<path d="M138 30 q-3 -4 0 -6 q3 2 0 6 M150 28 q-3 -4 0 -6 q3 2 0 6 M162 30 q-3 -4 0 -6 q3 2 0 6" fill="${O}" ${S}/>`;
      case 'rei': return aro + `<path d="M126 48 L124 28 L134 36 L141 22 L150 36 L159 22 L166 36 L176 28 L174 48 Z" fill="${O}" ${S}/><path d="M128 30 C134 12 166 12 172 30" fill="none" stroke="${O}" stroke-width="5"/><path d="M128 30 C134 12 166 12 172 30" fill="none" stroke="${EDGE}" stroke-width="1.2" opacity=".6"/><path d="M146 17 V3 M141 8 H155" stroke="${EDGE}" stroke-width="6.4" stroke-linecap="round"/><path d="M146 17 V3 M141 8 H155" stroke="${O}" stroke-width="4" stroke-linecap="round"/>` + `<path d="M127 34 H173 V45 H127 Z" fill="${c1}" ${S} opacity=".9"/>` + [133, 142, 151, 160, 169].map((x) => perola(x, 40)).join('');
      case 'imperador': return aro + `<path d="M126 48 L122 24 L136 34 L150 18 L164 34 L178 24 L174 48 Z" fill="${O}" ${S}/><path d="M124 28 C130 0 170 0 176 28" fill="none" stroke="${O}" stroke-width="5.5"/><path d="M124 28 C130 0 170 0 176 28" fill="none" stroke="${EDGE}" stroke-width="1.2" opacity=".6"/><circle cx="150" cy="8" r="6.4" fill="${O}" ${S}/><path d="M150 3 V-8 M145 -3 H155" stroke="${EDGE}" stroke-width="5.6" stroke-linecap="round"/><path d="M150 3 V-8 M145 -3 H155" stroke="${O}" stroke-width="3.4" stroke-linecap="round"/><path d="M127 32 H173 V45 H127 Z" fill="${c2}" ${S} opacity=".9"/>` + [133, 142, 151, 160, 169].map((x) => perola(x, 39)).join('');
      case 'louros': { let g = ''; for (let i = 0; i < 8; i++) { const t = i / 7; g += `<ellipse cx="${f1(126 + t * 7 - 4)}" cy="${f1(56 - t * 28)}" rx="7.4" ry="3.2" fill="#3f8a3a" ${S} transform="rotate(${f1(-62 + t * 24)} ${f1(126 + t * 7 - 4)} ${f1(56 - t * 28)})"/><ellipse cx="${f1(174 - t * 7 + 4)}" cy="${f1(56 - t * 28)}" rx="7.4" ry="3.2" fill="#3f8a3a" ${S} transform="rotate(${f1(62 - t * 24)} ${f1(174 - t * 7 + 4)} ${f1(56 - t * 28)})"/>`; } return g + `<circle cx="150" cy="22" r="4" fill="${O}" ${S}/>`; }
      case 'mitra': return `<path d="M128 56 C126 36 140 14 150 6 C160 14 174 36 172 56 Z" fill="${c2}" ${S}/><path d="M150 8 V56 M134 56 C136 40 142 28 150 20 C158 28 164 40 166 56" fill="none" stroke="${O}" stroke-width="3"/><path d="M144 36 H156 M150 30 V42" stroke="${O}" stroke-width="3.4"/><path d="M128 52 H172" stroke="${O}" stroke-width="5"/><path d="M128 56 L120 74 M172 56 L180 74" stroke="${c2}" stroke-width="6" stroke-linecap="round"/>`;
      default: return `<g stroke="${EDGE}" stroke-width="1.1">${[[150, 28, 6.4, 17, 0], [134, 36, 5.6, 14, -26], [166, 36, 5.6, 14, 26], [122, 46, 4.6, 11, -50], [178, 46, 4.6, 11, 50]].map(([x, y, rx, ry, r]) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c2}" transform="rotate(${r} ${x} ${y})"/>`).join('')}<path d="M126 56 H174 V48 H126 Z" fill="${O}"/></g>`;
    }
  }

  /* gradiente de um esmalte: claro no canto de cima à esquerda, escuro embaixo à direita (como esmalte/metal polido) */
  function grad(idg, c) { const lo = mix(c, '#000000', .34), hi = mix(c, '#ffffff', c === METAIS.prata ? .0 : .32); return `<linearGradient id="${idg}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${hi}"/><stop offset=".45" stop-color="${c}"/><stop offset="1" stop-color="${lo}"/></linearGradient>`; }

  /* opts: { seed, color, color2?, name?, motto?, partition?, charge?, crown?|government? } → objeto resolvido (o que o catálogo aceitou) */
  function resolve(o = {}) {
    let a = hash('brasao|' + (o.seed || o.name || 'reino')) || 1; const r = () => { a ^= a << 13; a >>>= 0; a ^= a >>> 17; a ^= a << 5; a >>>= 0; return a / 4294967296; }; const pick = (l) => l[Math.floor(r() * l.length)];
    const campo1 = esmalte(o.color);
    const f2 = HEX.test(o.color2 || '') && Math.abs(lum(o.color2) - lum(campo1)) > 0.3 ? o.color2 : (lum(campo1) < 0.4 ? METAIS.prata : CORES.sable);
    const part = PARTICOES.includes(o.partition) ? o.partition : pick(PARTICOES), ch = CARGAS.includes(o.charge) ? o.charge : pick(CARGAS), ouro = lum(campo1) > 0.5 ? CORES.sable : METAIS.ouro;
    const coroa = COROAS.includes(o.crown) ? o.crown : (COROA_POR_GOVERNO[o.government] || 'plumas');
    return { campo1, campo2: f2, particao: part, carga: ch, metal: ouro, coroa, nome: o.name ? String(o.name).slice(0, 40) : '', lema: o.motto ? String(o.motto).slice(0, 60) : '' };
  }

  function svg(o = {}) {
    const b = resolve(o), id = String(o.id || 'br').replace(/[^a-z0-9_-]/gi, ''), mini = !!o.mini, k = campo(b.particao, `url(#${id}G1)`, `url(#${id}G2)`);
    const luz = (c) => lum(c) > 0.45;
    const cor = (sobre) => { const fundo = sobre === 2 ? b.campo2 : b.campo1; return luz(fundo) ? (lum(b.campo1) <= lum(b.campo2) ? b.campo1 : b.campo2) : (lum(METAIS.ouro) > lum(fundo) + 0.3 && b.campo2 !== METAIS.ouro && b.campo1 !== METAIS.ouro ? METAIS.ouro : METAIS.prata); };
    const ouroUsado = new Set(); const fillDe = (c) => { if (c === METAIS.ouro) { ouroUsado.add('ouro'); return `url(#${id}Ouro)`; } if (c === METAIS.prata) return `url(#${id}Prata)`; return c; };
    const cargas = k.pos.map((p) => { const c = cor(p.sobre); return `<g filter="url(#${id}Sombra)">${carga(b.carga, p.x, p.y, p.s, fillDe(c), luz(c) ? '#14102a' : '#ffffff')}</g>`; }).join('');
    const pq1 = b.campo1, pq2 = luz(b.campo2) ? b.campo2 : METAIS.prata, tinta = b.campo1;
    const label = o.label || `Brasão de armas${b.nome ? ' do Reino de ' + esc(b.nome) : ''}`;
    const aro = `<path d="${SHIELD}" fill="none" stroke="url(#${id}Aco)" stroke-width="7" stroke-linejoin="round"/><path d="${SHIELD}" fill="none" stroke="${EDGE}" stroke-width="1.6" stroke-linejoin="round" transform="translate(150 221) scale(1.03) translate(-150 -221)"/><path d="${SHIELD}" fill="none" stroke="${EDGE}" stroke-width="1.4" stroke-linejoin="round" transform="translate(150 221) scale(.975) translate(-150 -221)"/>`
      + (mini ? '' : [[84, 132], [216, 132], [84, 206], [216, 206], [150, 307]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.4" fill="url(#${id}Aco)" stroke="${EDGE}" stroke-width=".8"/>`).join(''));
    const fillT = luz(b.campo1) ? EDGE : '#f6ecd3';
    const faixa = b.nome && !mini ? `<g><path d="M52 322 Q150 340 248 322 L252 346 Q150 364 48 346 Z" fill="url(#${id}G1)" stroke="${EDGE}" stroke-width="1.6"/><path d="M52 322 Q150 340 248 322 L249 327 Q150 345 51 327 Z" fill="#fff" opacity=".18"/><path id="${id}Arc" d="M62 338 Q150 354 238 338" fill="none"/><text font-family="Cinzel, Georgia, serif" font-size="13" font-weight="700" fill="${fillT}" text-anchor="middle"><textPath href="#${id}Arc" startOffset="50%">${esc(b.nome.toUpperCase())}</textPath></text></g>` : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 ${b.nome && !mini ? 366 : 330}" role="img" aria-label="${label}" class="brasao-svg"><title>${label}</title>`
      + `<defs><clipPath id="${id}Clip"><path d="${SHIELD}"/></clipPath>${grad(id + 'G1', b.campo1)}${grad(id + 'G2', b.campo2)}${grad(id + 'Ouro', METAIS.ouro)}${grad(id + 'Prata', METAIS.prata)}`
      + `<linearGradient id="${id}Aco" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${ACO[0]}"/><stop offset=".5" stop-color="${ACO[1]}"/><stop offset="1" stop-color="${ACO[2]}"/></linearGradient><linearGradient id="${id}AcoH" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${ACO[0]}"/><stop offset=".45" stop-color="${ACO[1]}"/><stop offset="1" stop-color="${ACO[2]}"/></linearGradient>`
      + `<radialGradient id="${id}Vig" cx=".5" cy=".42" r=".75"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".42"/></radialGradient><linearGradient id="${id}Brilho" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".3"/><stop offset=".42" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient>`
      + (mini ? '' : `<filter id="${id}Grao" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="3"/><feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .9 -.3"/></filter>`)
      + `<filter id="${id}Sombra" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="1.2" dy="1.8" stdDeviation="1.4" flood-color="#000" flood-opacity=".55"/></filter><filter id="${id}Queda" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#000" flood-opacity=".5"/></filter></defs>`
      + `<g filter="url(#${id}Queda)">` + paquife(pq1, pq2) + `<g transform="translate(300 0) scale(-1 1)">${paquife(pq1, pq2)}</g>` + elmo(id, tinta, mini) + torse(pq1, pq2) + coroaDe(b.coroa, id, pq1, pq2)
      + `<g clip-path="url(#${id}Clip)">${k.svg}${cargas}${mini ? '' : `<rect x="60" y="120" width="180" height="210" filter="url(#${id}Grao)" opacity=".16"/>`}<path d="${SHIELD}" fill="url(#${id}Vig)"/><path d="${SHIELD}" fill="url(#${id}Brilho)"/></g>${aro}</g>` + faixa + `</svg>`;
  }

  function fromKingdom(k = {}) { const b = k.banner || {}; return { seed: String(k.id || k.name || 'reino') + '|' + (k.name || ''), color: b.background || k.color, color2: b.background2 || '', name: k.name || '', motto: (k.identity && k.identity.motto) || '', government: k.government || '' }; }

  /* brasão pequeno de um reino de IA/vassalo (cartões da diplomacia, do mundo e dos vassalos): mesmo id e cor da bandeira => mesmo brasão para qualquer jogador; sem faixa nem grão */
  function paraIA(o = {}) { const h = hash('coroaIA|' + o.id); return { seed: 'ia|' + o.id, color: o.color, name: o.name || '', government: o.government || '', crown: o.government ? undefined : COROAS[1 + (h % 5)], mini: true }; }
  const mini = (o = {}, extra = {}) => `<span class="ch-icon ch-brasao" title="${esc('Brasão de ' + (o.name || 'um reino'))}">${svg(Object.assign(paraIA(o), { id: 'bm' + String(o.id).replace(/[^a-zA-Z0-9]/g, '') + (extra.suf || ''), label: 'Brasão de ' + (o.name || 'um reino') }))}</span>`;

  return { _carga: carga, paraIA, mini, svg, resolve, fromKingdom, esmalte, PARTICOES, CARGAS, COROAS, COROA_POR_GOVERNO, NOMES, METAIS, CORES };
});
