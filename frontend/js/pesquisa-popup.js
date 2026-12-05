// js/pesquisa-popup.js — Etapa 136: quando uma pesquisa TERMINA, aparece um pop-up com a nova conquista: o que ela é, o que muda, o que desbloqueia,
// a RECOMPENSA ganha (baseada no tipo da pesquisa) e botões para já iniciar a próxima (a academia não fica parada).
(function () {
  'use strict';
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n) => Number(n || 0).toLocaleString('pt-BR');
  const info = (k) => `<button type="button" class="info-btn" data-info="${k}" title="O que é isso?">ⓘ</button>`;
  const reduced = () => document.documentElement.classList.contains('a11y-rm') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const sfx = (k) => { try { if (window.KOT && KOT.fun && KOT.fun.sfx) KOT.fun.sfx(k); } catch { /* sem som */ } };
  const H = (title, what, purpose, how, up, down, affects) => ({ title, what, purpose, how, up, down, affects });
  Object.assign((window.KOT_DATA = window.KOT_DATA || {}).INFO = window.KOT_DATA.INFO || {}, {
    research_done: H('🔬 Pesquisa concluída', 'O aviso que aparece quando uma tecnologia termina de ser pesquisada.', 'Mostrar a conquista na hora — o que ela faz, o que libera e o que você ganhou — e evitar que a academia fique parada.', 'O pop-up aparece em qualquer tela. Você pode iniciar a próxima pesquisa direto nele, abrir a árvore ou só continuar.', 'Mantenha sempre pesquisas em andamento para aproveitar todos os espaços.', 'Academia parada é conhecimento desperdiçado: o jogo avisa a cada 10 dias.', 'Tecnologias, recompensas e desbloqueios.'),
    research_reward: H('🎁 Recompensa da pesquisa', 'Um prêmio por concluir a pesquisa, que depende da ÁREA da tecnologia: agricultura rende comida, mineração rende pedra, comércio rende ouro, medicina e cultura rendem felicidade, militar e governo rendem estabilidade, magia rende mana...', 'Devolver parte do investimento e tornar cada conclusão uma pequena festa.', 'Entra no cofre na hora. O valor cresce com o custo da tecnologia (cerca de 40% do ouro gasto, em bens do tema, mais 20% do conhecimento). Tecnologias secundárias rendem a metade.', 'Pesquisar tecnologias mais avançadas rende mais.', 'O armazém cheio limita o que cabe.', 'Recursos, felicidade ou estabilidade, conhecimento.'),
  });
  const EFFL = { foodPct: '🌾 Comida', woodPct: '🪵 Madeira', stonePct: '🪨 Pedra', ironPct: '⛓️ Ferro', coalPct: '⚫ Carvão', copperPct: '🟠 Cobre', silverPct: '⚪ Prata', crystalsPct: '💎 Cristais', manaPct: '🔮 Mana', goldPct: '🪙 Ouro', buildSpeed: '🏗️ Construção', maintenancePct: '🔧 Manutenção', happiness: '😊 Felicidade', stability: '🛡️ Estabilidade', growth: '👥 Crescimento', knowledgePct: '📚 Conhecimento', health: '⚕️ Saúde', corruption: '🕵️ Corrupção' };
  const effChips = (eff) => Object.entries(eff || {}).map(([k, v]) => `<span class="rp-chip">${esc(EFFL[k] || k)} ${v > 0 ? '+' : ''}${v}${/Pct|buildSpeed|health/.test(k) ? '%' : ''}</span>`).join('');

  let queue = [], shown = new Set(), open = false, checking = false, lastDay = null;
  function sparkles() { if (reduced()) return ''; let h = ''; for (let i = 0; i < 18; i++) h += `<i style="left:${(i * 37) % 100}%;animation-delay:${(i % 6) * 0.12}s;animation-duration:${1.6 + (i % 4) * 0.4}s">${['✨', '🔬', '⭐', '📜'][i % 4]}</i>`; return `<div class="rp-spark" aria-hidden="true">${h}</div>`; }
  function countUp(el, to) { if (!el) return; if (reduced() || to < 4) { el.textContent = '+' + fmt(to); return; } const t0 = performance.now(), dur = 900; const step = (t) => { const k = Math.min(1, (t - t0) / dur); el.textContent = '+' + fmt(Math.round(to * (1 - Math.pow(1 - k, 3)))); if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); }

  function card(c, idx, total) {
    const un = c.unlocks && [...c.unlocks.buildings, ...c.unlocks.units].length ? `<div class="rp-sec"><b>🔓 Libera</b><div>${[...c.unlocks.buildings, ...c.unlocks.units].map((x) => `<span class="rp-chip">${esc(x)}</span>`).join('')}</div></div>` : '';
    const eff = Object.keys(c.effects || {}).length ? `<div class="rp-sec"><b>📈 O que muda</b><div>${effChips(c.effects)}</div></div>` : '';
    const rw = (c.reward.items || []).map((i, n) => `<div class="rp-rw"><span class="rp-rwi">${i.icon}</span><b class="rp-num" data-to="${i.amount}">+0</b><small>${esc(i.label)}</small></div>`).join('');
    const extras = [c.secondary ? `<div class="rp-extra">✨ Descoberta inesperada: <b>${esc(c.secondary.icon)} ${esc(c.secondary.name)}</b>${c.secondaryReward ? ` (${esc(c.secondaryReward.text)})` : ''}</div>` : '', c.era ? `<div class="rp-extra era">${esc(c.era.icon)} O reino entrou na <b>${esc(c.era.name)}</b>!</div>` : '', c.invention ? `<div class="rp-extra">💡 Nova invenção: <b>${esc(c.invention)}</b> (decida na aba Invenções)</div>` : '', c.researcher ? `<div class="rp-extra">🎓 Pesquisador: <b>${esc(c.researcher)}</b> ganhou experiência.</div>` : ''].join('');
    const nxt = (c.next || []).length ? `<div class="rp-sec"><b>➡️ Pesquisar a seguir</b><div class="rp-next">${c.next.map((n) => `<button class="btn ${n.affordable ? 'btn-primary' : 'btn-ghost'}" data-rp-start="${esc(n.key)}" ${n.affordable ? '' : 'disabled title="Falta ouro ou conhecimento"'}>${esc(n.icon)} ${esc(n.name)}<small>💰${fmt(n.costGold)} · 📚${fmt(n.costKnowledge)} · ⏳${n.days}d</small></button>`).join('')}</div></div>`
      : `<div class="rp-sec"><b>➡️ Pesquisar a seguir</b><div class="hint">Escolha qualquer tecnologia disponível na árvore.</div></div>`;
    const idle = c.freeSlots > 0 ? `<div class="rp-idle">🟡 ${c.freeSlots} espaço(s) de pesquisa livre(s) (${c.activeCount}/${c.slots} em uso). Não deixe a academia parada!</div>` : '';
    return `<div class="rp-box" role="dialog" aria-modal="true" aria-label="Pesquisa concluída">${sparkles()}
      <div class="rp-head"><span class="rp-title">🔬 PESQUISA CONCLUÍDA ${info('research_done')}</span>${total > 1 ? `<span class="rp-count">${idx + 1} de ${total}</span>` : ''}</div>
      <div class="rp-hero"><div class="rp-ico">${esc(c.icon)}</div><div><h2>${esc(c.name)}</h2><div class="rp-sub">${esc(c.categoryName)} · nível ${c.tier}${c.day ? ` · dia ${c.day}` : ''}</div></div></div>
      ${c.description ? `<p class="rp-desc">${esc(c.description)}</p>` : ''}${eff}${un}
      <div class="rp-sec rp-reward"><b>🎁 Recompensa da pesquisa ${info('research_reward')}</b><div class="rp-rws">${rw}</div></div>${extras}${nxt}${idle}
      <div class="rp-foot"><button class="btn btn-ghost" id="rpTree">🌳 Ver árvore</button><button class="btn btn-primary" id="rpOk">${idx + 1 < total ? 'Próxima conquista ▶' : 'Continuar'}</button></div></div>`;
  }

  function render(ov) {
    const c = queue[0]; if (!c) return; const total = (ov._total = ov._total || queue.length); const idx = total - queue.length;
    ov.innerHTML = card(c, idx, total); ov.querySelectorAll('.rp-num').forEach((n, i) => setTimeout(() => countUp(n, Number(n.dataset.to)), reduced() ? 0 : 350 + i * 250)); sfx('coin');
  }
  async function done(ov, goTree) {
    const ids = queue.map((q) => q.id); queue = []; open = false; ov.remove(); document.body.classList.remove('rp-open');
    try { await Api.seenTechCompletions(ids); } catch { /* volta no próximo check */ }
    try { if (window.KOT && KOT.refreshAll) await KOT.refreshAll(true); } catch { /* ok */ }
    if (goTree && window.KOT && KOT.goToPanel) { KOT.goToPanel('tecnologia'); }
  }
  async function startNext(key, ov) {
    try { const r = await Api.startResearch(key, null); if (window.KOT && KOT.showToast) KOT.showToast('🔬 ' + (r.message || 'Pesquisa iniciada.')); } catch (e) { if (window.KOT && KOT.showToast) KOT.showToast('⚠️ ' + e.message); return; }
    const c = queue[0]; if (c) { c.next = c.next.filter((n) => n.key !== key); c.freeSlots = Math.max(0, c.freeSlots - 1); c.activeCount += 1; render(ov); }
    try { if (window.KOT && KOT.refreshAll) KOT.refreshAll(true); } catch { /* ok */ }
  }
  function show(list) {
    queue = list.slice(); open = true; document.body.classList.add('rp-open'); const ov = document.createElement('div'); ov.className = 'rp-ov'; ov.id = 'researchPopup'; document.body.appendChild(ov); render(ov);
    ov.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || b.classList.contains('info-btn')) return;
      if (b.id === 'rpOk') { if (queue.length > 1) { queue.shift(); render(ov); const first = ov.querySelector('.rp-box'); if (first) first.classList.add('rp-again'); } else done(ov, false); return; }
      if (b.id === 'rpTree') { done(ov, true); return; }
      if (b.dataset.rpStart) startNext(b.dataset.rpStart, ov);
    });
    ov._key = (e) => { if (e.key === 'Escape' && !document.querySelector('#infoModalOverlay:not(.hidden)')) { e.stopPropagation(); if (queue.length <= 1) done(ov, false); } }; document.addEventListener('keydown', ov._key, true);
    const rm = new MutationObserver(() => { if (!document.body.contains(ov)) { document.removeEventListener('keydown', ov._key, true); rm.disconnect(); } }); rm.observe(document.body, { childList: true });
  }
  async function check() {
    if (open || checking || typeof Api === 'undefined' || !Api.getTechCompletions) return;
    // pesquisas só terminam quando o tempo passa: só pergunta ao servidor quando o dia do reino mudou (ou na 1ª vez) — não pesa nas atualizações em rajada
    const day = window.KOT && KOT.state && KOT.state.kingdom ? KOT.state.kingdom.day : null; if (day != null && day === lastDay) return; checking = true;
    try { const d = await Api.getTechCompletions(); lastDay = day; const fresh = (d.completions || []).filter((c) => !shown.has(c.id)); if (fresh.length) { fresh.forEach((c) => shown.add(c.id)); show(fresh); } } catch { /* sem pop-up agora */ } finally { checking = false; }
  }
  document.addEventListener('kot:refreshed', () => setTimeout(check, 150));
  window.KOT = Object.assign(window.KOT || {}, { researchPopup: { check, show } });
})();
