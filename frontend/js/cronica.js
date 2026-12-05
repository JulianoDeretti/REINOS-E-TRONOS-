// js/cronica.js — Etapa 106: CRÔNICA DO MUNDO (painel Mundo). Mostra o humor de cada reino de IA (calmo, em protesto, em tumulto, em revolta), a última decisão dele e tudo o que o mundo fez,
// do mais recente ao mais antigo, com filtros. Os dados vêm de /api/world/mind e /api/world/chronicle (por mundo de jogador).
(function () {
  const K = window.KOT; const API = (typeof Api !== 'undefined' ? Api : window.Api); if (!K || !API) return; const esc = K.escapeHtml; let busy = false; let filtro = 'todos', reino = '', limite = 40, dados = null;
  const TIPOS = { revolta_vitoriosa: ['🔥', 'Revoluções', 'rev'], revolta_esmagada: ['⚔️', 'Revoltas esmagadas', 'rev'], tumultos: ['🔥', 'Tumultos', 'prot'], protestos: ['✊', 'Protestos', 'prot'], crise: ['⚠️', 'Crises', 'prot'], calma: ['🕊️', 'Calma', 'prot'], alianca: ['🤝', 'Alianças', 'dip'],
    armar: ['🛡️', 'Armamento', 'dec'], pesquisar: ['🔬', 'Pesquisa', 'dec'], comerciar: ['💰', 'Comércio', 'dec'], reformar: ['📜', 'Reformas', 'dec'], reprimir: ['⛓️', 'Repressão', 'dec'], distrair: ['🎯', 'Hostilidade externa', 'dec'], conceder: ['🤲', 'Concessões', 'dec'] };
  const FILTROS = [['todos', 'Tudo'], ['rev', '🔥 Revoltas'], ['prot', '✊ Protestos'], ['dec', '🧠 Decisões'], ['dip', '🤝 Alianças']];
  const MOOD = { 0: ['calmo', '#2a7a3b'], 1: ['em protesto', '#b8860b'], 2: ['em tumulto', '#c0662a'], 3: ['em revolta', '#b3261e'] };
  const ano = (dia) => Math.floor((dia - 1) / 400) + 1;
  async function render() {
    const sec = document.querySelector('.dash-panel[data-panel="mundo"]'); if (!sec || busy) return; busy = true;
    try {
      let card = document.getElementById('cronicaCard'); if (!card) { card = document.createElement('div'); card.id = 'cronicaCard'; card.className = 'parchment-panel'; card.innerHTML = '<span class="panel-corner tl"></span><span class="panel-corner tr"></span><span class="panel-corner bl"></span><span class="panel-corner br"></span><div id="cronicaBody"></div>'; sec.appendChild(card); }
      const [m, c] = await Promise.all([API.worldMind(), API.worldChronicle(200)]); dados = { reinos: m.kingdoms, itens: c.chronicle }; draw();
    } catch (e) { const b = document.getElementById('cronicaBody'); if (b) b.innerHTML = `<h3>📜 Crônica do mundo</h3><p class="hint">Não foi possível consultar a crônica agora.</p>`; } finally { busy = false; }
  }
  function draw() {
    const body = document.getElementById('cronicaBody'); if (!body || !dados) return; const { reinos, itens } = dados;
    const lista = itens.filter((i) => (!reino || i.aiName === reino) && (filtro === 'todos' || (TIPOS[i.kind] || [])[2] === filtro)); const mostrados = lista.slice(0, limite);
    body.innerHTML = `<h3>📜 Crônica do mundo</h3><p class="hint">O que os reinos vizinhos decidiram, onde o povo foi às ruas e quem caiu. Cada reino pensa por conta própria, e <strong>nem sempre escolhe bem</strong>.</p>
      <div id="cronMood" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px;margin:8px 0">${reinos.map((r) => { const [rot, cor] = MOOD[r.stage || 0]; const sel = reino === r.name; return `<button type="button" class="w-card" data-reino="${esc(r.name)}" aria-pressed="${sel}" style="text-align:left;cursor:pointer;${sel ? 'outline:2px solid #c9a227;' : ''}"><span style="display:inline-flex;align-items:center;gap:6px">${KOTBanner.aiIcon(r, { suf: "c" })}<strong>${esc(r.name)}</strong></span><br><span style="color:${cor};font-weight:600">● ${rot}</span>${r.revolts ? ` · ${r.revolts} revolta(s)` : ''}<br><span class="hint">${esc(r.personality || '')}${r.lastAction ? ' · última decisão: ' + esc(r.lastAction.text) : ''}</span></button>`; }).join('')}</div>
      <div class="chip-row" id="cronFiltros" role="group" aria-label="Filtros da crônica" style="display:flex;flex-wrap:wrap;gap:6px;margin:6px 0">${FILTROS.map(([k, n]) => `<button type="button" class="btn btn-ghost btn-sm" data-filtro="${k}" aria-pressed="${filtro === k}" style="${filtro === k ? 'outline:2px solid #c9a227' : ''}">${n}</button>`).join('')}${reino ? `<button type="button" class="btn btn-secondary btn-sm" id="cronLimpar">Tirar o filtro de ${esc(reino)}</button>` : ''}<button type="button" class="btn btn-ghost btn-sm" id="cronAtualizar">↻ Atualizar</button></div>
      <ol id="cronLista" style="list-style:none;margin:0;padding:0">${mostrados.length ? mostrados.map((i) => { const t = TIPOS[i.kind] || ['•', i.kind, 'dec']; return `<li data-kind="${esc(i.kind)}" style="padding:6px 0;border-bottom:1px solid rgba(0,0,0,.12)"><span class="hint">Ano ${ano(i.day)} · dia ${i.day}</span><br><span aria-hidden="true">${t[0]}</span> ${esc(i.text)}</li>`; }).join('') : '<li class="hint" style="padding:8px 0">Nada para mostrar ainda. Avance alguns dias: os reinos decidem a cada 20 dias.</li>'}</ol>
      ${lista.length > limite ? `<p><button type="button" class="btn btn-secondary btn-sm" id="cronMais">Mostrar mais (${lista.length - limite} restantes)</button></p>` : ''}`;
    body.querySelectorAll('[data-reino]').forEach((b) => b.addEventListener('click', () => { reino = reino === b.dataset.reino ? '' : b.dataset.reino; limite = 40; draw(); }));
    body.querySelectorAll('[data-filtro]').forEach((b) => b.addEventListener('click', () => { filtro = b.dataset.filtro; limite = 40; draw(); }));
    const l = document.getElementById('cronLimpar'); if (l) l.addEventListener('click', () => { reino = ''; draw(); }); document.getElementById('cronAtualizar').addEventListener('click', render); const mais = document.getElementById('cronMais'); if (mais) mais.addEventListener('click', () => { limite += 40; draw(); });
  }
  document.addEventListener('kot:panel', (e) => { if (e.detail === 'mundo') setTimeout(render, 80); });
})();
