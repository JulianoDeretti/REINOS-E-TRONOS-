// js/diplomacia-conversa.js — Etapa 135: CONVERSA DIPLOMÁTICA. Dois personagens (o seu soberano e o do outro reino) conversam numa cena animada.
// O jogador escolhe 1 de 3 respostas prontas OU escreve o que quiser; o servidor interpreta o texto e responde conforme a relação entre os reinos.
// Acordos (paz, tratados), guerra, presentes e brigas acontecem DE VERDADE (o servidor aplica); aqui é só a cena e os controles.
(function () {
  'use strict';
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const info = (k) => `<button type="button" class="info-btn" data-info="${k}" title="O que é isso?">ⓘ</button>`;
  const reduced = () => document.documentElement.classList.contains('a11y-rm') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const sfx = (k) => { try { if (window.KOT && KOT.fun && KOT.fun.sfx) KOT.fun.sfx(k); } catch { /* sem som */ } };
  const H = (title, what, purpose, how, up, down, affects) => ({ title, what, purpose, how, up, down, affects });
  Object.assign((window.KOT_DATA = window.KOT_DATA || {}).INFO = window.KOT_DATA.INFO || {}, {
    talk: H('💬 Conversa diplomática', 'Uma conversa cara a cara entre o seu soberano e o do outro reino.', 'Fazer as pazes, firmar tratados e alianças, pedir ajuda, presentear — ou brigar — com palavras.', 'Escolha uma das 3 respostas prontas ou escreva o que quiser na aba ✍️ Escrever. O soberano responde no mesmo tom, de acordo com a relação entre os reinos.', 'Educação, elogios, desculpas e presentes melhoram o clima.', 'Insultos, ameaças e provocações pioram o clima — e podem acabar em guerra.', 'Confiança entre os reinos, tratados, guerra e paz.'),
    talk_mood: H('🌡️ Clima da conversa', 'O quanto o soberano está bem-disposto com você agora (de −100 a +100).', 'Decide se ele aceita acordos, ajuda você ou perde a paciência.', 'Começa pela relação real entre os reinos (confiança, guerra, rancor ou gratidão). Cada fala sua mexe no clima. Reinos de personalidades diferentes reagem diferente: um mercantil adora presentes, um militarista não se impressiona com ameaças.', 'Clima alto: ele aceita tratados e pode até propor algum.', 'Clima muito baixo: ele recusa tudo, encerra a audiência e, em casos extremos, declara guerra.', 'Resultado dos acordos e da relação ao fim da conversa.'),
    talk_quick: H('⚡ Respostas prontas', 'Três respostas sugeridas, com tons diferentes: gentil, prática e atrevida.', 'Conversar sem precisar pensar no que escrever.', 'Clique numa delas. As sugestões mudam a cada turno e dependem da situação (guerra, paz, desconfiança, amizade).', 'Use as gentis para melhorar o clima.', 'As atrevidas pioram o clima.', 'O clima da conversa.'),
    talk_write: H('✍️ Escrever livremente', 'Escreva qualquer mensagem (até 280 letras) ao outro soberano.', 'Falar exatamente o que você quer, do seu jeito.', 'A IA reconhece intenções em português: paz, cessar-fogo, aliança, comércio, defesa mútua, não agressão, presentes (ex.: "te dou 200 de ouro"), pedidos de ajuda, desculpas, elogios, insultos, ameaças, declaração de guerra, casamento e despedidas. Ela NÃO é um modelo de linguagem: frases muito diferentes podem ser entendidas só em parte, e ela responde citando o que você disse.', 'Mensagens claras e educadas funcionam melhor.', 'GRITAR EM CAIXA ALTA e usar "!!!" intensifica insultos e ameaças.', 'O clima da conversa e, se for o caso, acordos e guerra.'),
    talk_deal: H('📜 Acordo na mesa', 'Quando o soberano aceita uma proposta, ela aparece como um cartão com o custo.', 'Dar a você a última palavra: nada vale até você confirmar.', 'Clique em "Selar acordo" para assinar e pagar a cerimônia (o mesmo custo da aba Tratados) ou em "Agora não". Se você falar de outro assunto, a oferta continua na mesa até a conversa acabar.', 'Aceitar rende o tratado de verdade (paz, comércio, aliança...).', 'Recusar deixa o soberano um pouco chateado.', 'Tratados, guerra e paz, ouro.'),
    talk_turns: H('⏳ Paciência', 'Cada conversa tem no máximo 12 falas suas.', 'Evitar conversas infinitas e dar peso a cada fala.', 'O contador mostra quantas falas restam. Depois disso o soberano encerra a audiência.', 'Vá direto ao ponto.', 'Falas soltas gastam a paciência.', 'Duração da conversa.'),
    talk_brawl: H('💢 Briga', 'Quando a conversa azeda demais, ela termina em briga.', 'Dar consequência às palavras: não dá para insultar sem custo.', 'Na briga a confiança do reino cai e o soberano se recusa a receber você por alguns dias (10 em paz, 3 em guerra). Pode ainda declarar guerra.', 'Peça desculpas antes do clima chegar ao fundo.', 'Insistir em insultos e ameaças.', 'Confiança, rancor e disponibilidade para conversar.'),
  });

  const SKIN = ['#f1c9a5', '#e0ac82', '#c68a5e', '#9a6a45', '#6f4a30'];
  const HAIR = ['#2b1d12', '#5a3a1e', '#8a5a2b', '#cfc7b8', '#b04a1e', '#e8d6a0'];
  /** Busto de um governante (SVG): aparência vinda do reino, emoção e acessório pela personalidade. */
  function ruler(o) {
    const skin = SKIN[o.skin % 5], hair = HAIR[o.hair % 6], emo = o.emo || 'neutro', robe = o.color || '#7a5a2a', gear = o.gear || 'you';
    const darker = 'rgba(0,0,0,.28)';
    const brows = { raiva: ['M52 52 L72 58', 'M108 52 L88 58'], feliz: ['M52 55 Q62 49 72 55', 'M108 55 Q98 49 88 55'], serio: ['M52 55 L72 55', 'M108 55 L88 55'], surpreso: ['M52 47 Q62 42 72 47', 'M108 47 Q98 42 88 47'], riso: ['M52 54 Q62 49 72 54', 'M108 54 Q98 49 88 54'], neutro: ['M52 54 L72 54', 'M108 54 L88 54'] }[emo] || ['M52 54 L72 54', 'M108 54 L88 54'];
    const eyes = emo === 'feliz' || emo === 'riso' ? '<path d="M56 64 Q62 58 68 64" stroke="#2a1a10" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M92 64 Q98 58 104 64" stroke="#2a1a10" stroke-width="3" fill="none" stroke-linecap="round"/>'
      : `<ellipse cx="62" cy="64" rx="${emo === 'surpreso' ? 6.5 : 5}" ry="${emo === 'surpreso' ? 7 : emo === 'raiva' ? 3.6 : 5}" fill="#fff"/><ellipse cx="98" cy="64" rx="${emo === 'surpreso' ? 6.5 : 5}" ry="${emo === 'surpreso' ? 7 : emo === 'raiva' ? 3.6 : 5}" fill="#fff"/><circle class="pupil" cx="64" cy="64" r="2.6" fill="#2a1a10"/><circle class="pupil" cx="96" cy="64" r="2.6" fill="#2a1a10"/>`;
    const mouth = { feliz: 'M66 88 Q80 100 94 88', riso: 'M64 86 Q80 106 96 86 Z', raiva: 'M66 94 Q80 84 94 94', serio: 'M68 91 L92 91', surpreso: 'M74 88 Q80 100 86 88 Q80 82 74 88 Z', neutro: 'M68 90 Q80 94 92 90' }[emo] || 'M68 90 Q80 94 92 90';
    const mouthFill = emo === 'riso' || emo === 'surpreso' ? '#6b1f1f' : 'none';
    const hairBack = o.hair % 3 === 0 ? '' : `<path d="M44 60 Q42 108 54 122 L48 70 Z M116 60 Q118 108 106 122 L112 70 Z" fill="${hair}"/>`;
    const hairTop = o.hair % 6 === 5 ? '' : `<path d="M47 56 Q50 30 80 28 Q110 30 113 56 Q104 42 80 42 Q56 42 47 56 Z" fill="${hair}"/>`;
    const beard = [null, `<path d="M52 82 Q80 118 108 82 Q104 100 80 108 Q56 100 52 82 Z" fill="${hair}"/>`, `<path d="M50 80 Q80 150 110 80 Q108 112 80 126 Q52 112 50 80 Z" fill="${hair}"/>`, `<path d="M54 84 Q80 112 106 84 Q100 124 94 136 L88 112 L80 138 L72 112 L66 136 Q60 124 54 84 Z" fill="${hair}"/>`][o.beard || 0] || '';
    const gears = {
      you: '<path d="M50 42 L56 24 L68 36 L80 18 L92 36 L104 24 L110 42 Z" fill="#f2c24b" stroke="#a87a14" stroke-width="2"/><circle cx="80" cy="30" r="3.4" fill="#d9363e"/><circle cx="62" cy="36" r="2.2" fill="#3b82d9"/><circle cx="98" cy="36" r="2.2" fill="#3b82d9"/>',
      diplomatico: '<path d="M52 42 L58 26 L70 38 L80 22 L90 38 L102 26 L108 42 Z" fill="#d8dde6" stroke="#8791a3" stroke-width="2"/><circle cx="80" cy="33" r="3.4" fill="#5c8bd9"/>',
      militarista: '<path d="M48 54 Q50 24 80 22 Q110 24 112 54 L106 50 Q80 40 54 50 Z" fill="#8c929c" stroke="#555b66" stroke-width="2"/><rect x="77" y="14" width="6" height="14" rx="3" fill="#c23a2a"/><path d="M80 14 Q92 4 100 18 Q92 16 80 22 Z" fill="#c23a2a"/>',
      mercantil: '<ellipse cx="80" cy="42" rx="40" ry="8" fill="#6b3a8a"/><path d="M54 42 Q58 20 80 20 Q102 20 106 42 Z" fill="#7c4a9c"/><path d="M96 24 Q116 6 124 22 Q112 18 100 28 Z" fill="#e8c44a"/>',
      expansionista: '<path d="M50 46 Q52 28 80 26 Q108 28 110 46" stroke="#e6b830" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M58 38 l-6 -8 M70 32 l-3 -9 M90 32 l3 -9 M102 38 l6 -8" stroke="#e6b830" stroke-width="3" stroke-linecap="round"/>',
      isolacionista: '<path d="M40 70 Q38 20 80 18 Q122 20 120 70 L108 56 Q80 36 52 56 Z" fill="#4a4a58"/>',
    };
    const hand = `<g class="hand"><circle cx="124" cy="158" r="9" fill="${skin}"/><path d="M112 176 Q124 164 136 176 L136 200 L112 200 Z" fill="${robe}"/></g>`;
    return `<svg class="rl-svg" viewBox="0 0 160 200" role="img" aria-label="${esc(o.label || 'governante')}">
      <ellipse cx="80" cy="196" rx="54" ry="7" fill="rgba(0,0,0,.35)"/>
      <g class="rl-body"><path d="M18 200 Q20 140 54 128 L106 128 Q140 140 142 200 Z" fill="${robe}"/><path d="M54 128 L80 156 L106 128 Z" fill="${darker}"/><path d="M62 128 L80 146 L98 128" stroke="rgba(255,255,255,.35)" stroke-width="3" fill="none"/><rect x="68" y="112" width="24" height="20" rx="8" fill="${skin}"/>
      ${hairBack}<ellipse cx="80" cy="70" rx="33" ry="38" fill="${skin}"/><ellipse cx="47" cy="72" rx="5" ry="9" fill="${skin}"/><ellipse cx="113" cy="72" rx="5" ry="9" fill="${skin}"/>
      ${hairTop}${beard}${eyes}<path class="brow" d="${brows[0]}" stroke="${hair}" stroke-width="3.4" fill="none" stroke-linecap="round"/><path class="brow" d="${brows[1]}" stroke="${hair}" stroke-width="3.4" fill="none" stroke-linecap="round"/>
      <path d="M80 66 Q76 78 82 80" stroke="rgba(0,0,0,.25)" stroke-width="2" fill="none" stroke-linecap="round"/>
      <path class="mouth" d="${mouth}" stroke="#5a1f1f" stroke-width="3" fill="${mouthFill}" stroke-linecap="round" stroke-linejoin="round"/><ellipse class="mouth-talk" cx="80" cy="91" rx="8" ry="5" fill="#5a1f1f"/>
      ${gears[gear] || gears.expansionista}${hand}</g></svg>`;
  }

  const SCENES = { salao: 'Salão do trono', tenso: 'Sala fria', festivo: 'Salão em festa', guerra: 'Campo de guerra' };
  const EMO_FX = { raiva: '💢', feliz: '✨', riso: '😄', surpreso: '❗', serio: '', neutro: '' };
  let S = null; // estado da cena aberta

  function ensureCss() { /* o css vem de css/diplomacia-conversa.css, carregado no kingdom.html */ }
  function moodColor(m) { return m <= -40 ? '#d9534f' : m <= -10 ? '#c98b5a' : m < 25 ? '#bfb69c' : m < 60 ? '#9ac45a' : '#5fc77a'; }
  function particles(scene) { const sym = { guerra: ['🔥', '✦', '·'], festivo: ['✨', '🌸', '·'], tenso: ['·', '·', '❄'], salao: ['✦', '·', '·'] }[scene] || ['·']; let h = ''; for (let i = 0; i < 14; i++) h += `<i style="left:${(i * 73) % 100}%;animation-delay:${(i * 0.37) % 4}s;animation-duration:${4 + (i % 5)}s">${sym[i % sym.length]}</i>`; return `<div class="tk-part">${h}</div>`; }

  function charHtml(side, who, emo, extra) {
    const o = side === 'you' ? { skin: 1, hair: 1, beard: 1, gear: 'you', color: who.color, label: who.name, emo } : { ...who.look, gear: who.personality, color: who.color, label: who.name, emo };
    return `<div class="tk-char ${side} emo-${emo}" data-side="${side}"><div class="tk-bubble" aria-live="polite"><span class="tk-bt"></span></div>${ruler(o)}<div class="tk-name"><span class="tk-sym">${esc(who.symbol || '👑')}</span><b>${esc(who.name)}</b><small>${esc(who.kingdom)}${extra ? ' · ' + esc(extra) : ''}</small></div></div>`;
  }

  function setBubble(side, text, opts = {}) {
    const root = S.ov; const ch = root.querySelector(`.tk-char.${side}`); if (!ch) return Promise.resolve();
    const b = ch.querySelector('.tk-bubble'), t = ch.querySelector('.tk-bt');
    root.querySelectorAll('.tk-char').forEach((c) => c.classList.toggle('talking', c === ch));
    root.querySelectorAll('.tk-bubble').forEach((x) => { if (x !== b) x.classList.remove('on'); });
    b.classList.add('on'); b.classList.toggle('dots', !!opts.dots); clearInterval(S['t_' + side]);
    if (opts.dots) { t.innerHTML = '<span class="d1">●</span><span class="d2">●</span><span class="d3">●</span>'; return Promise.resolve(); }
    if (reduced()) { t.textContent = text; ch.classList.remove('talking'); return Promise.resolve(); }
    return new Promise((res) => { let i = 0; const step = Math.max(1, Math.round(text.length / 90)); const fin = () => { clearInterval(S['t_' + side]); t.textContent = text; ch.classList.remove('talking'); b.onclick = null; res(); }; b.onclick = fin; S['t_' + side] = setInterval(() => { i += step; if (i >= text.length) return fin(); t.textContent = text.slice(0, i); }, 24); });
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, reduced() ? 0 : ms));

  function setEmo(side, emo) { const ch = S.ov.querySelector(`.tk-char.${side}`); if (!ch) return; const who = side === 'you' ? S.talk.you : S.talk.them; const wasTalking = ch.classList.contains('talking'); const tmp = document.createElement('div'); tmp.innerHTML = charHtml(side, who, emo, side === 'them' ? S.talk.them.personalityLabel : ''); const n = tmp.firstElementChild; const oldBub = ch.querySelector('.tk-bubble'); n.replaceChild(oldBub, n.querySelector('.tk-bubble')); ch.replaceWith(n); if (wasTalking) n.classList.add('talking'); }

  function moodHtml(t) {
    const pct = Math.round((t.mood + 100) / 2); return `<div class="tk-mood" title="Clima da conversa: ${t.mood}"><span class="tk-mood-l">🌡️ Clima ${info('talk_mood')}</span><div class="tk-bar"><i class="tk-mk" style="left:${pct}%;background:${moodColor(t.mood)}"></i></div><b class="tk-mood-v" style="color:${moodColor(t.mood)}">${esc(t.moodLabel)} (${t.mood > 0 ? '+' : ''}${t.mood})</b></div>`;
  }
  function relHtml(t) { const r = t.relation; return `<div class="tk-rel"><span>🤝 Confiança ${r.trust}</span><span>🎖️ Respeito ${r.respect}</span><span>😨 Medo ${r.fear}</span>${r.atWar ? `<span class="war">⚔️ Em guerra${r.warDays ? ' há ' + r.warDays + ' dia(s)' : ''}</span>` : ''}${r.treaties.length ? `<span>📜 ${esc(r.treaties.slice(0, 3).join(', '))}${r.treaties.length > 3 ? '…' : ''}</span>` : ''}</div>`; }
  function dealHtml(t) { const p = t.pending; if (!p) return ''; return `<div class="tk-deal"><div class="tk-deal-h">${esc(p.icon)} <b>${esc(p.name)}</b> ${info('talk_deal')}</div><p>${esc(p.desc)}${p.days ? ` Dura ${p.days} dias.` : ''}</p><div class="tk-deal-a"><button class="btn btn-primary" id="tkYes">✅ Selar acordo${p.cost ? ` (💰 ${p.cost})` : ' (grátis)'}</button><button class="btn btn-ghost" id="tkNo">✋ Agora não</button></div></div>`; }
  function logHtml(t) { return t.messages.map((m) => `<div class="tk-line ${m.who}"><b>${esc(m.who === 'you' ? t.you.name : t.them.name)}:</b> ${esc(m.text)}</div>`).join(''); }

  function inputHtml(t) {
    if (t.status !== 'aberta') return '';
    return `<div class="tk-tabs" role="tablist"><button class="tk-tab ${S.tab === 'quick' ? 'on' : ''}" data-tab="quick" role="tab">⚡ Respostas prontas ${info('talk_quick')}</button><button class="tk-tab ${S.tab === 'write' ? 'on' : ''}" data-tab="write" role="tab">✍️ Escrever ${info('talk_write')}</button><span class="tk-turns" title="Falas restantes">⏳ ${t.turnsLeft}/${t.maxTurns} ${info('talk_turns')}</span></div>
      ${S.tab === 'quick' ? `<div class="tk-quick">${t.suggestions.map((s, i) => `<button class="tk-sug tone-${esc(s.tone)}" data-sug="${i}"><b>${esc(s.label)}</b><span>${esc(s.text)}</span></button>`).join('')}</div>`
        : `<div class="tk-write"><textarea id="tkText" maxlength="280" rows="2" placeholder="Escreva o que quiser dizer a ${esc(t.them.name)}… (ex.: “Proponho uma aliança contra nossos inimigos” ou “Te dou 200 de ouro de presente”)">${esc(S.draft || '')}</textarea><div class="tk-wrow"><small id="tkCnt">${(S.draft || '').length}/280</small><button class="btn btn-primary" id="tkSend">📨 Dizer</button></div></div>`}`;
  }

  function render() {
    const t = S.talk; const ov = S.ov;
    const mine = ov.querySelector('.tk-stage');
    if (!mine) {
      ov.innerHTML = `<div class="tk-box" role="dialog" aria-modal="true" aria-label="Conversa diplomática"><div class="tk-top"><h2>💬 Conversa com ${esc(t.them.name)} de ${esc(t.them.kingdom)} ${info('talk')}</h2><button class="btn btn-ghost tk-x" id="tkClose" aria-label="Fechar">✕</button></div>
      <div class="tk-stage scene-${t.scene}"><div class="tk-bg"></div>${particles(t.scene)}${charHtml('you', t.you, 'neutro')}${charHtml('them', t.them, t.messages.length ? (t.messages.at(-1).emo || 'neutro') : 'neutro', t.them.personalityLabel)}<div class="tk-fxl"></div><div class="tk-scene-l">${SCENES[t.scene]}</div></div>
      <div class="tk-info"><div id="tkMood"></div><div id="tkRel"></div></div><div id="tkDeal"></div><div id="tkInput"></div><details class="tk-logw"><summary>📜 Ver a conversa inteira</summary><div class="tk-log" id="tkLog"></div></details><div class="tk-foot"><button class="btn btn-ghost" id="tkEnd">🚪 Encerrar conversa ${info('talk_brawl')}</button></div><div class="tk-result" id="tkRes" hidden></div></div>`;
    } else { const st = mine; st.className = `tk-stage scene-${t.scene}`; const lbl = ov.querySelector('.tk-scene-l'); if (lbl) lbl.textContent = SCENES[t.scene]; }
    ov.querySelector('#tkMood').innerHTML = moodHtml(t); ov.querySelector('#tkRel').innerHTML = relHtml(t); ov.querySelector('#tkDeal').innerHTML = dealHtml(t); ov.querySelector('#tkInput').innerHTML = inputHtml(t); ov.querySelector('#tkLog').innerHTML = logHtml(t);
    const lg = ov.querySelector('#tkLog'); lg.scrollTop = lg.scrollHeight;
    ov.querySelector('#tkEnd').hidden = t.status !== 'aberta';
  }

  function banner(kind, text, icon) {
    const l = S.ov.querySelector('.tk-fxl'); if (!l) return; const d = document.createElement('div'); d.className = `tk-fx fx-${kind}`; d.innerHTML = `<span class="ico">${icon}</span><b>${esc(text)}</b>`; l.appendChild(d);
    const sym = { paz: '🕊️', guerra: '⚔️', tratado: '🤝', bom: '🎁' }[kind]; if (sym && !reduced()) for (let i = 0; i < 9; i++) { const p = document.createElement('i'); p.className = 'tk-burst'; p.textContent = sym; p.style.left = 10 + Math.random() * 80 + '%'; p.style.animationDelay = Math.random() * 0.6 + 's'; l.appendChild(p); setTimeout(() => p.remove(), 2600); }
    sfx(kind === 'guerra' ? 'war' : 'coin'); setTimeout(() => d.remove(), 3600);
  }

  async function play(prev, res) {
    const t = res.talk; const msgs = t.messages; const you = msgs[msgs.length - 2], them = msgs[msgs.length - 1];
    setEmo('you', you.emo || 'neutro'); await setBubble('you', you.text); await wait(350);
    await setBubble('them', '', { dots: true }); await wait(650);
    S.talk = t; setEmo('them', them.emo || 'neutro'); render();
    for (const e of res.effects || []) banner(e.kind === 'aviso' ? 'aviso' : e.kind, e.text, e.icon);
    await setBubble('them', them.text);
    if (res.result) showResult(res.result, t);
    if ((res.effects || []).some((e) => e.kind !== 'aviso')) refreshGame();
  }
  function refreshGame() { try { window.KOT && KOT.refreshAll && KOT.refreshAll(true); } catch { /* a tela se atualiza na próxima ação */ } }

  async function send(text) {
    if (S.busy) return; text = String(text || '').trim(); if (!text) return; S.busy = true; S.draft = ''; S.ov.classList.add('busy');
    const prev = S.talk;
    try { const res = await Api.talkSay(prev.id, text); await play(prev, res); }
    catch (e) { if (window.KOT && KOT.showToast) KOT.showToast('⚠️ ' + e.message); }
    finally { S.busy = false; S.ov.classList.remove('busy'); }
  }
  async function decide(accept) {
    if (S.busy) return; S.busy = true;
    try { const res = await Api.talkDeal(S.talk.id, accept); S.talk = res.talk; render(); const m = res.talk.messages; setEmo('you', accept ? 'feliz' : 'neutro'); await setBubble('you', m[m.length - 2].text); await wait(300); setEmo('them', m[m.length - 1].emo || 'neutro'); for (const e of res.effects || []) banner(e.kind, e.text, e.icon); await setBubble('them', m[m.length - 1].text); if ((res.effects || []).length) refreshGame(); }
    catch (e) { if (window.KOT && KOT.showToast) KOT.showToast('⚠️ ' + e.message); try { const o = await Api.talkOverview(S.talk.aiId); if (o.open) { S.talk = o.open; render(); } } catch { /* mantém */ } }
    finally { S.busy = false; }
  }
  function showResult(r, t) {
    const box = S.ov.querySelector('#tkRes'); const icon = r.kind === 'briga' ? '💢' : r.kind === 'guerra' ? '⚔️' : (r.trust > 0 || r.deals) ? '🤝' : '💬';
    box.hidden = false; box.innerHTML = `<div class="tk-res-c"><div class="tk-res-i">${icon}</div><h3>${r.kind === 'briga' ? 'Terminou em briga' : r.kind === 'guerra' ? 'Guerra!' : 'Conversa encerrada'}</h3><p>${esc(r.note)}</p>${r.deals ? `<p>📜 Acordos firmados: <b>${r.deals}</b></p>` : ''}<button class="btn btn-primary" id="tkDone">Voltar ao reino</button></div>`;
    box.querySelector('#tkDone').addEventListener('click', close); render(); refreshGame();
  }
  async function endTalk() { if (S.busy) return; S.busy = true; try { const res = await Api.talkEnd(S.talk.id); S.talk = res.talk; render(); if (res.result) showResult(res.result, res.talk); else close(); } catch (e) { if (window.KOT && KOT.showToast) KOT.showToast('⚠️ ' + e.message); } finally { S.busy = false; } }
  function close() { if (!S) return; const ov = S.ov; ['you', 'them'].forEach((s) => clearInterval(S['t_' + s])); document.removeEventListener('keydown', S.key, true); ov.remove(); document.body.classList.remove('tk-open'); S = null; }

  function bind() {
    const ov = S.ov;
    ov.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.classList.contains('info-btn')) return;
      if (b.id === 'tkClose') { if (S.talk.status === 'aberta' && S.talk.turns > 0 && !confirm('Sair agora encerra a conversa. Continuar?')) return; if (S.talk.status === 'aberta') { endTalk().then(() => { if (S) close(); }); return; } close(); return; }
      if (b.id === 'tkEnd') { endTalk(); return; }
      if (b.dataset.tab) { S.draft = (ov.querySelector('#tkText') || {}).value || S.draft; S.tab = b.dataset.tab; render(); const ta = ov.querySelector('#tkText'); if (ta) ta.focus(); return; }
      if (b.dataset.sug != null) { const s = S.talk.suggestions[Number(b.dataset.sug)]; if (s) send(s.text); return; }
      if (b.id === 'tkSend') { send((ov.querySelector('#tkText') || {}).value); return; }
      if (b.id === 'tkYes') { decide(true); return; } if (b.id === 'tkNo') { decide(false); }
    });
    ov.addEventListener('input', (e) => { if (e.target.id === 'tkText') { S.draft = e.target.value; const c = ov.querySelector('#tkCnt'); if (c) c.textContent = `${S.draft.length}/280`; } });
    ov.addEventListener('keydown', (e) => { if (e.target.id === 'tkText' && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(e.target.value); } });
    S.key = (e) => { if (e.key === 'Escape' && !document.querySelector('.info-modal, #infoModal')) { e.stopPropagation(); if (S.talk && S.talk.status !== 'aberta') close(); } }; document.addEventListener('keydown', S.key, true);
  }

  /** Abre a conversa com o reino de IA (continua a conversa aberta, se houver). */
  async function open(aiId) {
    if (S) return; const ov = document.createElement('div'); ov.className = 'tk-ov'; ov.id = 'talkOv'; document.body.appendChild(ov); document.body.classList.add('tk-open'); S = { ov, tab: 'quick', draft: '', busy: false, talk: null };
    ov.innerHTML = '<div class="tk-box"><p class="hint" style="text-align:center;padding:40px">Chamando o mensageiro…</p></div>';
    try {
      const o = await Api.talkOverview(aiId);
      if (o.block && o.block.blocked) { ov.innerHTML = `<div class="tk-box"><div class="tk-top"><h2>💢 ${esc(o.them.name)} não quer vê-lo</h2><button class="btn btn-ghost tk-x" id="tkClose2">✕</button></div><div class="tk-stage scene-tenso"><div class="tk-bg"></div>${particles('tenso')}${charHtml('them', o.them, 'raiva', o.them.personalityLabel)}</div><p class="tk-blocked">Depois da última briga, ${esc(o.them.name)} de ${esc(o.them.kingdom)} se recusa a receber vocês por mais <b>${o.block.daysLeft} dia(s)</b>. Deixe o tempo passar — ou tente um presente pela aba Diplomacia. ${info('talk_brawl')}</p></div>`; ov.querySelector('#tkClose2').addEventListener('click', close); S.ov.classList.add('blocked'); return; }
      const res = o.open ? { talk: o.open } : await Api.talkStart(aiId); S.talk = res.talk; document.body.classList.add('tk-open'); render(); bind();
      const first = S.talk.messages; const last = first[first.length - 1]; setEmo('them', last.emo || 'neutro'); setBubble('them', last.text);
    } catch (e) { if (window.KOT && KOT.showToast) KOT.showToast('⚠️ ' + e.message); close(); }
  }
  window.KOT = Object.assign(window.KOT || {}, { talk: { open, ruler, close } });
  window.KOT_TALK = { open };
})();
