// js/recepcao.js — Fase 1 (Etapa 144): a recepção do castelo vira um lugar de verdade.
// Clicar numa janela acesa não abre mais um balãozinho: a câmera SE APROXIMA e ENTRA no quarto, e cada quarto é diferente.
// Há um banheiro (com uma piadinha ao se aproximar), objetos para clicar, coisas escondidas ATRÁS de outras que se mexem
// (cortinas, tapetes, quadros, barris) — e só ALGUNS quartos guardam pistas dos mistérios ou recompensas.
// O dragão continua dormindo na frente; se você insistir (umas 7 cutucadas) ele fica bravo, voa pela tela e leva junto o
// botão "Já tenho um reino" (ele devolve depois). Tudo é guardado para o seu reino quando você entra no jogo.
(function () {
  'use strict';
  if (!document.body || !document.body.dataset.scene) return;
  const LS = { get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem storage */ } } };
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const calm = () => document.documentElement.classList.contains('a11y-rm') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const sfx = (n) => { try { if (window.KotFun) KotFun.sfx(n); } catch { /* sem som */ } };
  let AC = null; const tom = (f, d, tipo, v, atraso) => { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime + (atraso || 0); o.type = tipo || 'triangle'; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(v || 0.08, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(AC.destination); o.start(t); o.stop(t + d + 0.02); } catch { /* sem áudio */ } };

  /* ---------------- segredos com prêmio e pistas ---------------- */
  const OVOS = {
    dragao_recepcao: ['🐉', 'O Dragão da Recepção'], runa_vela: ['🕯️', 'A Runa da Vela'], coruja_enigma: ['🦉', 'O Enigma da Coruja'], bau_torre: ['💰', 'O Baú da Torre'],
    alaude: ['🎵', 'A Canção do Alaúde'], gato_vaso: ['🐈', 'O Gato e o Vaso'], estrela_cadente: ['🌠', 'A Estrela Cadente'], tochas_apagadas: ['🔥', 'As Tochas Apagadas'],
    tres_bandeiras: ['🚩', 'As Três Bandeiras'], lua_cheia: ['🌕', 'O Segredo da Lua'], alquimista: ['⚗️', 'A Poção do Alquimista'], rosto_janela: ['👁️', 'Quem Está na Janela?'],
    tapete_moeda: ['🪙', 'A Moeda sob o Tapete'], quadro_cofre: ['🔐', 'O Cofre atrás do Quadro'], rato_queijo: ['🐀', 'O Rato Guloso'], pato_banho: ['🦆', 'O Patinho de Banho'],
    dragao_bravo: ['😡', 'O Dragão Enfurecido'],
  };
  function achou(id) {
    const f = new Set(LS.get('kot_recepcao_ovos', [])); if (f.has(id)) { toast(`${OVOS[id][0]} Você já achou “${OVOS[id][1]}”.`); return; }
    f.add(id); LS.set('kot_recepcao_ovos', [...f]); const p = new Set(LS.get('kot_ovos_pendentes', [])); p.add(id); LS.set('kot_ovos_pendentes', [...p]);
    toast(`🗝️ Segredo da Recepção (${f.size}/${Object.keys(OVOS).length}): ${OVOS[id][0]} ${OVOS[id][1]}! O prêmio entra no seu reino quando você entrar.`, 6500);
    sfx('fanfare'); confete();
  }
  function pista(id) { const p = new Set(LS.get('kot_pistas', [])); if (!p.has(id)) { p.add(id); LS.set('kot_pistas', [...p]); } }
  function toast(msg, ms) { let t = document.getElementById('rcToast'); if (!t) { t = document.createElement('div'); t.id = 'rcToast'; t.className = 'rc-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); } t.textContent = msg; t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), ms || 4200); }
  function confete() { if (calm()) return; for (let i = 0; i < 24; i++) { const c = document.createElement('i'); c.className = 'rc-conf'; c.style.left = (40 + Math.random() * 20) + 'vw'; c.style.background = ['#f4d16e', '#c23b4c', '#5fb0ff', '#7ad37a'][i % 4]; c.style.animationDelay = (Math.random() * 0.3) + 's'; document.body.appendChild(c); setTimeout(() => c.remove(), 2200); } }

  /* ====================================================================
     PROPS — pecinhas 2D do quarto (formas chapadas com luz e sombra).
     Cada função devolve um <g> posicionado. Objetos clicáveis recebem data-* e a classe rcq-obj.
     ==================================================================== */
  const sh = (x, y, rx, ry) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#000" opacity=".18"/>`; // sombra no chão
  const P = {
    janela: (x, y, noite) => `<g transform="translate(${x} ${y})"><rect x="-20" y="-28" width="40" height="40" rx="4" fill="#3a2a16"/><rect x="-16" y="-24" width="32" height="32" fill="${noite ? '#14204a' : '#9fd0f0'}"/><path d="M0 -24V8 M-16 -8H16" stroke="#3a2a16" stroke-width="3"/>${noite ? '<circle cx="7" cy="-16" r="6" fill="#f4eed0"/>' : '<circle cx="-7" cy="-14" r="5" fill="#fff" opacity=".7"/>'}</g>`,
    tapete: (x, y, cor, id, atras) => `<g transform="translate(${x} ${y})">${atras}<g class="rcq-mover" data-act="mover" data-move="lift" data-rev="${id}"><ellipse cx="0" cy="0" rx="46" ry="15" fill="${cor}"/><ellipse cx="0" cy="0" rx="46" ry="15" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="2" stroke-dasharray="4 5"/><ellipse cx="0" cy="-2" rx="30" ry="8" fill="none" stroke="#fff" stroke-opacity=".2" stroke-width="2"/></g></g>`,
    quadro: (x, y, id, atras) => `<g transform="translate(${x} ${y})">${atras}<g class="rcq-mover" data-act="mover" data-move="swing" data-rev="${id}"><rect x="-22" y="-26" width="44" height="40" rx="2" fill="#6a4a1e"/><rect x="-17" y="-21" width="34" height="30" fill="#2e5a7a"/><path d="M-17 9 L-3 -8 L4 2 L10 -6 L17 9Z" fill="#6a9ac0"/><circle cx="6" cy="-12" r="5" fill="#f4e38a"/></g></g>`,
    cortina: (x, y, id, atras, cor) => `<g transform="translate(${x} ${y})">${atras}<g class="rcq-mover" data-act="mover" data-move="slide" data-rev="${id}"><path d="M-30 -40 Q-24 0 -30 40 Q-18 34 -14 40 Q-8 0 -14 -40Z" fill="${cor || '#8a2230'}"/><path d="M-26 -40 Q-22 0 -26 40" stroke="#000" stroke-opacity=".2" stroke-width="3" fill="none"/><path d="M-18 -40 Q-14 0 -18 40" stroke="#fff" stroke-opacity=".15" stroke-width="3" fill="none"/></g></g>`,
    barril: (x, y, id, atras) => `<g transform="translate(${x} ${y})">${atras || ''}<g class="rcq-mover" data-act="${id ? 'mover' : 'nada'}" data-move="roll" data-rev="${id || ''}">${sh(0, 18, 22, 5)}<path d="M-16 -20 Q-22 0 -16 20 L16 20 Q22 0 16 -20Z" fill="#8a5a2a"/><rect x="-19" y="-10" width="38" height="4" fill="#5a3a1a"/><rect x="-19" y="6" width="38" height="4" fill="#5a3a1a"/><path d="M0 -20V20" stroke="#6a4420" stroke-width="2"/><ellipse cx="0" cy="-20" rx="16" ry="5" fill="#9a6a38"/></g></g>`,
    estante: (x, y, brilho) => { const cores = ['#8a2a2a', '#2a5a8a', '#2a7a4a', '#8a6a2a', '#5a2a7a']; let L = ''; for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) { const bri = brilho && r === 1 && c === 3; L += `<rect class="${bri ? 'rcq-obj rcq-livro' : ''}" ${bri ? 'data-act="pista" data-id="veneno" data-troca="vazio"' : ''} x="${-33 + c * 11}" y="${-34 + r * 22}" width="9" height="20" rx="1" fill="${bri ? '#d8c24a' : cores[(r * 6 + c) % 5]}"/>`; } return `<g transform="translate(${x} ${y})">${sh(0, 36, 40, 7)}<rect x="-40" y="-40" width="80" height="80" fill="#5a3a1a"/><rect x="-36" y="-37" width="72" height="74" fill="#3a2410"/>${L}<rect x="-40" y="-14" width="80" height="4" fill="#5a3a1a"/><rect x="-40" y="8" width="80" height="4" fill="#5a3a1a"/></g>`; },
    cama: (x, y) => `<g transform="translate(${x} ${y})">${sh(0, 24, 46, 7)}<rect x="-44" y="-6" width="88" height="26" rx="4" fill="#6a4a2a"/><rect x="-44" y="-20" width="24" height="30" rx="4" fill="#7a5a34"/><rect x="-42" y="-2" width="84" height="14" rx="3" fill="#d8dce6"/><path d="M-40 -2 Q-20 -12 0 -2 Q20 -12 40 -2" fill="#b33" opacity=".85"/><ellipse cx="-30" cy="-6" rx="10" ry="5" fill="#fff"/></g>`,
    mesa: (x, y) => `<g transform="translate(${x} ${y})">${sh(0, 20, 34, 6)}<rect x="-32" y="-8" width="64" height="8" rx="2" fill="#6a4420"/><rect x="-28" y="0" width="5" height="20" fill="#4a2e14"/><rect x="23" y="0" width="5" height="20" fill="#4a2e14"/><rect class="rcq-obj rcq-perg" data-act="pista" data-id="mercador" x="-14" y="-16" width="22" height="10" rx="1" fill="#efe3c4" transform="rotate(-6)"/><path d="M12 -14 L16 -24" stroke="#2a1a0a" stroke-width="2"/><path d="M14 -24 l4 -2" stroke="#8a6a2a" stroke-width="3"/></g>`,
    bau: (x, y) => `<g class="rcq-obj rcq-bau" data-act="bater" data-max="3" data-pay="premio:bau_torre" transform="translate(${x} ${y})">${sh(0, 16, 22, 5)}<rect x="-20" y="-4" width="40" height="18" rx="2" fill="#7a5020"/><path d="M-20 -4 Q0 -20 20 -4Z" fill="#9a6a28"/><rect x="-20" y="2" width="40" height="4" fill="#caa85a"/><rect x="-4" y="0" width="8" height="8" rx="1" fill="#caa85a"/><g class="rcq-brilho"><path d="M0 -14 l2 4 4 1 -4 1 -2 4 -2 -4 -4 -1 4 -1Z" fill="#fff6c8"/></g></g>`,
    vaso: (x, y) => `<g class="rcq-vaso" transform="translate(${x} ${y})">${sh(0, 16, 12, 4)}<path d="M-9 -16 Q-14 0 -8 14 L8 14 Q14 0 9 -16Z" fill="#c86a4a"/><path d="M-9 -16 Q0 -22 9 -16" fill="none" stroke="#a04a2a" stroke-width="3"/><path d="M-6 -8 Q0 -2 6 -8" stroke="#efe" stroke-opacity=".3" stroke-width="2" fill="none"/></g>`,
    planta: (x, y) => `<g transform="translate(${x} ${y})">${sh(0, 16, 12, 4)}<path d="M-8 14 L-6 0 L6 0 L8 14Z" fill="#8a5a2a"/><path d="M0 0 Q-16 -6 -14 -22 Q-4 -14 0 -20 Q4 -14 14 -22 Q16 -6 0 0 Q6 -10 0 0 Q-6 -10 0 0" fill="#3a7a3a"/></g>`,
    vela: (x, y) => `<g class="rcq-obj rcq-vela" data-act="bater" data-max="3" data-pay="runa" transform="translate(${x} ${y})"><rect x="-4" y="-4" width="8" height="16" rx="2" fill="#e8dcb0"/><path class="rcq-chama" d="M0 -16 Q5 -8 0 -4 Q-5 -8 0 -16Z" fill="#ffb347"/><path class="rcq-chama" d="M0 -12 Q2 -8 0 -5 Q-2 -8 0 -12Z" fill="#fff0a0"/></g>`,
    lareira: (x, y) => `<g transform="translate(${x} ${y})">${sh(0, 30, 44, 7)}<rect x="-44" y="-40" width="88" height="70" fill="#6a6058"/><rect x="-34" y="-20" width="68" height="50" fill="#1a120a"/><g class="rcq-fogo2"><path d="M-14 28 Q-22 4 -6 10 Q-10 -8 0 -14 Q6 -2 10 10 Q22 6 14 28Z" fill="#ff8a2a"/><path d="M-6 28 Q-10 8 0 4 Q4 12 6 28Z" fill="#ffd86a"/></g><rect x="-48" y="-44" width="96" height="8" fill="#8a7e72"/></g>`,
    caldeirao: (x, y) => `<g transform="translate(${x} ${y})">${sh(0, 22, 24, 6)}<path d="M-22 -8 Q-24 18 0 20 Q24 18 22 -8Z" fill="#3a3a44"/><ellipse cx="0" cy="-8" rx="22" ry="7" fill="#1a3a2a"/><g class="rcq-borbulha"><circle cx="-6" cy="-10" r="3" fill="#6ae08a"/><circle cx="8" cy="-9" r="2.5" fill="#6ae08a"/></g><path d="M-26 -8 H-20 M20 -8 H26" stroke="#2a2a30" stroke-width="3"/></g>`,
    banheira: (x, y) => `<g transform="translate(${x} ${y})">${sh(0, 20, 40, 6)}<path d="M-38 -10 Q-40 18 -22 18 L22 18 Q40 18 38 -10Z" fill="#dfe6ee"/><ellipse cx="0" cy="-10" rx="38" ry="9" fill="#bcd0e0"/><ellipse cx="0" cy="-10" rx="30" ry="6" fill="#9fc4e8"/><g class="rcq-espuma"><circle cx="-14" cy="-12" r="5" fill="#fff"/><circle cx="-4" cy="-14" r="6" fill="#fff"/><circle cx="8" cy="-12" r="5" fill="#fff"/><circle cx="18" cy="-13" r="4" fill="#fff"/></g><rect x="-40" y="16" width="5" height="12" fill="#bcd0e0"/><rect x="35" y="16" width="5" height="12" fill="#bcd0e0"/></g>`,
    espelho: (x, y, id, atras) => `<g transform="translate(${x} ${y})">${atras}<g class="rcq-mover" data-act="mover" data-move="swing" data-rev="${id}"><rect x="-16" y="-30" width="32" height="48" rx="16" fill="#caa85a"/><rect x="-12" y="-26" width="24" height="40" rx="12" fill="#b8d0e0"/><path d="M-6 -22 Q-10 -10 -4 2" stroke="#fff" stroke-opacity=".6" stroke-width="3" fill="none"/></g></g>`,
    alaude: (x, y) => { let notas = ''; ['Dó', 'Mi', 'Sol', 'Lá'].forEach((n, i) => { notas += `<g class="rcq-obj rcq-nota" data-act="nota" data-n="${[0, 1, 2, 3][i]}" transform="translate(${-30 + i * 20} 34)"><circle r="9" fill="#3a2c6a"/><text y="4" text-anchor="middle" font-size="9" fill="#fff">${n}</text></g>`; }); return `<g transform="translate(${x} ${y})"><g transform="translate(0 -6)">${sh(0, 24, 18, 5)}<ellipse cx="0" cy="4" rx="16" ry="20" fill="#b5802a"/><circle cx="0" cy="2" r="5" fill="#2a1a0a"/><rect x="-2" y="-30" width="4" height="22" fill="#7a5420"/><path d="M-2 -30 H6 L4 -34 Z" fill="#5a3a16"/><path d="M-1 -8 V18 M1 -8 V18" stroke="#eee" stroke-width=".6"/></g>${notas}</g>`; },
    coruja: (x, y) => `<g transform="translate(${x} ${y})">${sh(0, 20, 16, 5)}<ellipse cx="0" cy="2" rx="16" ry="18" fill="#8a6a44"/><path d="M-16 -8 Q-20 -22 -8 -18 M16 -8 Q20 -22 8 -18" fill="#8a6a44"/><circle class="rcq-olho2" cx="-6" cy="-2" r="6" fill="#fff"/><circle class="rcq-olho2" cx="6" cy="-2" r="6" fill="#fff"/><circle cx="-6" cy="-2" r="3" fill="#1a1a1a"/><circle cx="6" cy="-2" r="3" fill="#1a1a1a"/><path d="M0 2 l-4 5 h8Z" fill="#e0a030"/></g>`,
    telescopio: (x, y) => `<g transform="translate(${x} ${y})">${sh(0, 24, 20, 6)}<path d="M-18 22 L0 10 L18 22" stroke="#4a3418" stroke-width="5"/><g transform="rotate(-32)"><rect x="-6" y="-30" width="12" height="40" rx="5" fill="#6a6a74"/><ellipse cx="0" cy="-30" rx="7" ry="3" fill="#2a2a34"/><rect x="-4" y="6" width="8" height="8" fill="#8a8a94"/></g></g>`,
    mapaparede: (x, y) => `<g transform="translate(${x} ${y})"><rect x="-34" y="-26" width="68" height="52" rx="2" fill="#e6d7a8"/><path d="M-30 10 Q-10 -6 6 6 Q22 16 30 -4" stroke="#6a8a4a" stroke-width="3" fill="none"/><path d="M-34 -2 Q-6 2 34 -8" stroke="#4a8ac0" stroke-width="4" fill="none" opacity=".7"/><g class="rcq-obj rcq-x" data-act="pista" data-id="mapa"><path d="M14 -14 l10 10 M24 -14 l-10 10" stroke="#c0202a" stroke-width="3"/></g></g>`,
    capa: (x, y, id, atras) => `<g transform="translate(${x} ${y})">${atras}<g class="rcq-mover" data-act="mover" data-move="slide" data-rev="${id}"><circle cx="0" cy="-30" r="3" fill="#6a6a6a"/><path d="M0 -28 Q-18 -6 -14 24 Q0 16 14 24 Q18 -6 0 -28Z" fill="#2a2a34"/><path d="M0 -28 Q0 0 0 20" stroke="#000" stroke-opacity=".3" stroke-width="2"/></g></g>`,
    gato: (x, y) => `<g class="rcq-obj rcq-gato" data-act="bater" data-max="3" data-pay="gato" transform="translate(${x} ${y})">${sh(0, 10, 14, 4)}<ellipse cx="0" cy="0" rx="14" ry="9" fill="#5a5a66"/><circle cx="12" cy="-6" r="7" fill="#5a5a66"/><path d="M8 -12 l1 -5 3 4Z M14 -12 l3 -4 1 5Z" fill="#5a5a66"/><path class="rcq-rabo" d="M-13 0 q-10 -2 -7 -12" stroke="#5a5a66" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="14" cy="-7" r="1.4" fill="#2a2" /></g>`,
    rato: (x, y, id, atras) => `<g transform="translate(${x} ${y})">${atras}<g class="rcq-mover rcq-ratinho" data-act="mover" data-move="dash" data-rev="${id}"><ellipse cx="0" cy="0" rx="10" ry="6" fill="#8a8a92"/><circle cx="8" cy="-2" r="4" fill="#8a8a92"/><circle cx="7" cy="-5" r="2" fill="#c8c8d0"/><path d="M-10 0 q-8 0 -10 -4" stroke="#8a8a92" stroke-width="2" fill="none"/><circle cx="10" cy="-2" r="1" fill="#111"/></g></g>`,
    porta: (x, y) => `<g transform="translate(${x} ${y})"><rect x="-16" y="-50" width="32" height="68" rx="3" fill="#5a3a1a"/><rect x="-12" y="-46" width="24" height="60" rx="2" fill="#6a4420"/><circle cx="8" cy="-16" r="2.5" fill="#caa85a"/></g>`,
    // alvos escondidos (o que aparece atrás das coisas que se movem)
    moeda: (id) => `<g id="${id}" class="rcq-atras rcq-esconde rcq-obj" data-act="premio" data-id="tapete_moeda"><circle r="9" fill="#e6b93a"/><circle r="9" fill="none" stroke="#b58a1a" stroke-width="2"/><text y="4" text-anchor="middle" font-size="10" fill="#8a6a1a">★</text></g>`,
    cofre: (id) => `<g id="${id}" class="rcq-atras rcq-esconde rcq-obj" data-act="premio" data-id="quadro_cofre"><rect x="-16" y="-16" width="32" height="32" rx="3" fill="#44474e"/><rect x="-12" y="-12" width="24" height="24" rx="2" fill="#2e3036"/><circle r="6" fill="#caa85a"/><path d="M0 -6V6 M-6 0H6" stroke="#2e3036" stroke-width="2"/></g>`,
    pergAtras: (id, cid) => `<g id="${id}" class="rcq-atras rcq-esconde rcq-obj" data-act="pista" data-id="${cid}"><rect x="-14" y="-10" width="28" height="20" rx="2" fill="#efe3c4"/><path d="M-9 -4H9 M-9 0H6 M-9 4H9" stroke="#8a6a3a" stroke-width="1.4"/></g>`,
    queijo: (id) => `<g id="${id}" class="rcq-atras rcq-esconde rcq-obj" data-act="premio" data-id="rato_queijo"><path d="M-12 8 L-10 -6 L12 -8 L12 8Z" fill="#e8c24a"/><circle cx="-2" cy="2" r="2" fill="#c8a020"/><circle cx="6" cy="-2" r="1.6" fill="#c8a020"/></g>`,
    pato: (id) => `<g id="${id}" class="rcq-atras rcq-esconde rcq-obj" data-act="premio" data-id="pato_banho"><ellipse cx="0" cy="4" rx="12" ry="8" fill="#ffd84a"/><circle cx="7" cy="-4" r="6" fill="#ffd84a"/><path d="M12 -4 l7 1 -6 3Z" fill="#e88a1a"/><circle cx="8" cy="-5" r="1.2" fill="#222"/></g>`,
    chaveAtras: (id) => `<g id="${id}" class="rcq-atras rcq-esconde rcq-obj" data-act="pista" data-id="chave"><circle cx="-6" cy="0" r="6" fill="none" stroke="#caa85a" stroke-width="3"/><path d="M0 0H12 M9 0V6 M12 0V5" stroke="#caa85a" stroke-width="3"/></g>`,
  };

  /* ====================================================================
     QUARTOS — um por janela, todos diferentes. bg:[paredeCima, paredeBaixo, chão].
     gag:'banheiro' mostra a piadinha ao entrar. Só alguns têm pista/recompensa.
     ==================================================================== */
  const QUARTOS = [
    { nome: 'O Escriba', bg: ['#6a5a3a', '#4a3c22', '#3a2e18'], dica: 'A escrivaninha está cheia de papéis. Um deles chama a atenção…', cena: (n) => `${P.estante(60, 120)}${P.janela(250, 70, n)}${P.mesa(150, 158)}${P.vela(220, 150)}${P.planta(280, 150)}` },
    { nome: 'O Quarto Real', bg: ['#4a3060', '#2e1e40', '#241830'], dica: 'Luxo por toda parte. Será que o rei escondia algo?', cena: (n) => `${P.cama(90, 150)}${P.janela(250, 66, n)}${P.quadro(250, 110, 'q1', P.cofre('q1'))}${P.tapete(170, 196, '#8a2230', 't1', P.moeda('t1'))}${P.vela(300, 150)}` },
    { nome: 'O Banheiro', bg: ['#2e5a6a', '#1e3e4a', '#183038'], gag: 'banheiro', dica: 'Ops… tem alguém no banho. Atrás do espelho pode haver algo.', cena: (n) => `${P.banheira(120, 150)}${P.janela(260, 70, n)}${P.espelho(270, 120, 'e1', P.pergAtras('e1', 'veneno'))}${P.planta(40, 150)}` },
    { nome: 'A Biblioteca', bg: ['#5a4428', '#3a2c18', '#2a2010'], dica: 'Milhares de livros. Um deles está diferente dos outros.', cena: (n) => `${P.estante(80, 110)}${P.estante(230, 110, true)}${P.janela(155, 58, n)}${P.mesa(155, 170)}` },
    { nome: 'A Cozinha', bg: ['#6a5230', '#4a3a1e', '#3a2c16'], dica: 'Panelas, pães… e migalhas. Levante a tampa e veja.', cena: (n) => `${P.lareira(70, 130)}${P.janela(250, 66, n)}${P.mesa(180, 160)}${P.barril(270, 150, 'c1', P.pergAtras('c1', 'pao'))}` },
    { nome: 'O Alquimista', bg: ['#2a3a5a', '#1a2440', '#141a30'], dica: 'Poções borbulham. Misture a azul (🧪) e depois a do alambique (⚗️).', cena: (n) => `${P.caldeirao(150, 160)}${P.estante(60, 110, true)}${P.janela(250, 66, n)}<g class="rcq-obj rcq-pocao" data-act="pocao" data-p="a" transform="translate(110 150)"><path d="M-6 -16 L-4 -4 Q-10 2 0 10 Q10 2 4 -4 L6 -16Z" fill="#3a6ad0"/></g><g class="rcq-obj rcq-pocao" data-act="pocao" data-p="b" transform="translate(200 150)"><path d="M-7 -14 L-4 -2 Q-12 4 0 12 Q12 4 4 -2 L7 -14Z" fill="#8a3ad0"/></g>` },
    { nome: 'A Sala das Sombras', bg: ['#2a2a34', '#1a1a22', '#141418'], dica: 'Uma capa pendurada no gancho… o que ela esconde?', cena: (n) => `${P.janela(250, 70, n)}${P.capa(140, 96, 'cp1', `<g id="cp1" class="rcq-atras rcq-esconde rcq-obj" data-act="pista" data-id="punhal"><path d="M-2 -16 L2 -16 L1 8 L-1 8Z" fill="#c8c8d0"/><rect x="-5" y="6" width="10" height="4" fill="#6a4420"/></g>`)}${P.porta(260, 100)}${P.vela(60, 150)}` },
    { nome: 'A Sala de Mapas', bg: ['#4a4030', '#2e281c', '#221e14'], dica: 'Mapas do mundo todo. Um X vermelho onde o rio encontra o mar.', cena: (n) => `${P.mapaparede(150, 90)}${P.janela(270, 70, n)}${P.mesa(150, 170)}${P.barril(60, 150, 'm1', P.chaveAtras('m1'))}` },
    { nome: 'O Observatório', bg: ['#1a2448', '#101838', '#0c1230'], dica: 'Um astrônomo olha o céu. "Às vezes cai uma estrela — seja rápido lá fora!"', cena: (n) => `${P.telescopio(160, 150)}${P.janela(250, 60, true)}${P.estante(60, 120)}` },
    { nome: 'A Toca do Rato', bg: ['#4a3c28', '#2e2416', '#221a10'], dica: 'Barulhinho no canto… algo se move atrás do barril.', cena: (n) => `${P.janela(250, 70, n)}${P.barril(110, 160, 'r1', P.queijo('r1'))}${P.rato(190, 182, 'rr', P.pergAtras('rr', 'mercador'))}${P.vaso(280, 160)}` },
    { nome: 'A Gata e o Vaso', bg: ['#5a4a2a', '#3a2e18', '#2a2010'], dica: 'A gata encara o vaso. Encara você. Encara o vaso de novo…', cena: (n) => `${P.janela(250, 70, n)}${P.mesa(220, 150)}${P.vaso(220, 134)}${P.gato(110, 170)}` },
    { nome: 'A Vela e a Runa', bg: ['#3a2e4a', '#241a30', '#1a1424'], dica: 'Uma vela teimosa. Apague-a (clique) e veja a parede.', cena: (n) => `${P.janela(250, 70, n)}${P.vela(150, 150)}<g class="rcq-runa2" transform="translate(150 80)"><text text-anchor="middle" font-size="30" fill="#7fe3ff" opacity="0">ᚱ</text></g>${P.estante(60, 120)}` },
    { nome: 'O Menestrel', bg: ['#4a2e2e', '#301e1e', '#241616'], dica: 'Ele assobia: Sol – Mi – Lá – Dó. Toque a mesma sequência nas notas.', cena: (n) => `${P.janela(260, 70, n)}${P.alaude(150, 120)}${P.planta(60, 150)}` },
    { nome: 'A Coruja Sábia', bg: ['#2e3a2a', '#1e261a', '#161c12'], dica: 'A coruja propõe um enigma. Responda abaixo.', cena: (n) => `${P.janela(250, 70, n)}${P.coruja(150, 120)}${P.estante(60, 120)}` },
    { nome: 'O Tesouro da Torre', bg: ['#4a3a1a', '#2e2410', '#221a0c'], dica: 'Algo brilha dentro do baú. Abra (clique várias vezes).', cena: (n) => `${P.janela(250, 70, n)}${P.bau(150, 150)}${P.barril(280, 155)}${P.planta(60, 150)}` },
    { nome: 'A Janela Vazia', bg: ['#2a2a2e', '#1a1a1e', '#141416'], dica: 'Não há ninguém aqui… ou há? Continue olhando (clique).', cena: (n) => `${P.janela(250, 70, n)}<g class="rcq-obj rcq-vazio" data-act="bater" data-max="7" data-pay="premio:rosto_janela" transform="translate(150 130)"><rect x="-26" y="-26" width="52" height="52" rx="4" fill="#0a0a0e"/><circle class="rcq-olhovazio" cx="0" cy="0" r="7" fill="#0a0a0e"/></g>` },
    { nome: 'Dois Vultos Discutindo', bg: ['#3a2e3a', '#241a24', '#1a141a'], dica: 'Duas silhuetas brigam atrás da cortina. Puxe a cortina para ouvir.', cena: (n) => `${P.janela(260, 70, n)}${P.cortina(170, 110, 'v1', `<g id="v1" class="rcq-atras rcq-esconde rcq-obj" data-act="pista" data-id="noivado" transform="translate(150 120)"><circle cx="-16" cy="-10" r="10" fill="#2a2a34"/><rect x="-24" y="0" width="16" height="30" fill="#2a2a34"/><circle cx="16" cy="-10" r="10" fill="#3a2a3a"/><rect x="8" y="0" width="16" height="30" fill="#3a2a3a"/></g>`, '#6a2a4a')}` },
    { nome: 'A Ampulheta', bg: ['#2e2a44', '#1e1a30', '#161224'], dica: 'A areia cai… para cima. Isso não devia acontecer.', cena: (n) => `${P.janela(250, 70, n)}<g transform="translate(150 130)"><path d="M-18 -30 H18 L2 0 L18 30 H-18 L-2 0Z" fill="none" stroke="#caa85a" stroke-width="4"/><path class="rcq-areia" d="M-12 -26 H12 L2 -6 H-2Z" fill="#e8c24a"/><path d="M-2 0 L2 0 L12 26 H-12Z" fill="#e8c24a" opacity=".5"/></g>${P.estante(60, 120)}` },
  ];

  /* ---------------- construir e abrir o quarto (com aproximação) ---------------- */
  let aberto = false;
  function abreQuarto(i, winEl) {
    if (aberto) return; aberto = true;
    document.querySelectorAll('.rcq').forEach((e) => e.remove());
    const q = QUARTOS[i % QUARTOS.length]; const h = new Date().getHours(); const noite = h < 6 || h >= 19;
    const d = document.createElement('div'); d.className = 'rcq'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', 'Quarto: ' + q.nome);
    // origem da aproximação = posição da janela clicada na tela
    let ox = 50, oy = 42; try { const r = winEl.getBoundingClientRect(); ox = (r.left + r.width / 2) / innerWidth * 100; oy = (r.top + r.height / 2) / innerHeight * 100; } catch { /* usa o centro */ }
    d.innerHTML = `<div class="rcq-bd"></div>
      <div class="rcq-caixa" style="transform-origin:${ox}% ${oy}%">
        <div class="rcq-moldura">
          <svg class="rcq-room" viewBox="0 0 320 230" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <rect width="320" height="230" fill="${q.bg[0]}"/><rect y="40" width="320" height="140" fill="${q.bg[1]}"/>
            <path d="M0 180 L320 180 L320 230 L0 230Z" fill="${q.bg[2]}"/><path d="M0 180 L60 230 M160 180 L160 230 M260 180 L220 230" stroke="#000" stroke-opacity=".12" stroke-width="2"/>
            <rect width="320" height="230" fill="url(#rcqLuz)"/>
            <defs><radialGradient id="rcqLuz" cx=".5" cy=".4" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".4"/></radialGradient></defs>
            ${q.cena(noite)}
          </svg>
          <div class="rcq-vidro"></div>
        </div>
        <div class="rcq-bar"><b>🪟 ${esc(q.nome)}</b><button type="button" class="rcq-x" aria-label="Afastar da janela">✕</button></div>
        <div class="rcq-dica" aria-live="polite">${esc(q.dica)}</div>
      </div>`;
    document.body.appendChild(d); tom(300, .18, 'sine', .05); tom(440, .18, 'sine', .04, .09); // "uuish" de aproximação
    d.querySelector('.rcq-x').addEventListener('click', fechaQuarto); d.querySelector('.rcq-bd').addEventListener('click', fechaQuarto);
    const room = d.querySelector('.rcq-room'); room.addEventListener('click', (e) => onObj(e, d, q));
    if (q.gag === 'banheiro') banheiroGag(d);
    if (q.pistaFixa) pista(q.pistaFixa);
    // pistas "de ambiente" que o quarto mostra de cara (o escriba conta um caso só de olhar)
    document.addEventListener('keydown', escFecha);
  }
  function fechaQuarto() { const d = document.querySelector('.rcq'); if (!d) return; d.classList.add('rcq-sai'); setTimeout(() => { d.remove(); aberto = false; }, 300); document.removeEventListener('keydown', escFecha); }
  function escFecha(e) { if (e.key === 'Escape') fechaQuarto(); }

  function banheiroGag(d) {
    const room = d.querySelector('.rcq-room');
    // cortina de banho com uma silhueta atrás; ao entrar, a piada
    room.insertAdjacentHTML('beforeend', `<g class="rcq-banho"><rect x="78" y="86" width="104" height="92" fill="#cfe2ee" opacity=".82"/><path class="rcq-silhueta" d="M130 150 q-10 -4 -8 -24 q2 -14 8 -16 q6 2 8 16 q2 20 -8 24Z M122 110 a8 8 0 1 1 16 0 a8 8 0 1 1 -16 0" fill="#3a5a6a"/><rect class="rcq-haste" x="76" y="82" width="108" height="5" fill="#9fb0bc"/></g>`);
    setTimeout(() => toast('👀 Ei… safado! Isso não se faz. Puxe a cortina se tiver coragem.', 5000), 500);
    const cur = room.querySelector('.rcq-banho');
    cur.classList.add('rcq-obj'); cur.style.cursor = 'pointer';
    cur.addEventListener('click', function pux() {
      cur.classList.add('rcq-puxada'); tom(380, .3, 'sawtooth', .05);
      setTimeout(() => { toast('😂 ...era só um patinho de borracha tomando banho. Respira.', 4500); room.insertAdjacentHTML('beforeend', `<g transform="translate(130 150)">${P.pato('pb')}</g>`); const pb = room.querySelector('#pb'); if (pb) { pb.classList.remove('rcq-esconde'); pb.classList.add('rcq-aparece'); } }, 350);
      cur.removeEventListener('click', pux);
    });
  }

  /* ---------------- cliques nos objetos do quarto ---------------- */
  const notaSeq = {};
  function onObj(e, d, q) {
    const el = e.target.closest('.rcq-obj, .rcq-mover'); if (!el) return; e.stopPropagation();
    const act = el.dataset.act;
    if (act === 'mover') {
      if (el.classList.contains('rcq-aberto')) return; el.classList.add('rcq-aberto', 'rcq-mv-' + (el.dataset.move || 'swing')); tom(260, .25, 'sine', .05);
      const rev = el.dataset.rev && d.querySelector('#' + CSS.escape(el.dataset.rev)); if (rev) { rev.classList.remove('rcq-esconde'); rev.classList.add('rcq-aparece'); }
      return;
    }
    if (act === 'pista') { if (el.dataset.got) return; el.dataset.got = '1'; pista(el.dataset.id); el.classList.add('rcq-pego'); tom(600, .12, 'triangle', .05); sfx('coin'); dica(d, '📜 Pista anotada no seu Caderno do Detetive!'); return; }
    if (act === 'premio') { if (el.dataset.got) return; el.dataset.got = '1'; el.classList.add('rcq-pego'); achou(el.dataset.id); return; }
    if (act === 'bater') {
      const n = (+el.dataset.n || 0) + 1; el.dataset.n = n; el.classList.remove('rcq-bate'); void el.getBBox && el.getBBox(); el.classList.add('rcq-bate'); tom(400 + n * 40, .12, 'square', .05);
      if (n >= (+el.dataset.max)) { el.dataset.max = 9999; pagar(el.dataset.pay, d, el); }
      return;
    }
    if (act === 'nota') {
      const key = 'm'; notaSeq[key] = (notaSeq[key] || []).concat(+el.dataset.n).slice(-4); tom([262, 330, 392, 440][+el.dataset.n], .3, 'triangle', .08); el.classList.remove('rcq-bate'); void el.getBBox && el.getBBox(); el.classList.add('rcq-bate');
      if (notaSeq[key].join() === '2,1,3,0') { notaSeq[key] = []; [523, 659, 784].forEach((f, i) => tom(f, .3, 'triangle', .08, i * .15)); achou('alaude'); dica(d, '🎵 A melodia certa! O menestrel aplaude.'); }
      return;
    }
    if (act === 'pocao') {
      const s = (d._pocao || '') + el.dataset.p; d._pocao = s.slice(-3); el.classList.add('rcq-bate'); setTimeout(() => el.classList.remove('rcq-bate'), 300); tom(el.dataset.p === 'a' ? 440 : 300, .2, 'sine', .05);
      if (d._pocao.endsWith('ab')) { d._pocao = ''; tom(120, .5, 'sawtooth', .07); d.querySelector('.rcq-borbulha') && d.querySelector('.rcq-borbulha').classList.add('rcq-explode'); achou('alquimista'); dica(d, '💥 BUM! A fumaça roxa escreve: “ouro de tolo”.'); }
      return;
    }
  }
  function pagar(pay, d, el) {
    const [tipo, id] = String(pay || '').split(':');
    if (tipo === 'premio') { achou(id); const b = el.querySelector('.rcq-brilho'); if (b) b.classList.add('rcq-explode'); }
    else if (tipo === 'pista') { pista(id); dica(d, '📜 Pista anotada!'); }
    else if (pay === 'runa') { const r = d.querySelector('.rcq-runa2 text'); if (r) { r.style.transition = 'opacity 1s'; r.style.opacity = '1'; } const v = d.querySelector('.rcq-vela'); if (v) v.classList.add('rcq-apagada'); achou('runa_vela'); dica(d, '🕯️ A vela apaga e uma runa brilha na parede!'); }
    else if (pay === 'gato') { const vaso = d.querySelector('.rcq-vaso'); if (vaso) vaso.classList.add('rcq-cai'); setTimeout(() => tom(120, .4, 'square', .05), 350); achou('gato_vaso'); dica(d, '🐈 A gata derrubou o vaso. Clássico.'); }
  }
  function dica(d, txt) { const e = d.querySelector('.rcq-dica'); if (e) { e.innerHTML = esc(txt); e.classList.remove('rcq-flash'); void e.offsetWidth; e.classList.add('rcq-flash'); } }

  /* ---------------- o Guardião (porta) ---------------- */
  let batidas = [];
  function bater() { const n = Date.now(); batidas = batidas.filter((t) => n - t < 1600).concat(n); tom(110, .12, 'square', .07); if (batidas.length >= 3) { batidas = []; guardiao(); } }
  function guardiao() {
    if (document.getElementById('gdOv')) return;
    const ov = document.createElement('div'); ov.id = 'gdOv'; ov.className = 'gd-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'As Provações do Guardião');
    ov.innerHTML = `<div class="gd-box"><button type="button" class="gd-x" aria-label="Fechar">✕</button><div class="gd-face">🗿</div><h2>As Provações do Guardião</h2><div class="gd-body"><p>“Quem bate à porta do castelo deve provar que conhece a história dos homens. <b>Cinco perguntas</b>, cada uma mais difícil. Acerte <b>três</b> e eu deixo você passar.”</p><button type="button" class="gd-btn" data-gd="ir">Aceito as provações</button></div></div>`;
    document.body.appendChild(ov); tom(70, 1.2, 'sawtooth', .05);
    const body = ov.querySelector('.gd-body'); const fecha = () => ov.remove(); ov.querySelector('.gd-x').addEventListener('click', fecha);
    let Pr = null;
    const req = (p, b) => fetch('/api/guardiao/' + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(b || {}) }).then(async (r) => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'O Guardião não responde.'); return j; });
    const estrelas = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
    function mostra(q, acertos) {
      body.innerHTML = `<div class="gd-prog"><span>Provação ${q.n} de 5</span><span class="gd-st" title="dificuldade">${estrelas(q.nivel)}</span><span>Acertos: ${acertos}/3</span></div><p class="gd-q">${esc(q.texto)}</p><div class="gd-ops">${q.opcoes.map((o, i) => `<button type="button" class="gd-op" data-i="${i}">${esc(o)}</button>`).join('')}</div>`;
      body.querySelectorAll('.gd-op').forEach((b) => b.addEventListener('click', async () => {
        body.querySelectorAll('.gd-op').forEach((x) => { x.disabled = true; }); b.classList.add('sel');
        try { const r = await req('responder', { provacao: Pr, escolha: +b.dataset.i }); b.classList.add(r.acertou ? 'ok' : 'erro'); tom(r.acertou ? 660 : 160, .3, r.acertou ? 'triangle' : 'sawtooth', .06); setTimeout(() => { if (r.fim) fim(r); else mostra(r.pergunta, r.acertos); }, 900); } catch (e) { body.innerHTML = `<p class="gd-erro">${esc(e.message)}</p>`; }
      }));
    }
    function fim(r) {
      if (!r.passou) { body.innerHTML = `<p class="gd-q">“${r.acertos} de 3. Você ainda não conhece a história o bastante. Volte quando souber mais.”</p><button type="button" class="gd-btn" data-gd="sair">Ir embora</button>`; body.querySelector('[data-gd=sair]').addEventListener('click', fecha); return; }
      tom(392, .3, 'triangle', .08); tom(523, .3, 'triangle', .08, .15); tom(784, .5, 'triangle', .08, .3);
      body.innerHTML = `<p class="gd-q">“${r.acertos} acertos. A porta se abre… mas só para quem tem a chave.”</p><form class="gd-login"><label>Usuário<input name="u" autocomplete="username" required></label><label>Senha<input name="s" type="password" autocomplete="current-password" required></label><button type="submit" class="gd-btn">Entrar</button><p class="gd-erro" aria-live="polite"></p></form>`;
      const f = body.querySelector('form'); f.addEventListener('submit', async (e) => { e.preventDefault(); const er = f.querySelector('.gd-erro'); er.textContent = ''; try { const j = await req('entrar', { passe: r.passe, identifier: f.u.value.trim(), password: f.s.value }); try { localStorage.setItem('ek_user', JSON.stringify(j.user)); } catch { /* */ } location.href = j.hasKingdom ? 'kingdom.html' : 'create-kingdom.html'; } catch (x) { er.textContent = x.message; } });
    }
    body.querySelector('[data-gd=ir]').addEventListener('click', async () => { try { const s = await req('bater'); Pr = s.provacao; mostra(s.pergunta, 0); } catch (e) { body.innerHTML = `<p class="gd-erro">${esc(e.message)}</p>`; } });
  }

  /* ---------------- o dragão ---------------- */
  const DRAGAO = `<g class="rc-dragao" transform="translate(440 318) scale(1.3)">
    <path class="rc-cauda" d="M118 40 Q160 46 168 22 Q174 6 160 2 Q170 18 150 28 Q128 36 108 30Z" fill="#1d5a4a"/>
    <path class="rc-cauda-ponta" d="M158 0 L172 -8 L166 8Z" fill="#2f8a6f"/>
    <g class="rc-corpo"><ellipse cx="70" cy="32" rx="58" ry="20" fill="#226b57"/><ellipse cx="70" cy="40" rx="50" ry="10" fill="#d9c27a" opacity=".85"/>
      <path d="M40 18 Q66 -16 104 14 Q86 6 74 20 Q60 4 40 18Z" fill="#17483b"/><path d="M48 14 L56 2 M64 10 L72 -2 M82 10 L90 0" stroke="#2f8a6f" stroke-width="3" stroke-linecap="round"/></g>
    <g class="rc-asa"><path d="M70 20 Q96 -30 128 -8 Q104 -6 96 16Z" fill="#2f8a6f" opacity=".92"/></g>
    <path d="M26 44 Q16 48 6 46 L2 50 L30 50Z" fill="#1d5a4a"/><path d="M96 46 L122 46 L126 50 L92 50Z" fill="#1d5a4a"/>
    <g class="rc-cabeca"><path d="M14 30 Q-6 28 -30 34 Q-40 38 -34 44 Q-14 48 18 44Z" fill="#2a7a63"/><path d="M-4 26 L-12 14 L0 24Z M6 26 L2 12 L12 25Z" fill="#d9c27a"/>
      <ellipse class="rc-olho" cx="-6" cy="34" rx="3.2" ry=".7" fill="#0b1a14"/><circle class="rc-narina" cx="-31" cy="38" r="1.3" fill="#0b1a14"/></g>
    <g class="rc-fumaca"><circle cx="-36" cy="34" r="3" fill="#cfd8e0"/><circle cx="-38" cy="28" r="4" fill="#cfd8e0"/><circle cx="-41" cy="21" r="5" fill="#cfd8e0"/></g>
    <g class="rc-fogo"><path d="M-36 38 Q-70 26 -92 40 Q-70 46 -92 54 Q-66 54 -36 42Z" fill="#ff9b2f"/><path d="M-36 39 Q-60 34 -74 41 Q-60 45 -36 41Z" fill="#ffe27f"/></g>
    <text class="rc-zzz" x="-20" y="10" fill="#cfe4ff" font-size="14" font-family="serif">z</text><text class="rc-zzz z2" x="-12" y="-2" fill="#cfe4ff" font-size="11" font-family="serif">z</text>
    <rect x="-44" y="0" width="216" height="56" fill="transparent" class="rc-alvo-dragao"/>
  </g>`;

  /* ---------------- montagem sobre a cena do castelo ---------------- */
  let dragCliques = 0, tochas = new Set(), bandeiras = new Set(), lua = [], voou = false;
  function montar() {
    const svg = document.querySelector('.scene svg.castle'); if (!svg || svg.dataset.rc) return !!svg; svg.dataset.rc = '1';
    svg.insertAdjacentHTML('beforeend', DRAGAO);
    const porta = [...svg.querySelectorAll('path')].find((p) => /^M350 400/.test(p.getAttribute('d') || '')); if (porta) porta.classList.add('rc-porta');
    svg.querySelectorAll('.win').forEach((w, i) => { w.classList.add('rc-win'); w.dataset.j = i; });
    svg.querySelectorAll('.flag').forEach((f, i) => { f.classList.add('rc-flag'); f.dataset.f = i; });
    document.querySelectorAll('.scene .torch').forEach((t, i) => { t.classList.add('rc-tocha'); t.dataset.t = i; });
    const m = document.querySelector('.scene .moon'); if (m) m.classList.add('rc-lua');
    estrela(); return true;
  }
  function estrela() { if (calm()) return; setTimeout(function cai() { const s = document.createElement('button'); s.type = 'button'; s.className = 'rc-estrela'; s.setAttribute('aria-label', 'Estrela cadente'); s.textContent = '🌠'; s.style.top = (6 + Math.random() * 22) + 'vh'; document.body.appendChild(s); s.addEventListener('click', () => { s.remove(); achou('estrela_cadente'); }); setTimeout(() => s.remove(), 4200); setTimeout(cai, 26000 + Math.random() * 20000); }, 9000); }

  function dragaoVoa(g) {
    if (voou) return; voou = true; achou('dragao_bravo');
    toast('🐉😡 O dragão acordou de MAU humor e saiu voando… levou o botão “Já tenho um reino”!', 6000);
    g.classList.add('rc-voando'); tom(90, 1.4, 'sawtooth', .08);
    // o dragão "leva" o botão de entrar; ele volta depois (não deixa ninguém preso de fora)
    const botao = document.querySelector('.landing-actions a[href="login.html"]');
    if (botao) {
      const r = botao.getBoundingClientRect(); const fly = botao.cloneNode(true); fly.className += ' rc-botao-voa'; fly.removeAttribute('href'); fly.style.left = r.left + 'px'; fly.style.top = r.top + 'px'; fly.style.width = r.width + 'px';
      document.body.appendChild(fly); botao.classList.add('rc-botao-sumiu');
      setTimeout(() => { fly.remove(); botao.classList.remove('rc-botao-sumiu'); toast('😌 O dragão se cansou e largou o botão de volta. Pode entrar.', 4000); }, 7000);
    }
    setTimeout(() => { g.classList.remove('rc-voando', 'rc-acordado', 'rc-cospe', 'rc-bravo'); dragCliques = 0; voou = false; }, 7200);
  }

  document.addEventListener('click', (e) => {
    const t = e.target; if (!t.closest) return;
    if (t.closest('.rc-porta')) { bater(); return; }
    const w = t.closest('.rc-win'); if (w) { abreQuarto(+w.dataset.j, w); return; }
    const drg = t.closest('.rc-dragao');
    if (drg && !drg.classList.contains('rc-voando')) {
      dragCliques++; drg.classList.remove('rc-mexe'); void drg.getBBox(); drg.classList.add('rc-mexe'); tom(70 + dragCliques * 8, .4, 'sawtooth', .04);
      if (dragCliques >= 3) drg.classList.add('rc-acordado');
      if (dragCliques >= 5) { drg.classList.add('rc-cospe'); tom(150, .6, 'sawtooth', .07); setTimeout(() => drg.classList.remove('rc-cospe'), 1200); if (dragCliques === 5) achou('dragao_recepcao'); }
      if (dragCliques === 6) { drg.classList.add('rc-bravo'); toast('🐲 Grrr… mais uma e ele voa!', 2500); }
      if (dragCliques >= 7) dragaoVoa(drg);
      return;
    }
    const f = t.closest('.rc-flag'); if (f) { bandeiras.add(f.dataset.f); f.classList.add('rc-tremula'); tom(440 + bandeiras.size * 110, .2, 'triangle', .05); if (bandeiras.size >= 3) achou('tres_bandeiras'); return; }
    const to = t.closest('.rc-tocha'); if (to) { to.classList.toggle('apagada'); if (to.classList.contains('apagada')) tochas.add(to.dataset.t); else tochas.delete(to.dataset.t); tom(180, .3, 'sine', .04); if (tochas.size >= 2) { document.body.classList.add('rc-escuro'); achou('tochas_apagadas'); setTimeout(() => { document.body.classList.remove('rc-escuro'); document.querySelectorAll('.rc-tocha').forEach((x) => x.classList.remove('apagada')); tochas.clear(); }, 6000); } return; }
    if (t.closest('.rc-lua')) { const n = Date.now(); lua = lua.filter((x) => n - x < 3000).concat(n); if (lua.length >= 5) { lua = []; luaZoom(); } }
  }, true);

  function luaZoom() {
    const d = document.createElement('div'); d.className = 'rc-luazoom'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'A lua de perto');
    d.innerHTML = `<div class="rc-luagrande"><svg viewBox="0 0 200 200" aria-hidden="true"><path class="rc-vulto" d="M70 150 Q74 120 92 112 L86 96 Q84 84 96 80 L92 70 L118 66 L112 80 Q122 86 118 98 L112 112 Q132 120 134 150 L120 150 L116 132 L108 150 L94 150 L90 132 L84 150Z M118 66 L142 40 L130 70Z" fill="#141826"/><circle cx="148" cy="38" r="5" fill="#141826"/></svg></div><p>Na lua cheia, o vulto de um ladrão de chapéu pontudo… e um corvo. <b>Ele já esteve aqui antes.</b></p><button type="button">Fechar</button>`;
    document.body.appendChild(d); d.querySelector('button').addEventListener('click', () => d.remove()); pista('lua'); achou('lua_cheia');
  }

  let tries = 0; const iv = setInterval(() => { if (montar() || ++tries > 40) clearInterval(iv); }, 250);
  window.KotRecepcao = { OVOS, achou, abreQuarto, QUARTOS };
})();
