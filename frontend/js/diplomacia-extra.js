// js/diplomacia-extra.js — Etapa 116: quem são os membros (IAs) de cada organização internacional e o peso de voto de cada um.
(function () {
  const K = window.KOT; const API = (typeof Api !== 'undefined' ? Api : window.Api); if (!K || !API) return; const esc = K.escapeHtml; let busy = false;
  const PERS = { expansionista: 'expansionista', militarista: 'militarista', mercantil: 'mercantil', diplomatico: 'diplomático', isolacionista: 'isolacionista' };
  async function render() {
    const sec = document.querySelector('.dash-panel[data-panel="diplomacia"] .parchment-panel'); if (!sec || busy) return; busy = true;
    try {
      let card = document.getElementById('dipOrgs'); if (!card) { card = document.createElement('div'); card.id = 'dipOrgs'; card.style.marginTop = '14px'; sec.appendChild(card); }
      const { orgs } = await API.getDiplomacyOrgs();
      card.innerHTML = `<hr><h4>🏛️ Quem pertence a cada organização <button type="button" class="info-btn" data-info="dipOrgs">ⓘ</button></h4><p class="hint">Só os membros votam. O peso de cada voto soma influência, exército e população.</p>` + orgs.map((o) => `<details data-org="${esc(o.key)}"><summary role="button">${esc(o.icon || '🏛️')} <strong>${esc(o.name)}</strong> — ${o.members.length} reino(s) de IA, peso total ${o.aiWeight}${o.playerMember ? ` · seu voto pesa ${o.playerWeight} (${o.playerShare}% do total)` : ' · você não é membro'}</summary>
        <ul>${o.members.map((m) => `<li>${esc(m.name)} <span class="hint">(${esc(PERS[m.personality] || m.personality)}${m.trust != null ? `, confiança ${m.trust}` : ''})</span> — voto pesa ${m.weight}</li>`).join('')}</ul></details>`).join('');
    } catch (e) { const c = document.getElementById('dipOrgs'); if (c) c.innerHTML = '<p class="hint">Não foi possível consultar as organizações agora.</p>'; } finally { busy = false; }
  }
  window.KOT.onRender('diplomacia', render); /* Etapa 129: gancho no lugar de setTimeout */
})();
