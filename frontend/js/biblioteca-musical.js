// js/biblioteca-musical.js — Etapa 119: BIBLIOTECA DE MÚSICAS. Botão ♪ flutuante que abre a lista das 32 faixas (originais, sintetizadas no navegador).
// Modos: Automática (o reino escolhe pela situação), Faixa fixa, Em ordem e Aleatória (troca a cada ~1,5 min). A escolha fica salva neste navegador.
(function () {
  const K = window.KOT; const M = window.KOTMusic; if (!K || !M || !K.audio) return; const esc = K.escapeHtml || ((s) => String(s));
  const GRUPOS = [
    ['✨ Magia e mistério', ['runas', 'torre', 'portal', 'cristal', 'magia', 'reliquia', 'eclipse', 'estrelas', 'misterio', 'sagrado']],
    ['🏰 Reino e cerimônia', ['calmo', 'coroacao', 'vitoria', 'aurora', 'taverna', 'mercado', 'colheita', 'forja']],
    ['⚔️ Guerra e tensão', ['guerra', 'duelo', 'dragao', 'tenso', 'revolta', 'peste', 'luto']],
    ['🌍 Terras e estações', ['floresta', 'estrada', 'mar', 'montanha', 'deserto', 'primavera', 'inverno']],
  ];
  const INST = { flute: 'flauta', lute: 'alaúde', harp: 'harpa', violin: 'violino', horn: 'trompa', organ: 'órgão', bell: 'sinos', choir: 'coro', cello: 'violoncelo', pad: 'pad' };
  const keys = () => Object.keys(M.MOODS); let aberto = false;
  const prefs = () => K.audio.state().prefs;
  const atual = () => { const c = M.current && M.current(); return c ? c.mood : ''; };
  const lead = (k) => INST[(M.MOODS[k].orch || {}).lead || 'flute'] || 'flauta';
  function montar() {
    if (document.getElementById('bibMusica')) return;
    const ref = document.getElementById('uxThemeBtn'); /* botão 🌙 da barra superior: o ♪ entra ao lado dele */
    if (!ref && document.readyState === 'loading') return;
    const w = document.createElement('div'); w.id = 'bibMusica'; w.className = 'bib-musica' + (ref ? ' na-barra' : '');
    w.innerHTML = `<button type="button" id="bibBtn" class="${ref ? ref.className : 'bib-btn'}" aria-expanded="false" aria-controls="bibPainel" aria-label="Abrir biblioteca de músicas" title="Músicas (${keys().length} faixas)">🎵</button>
      <section id="bibPainel" class="bib-painel hidden" aria-label="Biblioteca de músicas" role="region"></section>`;
    if (ref && ref.parentNode) ref.parentNode.insertBefore(w, ref); else document.body.appendChild(w);
    document.getElementById('bibBtn').addEventListener('click', alternar);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && aberto) alternar(); });
    document.addEventListener('kot:audio', () => { if (aberto) atualizar(); });
    setInterval(() => { if (aberto && !document.hidden) atualizarAgora(); }, 2000);
  }
  function alternar() { aberto = !aberto; const p = document.getElementById('bibPainel'); p.classList.toggle('hidden', !aberto); const b = document.getElementById('bibBtn'); b.setAttribute('aria-expanded', String(aberto)); if (aberto) { desenhar(); } }
  function atualizarAgora() { const n = document.getElementById('bibAgora'); if (!n) return; const p = prefs(); const k = atual(); const nome = k && M.MOODS[k] ? M.MOODS[k].name : '—'; n.textContent = p.musicOn ? `Tocando: ${nome}` : 'Música desligada'; document.querySelectorAll('#bibLista [data-faixa]').forEach((li) => li.classList.toggle('tocando', p.musicOn && li.dataset.faixa === k)); }
  function atualizar() { const p = prefs(); const m = document.getElementById('bibModo'); if (m) m.value = p.playlist || 'auto'; const v = document.getElementById('bibVol'); if (v && document.activeElement !== v) v.value = String(Math.round((p.music || 0.35) * 100)); atualizarAgora(); }
  function vizinha(delta) { const ks = keys(); const k = atual() || prefs().track; let i = ks.indexOf(k); i = i < 0 ? 0 : (i + delta + ks.length) % ks.length; K.audio.escolher(ks[i]); setTimeout(atualizar, 80); }
  function desenhar() {
    const p = document.getElementById('bibPainel'); const pr = prefs();
    p.innerHTML = `<header class="bib-topo"><strong>🎵 Músicas <span class="hint">(${keys().length} faixas originais)</span></strong><button type="button" class="bib-x" id="bibFechar" aria-label="Fechar biblioteca">✕</button></header>
      <p id="bibAgora" class="bib-agora" role="status" aria-live="polite"></p>
      <div class="bib-ctrl"><button type="button" id="bibAnt" aria-label="Faixa anterior">⏮</button><button type="button" id="bibParar" aria-label="Parar música">⏹</button><button type="button" id="bibProx" aria-label="Próxima faixa">⏭</button>
        <label>Modo <select id="bibModo" aria-label="Modo de reprodução"><option value="auto">Automática (o reino escolhe)</option><option value="fixa">Faixa fixa</option><option value="ordem">Em ordem</option><option value="aleatoria">Aleatória</option></select></label>
        <label>Volume <input id="bibVol" type="range" min="0" max="100" value="${Math.round((pr.music || 0.35) * 100)}" aria-label="Volume da música"></label></div>
      <div id="bibLista" class="bib-lista">${GRUPOS.map(([nome, ks]) => `<h4>${esc(nome)}</h4><ul>${ks.filter((k) => M.MOODS[k]).map((k) => `<li data-faixa="${esc(k)}"><button type="button" class="bib-faixa" data-tocar="${esc(k)}" aria-label="Tocar ${esc(M.MOODS[k].name)}"><span class="bib-play">▶</span><span class="bib-nome">${esc(M.MOODS[k].name)}</span><span class="bib-meta">${lead(k)} · ${M.MOODS[k].bpm} bpm</span></button></li>`).join('')}</ul>`).join('')}</div>
      <p class="hint">Todas as faixas são compostas e sintetizadas aqui no navegador (sem arquivos e sem direitos autorais). A tecla M liga e desliga o som.</p>`;
    p.querySelector('#bibFechar').addEventListener('click', alternar);
    p.querySelectorAll('[data-tocar]').forEach((b) => b.addEventListener('click', () => { K.audio.escolher(b.dataset.tocar); setTimeout(atualizar, 80); }));
    p.querySelector('#bibProx').addEventListener('click', () => vizinha(1)); p.querySelector('#bibAnt').addEventListener('click', () => vizinha(-1));
    p.querySelector('#bibParar').addEventListener('click', () => { K.audio.parar(); setTimeout(atualizar, 80); });
    p.querySelector('#bibModo').addEventListener('change', (e) => { K.audio.modo(e.target.value); setTimeout(atualizar, 80); });
    p.querySelector('#bibVol').addEventListener('input', (e) => K.audio.set('music', Number(e.target.value) / 100));
    atualizar();
  }
  window.KOT.biblioteca = { abrir: () => { if (!aberto) alternar(); }, fechar: () => { if (aberto) alternar(); }, faixas: keys };
  document.addEventListener('DOMContentLoaded', () => setTimeout(montar, 0)); if (document.readyState !== 'loading') setTimeout(montar, 400); setTimeout(montar, 1500); /* a barra de ferramentas é criada por ux.js; tenta de novo se ainda não existir */
})();
