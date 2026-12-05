// js/musica-geral.js — Etapa 141 (Fase D): música DESDE A ENTRADA, com botão de ligar/desligar em todas as telas,
// e a opção de tocar a SUA playlist do YouTube (cole o link; o jogo abre um mini-player e pausa a trilha própria enquanto ela toca).
(function () {
  'use strict';
  const K = (window.KOT = window.KOT || {});
  const LS = { get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* */ } } };
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const A = () => K.audio;
  // primeira visita: a música começa LIGADA (toca no primeiro clique/tecla, por regra dos navegadores)
  if (LS.get('kot_audio', null) === null) { const iv0 = setInterval(() => { if (A()) { clearInterval(iv0); A().set('musicOn', true); } }, 200); setTimeout(() => clearInterval(iv0), 8000); }

  /* ---------- YouTube ---------- */
  function parse(url) {
    const s = String(url || '').trim(); if (!s) return null;
    let m = /[?&]list=([A-Za-z0-9_-]{10,64})/.exec(s); if (m) return { tipo: 'lista', id: m[1] };
    m = /(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/)([A-Za-z0-9_-]{11})/.exec(s); if (m) return { tipo: 'video', id: m[1] };
    if (/^[A-Za-z0-9_-]{11}$/.test(s)) return { tipo: 'video', id: s };
    if (/^(PL|OL|UU|FL|RD)[A-Za-z0-9_-]{8,62}$/.test(s)) return { tipo: 'lista', id: s };
    return null;
  }
  const src = (y) => y.tipo === 'lista' ? `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(y.id)}&autoplay=1&loop=1` : `https://www.youtube-nocookie.com/embed/${encodeURIComponent(y.id)}?autoplay=1&loop=1&playlist=${encodeURIComponent(y.id)}`;
  let dock = null, trilhaAntes = false;
  function tocarYT(y) {
    if (!y) return false; pararYT(true);
    const pr = A() && A().state ? A().state().prefs : null; trilhaAntes = !!(pr && pr.musicOn); if (trilhaAntes && A()) A().parar();
    dock = document.createElement('div'); dock.className = 'yt-dock'; dock.id = 'ytDock'; dock.setAttribute('role', 'region'); dock.setAttribute('aria-label', 'Sua playlist do YouTube');
    dock.innerHTML = `<div class="yt-bar"><span>📺</span><b>Sua ${y.tipo === 'lista' ? 'playlist' : 'música'} do YouTube</b><button type="button" data-yt="min" title="Minimizar" aria-label="Minimizar">▁</button><button type="button" data-yt="x" title="Parar e fechar" aria-label="Parar e fechar">✕</button></div><iframe src="${esc(src(y))}" title="Player do YouTube" allow="autoplay; encrypted-media" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>`;
    document.body.appendChild(dock); dock.addEventListener('click', (e) => { const b = e.target.closest('[data-yt]'); if (!b) return; if (b.dataset.yt === 'min') dock.classList.toggle('mini'); else pararYT(); });
    LS.set('kot_yt', { ...y, on: true }); sync(); return true;
  }
  function pararYT(trocando) { if (dock) { dock.remove(); dock = null; } if (!trocando) { const y = LS.get('kot_yt', null); if (y) LS.set('kot_yt', { ...y, on: false }); if (trilhaAntes && A()) A().set('musicOn', true); trilhaAntes = false; } sync(); }

  /* ---------- controles (iguais no botão flutuante da entrada e dentro da biblioteca do jogo) ---------- */
  function htmlYT() { const y = LS.get('kot_yt', null); return `<div class="mg-yt"><h4>📺 Minha playlist do YouTube</h4><p class="mg-small">Cole o link de uma playlist (ou de um vídeo) do YouTube. Ela toca num mini-player no canto e a trilha do jogo pausa enquanto isso.</p><div class="mg-row"><input type="url" class="mg-url" placeholder="https://www.youtube.com/playlist?list=…" value="${esc(y ? (y.tipo === 'lista' ? 'https://www.youtube.com/playlist?list=' + y.id : 'https://youtu.be/' + y.id) : '')}" aria-label="Link da playlist do YouTube"><button type="button" class="mg-b" data-mg="yt">▶ Tocar</button>${dock ? '<button type="button" class="mg-b" data-mg="ytstop">⏹ Parar</button>' : ''}</div><p class="mg-msg" aria-live="polite"></p><p class="mg-small">Precisa de internet. Se o YouTube bloquear a reprodução automática, aperte o ▶ dentro do mini-player.</p></div>`; }
  function liga(root) {
    root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-mg]'); if (!b) return; const a = b.dataset.mg;
      if (a === 'yt') { const y = parse(root.querySelector('.mg-url').value); const m = root.querySelector('.mg-msg'); if (!y) { m.textContent = 'Não reconheci esse link. Use o endereço de uma playlist (com "list=") ou de um vídeo.'; return; } m.textContent = ''; tocarYT(y); render(); }
      if (a === 'ytstop') { pararYT(); render(); }
      if (a === 'trilha' && A()) { const on = A().state().prefs.musicOn; if (on) A().parar(); else { if (dock) pararYT(); A().set('musicOn', true); A().unlock && A().unlock(); } render(); sync(); }
    });
    root.addEventListener('input', (e) => { if (e.target.matches('.mg-vol') && A()) A().set('music', Number(e.target.value) / 100); });
  }
  let btn = null, pop = null;
  function render() {
    if (pop && !pop.hidden) { const pr = A() && A().state ? A().state().prefs : { musicOn: false, music: 0.35 };
      pop.innerHTML = `<h4>🎵 Música do reino</h4><div class="mg-row"><button type="button" class="mg-b ${pr.musicOn ? 'on' : ''}" data-mg="trilha">${pr.musicOn ? '⏸ Desligar a trilha' : '▶ Ligar a trilha'}</button><label class="mg-small">Volume <input type="range" class="mg-vol" min="0" max="100" value="${Math.round((pr.music || 0.35) * 100)}"></label></div><p class="mg-small">Trilha medieval original, composta pelo próprio jogo. Tecla <b>M</b> silencia tudo.</p>${htmlYT()}`; }
    const bp = document.getElementById('bibPainel'); if (bp && !bp.querySelector('.mg-yt')) { const d = document.createElement('div'); d.className = 'mg-dentro'; d.innerHTML = htmlYT(); const ref = bp.querySelector('.bib-ctrl'); if (ref) ref.after(d); else bp.appendChild(d); }
  }
  function sync() { if (!btn) return; const on = !!dock || (A() && A().state && A().state().prefs.musicOn); btn.classList.toggle('on', on); btn.classList.toggle('off', !on); btn.textContent = dock ? '📺' : on ? '🎵' : '🔇'; btn.title = on ? 'Música ligada — clique para opções ou para desligar' : 'Música desligada — clique para ligar'; }
  function montar() {
    if (document.getElementById('bibMusica')) { // no jogo: a biblioteca já tem o botão ♪; só ganha a seção do YouTube
      const bp = document.getElementById('bibPainel'); if (bp && !bp.dataset.mg) { bp.dataset.mg = '1'; liga(bp); new MutationObserver(() => { if (!bp.querySelector('.mg-yt')) render(); }).observe(bp, { childList: true }); render(); }
      return true;
    }
    if (!document.body.dataset.scene || btn) return !!btn;
    btn = document.createElement('button'); btn.type = 'button'; btn.className = 'mg-btn'; btn.id = 'mgBtn'; btn.setAttribute('aria-label', 'Música'); document.body.appendChild(btn);
    pop = document.createElement('div'); pop.className = 'mg-pop'; pop.id = 'mgPop'; pop.hidden = true; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Música'); document.body.appendChild(pop); liga(pop);
    btn.addEventListener('click', () => { pop.hidden = !pop.hidden; if (A() && A().unlock) A().unlock(); render(); }); sync(); return true;
  }
  document.addEventListener('kot:audio', () => { sync(); if (pop && !pop.hidden) { /* volume não redesenha para não roubar o foco do controle */ } });
  let n = 0; const iv = setInterval(() => { if (montar() || ++n > 40) clearInterval(iv); }, 400);
  { const y = LS.get('kot_yt', null); if (y && y.on) setTimeout(() => tocarYT(y), 1500); }
  window.KotMusicaGeral = { parse, tocarYT, pararYT };
})();
