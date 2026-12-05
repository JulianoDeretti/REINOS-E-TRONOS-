// js/tutorial.js — Etapa 124: tutorial em abas + Guia do Reino opcional (última aba; Etapa 128).
// Regra: a aba final só abre depois de visitar todas as de mecânicas, e o servidor só marca o onboarding como feito
// quando o jogador chega ao fim do guia e confirma. Quem já concluiu pode reabrir tudo livremente (modo consulta).
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const safe = (f, d) => { try { return f(); } catch { return d; } };

  // ---------------------------------------------------------------- CONTEÚDO
  // O conteúdo mora em js/tutorial-conteudo.js (e js/guia-conteudo.js) para também aparecer no painel Hoje do jogo.
  const { MECH: MECH_BASE, GUIDE } = window.KOT_TUT; const EXTRA = (window.KOT_GUIA && window.KOT_GUIA.tutorialTabs) ? window.KOT_GUIA.tutorialTabs() : [];
  const MECH = MECH_BASE.concat(EXTRA);

  // ---------------------------------------------------------------- ESTADO
  const TABS = MECH.concat([GUIDE]);
  const GI = TABS.length - 1;
  let cur = 0, consulta = false, hasKingdom = false, guideSeen = false, uid = 'u';
  const visited = new Set();
  const VKEY = () => 'kot_tut_vis_' + uid;
  const loadVis = () => safe(() => { JSON.parse(localStorage.getItem(VKEY()) || '[]').forEach((x) => visited.add(x)); });
  const saveVis = () => safe(() => localStorage.setItem(VKEY(), JSON.stringify([...visited])));
  const mechDone = () => MECH.every((m) => visited.has(m.id));
  const guideOpen = () => true; // Etapa 128: nada é trancado; o tutorial é opcional

  function render() {
    const nav = $('tpgTabs'); nav.innerHTML = '';
    TABS.forEach((t, i) => {
      if (i === GI) nav.appendChild(document.createElement('hr'));
      const b = document.createElement('button'); b.type = 'button'; b.className = 'ttab' + (i === GI ? ' ttab-guide' : ''); b.setAttribute('role', 'tab'); b.dataset.tab = t.id;
      b.setAttribute('aria-selected', String(i === cur));
      const lock = i === GI && !guideOpen();
      b.disabled = lock; if (lock) b.title = 'Leia todas as abas anteriores para destravar';
      b.innerHTML = `<span>${t.icon}</span><span>${t.title}${lock ? ' 🔒' : ''}</span>${visited.has(t.id) ? '<span class="tn">✓</span>' : ''}`;
      b.addEventListener('click', () => go(i)); nav.appendChild(b);
    });
    const t = TABS[cur]; $('tpgPanel').innerHTML = window.KOT_FILL ? window.KOT_FILL(t.html) : t.html; $('tpgPanel').scrollTop = 0;
    const nVis = MECH.filter((m) => visited.has(m.id)).length;
    $('tpgBar').style.width = Math.round(100 * (nVis + (guideSeen ? 1 : 0)) / TABS.length) + '%';
    $('tpgProgTxt').textContent = consulta ? 'Modo consulta — você já concluiu o tutorial.' : `${nVis} de ${MECH.length} abas lidas — leitura opcional` + (mechDone() ? ' · tudo lido' : '');
    $('tpgPrev').disabled = cur === 0;
    const nx = $('tpgNext');
    if (cur === GI) { nx.classList.add('hidden'); $('tpgFootMid').textContent = `Aba ${cur + 1} de ${TABS.length}`; buildFinish(); }
    else { nx.classList.remove('hidden'); nx.textContent = cur === GI - 1 ? 'Ir ao Guia do Reino ▶' : 'Próxima ▶'; $('tpgFootMid').textContent = `Aba ${cur + 1} de ${TABS.length}`; }
    window.scrollTo({ top: 0 });
  }

  function go(i) {
    if (i < 0 || i > GI) return; if (i === GI && !guideOpen()) return;
    cur = i; if (i !== GI) { visited.add(TABS[i].id); saveVis(); } if (!consulta) Api.guideEvent('tutorial_aba', TABS[i].id); render();
  }

  function buildFinish() {
    const p = $('tpgPanel'); const box = document.createElement('div'); box.className = 'finish'; box.id = 'finishBox';
    if (consulta) { box.innerHTML = '<p>Você já concluiu o tutorial. Boa consulta!</p>'; const b = document.createElement('button'); b.className = 'tbtn tbtn-primary'; b.id = 'btnBack'; b.type = 'button'; b.textContent = 'Voltar ao jogo'; b.addEventListener('click', toGame); box.appendChild(b); p.appendChild(box); return; }
    box.innerHTML = '<p><b>Chegou ao fim do guia.</b></p><p>Quando estiver pronto, entre no jogo. O guia continua no painel Hoje.</p><p id="finishMsg" style="color:var(--mut);font-size:14px"></p>';
    const b = document.createElement('button'); b.className = 'tbtn tbtn-primary'; b.id = 'btnFinish'; b.type = 'button'; b.textContent = '⚔️ Entendi — começar a governar';
    b.disabled = false; b.addEventListener('click', finish); box.appendChild(b); p.appendChild(box);
    
  }

  function watchEnd() {
    const end = $('guideEnd'); const unlock = () => { guideSeen = true; const b = $('btnFinish'); if (b) b.disabled = false; const m = $('finishMsg'); if (m) m.textContent = ''; $('tpgBar').style.width = '100%'; };
    if (!end) return;
    if (!('IntersectionObserver' in window)) { unlock(); return; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); unlock(); } }, { threshold: 0 }); io.observe(end);
  }

  async function skip() {
    const b = $('btnSkip'); if (b) { b.disabled = true; b.textContent = 'Entrando…'; }
    try { await Api.completeOnboarding({ skipped: true, tab: TABS[cur].id }); safe(() => localStorage.setItem('kot_tut_done', 'true')); const u = Api.getUser() || {}; u.onboardingDone = true; Api.setSession(null, u); toGame(); }
    catch (e) { if (b) { b.disabled = false; b.textContent = '▶ Jogar agora'; } }
  }

  async function finish() {
    const b = $('btnFinish'); if (b) { b.disabled = true; b.textContent = 'Salvando…'; }
    try {
      await Api.completeOnboarding({ tab: 'guia' });
      safe(() => { localStorage.setItem('kot_tut_done', 'true'); localStorage.removeItem(VKEY()); });
      const u = Api.getUser() || {}; u.onboardingDone = true; Api.setSession(null, u);
      toGame();
    } catch (e) { if (b) { b.disabled = false; b.textContent = '⚔️ Entendi — começar a governar'; } const m = $('finishMsg'); if (m) m.textContent = 'Não foi possível salvar agora. Tente de novo.'; }
  }

  function toGame() { window.location.href = hasKingdom ? 'kingdom.html' : 'create-kingdom.html'; }

  async function boot() {
    if (!Api.isLoggedIn()) { window.location.href = 'login.html'; return; }
    try {
      const me = await Api.me(); hasKingdom = !!me.hasKingdom; uid = String((me.user && me.user.id) || 'u');
      consulta = !!(me.user && me.user.onboardingDone);
    } catch (e) { Api.clearSession(); window.location.href = 'login.html'; return; }
    try { const gd = await Api.guide(); Object.assign(window.KOT_FATOS || {}, gd.facts || {}); } catch (e) { /* sem fichas: aparecem como — */ }
    if (consulta) $('tpgSub').textContent = 'Você já concluiu o tutorial. Todas as abas estão abertas para consulta.';
    else loadVis();
    const sk = $('btnSkip'); if (consulta) sk.textContent = '↩ Voltar ao jogo'; sk.addEventListener('click', consulta ? toGame : skip);
    $('tpgPrev').addEventListener('click', () => go(cur - 1)); $('tpgNext').addEventListener('click', () => go(cur + 1));
    $('tutLoading').classList.add('hidden'); $('tpg').classList.remove('hidden');
    go(0);
  }
  boot();
})();
