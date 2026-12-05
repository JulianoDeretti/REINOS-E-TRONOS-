// js/register-fun.js — Etapa 131: cadastro divertido. Brasão que se completa, muralha de senha, validação ao vivo, dicas e cerimônia.
(function () {
  const F = window.KotFun; const f = document.getElementById('registerForm'); if (!F || !f) return;
  const $ = (id) => document.getElementById(id); const u = $('username'), em = $('email'), pw = $('password'), cf = $('confirmPassword'), btn = $('submitBtn');
  const Q = ['M10 6h40v34c0 18-14 28-20 32C24 68 10 58 10 40z'];
  const crest = document.createElement('div'); crest.className = 'rg-crest';
  crest.innerHTML = `<svg viewBox="0 0 60 76" aria-hidden="true"><path class="q" data-q="0" d="M10 6h40v17H10z"/><path class="q" data-q="1" d="M10 23h20v21c0 8 4 14 8 18-6-3-8-5-8-5C20 56 10 50 10 40z"/><path class="q" data-q="2" d="M30 23h20v17c0 10-10 16-20 22 4-4 0-10 0-18z"/><path class="q" data-q="3" d="M24 62l6 10 6-10z"/></svg><div class="rg-say" id="rgSay"><b>Seu brasão</b><br>Preencha os campos e veja-o ganhar cor.</div>`;
  f.insertBefore(crest, f.firstChild);
  const wall = document.createElement('div'); wall.className = 'rg-wall'; wall.setAttribute('aria-hidden', 'true'); wall.innerHTML = '<i></i>'.repeat(8); $('pwHint').parentNode.insertBefore(wall, $('pwHint'));
  const tip = document.createElement('p'); tip.className = 'rg-tip'; f.appendChild(tip);
  const DICAS = ['💡 Você começa como governante de uma vila e pode virar imperador.', '💡 O jogo roda por dias: cada dia que passa traz colheitas, eventos e problemas.', '💡 Fome e ouro acabando deixam a tela vermelha: o jogo avisa o que é urgente.', '💡 Você vai poder escolher a dificuldade e suas próprias metas ao fundar o reino.', '💡 Seu progresso fica salvo na conta, em qualquer aparelho.'];
  let ti = 0; const nextTip = () => { tip.style.opacity = 0; setTimeout(() => { tip.textContent = DICAS[ti++ % DICAS.length]; tip.style.opacity = 1; }, 300); }; nextTip(); setInterval(nextTip, 6000);
  const ok = { u: false, e: false, p: false, c: false }; const prev = { u: false, e: false, p: false, c: false };
  function mark(inp, good, key, msg) { const fld = inp.closest('.field'); fld.classList.toggle('ok', good); fld.classList.toggle('bad', !good && !!inp.value); let t = fld.querySelector('.ok-tick'); if (good && !t) { t = document.createElement('span'); t.className = 'ok-tick'; t.textContent = ' ✔ ' + msg; fld.querySelector('label').appendChild(t); } else if (!good && t) t.remove(); if (good && !prev[key]) { F.sfx('pop'); } prev[key] = good; ok[key] = good; }
  function pwScore(v) { let s = 0; if (v.length >= 8) s++; if (v.length >= 12) s++; if (/[A-Za-zÀ-ɏ]/.test(v) && /\d/.test(v)) s++; if (/[A-Z]/.test(v) && /[a-z]/.test(v)) s++; if (/[^A-Za-z0-9]/.test(v)) s++; if (v.length >= 16) s++; if (v.length >= 20) s++; return Math.min(8, s + (v.length >= 8 ? 1 : 0)); }
  const FR = ['Cada palavra vira uma pedra.', 'Primeiras pedras…', 'A muralha está subindo!', 'Quase uma fortaleza.', 'Fortaleza inabalável! 🏰'];
  /* Etapa 138: checa no servidor se o nome e o e-mail estão LIVRES (antes o ✓ olhava só o formato e o erro só aparecia no fim) */
  const av = { u: {}, e: {} }; let avT = 0;
  function checkAvail() { clearTimeout(avT); avT = setTimeout(async () => { const qu = u.value.trim(), qe = em.value.trim().toLowerCase(); if (!qu && !qe) return; try { const r = await fetch('/api/auth/available?username=' + encodeURIComponent(qu) + '&email=' + encodeURIComponent(qe)).then((x) => x.json()); if (qu && typeof r.username === 'boolean') av.u[qu.toLowerCase()] = r.username; if (qe && typeof r.email === 'boolean') av.e[qe] = r.email; update(); } catch { /* offline: fica só o formato */ } }, 350); }
  function update() {
    const uFree = av.u[u.value.trim().toLowerCase()], eFree = av.e[em.value.trim().toLowerCase()];
    const bu = /^[A-Za-z0-9_.\-]{3,24}$/.test(u.value) && uFree !== false, be = /^\S+@\S+\.\S+$/.test(em.value) && eFree !== false, bp = pw.value.length >= 8 && /[A-Za-zÀ-ɏ]/.test(pw.value) && /\d/.test(pw.value), bc = bp && cf.value === pw.value;
    mark(u, bu, 'u', uFree === true ? 'nome livre para uso' : 'formato válido'); mark(em, be, 'e', eFree === true ? 'e-mail livre' : 'e-mail válido'); taken(u, uFree === false, 'Este nome já está em uso — escolha outro.'); taken(em, eFree === false, 'Este e-mail já tem conta — use “Entrar”.'); mark(pw, bp, 'p', 'senha aceita'); mark(cf, bc, 'c', 'senhas iguais');
    const sc = pwScore(pw.value); [...wall.children].forEach((b, i) => b.classList.toggle('on', i < sc)); $('pwHint').textContent = pw.value ? FR[Math.min(4, Math.floor(sc / 2))] + ' (mín. 8 caracteres, uma letra e um número)' : 'Mínimo de 8 caracteres, com pelo menos uma letra e um número.';
    const n = [bu, be, bp, bc].filter(Boolean).length; [...crest.querySelectorAll('.q')].forEach((q, i) => q.classList.toggle('on', i < n));
    crest.classList.toggle('done', n === 4); btn.classList.toggle('btn-ready', n === 4);
    const nome = u.value.trim(); $('rgSay').innerHTML = n === 4 ? `<b>${F.esc(nome)}</b>, seu brasão está completo!<br>Falta só fundar a linhagem.` : `<b>${nome ? 'Salve, ' + F.esc(nome) : 'Seu brasão'}</b><br>${n}/4 pedaços prontos.`;
    if (n === 4 && !update.cel) { update.cel = 1; const r = crest.getBoundingClientRect(); F.confetti(r.left + 40, r.top + 40, 30); F.sfx('step'); } if (n < 4) update.cel = 0;
  }
  function taken(inp, on, msg) { const fld = inp.closest('.field'); let t = fld.querySelector('.rg-taken'); if (on && !t) { t = document.createElement('div'); t.className = 'rg-taken'; t.setAttribute('role', 'alert'); fld.appendChild(t); } if (t) { t.textContent = on ? '✖ ' + msg : ''; t.style.display = on ? '' : 'none'; } if (on) fld.classList.add('bad'); }
  [u, em, pw, cf].forEach((i) => i.addEventListener('input', update)); [u, em].forEach((i) => i.addEventListener('input', checkAvail)); update();
  f.addEventListener('submit', () => setTimeout(() => { const a = $('alert'); if (a && a.classList.contains('show')) F.shake(a); }, 60), true);
  window.KotRegFun = { ceremony: (nome) => F.ceremony({ title: `Bem-vindo, ${nome}!`, sub: 'Sua linhagem foi registrada.', steps: ['Conta criada', 'Pergaminho real selado', 'Estradas abertas até o seu futuro reino'], per: 600 }) };
})();
