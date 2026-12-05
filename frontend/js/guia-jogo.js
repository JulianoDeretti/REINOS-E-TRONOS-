// js/guia-jogo.js — Etapa 127: "Guia do jogo" no fim do painel Hoje: objetivo, primeiros passos (checklist), explicação de cada aba, estilos e fases,
// "se algo der errado", glossário e o tutorial do início do jogo completo (o mesmo texto do tutorial.html, em modo consulta).
(function () {
  'use strict';
  const G = window.KOT_GUIA, T = window.KOT_TUT; if (!G) return;
  const $ = (id) => document.getElementById(id);
  const LS = { get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem armazenamento */ } } };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const TABS = [['reino', '⭐ Para o seu reino'], ['objetivo', '🎯 Objetivo'], ['passos', '✅ Primeiros passos'], ['abas', '🧭 Cada aba'], ['estilos', '💡 Estilos e fases'], ['socorro', '🆘 Se der errado'], ['gloss', '📖 Glossário'], ['tutorial', '📜 Tutorial do início']];
  const S = { tab: LS.get('kot_gj_tab', 'reino'), data: null, pilar: LS.get('kot_gj_pilar', 'reino'), tut: 0, busca: '' };
  let root = null; const tele = (k, t) => { try { if (typeof Api !== 'undefined' && Api.guideEvent) Api.guideEvent(k, t); } catch { /* telemetria nunca atrapalha */ } }; let vistoEnviado = false;

  // Etapa 128: os passos se marcam sozinhos. O servidor olha o reino (construções, cidades, pesquisa...); só o que o jogo não vê
  // (ter aberto uma aba) vem do cliente, pelas abas visitadas. Nada de marcar à mão.
  const VIS = 'kot_gj_paineis'; const visitou = (...ps) => { const v = new Set(LS.get(VIS, [])); return ps.some((p) => v.has(p)); };
  function estado(id) {
    const d = S.data && S.data.progress && S.data.progress[id]; let done = !!(d && d.done === true);
    if (id === 'p11') done = visitou('governo', 'politica'); if (id === 'p12') done = visitou('diplomacia', 'mapa'); if (id === 'p13' && !done) done = visitou('campanha');
    return { done, have: d ? d.have : null, need: d ? d.need : null };
  }
  const resumoPasso = (e) => (e.need && !e.done ? ` · ${Math.min(e.have, e.need)} de ${e.need}` : '');
  function passos() {
    const est = G.PASSOS.map((p) => [p, estado(p.id)]); const n = est.filter(([, e]) => e.done).length;
    const aviso = S.data ? '' : '<p class="hint">Não consegui ler o estado do seu reino agora; a lista não está atualizando.</p>';
    return `<h3>✅ Seus primeiros passos</h3><p class="gj-resumo">Esta lista <b>se marca sozinha</b>: o jogo olha o seu reino e risca o que você já fez. Não é obrigatória, é um roteiro para quem quer saber “e agora?”. <b>${n} de ${G.PASSOS.length}</b> concluídos.</p>${aviso}<div class="gj-bar"><span style="width:${Math.round(100 * n / G.PASSOS.length)}%"></span></div>${est.map(([p, e]) => `<div class="gj-passo${e.done ? ' feito' : ''}" data-gj-passo="${p.id}" data-feito="${e.done ? 1 : 0}"><span class="gj-tick" aria-hidden="true">${e.done ? '✅' : '⬜'}</span><span><b>${esc(G.FILL(p.t))}</b><small>${esc(p.f)}${resumoPasso(e)}${e.done ? ' · feito' : ''}</small></span><button type="button" class="gj-ir" data-gj-ir="${esc(p.onde)}">Ir ▶</button></div>`).join('')}<p class="hint">Quer mais detalhe? A aba “Tutorial do início” tem o roteiro dos três primeiros meses, dia a dia.</p>`;
  }
  function reino() {
    const P = S.data && S.data.personal; if (!P) return '<h3>⭐ Para o seu reino</h3><p class="gj-resumo">Não consegui ler o seu reino agora. Tente de novo em instantes; enquanto isso, o resto do guia funciona normalmente.</p>';
    const est = G.PASSOS.map((p) => [p, estado(p.id)]); const feitos = est.filter(([, e]) => e.done).length; const prox = est.filter(([, e]) => !e.done).slice(0, 3);
    const sty = (G.ESTILOS || []).find((x) => x.id === P.estilo);
    const card = (t, body) => `<div class="gj-card"><h4>${t}</h4>${body}</div>`;
    const lista = (a) => (a && a.length ? `<ul>${a.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '');
    let h = `<h3>⭐ Guia do reino de ${esc(P.reino.nome)}</h3><p class="gj-resumo">Montado a partir do que você escolheu e do que já aconteceu no seu reino (dia ${P.reino.dia}). Muda conforme você joga.</p>`;
    h += card(`${P.governo.icone} ${esc(P.governo.nome)} — o seu governo`, `<p>${esc(P.governo.descricao)}</p>${lista(P.governo.tracos)}${P.governo.efeitos.length ? `<p><b>Efeito no jogo:</b> ${esc(P.governo.efeitos.join(', '))}.</p>` : ''}`);
    if (P.origem) h += card(`${P.origem.icone} ${esc(P.origem.nome)} — a sua origem`, `<p>${esc(P.origem.historia)}</p><p><b>Ganho:</b> ${esc(P.origem.bonus)}. <b>Custo:</b> ${esc(P.origem.custo)}.</p>`);
    if (P.tradicao) h += card(`${P.tradicao.icone} Tradição: ${esc(P.tradicao.nome)}`, `<p><b>Ganho:</b> ${esc(P.tradicao.bonus)}. <b>Custo:</b> ${esc(P.tradicao.custo)}.</p>`);
    if (P.cenario) h += card(`${P.cenario.icone} Cenário: ${esc(P.cenario.nome)}`, `<p><b>Meta:</b> ${esc(P.cenario.meta)} <small>(${esc(P.cenario.status)})</small></p>`);
    if (P.dicaTerreno) h += card('🗺️ O terreno da sua capital', `<p>${esc(P.dicaTerreno)}</p>`);
    if (P.alertas.length) h += card('⚠️ Atenção agora', `<ul>${P.alertas.map((a) => `<li>${a.icone} ${esc(a.texto)} <button type="button" class="gj-ir" data-gj-ir="${esc(a.onde)}">Ir ▶</button></li>`).join('')}</ul>`);
    h += card(`🧭 Próximos passos para você (${feitos} de ${G.PASSOS.length} feitos)`, prox.length ? `<ol>${prox.map(([p]) => `<li>${esc(G.FILL(p.t))} <button type="button" class="gj-ir" data-gj-ir="${esc(p.onde)}">Ir ▶</button></li>`).join('')}</ol>` : '<p>Você concluiu todos os primeiros passos. Agora é com você: escolha um estilo e persiga a Campanha.</p>');
    if (sty) h += card(`${sty.icon} Estilo que combina com o seu governo: ${esc(sty.nome)}`, `<p>${sty.ideia}</p><p><b>Caminho de vitória:</b> ${esc(sty.caminho)}</p><ol>${sty.passos.map((x) => `<li>${x}</li>`).join('')}</ol><p class="hint">${sty.aviso} É só uma sugestão: veja os outros estilos na aba “Estilos e fases”.</p>`);
    return h;
  }
  function abas() {
    const pl = G.PILARES.find((p) => p.id === S.pilar) || G.PILARES[0];
    return `<div class="gj-chips" role="tablist">${G.PILARES.map((p) => `<button type="button" role="tab" class="${p.id === pl.id ? 'on' : ''}" data-gj-pilar="${p.id}">${p.icon} ${esc(p.nome.replace(/ \(.*\)/, ''))}</button>`).join('')}</div>${G.htmlPilar(pl, true)}`;
  }
  function tutorial() {
    if (!T) return '<p class="hint">Tutorial indisponível.</p>';
    const all = T.MECH.concat([T.GUIDE]); const cur = all[S.tut] || all[0];
    return `<p class="gj-resumo">O mesmo tutorial que passa no início do jogo, para reler quando quiser. A versão em tela cheia está em <a href="tutorial.html" target="_blank" rel="noopener">tutorial.html</a>.</p><div class="gj-chips gj-chips-tut">${all.map((t, i) => `<button type="button" class="${i === S.tut ? 'on' : ''}" data-gj-tut="${i}">${t.icon} ${esc(t.title)}</button>`).join('')}</div><div class="gj-tut gj-tutbody">${cur.html}</div><div class="gj-nav"><button type="button" class="gj-ir" data-gj-tut="${Math.max(0, S.tut - 1)}" ${S.tut === 0 ? 'disabled' : ''}>◀ Anterior</button><button type="button" class="gj-ir" data-gj-tut="${Math.min(all.length - 1, S.tut + 1)}" ${S.tut === all.length - 1 ? 'disabled' : ''}>Próxima ▶</button></div>`;
  }
  function conteudo() {
    switch (S.tab) {
      case 'reino': return reino(); case 'passos': return passos(); case 'abas': return abas(); case 'estilos': return G.htmlEstilos(); case 'socorro': return G.htmlSocorro(true); case 'gloss': return G.htmlGlossario(); case 'tutorial': return tutorial();
      default: return G.htmlObjetivo() + '<p class="gj-resumo">Próximo passo: abra <b>✅ Primeiros passos</b> ou <b>🧭 Cada aba</b>.</p>';
    }
  }
  function aplicaBusca(body) {
    const q = S.busca.trim().toLowerCase(); body.querySelectorAll('.gj-card, dt, .gj-passo').forEach((el) => { el.style.display = !q || el.textContent.toLowerCase().includes(q) ? '' : 'none'; });
    body.querySelectorAll('dd').forEach((dd) => { const dt = dd.previousElementSibling; dd.style.display = dt && dt.style.display === 'none' ? 'none' : ''; });
  }
  let carregando = null;
  function carregar() {
    if (carregando) return carregando;
    carregando = (typeof Api !== 'undefined' && Api.guide ? Api.guide() : Promise.resolve(null)).then((d) => { if (d) { S.data = d; Object.assign(window.KOT_FATOS || {}, d.facts || {}); } }).catch(() => {}).then(() => { carregando = null; render(); });
    return carregando;
  }
  document.addEventListener('kot:panel', (e) => {
    const p = e.detail; const v = new Set(LS.get(VIS, [])); if (!v.has(p)) { v.add(p); LS.set(VIS, [...v]); }
    if (p === 'hoje') carregar(); else if (S.data) render();
  });
  function render() {
    if (!root) return; const body = root.querySelector('.gj-body'); body.innerHTML = window.KOT_FILL(conteudo()); root.querySelectorAll('[data-gj-tab]').forEach((b) => { b.classList.toggle('on', b.dataset.gjTab === S.tab); b.setAttribute('aria-selected', String(b.dataset.gjTab === S.tab)); });
    const bx = root.querySelector('.gj-busca'); if (bx) bx.style.display = ['tutorial', 'objetivo', 'reino'].includes(S.tab) ? 'none' : ''; aplicaBusca(body);
  }
  function go(panel) { const K = window.KOT; if (K && K.goToPanel) { K.goToPanel(panel); window.scrollTo({ top: 0, behavior: 'smooth' }); } }
  function build() {
    const host = document.querySelector('.dash-panel[data-panel="hoje"]'); if (!host || $('guiaJogo')) return;
    const box = document.createElement('div'); box.className = 'parchment-panel gj-panel'; box.id = 'guiaJogo';
    box.innerHTML = `<span class="panel-corner tl"></span><span class="panel-corner tr"></span><span class="panel-corner bl"></span><span class="panel-corner br"></span><h3>📚 Guia do jogo: como jogar, o que cada aba faz e o que fazer agora</h3><p class="gj-resumo">Perdido? Aqui está tudo explicado, com um botão para ir direto a cada lugar. Você pode ler no seu ritmo: nada aqui é obrigatório.</p><div class="gj-tabs" role="tablist" aria-label="Seções do guia">${TABS.map(([id, nome]) => `<button type="button" role="tab" data-gj-tab="${id}">${nome}</button>`).join('')}</div><div class="gj-busca"><input type="search" id="gjBusca" placeholder="🔎 Procurar neste guia (ex.: comida, guerra, imposto…)" aria-label="Procurar no guia"></div><div class="gj-body" role="tabpanel" tabindex="-1"></div>`;
    host.appendChild(box); root = box;
    if ('IntersectionObserver' in window) { const io = new IntersectionObserver((es) => { if (!vistoEnviado && es.some((e) => e.isIntersecting)) { vistoEnviado = true; io.disconnect(); tele('guia_visivel', S.tab); } }, { threshold: 0.3 }); io.observe(box); } // 1ª vez que o guia aparece na tela (pode ser só rolagem)
    if (!$('gjAviso')) { const av = document.createElement('div'); av.id = 'gjAviso'; av.className = 'gj-aviso'; av.innerHTML = '<span>📚 <b>Perdido ou com dúvida?</b> O guia completo (objetivo, o que cada aba faz, passo a passo e sugestões) está aqui embaixo.</span><button type="button" class="gj-ir" id="gjAvisoBtn">Ver o guia ▼</button>'; host.insertBefore(av, host.firstChild); $('gjAvisoBtn').addEventListener('click', () => { tele('guia_aviso_clicado', ''); box.scrollIntoView({ behavior: 'smooth', block: 'start' }); }); }
    box.addEventListener('click', (e) => {
      const t = e.target.closest('[data-gj-tab],[data-gj-pilar],[data-gj-tut],[data-gj-ir],[data-gj-dom]'); if (!t) return;
      if (t.dataset.gjTab) { S.tab = t.dataset.gjTab; tele('guia_aba', S.tab); LS.set('kot_gj_tab', S.tab); render(); }
      else if (t.dataset.gjPilar) { S.pilar = t.dataset.gjPilar; LS.set('kot_gj_pilar', S.pilar); render(); }
      else if (t.dataset.gjTut !== undefined) { S.tut = Number(t.dataset.gjTut); render(); box.scrollIntoView({ block: 'start' }); }
      else if (t.dataset.gjIr) { tele('guia_ir', t.dataset.gjIr); go(t.dataset.gjIr); }
      else if (t.dataset.gjDom) { const K = window.KOT; if (K && K.dominios) K.dominios.abrir('guerra'); }
    });
    box.addEventListener('input', (e) => { if (e.target.id === 'gjBusca') { S.busca = e.target.value; aplicaBusca(box.querySelector('.gj-body')); } });
    render(); carregar();
  }
  let tries = 0; const iv = setInterval(() => { tries++; if (document.querySelector('.dash-panel[data-panel="hoje"]')) { clearInterval(iv); build(); } else if (tries > 80) clearInterval(iv); }, 250);
  window.KOT = window.KOT || {}; window.KOT.guia = { render, abrir(tab) { if (tab) { S.tab = tab; LS.set('kot_gj_tab', tab); } build(); render(); go('hoje'); setTimeout(() => { const b = $('guiaJogo'); if (b) b.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 250); } };
})();
