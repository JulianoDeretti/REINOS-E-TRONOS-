// js/salvamento.js — Etapa 143: o jogador VÊ que o progresso está salvo e onde. Em Configurações: pasta do progresso,
// última cópia automática e botão "Fazer uma cópia agora". Tudo é salvo sozinho a cada ação (não existe botão de salvar).
(function () {
  'use strict';
  const K = (window.KOT = window.KOT || {});
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const H = (title, what, purpose, how, up, down, affects) => ({ title, what, purpose, how, up, down, affects });
  Object.assign((window.KOT_DATA = window.KOT_DATA || {}).INFO = window.KOT_DATA.INFO || {}, {
    salvamento: H('💾 Seu progresso', 'Tudo o que você faz no reino é salvo NA HORA no computador onde o jogo roda — não existe botão de salvar.', 'Você pode sair, fechar a janela, desligar o computador e até trocar a versão do jogo: ao entrar de novo com a mesma conta, o reino está como você deixou.', 'O progresso fica numa pasta fixa do computador (mostrada aqui), e não dentro da pasta do jogo. Cópias automáticas são feitas ao abrir o jogo e a cada 30 minutos (as 12 mais novas ficam guardadas).', 'Cópias extras dão mais segurança.', 'Apagar a pasta do progresso apaga as contas e os reinos.', 'Todas as contas e reinos deste computador.'),
  });
  const call = (p, post) => fetch('/api/saves' + p, { method: post ? 'POST' : 'GET', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' } }).then(async (r) => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Falha.'); return j; });
  const quando = (iso) => { if (!iso) return 'ainda nenhuma nesta sessão (a primeira sai alguns segundos depois de abrir o jogo)'; const d = new Date(iso); return d.toLocaleString('pt-BR'); };
  async function render() {
    const host = document.querySelector('.dash-panel[data-panel="config"]'); if (!host) return;
    let box = document.getElementById('saveBox'); if (!box) { box = document.createElement('div'); box.id = 'saveBox'; box.className = 'parchment-panel save-box'; const h = host.querySelector(':scope > h2, :scope > h3'); if (h) h.after(box); else host.prepend(box); }
    let s; try { s = await call(''); } catch { box.innerHTML = '<h3>💾 Seu progresso</h3><p>Seu progresso é salvo automaticamente a cada ação.</p>'; return; }
    box.innerHTML = `<h3>💾 Seu progresso <button type="button" class="info-btn" data-info="salvamento" title="O que é isso?">ⓘ</button></h3>
      <p>✅ <b>Salvo automaticamente a cada ação.</b> Pode sair e voltar quando quiser: ao entrar com a mesma conta, o reino continua de onde parou — inclusive em versões novas do jogo.</p>
      <p class="save-pasta">Pasta do progresso neste computador: <code>${esc(s.pasta)}</code></p>
      <p>Cópias automáticas guardadas: <b>${s.backups}</b> · última: ${esc(quando(s.ultima && s.ultima.quando))}</p>
      <button type="button" class="btn btn-secondary btn-sm" id="saveNow">📦 Fazer uma cópia agora</button> <span id="saveMsg" class="hint" aria-live="polite"></span>`;
    box.querySelector('#saveNow').addEventListener('click', async (e) => { e.target.disabled = true; const m = box.querySelector('#saveMsg'); try { await call('/now', true); m.textContent = '✔ Cópia feita.'; setTimeout(render, 800); } catch (er) { m.textContent = er.message; e.target.disabled = false; } });
  }
  document.addEventListener('kot:panel', (e) => { if (e.detail === 'config') render(); });
  K.salvamento = { render };
})();
