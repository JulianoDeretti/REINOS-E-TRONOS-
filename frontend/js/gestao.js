// js/gestao.js — Etapa 125: abas "Governante local" e "Intrigas" na janela ampliada da cidade + janela de DOMÍNIOS (conquista, corrupção, rebeliões).
(function () {
  const K = window.KOT = window.KOT || {}; const API = () => (typeof Api !== 'undefined' ? Api : window.Api);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = (m) => { try { K.showToast ? K.showToast(m) : null; } catch { /* sem aviso */ } };
  const bar = (v, cls) => `<div class="gx-bar ${cls || ''}" role="img" aria-label="${Math.round(v)}%"><i style="width:${Math.max(0, Math.min(100, v))}%"></i></div>`;
  const call = async (path, method, body) => { try { const r = await API().dominion(path, method, body); if (r && r.message) toast(r.message); return r; } catch (e) { toast('⚠️ ' + (e.message || 'Erro')); return null; } };

  // ------------------------------------------------------------- ABAS DA CIDADE
  async function cityTab(host, sid, tab, refresh) {
    if (!host) return;
    try {
      if (tab === 'governante') { const v = await API().dominion(`/city/${sid}/governor`); host.innerHTML = renderGov(v); wireGov(host, sid, refresh); }
      else { const d = await API().dominion(); const c = d.cities.find((x) => x.id === sid) || { pacts: [] }; const reb = d.rebellions.filter((r) => r.type === 'city'); host.innerHTML = renderIntrigas(c, reb); wireIntrigas(host, sid, refresh); }
    } catch (e) { host.innerHTML = `<p class="hint">⚠️ ${esc(e.message || 'Erro')}</p>`; }
  }
  function renderGov(v) {
    const g = v.governor; const pend = v.requests.filter((r) => r.status === 'pendente'); const old = v.requests.filter((r) => r.status !== 'pendente').slice(0, 5);
    return `<div class="gx-rule">🔒 <strong>Regra de ouro:</strong> o governante local <strong>nunca</strong> mexe no dinheiro do reino ou da cidade sem a sua autorização. Ele toma conta do dia a dia (comida, trabalho, ordem) e, se precisar de verba, <strong>pede</strong> a você.</div>
      <div class="gx-grid"><div class="gx-card"><h4>🧑‍⚖️ ${esc(g.name)}</h4><div class="hint">${g.traits.map(esc).join(' · ')} · no cargo desde o dia ${g.since}</div>
        <div>Habilidade ${g.skill}%</div>${bar(g.skill, 'ok')}<div>Lealdade à coroa ${g.loyalty}%</div>${bar(g.loyalty, g.loyalty < 40 ? 'bad' : 'ok')}<div>Honestidade ${g.honesty}%</div>${bar(g.honesty, 'ok')}<div class="hint">Decisões tomadas sozinho: ${g.actions}</div></div>
        <div class="gx-card"><h4>🏙️ ${esc(v.city.name)} agora</h4><div>Felicidade: ${v.city.happiness}</div>${bar(v.city.happiness, v.city.happiness < 40 ? 'bad' : 'ok')}<div>Segurança: ${v.city.security}</div>${bar(v.city.security)}<div class="hint">Alocação automática de trabalho: ${v.city.auto ? 'ligada' : 'desligada'} · ${v.city.ration === 0 ? 'racionamento' : v.city.ration === 2 ? 'ração farta' : 'ração normal'}</div></div></div>
      <div class="ficha-section-title">💰 Pedidos de verba (aguardam a sua decisão)</div>
      ${pend.length ? pend.map((r) => `<div class="gx-card"><div>${esc(r.text)}</div><div class="gx-actions"><button class="btn btn-primary btn-sm" data-gq="${r.id}:1">✅ Autorizar (${r.cost} de ouro)</button><button class="btn btn-ghost btn-sm" data-gq="${r.id}:0">❌ Negar</button></div></div>`).join('') : '<p class="hint">Nenhum pedido pendente. O governante não gastou nada.</p>'}
      <div class="ficha-section-title">💡 Dicas e sugestões</div>${v.tips.length ? v.tips.slice(0, 8).map((m) => `<div class="gx-msg">${esc(m.text)}<small>dia ${m.day}</small></div>`).join('') : '<p class="hint">Sem sugestões por enquanto.</p>'}
      <div class="ficha-section-title">🛠️ O que ele fez sozinho</div>${v.actions.length ? v.actions.slice(0, 10).map((m) => `<div class="gx-msg">${esc(m.text)}<small>dia ${m.day}</small></div>`).join('') : '<p class="hint">Ainda nada.</p>'}
      ${old.length ? `<div class="ficha-section-title">Pedidos anteriores</div>${old.map((r) => `<div class="gx-msg">${esc(r.text)}<small>${esc(r.status)}</small></div>`).join('')}` : ''}`;
  }
  function wireGov(host, sid, refresh) { host.querySelectorAll('[data-gq]').forEach((b) => b.addEventListener('click', async () => { const [id, ap] = b.dataset.gq.split(':'); await call(`/city/${sid}/governor/request/${id}`, 'POST', { approve: ap === '1' }); refresh && refresh(); })); }
  function renderIntrigas(c, reb) {
    return `<p class="hint">Cidades e reinos pensam por conta própria. Quando ficam descontentes e ambiciosos, podem firmar <strong>alianças secretas</strong> com reinos vizinhos ou facções — sem avisar você — e até <strong>declarar independência</strong>, entrando em guerra contra a coroa e os aliados dela.</p>
      <div class="ficha-section-title">🕵️ Alianças descobertas nesta cidade</div>
      ${c.pacts.length ? `<div class="gx-grid">${c.pacts.map((p) => `<div class="gx-card"><h4>${p.partnerType === 'faction' ? '🕶️' : '🏰'} ${esc(p.partner)}</h4><div class="hint">Apoio secreto ${p.strength} · desde o dia ${p.since}</div><div class="gx-actions"><button class="btn btn-secondary btn-sm" data-gpb="${p.id}">Romper (150 de ouro)</button></div></div>`).join('')}</div>` : '<p class="hint">Nenhuma aliança secreta conhecida. Isso <em>não</em> garante que não exista alguma.</p>'}
      <div class="gx-actions"><button class="btn btn-primary" id="gxInv">🔎 Investigar a cidade (100 de ouro)</button></div>
      <p class="hint">O governante local, se for honesto, avisa quando ouve rumores. Se a cidade se declarar independente, todos os apoiadores secretos são revelados.</p>
      ${reb.length ? `<div class="ficha-section-title">🏴 Rebeliões registradas</div>${reb.map(rebCard).join('')}` : ''}`;
  }
  function wireIntrigas(host, sid, refresh) {
    const i = host.querySelector('#gxInv'); if (i) i.addEventListener('click', async () => { await call('/investigate', 'POST', { type: 'city', id: sid }); refresh && refresh(); });
    host.querySelectorAll('[data-gpb]').forEach((b) => b.addEventListener('click', async () => { await call(`/pact/${b.dataset.gpb}/break`, 'POST'); refresh && refresh(); }));
  }
  const rebCard = (r) => `<div class="gx-card"><h4>🏴 ${esc(r.name)} <small>(dia ${r.day})</small></h4><div>Inimigos declarados: ${r.enemies.map((e) => esc(e.name)).join(', ')}</div><div>Apoiadores: ${r.backers.length ? r.backers.map((b) => esc(b.name)).join(', ') : 'nenhum conhecido'}</div><div class="hint">Força rebelde estimada: ${r.strength}</div></div>`;

  // ------------------------------------------------------------- JANELA DE DOMÍNIOS
  const S = { root: null, v: null, tab: 'guerra' };
  const TABS = [['guerra', '🗡️ Fim da guerra'], ['conquista', '⚔️ Conquista e domínios'], ['corrupcao', '🕶️ Caminho da corrupção'], ['rebelioes', '🏴 Rebeliões e intrigas'], ['cronica', '📜 Crônica']];
  function ensure() {
    if (S.root && S.root.isConnected) return S.root; const r = document.createElement('div'); r.className = 'gx-overlay'; r.hidden = true; r.setAttribute('role', 'dialog'); r.setAttribute('aria-modal', 'true'); r.setAttribute('aria-label', 'Domínios, corrupção e intrigas');
    r.innerHTML = '<div class="gx-win"><header class="gx-top"><h2>🏰 Domínios, Corrupção e Intrigas</h2><button type="button" class="gx-x" aria-label="Fechar">✕</button></header><div class="gx-main"><nav class="gx-nav" id="gxNav"></nav><div class="gx-body" id="gxBody"></div></div></div>'; document.body.appendChild(r);
    r.addEventListener('click', (e) => { if (e.target === r) fechar(); }); r.querySelector('.gx-x').addEventListener('click', fechar); document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !r.hidden) fechar(); }); S.root = r; return r;
  }
  async function abrir(tab) { ensure(); if (tab) S.tab = tab; S.root.hidden = false; await carregar(); }
  function fechar() { if (S.root) S.root.hidden = true; }
  async function carregar() { try { S.v = await API().dominion(); } catch (e) { S.root.querySelector('#gxBody').innerHTML = `<p>⚠️ ${esc(e.message)}</p>`; return; } desenhar(); }
  function desenhar() {
    const nav = S.root.querySelector('#gxNav'); nav.innerHTML = TABS.map(([k, l]) => `<button type="button" data-t="${k}" aria-selected="${k === S.tab}">${l}</button>`).join(''); nav.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { S.tab = b.dataset.t; desenhar(); }));
    const body = S.root.querySelector('#gxBody'); const v = S.v; body.innerHTML = S.tab === 'guerra' ? guerra(v) : S.tab === 'conquista' ? conquista(v) : S.tab === 'corrupcao' ? corrupcao(v.corruption) : S.tab === 'rebelioes' ? rebelioes(v) : `<h3>Crônica</h3>${v.log.length ? v.log.map((l) => `<div class="gx-msg">${l.icon || ''} ${esc(l.text)}<small>dia ${l.day}</small></div>`).join('') : '<p class="hint">Nada registrado ainda.</p>'}`; liga(body);
  }
  function guerra(v) {
    const w = v.war || [];
    const card = (x) => `<div class="gx-card" data-war="${x.aiId}"><h4>🗡️ Guerra contra ${esc(x.name)}${x.kingDead ? ' — 👑 rei morto' : ''}</h4>
      <div class="hint">Regiões tomadas nesta guerra: <strong>${x.regionsTaken}</strong> · exército inimigo: ${x.military}</div>
      <div>Seu poder: ${x.armyPower} × defesa da capital: ${x.defense}</div>${bar(x.assaultChance, x.assaultChance < 35 ? 'bad' : 'ok')}<div class="hint">Chance de matar o rei no assalto: ${x.assaultChance}% · custo ${x.assaultCost} de ouro · fracasso custa 25–40% das tropas</div>
      <p class="hint">${esc(x.why)}</p>
      ${x.kingDead ? '<p><strong>O rei caiu.</strong> Vá à aba “Conquista e domínios” para tomar o reino.</p>' : `<div class="gx-actions"><button class="btn btn-primary" data-assault="${x.aiId}" ${x.canAssault ? '' : 'disabled'}>👑 Assaltar a capital e matar o rei</button></div>`}
      <div class="gx-actions"><button class="btn btn-ghost" data-peace="${x.aiId}">🕊️ Propor acordo de paz (${x.peaceCost})</button></div>${x.peaceRefusal ? `<p class="hint">⚠️ ${esc(x.peaceRefusal)}</p>` : ''}</div>`;
    return `<h3>Como uma guerra termina</h3><p class="hint">Só há <strong>dois fins</strong>: <strong>1)</strong> um acordo de paz (o inimigo pode recusar por rancor), ou <strong>2)</strong> um reino derrota o outro: você toma ao menos 1 região, assalta a capital e mata o rei principal; depois toma o reino.</p>${w.length ? `<div class="gx-grid">${w.map(card).join('')}</div>` : '<p class="hint">Você não está em guerra com ninguém.</p>'}${(v.aiWars || []).length ? `<h3>Guerras entre reinos de IA (por causa das rebeliões)</h3>${v.aiWars.map((a) => `<div class="gx-msg">⚔️ ${esc(a.a)} contra ${esc(a.b)} <small>desde o dia ${a.since} · ${a.battles} batalhas (${a.aWins} x ${a.bWins})</small></div>`).join('')}` : ''}`;
  }
  function conquista(v) {
    const kinds = v.kinds.map((k) => `<label class="gx-kind"><input type="radio" name="gxKind" value="${k.key}"><div><strong>${k.icon} ${esc(k.name)}</strong><div class="hint">${esc(k.desc)} Tributo ${k.tributeRange[0]}–${k.tributeRange[1]}%.</div></div></label>`).join('');
    const cand = v.candidates.length ? v.candidates.map((c) => `<div class="gx-card" data-ai="${c.aiId}"><h4>🏆 ${esc(c.name)} foi derrotado: o rei está morto</h4><div class="hint">${esc(c.why)} Regiões tomadas: ${c.regionsTaken}.</div>
      <p><strong>1. Defina o status do reino conquistado:</strong></p>${kinds}<p><strong>2. Envie uma pessoa de confiança para governar em seu nome:</strong></p>
      <select class="gx-gov">${v.governors.map((g) => `<option value="${g.id}">${g.icon} ${esc(g.name)} — ${esc(g.role)} (habilidade ${g.skill}%)</option>`).join('')}</select>
      <div class="gx-actions"><button class="btn btn-primary" data-conquer="${c.aiId}" ${v.governors.length ? '' : 'disabled'}>Tomar o reino</button></div>${v.governors.length ? '' : '<p class="hint">Você não tem ninguém livre para governar.</p>'}</div>`).join('') : '<p class="hint">Nenhuma vitória pendente. Uma guerra só termina de dois jeitos: acordo de paz, ou matar o rei principal do inimigo (aba “Fim da guerra”) e então tomar o reino.</p>';
    const realms = v.realms.length ? v.realms.map((r) => realmCard(r, v)).join('') : '<p class="hint">Você ainda não domina nenhum reino conquistado.</p>';
    return `<h3>Pós-guerra: tomar o reino inimigo</h3>${cand}<h3>Seus domínios</h3><div class="gx-grid">${realms}</div>`;
  }
  function realmCard(r, v) {
    const off = r.status !== 'ativo'; const focus = r.kind === 'produtivo' ? `<label>Foco <select data-f="focus">${Object.entries(v.focuses).map(([k, n]) => `<option value="${k}" ${r.macro.focus === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>` : '';
    return `<div class="gx-card" data-realm="${r.aiId}"><h4>${r.icon} ${esc(r.name)} — ${esc(r.kindName)} ${off ? '🏴 (independente)' : ''}</h4>
      <div class="hint">Governador enviado: <strong>${esc(r.governor.name)}</strong> (habilidade ${r.governor.skill}, lealdade ${r.governor.loyalty})</div>
      <div>Lealdade do povo: ${r.loyalty}%</div>${bar(r.loyalty, r.loyalty < 35 ? 'bad' : 'ok')}<div>Agitação: ${r.unrest}%</div>${bar(r.unrest, r.unrest > 40 ? 'bad' : '')}
      <div class="hint">Riqueza ${r.wealth} · Exército ${r.military} · Total arrecadado: ${r.totalPaid}</div>
      ${off ? `<p class="hint">Este domínio se rebelou. Veja a aba Rebeliões.</p><div class="gx-actions"><button class="btn btn-primary btn-sm" data-reconquer="${r.aiId}">⚔️ Reconquistar (300 de ouro + exército)</button></div>` : `<div class="gx-actions"><label>Imposto % <input type="number" data-f="taxRate" min="0" max="40" value="${r.macro.taxRate}" style="width:64px"></label><label>Tributo % <input type="number" data-f="tributePct" min="${r.macro.tributeRange[0]}" max="${r.macro.tributeRange[1]}" value="${r.macro.tributePct}" style="width:64px"></label>${focus}<button class="btn btn-primary btn-sm" data-macro="${r.aiId}">Aplicar</button></div>
      <p class="hint">🔒 Você decide só o macro (imposto, tributo e foco). O dia a dia é do governador.</p>${r.advice.map((a) => `<div class="gx-msg">💡 ${esc(a)}</div>`).join('')}
      <div class="gx-actions"><button class="btn btn-ghost btn-sm" data-release="${r.aiId}">Libertar</button></div>`}</div>`;
  }
  function corrupcao(c) {
    const orgs = c.orgs.map((o) => `<div class="gx-card"><h4>${o.icon} ${esc(o.name)}</h4><div class="hint">${esc(o.specialty)}${o.strength != null ? ' · força ' + o.strength : ''}</div><div class="hint">${esc(o.bonus)}</div>${o.allied ? `<div>🤝 Aliança nível ${o.level} · rendeu ${o.earned}</div>` : ''}<div class="gx-actions">${c.active ? `<button class="btn btn-primary btn-sm" data-ally="${o.id}" ${o.level >= 3 ? 'disabled' : ''}>${o.allied ? 'Subir nível' : 'Aliar-se'} (${o.allied ? c.costs.levelCost * o.level : c.costs.allyCost})</button>${o.allied ? `<button class="btn btn-ghost btn-sm" data-ally-break="${o.id}">Romper</button>` : ''}` : '<span class="hint">Adote o caminho primeiro.</span>'}</div></div>`).join('');
    return `<h3>${c.active ? '🕶️ Seu reino é um REINO CORRUPTO' : 'Tornar o reino corrupto'}</h3>
      <div class="gx-grid"><div class="gx-card"><h4>Vantagens</h4><ul class="gx-pros">${c.pros.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></div><div class="gx-card"><h4>Riscos e consequências</h4><ul class="gx-cons">${c.cons.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></div></div>
      ${c.active ? `<div class="gx-card"><div>Exposição (risco de escândalo): ${c.exposure}%</div>${bar(c.exposure, c.exposure > 70 ? 'bad' : '')}<div class="hint">Corrupção do reino ${c.corruption} · reputação ${c.reputation} · escândalos: ${c.scandals} · ganhos totais: ${c.earned}</div><div class="gx-actions"><button class="btn btn-ghost btn-sm" id="gxLeave">Abandonar o caminho (${c.costs.leaveCost})</button></div></div>` : `<div class="gx-actions"><button class="btn btn-primary" id="gxAdopt">Adotar o caminho da corrupção (${c.costs.adoptCost} de ouro)</button></div>`}
      <h3>Facções disponíveis para aliança</h3><div class="gx-grid">${orgs}</div>`;
  }
  function rebelioes(v) {
    const cities = v.cities.filter((c) => c.pacts.length); return `<h3>Rebeliões</h3>${v.rebellions.length ? v.rebellions.map(rebCard).join('') : '<p class="hint">Nenhuma rebelião até agora.</p>'}<h3>Alianças secretas descobertas</h3>${cities.length ? cities.map((c) => `<div class="gx-card"><h4>${esc(c.name)}</h4>${c.pacts.map((p) => `<div>🕵️ ${esc(p.partner)} (apoio ${p.strength})</div>`).join('')}</div>`).join('') : '<p class="hint">Nenhuma descoberta. Use "Investigar" na aba Intrigas de cada cidade.</p>'}`;
  }
  function liga(body) {
    const refresh = async () => { await carregar(); try { if (K.refreshAll) K.refreshAll(true); } catch { /* sem refresh */ } };
    body.querySelectorAll('[data-conquer]').forEach((b) => b.addEventListener('click', async () => { const card = b.closest('[data-ai]'); const kind = (card.querySelector('input[name=gxKind]:checked') || {}).value; if (!kind) { toast('Escolha o status do reino conquistado.'); return; } await call('/conquer', 'POST', { aiId: Number(b.dataset.conquer), kind, governorId: Number(card.querySelector('.gx-gov').value) }); refresh(); }));
    body.querySelectorAll('[data-assault]').forEach((b) => b.addEventListener('click', async () => { if (!confirm('Lançar o assalto decisivo à capital? Custa ouro e tropas se fracassar.')) return; await call(`/war/${b.dataset.assault}/assault`, 'POST'); refresh(); }));
    body.querySelectorAll('[data-peace]').forEach((b) => b.addEventListener('click', async () => { await call(`/war/${b.dataset.peace}/peace`, 'POST'); refresh(); }));
    body.querySelectorAll('[data-reconquer]').forEach((b) => b.addEventListener('click', async () => { if (!confirm('Marchar para reconquistar este domínio?')) return; await call(`/realm/${b.dataset.reconquer}/reconquer`, 'POST'); refresh(); }));
    body.querySelectorAll('[data-macro]').forEach((b) => b.addEventListener('click', async () => { const card = b.closest('[data-realm]'); const p = {}; card.querySelectorAll('[data-f]').forEach((f) => { p[f.dataset.f] = f.tagName === 'SELECT' ? f.value : Number(f.value); }); await call(`/realm/${b.dataset.macro}/macro`, 'POST', p); refresh(); }));
    body.querySelectorAll('[data-release]').forEach((b) => b.addEventListener('click', async () => { if (!confirm('Libertar este domínio?')) return; await call(`/realm/${b.dataset.release}/release`, 'POST'); refresh(); }));
    const a = body.querySelector('#gxAdopt'); if (a) a.addEventListener('click', async () => { await call('/corruption/adopt', 'POST'); refresh(); }); const l = body.querySelector('#gxLeave'); if (l) l.addEventListener('click', async () => { if (!confirm('Abandonar o caminho da corrupção? As facções podem se vingar.')) return; await call('/corruption/leave', 'POST'); refresh(); });
    body.querySelectorAll('[data-ally]').forEach((b) => b.addEventListener('click', async () => { await call('/corruption/ally', 'POST', { orgId: Number(b.dataset.ally) }); refresh(); })); body.querySelectorAll('[data-ally-break]').forEach((b) => b.addEventListener('click', async () => { await call('/corruption/break', 'POST', { orgId: Number(b.dataset.allyBreak) }); refresh(); }));
  }
  K.gestao = { cityTab, abrir, fechar };
  K.dominios = { abrir, fechar };

  // botão de acesso na barra de ferramentas (ux.js cria .ux-tools depois que o reino carrega)
  let tries = 0; const iv = setInterval(() => { tries++; const t = document.querySelector('.ux-tools'); if (t && !document.getElementById('gxBtn')) { clearInterval(iv); const b = document.createElement('button'); b.className = 'ux-btn'; b.id = 'gxBtn'; b.type = 'button'; b.title = 'Domínios, corrupção e intrigas'; b.innerHTML = '🏰<span class="ux-label"> Domínios</span>'; b.addEventListener('click', () => abrir()); t.appendChild(b); } else if (tries > 80) clearInterval(iv); }, 500);
})();
