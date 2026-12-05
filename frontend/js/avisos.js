// js/avisos.js — Etapa 138: todo número de aviso (o "1" vermelho) diz O QUE é e COMO fazê-lo sumir.
// • Objetivos ganham contador de recompensas para resgatar (antes: nenhum aviso, mesmo com vários concluídos).
// • O grupo do menu (Reino, Mundo…) mostra a soma dos avisos de dentro, para você achar onde está o "1".
// • Ao abrir a aba que tem o número, uma faixa no topo explica o que ele significa e o que fazer; os itens certos piscam.
// • Objetivo recém-concluído → pop-up na tela com a recompensa e botões "Resgatar agora" / "Ver Objetivos".
(function () {
  'use strict';
  const K = (window.KOT = window.KOT || {});
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const H = (title, what, purpose, how, up, down, affects) => ({ title, what, purpose, how, up, down, affects });
  Object.assign((window.KOT_DATA = window.KOT_DATA || {}).INFO = window.KOT_DATA.INFO || {}, {
    avisos: H('🔴 Números de aviso', 'Os números vermelhos no menu contam coisas que esperam por você.', 'Nada importante passa despercebido.', 'Passe o mouse no número para ler o que ele conta. Ao abrir a aba, uma faixa no topo explica e os itens certos piscam. Resolva-os e o número some.', 'Número zero = nada pendente.', 'Números altos = recompensas paradas ou problemas esperando.', 'Hoje (atenção), Eventos (decisões), Objetivos (recompensas) e o sino (notificações).'),
  });
  const RES = { gold: '💰 ouro', food: '🌾 comida', wood: '🪵 madeira', stone: '🧱 pedra', iron: '⛏️ ferro', coal: '⚫ carvão', copper: '🟠 cobre', silver: '⚪ prata', marble: '🏛️ mármore', crystals: '💎 cristais', mana: '🔮 mana' };
  const rw = (r) => Object.entries(r || {}).filter(([, v]) => v > 0).map(([k, v]) => `+${Number(v).toLocaleString('pt-BR')} ${RES[k] || k}`).join(' · ') || 'prestígio';
  const setT = (el, v) => { v = String(v); if (el && el.textContent !== v) el.textContent = v; }; const setA = (el, k, v) => { if (el && el.getAttribute(k) !== String(v)) el.setAttribute(k, v); }; const setH = (el, on) => { if (el && el.classList.contains('hidden') !== !!on) el.classList.toggle('hidden', !!on); };
  const num = (el) => (el && !el.classList.contains('hidden') && el.style.display !== 'none' ? Number(el.textContent) || 0 : 0);

  /* o que cada número quer dizer (por aba) */
  const WHY = {
    hoje: { sel: '#navHojeCount', txt: (n) => `O <b>${n}</b> em <b>Hoje</b> conta as coisas que pedem sua atenção agora (urgentes + atenção). Cada item abaixo tem um botão que resolve ou leva até lá; resolvido, o número diminui.`, itens: '#hojeBody .hoje-item' },
    eventos: { sel: '#eventsBadge', txt: (n) => `O <b>${n}</b> em <b>Eventos</b> são decisões esperando a sua escolha. Escolha uma opção em cada evento abaixo e ele some.`, itens: '.event-card' },
    objetivos: { sel: '#navObjCount', txt: (n) => `O <b>${n}</b> em <b>Objetivos</b> são objetivos JÁ CONCLUÍDOS com recompensa para resgatar. Clique em <b>Resgatar recompensa</b> (ou <b>Receber Todas</b>) e o número some.`, itens: '.objective-card.completed:not(.claimed)' },
  };

  function objBadge() {
    const it = document.querySelector('.nav-item[data-panel="objetivos"]'); if (!it) return 0;
    let b = document.getElementById('navObjCount'); if (!b) { b = document.createElement('span'); b.id = 'navObjCount'; b.className = 'nav-count hidden'; it.appendChild(b); }
    const n = (K.state && K.state.objectives || []).filter((o) => o.completed && !o.claimed).length;
    setT(b, n); setH(b, !n); setA(b, 'title', n ? `${n} objetivo(s) concluído(s) com recompensa para resgatar` : '');
    return n;
  }
  function titles() {
    const h = document.getElementById('navHojeCount'); if (h) setA(h, 'title', num(h) ? `${num(h)} coisa(s) pedindo sua atenção hoje — abra “Hoje”` : '');
    const e = document.getElementById('eventsBadge'); if (e) setA(e, 'title', num(e) ? `${num(e)} decisão(ões) esperando sua escolha` : '');
    const u = document.getElementById('uxHojeBadge'); if (u) setA(u.parentElement, 'title', `O que exige sua atenção (H): ${u.textContent} item(ns)`);
    const nb = document.getElementById('notifBadge'); if (nb) setA(nb.parentElement, 'title', num(nb) ? `${num(nb)} notificação(ões) não lida(s) — clique para ver` : 'Notificações');
  }
  /* soma dos avisos de cada grupo do menu, no cabeçalho do grupo */
  function pilares() {
    document.querySelectorAll('.pilar').forEach((p) => {
      const head = p.querySelector('.pilar-head'); if (!head) return; let tot = 0; const why = [];
      p.querySelectorAll('.nav-item').forEach((it) => { it.querySelectorAll('.nav-count, .nav-badge').forEach((b) => { const n = num(b); if (n) { tot += n; why.push(`${it.textContent.replace(/\d+/g, '').trim()}: ${n}`); } }); });
      let c = head.querySelector('.ph-count'); if (!c) { c = document.createElement('span'); c.className = 'ph-count'; head.insertBefore(c, head.querySelector('.ph-chev')); }
      setT(c, tot); const disp = tot ? '' : 'none'; if (c.style.display !== disp) c.style.display = disp; setA(c, 'title', why.join(' · '));
    });
  }
  /* faixa explicativa no topo da aba aberta */
  function faixa(panel) {
    document.querySelectorAll('.av-why').forEach((x) => { if (x.dataset.p !== panel) x.remove(); });
    const W = WHY[panel]; if (!W) return; const n = num(document.querySelector(W.sel)); const host = document.querySelector(`.dash-panel[data-panel="${panel}"]`); if (!host) return;
    let f = host.querySelector('.av-why'); if (!n) { if (f) f.remove(); return; }
    if (!f) { f = document.createElement('div'); f.className = 'av-why'; f.dataset.p = panel; f.setAttribute('role', 'note'); host.insertBefore(f, host.firstChild); }
    const html = `<span class="av-n">${n}</span><span>${W.txt(n)}</span><button type="button" class="info-btn" data-info="avisos" title="O que é isso?">ⓘ</button>`; if (f.dataset.h !== html) { f.dataset.h = html; f.innerHTML = html; }
    host.querySelectorAll(W.itens).forEach((el) => { if (!el.classList.contains('av-pisca')) el.classList.add('av-pisca'); });
  }

  /* pop-up de objetivo recém-concluído */
  let fila = [], aberto = false;
  function novos() {
    const s = K.state; if (!s || !s.kingdom || !Array.isArray(s.objectives)) return;
    const key = 'kot_obj_vistos_' + s.kingdom.id; let vistos = null; try { vistos = JSON.parse(localStorage.getItem(key) || 'null'); } catch { vistos = null; }
    const prontos = s.objectives.filter((o) => o.completed && !o.claimed);
    if (!vistos) { /* primeira vez: não despeja 30 pop-ups; um só resumo se já havia recompensas paradas */
      try { localStorage.setItem(key, JSON.stringify(prontos.map((o) => o.key))); } catch { /* sem storage */ }
      if (prontos.length) { fila.push({ resumo: prontos.length }); mostra(); } return;
    }
    const set = new Set(vistos), fresh = prontos.filter((o) => !set.has(o.key)); if (!fresh.length) return;
    fresh.forEach((o) => set.add(o.key)); try { localStorage.setItem(key, JSON.stringify([...set].slice(-3000))); } catch { /* sem storage */ }
    fila.push(...fresh.slice(0, 3)); if (fresh.length > 3) fila.push({ resumo: fresh.length - 3, mais: true }); mostra();
  }
  function mostra() {
    if (aberto || !fila.length) return; const o = fila.shift(); aberto = true;
    const d = document.createElement('div'); d.className = 'av-pop'; d.setAttribute('role', 'alertdialog'); d.setAttribute('aria-label', 'Objetivo concluído');
    d.innerHTML = o.resumo
      ? `<div class="av-pop-ic">🏆</div><div class="av-pop-tx"><b>${o.mais ? '+' + o.resumo + ' objetivos concluídos!' : 'Você tem ' + o.resumo + ' objetivo(s) concluído(s)!'}</b><small>As recompensas estão esperando em <b>Objetivos</b>. O número vermelho no menu conta quantas faltam resgatar.</small></div><div class="av-pop-bt"><button type="button" data-av="all">🎁 Resgatar todas</button><button type="button" data-av="ver">Ver Objetivos</button><button type="button" data-av="x" aria-label="Fechar">✕</button></div>`
      : `<div class="av-pop-ic">${esc(o.icon || '🏆')}</div><div class="av-pop-tx"><small class="av-pop-k">OBJETIVO CONCLUÍDO — LIBERADO!</small><b>${esc(o.title)}</b><small>${esc(o.desc || '')}</small><small class="av-pop-r">🎁 ${esc(rw(o.reward))}</small></div><div class="av-pop-bt"><button type="button" data-av="claim" data-k="${esc(o.key)}">🎁 Resgatar agora</button><button type="button" data-av="ver">Ver Objetivos</button><button type="button" data-av="x" aria-label="Fechar">✕</button></div>`;
    document.body.appendChild(d); try { if (K.fun && K.fun.sfx) K.fun.sfx('fanfare'); } catch { /* sem som */ }
    const fim = () => { d.classList.add('sai'); setTimeout(() => { d.remove(); aberto = false; mostra(); }, 260); };
    const tm = setTimeout(fim, 12000);
    d.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-av]'); if (!b) return; clearTimeout(tm); const a = b.dataset.av;
      if (a === 'ver' && K.goToPanel) K.goToPanel('objetivos');
      if (a === 'claim') { b.disabled = true; try { const r = await Api.claimObjective(b.dataset.k); if (K.showToast) K.showToast('🎁 ' + (r.message || 'Recompensa resgatada.')); } catch (er) { if (K.showToast) K.showToast('⚠️ ' + er.message); } if (K.refreshAll) K.refreshAll(true); }
      if (a === 'all') { b.disabled = true; try { const r = await Api.claimAllObjectives(); if (K.showToast) K.showToast('🎁 ' + r.message); } catch (er) { if (K.showToast) K.showToast('⚠️ ' + er.message); } if (K.refreshAll) K.refreshAll(true); }
      fim();
    });
  }

  function tudo() { objBadge(); titles(); pilares(); const a = document.querySelector('.dash-panel.active'); if (a) faixa(a.dataset.panel); }
  document.addEventListener('kot:refreshed', () => { tudo(); novos(); });
  document.addEventListener('kot:attention', () => setTimeout(tudo, 50));
  document.addEventListener('kot:panel', (e) => setTimeout(() => { tudo(); faixa(e.detail); }, 400));
  setInterval(tudo, 4000);
  /* Etapa 139: segredos achados na recepção (antes de entrar) viram prêmio no reino no primeiro acesso */
  let ovosFeito = false;
  async function ovos() {
    if (ovosFeito || !(K.state && K.state.kingdom)) return; ovosFeito = true; let p = []; try { p = JSON.parse(localStorage.getItem('kot_ovos_pendentes') || '[]'); } catch { p = []; } if (!p.length) return;
    const ganhos = []; for (const id of p) { try { const r = await fetch('/api/secrets/claim', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ id }) }).then((x) => x.json()); if (r && r.ok) ganhos.push(`${r.name} (${r.label})`); } catch { /* tenta de novo outra vez */ ovosFeito = false; return; } }
    try { localStorage.removeItem('kot_ovos_pendentes'); } catch { /* */ }
    if (ganhos.length && K.showToast) K.showToast('🗝️ Segredos da recepção entregues ao reino: ' + ganhos.join(' · ')); if (ganhos.length && K.refreshAll) K.refreshAll(true);
  }
  document.addEventListener('kot:refreshed', ovos);
  K.avisos = { atualizar: tudo, novos };
})();
