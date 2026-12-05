// js/cassino.js — Etapa 121: Grande Cassino do Reino (mesas 2D de 21, roleta, pôquer e truco).
// Só abre com a construção "cassino" ativa; todas as regras e o sorteio ficam no servidor (/api/casino).
// Aqui só se desenha a mesa: feltro, cartas, fichas, roleta e o hash da semente (conferência de jogo limpo).
(function () {
  const K = window.KOT, API = (typeof Api !== 'undefined' ? Api : window.Api); if (!K || !API) return;
  const esc = K.escapeHtml || ((s) => String(s)), reduced = () => document.documentElement.classList.contains('a11y-rm') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const call = (p, o) => API.raw('/casino' + p, o);
  const NAMES = { bj: '21', rol: 'Roleta', pk: 'Pôquer', tr: 'Truco' };
  const ICON = { bj: '🂡', rol: '🎡', pk: '♠️', tr: '🃏' };
  const SUIT = { O: ['♦', 'r'], C: ['♥', 'r'], E: ['♠', 'k'], P: ['♣', 'k'] };
  const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
  const S = { info: {}, diff: 'normal', sel: null, fam: 'Todos', root: null, st: null, game: null, id: null, view: null, last: null, busy: false, bet: 0, chips: [], msg: '' };

  /* ---------------------------------------------------------------- peças */
  function card(c, o = {}) {
    if (!c || c === '??') return `<span class="cz-card cz-back${o.small ? ' cz-sm' : ''}" aria-label="carta virada"></span>`;
    const r = c[0] === 'T' ? '10' : c[0], [su, cor] = SUIT[c[1]] || ['?', 'k'];
    return `<span class="cz-card cz-${cor}${o.small ? ' cz-sm' : ''}${o.glow ? ' cz-glow' : ''}${o.btn ? ' cz-pick' : ''}" ${o.btn ? `role="button" tabindex="0" data-i="${o.i}"` : ''} aria-label="${r} de ${{ O: 'ouros', C: 'copas', E: 'espadas', P: 'paus' }[c[1]]}"><b>${r}</b><i>${su}</i><em>${su}</em></span>`;
  }
  const cards = (arr, o) => `<span class="cz-hand">${(arr || []).map((c, i) => card(c, { ...o, i })).join('')}</span>`;
  const chip = (n) => `<span class="cz-chip" data-v="${n}">${n}</span>`;
  const stack = (n) => { let h = ''; for (const v of [100, 50, 10, 5, 1]) { let k = 0; while (n >= v && k < 4) { h += chip(v); n -= v; k++; } } return `<span class="cz-stack" aria-hidden="true">${h}</span>`; };
  const fmt = (n) => Number(n || 0).toLocaleString('pt-BR');
  const toast = (m) => { try { K.showToast(m); } catch { /* sem aviso */ } };

  /* ---------------------------------------------------------------- estrutura */
  function ensure() {
    if (S.root && S.root.isConnected) return S.root;
    const r = document.createElement('div'); r.className = 'cz-overlay'; r.id = 'czRoot'; r.setAttribute('role', 'dialog'); r.setAttribute('aria-modal', 'true'); r.setAttribute('aria-label', 'Grande Cassino do Reino');
    r.innerHTML = `<div class="cz-hall"><header class="cz-top"><div class="cz-sign"><span class="cz-bulbs" aria-hidden="true"></span><h2>🎰 Grande Cassino do Reino</h2></div><div class="cz-purse" id="czPurse" aria-live="polite"></div><button type="button" class="cz-x" id="czClose" aria-label="Fechar o cassino">✕</button></header><nav class="cz-tabs" id="czTabs" role="tablist"></nav><main class="cz-room" id="czRoom"></main><footer class="cz-foot" id="czFoot"></footer></div>`;
    document.body.appendChild(r); S.root = r;
    r.addEventListener('click', (e) => { if (e.target === r) fechar(); });
    r.querySelector('#czClose').addEventListener('click', fechar);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && S.root && S.root.isConnected && !S.root.hidden) fechar(); });
    return r;
  }
  const $ = (id) => S.root.querySelector('#' + id);
  async function abrir(game) {
    ensure(); S.root.hidden = false; document.body.classList.add('cz-open');
    try { S.st = await call(''); } catch (e) { toast('⚠️ ' + e.message); fechar(); return; }
    for (const g of S.st.games || []) { NAMES[g.key] = g.name; if (g.icon) ICON[g.key] = g.icon; S.info[g.key] = g; }
    if (!S.st.built) { toast('🎰 Construa e ative o Grande Cassino do Reino para jogar.'); fechar(); return; }
    S.chips = [S.st.limits.min, S.st.limits.min * 2, S.st.limits.min * 5, S.st.limits.max].filter((v, i, a) => v <= S.st.limits.max && a.indexOf(v) === i);
    S.bet = S.bet >= S.st.limits.min && S.bet <= S.st.limits.max ? S.bet : S.st.limits.min;
    tabs(); purse(); const open = (S.st.open || [])[0]; if (!game && open) { game = open.game; S.id = open.id; S.view = open.view; } go(game || 'lobby');
    const f = S.root.querySelector('.cz-x'); if (f) f.focus();
  }
  function fechar() { if (!S.root) return; S.root.hidden = true; document.body.classList.remove('cz-open'); try { K.refreshAll && K.refreshAll(true); } catch { /* sem atualização */ } }
  function purse() { const t = S.st.today, l = S.st.limits; $('czPurse').innerHTML = `<span title="Seu ouro">🪙 <b id="czGold">${fmt(S.st.gold)}</b></span><span title="Aposta mínima e máxima deste nível">🎟️ ${l.min}–${l.max}</span><span title="O cassino só paga este lucro por dia">📈 resta ${fmt(t.gainLeft)} hoje</span>`; }
  function tabs() { const t = [['lobby', '🏛️ Salão'], ['bj', '21'], ['rol', '🎡 Roleta'], ['pk', '♠️ Pôquer'], ['tr', '🃏 Truco']]; if (S.game && S.info[S.game] && S.info[S.game].ai) t.push([S.game, (ICON[S.game] || '') + ' ' + NAMES[S.game]]); $('czTabs').innerHTML = t.map(([k, n]) => `<button type="button" role="tab" class="cz-tab" data-g="${k}" aria-selected="${k === S.game}">${esc(n)}</button>`).join(''); $('czTabs').querySelectorAll('.cz-tab').forEach((b) => b.addEventListener('click', () => go(b.dataset.g))); }
  function go(g) {
    if (S.busy) return; S.game = g; S.msg = ''; S.sel = null; tabs(); $('czTabs').querySelectorAll('.cz-tab').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.g === g)));
    const open = (S.st.open || []).find((o) => o.game === g); if (open) { S.id = open.id; S.view = open.view; } else if (g !== 'rol') { S.id = null; S.view = null; }
    if (g === 'lobby') return lobby(); draw();
  }

  /* ---------------------------------------------------------------- salão */
  function lobby() {
    const st = S.st, l = st.limits, rec = st.recent || [];
    $('czFoot').innerHTML = '';
    $('czRoom').innerHTML = `<section class="cz-lobby"><div class="cz-lvl">Cassino nível <b>${st.level}</b> · apostas ${l.min}–${l.max} · lucro máximo ${fmt(l.dailyGain)} por dia</div>
      <div class="cz-doors">${['bj', 'rol', 'pk', 'tr'].map((g) => `<button type="button" class="cz-door" data-g="${g}"><span class="cz-di">${ICON[g]}</span><b>${NAMES[g]}</b><small>${{ bj: 'Chegue a 21 sem estourar. Natural paga 3 para 2.', rol: 'Roleta europeia (0–36). Cor, par, dúzia ou número cheio.', pk: 'Texas hold’em de limite contra o crupiê.', tr: 'Truco paulista de 2: manilhas, truco, seis, nove e doze.' }[g]}</small>${(st.open || []).some((o) => o.game === g) ? '<em>mesa aberta</em>' : ''}</button>`).join('')}</div>
      ${kitLobby()}
      <div class="cz-sub"><b>🕶️ Quem manda na casa?</b> A facção do jogo controla <b>${st.control || 0}%</b> do cassino: esse tanto do que o cassino rende (e das fichas que você perde) vai para o mercado negro, e o limite de lucro diário cai. <button type="button" class="cz-subbtn" id="czSub">Abrir o submundo</button></div>
      <div class="cz-fair"><b>🔐 Jogo limpo</b> Antes de cada rodada você vê o <i>hash</i> (sha256) da semente do sorteio; ao final a semente é revelada e você confere que a mesa não mudou o baralho. A casa nunca vê a sua mão para decidir.</div>
      <div class="cz-hist"><b>Últimas mesas</b>${rec.length ? rec.map((r) => `<span class="cz-h ${r.payout > r.paid ? 'w' : r.payout === r.paid ? 'e' : 'l'}">${esc(r.name || NAMES[r.game])} · ${r.payout - r.paid >= 0 ? '+' : ''}${r.payout - r.paid}</span>`).join('') : '<span class="cz-h e">Nenhuma ainda — faça a sua aposta.</span>'}</div>
      <p class="cz-hint" aria-hidden="true">A casa sempre tem uma pequena vantagem. Jogue por diversão, com o ouro que o reino pode perder.</p></section>`;
    $('czRoom').querySelectorAll('.cz-door').forEach((b) => b.addEventListener('click', () => go(b.dataset.g))); $('czRoom').querySelectorAll('.kz-fam').forEach((b) => b.addEventListener('click', () => { S.fam = b.dataset.f; lobby(); })); const sb = $('czSub'); if (sb) sb.addEventListener('click', () => { fechar(); if (K.submundo) K.submundo.abrir(); });
  }

  /* ---------------------------------------------------------------- aposta (21, pôquer, truco) */
  function betBar(label) {
    const l = S.st.limits; return `<div class="cz-betbar"><span>Aposta</span><button type="button" class="cz-step" data-d="-1" aria-label="Diminuir aposta">−</button><output id="czBet" aria-live="polite">${S.bet}</output><button type="button" class="cz-step" data-d="1" aria-label="Aumentar aposta">+</button>${S.chips.map((c) => `<button type="button" class="cz-chipbtn" data-c="${c}" aria-label="Apostar ${c}">${chip(c)}</button>`).join('')}<button type="button" class="cz-go" id="czDeal">${label}</button></div>`;
  }
  function bindBet(onDeal) {
    const l = S.st.limits, set = (v) => { S.bet = Math.max(l.min, Math.min(l.max, Math.floor(v))); const o = $('czBet'); if (o) o.textContent = S.bet; };
    S.root.querySelectorAll('.cz-step').forEach((b) => b.addEventListener('click', () => set(S.bet + Number(b.dataset.d) * Math.max(1, Math.round(l.min / 2)))));
    S.root.querySelectorAll('.cz-chipbtn').forEach((b) => b.addEventListener('click', () => set(Number(b.dataset.c))));
    const d = $('czDeal'); if (d) d.addEventListener('click', onDeal);
  }
  async function run(fn) {
    if (S.busy) return; S.busy = true; S.root.classList.add('cz-wait');
    try { const r = await fn(); S.busy = false; S.root.classList.remove('cz-wait'); apply(r); } catch (e) { S.busy = false; S.root.classList.remove('cz-wait'); S.msg = e.message; draw(); toast('⚠️ ' + e.message); }
  }
  function apply(r) {
    S.id = r.id; S.view = r.view; S.last = r.settle || null; if (r.gold != null) S.st.gold = r.gold;
    if (r.settle) { const t = S.st.today; t.net += r.settle.net; t.gainLeft = Math.max(0, S.st.limits.dailyGain - Math.max(0, t.net)); S.st.open = (S.st.open || []).filter((o) => o.game !== r.game); S.st.recent = [{ game: r.game, name: NAMES[r.game], paid: r.view.paid, payout: r.settle.payout }, ...(S.st.recent || [])].slice(0, 8); for (const s of r.settle.found || []) toast(`🎁 Segredo do cassino: ${s.name}! ${s.label}`); if (r.settle.found && r.settle.found.length && K.fx && K.fx.unlock) r.settle.found.forEach((s) => { try { K.fx.unlock(s.id); } catch { /* segue */ } }); }
    else { S.st.open = [...(S.st.open || []).filter((o) => o.game !== r.game), { id: r.id, game: r.game, view: r.view }]; }
    purse(); S.msg = ''; draw();
    if (r.settle) { const net = r.settle.net; const mood = net > 0 ? 'win' : net < 0 ? 'lose' : 'tie'; dealerSay(mood); if (net > 0) celebrate(); }
    else dealerSay('deal');
  }
  const start = (g, body) => run(() => call('/start/' + g, { method: 'POST', body }));
  const act = (a) => run(() => call('/' + S.id + '/act', { method: 'POST', body: a }));


  /* ---------------------------------------------------------------- Etapa 133: os 26 jogos contra a IA (tela genérica por "zonas") */
  const esc2 = (t) => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const DL = { facil: ['Fácil', '×1,7'], normal: ['Normal', '×2'], dificil: ['Difícil', '×2,2'], mestre: ['Mestre', '×2,5'] };
  const attr = (o) => esc2(JSON.stringify(o));
  function kitLobby() {
    const all = (S.st.games || []).filter((g) => g.ai), fams = ['Todos', ...new Set(all.map((g) => g.family))]; const list = all.filter((g) => S.fam === 'Todos' || g.family === S.fam);
    return `<div class="kz-lobby"><h3>🤖 Mesas contra a IA <small>${all.length} jogos — você joga sempre contra uma IA que pensa, em 4 dificuldades</small></h3><div class="kz-fams">${fams.map((f) => `<button type="button" class="kz-fam${f === S.fam ? ' on' : ''}" data-f="${esc2(f)}">${esc2(f)}</button>`).join('')}</div>
      <div class="cz-doors kz-doors">${list.map((g) => `<button type="button" class="cz-door" data-g="${g.key}"><span class="cz-di">${g.icon}</span><b>${esc2(g.name)}</b><small>${esc2(g.blurb)}</small>${(S.st.open || []).some((o) => o.game === g.key) ? '<em>mesa aberta</em>' : ''}</button>`).join('')}</div></div>`;
  }
  function zoneHtml(z, zi) {
    const v = S.view; const lab = z.label ? `<div class="kz-lab">${esc2(z.label)}</div>` : '';
    if (z.kind === 'text') return `<div class="kz-zone kz-text">${lab}${(z.lines || []).filter(Boolean).map((l) => `<div class="kz-line">${esc2(l)}</div>`).join('')}</div>`;
    if (z.kind === 'cards') return `<div class="kz-zone">${lab}<div class="kz-cards${z.small ? ' sm' : ''}">${(z.items || []).map((it) => itemHtml(it)).join('') || '<span class="kz-none">—</span>'}</div></div>`;
    if (z.kind === 'btns') return `<div class="kz-zone">${lab}<div class="kz-btns">${(z.items || []).map((it) => `<button type="button" class="cz-act kz-b ${it.cls || ''}" data-act="${attr(it.act)}"${it.color ? ` style="--c:${esc2(it.color)}"` : ''}>${esc2(it.t)}</button>`).join('')}</div></div>`;
    if (z.kind === 'grid') { const mvs = v.two ? v.moves || [] : null; const froms = mvs ? new Set(mvs.map((m) => Number(m.split('>')[0]))) : null; const tos = mvs && S.sel != null ? new Set(mvs.filter((m) => Number(m.split('>')[0]) === S.sel).map((m) => Number(m.split('>')[1]))) : null;
      return `<div class="kz-zone">${lab}<div class="kz-grid${z.small ? ' sm' : ''}${z.round ? ' round' : ''}${z.green ? ' green' : ''}${z.checker ? ' checker' : ''}${z.dots ? ' dots' : ''}" style="grid-template-columns:repeat(${z.cols},1fr)">${z.cells.map((c) => { let cls = c.cls || ''; let act = c.act ? attr(c.act) : ''; let two = ''; if (mvs) { cls = cls.replace(' go', ''); if (froms.has(c.id) && S.sel == null) cls += ' go'; if (S.sel === c.id) cls += ' sel'; if (tos && tos.has(c.id)) cls += ' go tgt'; two = ` data-cell="${c.id}"`; } return `<button type="button" class="kz-c ${esc2(cls)}"${act ? ` data-act="${act}"` : ''}${two}${c.act || mvs ? '' : ' tabindex="-1" disabled'}>${esc2(c.t || '')}</button>`; }).join('')}</div></div>`; }
    if (z.kind === 'pick') return `<div class="kz-zone kz-pick" data-key="${esc2(z.key)}" data-min="${z.min}" data-max="${z.max}">${lab}<div class="kz-cards">${z.items.map((it, i) => itemHtml(it, ` data-i="${i}"`)).join('')}</div>${z.off ? '' : `<button type="button" class="cz-act kz-ok" data-pickok="1">${esc2(z.ok || 'Confirmar')}</button><span class="kz-cnt"></span>`}</div>`;
    if (z.kind === 'slots') return `<div class="kz-zone kz-slots" data-key="${esc2(z.key)}" data-opts="${esc2(JSON.stringify(z.options))}">${lab}<div class="kz-cards">${Array.from({ length: z.n }, (_, i) => `<button type="button" class="kz-it kz-slot" data-v="0" data-i="${i}">${esc2(z.options[0])}</button>`).join('')}</div><button type="button" class="cz-act kz-ok" data-slotok="1">${esc2(z.ok || 'Confirmar')}</button></div>`;
    return '';
  }
  function itemHtml(it, extra = '') { const sty = it.color ? ` style="--c:${esc2(it.color)}"` : ''; return `<button type="button" class="kz-it ${esc2(it.cls || '')}"${extra}${it.act ? ` data-act="${attr(it.act)}"` : ' tabindex="-1"'}${sty}><span class="kz-t">${esc2(it.t)}</span>${it.sub ? `<small>${esc2(it.sub)}</small>` : ''}</button>`; }
  function kit() {
    const g = S.game, info = S.info[g] || {}, v = S.view; $('czFoot').innerHTML = '';
    if (fresh()) {
      const res = v && v.status === 'done' ? resultBox() : '';
      const frozen = v && v.status === 'done' ? `<div class="kz-final">${(v.zones || []).map(zoneHtml).join('').replace(/ data-act="[^"]*"/g, '').replace(/<button type="button" class="cz-act kz-ok"[^>]*>.*?<\/button>/g, '').replace(/ data-cell="\d+"/g, '')}</div>` : '';
      $('czRoom').innerHTML = felt(`<div class="cz-title">${info.icon} ${esc2(info.name)} <small>contra a IA · ${esc2(info.family || '')}</small></div><p class="kz-rules"><b>Como se joga:</b> ${esc2(info.rules || '')}</p>${v && v.status === 'done' && v.why ? `<p class="kz-why">${esc2(v.why)}</p>` : ''}${frozen}${res}
        <div class="kz-diffs" role="radiogroup" aria-label="Dificuldade da IA">${Object.entries(DL).map(([k, [n, m]]) => `<button type="button" class="kz-diff${S.diff === k ? ' on' : ''}" data-d="${k}" role="radio" aria-checked="${S.diff === k}"><b>${n}</b><small>vitória paga ${m}</small></button>`).join('')}</div>
        <p class="kz-note">Quanto mais difícil a IA, mais ela calcula (e menos erra) — e mais você ganha. Empate devolve a aposta.</p>${betBar('Começar partida')}${msgBox()}`);
      $('czRoom').querySelectorAll('.kz-diff').forEach((b) => b.addEventListener('click', () => { S.diff = b.dataset.d; kit(); }));
      return bindBet(() => start(g, { bet: S.bet, difficulty: S.diff }));
    }
    $('czRoom').innerHTML = felt(`<div class="cz-title">${info.icon} ${esc2(info.name)} <small>IA ${esc2(v.diffLabel)} · vitória ×${v.mult} · aposta ${fmt(v.paid)} 🪙</small></div><details class="kz-rulesbox"><summary>📖 Regras</summary><p class="kz-rules">${esc2(v.rules || info.rules || '')}</p></details>${(v.zones || []).map(zoneHtml).join('')}<div class="kz-log" aria-live="polite">${(v.log || []).slice(-5).map((l) => `<div>${esc2(l)}</div>`).join('')}</div>${commitBox(v)}${msgBox()}`);
    S.root.querySelectorAll('#czRoom [data-act]').forEach((b) => b.addEventListener('click', () => { const a = JSON.parse(b.dataset.act); if (v.two && b.dataset.cell != null) return; S.sel = null; act(a); }));
    if (v.two) S.root.querySelectorAll('#czRoom [data-cell]').forEach((b) => b.addEventListener('click', () => { const id = Number(b.dataset.cell), mvs = v.moves || []; if (S.sel != null && mvs.includes(S.sel + '>' + id)) { const m = S.sel + '>' + id; S.sel = null; return act({ m }); } S.sel = mvs.some((m) => Number(m.split('>')[0]) === id) ? (S.sel === id ? null : id) : null; kit(); }));
    S.root.querySelectorAll('#czRoom .kz-pick').forEach((z) => { const min = Number(z.dataset.min), max = Number(z.dataset.max), cnt = z.querySelector('.kz-cnt'); const sel = new Set(); const upd = () => { if (cnt) cnt.textContent = `${sel.size} marcada(s)`; const ok = z.querySelector('.kz-ok'); if (ok) ok.disabled = sel.size < min || sel.size > max; }; z.querySelectorAll('.kz-it').forEach((b) => { b.addEventListener('click', () => { const i = Number(b.dataset.i); if (sel.has(i)) sel.delete(i); else if (sel.size < max) sel.add(i); b.classList.toggle('picked', sel.has(i)); upd(); }); }); upd(); const ok = z.querySelector('.kz-ok'); if (ok) ok.addEventListener('click', () => act({ [z.dataset.key]: [...sel].sort((a, b) => a - b) })); });
    S.root.querySelectorAll('#czRoom .kz-slots').forEach((z) => { const opts = JSON.parse(z.dataset.opts); z.querySelectorAll('.kz-slot').forEach((b) => b.addEventListener('click', () => { const n = (Number(b.dataset.v) + 1) % opts.length; b.dataset.v = n; b.textContent = opts[n]; })); z.querySelector('.kz-ok').addEventListener('click', () => act({ [z.dataset.key]: [...z.querySelectorAll('.kz-slot')].map((b) => Number(b.dataset.v)) })); });
  }

  /* ---------------------------------------------------------------- desenho por jogo */
  function draw() { const g = S.game; if (S.info[g] && S.info[g].ai) return kit(); if (g === 'bj') return bj(); if (g === 'pk') return pk(); if (g === 'tr') return tr(); if (g === 'rol') return rol(); lobby(); }
  const felt = (inner, cls = '') => `<section class="cz-felt ${cls}"><div class="cz-rail"></div><div class="cz-dealer" id="czDealer" aria-hidden="true"><div class="cz-dealer-fig"><span class="cz-dealer-hat">🎩</span><span class="cz-dealer-face">🙂</span><span class="cz-dealer-bow">🎀</span></div><div class="cz-dealer-bubble" id="czSay"></div></div><div class="cz-confetti" id="czConfetti" aria-hidden="true"></div>${inner}</section>`;
  const SAY = { deal: ['Boa sorte!', 'A casa observa…', 'Cartas na mesa.', 'Façam suas apostas.', 'Vejamos o que o destino traz.'], win: ['Que mão! 👏', 'A sorte sorri para você!', 'Impressionante!', 'A casa se curva.', 'Você está voando hoje!'], lose: ['A casa agradece. 🎩', 'Quase lá…', 'Hoje foi da casa.', 'Tente de novo, campeão.', 'O azar visita todos.'], tie: ['Empate! Ninguém recua.', 'Dividimos a sorte.', 'Nem você, nem a casa.'] };
  function dealerSay(mood) { try { const d = $('czDealer'), say = $('czSay'); if (!d) return; const faces = { deal: '🙂', win: '😮', lose: '😏', tie: '😐' }; d.className = 'cz-dealer cz-' + mood; const f = d.querySelector('.cz-dealer-face'); if (f) f.textContent = faces[mood] || '🙂'; const list = SAY[mood] || SAY.deal; if (say) { say.textContent = list[Math.floor(Math.random() * list.length)]; say.classList.remove('on'); void say.offsetWidth; say.classList.add('on'); } } catch { /* sem crupiê */ } }
  function celebrate() { if (reduced()) return; try { const c = $('czConfetti'); if (!c) return; const cols = ['#ffd77a', '#e0556a', '#4aa8ff', '#5ad28a', '#c08af0', '#fff2a0']; let h = ''; for (let i = 0; i < 26; i++) h += `<i style="left:${Math.round(Math.random() * 100)}%;background:${cols[i % cols.length]};animation-delay:${(Math.random() * 0.4).toFixed(2)}s;transform:rotate(${Math.round(Math.random() * 360)}deg)"></i>`; c.innerHTML = h; c.classList.add('on'); const felt = c.closest('.cz-felt'); if (felt) { felt.classList.add('cz-celebrate'); setTimeout(() => felt.classList.remove('cz-celebrate'), 1400); } setTimeout(() => { c.classList.remove('on'); c.innerHTML = ''; }, 1700); } catch { /* sem festa */ } }
  const resultBox = () => { const v = S.view, r = S.last; if (!v || v.status !== 'done' || !r) return ''; const net = r.net; const txt = { ganhou: 'Você ganhou!', natural: 'Natural! Paga 3 para 2.', perdeu: 'A casa levou esta.', empate: 'Empate: a aposta volta.' }[v.outcome] || v.outcome; return `<div class="cz-result ${net > 0 ? 'win' : net < 0 ? 'lose' : 'tie'}" role="status"><b>${esc(txt)}</b><span>${net > 0 ? '+' : ''}${fmt(net)} 🪙</span>${r.capped ? '<small>⚖️ Limite diário de lucro atingido: só a aposta voltou.</small>' : ''}</div>${seedBox(v)}`; };
  const seedBox = (v) => `<details class="cz-seed" open><summary>🔐 Conferir o sorteio</summary><p>Hash mostrado antes: <code>${esc(v.commit)}</code></p><p>Semente revelada: <code>${esc(v.seed || '')}</code></p><p class="cz-small">Para conferir: sha256(semente) deve ser igual ao hash.</p></details>`;
  const commitBox = (v) => v && v.status !== 'done' ? `<p class="cz-commit" title="Hash sha256 da semente, mostrado antes de jogar">🔐 <code>${esc(String(v.commit).slice(0, 24))}…</code></p>` : '';
  const msgBox = () => S.msg ? `<p class="cz-msg" role="alert">⚠️ ${esc(S.msg)}</p>` : '';
  const btn = (a, label, cls = '') => `<button type="button" class="cz-act ${cls}" data-a="${a}">${label}</button>`;
  function bindActs(map) { S.root.querySelectorAll('.cz-act').forEach((b) => b.addEventListener('click', () => map[b.dataset.a] && map[b.dataset.a]())); }
  const fresh = () => !S.view || S.view.status === 'done';

  function bj() {
    const v = S.view; $('czFoot').innerHTML = '';
    if (!v) { $('czRoom').innerHTML = felt(`<div class="cz-title">21 · aposte e receba duas cartas</div><div class="cz-empty">🂠 🂠</div>${betBar('Distribuir')}${msgBox()}`); return bindBet(() => start('bj', { bet: S.bet })); }
    const play = v.status === 'play', al = v.allowed || [];
    $('czRoom').innerHTML = felt(`<div class="cz-row"><span class="cz-who">Crupiê ${v.dealerTotal != null ? `<b>${v.dealerTotal}</b>` : ''}</span>${cards(v.dealer)}</div>
      <div class="cz-pot">${stack(v.paid)}<span>${fmt(v.paid)} 🪙 na mesa</span></div>
      <div class="cz-row"><span class="cz-who">Você <b>${v.playerTotal}</b></span>${cards(v.player, { glow: v.outcome === 'natural' })}</div>
      ${play ? `<div class="cz-acts">${btn('hit', 'Pedir carta')}${btn('stand', 'Parar', 'alt')}${al.includes('double') ? btn('double', 'Dobrar', 'gold') : ''}</div>` : `${resultBox()}${betBar('Nova mão')}`}${commitBox(v)}${msgBox()}`);
    if (play) bindActs({ hit: () => act({ type: 'hit' }), stand: () => act({ type: 'stand' }), double: () => act({ type: 'double' }) }); else bindBet(() => start('bj', { bet: S.bet }));
  }

  function pk() {
    const v = S.view; $('czFoot').innerHTML = '';
    if (!v || v.status === 'done') {
      const done = v && v.status === 'done'; const sd = done && v.showdown;
      $('czRoom').innerHTML = felt(`<div class="cz-title">Pôquer · hold’em de limite · a aposta é o ante e a unidade</div>${done ? `<div class="cz-row"><span class="cz-who">Crupiê ${sd ? esc(sd.b || '') : ''}</span>${cards(v.dealerHole)}</div><div class="cz-board">${cards(v.board)}</div><div class="cz-row"><span class="cz-who">Você ${sd ? esc(sd.p || '') : ''}</span>${cards(v.hole)}</div>${resultBox()}` : '<div class="cz-empty">🂠 🂠 &nbsp; 🂡 🂡 🂡 🂡 🂡</div>'}${betBar(done ? 'Nova mão' : 'Distribuir')}${msgBox()}`);
      return bindBet(() => start('pk', { bet: S.bet }));
    }
    const al = v.allowed || [];
    $('czRoom').innerHTML = felt(`<div class="cz-row"><span class="cz-who">Crupiê</span>${cards(v.dealerHole)}</div>
      <div class="cz-board" aria-label="Mesa">${cards(v.board)}${v.board.length < 5 ? '<span class="cz-slot"></span>'.repeat(5 - v.board.length) : ''}</div>
      <div class="cz-pot">${stack(v.pot)}<span>Pote ${fmt(v.pot)} 🪙 · ${esc(v.street)}</span></div>
      <div class="cz-row"><span class="cz-who">Você ${v.bestNow ? `<b>${esc(v.bestNow)}</b>` : ''}</span>${cards(v.hole)}</div>
      <div class="cz-acts">${al.includes('check') ? btn('check', 'Passar') : ''}${al.includes('bet') ? btn('bet', `Apostar ${v.unit}`, 'gold') : ''}${al.includes('call') ? btn('call', `Pagar ${v.owe}`) : ''}${al.includes('raise') ? btn('raise', `Aumentar (+${v.unit})`, 'gold') : ''}${al.includes('fold') ? btn('fold', 'Desistir', 'alt') : ''}</div>
      <ul class="cz-log">${(v.log || []).map((l) => `<li>${esc(l)}</li>`).join('')}</ul>${commitBox(v)}${msgBox()}`);
    bindActs(Object.fromEntries(['check', 'bet', 'call', 'raise', 'fold'].map((k) => [k, () => act({ type: k })])));
  }

  function tr() {
    const v = S.view; $('czFoot').innerHTML = '';
    if (!v || v.status === 'done') {
      const done = v && v.status === 'done';
      $('czRoom').innerHTML = felt(`<div class="cz-title">Truco · primeiro a 12 pontos · a aposta vale a partida</div>${done ? `<div class="cz-score">Placar final: você <b>${v.score.p}</b> × <b>${v.score.b}</b> crupiê</div><ul class="cz-log">${(v.log || []).map((l) => `<li>${esc(l)}</li>`).join('')}</ul>${resultBox()}` : '<div class="cz-empty">🃏 🃏 🃏</div>'}${betBar(done ? 'Nova partida' : 'Começar')}${msgBox()}`);
      return bindBet(() => start('tr', { bet: S.bet }));
    }
    const al = v.allowed || [], myTurnPlay = al.includes('jogar');
    const mesa = (v.mesa || []).map((m) => `<span class="cz-play ${m.who}">${card(m.card)}<small>${m.who === 'p' ? 'você' : 'crupiê'}</small></span>`).join('');
    $('czRoom').innerHTML = felt(`<div class="cz-score">Mão ${v.hand} · você <b>${v.score.p}</b> × <b>${v.score.b}</b> crupiê · vale <b>${v.valor}</b></div>
      <div class="cz-row"><span class="cz-who">Crupiê</span><span class="cz-hand">${'<span class="cz-card cz-back"></span>'.repeat(v.botCards)}</span><span class="cz-vira"><small>vira</small>${card(v.vira, { small: true })}<small>manilha ${esc(v.manilha)}</small></span></div>
      <div class="cz-table">${mesa || '<span class="cz-empty">mesa vazia</span>'}</div>
      ${v.pend ? `<div class="cz-pend" role="alert">🗣️ O crupiê pediu <b>${esc(v.trucoName)}</b>!</div>` : ''}
      <div class="cz-row"><span class="cz-who">Você ${myTurnPlay ? '· sua vez' : ''}</span>${cards(v.mine, { btn: myTurnPlay })}</div>
      <div class="cz-acts">${al.includes('truco') || al.includes('aumentar') ? btn('truco', v.pend ? `Aumentar` : `${esc(v.nextName || 'Truco')}!`, 'gold') : ''}${al.includes('aceitar') ? btn('aceitar', 'Aceitar') : ''}${al.includes('correr') ? btn('correr', 'Correr', 'alt') : ''}</div>
      <ul class="cz-log">${(v.log || []).map((l) => `<li>${esc(l)}</li>`).join('')}</ul>${commitBox(v)}${msgBox()}`);
    S.root.querySelectorAll('.cz-pick').forEach((c) => { const f = () => act({ type: 'jogar', idx: Number(c.dataset.i) }); c.addEventListener('click', f); c.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); f(); } }); });
    bindActs({ truco: () => act({ type: al.includes('aumentar') ? 'aumentar' : 'truco' }), aceitar: () => act({ type: 'aceitar' }), correr: () => act({ type: 'correr' }) });
  }

  /* ---------------------------------------------------------------- roleta */
  const BETS = []; // {type, pick, amount}
  function rol() {
    const v = S.view && S.view.game === 'rol' ? S.view : null, l = S.st.limits; $('czFoot').innerHTML = '';
    const nums = [...Array(37).keys()], cell = (n) => `<button type="button" class="cz-n ${n === 0 ? 'g' : RED.has(n) ? 'r' : 'k'}" data-t="numero" data-p="${n}" aria-label="Número ${n}">${n}</button>`;
    const outs = [['cor', 'vermelho', 'Vermelho', 'r'], ['cor', 'preto', 'Preto', 'k'], ['parimpar', 'par', 'Par'], ['parimpar', 'impar', 'Ímpar'], ['faixa', 'baixo', '1–18'], ['faixa', 'alto', '19–36'], ['duzia', '1', '1ª dúzia'], ['duzia', '2', '2ª dúzia'], ['duzia', '3', '3ª dúzia'], ['coluna', '1', 'Coluna 1'], ['coluna', '2', 'Coluna 2'], ['coluna', '3', 'Coluna 3']];
    const tot = BETS.reduce((s, b) => s + b.amount, 0);
    const wheel = v ? `<div class="cz-wheel" aria-live="polite"><div class="cz-ball ${v.color === 'verde' ? 'g' : v.color === 'vermelho' ? 'r' : 'k'}">${v.number}</div><small>${esc(v.color)}</small></div>` : '<div class="cz-wheel"><div class="cz-ball idle">🎡</div><small>faça suas apostas</small></div>';
    $('czRoom').innerHTML = felt(`${wheel}${v ? `<ul class="cz-lines">${v.lines.map((x) => `<li class="${x.won ? 'w' : 'l'}">${esc(x.type)} ${esc(x.pick)} · ${x.amount} → ${x.won ? '+' + x.returned : '0'}</li>`).join('')}</ul>${resultBox()}` : ''}
      <div class="cz-grid" role="group" aria-label="Pano da roleta">${cell(0)}<div class="cz-nums">${nums.slice(1).map(cell).join('')}</div></div>
      <div class="cz-outs">${outs.map(([t, p, n, c]) => `<button type="button" class="cz-o ${c || ''}" data-t="${t}" data-p="${p}">${n}</button>`).join('')}</div>
      <div class="cz-slip"><b>Sua ficha</b> ${BETS.length ? BETS.map((b, i) => `<button type="button" class="cz-tag" data-rm="${i}" title="Tirar esta aposta">${esc(b.type)} ${esc(b.pick)} · ${b.amount} ✕</button>`).join('') : '<span class="cz-small">clique no pano para apostar</span>'}</div>
      <div class="cz-betbar"><span>Valor por clique</span><button type="button" class="cz-step" data-d="-1" aria-label="Diminuir">−</button><output id="czBet">${S.bet}</output><button type="button" class="cz-step" data-d="1" aria-label="Aumentar">+</button>${S.chips.map((c) => `<button type="button" class="cz-chipbtn" data-c="${c}">${chip(c)}</button>`).join('')}<button type="button" class="cz-go" id="czSpin" ${tot ? '' : 'disabled'}>Girar (${fmt(tot)} 🪙)</button><button type="button" class="cz-act alt" id="czClr" ${tot ? '' : 'disabled'}>Limpar</button></div>${msgBox()}`);
    bindBet(() => {}); const sp = $('czSpin'); if (sp) sp.addEventListener('click', () => { const b = BETS.map((x) => ({ ...x })); BETS.length = 0; start('rol', { bets: b }); });
    S.root.querySelectorAll('.cz-n,.cz-o').forEach((b) => b.addEventListener('click', () => { const t = b.dataset.t, p = b.dataset.p; const ex = BETS.find((x) => x.type === t && String(x.pick) === p); if (ex) ex.amount = Math.min(l.max, ex.amount + S.bet); else BETS.push({ type: t, pick: t === 'numero' || t === 'duzia' || t === 'coluna' ? Number(p) : p, amount: S.bet }); S.last = null; S.view = null; rol(); }));
    S.root.querySelectorAll('.cz-tag').forEach((b) => b.addEventListener('click', () => { BETS.splice(Number(b.dataset.rm), 1); rol(); }));
    const c = $('czClr'); if (c) c.addEventListener('click', () => { BETS.length = 0; rol(); });
  }

  /* ---------------------------------------------------------------- segredos novos (6 do cassino + 8 da cidade 2D); o servidor paga o prêmio uma vez por reino */
  const NEW = [
    { id: 'cassino_primeira', icon: '🎰', name: 'Primeira Rodada', hint: 'Termine qualquer mesa do cassino.' }, { id: 'cassino_21', icon: '🂡', name: 'Vinte e Um de Primeira', hint: 'No 21, receba um natural (ás e figura) logo nas duas primeiras cartas.' },
    { id: 'cassino_zero', icon: '🟢', name: 'O Zero Verde', hint: 'Na roleta, aposte no zero e veja a bola cair nele.' }, { id: 'cassino_zap', icon: '⚡', name: 'Zap!', hint: 'No truco, vença uma mão jogando a carta mais forte da manilha de paus.' },
    { id: 'cassino_doze', icon: '🔥', name: 'Doze na Mesa', hint: 'No truco, veja a mão chegar a valer doze e ganhe a partida.' }, { id: 'cassino_royal', icon: '👑', name: 'Sorte de Rei', hint: 'No pôquer, ganhe a mão com uma sequência de cor ou melhor.' },
    { id: 'gatotelhado', icon: '🐈', name: 'O Gato do Telhado', hint: 'Na cidade 2D, algo felpudo dorme em um telhado. Acorde-o.' }, { id: 'dragaoceu', icon: '🐉', name: 'O Dragão Passageiro', hint: 'Olhe o céu da cidade 2D, de vez em quando algo enorme passa.' },
    { id: 'bauflor', icon: '🧰', name: 'O Baú da Floresta', hint: 'Entre as árvores da cidade 2D há um baú esquecido.' }, { id: 'fantasma', icon: '👻', name: 'O Fantasma da Capela', hint: 'À noite, visite a capela da cidade 2D.' },
    { id: 'ovni', icon: '🛸', name: 'Visitantes de Longe', hint: 'Em noites muito paradas, luzes estranhas cruzam a cidade 2D.' }, { id: 'brasao7', icon: '🛡️', name: 'Orgulho Heráldico', hint: 'Clique 7 vezes no brasão do cabeçalho do reino.' },
    { id: 'poco', icon: '⛲', name: 'O Poço dos Desejos', hint: 'Jogue uma moeda no poço da cidade 2D.' }, { id: 'espantalho', icon: '🌾', name: 'O Espantalho Conversador', hint: 'Cumprimente o espantalho nos campos da cidade 2D.' },
  ];
  function register() { if (!K.fx || !K.fx.secrets) return false; for (const s of NEW) if (!K.fx.secrets.some((x) => x.id === s.id)) K.fx.secrets.push(s); return true; }
  if (!register()) setTimeout(register, 500);

  K.cassino = { abrir, fechar, state: () => S.st, aberto: () => !!(S.root && S.root.isConnected && !S.root.hidden) };
})();
