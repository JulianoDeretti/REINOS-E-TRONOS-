// js/transporte-extra.js — Etapa 117: painel por estrada (clique em "Detalhes" numa rota) com reparo por trechos [−] n [+] e informação dos rios.
(function () {
  const K = window.KOT; const API = (typeof Api !== 'undefined' ? Api : window.Api); if (!K || !API) return; const esc = K.escapeHtml; const busy = new Set();
  const cost = (c) => Object.entries(c || {}).map(([k, v]) => `${v} ${k}`).join(', ');
  async function open(id, box) {
    if (busy.has(id)) return; busy.add(id);
    try {
      const [d, rv] = await Promise.all([API.getRouteDetail(id), API.getRivers()]);
      box.innerHTML = `<div class="pol-law" style="margin-top:8px" data-txroute="${id}"><p><strong>📋 Detalhes</strong> <button type="button" class="info-btn" data-info="txRoute">ⓘ</button></p>
        <p>${d.tiles} trecho(s): ${d.types.map((t) => `${t.icon} ${esc(t.name)} ×${t.count}`).join(', ')}${d.bridges ? ` · ${d.bridges} ponte(s)` : ''}${d.tunnels ? ` · ${d.tunnels} túnel(is)` : ''}</p>
        <p>Capacidade <strong>${d.capacity}</strong> (trecho mais fraco: ${esc(d.weakestType)}) · manutenção <strong>${d.maintPerDay}</strong> 💰/dia · estado médio <strong>${d.avgCondition}%</strong>, pior <strong>${d.worstCondition}%</strong> · comboios em curso: ${d.convoysInProgress}</p>
        ${d.stretches.length ? `<details><summary>Trechos em pior estado (${d.repairable} precisam de reparo)</summary><ul>${d.stretches.map((s) => `<li>${s.icon} (${s.row},${s.col}) ${esc(s.typeName)}${s.structure ? ' · ' + esc(s.structure) : ''} — <strong>${s.condition}%</strong> <span class="hint">reparo: ${esc(cost(s.cost))}</span></li>`).join('')}</ul></details>` : ''}
        ${d.repairable ? `<p>🔧 Reparar os <span class="qty-stepper"><button type="button" class="qty-btn" data-qd aria-label="Menos">−</button><input class="qty-input" type="number" min="1" max="30" value="${Math.min(3, d.repairable)}" data-qi aria-label="Quantidade de trechos"><button type="button" class="qty-btn" data-qu aria-label="Mais">+</button></span> piores trechos <button class="btn btn-secondary btn-sm" data-txrep>Reparar (sorteio)</button></p>` : '<p class="hint">Nenhum trecho precisa de reparo.</p>'}
        <p class="hint">🌊 Você possui ${rv.ownedRiverTiles} casa(s) de rio: +${rv.foodPerDay} 🍞/dia e +${rv.fertilityBonus} de fertilidade em cada uma.</p></div>`;
      const w = box.querySelector('.qty-stepper'); if (w) { const i = w.querySelector('[data-qi]'); const set = (v) => { i.value = Math.max(1, Math.min(30, v)); }; w.querySelector('[data-qd]').addEventListener('click', () => set(Number(i.value) - 1)); w.querySelector('[data-qu]').addEventListener('click', () => set(Number(i.value) + 1)); i.addEventListener('change', () => set(Number(i.value) || 1)); }
      const rep = box.querySelector('[data-txrep]'); if (rep) rep.addEventListener('click', async () => { try { const r = await API.repairStretches(id, Number(box.querySelector('[data-qi]').value)); K.showToast('✅ ' + r.message); } catch (e) { K.showToast('⚠️ ' + e.message); } busy.delete(id); open(id, box); });
    } catch (e) { box.innerHTML = `<p class="hint">⚠️ ${esc(e.message || 'Não foi possível abrir os detalhes.')}</p>`; } finally { busy.delete(id); }
  }
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-ifdetail]'); if (!b) return; const id = Number(b.dataset.ifdetail); const box = document.querySelector(`[data-ifdetail-box="${id}"]`); if (!box) return; if (box.innerHTML.trim()) { box.innerHTML = ''; return; } open(id, box); });
})();
