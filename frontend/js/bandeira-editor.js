// js/bandeira-editor.js — Etapa 105: EDITAR A BANDEIRA de um reino já criado (aba Configurações). Prévia ao vivo e um seletor para cada item do catálogo; salva por PUT /api/kingdom (o servidor valida com o mesmo catálogo).
(function () {
  const K = window.KOT; const KB = window.KOTBanner; const API = (typeof Api !== 'undefined' ? Api : window.Api); if (!K || !KB || !API) return; const esc = K.escapeHtml; let busy = false;
  const norm = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const opts = (lista, atual, vazio) => (vazio ? `<option value="">${esc(vazio)}</option>` : '') + lista.map((x) => `<option value="${esc(x.key)}" ${x.key === atual ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
  const simbolos = (atual, vazio, filtro) => { const q = norm(filtro || ''); const por = {}; KB.CATALOG.symbols.filter((s) => !q || norm(s.name).includes(q) || s.emoji === atual).forEach((s) => { (por[s.cat] = por[s.cat] || []).push(s); }); return (vazio ? `<option value="">${esc(vazio)}</option>` : '') + Object.entries(por).map(([cat, l]) => `<optgroup label="${esc(cat)}">${l.map((s) => `<option value="${esc(s.emoji)}" ${s.emoji === atual ? 'selected' : ''}>${s.emoji} ${esc(s.name)}</option>`).join('')}</optgroup>`).join(''); };
  async function render() {
    const panel = document.querySelector('.dash-panel[data-panel="config"]'); const k = K.state && K.state.kingdom; if (!panel || !k || busy) return; busy = true;
    try {
      let card = document.getElementById('flagEditorCard'); if (!card) { card = document.createElement('div'); card.id = 'flagEditorCard'; card.className = 'parchment-panel'; card.innerHTML = '<span class="panel-corner tl"></span><span class="panel-corner tr"></span><span class="panel-corner bl"></span><span class="panel-corner br"></span><div id="flagEditorBody"></div>'; const ac = document.getElementById('accountCard'); const sec = document.getElementById('securityCard'); const ref = ac || sec; if (ref) ref.parentNode.insertBefore(card, ref); else panel.appendChild(card); }
      const st = { ...KB.fromApi(k.banner, k.color) }; const body = document.getElementById('flagEditorBody');
      body.innerHTML = `<h3>🚩 Bandeira do reino</h3><p class="hint">Mude a bandeira quando quiser: ela muda no cabeçalho do jogo e no brasão das cidades. Se um item não combinar, o servidor avisa.</p>
        <div style="display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start">
          <div id="feView" style="width:110px;height:143px;flex:0 0 auto" role="img" aria-label="Prévia da bandeira"></div>
          <div style="flex:1;min-width:260px;display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px">
            <div class="field"><label for="feSymSearch">Buscar símbolo</label><input type="search" id="feSymSearch" placeholder="ex.: dragão, sol" autocomplete="off"></div>
            <div class="field"><label for="feSymbol">Símbolo</label><select id="feSymbol">${simbolos(st.symbol, '')}</select></div>
            <div class="field"><label for="feSymbol2">Segundo símbolo</label><select id="feSymbol2">${simbolos(st.symbol2, '(nenhum)')}</select></div>
            <div class="field"><label for="fePattern">Padrão</label><select id="fePattern">${opts(KB.CATALOG.patterns, st.pattern)}</select></div>
            <div class="field"><label for="feDivision">Divisão</label><select id="feDivision">${opts(KB.CATALOG.divisions, st.division)}</select></div>
            <div class="field"><label for="feBorder">Borda</label><select id="feBorder">${opts(KB.CATALOG.borders, st.border)}</select></div>
            <div class="field"><label for="feBase">Base do símbolo</label><select id="feBase">${opts(KB.CATALOG.bases, st.base)}</select></div>
            <div class="field"><label for="feSize">Tamanho do símbolo</label><select id="feSize">${opts(KB.CATALOG.sizes, st.size)}</select></div>
            <div class="field"><label for="feShape">Formato</label><select id="feShape">${opts(KB.CATALOG.shapes, st.shape)}</select></div>
            <div class="field"><label for="feBg">Cor do reino</label><input type="color" id="feBg" value="${esc(st.bg)}"></div>
            <div class="field"><label for="feBg2">Segunda cor</label><input type="color" id="feBg2" value="${esc(st.bg2 || '#f2e3b3')}"></div>
            <div class="field"><label for="fePc">Cor do padrão</label><input type="color" id="fePc" value="${esc(st.patternColor || '#f7eccf')}"> <label class="inline-check"><input type="checkbox" id="fePcAuto" ${st.patternColor ? '' : 'checked'}> automática</label></div>
            <div class="field"><label for="feBc">Cor da borda</label><input type="color" id="feBc" value="${esc(st.borderColor || '#d4af37')}"> <label class="inline-check"><input type="checkbox" id="feBcAuto" ${st.borderColor ? '' : 'checked'}> automática</label></div>
          </div></div>
        <p><button class="btn btn-secondary btn-sm" id="feSave" type="button">Salvar bandeira</button> <button class="btn btn-ghost btn-sm" id="feReset" type="button">Desfazer</button></p>`;
      const $ = (id) => document.getElementById(id); const ler = () => ({ symbol: $('feSymbol').value, symbol2: $('feSymbol2').value, pattern: $('fePattern').value, division: $('feDivision').value, border: $('feBorder').value, base: $('feBase').value, size: $('feSize').value, shape: $('feShape').value, bg: $('feBg').value, bg2: $('feBg2').value, patternColor: $('fePcAuto').checked ? '' : $('fePc').value, borderColor: $('feBcAuto').checked ? '' : $('feBc').value });
      const ver = () => { $('feView').innerHTML = KB.svg(ler(), { id: 'fe', label: 'Prévia da bandeira' }); }; ver();
      body.querySelectorAll('select, input[type=color], input[type=checkbox]').forEach((e) => e.addEventListener('input', ver)); body.querySelectorAll('input[type=checkbox]').forEach((e) => e.addEventListener('change', ver));
      $('fePc').addEventListener('input', () => { $('fePcAuto').checked = false; ver(); }); $('feBc').addEventListener('input', () => { $('feBcAuto').checked = false; ver(); });
      $('feSymSearch').addEventListener('input', (e) => { const atual = $('feSymbol').value; $('feSymbol').innerHTML = simbolos(atual, '', e.target.value); $('feSymbol').value = atual; ver(); });
      $('feReset').addEventListener('click', () => { busy = false; render(); });
      $('feSave').addEventListener('click', async () => { const v = ler(); try { await API.updateKingdom({ color: v.bg, bannerBg: v.bg, bannerSymbol: v.symbol, bannerSymbol2: v.symbol2, bannerPattern: v.pattern, bannerDivision: v.division, bannerBg2: v.bg2, bannerBorder: v.border, bannerBase: v.base, bannerSize: v.size, bannerShape: v.shape, bannerPatternColor: v.patternColor, bannerBorderColor: v.borderColor }); K.showToast('✅ Bandeira atualizada.'); if (K.refreshAll) await K.refreshAll(true); } catch (e) { K.showToast('⚠️ ' + e.message); } });
    } catch (e) { /* sem reino ainda */ } finally { busy = false; }
  }
  document.addEventListener('kot:panel', (e) => { if (e.detail === 'config') setTimeout(render, 90); });
})();
