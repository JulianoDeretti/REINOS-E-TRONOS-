// js/throne.js — Etapa 129: SALA DO TRONO no painel Hoje: audiências, decretos de emergência, rumores da taverna e a crônica do reinado.
// Só mostra o que importa: cada aba tem um selo quando pede a sua atenção.
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const api = (path, opts) => (typeof Api !== 'undefined' && Api.throne ? Api.throne(path, opts) : Promise.reject(new Error('sem API')));
  const S = { tab: 'audiencia', aud: null, emg: null, rum: null, leg: null, msg: '', box: null };
  const TABS = [['audiencia', '👑 Audiência'], ['emergencia', '🚨 Emergência'], ['rumores', '🍺 Rumores'], ['cronica', '📜 Crônica']];
  const badge = (t) => (t === 'audiencia' && S.aud && S.aud.pending ? ' <span class="tr-badge" aria-label="há um pedido de audiência">●</span>' : t === 'emergencia' && S.emg && S.emg.crisis && S.emg.crisis.any ? ' <span class="tr-badge tr-red" aria-label="o reino está em crise">●</span>' : '');

  function audiencia() {
    const a = S.aud; if (!a) return '<p class="hint">Carregando…</p>';
    const hist = (a.history || []).filter((h) => h.status !== 'pendente').slice(0, 3).map((h) => `<li><b>${esc(h.title)}</b> — ${h.status === 'decidida' ? esc(h.outcome || '') : '<i>esquecida</i>'}</li>`).join('');
    if (!a.pending) return `<p class="tr-quiet">🪑 Ninguém pede audiência agora. ${a.nextInDays ? `O próximo pedido deve chegar em cerca de ${a.nextInDays} dia(s).` : 'Avance o tempo e logo alguém bate à porta.'}</p>${hist ? `<h4>Últimas audiências</h4><ul class="tr-list">${hist}</ul>` : ''}`;
    const p = a.pending;
    return `<div class="tr-card"><div class="tr-person"><span class="tr-ico" aria-hidden="true">${esc(p.person.icon)}</span><div><b>${esc(p.person.name)}</b><br><small>${esc(p.person.role)} · prazo: ${p.daysLeft} dia(s)</small></div></div><h4>${esc(p.title)}</h4><p>${esc(p.ask)}</p>
      <div class="tr-choices">${p.choices.map((c) => `<button type="button" class="tr-choice ${c.trait ? 'trait' : ''}" data-aud="${esc(p.id)}" data-choice="${esc(c.key)}"><span>${esc(c.label)}</span><small>${esc(c.hint || 'sem custo nem ganho')}</small></button>`).join('')}</div></div>${hist ? `<h4>Últimas audiências</h4><ul class="tr-list">${hist}</ul>` : ''}`;
  }
  function emergencia() {
    const e = S.emg; if (!e) return '<p class="hint">Carregando…</p>'; const c = e.crisis;
    const flags = [c.fome ? `🌾 fome em ~${c.foodDays} dia(s)` : '', c.falencia ? `💰 falência (${c.gold} de ouro)` : '', c.invasao ? '⚔️ invasão recente' : ''].filter(Boolean);
    const debts = (e.debts || []).map((d) => `<li>🕶️ Você deve <b>${d.amount}</b> ao submundo em ${d.daysLeft} dia(s) (dia ${d.dueDay}).</li>`).join('');
    return `<p class="${c.any ? 'tr-alert' : 'tr-quiet'}">${c.any ? `🚨 O reino está em crise: ${esc(flags.join(' · '))}.` : '✅ Nenhuma crise grave agora. Estes decretos ficam trancados; são o botão de pânico para quando for preciso.'}</p>${debts ? `<ul class="tr-list">${debts}</ul>` : ''}
      <div class="tr-decrees">${e.decrees.map((d) => `<div class="tr-card ${d.available ? '' : 'off'}"><h4>${esc(d.icon)} ${esc(d.name)}</h4><p>${esc(d.desc)}</p><p class="tr-cost"><b>Custo político:</b> ${esc(d.cost)}</p>${d.available ? `<button type="button" class="btn btn-sm" data-decree="${esc(d.key)}">Decretar</button>` : `<small class="hint">🔒 ${esc(d.why)}</small>`}</div>`).join('')}</div>`;
  }
  function rumores() {
    const r = S.rum; if (!r) return '<p class="hint">Carregando…</p>';
    return `<p class="tr-quiet">🍺 Informantes contam o que os reinos vizinhos andam fazendo. Tudo vem de fatos do mundo (nada é inventado), mas eles não adivinham o futuro. Restam <b>${r.buysLeftToday}</b> conversa(s) hoje.</p>
      <div class="tr-buy">${r.tiers.map((t) => `<button type="button" class="btn btn-sm" data-rumor="${esc(t.key)}" ${t.canAfford && r.buysLeftToday > 0 ? '' : 'disabled'}>${esc(t.icon)} ${esc(t.name)} (${t.cost} 💰)</button> <small class="hint">${esc(t.desc)}</small>`).join('<br>')}</div>
      ${r.history.length ? `<h4>O que se ouviu</h4><ul class="tr-list">${r.history.map((h) => `<li><small>dia ${h.day}</small> ${esc(h.text)}</li>`).join('')}</ul>` : ''}`;
  }
  function brasao(b) {
    const bg = b.background || '#7a5418', bg2 = b.background2 || '#f1d27a'; let pat = '';
    if (b.pattern === 'stripes') pat = `<rect x="20" y="0" width="20" height="100" fill="${esc(bg2)}"/><rect x="60" y="0" width="20" height="100" fill="${esc(bg2)}"/>`;
    else if (b.pattern === 'cross') pat = `<rect x="40" y="0" width="20" height="100" fill="${esc(bg2)}"/><rect x="0" y="40" width="100" height="20" fill="${esc(bg2)}"/>`;
    else if (b.pattern === 'diagonal') pat = `<polygon points="0,0 100,0 0,100" fill="${esc(bg2)}"/>`;
    return `<svg class="tr-brasao" viewBox="0 0 100 120" role="img" aria-label="Brasão do reino"><defs><clipPath id="trShield"><path d="M5 5 H95 V60 Q95 100 50 117 Q5 100 5 60 Z"/></clipPath></defs><g clip-path="url(#trShield)"><rect width="100" height="120" fill="${esc(bg)}"/>${pat}</g><path d="M5 5 H95 V60 Q95 100 50 117 Q5 100 5 60 Z" fill="none" stroke="#3b2a10" stroke-width="4"/><text x="50" y="68" font-size="40" text-anchor="middle" dominant-baseline="middle">${esc(b.symbol || '👑')}</text></svg>`;
  }
  function cronica() {
    const l = S.leg; if (!l) return '<p class="hint">Carregando a crônica…</p>'; const st = l.stats;
    return `<article class="tr-chron" id="trChron"><header>${brasao(l.kingdom.banner)}<div><h3>${esc(l.kingdom.name)}</h3><p class="tr-title">${esc(l.title)}</p><small>${esc(l.titleWhy)} · ${l.years} ano(s) de reinado (dia ${l.day})</small></div></header>
      <div class="tr-stats"><span>👥 ${st.pop} habitantes</span><span>🗺️ ${st.lands} regiões</span><span>🏙️ ${st.cities} cidades</span><span>🏛️ ${st.buildings} construções</span><span>🔬 ${st.techs} tecnologias</span><span>⚔️ ${st.attacks} ataques (${st.wins} vitórias)</span><span>👑 ${st.rulers} governante(s)</span></div>
      ${l.longestRuler ? `<p>🕰️ Governante mais longevo: <b>${esc(l.longestRuler.name)}</b>, ${l.longestRuler.age} anos${l.longestRuler.alive ? ' (ainda reina)' : ''}.</p>` : ''}
      <h4>Cinco marcos do reinado</h4><ol class="tr-list">${l.marcos.length ? l.marcos.map((m) => `<li>${esc(m.icon)} <small>ano ${m.year}</small> ${esc(m.title)}</li>`).join('') : '<li class="hint">Ainda sem marcos: avance o tempo.</li>'}</ol>
      <canvas id="trMap" class="tr-map" aria-label="Mapa final: seu território em dourado" role="img"></canvas>
      ${l.otherTitles && l.otherTitles.length ? `<p class="hint">Quase ganhou: ${l.otherTitles.map((o) => esc(o.title)).join(', ')}.</p>` : ''}</article>
      <div class="tr-actions"><button type="button" class="btn btn-sm" id="trPng">🖼️ Baixar imagem</button> <button type="button" class="btn btn-sm" id="trCopy">📋 Copiar texto</button></div>`;
  }
  const COL = { m: '#d4a72c', a: '#8a5a44', '.': '#b9c79a', '~': '#4a79a8' };
  function drawMap(cv, map, size) { if (!cv || !map || !map.length) return; const w = map[0].length, h = map.length; const px = Math.max(1, Math.floor(size / Math.max(w, h))); cv.width = w * px; cv.height = h * px; const g = cv.getContext('2d'); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { g.fillStyle = COL[map[y][x]] || '#000'; g.fillRect(x * px, y * px, px, px); } }
  function textoCronica(l) { const st = l.stats; return [`📜 ${l.kingdom.name} — ${l.title}`, l.titleWhy, `${l.years} ano(s) de reinado · ${st.pop} habitantes · ${st.lands} regiões · ${st.cities} cidades · ${st.attacks} ataques`, ...l.marcos.map((m) => `${m.icon} (ano ${m.year}) ${m.title}`), l.longestRuler ? `Governante mais longevo: ${l.longestRuler.name}, ${l.longestRuler.age} anos` : ''].filter(Boolean).join('\n'); }
  function baixarPng(l) {
    const c = document.createElement('canvas'); c.width = 900; c.height = 1100; const g = c.getContext('2d'); g.fillStyle = '#f4e4b8'; g.fillRect(0, 0, 900, 1100); g.strokeStyle = '#6b4a14'; g.lineWidth = 8; g.strokeRect(14, 14, 872, 1072);
    const b = l.kingdom.banner; g.fillStyle = b.background || '#7a5418'; g.beginPath(); g.moveTo(60, 60); g.lineTo(240, 60); g.lineTo(240, 190); g.quadraticCurveTo(240, 260, 150, 290); g.quadraticCurveTo(60, 260, 60, 190); g.closePath(); g.fill(); g.lineWidth = 6; g.strokeStyle = '#3b2a10'; g.stroke(); g.font = '90px serif'; g.textAlign = 'center'; g.fillStyle = '#000'; g.fillText(b.symbol || '👑', 150, 200);
    g.textAlign = 'left'; g.fillStyle = '#2a1d0a'; g.font = 'bold 44px serif'; g.fillText(l.kingdom.name, 280, 110); g.font = 'italic 34px serif'; g.fillText(l.title, 280, 160); g.font = '22px serif'; g.fillText(`${l.years} ano(s) de reinado · dia ${l.day}`, 280, 200); g.fillText(l.titleWhy.slice(0, 48), 280, 235);
    const st = l.stats; g.font = '26px serif'; [`👥 ${st.pop} habitantes`, `🗺️ ${st.lands} regiões · 🏙️ ${st.cities} cidades`, `🏛️ ${st.buildings} construções · 🔬 ${st.techs} tecnologias`, `⚔️ ${st.attacks} ataques (${st.wins} vitórias)`].forEach((t, i) => g.fillText(t, 60, 350 + i * 42));
    g.font = 'bold 30px serif'; g.fillText('Cinco marcos do reinado', 60, 560); g.font = '23px serif'; l.marcos.forEach((m, i) => g.fillText(`${m.icon} ano ${m.year}: ${m.title}`.slice(0, 62), 60, 605 + i * 38));
    const mc = document.createElement('canvas'); drawMap(mc, l.map, 300); g.drawImage(mc, 450, 780, 400, 280); g.font = '20px serif'; g.fillText('Kings or Thrones', 60, 1060);
    c.toBlob((bl) => { if (!bl) return; const a = document.createElement('a'); a.href = URL.createObjectURL(bl); a.download = `cronica-${String(l.kingdom.name).replace(/\W+/g, '-').toLowerCase()}.png`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }, 'image/png');
  }
  function render() {
    const box = S.box; if (!box) return; const body = box.querySelector('.tr-body'); box.querySelectorAll('[data-tr-tab]').forEach((b) => { const on = b.dataset.trTab === S.tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); b.innerHTML = TABS.find((t) => t[0] === b.dataset.trTab)[1] + badge(b.dataset.trTab); });
    body.innerHTML = (S.tab === 'audiencia' ? audiencia() : S.tab === 'emergencia' ? emergencia() : S.tab === 'rumores' ? rumores() : cronica()); const live = box.querySelector('.tr-live'); live.textContent = S.msg || '';
    if (S.tab === 'cronica' && S.leg) drawMap($('trMap'), S.leg.map, 360);
  }
  async function carregar(all) {
    const get = (p) => api(p).catch(() => null); const [a, e, r] = await Promise.all([get('audience'), get('emergency'), get('rumors')]); if (a) S.aud = a; if (e) S.emg = e; if (r) S.rum = r; if (all || S.tab === 'cronica') { const l = await get('legacy'); if (l) S.leg = l; } render();
  }
  async function agir(path, body) {
    try { const r = await api(path, { method: 'POST', body }); S.msg = r.message || ''; if (r.pending !== undefined || r.history) S.aud = (path.startsWith('audience') ? r : S.aud) || S.aud; await carregar(false); if (window.KOT && window.KOT.refreshAll) window.KOT.refreshAll(true); if (window.KOT && window.KOT.showToast) window.KOT.showToast(S.msg); }
    catch (e) { S.msg = (e && e.message) || 'Não foi possível.'; render(); if (window.KOT && window.KOT.showToast) window.KOT.showToast('⚠️ ' + S.msg); }
  }
  function build() {
    const host = document.querySelector('.dash-panel[data-panel="hoje"]'); if (!host || $('salaTrono')) return;
    const box = document.createElement('div'); box.className = 'parchment-panel tr-panel'; box.id = 'salaTrono'; S.box = box;
    box.innerHTML = '<span class="panel-corner tl"></span><span class="panel-corner tr"></span><span class="panel-corner bl"></span><span class="panel-corner br"></span><h3>👑 Sala do Trono</h3><div class="tr-tabs" role="tablist">' + TABS.map((t) => `<button type="button" role="tab" data-tr-tab="${t[0]}"></button>`).join('') + '</div><div class="tr-body"></div><div class="tr-live hint" role="status" aria-live="polite"></div>';
    host.insertBefore(box, $('guiaJogo') || null);
    box.addEventListener('click', (ev) => {
      const t = ev.target.closest('[data-tr-tab],[data-choice],[data-decree],[data-rumor],#trPng,#trCopy'); if (!t) return;
      if (t.dataset.trTab) { S.tab = t.dataset.trTab; S.msg = ''; if (S.tab === 'cronica' && !S.leg) carregar(true); else render(); }
      else if (t.dataset.choice) agir('audience/decide', { id: Number(t.dataset.aud), choice: t.dataset.choice });
      else if (t.dataset.decree) agir('emergency/decree', { key: t.dataset.decree });
      else if (t.dataset.rumor) agir('rumors/buy', { tier: t.dataset.rumor });
      else if (t.id === 'trPng' && S.leg) baixarPng(S.leg);
      else if (t.id === 'trCopy' && S.leg) { const tx = textoCronica(S.leg); (navigator.clipboard ? navigator.clipboard.writeText(tx) : Promise.reject()).then(() => { S.msg = 'Texto copiado.'; render(); }).catch(() => { S.msg = 'Não deu para copiar; selecione o texto manualmente.'; render(); }); }
    });
    render(); carregar(false);
  }
  document.addEventListener('kot:panel', (e) => { if (e.detail === 'hoje') { build(); if (S.box) carregar(false); } });
  document.addEventListener('DOMContentLoaded', () => setTimeout(build, 0));
  window.KOT_THRONE = { abrir: (tab) => { S.tab = tab || 'audiencia'; build(); render(); const b = $('salaTrono'); if (b) b.scrollIntoView({ behavior: 'smooth', block: 'start' }); if (S.tab === 'cronica') carregar(true); else carregar(false); }, textoCronica };
})();
