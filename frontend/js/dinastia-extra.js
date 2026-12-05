// js/dinastia-extra.js — Etapa 113: guerra de sucessão jogável, divórcio, heranças e cortes estrangeiras (painel Dinastia).
(function () {
  const K = window.KOT; const API = (typeof Api !== 'undefined' ? Api : window.Api); if (!K || !API) return; const esc = K.escapeHtml; let busy = false;
  const qty = (id, max, val) => `<span class="qty-stepper" data-q="${id}"><button type="button" class="qty-btn" data-qd aria-label="Menos">−</button><input class="qty-input" type="number" min="1" max="${max}" value="${val || 1}" data-qi aria-label="Quantidade"><button type="button" class="qty-btn" data-qu aria-label="Mais">+</button></span>`;
  function bindQty(root) { root.querySelectorAll('.qty-stepper').forEach((w) => { const i = w.querySelector('[data-qi]'); const mx = Number(i.max) || 20; const set = (v) => { i.value = Math.max(1, Math.min(mx, v)); }; w.querySelector('[data-qd]').addEventListener('click', () => set(Number(i.value) - 1)); w.querySelector('[data-qu]').addEventListener('click', () => set(Number(i.value) + 1)); i.addEventListener('change', () => set(Number(i.value) || 1)); }); }
  const info = (k) => `<button type="button" class="info-btn" data-info="${k}">ⓘ</button>`;
  function warHtml(w) {
    const a = w.active;
    if (!a) return `<h4>⚔️ Guerra de sucessão ${info('dyWar')}</h4><p class="hint">Nenhuma guerra agora. Um pretendente ignorado, um governante menor de idade ou um herdeiro sem apoio pode iniciar uma.</p>${hist(w.history)}`;
    return `<h4>${a.icon} Guerra de sucessão: ${esc(a.kindName)} ${info('dyWar')}</h4>
      <p>Rival: <strong>${esc(a.rival)}</strong> · <span class="hint">${esc(a.cause)}</span></p>
      <p>Placar: <strong>${a.won} × ${a.lost}</strong> (vence com ${a.marginToWin} de vantagem · rodada ${a.rounds}/${a.roundsMax}) · próxima rodada em <strong>${a.nextRoundIn}</strong> dia(s) · sua chance por rodada: <strong>${a.chance}%</strong></p>
      <p>Seu apoio <strong>${a.support}</strong> · apoio do rival <strong>${a.rivalSupport}</strong> · força do rival <strong>${a.rivalForce}</strong> · 🪖 comprometidos <strong>${a.committed}</strong> (livres: ${a.armyFree})</p>
      <div class="dy-war-acts" data-war="${a.id}">
        <p>📣 Apoio (150 💰 cada) ${qty('apoio', 20)} <button class="btn btn-secondary btn-sm" data-wa="apoio">Fazer campanha</button></p>
        <p>🪖 Tropas (lotes de 10) ${qty('tropas', 30)} <button class="btn btn-secondary btn-sm" data-wa="tropas">Comprometer</button> <button class="btn btn-secondary btn-sm" data-wa="recolher">Recolher tropas</button></p>
        <p>🕊️ <button class="btn btn-primary btn-sm" data-wa="negociar">Negociar a paz (300 💰)</button> <span class="hint">funciona mais quando você está na frente</span></p>
      </div>${hist(w.history)}`;
  }
  const hist = (h) => (h && h.length ? `<details><summary>Guerras anteriores (${h.length})</summary><ul>${h.map((x) => `<li>${x.icon} ${esc(x.kindName)} contra ${esc(x.rival)} — <strong>${esc(x.status)}</strong> (${x.won}×${x.lost}). <span class="hint">${esc(x.outcome || '')}</span></li>`).join('')}</ul></details>` : '');
  function divHtml(m) { return `<h4>💔 Casamentos e divórcio ${info('dyDivorce')}</h4>${m.length ? `<ul>${m.map((x) => `<li>${esc(x.name)} e ${esc(x.spouseName)}${x.ruler ? ' 👑' : ''} <button class="btn btn-secondary btn-sm" data-div="${x.id}">Divorciar (${x.cost} 💰)</button></li>`).join('')}</ul>` : '<p class="hint">Nenhum casal na corte.</p>'}`; }
  function estHtml(e) {
    const d = e.disputes.map((x) => `<div class="pop-alert" style="padding:8px;margin:6px 0" data-est="${x.id}"><strong>${esc(x.deceased)}</strong> deixou ${x.gold} 💰${x.lands ? `, ${x.lands} terra(s)` : ''}${x.relic ? `, “${esc(x.relic)}”` : ''}. ${esc(x.heir)} contra ${esc(x.rival)} — <strong>${x.daysLeft}</strong> dia(s) para decidir.<br>
      <button class="btn btn-secondary btn-sm" data-ec="confirmar">Confirmar testamento</button> <button class="btn btn-secondary btn-sm" data-ec="dividir">Dividir</button> <button class="btn btn-secondary btn-sm" data-ec="confiscar">Confiscar para a Coroa</button> <button class="btn btn-secondary btn-sm" data-ec="tribunal">Tribunal (80 💰)</button></div>`).join('');
    return `<h4>🏺 Heranças ${info('dyEstate')}</h4>${d || '<p class="hint">Nenhuma disputa de herança.</p>'}${e.estates.length ? `<details><summary>Patrimônio dos nobres (${e.estates.length})</summary><ul>${e.estates.map((x) => `<li>${esc(x.name)} (${x.age}): ${x.gold} 💰${x.lands ? `, ${x.lands} terra(s)` : ''}${x.relic ? `, “${esc(x.relic)}”` : ''}</li>`).join('')}</ul></details>` : ''}${e.past.length ? `<details><summary>Heranças passadas</summary><ul>${e.past.map((p) => `<li>${esc(p.deceased)}: ${esc(p.outcome || '')}</li>`).join('')}</ul></details>` : ''}`;
  }
  function courtsHtml(c) { return `<h4>🌍 Cortes estrangeiras ${info('dyCourts')}</h4><p class="hint">Família individual de cada reino. Detalhes só com embaixada.</p><ul>${c.courts.map((x) => `<li><strong>${esc(x.kingdom)}</strong>${x.dynasty ? ` — casa ${esc(x.dynasty)}` : ''}${x.ruler ? `, governante ${esc(x.ruler.name)} (${x.ruler.age} anos)` : ''}${x.known ? `<ul>${x.members.map((m) => `<li>${esc(m.name)} — ${esc(m.role)}, ${m.age} anos${m.status !== 'vivo' ? ' ✝️' : ''}</li>`).join('')}</ul>` : ' <span class="hint">(sem embaixada)</span>'}</li>`).join('')}</ul>`; }
  async function render() {
    const host = document.getElementById('dyBody'); if (!host || busy) return; busy = true;
    try {
      let card = document.getElementById('dyExtra'); if (!card) { card = document.createElement('div'); card.id = 'dyExtra'; card.style.marginTop = '14px'; host.parentNode.appendChild(card); }
      const [x, c] = await Promise.all([API.getDynastyExtra(), API.getDynastyCourts()]);
      card.innerHTML = `<hr>${warHtml(x.war)}<hr>${divHtml(x.married)}<hr>${estHtml(x.inheritance)}<hr>${courtsHtml(c)}`; bindQty(card);
      const act = async (fn) => { try { const r = await fn(); K.showToast('✅ ' + r.message); } catch (e) { K.showToast('⚠️ ' + e.message); } busy = false; render(); };
      card.querySelectorAll('[data-wa]').forEach((b) => b.addEventListener('click', () => { const box = b.closest('[data-war]'); const kind = b.dataset.wa; const q = box.querySelector(`[data-q="${kind}"] [data-qi]`); act(() => API.dynastyWarAct(Number(box.dataset.war), kind, q ? Number(q.value) : 1)); }));
      card.querySelectorAll('[data-div]').forEach((b) => b.addEventListener('click', () => { if (!window.confirm('Divorciar este casal? Isso tem custo e consequências.')) return; act(() => API.dynastyDivorce(Number(b.dataset.div))); }));
      card.querySelectorAll('[data-ec]').forEach((b) => b.addEventListener('click', () => act(() => API.resolveEstate(Number(b.closest('[data-est]').dataset.est), b.dataset.ec))));
    } catch (e) { const card = document.getElementById('dyExtra'); if (card) card.innerHTML = '<p class="hint">Não foi possível consultar guerras, heranças e cortes agora.</p>'; } finally { busy = false; }
  }
  document.addEventListener('kot:panel', (e) => { if (e.detail === 'dinastia') setTimeout(render, 150); });
})();
