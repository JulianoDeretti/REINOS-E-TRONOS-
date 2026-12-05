// js/cidade-hub.js — Etapa 129: a Cidade 2D como HUB. Clicar numa construção abre o painel daquele assunto (Governo, Exército, Religião…; a Taverna abre os Rumores)
// e uma faixa de "vida da cidade" mostra o que está acontecendo (fome, inverno, povo inquieto, audiência esperando). Atualiza no evento kot:refreshed (sem timers).
(function () {
  'use strict';
  const K = () => window.KOT || {};
  const PAINEL = { governo: ['governo', '🏛️ Governo'], militar: ['exercito', '⚔️ Exército'], religiao: ['religiao', '⛪ Religião'], cultura: ['cultura', '🎭 Cultura'], conhecimento: ['tecnologia', '🔬 Tecnologia'], policia: ['seguranca', '🛡️ Segurança'], magia: ['magia', '🔮 Magia'], comercio: ['economia', '💰 Economia'], exploracao: ['exploracao', '🧭 Exploração'], infraestrutura: ['infra', '🛤️ Infraestrutura'] };
  const TRONO = /^(castelo|palacio|salao_trono|salao_conselho)/; const TAVERNA = /^(taverna|estalagem)/;
  function destino(b) {
    const key = String((b && b.key) || ''), cat = String((b && b.category) || '');
    if (TAVERNA.test(key)) return { tipo: 'trono', aba: 'rumores', rotulo: '🍺 Rumores da Taverna' };
    if (TRONO.test(key)) return { tipo: 'trono', aba: 'audiencia', rotulo: '👑 Sala do Trono' };
    const p = PAINEL[cat]; return p ? { tipo: 'painel', painel: p[0], rotulo: p[1] } : null;
  }
  const livre = (painel) => { const n = document.querySelector(`.nav-item[data-panel="${painel}"]`); return !!n && !n.classList.contains('vivo-locked') && !!document.querySelector(`.dash-panel[data-panel="${painel}"]`); };
  // devolve true se tratou o clique (a Cidade 2D só abre "Construções" quando devolve false)
  function rotear(b) {
    const d = destino(b); if (!d) return false; const k = K(); if (!k.goToPanel) return false;
    if (d.tipo === 'trono') { k.goToPanel('hoje'); if (window.KOT_THRONE) window.KOT_THRONE.abrir(d.aba); else return false; }
    else { if (!livre(d.painel)) { if (k.showToast) k.showToast(`🔒 ${d.rotulo} ainda não foi liberado: ${b.name} abre em Construções.`); return false; } k.goToPanel(d.painel); }
    if (k.showToast) k.showToast(`${(b && b.icon) || '🏠'} ${b.name}: abrindo ${d.rotulo}.`); return true;
  }
  function chips() {
    const k = K(), st = k.state && k.state.kingdom; const out = []; if (!st) return out;
    if (st.season === 'inverno') out.push({ t: '❄️ Inverno', d: 'A produção cai e o consumo sobe. Veja a Economia.', p: 'economia' });
    if (Number(st.stability) < 40) out.push({ t: '✊ Povo inquieto', d: 'Estabilidade baixa: protestos e crimes. Veja a Política.', p: 'politica', alerta: true });
    if (Number(st.happiness) < 35) out.push({ t: '😠 Povo descontente', d: 'Felicidade baixa. Festas e impostos ajudam.', p: 'festas', alerta: true });
    const e = window.__trEmg; if (e && e.fome) out.push({ t: '🌾 Fome à vista', d: 'A comida está acabando. Abra os decretos de emergência.', trono: 'emergencia', alerta: true }); if (e && e.invasao) out.push({ t: '⚔️ Sob ataque', d: 'Houve defesa recente. Veja o Exército.', p: 'exercito', alerta: true });
    if (window.__trAud) out.push({ t: '👑 Audiência esperando', d: 'Alguém pede para ser ouvido na Sala do Trono.', trono: 'audiencia' });
    return out;
  }
  function pintar() {
    const card = document.getElementById('cidade2d') && document.getElementById('cidade2d').closest('.parchment-panel'); if (!card) return; let faixa = document.getElementById('c2dVida');
    if (!faixa) { faixa = document.createElement('div'); faixa.id = 'c2dVida'; faixa.className = 'c2d-vida'; faixa.setAttribute('role', 'status'); const topo = card.querySelector('.c2d-top'); if (topo) topo.after(faixa); else card.prepend(faixa); faixa.addEventListener('click', (ev) => { const c = ev.target.closest('[data-vp],[data-vt]'); if (!c) return; if (c.dataset.vt && window.KOT_THRONE) { K().goToPanel('hoje'); window.KOT_THRONE.abrir(c.dataset.vt); } else if (c.dataset.vp && livre(c.dataset.vp)) K().goToPanel(c.dataset.vp); }); }
    const l = chips(); faixa.hidden = !l.length; faixa.innerHTML = l.map((c) => `<button type="button" class="c2d-chip ${c.alerta ? 'alerta' : ''}" ${c.p ? `data-vp="${c.p}"` : `data-vt="${c.trono}"`} title="${c.d.replace(/"/g, '&quot;')}">${c.t}</button>`).join('');
  }
  async function atualizar() {
    try { if (typeof Api !== 'undefined' && Api.throne) { const [e, a] = await Promise.all([Api.throne('emergency').catch(() => null), Api.throne('audience').catch(() => null)]); window.__trEmg = e && e.crisis; window.__trAud = !!(a && a.pending); } } catch { /* sem dados: só os chips locais */ }
    pintar();
  }
  document.addEventListener('kot:refreshed', atualizar); document.addEventListener('kot:panel', (e) => { if (e.detail === 'painel') atualizar(); });
  window.KOT = Object.assign(window.KOT || {}, { cidadeHub: { rotear, destino, chips } });
})();
