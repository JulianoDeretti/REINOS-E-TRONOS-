// js/misterios.js — 🔎 Mistérios: o Caderno do Detetive e as PISTAS ESCONDIDAS pelas telas do jogo.
// Em cada tela pode haver um objeto quase invisível num cantinho (uma pegada, uma pena, uma chave…). Alguns abrem com um clique,
// outros com clique duplo, outros segurando o dedo/mouse por um instante. Cada achado vai para o caderno; com as pistas, você acusa.
// Fase 2 (Etapa 146): além dos 10 casos ABERTOS há CASOS OCULTOS — mesmos whodunit, mas escondidos. Primeiro você DESCOBRE o caso
// (achando o dossiê num cantinho de tela ou num evento: garrafa no mar, pergaminho na mina, carta do cassino, máscara na festa,
// troféu de minigame) e só então ele entra no caderno, na aba Ocultos, com pistas para caçar e culpado para acusar.
(function () {
  'use strict';
  const K = (window.KOT = window.KOT || {});
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const H = (title, what, purpose, how, up, down, affects) => ({ title, what, purpose, how, up, down, affects });
  const info = (k) => `<button type="button" class="info-btn" data-info="${k}" title="O que é isso?">ⓘ</button>`;
  Object.assign((window.KOT_DATA = window.KOT_DATA || {}).INFO = window.KOT_DATA.INFO || {}, {
    misterios: H('🔎 Mistérios do reino', 'Casos criminais de detetive — mistérios de verdade — espalhados pela campanha. São opcionais e dão prêmios.', 'Diversão de detetive: achar pistas escondidas pelo jogo e descobrir QUEM fez e POR QUÊ.', 'Cada caso diz em que TELA suas pistas se escondem. Procure nos cantinhos dessas telas um objeto apagadinho (🗝️, 👣, 🪶…): uns abrem com clique, outros com clique duplo, outros segurando o clique. Algumas pistas estão na recepção do castelo, antes de entrar no jogo (janelas e lua). Com 2+ pistas, acuse: culpado + motivo.', 'Acertar dá ouro, recursos raros e entra na História do reino.', 'Errar 3 vezes esfria o caso por 20 dias.', 'Não muda nada na economia além dos prêmios.'),
    misterios_acusar: H('⚖️ Acusar', 'Você aponta o culpado e o motivo diante do juiz.', 'Resolver o caso.', 'Releia as pistas: quem PODIA fazer, quem TINHA motivo e quem tem álibi. Escolha um suspeito e um motivo.', 'Acerto: prêmio + epílogo contando a verdade.', 'Cada erro gasta uma das 3 acusações; o juiz diz se o culpado ou o motivo estava certo.', 'Só o caso em questão.'),
    misterios_ocultos: H('🗝️ Casos ocultos', 'Dezenas de mistérios de detetive ESCONDIDOS pelo jogo — crimes para desvendar que não se anunciam.', 'Recompensar quem explora: você não recebe o caso de bandeja; precisa tropeçar nele.', 'Primeiro DESCUBRA o caso achando o dossiê num cantinho escondido de alguma tela, ou num evento: uma garrafa no mar (Mapa), um pergaminho na mina (Exploração), uma carta do cassino, uma máscara na festa, o troféu de um minigame. Descoberto o caso, ele entra aqui com suspeitos e pistas; cace as pistas pelas telas e acuse culpado + motivo, igual aos casos abertos.', 'Dão ouro e recursos raros, com direito a suspense e reviravolta.', 'Alguns dossiês são bem difíceis de achar — é de propósito.', 'Só prêmios; não muda a economia.'),
  });
  let D = null, loading = false, ov = null, sel = null, aba = 'casos';
  const call = (p, b) => fetch('/api/mysteries' + p, { method: b ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: b ? JSON.stringify(b) : undefined }).then(async (r) => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Falha.'); return j; });
  const sfx = (n) => { try { if (K.fun && K.fun.sfx) K.fun.sfx(n); else if (window.KotFun) KotFun.sfx(n); } catch { /* sem som */ } };

  async function load() { if (loading) return D; loading = true; try { D = await call(''); } catch { /* sem reino */ } finally { loading = false; } badge(); spots(); return D; }

  /* pistas vindas da recepção (antes de entrar no jogo) */
  let landingFeito = false;
  async function landing() { if (landingFeito) return; landingFeito = true; let ids = []; try { ids = JSON.parse(localStorage.getItem('kot_pistas') || '[]'); } catch { ids = []; } if (!ids.length) return; try { const r = await call('/landing', { ids }); if (r.novas && K.showToast) K.showToast(`🔎 ${r.novas} pista(s) que você viu na recepção do castelo foram para o Caderno do Detetive.`); } catch { landingFeito = false; } }

  /* ---------- a aba no menu ---------- */
  function navBtn() {
    const cfg = document.querySelector('.nav-item[data-panel="config"]'); const nav = cfg && cfg.closest('.dash-nav'); if (!nav || document.getElementById('mxBtn')) return !!nav;
    const b = document.createElement('button'); b.id = 'mxBtn'; b.type = 'button'; b.className = 'nav-item nav-extra'; b.innerHTML = '<span>🔎</span>Mistérios<span class="nav-count hidden" id="mxCount" title="">0</span>'; b.title = 'Caderno do Detetive: casos criminais e pistas escondidas';
    b.addEventListener('click', () => abrir()); nav.appendChild(b); return true;
  }
  function badge() {
    const c = document.getElementById('mxCount'); if (!c || !D) return;
    const vistos = (() => { try { return JSON.parse(localStorage.getItem('kot_mx_vistos') || '[]'); } catch { return []; } })();
    const novos = D.cases.filter((x) => x.open && x.status !== 'resolvido' && !vistos.includes(x.id)).length;
    c.textContent = novos; c.classList.toggle('hidden', !novos); c.title = novos ? `${novos} caso(s) esperando um detetive` : '';
  }

  /* ---------- pistas e dossiês escondidos nas telas ---------- */
  const CANTOS = ['tl', 'tr', 'bl', 'br', 'ml', 'mr'];
  const hash = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
  const sidOf = (s) => s.kind === 'descobrir' ? ('d:' + s.caseId) : s.clue;
  function spots() {
    document.querySelectorAll('.mx-spot').forEach((e) => { if (!D || !D.spots.some((s) => sidOf(s) === e.dataset.sid)) e.remove(); });
    if (!D) return; const ativo = document.querySelector('.dash-panel.active'); if (!ativo) return; const p = ativo.dataset.panel;
    for (const s of D.spots.filter((x) => x.panel === p)) {
      const sid = sidOf(s); if (ativo.querySelector(`.mx-spot[data-sid="${CSS.escape(sid)}"]`)) continue;
      if (getComputedStyle(ativo).position === 'static') ativo.style.position = 'relative';
      const b = document.createElement('button'); b.type = 'button'; b.className = 'mx-spot mx-' + CANTOS[hash(sid) % CANTOS.length]; b.dataset.sid = sid; b.dataset.how = s.how; b.dataset.g = s.glyph; b.dataset.kind = s.kind; b.dataset.caseId = s.caseId; if (s.clue) b.dataset.clue = s.clue;
      b.setAttribute('aria-label', 'Algo curioso aqui'); b.title = '';
      ativo.appendChild(b); liga(b);
    }
  }
  function liga(b) {
    const how = b.dataset.how; let t = 0;
    const achar = async () => {
      if (b.dataset.ok) return; b.dataset.ok = '1'; b.classList.add('mx-achou'); sfx('coin');
      try { if (b.dataset.kind === 'descobrir') { const r = await call('/find', { caseId: b.dataset.caseId }); cartaDescoberta(r); } else { const r = await call('/clue', { clue: b.dataset.clue }); carta(r); } await load(); } catch (e) { if (K.showToast) K.showToast('⚠️ ' + e.message); }
      setTimeout(() => b.remove(), 600);
    };
    if (how === 'click') b.addEventListener('click', achar);
    else if (how === 'dbl') { b.addEventListener('dblclick', achar); b.addEventListener('click', () => { b.classList.remove('mx-treme'); void b.offsetWidth; b.classList.add('mx-treme'); }); }
    else { const ini = () => { b.classList.add('mx-segura'); t = setTimeout(achar, 1500); }; const fim = () => { clearTimeout(t); b.classList.remove('mx-segura'); }; b.addEventListener('pointerdown', ini); ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => b.addEventListener(ev, fim)); b.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.repeat) ini(); }); b.addEventListener('keyup', fim); b.addEventListener('contextmenu', (e) => e.preventDefault()); }
  }
  function carta(r) {
    document.querySelectorAll('.mx-carta').forEach((x) => x.remove());
    const d = document.createElement('div'); d.className = 'mx-carta'; d.setAttribute('role', 'alertdialog'); d.setAttribute('aria-label', 'Pista encontrada');
    const tag = r.oculto ? ' 🗝️' : '';
    d.innerHTML = `<div class="mx-lupa">🔎</div><small>PISTA ENCONTRADA — ${esc(r.icon)} ${esc(r.caseTitle)}${tag} (${r.found}/${r.total})</small><p>“${esc(r.text)}”</p><div class="mx-carta-bt"><button type="button" data-c="ver">Abrir o caderno</button><button type="button" data-c="x">Continuar</button></div>`;
    document.body.appendChild(d); d.addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (!b) return; d.remove(); if (b.dataset.c === 'ver') { aba = r.oculto ? 'ocultos' : 'casos'; abrir(r.caseId); } });
    setTimeout(() => d.remove(), 14000);
  }
  // carta de um CASO OCULTO recém-DESCOBERTO: o caso entra no caderno (aba Ocultos) para investigar
  function cartaDescoberta(r) {
    if (!r || r.nada) { if (K.showToast) K.showToast('🔎 Por aqui, nada de novo agora. Volte depois.'); return; }
    document.querySelectorAll('.mx-carta').forEach((x) => x.remove()); sfx('fanfare');
    const d = document.createElement('div'); d.className = 'mx-carta mx-carta-ocul'; d.setAttribute('role', 'alertdialog');
    d.innerHTML = `<div class="mx-lupa">${esc(r.icon || '🔎')}</div><small>🗝️ NOVO MISTÉRIO DESCOBERTO</small><p><b>${esc(r.title)}</b></p>${r.intro ? `<p class="mx-ocul-txt">${esc(r.intro)}</p>` : ''}${r.repetido ? '<p class="mx-ocul-call">Você já havia descoberto este caso.</p>' : '<p class="mx-ocul-call">Entrou no Caderno do Detetive → aba Ocultos. Agora cace as pistas e acuse o culpado.</p>'}<div class="mx-carta-bt"><button type="button" data-c="ver">Abrir o caso</button><button type="button" data-c="x">Continuar</button></div>`;
    document.body.appendChild(d);
    d.addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (!b) return; d.remove(); if (b.dataset.c === 'ver') { aba = 'ocultos'; abrir(r.caseId); } });
    setTimeout(() => d.remove(), 16000);
  }

  /* ---------- gatilhos de EVENTO (garrafa, mina, cassino, festa, minigame): aparecem e somem ---------- */
  const TRIG = [
    { panel: 'mapa', fonte: 'garrafa', glyph: '🍾', aria: 'Uma garrafa boia no mar' },
    { panel: 'exploracao', fonte: 'mina', glyph: '⛏️', aria: 'Algo numa mina' },
    { panel: 'exploracao', fonte: 'exploracao', glyph: '🗿', aria: 'Uma ruína curiosa' },
    { panel: 'festas', fonte: 'cassino', glyph: '🎴', aria: 'Uma carta caída' },
    { panel: 'festas', fonte: 'festa', glyph: '🎭', aria: 'Uma máscara largada' },
    { panel: 'festas', fonte: 'minigame', glyph: '🏅', aria: 'Um troféu esquecido' },
  ];
  let trigTimers = [];
  function pararTriggers() { trigTimers.forEach(clearTimeout); trigTimers = []; document.querySelectorAll('.mx-trig').forEach((e) => e.remove()); }
  function triggersPara(panel) {
    pararTriggers(); const host = document.querySelector(`.dash-panel[data-panel="${panel}"]`); if (!host) return;
    for (const tg of TRIG.filter((x) => x.panel === panel)) {
      const agenda = () => { const atraso = 2500 + Math.random() * 9000; trigTimers.push(setTimeout(() => surge(host, tg, agenda), atraso)); };
      agenda();
    }
  }
  function surge(host, tg, agenda) {
    if (!host.classList.contains('active')) return; if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    const b = document.createElement('button'); b.type = 'button'; b.className = 'mx-trig mx-trig-' + tg.fonte; b.textContent = tg.glyph; b.setAttribute('aria-label', tg.aria); b.style.top = (18 + Math.random() * 60) + '%';
    b.addEventListener('click', async () => { b.disabled = true; b.classList.add('mx-achou'); try { const r = await call('/drop', { fonte: tg.fonte }); cartaDescoberta(r); await load(); } catch (e) { if (K.showToast) K.showToast('⚠️ ' + e.message); } setTimeout(() => b.remove(), 500); });
    host.appendChild(b); const vida = setTimeout(() => { b.remove(); }, 11000); trigTimers.push(vida); agenda();
  }
  // um evento externo (fim de minigame, vitória no cassino) também pode largar um caso oculto
  async function drop(fonte) { try { const r = await call('/drop', { fonte }); if (r && !r.nada) { cartaDescoberta(r); await load(); } return r; } catch { return null; } }

  /* ---------- o caderno ---------- */
  function abrir(caseId) {
    if (!ov) { ov = document.createElement('div'); ov.id = 'mxOv'; ov.className = 'mx-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Caderno do Detetive'); document.body.appendChild(ov);
      ov.addEventListener('click', onClick); }
    ov.hidden = false; sel = caseId || sel; render(); load().then(render);
  }
  function fechar() { if (ov) ov.hidden = true; }
  function render() {
    if (!ov || ov.hidden) return;
    const keep = [...ov.querySelectorAll('.mx-acusa input:checked')].map((i) => i.name + '=' + i.value);
    const rest = () => { keep.forEach((k) => { const [n, v] = k.split('='); const i = ov.querySelector(`.mx-acusa input[name="${n}"][value="${v}"]`); if (i) i.checked = true; }); };
    if (!D) { ov.innerHTML = '<div class="mx-livro"><p>Abrindo o caderno…</p></div>'; return; }
    const oc = D.ocultos || { total: 0, descobertos: 0, resolvidos: 0 };
    // aba 'casos' = os 10 abertos; aba 'ocultos' = casos ocultos JÁ descobertos
    const lista = D.cases.filter((x) => aba === 'ocultos' ? x.oculto : !x.oculto);
    const c = sel && lista.find((x) => x.id === sel && x.open);
    if (c) { try { const v = new Set(JSON.parse(localStorage.getItem('kot_mx_vistos') || '[]')); v.add(c.id); localStorage.setItem('kot_mx_vistos', JSON.stringify([...v])); } catch { /* */ } badge(); }
    const navHtml = lista.length ? lista.map((x) => `<button type="button" class="mx-caso ${x.id === sel ? 'on' : ''} st-${x.status}" data-a="caso" data-id="${x.id}" ${x.open ? '' : 'disabled'}><span>${x.open ? x.icon : '🔒'}</span><b>${x.n}. ${esc(x.open ? x.title : 'Caso trancado')}</b><small>${x.open ? (x.status === 'resolvido' ? '✅ resolvido' : x.status === 'frio' ? '🧊 esfriou' : `${x.found}/${x.total} pistas`) : `abre no dia ${x.day}`}</small></button>`).join('')
      : (aba === 'ocultos' ? '<p class="mx-aviso">Nenhum caso oculto descoberto ainda. Explore os cantinhos das telas e fique de olho em garrafas no mar, pergaminhos na mina, cartas do cassino, máscaras na festa e troféus de minigame — cada um pode esconder um dossiê.</p>' : '');
    const vazio = aba === 'ocultos'
      ? `<div class="mx-vazio"><p class="mx-big">🗝️</p><p>Casos ocultos são crimes escondidos pelo jogo.</p><p><small>Descubra o dossiê num cantinho de alguma tela (um objeto apagadinho) ou num evento — garrafa no mar, pergaminho na mina, carta do cassino, máscara na festa, troféu de minigame. Descoberto, o caso aparece aqui para investigar.</small></p></div>`
      : `<div class="mx-vazio"><p class="mx-big">🕵️</p><p>Escolha um caso à esquerda.</p><p><small>Cada caso esconde pistas em cantinhos de telas diferentes do jogo — e algumas na recepção do castelo. Fique de olho em objetos apagadinhos: 🗝️ 👣 🪶 📜…</small></p></div>`;
    const corpo = `<div class="mx-corpo"><nav class="mx-lista">${navHtml}</nav><section class="mx-pagina">${c ? caso(c) : vazio}</section></div>`;
    ov.innerHTML = `<div class="mx-livro"><header class="mx-top"><h2>🔎 Caderno do Detetive ${info('misterios')}</h2>
      <div class="mx-abas"><button type="button" class="mx-aba ${aba === 'casos' ? 'on' : ''}" data-a="aba" data-id="casos">🗂️ Casos (${D.solved}/${D.total})</button><button type="button" class="mx-aba ${aba === 'ocultos' ? 'on' : ''}" data-a="aba" data-id="ocultos">🗝️ Ocultos (${oc.resolvidos}/${oc.total}) ${info('misterios_ocultos')}</button></div>
      <button type="button" class="mx-x" data-a="x" aria-label="Fechar">✕</button></header>${corpo}</div>`; rest();
  }
  function caso(c) {
    const tag = c.oculto ? ' <span class="mx-tag-ocul">🗝️ caso oculto</span>' : '';
    const st = c.status === 'resolvido' ? `<div class="mx-resolvido"><b>✅ CASO RESOLVIDO</b><p>${esc(c.epilogue)}</p><small>Prêmio recebido: ${esc(c.rewardLabel)}</small></div>` : '';
    const ac = c.status === 'aberto' ? (c.canAccuse ? `<form class="mx-acusa" data-a="acusa"><h4>⚖️ Acusar ${info('misterios_acusar')}</h4><div class="mx-sus">${c.suspects.map((s) => `<label><input type="radio" name="cul" value="${s.id}"><span>${s.icon} ${esc(s.name)}</span></label>`).join('')}</div><div class="mx-mot">${c.motives.map((m) => `<label><input type="radio" name="mot" value="${m.id}"><span>${esc(m.text)}</span></label>`).join('')}</div><button type="submit" class="mx-btn">Apresentar ao juiz (${c.wrongLeft} tentativa(s))</button><p class="mx-msg" aria-live="polite"></p></form>` : `<p class="mx-aviso">Junte pelo menos <b>2 pistas</b> para poder acusar alguém.</p>`) : c.status === 'frio' ? `<p class="mx-aviso">🧊 O caso esfriou depois de três acusações erradas. As testemunhas voltam a falar no dia ${c.coldUntil}.</p>` : '';
    return `<h3>${c.icon} ${esc(c.title)}${tag}</h3><p class="mx-intro">${esc(c.intro)}</p>${st}
      <h4>🧑‍🤝‍🧑 Suspeitos</h4><div class="mx-sgrid">${c.suspects.map((s) => `<div class="mx-s ${c.solution && c.solution.culprit === s.id ? 'culpado' : ''}"><span class="mx-si">${s.icon}</span><b>${esc(s.name)}</b><small>${esc(s.desc)}</small></div>`).join('')}</div>
      <h4>📌 Pistas (${c.found}/${c.total})</h4><ol class="mx-pistas">${c.clues.map((p) => p.found ? `<li class="ok">“${esc(p.text)}”</li>` : `<li class="falta">❔ <i>Pista não encontrada.</i> <small>${esc(p.where)}</small></li>`).join('')}</ol>
      <p class="mx-premio">🎁 Prêmio: ${esc(c.rewardLabel)}</p>${ac}`;
  }
  async function onClick(e) {
    const a = e.target.closest('[data-a]'); if (e.target === ov) return fechar(); if (!a) return;
    if (a.dataset.a === 'x') return fechar();
    if (a.dataset.a === 'aba') { aba = a.dataset.id; sel = null; render(); return; }
    if (a.dataset.a === 'caso') { sel = a.dataset.id; render(); return; }
  }
  document.addEventListener('submit', async (e) => {
    const f = e.target.closest && e.target.closest('.mx-acusa'); if (!f) return; e.preventDefault();
    const cul = f.querySelector('input[name=cul]:checked'), mot = f.querySelector('input[name=mot]:checked'), msg = f.querySelector('.mx-msg');
    if (!cul || !mot) { msg.textContent = 'Escolha um suspeito E um motivo.'; return; }
    f.querySelector('button').disabled = true;
    try {
      const r = await call('/accuse', { caseId: sel, culprit: cul.value, motive: mot.value });
      if (r.certo) { sfx('fanfare'); julgamento(true, r.epilogue, r.rewardLabel); if (K.refreshAll) K.refreshAll(true); } else { julgamento(false, r.msg); }
      await load(); render();
    } catch (er) { msg.textContent = er.message; f.querySelector('button').disabled = false; }
  });
  function julgamento(ok, txt, premio) {
    const d = document.createElement('div'); d.className = 'mx-juiz ' + (ok ? 'ok' : 'erro'); d.setAttribute('role', 'alertdialog');
    d.innerHTML = `<div class="mx-martelo">${ok ? '⚖️' : '🔨'}</div><h3>${ok ? 'CULPADO!' : 'O juiz não se convenceu'}</h3><p>${esc(txt)}</p>${premio ? `<p class="mx-premio">🎁 ${esc(premio)}</p>` : ''}<button type="button">Continuar</button>`;
    document.body.appendChild(d); d.querySelector('button').addEventListener('click', () => d.remove());
  }

  document.addEventListener('kot:panel', (e) => { setTimeout(spots, 350); const p = (e && e.detail) || (document.querySelector('.dash-panel.active') || {}).dataset && (document.querySelector('.dash-panel.active') || {}).dataset.panel; if (p) triggersPara(p); else pararTriggers(); });
  let ultimoDia = null;
  document.addEventListener('kot:refreshed', () => { navBtn(); landing(); const dia = K.state && K.state.kingdom && K.state.kingdom.day; if (!D || dia !== ultimoDia) { ultimoDia = dia; load(); } else spots(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ov && !ov.hidden) fechar(); });
  let n = 0; const iv = setInterval(() => { if (navBtn() || ++n > 40) clearInterval(iv); }, 500);
  K.misterios = { abrir, load, drop, state: () => D };
})();
