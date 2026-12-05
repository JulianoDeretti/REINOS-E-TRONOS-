// js/submundo.js — Etapa 122: janela do SUBMUNDO (facções, contrabando, cassino dominado) com névoa de informação e ações do jogador.
(function () {
  const K = window.KOT, API = (typeof Api !== 'undefined' ? Api : window.Api); if (!K || !API) return;
  const esc = K.escapeHtml || ((s) => String(s)); const S = { root: null, v: null, msg: '' };
  const toast = (m) => { try { K.showToast(m); } catch { /* sem aviso */ } };
  const bar = (n, cls) => `<span class="sm-bar ${cls || ''}" role="img" aria-label="${n}%"><i style="width:${Math.max(0, Math.min(100, n))}%"></i></span>`;
  function ensure() {
    if (S.root && S.root.isConnected) return S.root; const r = document.createElement('div'); r.className = 'sm-overlay'; r.id = 'smRoot'; r.setAttribute('role', 'dialog'); r.setAttribute('aria-modal', 'true'); r.setAttribute('aria-label', 'Submundo do reino'); r.hidden = true;
    r.innerHTML = '<div class="sm-win"><header class="sm-top"><h2>🕶️ O Submundo</h2><button type="button" class="sm-x" id="smX" aria-label="Fechar">✕</button></header><div class="sm-body" id="smBody"></div></div>'; document.body.appendChild(r); S.root = r;
    r.addEventListener('click', (e) => { if (e.target === r) fechar(); }); r.querySelector('#smX').addEventListener('click', fechar); document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !r.hidden) fechar(); }); return r;
  }
  async function abrir() { ensure(); S.root.hidden = false; document.body.classList.add('cz-open'); await carregar(); const x = S.root.querySelector('#smX'); if (x) x.focus(); }
  function fechar() { if (!S.root) return; S.root.hidden = true; document.body.classList.remove('cz-open'); try { K.refreshAll && K.refreshAll(true); } catch { /* sem atualização */ } }
  async function carregar() { try { S.v = await API.raw('/underworld'); } catch (e) { S.msg = e.message; } desenhar(); }
  function desenhar() {
    const v = S.v, b = S.root.querySelector('#smBody'); if (!v) { b.innerHTML = `<p class="sm-msg">${esc(S.msg || 'Sem dados.')}</p>`; return; }
    const c = v.casino, amb = v.threat >= 60 ? 'crítica' : v.threat >= 40 ? 'tensa' : v.threat >= 20 ? 'inquieta' : 'calma';
    b.innerHTML = `<p class="sm-intro">Todo reino tem o seu lado escuro. Facções vivem de jogo, contrabando e propina, e crescem sem que ninguém veja. Quanto mais você <b>investiga</b>, mais enxerga. Situação das ruas: <b>${amb}</b> (poder médio ${v.threat}).</p>
    <section class="sm-casino ${c.level ? '' : 'off'}"><h3>🎰 Cassino</h3>${c.level ? `<p>Nível <b>${c.level}</b>: ${c.patronsPerDay} de ouro por dia em clientes. A facção do jogo controla <b>${c.control}%</b> da casa: <b>${c.toFaction}</b> vai para o cofre dela e <b>${c.toKingdom}</b> para o seu tesouro. Cada ficha que você perde também alimenta o cofre na mesma proporção.</p>${bar(c.control, 'bad')}` : '<p>Você não tem cassino. Quando construir, a facção do jogo vai querer a gerência dele.</p>'}</section>
    <div class="sm-orgs">${v.orgs.map((o) => org(o)).join('')}</div>${S.msg ? `<p class="sm-msg" role="alert">${esc(S.msg)}</p>` : ''}
    <section class="sm-log"><h3>📜 Crônica do submundo</h3>${v.log.length ? '<ul>' + v.log.map((l) => `<li><small>dia ${l.day}</small> ${esc(l.icon || '')} ${esc(l.text)}</li>`).join('') + '</ul>' : '<p class="sm-small">Nada ainda. As ruas parecem quietas, por enquanto.</p>'}</section>
    <p class="sm-small">Para derrubar de vez uma facção use a "Operação contra organização" na aba Segurança: o chefe cai e metade do cofre vira do reino.</p>`;
    b.querySelectorAll('[data-op]').forEach((x) => x.addEventListener('click', () => opAgir(x.dataset.op, Number(x.dataset.org)))); b.querySelectorAll('[data-act]').forEach((x) => x.addEventListener('click', () => agir(x.dataset.act, Number(x.dataset.org))));
  }
  function org(o) {
    const k = o.known, pronto = o.status === 'ativa';
    return `<article class="sm-org ${pronto ? '' : 'caiu'}"><header><span class="sm-ico">${esc(o.icon)}</span><div><h3>${esc(o.name)}</h3><small>${esc(o.stage.name)} · poder ${o.strength != null ? o.strength : esc(o.strengthBand)}</small></div><span class="sm-know" title="O quanto você sabe sobre ela">🔎 ${k}</span></header>
      <p>${esc(o.blurb)} <em>${esc(o.stage.desc)}</em></p>${o.strength != null ? bar(o.strength, 'bad') : ''}
      <ul class="sm-facts">${o.boss ? `<li>👤 Chefe: <b>${esc(o.boss)}</b></li>` : '<li class="mute">👤 Chefe desconhecido</li>'}${o.hq ? `<li>🏚️ Esconderijo: ${esc(o.hq)}</li>` : '<li class="mute">🏚️ Esconderijo desconhecido</li>'}${o.treasury != null ? `<li>💰 Cofre: <b>${o.treasury}</b> de ouro</li>` : '<li class="mute">💰 Cofre desconhecido</li>'}${o.control != null ? `<li>🎰 Controle do cassino: <b>${o.control}%</b></li>` : ''}${o.truceDays ? `<li>🤝 Trégua por ${o.truceDays} dia(s) · propina paga: ${o.paid}</li>` : ''}${o.agentDays ? `<li>🕵️ Agente infiltrado por ${o.agentDays} dia(s)</li>` : ''}${o.revengeDays ? `<li>🔥 Vingança por ${o.revengeDays} dia(s)</li>` : ''}</ul>
      ${pronto ? opHtml(o) : ''}
      ${pronto ? `<div class="sm-acts">${o.actions.map((a) => `<button type="button" class="sm-btn" data-act="${a.key}" data-org="${o.id}" ${a.ok ? '' : 'disabled'} title="${esc(a.desc)}${a.why ? ' — ' + esc(a.why) : ''}">${a.icon} ${esc(a.name)}${a.cost ? ' · ' + a.cost + '🪙' : ''}${a.why ? `<small>${esc(a.why)}</small>` : ''}</button>`).join('')}</div>` : '<p class="sm-small">Facção desmontada.</p>'}</article>`;
  }
  function opHtml(o) {
    const p = o.op; if (!p) return '';
    if (!p.active) return `<div class="sm-op"><b>🗂️ Operação planejada</b>${p.last ? `<small> · última: ${p.last === 'total' ? 'sucesso total' : p.last === 'parcial' ? 'sucesso parcial' : 'fracasso'}</small>` : ''}<p class="sm-small">Vigilância, cerco financeiro e batida final, em 3 etapas com escolhas. Custa 600 de ouro para abrir.</p><button type="button" class="sm-btn" data-op="start" data-org="${o.id}" ${p.canStart ? '' : 'disabled'}>🗂️ Planejar operação · ${p.cost}🪙${p.why ? `<small>${esc(p.why)}</small>` : ''}</button></div>`;
    return `<div class="sm-op on"><b>${p.icon} Etapa ${p.stage}/3: ${esc(p.stageName)}</b><small> · preparo ${esc(p.prep)}</small><p class="sm-small">${esc(p.phase === 'escolher' ? p.intro : 'Em andamento: faltam ' + p.daysLeft + ' dia(s). Avance o tempo.')}</p>${p.choices.map((c) => `<button type="button" class="sm-btn" data-op="${c.key}" data-org="${o.id}" title="${esc(c.text)}">${esc(c.name)}${c.cost ? ' · ' + c.cost + '🪙' : ''}</button>`).join(' ')}<ul class="sm-trail">${p.trail.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>`;
  }
  async function opAgir(k, id) { try { const r = await API.raw('/underworld/op', { method: 'POST', body: k === 'start' ? { step: 'start', orgId: id } : { step: 'choose', orgId: id, choice: k } }); S.msg = ''; toast('🗂️ ' + r.message); } catch (e) { S.msg = e.message; toast('⚠️ ' + e.message); } await carregar(); }
  async function agir(a, id) { try { const r = await API.raw('/underworld/act', { method: 'POST', body: { action: a, orgId: id } }); S.msg = ''; toast('🕶️ ' + r.message); } catch (e) { S.msg = e.message; toast('⚠️ ' + e.message); } await carregar(); }
  K.submundo = { abrir, fechar, aberto: () => !!(S.root && !S.root.hidden) };
  /* botão na cidade 2D (ao lado do zoom) e atalho no salão do cassino */
  function botao() { const t = document.querySelector('.c2d-tools'); if (t && !t.querySelector('#c2dSub')) { const b = document.createElement('button'); b.type = 'button'; b.id = 'c2dSub'; b.title = 'O submundo do reino (facções, contrabando)'; b.setAttribute('aria-label', 'Abrir o submundo do reino'); b.textContent = '🕶️'; b.addEventListener('click', abrir); t.insertBefore(b, t.firstChild); } }
  setInterval(botao, 1500); botao();
})();
