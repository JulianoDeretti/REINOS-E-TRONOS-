// js/cidade-povo.js — Etapa 137: os moradores da cidade têm rosto. Clique numa pessoa andando pela cidade e veja o que ela SENTE (com o motivo),
// o que está PENSANDO e CONVERSANDO, e AONDE está indo. Os dados vêm do estado real do reino (/api/population/citizens).
(function () {
  'use strict';
  const K = (window.KOT = window.KOT || {});
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const H = (title, what, purpose, how, up, down, affects) => ({ title, what, purpose, how, up, down, affects });
  const info = (k) => `<button type="button" class="info-btn" data-info="${k}" title="O que é isso?">ⓘ</button>`;
  Object.assign((window.KOT_DATA = window.KOT_DATA || {}).INFO = window.KOT_DATA.INFO || {}, {
    povo_ficha: H('🧑 Ficha do morador', 'A ficha de uma pessoa que anda pela cidade: quem é, como se sente, o que pensa, com quem fala e para onde vai.', 'Deixar você ENXERGAR o povo: cada pessoa é uma amostra de como o reino está de verdade.', 'Clique em qualquer morador andando na cidade. O botão 📍 faz a câmera segui-lo.', 'Humor alto = povo feliz, mais estabilidade e menos protestos.', 'Humor baixo em muitos moradores avisa de fome, impostos pesados, falta de emprego ou de casas.', 'Os sentimentos vêm da felicidade, estabilidade, comida, impostos, desemprego e moradia do reino.'),
    povo_sentindo: H('💗 O que ele sente', 'Seis termômetros de 0 a 100: barriga (comida), impostos, trabalho, moradia, segurança e fé no reino.', 'Mostrar o MOTIVO do humor, não só o número.', 'Cada barra tem uma frase explicando por quê. As mais vermelhas são o que mais incomoda aquela pessoa.', 'Barras verdes (acima de 60) mostram o que está funcionando.', 'Barras vermelhas (abaixo de 40) são problemas que você pode resolver.', 'Cada morador sente um pouco diferente (personalidade) e cada classe pesa as coisas de um jeito.'),
    povo_conversa: H('💬 Conversa', 'O que a pessoa está falando com quem encontra pela rua.', 'Mostrar a fofoca do povo: ela repete os problemas reais do reino.', 'Quando outro morador chega perto, os dois param e conversam. As falas aparecem em balões na cidade e aqui.', 'Conversas alegres indicam um povo satisfeito.', 'Conversas sobre fome, imposto ou revolta são um aviso antecipado.', 'As falas saem dos sentimentos de cada um.'),
    povo_destino: H('📍 Aonde vai', 'A atividade atual do morador: caminhando a um prédio, parado, ou conversando.', 'Mostrar que o povo usa a cidade: vai ao hospital, ao templo, à comida, ao trabalho.', 'Se não existe prédio para a necessidade, ele fica na praça com um “?”: é a dica do que construir.', 'Mais prédios variados = menos gente perdida.', 'Sem prédio útil, o morador vaga sem destino.', 'Usa os prédios reais da sua cidade.'),
  });

  const NEED = { fome: ['🍞', 'buscar comida'], saude: ['💊', 'procurar um curandeiro'], fe: ['🙏', 'rezar'], trabalho: ['🔨', 'ir ao trabalho'], lazer: ['🎭', 'se divertir'] };
  const S = { sel: null, cits: [], at: 0, loading: false, overlay: false, follow: false, el: null, tm: 0, conv: null, log: [] };
  try { S.overlay = localStorage.getItem('kot_povo_overlay') === '1'; } catch { /* sem storage */ }
  const V = () => (K.cidade2d && K.cidade2d.vista ? K.cidade2d.vista() : null);
  const bandColor = (m) => (m >= 80 ? '#4cc86a' : m >= 62 ? '#a5d44a' : m >= 42 ? '#e8c24a' : m >= 24 ? '#ef8a3c' : '#e5484d');
  const valColor = (v) => (v >= 60 ? '#4cc86a' : v >= 40 ? '#e8c24a' : '#e5484d');

  async function ensure(force) {
    const v = V(); if (!v) return;
    const n = v.people.length;
    if (!force && S.cits.length >= n && Date.now() - S.at < 30000) return;
    if (S.loading) return; S.loading = true;
    try { const r = await Api.getCitizens(n); S.cits = r.citizens || []; S.at = Date.now(); if (S.sel != null) paint(true); K.cidade2d.redesenhar(); } catch { /* sem dados: a cidade segue normal */ } finally { S.loading = false; }
  }

  function ui() {
    if (S.el) return S.el;
    const d = document.createElement('div'); d.id = 'povoCard'; d.className = 'povo-card hidden'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Ficha do morador');
    d.addEventListener('click', (e) => {
      if (e.target.closest('[data-pv=close]')) return close();
      if (e.target.closest('[data-pv=follow]')) { S.follow = !S.follow; live(); return; }
      if (e.target.closest('[data-pv=pulse]')) { if (K.pulso) K.pulso.open(); return; }
      if (e.target.closest('[data-pv=next]')) { const n = V().people.length; if (n) select((S.sel + 1) % n); return; }
    });
    document.body.appendChild(d); S.el = d; return d;
  }

  function activity(p, c) {
    if (S.conv && S.conv.q) { const q = S.cits[S.conv.qi]; return { ic: '💬', txt: `Parou para conversar com <b>${esc(q ? q.name : 'um vizinho')}</b>.` }; }
    const nd = NEED[p.need] || ['🚶', 'passear'];
    if (p.sem) return { ic: '❓', txt: `Procura ${nd[1].replace('buscar ', '').replace('ir ao ', '').replace('procurar ', '')} mas <b>não há prédio para isso</b>. Fica na praça. <i>Dica: construa algo útil.</i>` };
    if (p.wait > 0 || !p.wp.length) return { ic: '🧍', txt: p.chegou && p.alvo ? `Chegou em <b>${esc(p.alvo)}</b> para ${nd[1]}.` : 'Parado, descansando um pouco.' };
    return { ic: nd[0], txt: p.alvo ? `Indo a <b>${esc(p.alvo)}</b> para ${nd[1]}${p.wp.length > 1 ? ` (${p.wp.length} esquinas)` : ''}.` : `Caminhando para ${nd[1]}.` };
  }

  function paint(full) {
    const v = V(), el = ui(); if (S.sel == null || !v || !v.people[S.sel]) { el.classList.add('hidden'); return; }
    const c = S.cits[S.sel]; el.classList.remove('hidden');
    if (!c) { el.innerHTML = '<div class="pv-load">Carregando ficha…</div>'; return; }
    if (full || !el.querySelector('.pv-feel')) {
      el.innerHTML = `<div class="pv-head"><div class="pv-face" style="border-color:${bandColor(c.mood)}">${c.emoji}</div><div class="pv-id"><b>${esc(c.name)} ${info('povo_ficha')}</b><small>${esc(c.classIcon)} ${esc(c.classLabel)} · ${esc(c.unemployed ? 'Sem ofício' : c.job)} · ${c.age} anos</small></div><button type="button" class="pv-x" data-pv="close" title="Fechar" aria-label="Fechar">✕</button></div>
      <div class="pv-mood"><span>Humor: <b style="color:${bandColor(c.mood)}">${esc(c.bandLabel)}</b> (${c.mood}/100)</span><div class="pv-bar"><i style="width:${c.mood}%;background:${bandColor(c.mood)}"></i></div></div>
      <div class="pv-sec"><b>📍 Agora ${info('povo_destino')}</b><div id="pvAct"></div></div>
      <div class="pv-sec"><b>💬 Conversa ${info('povo_conversa')}</b><div id="pvTalk"></div></div>
      <div class="pv-sec"><b>💭 Pensando</b><div class="pv-thought">${esc(c.thought)}</div></div>
      <div class="pv-sec pv-feel"><b>💗 Sentindo ${info('povo_sentindo')}</b>${c.feelings.map((f) => `<div class="pv-f"><span>${f.icon} ${esc(f.label)}</span><div class="pv-bar"><i style="width:${f.value}%;background:${valColor(f.value)}"></i></div><em>${f.value}</em><small>${esc(f.reason)}</small></div>`).join('')}</div>
      <div class="pv-btns"><button type="button" class="pv-b" data-pv="follow"></button><button type="button" class="pv-b" data-pv="next" title="Ver outro morador">⏭️ Outro</button><button type="button" class="pv-b" data-pv="pulse">👥 Pulso do povo</button></div>`;
    }
    live();
  }

  function live() {
    const v = V(), el = S.el; if (!el || S.sel == null || !v) return; const p = v.people[S.sel], c = S.cits[S.sel]; if (!p || !c) return;
    const a = activity(p, c), ae = el.querySelector('#pvAct'); if (ae) ae.innerHTML = `<span class="pv-ai">${a.ic}</span> ${a.txt}`;
    const te = el.querySelector('#pvTalk'); if (te) te.innerHTML = S.log.length ? S.log.slice(-4).map((l) => `<div class="pv-l ${l.me ? 'me' : ''}"><b>${esc(l.who)}:</b> ${esc(l.text)}</div>`).join('') : '<small>Caminha sozinho. Quando alguém passar perto, eles conversam.</small>';
    const fb = el.querySelector('[data-pv=follow]'); if (fb) { fb.textContent = S.follow ? '📍 Seguindo' : '📍 Seguir'; fb.classList.toggle('on', S.follow); }
    if (v.cv && v.cv.offsetParent === null) el.classList.add('hidden'); else el.classList.remove('hidden');
  }

  function select(i) {
    const v = V(); if (!v || !v.people[i]) return;
    S.sel = i; S.conv = null; S.log = []; ensure(false).then(() => {}); paint(true);
    clearInterval(S.tm); S.tm = setInterval(tick, 450);
    try { if (K.fun && K.fun.sfx) K.fun.sfx('click'); } catch { /* sem som */ }
    K.cidade2d.redesenhar();
  }
  function close() { S.sel = null; S.conv = null; S.follow = false; S.log = []; clearInterval(S.tm); S.tm = 0; if (S.el) S.el.classList.add('hidden'); K.cidade2d.redesenhar(); }

  /* a cada 450 ms: procura um vizinho por perto, faz os dois pararem e alterna as falas */
  function tick() {
    const v = V(); if (!v || S.sel == null) return clearInterval(S.tm);
    const p = v.people[S.sel], c = S.cits[S.sel]; if (!p || !c) return;
    let best = -1, bd = 2.6;
    v.people.forEach((q, i) => { if (i === S.sel) return; const d = Math.hypot(q.cc - p.cc, q.rr - p.rr); if (d < bd) { bd = d; best = i; } });
    const now = performance.now();
    if (best >= 0 && S.cits[best]) {
      if (!S.conv || S.conv.qi !== best) { if (!S.conv || now - S.conv.end > 6000) S.conv = { qi: best, q: v.people[best], t0: now, k: 0, said: -1, end: 0 }; }
      if (S.conv && S.conv.qi === best) {
        S.conv.end = now; if (S.conv.q) { p.wait = Math.max(p.wait, 1.2); S.conv.q.wait = Math.max(S.conv.q.wait, 1.2); }
        const turn = Math.floor((now - S.conv.t0) / 3200);
        if (turn !== S.conv.said && turn < 6) { S.conv.said = turn; const me = turn % 2 === 0, who = me ? c : S.cits[best], ln = who.talk[(Math.floor(turn / 2) + (me ? 0 : 1)) % who.talk.length]; S.conv.bubble = { me, text: ln.text, icon: ln.icon, at: now }; S.log.push({ me, who: who.name.split(' ')[0], text: ln.text }); }
        if (turn >= 6) { S.conv.bubble = null; }
      }
    } else if (S.conv && now - S.conv.end > 1500) { S.conv = null; }
    live(); if (S.follow) K.cidade2d.redesenhar();
  }

  function shortTxt(g, t, max) { return t.length > max ? t.slice(0, max - 1) + '…' : t; }
  function bubble(g, x, y, text, k, me) {
    g.save(); g.font = (11 * k) + 'px sans-serif'; const w = Math.min(150 * k, g.measureText(text).width + 12 * k), h = 18 * k; g.textAlign = 'center';
    const bx = x - w / 2, by = y - h; g.fillStyle = me ? 'rgba(255,248,220,.97)' : 'rgba(225,236,255,.97)'; g.strokeStyle = 'rgba(30,22,10,.7)'; g.lineWidth = 1 * k;
    g.beginPath(); g.moveTo(bx + 4 * k, by); g.lineTo(bx + w - 4 * k, by); g.quadraticCurveTo(bx + w, by, bx + w, by + 4 * k); g.lineTo(bx + w, by + h - 4 * k); g.quadraticCurveTo(bx + w, by + h, bx + w - 4 * k, by + h); g.lineTo(x + 3 * k, by + h); g.lineTo(x, by + h + 5 * k); g.lineTo(x - 3 * k, by + h); g.lineTo(bx + 4 * k, by + h); g.quadraticCurveTo(bx, by + h, bx, by + h - 4 * k); g.lineTo(bx, by + 4 * k); g.quadraticCurveTo(bx, by, bx + 4 * k, by); g.fill(); g.stroke();
    g.fillStyle = '#1d1608'; g.fillText(shortTxt(g, text.replace(/"/g, ''), 26), x, by + 12.5 * k, w - 6 * k); g.restore();
  }

  function init() {
    if (!K.cidade2d || !K.cidade2d.ganchos) return false;
    const G = K.cidade2d.ganchos;
    G.desenho.push((g, ts, anim, v) => {
      const k = 1 / v.cam.z;
      if (S.overlay && S.cits.length) v.people.forEach((p, i) => { const c = S.cits[i]; if (!c) return; const [x, y] = K.cidade2d.iso(p.cc, p.rr); g.fillStyle = bandColor(c.mood); g.strokeStyle = 'rgba(0,0,0,.75)'; g.lineWidth = 1 * k; g.beginPath(); g.arc(x, y - 17, 3.2 * k, 0, 7); g.fill(); g.stroke(); });
      if (S.sel == null) return; const p = v.people[S.sel]; if (!p) return; const [x, y] = K.cidade2d.iso(p.cc, p.rr), c = S.cits[S.sel];
      const pulse = anim ? 1 + Math.sin(ts * 5) * .12 : 1;
      g.save(); g.strokeStyle = c ? bandColor(c.mood) : '#f4d16e'; g.lineWidth = 2 * k; g.beginPath(); g.ellipse(x, y, 7 * pulse, 3.4 * pulse, 0, 0, 7); g.stroke(); g.fillStyle = 'rgba(255,255,255,.18)'; g.fill(); g.restore();
      if (c) { g.font = (14 * k) + 'px serif'; g.textAlign = 'center'; g.fillText(c.emoji, x, y - 22 * k); }
      const cv = S.conv; if (cv && cv.bubble && cv.q) {
        const me = cv.bubble.me, sp = me ? p : cv.q, [bx, by] = K.cidade2d.iso(sp.cc, sp.rr); bubble(g, bx, by - 30 * k, cv.bubble.icon + ' ' + cv.bubble.text, k, me);
        const o = me ? cv.q : p, [ox, oy] = K.cidade2d.iso(o.cc, o.rr); g.font = (11 * k) + 'px serif'; g.textAlign = 'center'; g.fillText('👂', ox, oy - 22 * k);
      }
    });
    G.pos.push(() => { if (S.follow && S.sel != null) { const v = V(), p = v && v.people[S.sel]; if (p && v.gOrigin) { if (v.drag && v.drag.mov) { S.follow = false; live(); return; } const [px, py] = K.cidade2d.iso(p.cc, p.rr); v.cam.x += (v.gOrigin[0] + px - v.cam.x) * .12; v.cam.y += (v.gOrigin[1] + py - 10 - v.cam.y) * .12; } } });
    G.clique.push((rx, ry, ev) => {
      const v = V(); if (!v || !v.people.length) return false;
      /* um prédio sob o ponteiro vence, a não ser que o clique caia bem em cima do corpo do morador (raio menor) */
      let sobreB = false; try { const rc = v.cv.getBoundingClientRect(), h = K.cidade2d.achar && ev ? K.cidade2d.achar(ev.clientX - rc.left, ev.clientY - rc.top) : null; sobreB = !!(h && h.b); } catch { sobreB = false; }
      const r = sobreB ? Math.max(5, 7 / v.cam.z) : Math.max(10, 15 / v.cam.z); let best = -1, bd = r;
      v.people.forEach((p, i) => { const [x, y] = K.cidade2d.iso(p.cc, p.rr), d = Math.hypot(rx - x, ry - (y - 6)); if (d < bd) { bd = d; best = i; } });
      if (best >= 0) { select(best); return true; }
      if (S.sel != null) close();
      return false;
    });
    return true;
  }
  K.povo = { select, close, ensure, state: S, setOverlay: (on) => { S.overlay = !!on; try { localStorage.setItem('kot_povo_overlay', on ? '1' : '0'); } catch { /* sem storage */ } if (on) ensure(true); K.cidade2d && K.cidade2d.redesenhar(); }, overlayOn: () => S.overlay };
  let tries = 0; const iv = setInterval(() => { if (init() || ++tries > 40) { clearInterval(iv); if (S.overlay) ensure(true); } }, 250);
})();
