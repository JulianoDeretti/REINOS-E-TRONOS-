// js/pressao-extra.js — Etapa 118: AMEAÇAS DAS ERAS 4 E 5 e COFRE EM DISPUTA (rebelião em rival, influência na corte), na aba Diplomacia.
(function () {
  const K = window.KOT; const API = (typeof Api !== 'undefined' ? Api : window.Api); if (!K || !API) return; const esc = K.escapeHtml; let busy = false;
  const PERS = { expansionista: 'expansionista', militarista: 'militarista', mercantil: 'mercantil', diplomatico: 'diplomático', isolacionista: 'isolacionista' };
  async function render() {
    const sec = document.querySelector('.dash-panel[data-panel="diplomacia"] .parchment-panel'); if (!sec || busy) return; busy = true;
    try {
      let card = document.getElementById('pressCard'); if (!card) { card = document.createElement('div'); card.id = 'pressCard'; card.style.marginTop = '14px'; sec.appendChild(card); }
      const p = await API.getPressure(); const t = p.threat;
      const threat = t ? `<div class="press-threat" data-threat="${t.id}" style="border:2px solid var(--wine,#8b1a1a);border-radius:8px;padding:10px;margin:8px 0">
          <strong>${esc(t.icon)} ${esc(t.name)}</strong> — faltam <strong>${t.daysLeft}</strong> dia(s). <span class="hint">${esc(t.text)}</span>
          <p class="hint">Se ignorar: −${t.damage.stability} estabilidade, −${t.damage.happiness} felicidade, até ${t.damage.goldPct}% do ouro${t.damage.tilePct ? `, ${t.damage.tilePct}% de perder uma região de fronteira` : ''}.</p>
          <button type="button" class="btn" data-resp="tributo">💰 Pagar tributo (${t.tribute.cost}) — ${t.tribute.chance}% de evitar</button>
          <button type="button" class="btn" data-resp="resistir">🛡️ ${esc(t.resistOption.label)} — ${t.resistOption.chance}% de vencer</button></div>`
        : `<p class="hint">${p.active ? `Nenhuma ameaça aberta. Próxima verificação em ${p.nextCheck} dia(s).` : 'As ameaças próprias de era começam na Era 4. Até lá, o perigo vem das guerras e incursões.'}</p>`;
      const past = p.past.length ? `<details><summary role="button">Últimas ameaças (${p.past.length})</summary><ul>${p.past.map((r) => `<li>${esc(r.icon)} ${esc(r.name)} — dia ${r.day}: ${esc(r.outcome || '')}</li>`).join('')}</ul></details>` : '';
      const rivals = p.rivals.map((r) => `<tr><td>${esc(r.name)} <span class="hint">(${esc(PERS[r.personality] || r.personality)})</span>${r.effect ? ` <strong>${r.effect.kind === 'rebeliao' ? '🔥 em rebelião' : '⚠️ descobriu a trama'}</strong> (${r.effect.daysLeft}d)` : ''}</td>
        <td>${r.cooldown ? `espere ${r.cooldown}d` : `<button type="button" class="btn" data-op="rebeliao" data-ai="${r.aiId}">🔥 Rebelião (${r.rebeliao.cost}, ${r.rebeliao.chance}%)</button> <button type="button" class="btn" data-op="influencia" data-ai="${r.aiId}">🪙 Influência (${r.influencia.cost}, ${r.influencia.chance}%)</button>`}</td></tr>`).join('');
      card.innerHTML = `<hr><h4>⚠️ Ameaças da Era e Cofre em disputa <button type="button" class="info-btn" data-info="pressThreat">ⓘ</button></h4>${threat}${past}
        <h4>💰 Ouro nos reinos rivais <button type="button" class="info-btn" data-info="pressOps">ⓘ</button></h4><p class="hint">Cada operação tem sorteio d100 e competem com tributo, mercenários e obras pelo mesmo ouro (você tem ${p.gold}).</p>
        <table class="data-table"><tbody>${rivals}</tbody></table><div id="pressMsg" class="hint" role="status"></div>`;
      card.querySelectorAll('[data-resp]').forEach((b) => b.addEventListener('click', () => act(() => API.respondPressure(t.id, b.dataset.resp))));
      card.querySelectorAll('[data-op]').forEach((b) => b.addEventListener('click', () => act(() => API.pressureOp(Number(b.dataset.ai), b.dataset.op))));
    } catch (e) { const c = document.getElementById('pressCard'); if (c) c.innerHTML = '<p class="hint">Não foi possível consultar as ameaças agora.</p>'; } finally { busy = false; }
  }
  async function act(fn) { try { const r = await fn(); K.showToast(r.message); if (K.refreshAll) K.refreshAll(); } catch (e) { K.showToast(e.message || 'Não foi possível.'); } render(); }
  window.KOT.onRender('diplomacia', render); /* Etapa 129: gancho no lugar de setTimeout */
})();
