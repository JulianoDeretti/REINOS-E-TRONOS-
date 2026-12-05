// js/conta-extra.js — Etapa 103: mais coisas na CONTA (aba Configurações): perfil (avatar, nome, frase), e-mail e usuário, verificação em duas etapas e "Baixar meus dados".
(function () {
  const K = window.KOT; const API = (typeof Api !== 'undefined' ? Api : window.Api); if (!K || !API) return; const esc = K.escapeHtml; const toast = (m) => K.showToast(m); let busy = false;
  const grupos4 = (s) => String(s).replace(/(.{4})/g, '$1 ').trim();
  async function render() {
    const panel = document.querySelector('.dash-panel[data-panel="config"]'); if (!panel || busy) return; busy = true;
    try {
      let card = document.getElementById('accountCard'); if (!card) { card = document.createElement('div'); card.id = 'accountCard'; card.className = 'parchment-panel'; card.innerHTML = '<span class="panel-corner tl"></span><span class="panel-corner tr"></span><span class="panel-corner bl"></span><span class="panel-corner br"></span><div id="accountBody"></div>'; const sec = document.getElementById('securityCard'); if (sec) sec.parentNode.insertBefore(card, sec); else panel.appendChild(card); }
      const p = await API.getProfile(); const body = document.getElementById('accountBody');
      body.innerHTML = `
        <h3>👤 Minha conta</h3>
        <div class="w-card"><h5>🎭 Perfil</h5>
          <p class="hint">Como você aparece. O nome de exibição e a frase não podem ter símbolos como &lt; &gt; ou aspas.</p>
          <div id="cxAvatars" role="group" aria-label="Escolha um avatar" style="display:flex;flex-wrap:wrap;gap:4px;margin:6px 0">${p.avatars.map((a) => `<button type="button" class="btn btn-ghost btn-sm" data-av="${esc(a.emoji)}" title="${esc(a.name)}" aria-label="${esc(a.name)}" aria-pressed="${a.emoji === p.avatar}" style="font-size:20px;line-height:1;padding:4px 8px;${a.emoji === p.avatar ? 'outline:2px solid #c9a227' : ''}">${a.emoji}</button>`).join('')}</div>
          <div class="field"><label for="cxName">Nome de exibição (2 a 30)</label><input type="text" id="cxName" maxlength="30" value="${esc(p.displayName)}" autocomplete="nickname"></div>
          <div class="field"><label for="cxBio">Frase (até 140)</label><input type="text" id="cxBio" maxlength="140" value="${esc(p.bio)}"></div>
          <button class="btn btn-secondary btn-sm" id="cxSaveProfile" type="button">Salvar perfil</button></div>
        <div class="w-card"><h5>✉️ E-mail e usuário</h5>
          <p class="hint">Hoje: <strong>${esc(p.email)}</strong> · usuário <strong>${esc(p.username)}</strong>. O jogo <strong>não envia e-mails</strong>, então não há mensagem de confirmação. As duas trocas pedem a sua senha; o usuário só muda a cada 30 dias.</p>
          <div class="field"><label for="cxPw1">Sua senha</label><input type="password" id="cxPw1" autocomplete="current-password"></div>
          <div class="field"><label for="cxEmail">Novo e-mail</label><input type="email" id="cxEmail" autocomplete="email"></div><button class="btn btn-secondary btn-sm" id="cxSaveEmail" type="button">Trocar e-mail</button>
          <div class="field" style="margin-top:8px"><label for="cxUser">Novo usuário (3 a 24: letras, números, . - _)</label><input type="text" id="cxUser" maxlength="24" autocomplete="username"></div><button class="btn btn-secondary btn-sm" id="cxSaveUser" type="button">Trocar usuário</button></div>
        <div class="w-card"><h5>🔐 Verificação em duas etapas ${p.twoFactor ? '<span style="color:#2a7a3b">(ligada)</span>' : '<span class="hint">(desligada)</span>'}</h5>
          <div id="cx2fa">${p.twoFactor ? `<p class="hint">Ao entrar, além da senha, o jogo pede o código do seu aplicativo autenticador. Códigos de recuperação restantes: <strong>${p.recoveryCodesLeft}</strong>.</p>
            <div class="field"><label for="cxPw2">Sua senha</label><input type="password" id="cxPw2" autocomplete="current-password"></div><div class="field"><label for="cx2faCode">Código do aplicativo (ou de recuperação)</label><input type="text" id="cx2faCode" inputmode="numeric" autocomplete="one-time-code"></div>
            <button class="btn btn-secondary btn-sm" id="cx2faCodes" type="button">Gerar novos códigos de recuperação</button> <button class="btn btn-ghost btn-sm" id="cx2faOff" type="button">Desligar</button>`
            : `<p class="hint">Protege a conta mesmo que alguém descubra a sua senha. Você vai precisar de um aplicativo autenticador (Google Authenticator, Aegis, 1Password, Authy…).</p>
            <div class="field"><label for="cxPw2">Sua senha</label><input type="password" id="cxPw2" autocomplete="current-password"></div><button class="btn btn-secondary btn-sm" id="cx2faStart" type="button">Ativar verificação em duas etapas</button>`}</div></div>
        <div class="w-card"><h5>📦 Meus dados</h5><p class="hint">Baixe tudo o que o jogo guarda sobre a sua conta e o seu reino (arquivo JSON, sem a senha). Direito de portabilidade previsto na LGPD.</p><button class="btn btn-secondary btn-sm" id="cxExport" type="button">Baixar meus dados</button></div>`;
      wire(p);
    } catch (e) { /* sem sessão: a própria interface redireciona */ } finally { busy = false; }
  }
  function mostrarCodigos(codes, nota) { const el = document.getElementById('cx2fa'); el.innerHTML = `<p class="pop-alert" style="padding:8px">⚠️ ${esc(nota || 'Guarde estes códigos agora: cada um vale uma vez e não serão mostrados de novo.')}</p><pre id="cxCodes" style="font-size:15px;background:rgba(0,0,0,.12);padding:8px;border-radius:6px;user-select:all">${codes.map(esc).join('\n')}</pre><button class="btn btn-secondary btn-sm" id="cxDownCodes" type="button">Baixar códigos (.txt)</button> <button class="btn btn-ghost btn-sm" id="cxDone" type="button">Já guardei</button>`; document.getElementById('cxDownCodes').addEventListener('click', () => baixar(new Blob([`Kings or Thrones — códigos de recuperação\n\n${codes.join('\n')}\n`], { type: 'text/plain' }), 'codigos-de-recuperacao.txt')); document.getElementById('cxDone').addEventListener('click', render); }
  function baixar(blob, nome) { const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
  function wire(p) {
    const $ = (id) => document.getElementById(id); let avatar = p.avatar;
    $('cxAvatars').querySelectorAll('[data-av]').forEach((b) => b.addEventListener('click', () => { avatar = avatar === b.dataset.av ? '' : b.dataset.av; $('cxAvatars').querySelectorAll('[data-av]').forEach((x) => { const on = x.dataset.av === avatar; x.setAttribute('aria-pressed', String(on)); x.style.outline = on ? '2px solid #c9a227' : ''; }); }));
    $('cxSaveProfile').addEventListener('click', async () => { try { await API.putProfile({ displayName: $('cxName').value, bio: $('cxBio').value, avatar }); toast('✅ Perfil salvo.'); } catch (e) { toast('⚠️ ' + e.message); } });
    $('cxSaveEmail').addEventListener('click', async () => { try { const r = await API.changeEmail({ password: $('cxPw1').value, newEmail: $('cxEmail').value }); toast('✅ ' + r.message); render(); } catch (e) { toast('⚠️ ' + e.message); } });
    $('cxSaveUser').addEventListener('click', async () => { try { const r = await API.changeUsername({ password: $('cxPw1').value, newUsername: $('cxUser').value }); toast('✅ ' + r.message); render(); } catch (e) { toast('⚠️ ' + e.message); } });
    $('cxExport').addEventListener('click', async () => { try { baixar(await API.exportMyData(), 'meus-dados-kings-or-thrones.json'); toast('✅ Arquivo gerado.'); } catch (e) { toast('⚠️ ' + e.message); } });
    const start = $('cx2faStart'); if (start) start.addEventListener('click', async () => { try { const s = await API.twoFaSetup({ password: $('cxPw2').value }); $('cx2fa').innerHTML = `<p class="hint">1) Abra o aplicativo autenticador e adicione uma conta <strong>pela chave</strong> (ou abra o link abaixo no celular):</p><p><code id="cx2faSecret" style="font-size:16px;user-select:all">${esc(grupos4(s.secret))}</code></p><p class="hint"><a href="${esc(s.uri)}">Abrir no autenticador</a> · tipo: baseado em tempo, 6 dígitos, 30 s.</p><p class="hint">2) Digite o primeiro código que o aplicativo mostrar:</p><div class="field"><input type="text" id="cx2faFirst" inputmode="numeric" autocomplete="one-time-code" maxlength="8" aria-label="Primeiro código"></div><button class="btn btn-secondary btn-sm" id="cx2faEnable" type="button">Confirmar e ligar</button>`; $('cx2faEnable').addEventListener('click', async () => { try { const r = await API.twoFaEnable({ code: $('cx2faFirst').value }); toast('✅ ' + r.message); mostrarCodigos(r.recoveryCodes, r.note); } catch (e) { toast('⚠️ ' + e.message); } }); } catch (e) { toast('⚠️ ' + e.message); } });
    const off = $('cx2faOff'); if (off) off.addEventListener('click', async () => { try { const r = await API.twoFaDisable({ password: $('cxPw2').value, code: $('cx2faCode').value }); toast('✅ ' + r.message); render(); } catch (e) { toast('⚠️ ' + e.message); } });
    const nc = $('cx2faCodes'); if (nc) nc.addEventListener('click', async () => { try { const r = await API.twoFaNewCodes({ password: $('cxPw2').value, code: $('cx2faCode').value }); mostrarCodigos(r.recoveryCodes, r.note); } catch (e) { toast('⚠️ ' + e.message); } });
    if (K.i18n) K.i18n.apply();
  }
  document.addEventListener('kot:panel', (e) => { if (e.detail === 'config') setTimeout(render, 60); });
})();
