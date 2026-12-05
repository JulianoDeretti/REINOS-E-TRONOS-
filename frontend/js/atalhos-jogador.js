// js/atalhos-jogador.js — Etapa 137: atalhos que o JOGADOR personaliza. O ícone ⭐ abre a janela para escolher e ordenar os atalhos;
// eles aparecem numa barrinha no canto e também por teclado (Alt+1 … Alt+9). A lista é salva no servidor, por reino.
(function () {
  'use strict';
  const K = (window.KOT = window.KOT || {});
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const H = (title, what, purpose, how, up, down, affects) => ({ title, what, purpose, how, up, down, affects });
  const info = (k) => `<button type="button" class="info-btn" data-info="${k}" title="O que é isso?">ⓘ</button>`;
  Object.assign((window.KOT_DATA = window.KOT_DATA || {}).INFO = window.KOT_DATA.INFO || {}, {
    atalhos: H('⭐ Meus atalhos', 'Botões rápidos que VOCÊ escolhe: ir a um painel, avançar o tempo, buscar, abrir o pulso do povo…', 'Chegar ao que mais usa com um clique (ou Alt+número), sem procurar no menu.', 'Clique em ⭐ no topo. Toque num item da lista “Disponíveis” para adicionar; use ▲ ▼ para ordenar e ✕ para tirar. Salva sozinho.', 'Quanto mais bem escolhidos, menos cliques por dia de jogo.', 'Sem atalhos, a barrinha some (o menu lateral continua igual).', 'Só muda a sua tela; não afeta o reino. A lista fica salva no seu reino, em qualquer aparelho.'),
    atalhos_dock: H('⚡ Barra de atalhos', 'A barrinha no canto com os atalhos que você escolheu.', 'Acesso rápido enquanto joga.', 'Clique num botão ou use Alt+1, Alt+2… na ordem da barra. Personalize no ícone ⭐.', 'Atalhos úteis economizam tempo.', 'Máximo de 12 atalhos.', 'Só interface.'),
  });
  const ACTIONS = {
    advance1: { icon: '▶️', label: 'Avançar 1 dia', run: () => click('advanceBtn') },
    advance7: { icon: '⏩', label: 'Avançar 7 dias', run: () => click('advance7Btn') },
    advance30: { icon: '⏭️', label: 'Avançar 30 dias', run: () => click('advance30Btn') },
    until: { icon: '🎯', label: 'Avançar até algo acontecer', run: () => click('advanceUntilBtn') },
    search: { icon: '🔍', label: 'Buscar', run: () => click('uxSearchBtn') },
    notifs: { icon: '🔔', label: 'Notificações', run: () => click('notifBell') },
    theme: { icon: '🌓', label: 'Modo escuro/claro', run: () => click('uxThemeBtn') },
    pulse: { icon: '👥', label: 'Pulso da População', run: () => K.pulso && K.pulso.toggle() },
    humor: { icon: '😊', label: 'Humor sobre os moradores', run: () => K.povo && K.povo.setOverlay(!K.povo.overlayOn()) },
    aparencia: { icon: '🎨', label: 'Aparência do jogo', run: () => window.KotAparencia && KotAparencia.abrir() },
    misterios: { icon: '🔎', label: 'Caderno do Detetive', run: () => K.misterios && K.misterios.abrir() },
  };
  const MAX = 12, DEFAULT = [{ type: 'panel', key: 'construcoes' }, { type: 'panel', key: 'populacao' }, { type: 'action', key: 'advance7' }, { type: 'action', key: 'pulse' }];
  const PANEL_ICON = {"hoje": "📋", "painel": "🏰", "campanha": "🏆", "governo": "🏛️", "mundo": "🌐", "festas": "🎪", "construcoes": "🏗️", "populacao": "👥", "exercito": "⚔️", "cidades": "🏘️", "politica": "🏛️", "tecnologia": "🔬", "exploracao": "🧭", "comerciointl": "🌍", "diplomacia": "🕊️", "guerra": "⚔️", "cultura": "🎭", "seguranca": "👮", "magia": "🔮", "dinastia": "👑", "religiao": "⛪", "infra": "🛣️", "economia": "💰", "mapa": "🌍", "eventos": "📯", "objetivos": "🎯", "personagens": "👥", "historico": "📜", "config": "⚙️"};
  const click = (id) => { const b = document.getElementById(id); if (b && !b.disabled) b.click(); };
  let items = DEFAULT.slice(), dock = null, dlg = null, saveTm = 0, loaded = false;

  const panels = () => [...document.querySelectorAll('.nav-item[data-panel]')].map((b) => ({ key: b.dataset.panel, icon: PANEL_ICON[b.dataset.panel] || '📄', label: b.textContent.replace(/\d+\s*$/, '').replace((b.querySelector('span') || {}).textContent || '', '').trim() }));
  function meta(it) { if (it.type === 'action') { const a = ACTIONS[it.key]; return a ? { icon: a.icon, label: a.label } : null; } const p = panels().find((x) => x.key === it.key); return p ? { icon: p.icon, label: p.label } : null; }
  function run(it) { if (it.type === 'action') { const a = ACTIONS[it.key]; if (a) a.run(); } else if (K.goToPanel) K.goToPanel(it.key); }

  function renderDock() {
    if (!dock) { dock = document.createElement('div'); dock.id = 'atalhosDock'; dock.className = 'ad-dock'; dock.setAttribute('role', 'toolbar'); dock.setAttribute('aria-label', 'Meus atalhos'); dock.addEventListener('click', (e) => { const b = e.target.closest('[data-ad]'); if (b) run(items[+b.dataset.ad]); if (e.target.closest('[data-ad-edit]')) openDlg(); }); document.body.appendChild(dock); }
    const list = items.map((it, i) => ({ it, i, m: meta(it) })).filter((x) => x.m);
    dock.innerHTML = list.map((x) => `<button type="button" class="ad-b" data-ad="${x.i}" title="${esc(x.m.label)}${x.i < 9 ? ' (Alt+' + (x.i + 1) + ')' : ''}" aria-label="${esc(x.m.label)}">${x.m.icon}</button>`).join('') + `<button type="button" class="ad-b ad-edit" data-ad-edit="1" title="Personalizar atalhos" aria-label="Personalizar atalhos">⭐</button>`;
    dock.classList.toggle('hidden', !list.length);
  }
  function save() { clearTimeout(saveTm); saveTm = setTimeout(async () => { try { const r = await Api.saveShortcuts(items); if (r && r.items) items = r.items; } catch { /* mantém local */ } }, 400); renderDock(); renderDlg(); }

  function renderDlg() {
    if (!dlg || dlg.classList.contains('hidden')) return;
    const has = (t, k) => items.some((i) => i.type === t && i.key === k);
    const avail = [...Object.entries(ACTIONS).map(([k, a]) => ({ type: 'action', key: k, icon: a.icon, label: a.label })), ...panels().map((p) => ({ type: 'panel', key: p.key, icon: p.icon, label: p.label }))].filter((x) => !has(x.type, x.key));
    dlg.querySelector('.ad-body').innerHTML = `<div class="ad-col"><b>Meus atalhos (${items.length}/${MAX}) ${info('atalhos_dock')}</b>${items.length ? items.map((it, i) => { const m = meta(it); return m ? `<div class="ad-it"><span>${m.icon} ${esc(m.label)}</span><small>${i < 9 ? 'Alt+' + (i + 1) : ''}</small><button type="button" data-up="${i}" title="Subir" aria-label="Subir">▲</button><button type="button" data-dn="${i}" title="Descer" aria-label="Descer">▼</button><button type="button" data-rm="${i}" title="Remover" aria-label="Remover">✕</button></div>` : ''; }).join('') : '<small>Nenhum atalho. Toque num item ao lado para adicionar.</small>'}</div>
      <div class="ad-col"><b>Disponíveis</b><div class="ad-av">${avail.map((x) => `<button type="button" class="ad-chip" data-add="${x.type}:${x.key}" ${items.length >= MAX ? 'disabled' : ''}>${x.icon} ${esc(x.label)}</button>`).join('')}</div></div>`;
  }
  function openDlg() {
    if (!dlg) {
      dlg = document.createElement('div'); dlg.id = 'atalhosDlg'; dlg.className = 'ad-dlg hidden'; dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-label', 'Personalizar atalhos');
      dlg.innerHTML = `<div class="ad-card"><div class="ad-head"><b>⭐ Personalizar meus atalhos ${info('atalhos')}</b><button type="button" class="pv-x" data-ad-close aria-label="Fechar">✕</button></div><p class="ad-hint">Escolha o que quer a um clique. Também funcionam com <b>Alt+1</b>, <b>Alt+2</b>… na ordem da lista. Salva automaticamente.</p><div class="ad-body"></div><div class="ad-foot"><button type="button" class="pv-b" data-ad-reset>↺ Voltar ao padrão</button><button type="button" class="pv-b" data-ad-close>Pronto</button></div></div>`;
      dlg.addEventListener('click', (e) => {
        const t = e.target; if (t === dlg || t.closest('[data-ad-close]')) { dlg.classList.add('hidden'); return; }
        const up = t.closest('[data-up]'), dn = t.closest('[data-dn]'), rm = t.closest('[data-rm]'), ad = t.closest('[data-add]'), rs = t.closest('[data-ad-reset]');
        if (up) { const i = +up.dataset.up; if (i > 0) { [items[i - 1], items[i]] = [items[i], items[i - 1]]; save(); } }
        else if (dn) { const i = +dn.dataset.dn; if (i < items.length - 1) { [items[i + 1], items[i]] = [items[i], items[i + 1]]; save(); } }
        else if (rm) { items.splice(+rm.dataset.rm, 1); save(); }
        else if (ad && items.length < MAX) { const [ty, ...ks] = ad.dataset.add.split(':'); items.push({ type: ty, key: ks.join(':') }); save(); }
        else if (rs) { items = DEFAULT.slice(); save(); }
      });
      document.body.appendChild(dlg);
    }
    dlg.classList.remove('hidden'); renderDlg();
  }

  async function load() { try { const r = await Api.getShortcuts(); if (r && Array.isArray(r.items)) items = r.items; } catch { /* usa o padrão */ } loaded = true; renderDock(); }
  function mount() {
    const ref = document.getElementById('uxHelpBtn'); if (!ref) return false; if (document.getElementById('atalhosBtn')) return true;
    const b = document.createElement('button'); b.className = 'ux-btn'; b.id = 'atalhosBtn'; b.type = 'button'; b.title = 'Personalizar meus atalhos'; b.setAttribute('aria-label', 'Personalizar meus atalhos'); b.textContent = '⭐';
    b.addEventListener('click', openDlg); ref.parentNode.insertBefore(b, ref); return true;
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && dlg && !dlg.classList.contains('hidden')) { dlg.classList.add('hidden'); return; }
    if (!e.altKey || e.ctrlKey || e.metaKey) return; const n = /^Digit([1-9])$/.test(e.code) ? +e.code.slice(5) : 0; if (!n) return;
    const t = e.target, typing = t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable); if (typing || !items[n - 1]) return; e.preventDefault(); run(items[n - 1]);
  });
  K.atalhos = { open: openDlg, items: () => items.slice(), actions: () => Object.keys(ACTIONS) };
  let n = 0; const iv = setInterval(() => { if (mount() || ++n > 40) { clearInterval(iv); load(); } }, 250);
  document.addEventListener('kot:refreshed', () => { if (loaded && dock) renderDock(); }, { once: true });
})();
