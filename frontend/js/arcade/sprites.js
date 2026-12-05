// js/arcade/sprites.js — Fase 3 (Etapa 148): ARTE 2D ANIMADA ORIGINAL para os minigames.
// Personagens desenhados à mão no canvas (vetor), com animação de verdade por quadro (t = tiques, 60/s):
// pernas que andam, asas que batem, galope, respiração. Tudo original — nada copiado de jogos existentes.
// Cada função desenha centrado em (x, y). Não depende de nenhum outro módulo.
(function () {
  'use strict';
  const TAU = Math.PI * 2;
  const shadow = (cx, x, y, rx, a) => { cx.fillStyle = 'rgba(0,0,0,' + (a || 0.26) + ')'; cx.beginPath(); cx.ellipse(x, y, rx, rx * 0.32, 0, 0, TAU); cx.fill(); };

  // ---- Elfa Arqueira "Vânia" (muralha): capuz verde, arco à frente, pernas que andam, braço que puxa ao atirar.
  function archer(cx, x, y, face, t, o) {
    o = o || {}; const ang = (face || 0) * Math.PI / 16, dirx = Math.cos(ang); const flip = dirx < -0.01 ? -1 : 1;
    const ph = Math.sin(t * 0.35) * (o.move ? 1 : 0.3), pull = o.shoot ? 3 : 0;
    cx.save(); cx.translate(x, y + 1); shadow(cx, 0, 13, 10);
    cx.save(); cx.scale(flip, 1);
    cx.fillStyle = '#4a3326'; cx.fillRect(-5, 6 + Math.max(0, ph * 2), 4, 7); cx.fillRect(1, 6 + Math.max(0, -ph * 2), 4, 7); // botas
    cx.fillStyle = '#2f9050'; cx.beginPath(); cx.moveTo(-6, -6); cx.lineTo(6, -6); cx.lineTo(8, 8); cx.lineTo(-8, 8); cx.closePath(); cx.fill(); // túnica
    cx.fillStyle = 'rgba(0,0,0,.14)'; cx.fillRect(-1, -6, 2, 14); cx.fillStyle = '#8a5a2a'; cx.fillRect(-8, 4, 16, 2.6); // cinto
    cx.fillStyle = '#f0c49a'; cx.beginPath(); cx.arc(1, -11, 5.4, 0, TAU); cx.fill(); // rosto
    cx.fillStyle = '#1f6a38'; cx.beginPath(); cx.arc(0, -12, 6.6, Math.PI * 0.82, Math.PI * 2.18); cx.fill(); cx.fillRect(-6.6, -13.5, 11, 4); // capuz
    cx.fillStyle = '#243'; cx.fillRect(3, -12, 1.7, 2.2); // olho
    cx.strokeStyle = '#7a4a22'; cx.lineWidth = 2.2; cx.beginPath(); cx.arc(9, -4, 8.5, -1.15, 1.15); cx.stroke(); // arco
    cx.strokeStyle = 'rgba(255,255,255,.8)'; cx.lineWidth = 1; cx.beginPath(); const bx = 9, by = -4, r = 8.5; cx.moveTo(bx + Math.cos(-1.15) * r, by + Math.sin(-1.15) * r); cx.lineTo(bx - pull, by); cx.lineTo(bx + Math.cos(1.15) * r, by + Math.sin(1.15) * r); cx.stroke(); // corda
    cx.strokeStyle = '#f0c49a'; cx.lineWidth = 2.4; cx.beginPath(); cx.moveTo(0, -4); cx.lineTo(bx - pull, by); cx.stroke(); // braço
    if (o.shoot) { cx.strokeStyle = '#d8d0b0'; cx.lineWidth = 1.4; cx.beginPath(); cx.moveTo(bx - pull, by); cx.lineTo(bx + r + 4, by); cx.stroke(); }
    cx.restore(); cx.restore();
  }

  // ---- Dragãozinho "Brasa" (corvos): corpo alaranjado, asas que batem, cauda ondulando, baforada ao atirar.
  function dragon(cx, x, y, t, o) {
    o = o || {}; const flap = Math.sin(t * 0.5), bob = Math.sin(t * 0.25) * 1.2;
    cx.save(); cx.translate(x, y + bob); shadow(cx, 0, 16 - bob, 13);
    cx.strokeStyle = '#b3402a'; cx.lineWidth = 5; cx.lineCap = 'round'; cx.beginPath(); cx.moveTo(-6, 2); cx.quadraticCurveTo(-18, 2 + flap * 3, -21, -6); cx.stroke(); // cauda
    cx.fillStyle = '#b3402a'; cx.beginPath(); cx.moveTo(-21, -6); cx.lineTo(-26, -10); cx.lineTo(-24, -2); cx.closePath(); cx.fill(); // ponta da cauda
    cx.save(); cx.translate(-2, -4); cx.rotate(-0.5 - flap * 0.55); cx.fillStyle = '#c2472e'; cx.beginPath(); cx.moveTo(0, 0); cx.lineTo(-15, -11); cx.lineTo(-17, -1); cx.lineTo(-12, 3); cx.closePath(); cx.fill(); cx.restore(); // asa
    cx.fillStyle = '#ea5f3a'; cx.beginPath(); cx.ellipse(0, 0, 12, 9, 0, 0, TAU); cx.fill(); // corpo
    cx.fillStyle = '#f6c866'; cx.beginPath(); cx.ellipse(1, 3, 8, 5, 0, 0, TAU); cx.fill(); // barriga
    cx.fillStyle = '#ea5f3a'; cx.beginPath(); cx.arc(11, -3, 7, 0, TAU); cx.fill(); cx.fillRect(13, -4, 7, 5); // cabeça+focinho
    cx.fillStyle = '#f6e0a0'; cx.beginPath(); cx.moveTo(7, -9); cx.lineTo(9, -15); cx.lineTo(12, -9); cx.closePath(); cx.fill(); // chifre
    cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(12, -5, 2.1, 0, TAU); cx.fill(); cx.fillStyle = '#201'; cx.beginPath(); cx.arc(12.8, -5, 1.1, 0, TAU); cx.fill(); // olho
    if (o.shoot) { cx.fillStyle = 'rgba(255,170,40,.92)'; cx.beginPath(); cx.moveTo(20, -1); cx.lineTo(32, -5); cx.lineTo(35, 0); cx.lineTo(32, 5); cx.closePath(); cx.fill(); cx.fillStyle = 'rgba(255,240,150,.9)'; cx.beginPath(); cx.moveTo(20, -1); cx.lineTo(28, -2); cx.lineTo(29, 1); cx.lineTo(28, 3); cx.closePath(); cx.fill(); }
    cx.restore();
  }

  // ---- Corcel "Trovão" com cavaleiro (corrida): galope de 4 patas, crina e cauda ao vento, capa do montador.
  function steed(cx, x, y, t, o) {
    o = o || {}; const g = t * 0.6, boost = o.boost ? 1.6 : 1;
    cx.save(); cx.translate(x, y); shadow(cx, 0, 15, 16);
    cx.strokeStyle = '#4a2e1a'; cx.lineWidth = 3.2; cx.lineCap = 'round';
    const leg = (lx, k) => { const s = Math.sin(g + k) * 4 * boost; cx.beginPath(); cx.moveTo(lx, 4); cx.lineTo(lx + s, 13); cx.stroke(); };
    leg(-9, 0); leg(-5, 2.1); leg(6, 4.2); leg(10, 1.0);
    cx.fillStyle = '#8a5230'; cx.beginPath(); cx.ellipse(0, 0, 15, 8, 0, 0, TAU); cx.fill(); // corpo
    cx.fillStyle = 'rgba(0,0,0,.12)'; cx.beginPath(); cx.ellipse(0, 3, 13, 4, 0, 0, TAU); cx.fill();
    cx.save(); cx.translate(11, -2); cx.rotate(-0.5); cx.fillStyle = '#8a5230'; cx.fillRect(-2.5, -12, 7, 14); cx.restore(); // pescoço
    cx.fillStyle = '#8a5230'; cx.beginPath(); cx.ellipse(17, -12, 5.5, 4, -0.5, 0, TAU); cx.fill(); cx.fillStyle = '#5a3418'; cx.fillRect(18, -12, 4, 2); // cabeça
    cx.fillStyle = '#3a2412'; cx.fillRect(6, -11, 3.2, 11); const tw = Math.sin(g) * 3; cx.strokeStyle = '#3a2412'; cx.lineWidth = 4.5; cx.beginPath(); cx.moveTo(-14, -2); cx.quadraticCurveTo(-23, 2 + tw, -21, 11); cx.stroke(); // crina+cauda
    cx.fillStyle = '#b23030'; cx.beginPath(); cx.moveTo(-6, -8); cx.lineTo(-13, 0 + tw * 0.5); cx.lineTo(-3, -2); cx.closePath(); cx.fill(); // capa do cavaleiro
    cx.fillStyle = '#2a5aa8'; cx.beginPath(); cx.ellipse(-1, -9, 5, 6, 0, 0, TAU); cx.fill(); // tronco cavaleiro
    cx.fillStyle = '#f0c49a'; cx.beginPath(); cx.arc(-1, -16, 3.6, 0, TAU); cx.fill(); cx.fillStyle = '#c33'; cx.fillRect(-4.5, -19.5, 7, 2.4); // cabeça+elmo
    cx.restore();
  }

  // ---- Fantasma "Névoa" (cripta/furtivo opcional): corpo ondulado, olhos; modo assustado em azul.
  function ghost(cx, x, y, t, col, scared) {
    const w = Math.sin(t * 0.3) * 1.2; cx.save(); cx.translate(x, y);
    cx.fillStyle = col || (scared ? '#3a4adf' : '#d64b6a'); const r = 8;
    cx.beginPath(); cx.arc(0, -1, r, Math.PI, 0); for (let i = 0; i <= 4; i++) { const px = r - i * (r * 2 / 4); cx.lineTo(px, r + (i % 2 ? -3 : 0) + w); } cx.closePath(); cx.fill();
    cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(-3, -2, 2.4, 0, TAU); cx.arc(3, -2, 2.4, 0, TAU); cx.fill();
    cx.fillStyle = scared ? '#fff' : '#223'; cx.beginPath(); cx.arc(-2.4, -2, 1.1, 0, TAU); cx.arc(3.6, -2, 1.1, 0, TAU); cx.fill(); cx.restore();
  }

  // ---- Guerreiro genérico "de pé" para plataformas (corpo, cabeça, pernas animadas, espada opcional).
  function warrior(cx, x, y, t, o) {
    o = o || {}; const flip = o.flip ? -1 : 1, ph = Math.sin(t * 0.4) * (o.move ? 1 : 0.25);
    cx.save(); cx.translate(x, y); shadow(cx, 0, 13, 9); cx.save(); cx.scale(flip, 1);
    cx.fillStyle = '#3a3340'; cx.fillRect(-5, 6 + Math.max(0, ph * 2), 4, 7); cx.fillRect(1, 6 + Math.max(0, -ph * 2), 4, 7); // pernas
    cx.fillStyle = o.color || '#3a6ab0'; cx.fillRect(-6, -7, 12, 14); // torso/armadura
    cx.fillStyle = 'rgba(255,255,255,.18)'; cx.fillRect(-6, -7, 12, 3);
    cx.fillStyle = '#f0c49a'; cx.beginPath(); cx.arc(0, -12, 5, 0, TAU); cx.fill(); // cabeça
    cx.fillStyle = '#c9ad5a'; cx.fillRect(-5, -16, 10, 3.5); cx.fillRect(-5, -16, 2.4, 6); // elmo
    if (o.swing !== undefined) { cx.strokeStyle = '#e8e8f0'; cx.lineWidth = 3; cx.beginPath(); cx.arc(6, -2, 14, -1.2 + o.swing, -0.1 + o.swing); cx.stroke(); } // espada em arco
    cx.restore(); cx.restore();
  }

  // ---- Ladino "Sombra" (furtivo): encapuzado furtivo, passos leves, agacha ao esgueirar; vira para o lado do movimento.
  function rogue(cx, x, y, t, o) {
    o = o || {}; const flip = o.flip ? -1 : 1, crouch = o.sneak ? 2 : 0, ph = Math.sin(t * 0.3) * (o.move ? 1.2 : 0.2);
    cx.save(); cx.translate(x, y + crouch); shadow(cx, 0, 9 - crouch, 8, 0.3);
    cx.save(); cx.scale(flip, 1);
    cx.fillStyle = '#15121f'; cx.fillRect(-4, 4 + Math.max(0, ph), 3, 5); cx.fillRect(1, 4 + Math.max(0, -ph), 3, 5); // pés
    cx.fillStyle = '#26203a'; cx.beginPath(); cx.moveTo(-5, -6); cx.lineTo(5, -6); cx.lineTo(6, 6); cx.lineTo(-6, 6); cx.closePath(); cx.fill(); // capa
    cx.fillStyle = '#3a3156'; cx.beginPath(); cx.arc(0, -8, 5.2, Math.PI * 0.75, Math.PI * 2.25); cx.fill(); cx.fillRect(-5.2, -9, 9, 4); // capuz
    cx.fillStyle = '#e6c27a'; cx.fillRect(2, -9, 3, 1.8); // olhos brilhando na sombra
    cx.fillStyle = '#8a1f2a'; cx.fillRect(-6, 1, 12, 1.6); // faixa vermelha
    cx.restore(); cx.restore();
  }

  // ---- Mago "Vela" (cripta): herói redondo com chapéu de mago e boca que "come" na direção do movimento (estilo labirinto, original).
  function mage(cx, x, y, t, dir) {
    const chomp = (Math.abs(Math.sin(t * 0.35)) * 0.5 + 0.06) * Math.PI; const a = ((dir || 0) % 4) * Math.PI / 2; // 0 dir,1 baixo,2 esq,3 cima
    cx.save(); cx.translate(x, y); cx.rotate(a);
    cx.fillStyle = '#ffd24a'; cx.beginPath(); cx.moveTo(0, 0); cx.arc(0, 0, 8, chomp, TAU - chomp); cx.closePath(); cx.fill(); // corpo com boca
    cx.strokeStyle = '#c9971a'; cx.lineWidth = 1; cx.stroke();
    cx.rotate(-a); cx.fillStyle = '#4a3aa8'; cx.beginPath(); cx.moveTo(-5, -5); cx.lineTo(0, -15); cx.lineTo(5, -5); cx.closePath(); cx.fill(); // chapéu
    cx.fillStyle = '#ffe9a0'; cx.beginPath(); cx.arc(0, -13, 1.6, 0, TAU); cx.fill(); // estrela na ponta
    cx.fillStyle = '#6a4ad8'; cx.fillRect(-5.5, -6, 11, 2.4); // aba
    cx.restore();
  }

  // ---- Gosma saltitante (masmorra): bloco de geleia que espreme e pisca; cor configurável.
  function slime(cx, x, y, t, col) {
    const sq = Math.sin(t * 0.3) * 0.18; cx.save(); cx.translate(x, y); shadow(cx, 0, 8, 9, 0.28);
    cx.fillStyle = col || '#4fc06a'; cx.beginPath(); cx.ellipse(0, 2 - sq * 4, 9 * (1 + sq), 8 * (1 - sq), 0, Math.PI, 0); cx.lineTo(9 * (1 + sq), 8); cx.lineTo(-9 * (1 + sq), 8); cx.closePath(); cx.fill();
    cx.fillStyle = 'rgba(255,255,255,.4)'; cx.beginPath(); cx.ellipse(-3, -2, 2.5, 1.6, -0.4, 0, TAU); cx.fill(); // brilho
    cx.fillStyle = '#143'; cx.beginPath(); cx.arc(-3, 2, 1.4, 0, TAU); cx.arc(3, 2, 1.4, 0, TAU); cx.fill(); // olhos
    cx.restore();
  }
  // ---- Morcego (masmorra/corvos): asas que batem rápido, corpo escuro, olhinhos.
  function bat(cx, x, y, t, col) {
    const f = Math.sin(t * 0.8); cx.save(); cx.translate(x, y);
    cx.fillStyle = col || '#5a3a6a';
    cx.beginPath(); cx.moveTo(0, 0); cx.quadraticCurveTo(-7, -6 - f * 4, -13, -2 + f * 3); cx.quadraticCurveTo(-8, 0, -4, 2); cx.closePath(); cx.fill();
    cx.beginPath(); cx.moveTo(0, 0); cx.quadraticCurveTo(7, -6 - f * 4, 13, -2 + f * 3); cx.quadraticCurveTo(8, 0, 4, 2); cx.closePath(); cx.fill();
    cx.beginPath(); cx.arc(0, 0, 4, 0, TAU); cx.fill();
    cx.fillStyle = '#ffd24a'; cx.beginPath(); cx.arc(-1.5, -0.5, 1, 0, TAU); cx.arc(1.5, -0.5, 1, 0, TAU); cx.fill();
    cx.fillStyle = col || '#5a3a6a'; cx.beginPath(); cx.moveTo(-3, -4); cx.lineTo(-1.5, -7); cx.lineTo(0, -4); cx.lineTo(1.5, -7); cx.lineTo(3, -4); cx.closePath(); cx.fill(); // orelhas
    cx.restore();
  }
  // ---- Platéia (arena/becos): silhuetas de cabeças que balançam, para encher a arquibancada.
  function crowd(cx, x, y, t, n, w) {
    cx.save(); cx.fillStyle = 'rgba(0,0,0,.42)';
    for (let i = 0; i < n; i++) { const cxp = x + i * (w / n), bob = Math.sin(t * 0.12 + i * 1.7) * 2; cx.beginPath(); cx.arc(cxp, y + bob, 5.5, 0, TAU); cx.fill(); cx.fillRect(cxp - 5, y + bob, 10, 9); }
    cx.fillStyle = 'rgba(255,255,255,.08)'; for (let i = 0; i < n; i += 3) { const cxp = x + i * (w / n); cx.fillRect(cxp - 4, y - 2, 3, 3); } cx.restore();
  }

  // ============================ INIMIGOS DE CHÃO (Etapa 150) ============================
  // Um modelo único de criatura com cor e "traço" por tipo, pernas que andam, cabeça e um detalhe (orelhas, clava, tusks, elmo…).
  const CRE = {
    goblin: { body: '#4f8a3a', skin: '#8fbf5a', feat: 'ears' },
    archf: { body: '#7a6a3a', skin: '#caa86a', feat: 'bow' },
    brute: { body: '#a85a30', skin: '#d8a060', feat: 'club', big: 1.3 },
    bomb: { body: '#2a2a2a', skin: '#555', feat: 'fuse' },
    troll: { body: '#3f6f3f', skin: '#6a9a5a', feat: 'tusks', big: 1.55 },
    sold: { body: '#b23a3a', skin: '#e8c49a', feat: 'sword' },
    run: { body: '#c2932a', skin: '#e8c49a', feat: 'dagger' },
    tankg: { body: '#5a5a66', skin: '#caa', feat: 'shield', big: 1.2 },
    skel: { body: '#e6e6ea', skin: '#f2f2f6', feat: 'bones' },
  };
  function creature(cx, kind, x, y, t, sc) {
    const c = CRE[kind] || CRE.goblin; sc = (sc || 1) * (c.big || 1); const ph = Math.sin(t * 0.3 + x) * 1.3;
    cx.save(); cx.translate(x, y); cx.scale(sc, sc); shadow(cx, 0, 9, 8);
    if (kind === 'bomb') { cx.fillStyle = c.body; cx.beginPath(); cx.arc(0, 2, 8, 0, TAU); cx.fill(); cx.fillStyle = 'rgba(255,255,255,.18)'; cx.beginPath(); cx.arc(-3, -1, 2.4, 0, TAU); cx.fill(); cx.strokeStyle = '#8a6a3a'; cx.lineWidth = 1.4; cx.beginPath(); cx.moveTo(0, -6); cx.quadraticCurveTo(4, -11, 2, -13); cx.stroke(); const sp = (t >> 2) % 2; cx.fillStyle = sp ? '#ffd24a' : '#ff6a2a'; cx.beginPath(); cx.arc(2, -13, 2 + (sp ? 0.6 : 0), 0, TAU); cx.fill(); cx.restore(); return; }
    // pernas
    cx.fillStyle = '#2b2b2b'; cx.fillRect(-4, 5 + Math.max(0, ph), 3, 5); cx.fillRect(1, 5 + Math.max(0, -ph), 3, 5);
    // corpo
    cx.fillStyle = c.body; cx.fillRect(-5, -6, 10, 12);
    if (kind === 'tankg') { cx.fillStyle = 'rgba(255,255,255,.18)'; cx.fillRect(-5, -6, 10, 3); cx.fillRect(-5, 0, 10, 2); }
    if (kind === 'skel') { cx.fillStyle = 'rgba(0,0,0,.25)'; for (let r = -4; r < 6; r += 3) cx.fillRect(-5, r, 10, 1.4); }
    // cabeça
    cx.fillStyle = c.skin; cx.beginPath(); cx.arc(0, -10, 4.6, 0, TAU); cx.fill();
    if (kind === 'skel') { cx.fillStyle = '#333'; cx.fillRect(-2.3, -11, 1.6, 2); cx.fillRect(0.7, -11, 1.6, 2); } else { cx.fillStyle = '#201'; cx.fillRect(0.4, -11, 1.6, 1.8); }
    // traço do tipo
    if (c.feat === 'ears') { cx.fillStyle = c.skin; cx.beginPath(); cx.moveTo(-4, -11); cx.lineTo(-9, -13); cx.lineTo(-4, -8); cx.fill(); cx.beginPath(); cx.moveTo(4, -11); cx.lineTo(9, -13); cx.lineTo(4, -8); cx.fill(); }
    else if (c.feat === 'tusks') { cx.fillStyle = '#f4efd0'; cx.beginPath(); cx.moveTo(-2, -8); cx.lineTo(-3, -5); cx.lineTo(-1, -8); cx.fill(); cx.beginPath(); cx.moveTo(2, -8); cx.lineTo(3, -5); cx.lineTo(1, -8); cx.fill(); }
    else if (c.feat === 'club') { cx.strokeStyle = '#6a4a2a'; cx.lineWidth = 2.4; cx.beginPath(); cx.moveTo(4, -2); cx.lineTo(10, -8); cx.stroke(); cx.fillStyle = '#6a4a2a'; cx.beginPath(); cx.arc(11, -9, 3.2, 0, TAU); cx.fill(); }
    else if (c.feat === 'sword') { cx.strokeStyle = '#dfe3ea'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(5, -2); cx.lineTo(12, -10); cx.stroke(); cx.fillStyle = '#c9a24a'; cx.fillRect(4, -3, 3, 2); cx.fillStyle = '#d8d8e0'; cx.fillRect(-6, -7, 12, 2); }
    else if (c.feat === 'dagger') { cx.strokeStyle = '#dfe3ea'; cx.lineWidth = 1.6; cx.beginPath(); cx.moveTo(4, 0); cx.lineTo(9, -4); cx.stroke(); }
    else if (c.feat === 'bow') { cx.strokeStyle = '#6a4a2a'; cx.lineWidth = 1.6; cx.beginPath(); cx.arc(7, -2, 6, -1, 1); cx.stroke(); cx.strokeStyle = 'rgba(255,255,255,.6)'; cx.lineWidth = .8; cx.beginPath(); cx.moveTo(7 + Math.cos(-1) * 6, -2 + Math.sin(-1) * 6); cx.lineTo(7 + Math.cos(1) * 6, -2 + Math.sin(1) * 6); cx.stroke(); }
    else if (c.feat === 'shield') { cx.fillStyle = '#8a8a96'; cx.beginPath(); cx.moveTo(-8, -6); cx.lineTo(-5, -6); cx.lineTo(-5, 4); cx.lineTo(-6.5, 6); cx.lineTo(-8, 4); cx.closePath(); cx.fill(); cx.strokeStyle = '#c9a24a'; cx.lineWidth = 1; cx.stroke(); }
    else if (c.feat === 'bones') { cx.strokeStyle = '#e6e6ea'; cx.lineWidth = 1.4; cx.beginPath(); cx.moveTo(5, -2); cx.lineTo(10, -6); cx.stroke(); }
    cx.restore();
  }

  // ============================ VOADORES (corvos) ============================
  function flyer(cx, kind, x, y, t, sc) {
    sc = sc || 1; const f = Math.sin(t * 0.6 + x); cx.save(); cx.translate(x, y); cx.scale(sc, sc);
    if (kind === 'turret') { cx.fillStyle = '#6a6a78'; cx.fillRect(-9, -4, 18, 14); cx.fillStyle = '#44444f'; for (let i = -8; i < 9; i += 4) cx.fillRect(i, -8, 3, 5); cx.fillStyle = '#222'; cx.fillRect(-2, -2, 4, 8); cx.fillStyle = '#ff6a4a'; cx.beginPath(); cx.arc(0, 2, 2, 0, TAU); cx.fill(); cx.restore(); return; }
    if (kind === 'tank') { cx.fillStyle = '#7a5a3a'; cx.beginPath(); cx.ellipse(0, 0, 13, 9, 0, 0, TAU); cx.fill(); cx.fillStyle = '#5a3f28'; cx.beginPath(); cx.arc(11, -2, 6, 0, TAU); cx.fill(); cx.fillStyle = '#f4efd0'; cx.beginPath(); cx.moveTo(15, 0); cx.lineTo(18, -2); cx.lineTo(15, -3); cx.fill(); cx.fillStyle = '#201'; cx.beginPath(); cx.arc(12, -3, 1.4, 0, TAU); cx.fill(); cx.fillStyle = '#4a3020'; for (let i = -8; i < 8; i += 4) { cx.fillRect(i, 8, 2, 4); } cx.restore(); return; }
    // aves: corpo + asas que batem
    const col = kind === 'bat' ? '#5a3a6a' : kind === 'swoop' ? '#8a6a3a' : kind === 'fighter' ? '#444' : '#333';
    cx.fillStyle = col;
    cx.beginPath(); cx.moveTo(0, 0); cx.quadraticCurveTo(-8, -7 - f * 5, -15, -2 + f * 4); cx.quadraticCurveTo(-8, 1, -4, 3); cx.closePath(); cx.fill();
    cx.beginPath(); cx.moveTo(0, 0); cx.quadraticCurveTo(8, -7 - f * 5, 15, -2 + f * 4); cx.quadraticCurveTo(8, 1, 4, 3); cx.closePath(); cx.fill();
    cx.beginPath(); cx.ellipse(0, 1, 5, 6, 0, 0, TAU); cx.fill();
    cx.fillStyle = kind === 'swoop' ? '#caa86a' : '#555'; cx.beginPath(); cx.arc(0, -4, 3.6, 0, TAU); cx.fill();
    cx.fillStyle = kind === 'fighter' ? '#ffb347' : '#ffd24a'; cx.beginPath(); cx.arc(-1.4, -4.5, 1, 0, TAU); cx.arc(1.4, -4.5, 1, 0, TAU); cx.fill();
    cx.fillStyle = '#e8a24a'; cx.beginPath(); cx.moveTo(0, -3); cx.lineTo(0, -1); cx.lineTo(2, -2); cx.fill(); // bico
    cx.restore();
  }

  // ============================ CHEFES (corvos / masmorra) ============================
  function boss(cx, kind, x, y, t, sc) {
    sc = sc || 1; cx.save(); cx.translate(x, y); cx.scale(sc, sc); const br = Math.sin(t * 0.15) * 2;
    if (kind === 'arvore') { cx.fillStyle = '#5a3a22'; cx.fillRect(-7, 4, 14, 20); cx.fillStyle = '#3f7a35'; cx.beginPath(); cx.arc(0, -6, 20, 0, TAU); cx.arc(-15, 2, 13, 0, TAU); cx.arc(15, 2, 13, 0, TAU); cx.fill(); cx.fillStyle = '#2f5f28'; cx.beginPath(); cx.arc(-6, -2, 6, 0, TAU); cx.arc(8, -8, 7, 0, TAU); cx.fill(); cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(-6, 6, 3, 0, TAU); cx.arc(6, 6, 3, 0, TAU); cx.fill(); cx.fillStyle = '#201'; cx.beginPath(); cx.arc(-5, 6, 1.4, 0, TAU); cx.arc(7, 6, 1.4, 0, TAU); cx.fill(); cx.restore(); return; }
    if (kind === 'golem') { cx.fillStyle = '#6a6a72'; cx.fillRect(-16, -14 + br, 32, 30); cx.fillStyle = '#55555c'; cx.fillRect(-22, -8 + br, 8, 16); cx.fillRect(14, -8 + br, 8, 16); cx.fillStyle = '#44444a'; cx.fillRect(-16, -14 + br, 32, 4); for (let i = -12; i < 14; i += 7) cx.fillRect(i, -4 + br, 2, 14); cx.fillStyle = '#7ad8ff'; cx.beginPath(); cx.arc(-6, -6 + br, 2.6, 0, TAU); cx.arc(6, -6 + br, 2.6, 0, TAU); cx.fill(); cx.restore(); return; }
    if (kind === 'mago') { cx.fillStyle = '#3a2a6a'; cx.beginPath(); cx.moveTo(0, -24); cx.lineTo(13, 14); cx.lineTo(-13, 14); cx.closePath(); cx.fill(); cx.fillStyle = '#5a3aa8'; cx.beginPath(); cx.moveTo(0, -24); cx.lineTo(5, 0); cx.lineTo(-5, 0); cx.closePath(); cx.fill(); cx.fillStyle = '#1a1030'; cx.beginPath(); cx.arc(0, 2, 7, 0, TAU); cx.fill(); cx.fillStyle = '#ff5a6a'; cx.beginPath(); cx.arc(-2.5, 1, 1.6, 0, TAU); cx.arc(2.5, 1, 1.6, 0, TAU); cx.fill(); cx.fillStyle = '#ffd24a'; cx.beginPath(); cx.arc(0, -24, 2.4, 0, TAU); cx.fill(); cx.restore(); return; }
    if (kind === 'dragao') { dragon(cx, 0, 0, t, { shoot: (t >> 4) % 3 === 0 }); cx.restore(); return; }
    // corvo (raven) chefe
    const f = Math.sin(t * 0.5) * 6; cx.fillStyle = '#20202a';
    cx.beginPath(); cx.moveTo(0, 0); cx.quadraticCurveTo(-14, -10 - f, -26, 0 + f); cx.quadraticCurveTo(-12, 4, -6, 6); cx.closePath(); cx.fill();
    cx.beginPath(); cx.moveTo(0, 0); cx.quadraticCurveTo(14, -10 - f, 26, 0 + f); cx.quadraticCurveTo(12, 4, 6, 6); cx.closePath(); cx.fill();
    cx.beginPath(); cx.ellipse(0, 2, 9, 11, 0, 0, TAU); cx.fill(); cx.beginPath(); cx.arc(0, -8, 6, 0, TAU); cx.fill();
    cx.fillStyle = '#ff3a4a'; cx.beginPath(); cx.arc(-2.4, -9, 1.6, 0, TAU); cx.arc(2.4, -9, 1.6, 0, TAU); cx.fill();
    cx.fillStyle = '#e8a24a'; cx.beginPath(); cx.moveTo(0, -7); cx.lineTo(0, -3); cx.lineTo(4, -5); cx.fill(); cx.restore();
  }

  // ============================ GUARDA (furtivo) ============================
  function guard(cx, kind, x, y, t) {
    cx.save(); cx.translate(x, y);
    if (kind === 'sentry') { cx.fillStyle = '#4a4a56'; cx.fillRect(-6, -4, 12, 14); cx.fillStyle = '#33333c'; cx.fillRect(-7, -8, 14, 5); cx.fillStyle = '#ff5a4a'; const b = (t >> 3) % 2; cx.globalAlpha = b ? 1 : .4; cx.beginPath(); cx.arc(0, -1, 2.4, 0, TAU); cx.fill(); cx.globalAlpha = 1; cx.restore(); return; }
    shadow(cx, 0, 8, 7); const ph = Math.sin(t * 0.25 + x) * 1.2;
    cx.fillStyle = '#2b2b33'; cx.fillRect(-4, 4 + Math.max(0, ph), 3, 5); cx.fillRect(1, 4 + Math.max(0, -ph), 3, 5);
    cx.fillStyle = '#3a5a9a'; cx.fillRect(-5, -6, 10, 11); cx.fillStyle = '#2a4478'; cx.fillRect(-5, -6, 10, 3);
    cx.fillStyle = '#e8c49a'; cx.beginPath(); cx.arc(0, -10, 4.4, 0, TAU); cx.fill();
    cx.fillStyle = '#8a8a96'; cx.beginPath(); cx.arc(0, -11.5, 4.8, Math.PI, 0); cx.fill();
    cx.strokeStyle = '#c9b27a'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(5, -4); cx.lineTo(10, -12); cx.stroke(); // lança
    cx.restore();
  }

  // ============================ ÍCONES / PROPS / HUD (desenho vetorial, sem emoji) ============================
  function icon(cx, name, x, y, s, t) {
    s = s || 14; const k = s / 14; cx.save(); cx.translate(x, y); cx.scale(k, k); t = t || 0;
    switch (name) {
      case 'heart': cx.fillStyle = '#e0455f'; heartPath(cx); cx.fill(); cx.fillStyle = 'rgba(255,255,255,.4)'; cx.beginPath(); cx.arc(-2.4, -2, 1.4, 0, TAU); cx.fill(); break;
      case 'heartEmpty': cx.strokeStyle = 'rgba(255,255,255,.4)'; cx.lineWidth = 1.4; heartPath(cx); cx.stroke(); break;
      case 'coin': cx.fillStyle = '#f0c23a'; cx.beginPath(); cx.arc(0, 0, 6, 0, TAU); cx.fill(); cx.strokeStyle = '#c99a1a'; cx.lineWidth = 1.2; cx.stroke(); cx.fillStyle = '#c99a1a'; cx.font = 'bold 8px serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText('$', 0, 0.5); break;
      case 'gem': cx.fillStyle = '#4ad0e0'; cx.beginPath(); cx.moveTo(0, -6); cx.lineTo(6, -1); cx.lineTo(0, 7); cx.lineTo(-6, -1); cx.closePath(); cx.fill(); cx.fillStyle = 'rgba(255,255,255,.5)'; cx.beginPath(); cx.moveTo(0, -6); cx.lineTo(3, -1); cx.lineTo(0, 1); cx.lineTo(-3, -1); cx.closePath(); cx.fill(); break;
      case 'bomb': cx.fillStyle = '#2a2a2a'; cx.beginPath(); cx.arc(0, 1, 5.5, 0, TAU); cx.fill(); cx.strokeStyle = '#8a6a3a'; cx.lineWidth = 1.2; cx.beginPath(); cx.moveTo(1, -4); cx.quadraticCurveTo(4, -8, 2, -9); cx.stroke(); cx.fillStyle = (t >> 2) % 2 ? '#ffd24a' : '#ff6a2a'; cx.beginPath(); cx.arc(2, -9, 1.6, 0, TAU); cx.fill(); break;
      case 'bolt': cx.fillStyle = '#ffd24a'; cx.beginPath(); cx.moveTo(2, -7); cx.lineTo(-3, 1); cx.lineTo(0, 1); cx.lineTo(-2, 7); cx.lineTo(4, -2); cx.lineTo(1, -2); cx.closePath(); cx.fill(); break;
      case 'trident': cx.strokeStyle = '#8fe0ff'; cx.lineWidth = 1.6; cx.beginPath(); cx.moveTo(0, 7); cx.lineTo(0, -3); cx.moveTo(-4, -6); cx.lineTo(-4, -1); cx.moveTo(4, -6); cx.lineTo(4, -1); cx.moveTo(-4, -4); cx.lineTo(4, -4); cx.stroke(); cx.beginPath(); cx.moveTo(0, -7); cx.lineTo(-2, -4); cx.lineTo(2, -4); cx.closePath(); cx.fillStyle = '#8fe0ff'; cx.fill(); break;
      case 'shield': cx.fillStyle = '#5aa0e0'; cx.beginPath(); cx.moveTo(0, -7); cx.lineTo(6, -4); cx.lineTo(6, 2); cx.lineTo(0, 7); cx.lineTo(-6, 2); cx.lineTo(-6, -4); cx.closePath(); cx.fill(); cx.strokeStyle = '#fff'; cx.lineWidth = 1; cx.stroke(); break;
      case 'bone': cx.strokeStyle = '#eceae0'; cx.lineWidth = 2.6; cx.lineCap = 'round'; cx.beginPath(); cx.moveTo(-4, -3); cx.lineTo(4, 3); cx.stroke(); cx.fillStyle = '#eceae0'; [[-4, -3], [4, 3]].forEach(([bx, by]) => { cx.beginPath(); cx.arc(bx - 1, by - 1, 1.6, 0, TAU); cx.arc(bx + 1, by + 1, 1.6, 0, TAU); cx.fill(); }); break;
      case 'barrel': cx.fillStyle = '#7a4a2a'; cx.fillRect(-5, -6, 10, 12); cx.fillStyle = '#9a6a3a'; cx.fillRect(-5, -6, 10, 2); cx.fillRect(-5, 4, 10, 2); cx.strokeStyle = '#4a2f1a'; cx.lineWidth = 1; cx.strokeRect(-5, -6, 10, 12); cx.beginPath(); cx.moveTo(0, -6); cx.lineTo(0, 6); cx.stroke(); break;
      case 'palm': cx.fillStyle = '#7a5a2a'; cx.fillRect(-1.5, -2, 3, 10); cx.fillStyle = '#2f8f4a'; for (let a = 0; a < 5; a++) { const ang = -Math.PI / 2 + (a - 2) * 0.6; cx.save(); cx.translate(0, -2); cx.rotate(ang); cx.beginPath(); cx.ellipse(6, 0, 7, 2.6, 0, 0, TAU); cx.fill(); cx.restore(); } break;
      case 'torch': cx.fillStyle = '#5a4a3a'; cx.fillRect(-1.2, 0, 2.4, 7); cx.fillStyle = (t >> 2) % 2 ? '#ffd24a' : '#ff8a2a'; cx.beginPath(); cx.moveTo(0, -8); cx.quadraticCurveTo(4, -2, 0, 0); cx.quadraticCurveTo(-4, -2, 0, -8); cx.fill(); break;
      case 'candle': cx.fillStyle = '#e8e0c8'; cx.fillRect(-1.6, -2, 3.2, 7); cx.fillStyle = (t >> 2) % 2 ? '#ffd24a' : '#ffb347'; cx.beginPath(); cx.ellipse(0, -4, 1.6, 3, 0, 0, TAU); cx.fill(); break;
      case 'cherry': cx.fillStyle = '#e03a4a'; cx.beginPath(); cx.arc(-2, 3, 3.2, 0, TAU); cx.arc(3, 4, 3.2, 0, TAU); cx.fill(); cx.strokeStyle = '#3f7a35'; cx.lineWidth = 1.2; cx.beginPath(); cx.moveTo(-2, 0); cx.quadraticCurveTo(2, -6, 6, -6); cx.moveTo(3, 1); cx.quadraticCurveTo(4, -5, 6, -6); cx.stroke(); break;
      case 'meat': cx.fillStyle = '#b5673a'; cx.beginPath(); cx.ellipse(0, 0, 6, 4.4, 0.3, 0, TAU); cx.fill(); cx.strokeStyle = '#f2ead6'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(4, -3); cx.lineTo(8, -6); cx.stroke(); break;
      case 'rock': cx.fillStyle = '#8a8a8a'; cx.beginPath(); cx.moveTo(-6, 5); cx.lineTo(-4, -4); cx.lineTo(3, -6); cx.lineTo(7, 1); cx.lineTo(4, 6); cx.closePath(); cx.fill(); cx.fillStyle = 'rgba(255,255,255,.18)'; cx.beginPath(); cx.moveTo(-4, -4); cx.lineTo(3, -6); cx.lineTo(0, 0); cx.closePath(); cx.fill(); break;
      case 'crown': cx.fillStyle = '#ffd24a'; cx.beginPath(); cx.moveTo(-6, 4); cx.lineTo(-6, -2); cx.lineTo(-3, 1); cx.lineTo(0, -4); cx.lineTo(3, 1); cx.lineTo(6, -2); cx.lineTo(6, 4); cx.closePath(); cx.fill(); cx.fillStyle = '#e0455f'; cx.beginPath(); cx.arc(0, 2, 1.2, 0, TAU); cx.fill(); break;
      case 'eyes': cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(-3, 0, 3, 0, TAU); cx.arc(3, 0, 3, 0, TAU); cx.fill(); cx.fillStyle = '#3a4adf'; cx.beginPath(); cx.arc(-2, 0, 1.4, 0, TAU); cx.arc(4, 0, 1.4, 0, TAU); cx.fill(); break;
      case 'flag': cx.strokeStyle = '#cfc7b0'; cx.lineWidth = 1.4; cx.beginPath(); cx.moveTo(-3, 7); cx.lineTo(-3, -7); cx.stroke(); cx.fillStyle = '#e0455f'; cx.beginPath(); cx.moveTo(-3, -7); cx.lineTo(6, -4); cx.lineTo(-3, -1); cx.closePath(); cx.fill(); break;
      case 'flagChecker': cx.strokeStyle = '#ddd'; cx.lineWidth = 1.2; cx.beginPath(); cx.moveTo(-5, 7); cx.lineTo(-5, -7); cx.stroke(); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { cx.fillStyle = (r + c) % 2 ? '#fff' : '#222'; cx.fillRect(-5 + c * 3.4, -7 + r * 3.4, 3.4, 3.4); } break;
      case 'meteor': cx.fillStyle = '#6a4a3a'; cx.beginPath(); cx.arc(0, 0, 6, 0, TAU); cx.fill(); cx.fillStyle = '#ff8a3a'; cx.beginPath(); cx.moveTo(4, -4); cx.lineTo(14, -12); cx.lineTo(7, -1); cx.closePath(); cx.fill(); cx.fillStyle = '#ffd24a'; cx.beginPath(); cx.arc(-2, -1, 2, 0, TAU); cx.fill(); break;
      case 'fort': cx.fillStyle = '#7a7a84'; cx.fillRect(-9, -6, 18, 14); cx.fillStyle = '#5a5a64'; for (let i = -9; i < 9; i += 5) cx.fillRect(i, -10, 3, 5); cx.fillStyle = '#2a2a30'; cx.fillRect(-2, 0, 4, 8); break;
      case 'door': cx.fillStyle = '#3a2a1a'; cx.fillRect(-7, -9, 14, 18); cx.fillStyle = '#5a3f22'; cx.fillRect(-6, -8, 12, 16); cx.fillStyle = '#2a7a4a'; cx.fillRect(-6, -8, 12, 3); cx.fillStyle = '#c9a24a'; cx.beginPath(); cx.arc(3, 1, 1.2, 0, TAU); cx.fill(); break;
      case 'doorLocked': cx.fillStyle = '#2a2a33'; cx.fillRect(-7, -9, 14, 18); cx.fillStyle = '#44444f'; cx.fillRect(-6, -8, 12, 16); cx.fillStyle = '#c9a24a'; cx.fillRect(-3, -2, 6, 6); cx.strokeStyle = '#c9a24a'; cx.lineWidth = 1.4; cx.beginPath(); cx.arc(0, -2, 2.4, Math.PI, 0); cx.stroke(); break;
      case 'castle': cx.fillStyle = '#8a8a94'; cx.fillRect(-11, -4, 22, 16); for (let i = -11; i < 11; i += 5) { cx.fillRect(i, -9, 3, 6); } cx.fillStyle = '#5a4a9a'; cx.fillRect(-4, 2, 8, 10); cx.fillStyle = '#c9a24a'; cx.beginPath(); cx.moveTo(0, -9); cx.lineTo(0, -15); cx.lineTo(5, -12); cx.closePath(); cx.fill(); break;
      case 'towerBow': cx.fillStyle = '#8a5a2a'; cx.fillRect(-6, -2, 12, 12); cx.fillStyle = '#6a4420'; cx.fillRect(-7, -5, 14, 4); cx.strokeStyle = '#d8c090'; cx.lineWidth = 1.6; cx.beginPath(); cx.arc(0, 0, 5, -1, 1); cx.stroke(); break;
      case 'towerBomb': cx.fillStyle = '#555'; cx.fillRect(-6, -2, 12, 12); cx.fillStyle = '#333'; cx.beginPath(); cx.arc(0, 0, 4, 0, TAU); cx.fill(); cx.fillStyle = '#ff8a2a'; cx.beginPath(); cx.arc(2, -3, 1.4, 0, TAU); cx.fill(); break;
      case 'towerOrb': cx.fillStyle = '#5a2f8a'; cx.fillRect(-6, -2, 12, 12); cx.fillStyle = '#b87aff'; cx.beginPath(); cx.arc(0, 0, 4.6, 0, TAU); cx.fill(); cx.fillStyle = 'rgba(255,255,255,.5)'; cx.beginPath(); cx.arc(-1.4, -1.4, 1.4, 0, TAU); cx.fill(); break;
      case 'towerTarget': cx.fillStyle = '#2a6a8a'; cx.fillRect(-6, -2, 12, 12); cx.strokeStyle = '#8fe'; cx.lineWidth = 1.4; cx.beginPath(); cx.arc(0, 1, 4, 0, TAU); cx.moveTo(-6, 1); cx.lineTo(6, 1); cx.moveTo(0, -5); cx.lineTo(0, 7); cx.stroke(); break;
      case 'burst': { const p = t; cx.fillStyle = 'rgba(255,200,80,' + Math.max(0, 1 - p / 14) + ')'; cx.beginPath(); for (let a = 0; a < 8; a++) { const r = 4 + p; cx.lineTo(Math.cos(a / 8 * TAU) * (a % 2 ? r : r * 0.5), Math.sin(a / 8 * TAU) * (a % 2 ? r : r * 0.5)); } cx.closePath(); cx.fill(); cx.fillStyle = 'rgba(255,255,255,' + Math.max(0, 1 - p / 8) + ')'; cx.beginPath(); cx.arc(0, 0, 3, 0, TAU); cx.fill(); break; }
      default: break;
    }
    cx.restore();
  }
  // marcas pequenas acima de personagens (sem emoji)
  function mark(cx, kind, x, y, t) {
    cx.save(); cx.translate(x, y); cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.font = 'bold 11px system-ui, sans-serif';
    if (kind === 'angry') { cx.fillStyle = '#ff5a5a'; cx.fillText('!', 0, 0); cx.strokeStyle = '#ff5a5a'; cx.lineWidth = 1.4; cx.beginPath(); cx.moveTo(-5, -5); cx.lineTo(-2, -3); cx.moveTo(5, -5); cx.lineTo(2, -3); cx.stroke(); }
    else if (kind === 'alert') { cx.fillStyle = '#ff4a4a'; cx.fillText('!', 0, 0); }
    else if (kind === 'question') { cx.fillStyle = '#ffe08a'; cx.fillText('?', 0, 0); }
    else if (kind === 'dizzy') { cx.strokeStyle = '#ffd24a'; cx.lineWidth = 1.4; for (let a = 0; a < 2; a++) { cx.beginPath(); cx.arc((a ? 4 : -4), 0, 2.2, 0, TAU); cx.stroke(); } }
    else if (kind === 'hush') { cx.fillStyle = '#cfe'; cx.beginPath(); cx.arc(0, 0, 4, 0, TAU); cx.fill(); cx.fillStyle = '#245'; cx.fillRect(-1, -4, 2, 4); }
    else if (kind === 'hit') { cx.fillStyle = '#ffd24a'; cx.beginPath(); for (let a = 0; a < 10; a++) { const r = a % 2 ? 7 : 3; cx.lineTo(Math.cos(a / 10 * TAU) * r, Math.sin(a / 10 * TAU) * r); } cx.closePath(); cx.fill(); }
    cx.restore();
  }
  function heartPath(cx) { cx.beginPath(); cx.moveTo(0, 5); cx.bezierCurveTo(-7, -1, -5, -7, 0, -3); cx.bezierCurveTo(5, -7, 7, -1, 0, 5); cx.closePath(); }

  window.KotSprites = { archer, dragon, steed, ghost, warrior, rogue, mage, slime, bat, crowd, creature, flyer, boss, guard, icon, mark, shadow };
})();
