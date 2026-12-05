// js/bandeira.js — Etapa 104: BANDEIRAS com muita diversidade. Fonte ÚNICA: o navegador desenha com svg() e o servidor valida com validate() (como musica.js).
// Combina símbolo, segundo símbolo, padrão, divisão em duas cores, borda, base atrás do símbolo, tamanho e formato do pano. Só aceita valores do catálogo e cores #rrggbb: nada do que o usuário digita entra cru no SVG.
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.KOTBanner = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const S = (emoji, name, cat) => ({ emoji, name, cat });
  const SYMBOLS = [
    S("👑", "Coroa", "Realeza"),
    S("🦁", "Leão", "Animais"),
    S("🐺", "Lobo", "Animais"),
    S("🦅", "Águia", "Animais"),
    S("🐉", "Dragão", "Mitos"),
    S("🐍", "Serpente", "Animais"),
    S("☀️", "Sol", "Céu"),
    S("🌙", "Lua", "Céu"),
    S("⚔️", "Espadas", "Guerra"),
    S("🛡️", "Escudo", "Guerra"),
    S("🕯️", "Chama", "Céu"),
    S("⭐", "Estrela", "Céu"),
    S("🌊", "Onda", "Mar e terra"),
    S("⛰️", "Montanha", "Mar e terra"),
    S("🌳", "Árvore", "Mar e terra"),
    S("💎", "Diamante", "Realeza"),
    S("🏰", "Castelo", "Realeza"),
    S("🐻", "Urso", "Animais"),
    S("🦌", "Cervo", "Animais"),
    S("🐎", "Cavalo", "Animais"),
    S("🔨", "Martelo", "Guerra"),
    S("🛠️", "Machado", "Guerra"),
    S("🏹", "Arco", "Guerra"),
    S("🗼", "Torre", "Realeza"),
    S("🌸", "Flor", "Mar e terra"),
    S("💀", "Crânio", "Mitos"),
    S("🔥", "Fênix", "Mitos"),
    S("🐲", "Grifo", "Mitos"),
    S("🦉", "Coruja", "Animais"),
    S("ᚱ", "Runa", "Saber e fé"),
    S("🐈", "Gato Preto", "Animais"),
    S("🤴", "Príncipe", "Realeza"),
    S("👸", "Princesa", "Realeza"),
    S("⚜️", "Flor-de-lis", "Realeza"),
    S("🪙", "Moeda", "Realeza"),
    S("🏛️", "Colunata", "Realeza"),
    S("📯", "Trombeta", "Realeza"),
    S("🔱", "Tridente", "Realeza"),
    S("🗝️", "Chave", "Realeza"),
    S("🏆", "Troféu", "Realeza"),
    S("🎖️", "Medalha", "Realeza"),
    S("🐗", "Javali", "Animais"),
    S("🦊", "Raposa", "Animais"),
    S("🐂", "Touro", "Animais"),
    S("🐏", "Carneiro", "Animais"),
    S("🦢", "Cisne", "Animais"),
    S("🦚", "Pavão", "Animais"),
    S("🐅", "Tigre", "Animais"),
    S("🐘", "Elefante", "Animais"),
    S("🦏", "Rinoceronte", "Animais"),
    S("🦈", "Tubarão", "Animais"),
    S("🐙", "Polvo", "Animais"),
    S("🦀", "Caranguejo", "Animais"),
    S("🐢", "Tartaruga", "Animais"),
    S("🦂", "Escorpião", "Animais"),
    S("🕷️", "Aranha", "Animais"),
    S("🦇", "Morcego", "Animais"),
    S("🐝", "Abelha", "Animais"),
    S("🦋", "Borboleta", "Animais"),
    S("🐓", "Galo", "Animais"),
    S("🕊️", "Pomba", "Animais"),
    S("🦆", "Pato", "Animais"),
    S("🐬", "Golfinho", "Animais"),
    S("🐋", "Baleia", "Animais"),
    S("🐫", "Camelo", "Animais"),
    S("🦄", "Unicórnio", "Animais"),
    S("🐕", "Cão", "Animais"),
    S("🐇", "Coelho", "Animais"),
    S("🐿️", "Esquilo", "Animais"),
    S("🦎", "Lagarto", "Animais"),
    S("🐊", "Crocodilo", "Animais"),
    S("🗡️", "Adaga", "Guerra"),
    S("🚩", "Estandarte", "Guerra"),
    S("🏴", "Bandeira negra", "Guerra"),
    S("🪖", "Elmo", "Guerra"),
    S("💣", "Bomba", "Guerra"),
    S("🎯", "Alvo", "Guerra"),
    S("⚓", "Âncora", "Guerra"),
    S("🏇", "Cavaleiro", "Guerra"),
    S("🔰", "Insígnia", "Guerra"),
    S("🛡", "Broquel", "Guerra"),
    S("📜", "Pergaminho", "Saber e fé"),
    S("📚", "Livros", "Saber e fé"),
    S("🔮", "Esfera", "Saber e fé"),
    S("🧙", "Mago", "Saber e fé"),
    S("⚗️", "Alquimia", "Saber e fé"),
    S("🔭", "Luneta", "Saber e fé"),
    S("✝️", "Cruz", "Saber e fé"),
    S("☪️", "Crescente", "Saber e fé"),
    S("☸️", "Roda do Dharma", "Saber e fé"),
    S("☯️", "Yin-Yang", "Saber e fé"),
    S("🕎", "Menorá", "Saber e fé"),
    S("🔔", "Sino", "Saber e fé"),
    S("🪔", "Lamparina", "Saber e fé"),
    S("📿", "Rosário", "Saber e fé"),
    S("⚖️", "Balança", "Saber e fé"),
    S("🧿", "Olho protetor", "Saber e fé"),
    S("🖋️", "Pena de escrever", "Saber e fé"),
    S("🕉️", "Om", "Saber e fé"),
    S("⛵", "Veleiro", "Mar e terra"),
    S("🌾", "Trigo", "Mar e terra"),
    S("🍇", "Uva", "Mar e terra"),
    S("🌲", "Pinheiro", "Mar e terra"),
    S("🌴", "Palmeira", "Mar e terra"),
    S("🌵", "Cacto", "Mar e terra"),
    S("🍀", "Trevo", "Mar e terra"),
    S("🌹", "Rosa", "Mar e terra"),
    S("🌻", "Girassol", "Mar e terra"),
    S("🍁", "Folha de bordo", "Mar e terra"),
    S("🌋", "Vulcão", "Mar e terra"),
    S("🏔️", "Pico nevado", "Mar e terra"),
    S("🏜️", "Deserto", "Mar e terra"),
    S("🏝️", "Ilha", "Mar e terra"),
    S("🍄", "Cogumelo", "Mar e terra"),
    S("🌿", "Erva", "Mar e terra"),
    S("🪨", "Pedra", "Mar e terra"),
    S("🏞️", "Parque", "Mar e terra"),
    S("🌟", "Estrela brilhante", "Céu"),
    S("☄️", "Cometa", "Céu"),
    S("⚡", "Raio", "Céu"),
    S("❄️", "Floco de neve", "Céu"),
    S("🌈", "Arco-íris", "Céu"),
    S("☁️", "Nuvem", "Céu"),
    S("🌪️", "Redemoinho", "Céu"),
    S("💧", "Gota", "Céu"),
    S("🌍", "Mundo", "Céu"),
    S("🪐", "Planeta", "Céu"),
    S("🌠", "Estrela cadente", "Céu"),
    S("🌀", "Espiral", "Céu"),
    S("💫", "Vertigem", "Céu"),
    S("🌞", "Sol com rosto", "Céu"),
    S("🌝", "Lua cheia", "Céu"),
    S("🍺", "Caneca", "Ofícios e povo"),
    S("🎻", "Violino", "Ofícios e povo"),
    S("🎲", "Dados", "Ofícios e povo"),
    S("⚒️", "Martelos cruzados", "Ofícios e povo"),
    S("⛏️", "Picareta", "Ofícios e povo"),
    S("🧵", "Linha", "Ofícios e povo"),
    S("🏺", "Ânfora", "Ofícios e povo"),
    S("🕰️", "Relógio", "Ofícios e povo"),
    S("🧭", "Bússola", "Ofícios e povo"),
    S("🗺️", "Mapa", "Ofícios e povo"),
    S("🎭", "Máscaras", "Ofícios e povo"),
    S("🥖", "Pão", "Ofícios e povo"),
    S("🧀", "Queijo", "Ofícios e povo"),
    S("🍷", "Vinho", "Ofícios e povo"),
    S("🏮", "Lanterna", "Ofícios e povo"),
    S("⚙️", "Engrenagem", "Ofícios e povo"),
    S("🔧", "Chave inglesa", "Ofícios e povo"),
    S("🧱", "Tijolos", "Ofícios e povo"),
    S("🪶", "Pluma", "Ofícios e povo"),
    S("🎪", "Tenda", "Ofícios e povo"),
    S("🥁", "Tambor", "Ofícios e povo"),
    S("🎺", "Corneta", "Ofícios e povo"),
    S("🧛", "Vampiro", "Mitos"),
    S("🧜", "Sereia", "Mitos"),
    S("🧝", "Elfo", "Mitos"),
    S("🧚", "Fada", "Mitos"),
    S("🧞", "Gênio", "Mitos"),
    S("👹", "Ogro", "Mitos"),
    S("👻", "Fantasma", "Mitos"),
    S("☠️", "Caveira e ossos", "Mitos"),
    S("👁️", "Olho", "Mitos"),
    S("🦖", "Dinossauro", "Mitos")
  ];
  const P = (key, name) => ({ key, name });
  const PATTERNS = [P('solid', 'Sólido'), P('stripes', 'Listras'), P('hstripes', 'Listras horizontais'), P('cross', 'Cruz fina'), P('diagonal', 'Diagonal'), P('chevron', 'Chevron'), P('saltire', 'Aspa'), P('checky', 'Xadrez'), P('diamonds', 'Losangos'), P('dots', 'Pontos'), P('sunburst', 'Raios'), P('waves', 'Ondas'), P('scales', 'Escamas'), P('zigzag', 'Zigue-zague'), P('stars', 'Estrelas'), P('bars3', 'Três faixas')];
  const DIVISIONS = [P('inteira', 'Inteira'), P('metade', 'Metade'), P('faixa', 'Faixa'), P('diagonal', 'Diagonal'), P('diagonal2', 'Diagonal invertida'), P('quartelado', 'Quartelado'), P('tripartido_v', 'Três colunas'), P('tripartido_h', 'Três faixas'), P('cantao', 'Cantão'), P('cruz', 'Cruz'), P('cruz_nordica', 'Cruz nórdica'), P('saltire', 'Aspa'), P('borda', 'Bordadura'), P('chefe', 'Chefe'), P('ponta', 'Ponta'), P('gironado', 'Gironado'), P('chevron_div', 'Chevron')];
  const BORDERS = [P('nenhuma', 'Sem borda'), P('simples', 'Simples'), P('grossa', 'Grossa'), P('dupla', 'Dupla'), P('tracejada', 'Tracejada'), P('pontilhada', 'Pontilhada'), P('ornamental', 'Ornamental')];
  const BASES = [P('nenhuma', 'Sem base'), P('disco', 'Disco'), P('escudo', 'Escudo'), P('losango', 'Losango'), P('estrela', 'Estrela'), P('anel', 'Anel')];
  const SIZES = [P('pequeno', 'Pequeno'), P('medio', 'Médio'), P('grande', 'Grande')];
  const SHAPES = [P('retangular', 'Retangular'), P('pendao', 'Pendão'), P('andorinha', 'Rabo de andorinha'), P('triangular', 'Triangular')];
  const CATALOG = { symbols: SYMBOLS, patterns: PATTERNS, divisions: DIVISIONS, borders: BORDERS, bases: BASES, sizes: SIZES, shapes: SHAPES, categories: [...new Set(SYMBOLS.map((s) => s.cat))] };
  const HEX = /^#[0-9a-fA-F]{6}$/; const has = (list, k) => list.some((x) => x.key === k); const SYM = new Set(SYMBOLS.map((s) => s.emoji));
  const DEF = { symbol: '', bg: '#8b2e2e', bg2: '#f2e3b3', pattern: 'solid', division: 'inteira', patternColor: '', border: 'nenhuma', borderColor: '', base: 'nenhuma', symbol2: '', size: 'medio', shape: 'retangular' };
  const lum = (h) => { const c = (i) => parseInt(h.slice(i, i + 2), 16) / 255; return 0.2126 * c(1) + 0.7152 * c(3) + 0.0722 * c(5); };
  const contraste = (h) => (lum(h) > 0.55 ? '#2b2113' : '#f7eccf');
  // valida e completa com padrões. Devolve { ok, errors, clean }. Entrada neutra: { symbol, bg, bg2, pattern, division, patternColor, border, borderColor, base, symbol2, size, shape }
  function validate(o = {}) {
    const errors = []; const c = { ...DEF }; const take = (k, test, msg) => { const v = o[k]; if (v === undefined || v === null || v === '') return; if (test(v)) c[k] = v; else errors.push(msg); };
    take('symbol', (v) => typeof v === 'string' && SYM.has(v), 'Símbolo da bandeira inválido.'); take('symbol2', (v) => typeof v === 'string' && SYM.has(v), 'Segundo símbolo inválido.');
    { const ROT = { bg: 'Cor de fundo', bg2: 'Segunda cor', patternColor: 'Cor do padrão', borderColor: 'Cor da borda' }; for (const k of Object.keys(ROT)) take(k, (v) => typeof v === 'string' && HEX.test(v), `${ROT[k]} da bandeira inválida: use #rrggbb.`); }
    take('pattern', (v) => has(PATTERNS, v), 'Padrão da bandeira inválido.'); take('division', (v) => has(DIVISIONS, v), 'Divisão da bandeira inválida.'); take('border', (v) => has(BORDERS, v), 'Borda inválida.'); take('base', (v) => has(BASES, v), 'Base do símbolo inválida.'); take('size', (v) => has(SIZES, v), 'Tamanho do símbolo inválido.'); take('shape', (v) => has(SHAPES, v), 'Formato da bandeira inválido.');
    return { ok: errors.length === 0, errors, clean: c };
  }
  const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const SHAPE_PATH = { retangular: 'M0 0H100V130H0Z', pendao: 'M0 0H100V100L50 130L0 100Z', andorinha: 'M0 0H100V130L50 104L0 130Z', triangular: 'M0 0H100L50 130Z' }; const SYM_Y = { retangular: 65, pendao: 56, andorinha: 56, triangular: 40 };
  const DIV = { // elementos desenhados na cor 2 sobre a cor 1
    inteira: () => '', metade: (f) => `<rect x="50" y="0" width="50" height="130" fill="${f}"/>`, faixa: (f) => `<rect x="0" y="65" width="100" height="65" fill="${f}"/>`, diagonal: (f) => `<polygon points="100,0 100,130 0,130" fill="${f}"/>`, diagonal2: (f) => `<polygon points="0,0 0,130 100,130" fill="${f}"/>`,
    quartelado: (f) => `<rect x="50" y="0" width="50" height="65" fill="${f}"/><rect x="0" y="65" width="50" height="65" fill="${f}"/>`, tripartido_v: (f) => `<rect x="33.3" y="0" width="33.4" height="130" fill="${f}"/>`, tripartido_h: (f) => `<rect x="0" y="43" width="100" height="44" fill="${f}"/>`, cantao: (f) => `<rect x="0" y="0" width="50" height="50" fill="${f}"/>`,
    cruz: (f) => `<rect x="0" y="56" width="100" height="18" fill="${f}"/><rect x="41" y="0" width="18" height="130" fill="${f}"/>`, cruz_nordica: (f) => `<rect x="0" y="52" width="100" height="18" fill="${f}"/><rect x="30" y="0" width="18" height="130" fill="${f}"/>`,
    saltire: (f) => `<polygon points="0,0 14,0 100,116 100,130 86,130 0,14" fill="${f}"/><polygon points="100,0 100,14 14,130 0,130 0,116 86,0" fill="${f}"/>`, borda: (f) => `<path d="M0 0H100V130H0Z M10 10V120H90V10Z" fill="${f}" fill-rule="evenodd"/>`, chefe: (f) => `<rect x="0" y="0" width="100" height="38" fill="${f}"/>`, ponta: (f) => `<polygon points="0,0 100,0 50,80" fill="${f}"/>`,
    gironado: (f) => { const p = [[0, 0], [50, 0], [100, 0], [100, 65], [100, 130], [50, 130], [0, 130], [0, 65]]; return p.map((a, i) => (i % 2 === 0 ? `<polygon points="50,65 ${a[0]},${a[1]} ${p[(i + 1) % 8][0]},${p[(i + 1) % 8][1]}" fill="${f}"/>` : '')).join(''); }, chevron_div: (f) => `<polygon points="0,100 50,40 100,100 100,130 50,70 0,130" fill="${f}"/>`,
  };
  function pattern(key, c, id) { // { defs, body } — desenhado na cor do padrão por cima de tudo
    const f = c, pid = id + '-p'; const tile = (w, h, inner) => ({ defs: `<pattern id="${pid}" width="${w}" height="${h}" patternUnits="userSpaceOnUse">${inner}</pattern>`, body: `<rect width="100" height="130" fill="url(#${pid})" opacity="0.85"/>` }); const g = (x) => ({ defs: '', body: `<g fill="${f}" opacity="0.85">${x}</g>` });
    switch (key) {
      case 'stripes': return tile(14, 130, `<rect x="0" y="0" width="5" height="130" fill="${f}"/>`); case 'hstripes': return tile(100, 14, `<rect x="0" y="0" width="100" height="5" fill="${f}"/>`); case 'cross': return g('<rect x="0" y="60" width="100" height="10"/><rect x="45" y="0" width="10" height="130"/>');
      case 'diagonal': return g('<polygon points="0,0 22,0 100,108 100,130 78,130 0,22"/>'); case 'chevron': return g('<polygon points="0,70 50,20 100,70 100,90 50,40 0,90"/>'); case 'saltire': return g('<polygon points="0,0 10,0 100,120 100,130 90,130 0,10"/><polygon points="100,0 100,10 10,130 0,130 0,120 90,0"/>');
      case 'checky': return tile(20, 20, `<rect x="0" y="0" width="10" height="10" fill="${f}"/><rect x="10" y="10" width="10" height="10" fill="${f}"/>`); case 'diamonds': return tile(24, 24, `<polygon points="12,3 21,12 12,21 3,12" fill="${f}"/>`); case 'dots': return tile(16, 16, `<circle cx="8" cy="8" r="3" fill="${f}"/>`);
      case 'sunburst': { let r = ''; for (let i = 0; i < 12; i++) { const a0 = (i * 30 - 7.5) * Math.PI / 180, a1 = (i * 30 + 7.5) * Math.PI / 180; r += `<polygon points="50,65 ${(50 + 140 * Math.cos(a0)).toFixed(1)},${(65 + 140 * Math.sin(a0)).toFixed(1)} ${(50 + 140 * Math.cos(a1)).toFixed(1)},${(65 + 140 * Math.sin(a1)).toFixed(1)}"/>`; } return g(r); }
      case 'waves': return tile(24, 12, `<path d="M0 6 Q6 0 12 6 T24 6" fill="none" stroke="${f}" stroke-width="2.5"/>`); case 'scales': return tile(20, 14, `<circle cx="10" cy="14" r="10" fill="none" stroke="${f}" stroke-width="2"/><circle cx="0" cy="7" r="10" fill="none" stroke="${f}" stroke-width="2"/><circle cx="20" cy="7" r="10" fill="none" stroke="${f}" stroke-width="2"/>`);
      case 'zigzag': return tile(20, 12, `<path d="M0 10 L5 2 L10 10 L15 2 L20 10" fill="none" stroke="${f}" stroke-width="2.5"/>`); case 'stars': return tile(26, 26, `<polygon points="13,4 15,11 22,13 15,15 13,22 11,15 4,13 11,11" fill="${f}"/>`); case 'bars3': return g('<rect x="0" y="20" width="100" height="18"/><rect x="0" y="56" width="100" height="18"/><rect x="0" y="92" width="100" height="18"/>');
      default: return { defs: '', body: '' };
    }
  }
  function border(key, color, d) { const base = `fill="none" stroke="${color}"`; const clip = 'clip-path="url(#%CLIP%)"';
    switch (key) { case 'simples': return `<path d="${d}" ${base} stroke-width="7" ${clip}/>`; case 'grossa': return `<path d="${d}" ${base} stroke-width="16" ${clip}/>`; case 'dupla': return `<path d="${d}" ${base} stroke-width="8" ${clip}/><path d="${d}" fill="none" stroke="${color}" stroke-width="2.4" transform="translate(50 65) scale(0.86) translate(-50 -65)"/>`;
      case 'tracejada': return `<path d="${d}" ${base} stroke-width="7" stroke-dasharray="7 4" ${clip}/>`; case 'pontilhada': return `<path d="${d}" ${base} stroke-width="9" stroke-dasharray="0.1 7" stroke-linecap="round" ${clip}/>`; case 'ornamental': return `<path d="${d}" ${base} stroke-width="7" ${clip}/><path d="${d}" fill="none" stroke="${color}" stroke-width="3" stroke-dasharray="0.1 6" stroke-linecap="round" transform="translate(50 65) scale(0.88) translate(-50 -65)"/>`; default: return ''; } }
  function base(key, cx, cy, fill, ring) { switch (key) { case 'disco': return `<circle cx="${cx}" cy="${cy}" r="25" fill="${fill}" opacity="0.92"/>`; case 'anel': return `<circle cx="${cx}" cy="${cy}" r="25" fill="none" stroke="${ring}" stroke-width="4"/>`; case 'losango': return `<polygon points="${cx},${cy - 30} ${cx + 28},${cy} ${cx},${cy + 30} ${cx - 28},${cy}" fill="${fill}" opacity="0.92"/>`;
    case 'escudo': return `<path d="M${cx - 22} ${cy - 26}H${cx + 22}V${cy + 4}C${cx + 22} ${cy + 20} ${cx + 8} ${cy + 28} ${cx} ${cy + 32}C${cx - 8} ${cy + 28} ${cx - 22} ${cy + 20} ${cx - 22} ${cy + 4}Z" fill="${fill}" opacity="0.92"/>`; case 'estrela': { let p = ''; for (let i = 0; i < 16; i++) { const r = i % 2 ? 17 : 29, a = (i * 22.5 - 90) * Math.PI / 180; p += `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)} `; } return `<polygon points="${p.trim()}" fill="${fill}" opacity="0.92"/>`; } default: return ''; } }
  // Desenha a bandeira. opts: mesmos campos de validate(); extra: { id (prefixo único de ids), label (texto acessível) }
  function svg(opts = {}, extra = {}) {
    const c = validate(opts).clean; const id = String(extra.id || 'kb').replace(/[^a-zA-Z0-9_-]/g, '') || 'kb'; const pc = c.patternColor || contraste(c.bg), bc = c.borderColor || (lum(c.bg) > 0.55 ? '#2b2113' : '#d4af37'); const d = SHAPE_PATH[c.shape]; const clip = `${id}-c`; const f2 = c.bg2; const pat = pattern(c.pattern, pc, id);
    const sy = SYM_Y[c.shape]; const fs = { pequeno: 22, medio: 34, grande: 48 }[c.size]; const baseFill = lum(c.bg) > 0.5 ? '#2b2113' : '#f7eccf'; const label = esc(extra.label || 'Bandeira do reino');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 130" role="img" aria-label="${label}"><defs><clipPath id="${clip}"><path d="${d}"/></clipPath>${pat.defs}</defs>`
      + `<g clip-path="url(#${clip})"><rect width="100" height="130" fill="${c.bg}"/>${DIV[c.division](f2)}${pat.body}</g>` + border(c.border, bc, d).replace(/%CLIP%/g, clip)
      + base(c.base, 50, sy, baseFill, baseFill) + (c.symbol ? `<text x="50" y="${sy}" text-anchor="middle" dominant-baseline="central" font-size="${fs}" font-family="'Segoe UI Emoji','Apple Color Emoji','Noto Color Emoji',sans-serif">${esc(c.symbol)}</text>` : '')
      + (c.symbol2 ? `<text x="15" y="16" text-anchor="middle" dominant-baseline="central" font-size="14" font-family="'Segoe UI Emoji','Apple Color Emoji','Noto Color Emoji',sans-serif">${esc(c.symbol2)}</text>` : '') + '</svg>';
  }
  // converte o objeto `banner` que o servidor devolve (e a cor do reino) nos campos do desenhista
  function fromApi(b = {}, color) { return { symbol: b.symbol || '', bg: b.background || color || DEF.bg, bg2: b.background2 || '', pattern: b.pattern || 'solid', division: b.division || 'inteira', patternColor: b.patternColor || '', border: b.border || 'nenhuma', borderColor: b.borderColor || '', base: b.base || 'nenhuma', symbol2: b.symbol2 || '', size: b.size || 'medio', shape: b.shape || 'retangular' }; }
  // Etapa 107: heráldica própria e ESTÁVEL de um reino de IA (mesmo id e cor, mesma bandeira, para qualquer jogador). Determinística: sem Math.random.
  const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const PALETA2 = ['#f2e3b3', '#d4af37', '#e8e8e8', '#2b2113', '#7a1f1f', '#1f4f7a', '#2f6b3a', '#5a2a7a'];
  function heraldryFor(id, color, symbol) {
    let a = hash('bandeira|' + id) || 1; const r = () => { a ^= a << 13; a >>>= 0; a ^= a >>> 17; a ^= a << 5; a >>>= 0; return a / 4294967296; }; const pick = (l) => l[Math.floor(r() * l.length)];
    const bg = HEX.test(color || '') ? color : pick(['#8b2e2e', '#1f4f7a', '#2f6b3a', '#5a2a7a', '#c9a227', '#2b2113']); const segunda = PALETA2.filter((c) => Math.abs(lum(c) - lum(bg)) > 0.25); const bg2 = pick(segunda.length ? segunda : PALETA2);
    const division = r() < 0.7 ? pick(DIVISIONS.filter((d) => d.key !== 'inteira')).key : 'inteira'; const pattern = r() < 0.45 ? pick(PATTERNS.filter((p) => p.key !== 'solid')).key : 'solid';
    return { symbol: SYM.has(symbol) ? symbol : pick(SYMBOLS).emoji, bg, bg2, division, pattern, border: r() < 0.55 ? pick(BORDERS.filter((b) => b.key !== 'nenhuma')).key : 'nenhuma', base: r() < 0.3 ? pick(BASES.filter((b) => b.key !== 'nenhuma')).key : 'nenhuma', shape: r() < 0.3 ? pick(SHAPES).key : 'retangular', size: 'medio', symbol2: '', patternColor: '', borderColor: '' };
  }
  // ícone pronto (cartões): <span class="ch-icon ch-flag"> com a bandeira do reino de IA
  const aiIcon = (o = {}, extra = {}) => `<span class="ch-icon ch-flag" title="${esc(o.name || '')}">${svg(heraldryFor(o.id, o.color, o.symbol), { id: 'ai' + String(o.id).replace(/[^a-zA-Z0-9]/g, '') + (extra.suf || ''), label: 'Bandeira de ' + (o.name || 'um reino') })}</span>${(typeof self !== 'undefined' && self.KOTBrasao) ? self.KOTBrasao.mini(o, extra) : ''}`; /* Etapa 120: o brasão do reino ao lado da bandeira */
  return { heraldryFor, aiIcon, fromApi, CATALOG, DEF, validate, svg, contraste, SYMBOLS, PATTERNS, DIVISIONS, BORDERS, BASES, SIZES, SHAPES };
});
