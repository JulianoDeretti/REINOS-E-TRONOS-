// js/urgencia.js — Etapa 131: A TELA REAGE ao perigo. Quando o reino entra em crise (fome, falência, revolta, invasão, dívida), a borda da
// tela pulsa em vermelho, treme uma vez, soa um alerta e um aviso mostra o PORQUÊ e botões para agir. Respeita "movimento reduzido".
// Dados: GET /api/throne/urgency (game/urgency.js). Nada aqui altera o jogo.
(function () {
  const K = window.KOT || (window.KOT = {}); const H = document.documentElement; const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const calm = () => H.classList.contains('a11y-rm') || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const LS = { get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (_e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_e) { /* sem armazenamento */ } } };
  let S = { items: [], top: null, day: 0 }, vig, box, busy = false, lastKeys = new Set(), aberto = null, timer = 0;
  const silKey = () => 'kot_urg_sil_' + ((K.state && K.state.kingdom && K.state.kingdom.id) || 0);
  const silenciados = () => { const d = LS.get(silKey(), {}); const dia = S.day; const out = {}; for (const k of Object.keys(d)) if (d[k] > dia) out[k] = d[k]; return out; };
  function ensure() {
    if (vig) return; vig = document.createElement('div'); vig.id = 'urgVignette'; vig.setAttribute('aria-hidden', 'true'); document.body.appendChild(vig);
    box = document.createElement('div'); box.id = 'urgBox'; box.setAttribute('role', 'region'); box.setAttribute('aria-label', 'Alertas urgentes do reino'); document.body.appendChild(box);
    box.addEventListener('click', onClick);
  }
  function meter(m) { if (!m) return ''; const p = Math.max(0, Math.min(100, (m.value / m.max) * 100)); return `<div class="urg-meter" title="${esc(m.label)}"><i style="width:${p}%"></i><span>${esc(m.value)} ${esc(m.label)}</span></div>`; }
  function card(it, i) {
    const open = aberto === it.key; const acts = (it.actions || []).map((a, j) => `<button type="button" class="btn btn-sm urg-act" data-i="${i}" data-j="${j}">${esc(a.label)}</button>`).join('');
    return `<div class="urg-card lv-${esc(it.level)}" data-key="${esc(it.key)}"><div class="urg-head"><span class="urg-ico" aria-hidden="true">${esc(it.icon)}</span><div class="urg-tit"><b>${esc(it.title)}</b>${meter(it.meter)}</div>
      <button type="button" class="urg-why" data-why="${esc(it.key)}" aria-expanded="${open}">Por quê?</button><button type="button" class="urg-x" data-sil="${esc(it.key)}" title="Silenciar por 5 dias" aria-label="Silenciar este alerta por 5 dias">✕</button></div>
      ${open ? `<div class="urg-body"><p>${esc(it.why)}</p><ul>${(it.todo || []).map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>` : ''}<div class="urg-acts">${acts}</div></div>`;
  }
  function render() {
    ensure(); const sil = silenciados(); const vis = S.items.filter((x) => !sil[x.key]); const top = vis.length ? vis[0].level : null;
    vig.className = top === 'critico' ? 'urg-crit' : top === 'alto' ? 'urg-high' : ''; H.classList.toggle('urg-danger', top === 'critico');
    box.innerHTML = vis.slice(0, 3).map(card).join('') + (vis.length > 3 ? `<div class="urg-more">+${vis.length - 3} alerta(s) menos graves</div>` : ''); box.hidden = !vis.length;
  }
  function onClick(e) {
    const why = e.target.closest('[data-why]'); if (why) { aberto = aberto === why.dataset.why ? null : why.dataset.why; render(); return; }
    const sil = e.target.closest('[data-sil]'); if (sil) { const d = LS.get(silKey(), {}); d[sil.dataset.sil] = S.day + 5; LS.set(silKey(), d); render(); return; }
    const b = e.target.closest('.urg-act'); if (!b) return; const vis = S.items.filter((x) => !silenciados()[x.key]); const a = (vis[+b.dataset.i].actions || [])[+b.dataset.j]; if (!a) return;
    if (K.goToPanel) K.goToPanel(a.panel); if (a.throne && window.KOT_THRONE) setTimeout(() => window.KOT_THRONE.abrir(a.throne), 250);
  }
  function entrou(novos) { // algo NOVO e grave surgiu: tremor curto + som (uma vez por alerta)
    if (!novos.length) return; const grave = novos.some((x) => x.level === 'critico');
    if (grave && !calm()) { H.classList.add('urg-shake'); setTimeout(() => H.classList.remove('urg-shake'), 650); }
    try { K.audio && K.audio.play(grave ? 'alert' : 'notify'); } catch (_e) { /* sem áudio */ }
  }
  async function atualizar() {
    if (busy || typeof Api === 'undefined' || !Api.throne || !K.state || !K.state.kingdom) return; busy = true;
    try { const d = await Api.throne('urgency'); S = d; try { if (K.cidade2d && K.cidade2d.vista) { K.cidade2d.vista().urgFome = d.items.some((x) => x.key === 'fome'); } } catch (_e) { /* cidade 2D ainda não carregou */ } (d.aspirationsDone || []).forEach((a) => { if (K.showToast) K.showToast(`${a.icon} Aspiração cumprida: ${a.name}! +${a.reward} de ouro.`); }); const keys = new Set(d.items.map((x) => x.key + ':' + x.level)); const novos = d.items.filter((x) => !lastKeys.has(x.key + ':' + x.level) && !silenciados()[x.key] && (lastKeys.size > 0 || x.level === 'critico')); entrou(novos); lastKeys = keys; render(); }
    catch (_e) { /* o aviso é um extra: se falhar, o jogo segue */ } finally { busy = false; }
  }
  const agendar = () => { clearTimeout(timer); timer = setTimeout(atualizar, 350); };
  document.addEventListener('kot:refreshed', agendar);
  K.urgencia = { atualizar, estado: () => S, render };
})();
