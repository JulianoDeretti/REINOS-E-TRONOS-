// js/finais.js — Etapa 132: mensagem de FINAL na tela + relatório completo do reinado (o que você fez, fase a fase, e por que chegou ali).
(function () {
  'use strict';
  const K = window.KOT; if (!K || typeof Api === 'undefined') return;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const KIND = { vitoria: ['🏆 VITÓRIA', 'fn-win'], derrota: ['💀 DERROTA', 'fn-lose'], marco: ['📖 FINAL ALTERNATIVO', 'fn-alt'], infinito: ['♾️ O JOGO NÃO TERMINA', 'fn-inf'] };
  let busy = false, last = 0, open = false;
  const num = (n) => Number(n || 0).toLocaleString('pt-BR');
  function texto(r) {
    const e = r.ending, k = r.kingdom, s = r.stats, h = r.how;
    return [`${e.icon} ${e.name.toUpperCase()} — ${k.name}`, e.text, '', `Governante: ${k.ruler} · ${k.years} ano(s) · dia ${k.day} · pontuação ${num(r.score)}`, `População ${num(s.pop)} · ouro ${num(s.gold)} · ${s.cities} assentamentos · ${s.territories} regiões · ${s.buildings} construções · ${s.techs} tecnologias · ${s.battlesWon} batalhas vencidas · ${s.crises} crises superadas`, '', `Estilo de governo: ${h.style} (${h.totalActions} ações).`, ...h.top.map((t) => `  ${t.icon} ${t.label}: ${t.count} (${t.pct}%)`), '', 'Fases do reinado:', ...h.phases.map((p) => `  ${p.name} (dias ${p.from}-${p.to}): ${p.focus.map((f) => f.label + ' ' + f.count).join(', ') || 'calmaria'}`), '', 'Por que este final:', ...r.causes.map((c) => '  - ' + c), '', 'Momentos:', ...h.firsts.map((x) => '  ' + x), ...h.peaks.map((x) => '  ' + x), '', 'Linha do tempo:', ...r.timeline.map((t) => `  dia ${t.day}: ${t.title}`)].join('\n');
  }
  function html(r, pending) {
    const e = r.ending, k = r.kingdom, s = r.stats, h = r.how, kd = KIND[e.kind] || KIND.marco;
    const max = Math.max(1, ...h.top.map((t) => t.count));
    return `<div class="fn-box ${kd[1]}" role="dialog" aria-modal="true" aria-label="Final: ${esc(e.name)}"><div class="fn-hero"><div class="fn-ico">${esc(e.icon)}</div><div class="fn-kind">${kd[0]}</div><h2>${esc(e.name)}</h2><p class="fn-txt">${esc(e.text)}</p><p class="fn-sub">${esc(k.name)} · ${esc(k.ruler)} · ${k.years} ano(s) · dia ${k.day} · pontuação <b>${num(r.score)}</b></p></div>
    <div class="fn-body"><h3>📊 O reino no fim</h3><div class="fn-stats">${[['👥', num(s.pop), 'habitantes'], ['💰', num(s.gold), 'ouro'], ['🏘️', s.cities, 'assentamentos'], ['🗺️', s.territories, 'regiões'], ['🏛️', s.buildings, 'construções'], ['🔬', s.techs, 'tecnologias'], ['⚔️', s.battlesWon, 'batalhas vencidas'], ['🌪️', s.crises, 'crises superadas'], ['😊', s.happiness, 'felicidade'], ['⚖️', s.stability, 'estabilidade']].map((x) => `<div><b>${x[0]} ${x[1]}</b><small>${x[2]}</small></div>`).join('')}</div>
    <h3>🧭 Como você chegou até aqui</h3><p>Você governou como <b>${esc(h.style)}</b> (${num(h.totalActions)} ações registradas).</p><div class="fn-bars">${h.top.map((t) => `<div class="fn-bar"><span>${t.icon} ${esc(t.label)}</span><div><i style="width:${Math.round((t.count / max) * 100)}%"></i></div><em>${num(t.count)} · ${t.pct}%</em></div>`).join('')}</div>
    <h3>🕰️ O reinado em 4 fases</h3><div class="fn-phases">${h.phases.map((p) => `<div><b>${esc(p.name)}</b><small>dias ${p.from}–${p.to} · ${p.actions} ações</small>${p.focus.length ? p.focus.map((f) => `<span>${f.icon} ${esc(f.label)} ${f.count}</span>`).join('') : '<span>calmaria</span>'}</div>`).join('')}</div>
    <h3>🔎 Por que este final aconteceu</h3><ul>${r.causes.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
    <h3>⭐ Momentos marcantes</h3><ul class="fn-small">${h.firsts.concat(h.peaks).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
    ${r.fames.length ? `<h3>🌍 Como o mundo viu você</h3><ul>${r.fames.map((f) => `<li>${esc(f.icon)} <b>${esc(f.name)}</b>: ${esc(f.effect)}</li>`).join('')}</ul><p class="hint">${r.ecos.map(esc).join(' ')}</p>` : ''}
    <h3>📜 Linha do tempo</h3><ul class="fn-small fn-time">${r.timeline.map((t) => `<li>${esc(t.icon)} <b>dia ${t.day}</b> ${esc(t.title)}</li>`).join('')}</ul></div>
    <div class="fn-acts">${pending ? '<button type="button" class="btn btn-primary" data-fn="continuar">▶ Continuar jogando</button><button type="button" class="btn" data-fn="sempre">♾️ Jogar para sempre</button>' : '<button type="button" class="btn btn-primary" data-fn="fechar">Fechar</button>'}<button type="button" class="btn" data-fn="copiar">📋 Copiar relatório</button></div><p class="fn-msg hint" role="status"></p></div>`;
  }
  function abrir(r, pending, id) {
    if (open) return; open = true; const ov = document.createElement('div'); ov.className = 'fn-ov'; ov.innerHTML = html(r, pending); document.body.appendChild(ov); requestAnimationFrame(() => ov.classList.add('on'));
    if (window.KotFun) { window.KotFun.sfx('fanfare'); const b = ov.querySelector('.fn-ico').getBoundingClientRect(); if (r.ending.kind !== 'derrota') window.KotFun.confetti(b.left + b.width / 2, b.top + 30, 80); }
    const fim = () => { ov.classList.remove('on'); setTimeout(() => { ov.remove(); open = false; }, 250); };
    ov.addEventListener('click', async (ev) => {
      const t = ev.target.closest('[data-fn]'); if (!t) return; const a = t.dataset.fn;
      if (a === 'fechar') return fim();
      if (a === 'copiar') { try { await navigator.clipboard.writeText(texto(r)); ov.querySelector('.fn-msg').textContent = 'Relatório copiado.'; } catch (_e) { ov.querySelector('.fn-msg').textContent = 'Não deu para copiar; selecione o texto manualmente.'; } return; }
      try { await Api.throne('endings/ack', { method: 'POST', body: { id, choice: a } }); } catch (_e) { /* o jogo segue mesmo assim */ } fim(); setTimeout(() => poll(true), 400);
    });
  }
  async function poll(force) {
    const eo = document.getElementById('endOverlay'); if (eo && !eo.classList.contains('hidden')) return; if (busy || open || typeof Api === 'undefined' || !Api.throne || !K.state || !K.state.kingdom) return; const now = Date.now(); if (!force && now - last < 15000) return; busy = true; last = now;
    try { const v = await Api.throne('endings'); if (v.pending) abrir(v.pending.report, true, v.pending.id); } catch (_e) { /* sem final por enquanto */ } finally { busy = false; }
  }
  document.addEventListener('kot:refreshed', () => poll(false)); setTimeout(() => poll(false), 2500);
  K.finais = { poll, abrirRelatorio: async (id) => { try { const r = await Api.throne('endings/report/' + id); abrir(r.report, false, id); } catch (_e) { /* ignora */ } }, texto };
})();
