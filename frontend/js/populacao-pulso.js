// js/populacao-pulso.js — Etapa 137: ícone 👥 no topo com o "Pulso da População": como o povo está, de relance e com números reais.
(function () {
  'use strict';
  const K = (window.KOT = window.KOT || {});
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n) => Number(n || 0).toLocaleString('pt-BR');
  const H = (title, what, purpose, how, up, down, affects) => ({ title, what, purpose, how, up, down, affects });
  const info = (k) => `<button type="button" class="info-btn" data-info="${k}" title="O que é isso?">ⓘ</button>`;
  Object.assign((window.KOT_DATA = window.KOT_DATA || {}).INFO = window.KOT_DATA.INFO || {}, {
    pulso: H('👥 Pulso da População', 'Um resumo de relance de como o povo está: humor geral, o que mais agrada e o que mais incomoda.', 'Você ver em segundos se o povo está feliz ou perto de se revoltar, sem abrir vários painéis.', 'Clique no ícone 👥 no topo. Ligue “Mostrar humor na cidade” para ver uma bolinha colorida sobre cada morador. Clique num morador para ver a ficha dele.', 'Humor verde/alto: mais estabilidade, crescimento e menos protestos.', 'Humor vermelho/baixo: protestos, fuga de gente e queda de produção.', 'Calculado com a felicidade, estabilidade, comida, impostos, desemprego, moradia e protestos reais do reino.'),
    pulso_humor: H('😊 Humor geral', 'A média do humor de uma amostra de 60 moradores, de 0 (revoltado) a 100 (radiante).', 'Dar um número único para “como o povo está”.', 'A barra colorida mostra quantos estão em cada faixa: radiante, contente, indiferente, descontente e revoltado.', 'Muitos moradores nas faixas verdes.', 'Muitos nas faixas laranja/vermelha: aja antes de virar protesto.', 'Média dos seis sentimentos de cada morador.'),
    pulso_temas: H('📊 Termômetros', 'Seis temas que formam o humor: barriga (comida), impostos, trabalho, moradia, segurança e fé no reino. O número ao lado é a % de moradores insatisfeitos.', 'Descobrir QUAL problema pesa mais.', 'Ache a barra mais vermelha e resolva aquilo primeiro: a seção “Dicas” diz como.', 'Barras acima de 60 são pontos fortes.', 'Barras abaixo de 40 são queixas do povo.', 'Cada tema vem de um dado real: comida, imposto, desemprego, casas, estabilidade e felicidade.'),
    pulso_classes: H('🏷️ Humor por classe', 'O humor médio de camponeses, artesãos, mercadores, nobres, guardas e plebeus.', 'Mostrar QUEM está insatisfeito: imposto alto irrita mercadores e nobres, fome atinge todos.', 'Cada ícone mostra a classe, quantas pessoas e o humor médio.', 'Classes felizes cooperam e produzem mais.', 'Uma classe revoltada pode causar protestos ou golpes.', 'As classes seguem a população real do seu reino.'),
  });
  let el = null, tm = 0, data = null;
  const col = (v) => (v >= 80 ? '#4cc86a' : v >= 62 ? '#a5d44a' : v >= 42 ? '#e8c24a' : v >= 24 ? '#ef8a3c' : '#e5484d');
  const valc = (v) => (v >= 60 ? '#4cc86a' : v >= 40 ? '#e8c24a' : '#e5484d');
  const BANDS = [['radiante', 'Radiante', '#4cc86a'], ['contente', 'Contente', '#a5d44a'], ['neutro', 'Indiferente', '#e8c24a'], ['descontente', 'Descontente', '#ef8a3c'], ['furioso', 'Revoltado', '#e5484d']];

  function render() {
    if (!el || !data) return; const d = data;
    const tot = Object.values(d.bands).reduce((a, b) => a + b, 0) || 1;
    el.querySelector('.pp-body').innerHTML = `
      <div class="pp-top"><div class="pp-face" style="border-color:${col(d.avg)}">${d.emoji}</div><div><b>${esc(d.bandLabel)}</b> <span class="pp-n" style="color:${col(d.avg)}">${d.avg}/100</span> ${info('pulso_humor')}<small>${fmt(d.total)} habitantes · felicidade ${d.happiness} · estabilidade ${d.stability}${d.protests ? ` · 🔥 ${d.protests} protesto(s)` : ''}</small></div></div>
      <div class="pp-hist" title="Quantos moradores em cada faixa de humor">${BANDS.map(([k, l, c]) => `<i style="flex:${Math.max(d.bands[k], 0.0001)};background:${c}" title="${l}: ${Math.round(d.bands[k] * 100 / tot)}%">${d.bands[k] ? Math.round(d.bands[k] * 100 / tot) + '%' : ''}</i>`).join('')}</div>
      <div class="pp-leg">${BANDS.map(([k, l, c]) => `<span><i style="background:${c}"></i>${l}</span>`).join('')}</div>
      <div class="pp-sec"><b>📊 Termômetros ${info('pulso_temas')}</b>${d.topics.map((t) => `<div class="pp-row"><span>${t.icon} ${esc(t.label)}</span><div class="pp-bar"><i style="width:${t.value}%;background:${valc(t.value)}"></i></div><em>${t.value}</em><small>${t.unhappy}% insatisf.</small></div>`).join('')}</div>
      <div class="pp-sec"><b>🏷️ Por classe ${info('pulso_classes')}</b><div class="pp-cls">${d.byClass.map((c) => `<div class="pp-c" title="${esc(c.label)}: ${fmt(c.count)} pessoas"><span>${c.icon}</span><small>${esc(c.label)}</small><b style="color:${c.mood == null ? '#aaa' : valc(c.mood)}">${c.mood == null ? '–' : c.mood}</b><small>${fmt(c.count)}</small></div>`).join('')}</div></div>
      ${d.complaints.length ? `<div class="pp-sec"><b>😟 Queixas</b> ${d.complaints.map((t) => `<span class="pp-tag bad">${t.icon} ${esc(t.label)}</span>`).join('')}</div>` : ''}
      ${d.praises.length ? `<div class="pp-sec"><b>😊 Elogios</b> ${d.praises.map((t) => `<span class="pp-tag good">${t.icon} ${esc(t.label)}</span>`).join('')}</div>` : ''}
      <div class="pp-sec"><b>💡 Dicas</b>${d.tips.map((t) => `<div class="pp-tip">${esc(t)}</div>`).join('')}</div>
      <label class="pp-chk"><input type="checkbox" id="ppOverlay" ${K.povo && K.povo.overlayOn() ? 'checked' : ''}> Mostrar humor sobre cada morador na cidade</label>
      <div class="pp-btns"><button type="button" class="pv-b" id="ppPanel">👥 Abrir painel População</button><button type="button" class="pv-b" id="ppCity">🏙️ Ver a cidade e clicar nos moradores</button></div>`;
  }

  async function load() { try { data = await Api.getPulse(); render(); } catch { if (el) el.querySelector('.pp-body').innerHTML = '<p>Não foi possível carregar agora.</p>'; } }
  function build() {
    if (el) return el;
    el = document.createElement('div'); el.id = 'pulsoPop'; el.className = 'pp-pop hidden'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Pulso da População');
    el.innerHTML = `<div class="pp-head"><b>👥 Pulso da População ${info('pulso')}</b><button type="button" class="pv-x" id="ppClose" aria-label="Fechar">✕</button></div><div class="pp-body">Carregando…</div>`;
    el.addEventListener('click', (e) => {
      if (e.target.closest('#ppClose')) return close();
      if (e.target.closest('#ppPanel')) { close(); if (K.goToPanel) K.goToPanel('populacao'); return; }
      if (e.target.closest('#ppCity')) { close(); if (K.goToPanel) K.goToPanel('painel'); return; }
    });
    el.addEventListener('change', (e) => { if (e.target.id === 'ppOverlay' && K.povo) { K.povo.setOverlay(e.target.checked); if (e.target.checked && K.goToPanel) { /* o jogador já vê a cidade no painel principal */ } } });
    document.body.appendChild(el); return el;
  }
  function open() { build().classList.remove('hidden'); load(); clearInterval(tm); tm = setInterval(load, 20000); const b = document.getElementById('pulsoBtn'); if (b) b.classList.add('on'); }
  function close() { if (el) el.classList.add('hidden'); clearInterval(tm); const b = document.getElementById('pulsoBtn'); if (b) b.classList.remove('on'); }
  const toggle = () => (el && !el.classList.contains('hidden') ? close() : open());

  function mount() {
    const ref = document.getElementById('uxHelpBtn'); if (!ref) return false; if (document.getElementById('pulsoBtn')) return true;
    const b = document.createElement('button'); b.className = 'ux-btn'; b.id = 'pulsoBtn'; b.type = 'button'; b.title = 'Pulso da População: como o povo está'; b.setAttribute('aria-label', 'Pulso da População'); b.textContent = '👥';
    b.addEventListener('click', toggle); ref.parentNode.insertBefore(b, ref); return true;
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && el && !el.classList.contains('hidden')) close(); });
  K.pulso = { open, close, toggle };
  let n = 0; const iv = setInterval(() => { if (mount() || ++n > 40) clearInterval(iv); }, 250);
})();
