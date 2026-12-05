// game/content/eventComposer.js — Etapa 41: compõe milhares de SITUAÇÕES distintas a partir de pacotes escritos à mão.
// Evento = situação-núcleo (escrita à mão) × ator × lugar × moldura, com 2–3 escolhas de efeitos coerentes (custo, risco ou compensação).
// Determinístico: a chave codifica os índices (cx_<tema>_<tipo><núcleo>_<ator>_<lugar>_<moldura>), então o mesmo save reconstrói o mesmo texto.
const SHARED = require('./shared');
const THEME_KEYS = ['campo', 'mercado', 'povo', 'fe', 'arcano', 'corte', 'governo', 'guerra', 'justica', 'saude', 'natureza', 'fronteira', 'obras', 'mar', 'saber', 'oficios'];
const CONTR = { d: { o: 'do', a: 'da', os: 'dos', as: 'das', um: 'de um', uma: 'de uma', uns: 'de uns', umas: 'de umas' }, e: { o: 'no', a: 'na', os: 'nos', as: 'nas', um: 'num', uma: 'numa', uns: 'nuns', umas: 'numas' }, a: { o: 'ao', a: 'à', os: 'aos', as: 'às', um: 'a um', uma: 'a uma', uns: 'a uns', umas: 'a umas' }, p: { o: 'pelo', a: 'pela', os: 'pelos', as: 'pelas', um: 'por um', uma: 'por uma', uns: 'por uns', umas: 'por umas' } };
const PREP = { d: 'de', e: 'em', a: 'a', p: 'por' };
function form(phrase, mod) { if (!mod) return phrase; const m = /^(o|a|os|as|um|uma|uns|umas) (.+)$/i.exec(phrase); if (!m) return `${PREP[mod]} ${phrase}`; return `${CONTR[mod][m[1].toLowerCase()]} ${m[2]}`; }
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1); const lowerFirst = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const joinLead = (lead, clause, keepCap) => (!lead ? clause : /[:.]\s*$/.test(lead) ? `${lead} ${clause}` : `${lead} ${keepCap ? clause : lowerFirst(clause)}`);
const isFem = (phrase) => /^(a|as|uma|umas) /i.test(phrase);
function fill(tpl, S) { // {A} {B} {L}; modificadores ^ (maiúscula) e d/e/a/p (de/em/a/por); <o|a> concorda com o ator A e <<o|a>> com o ator B
  return tpl.replace(/<<([^|<>]*)\|([^|<>]*)>>/g, (_, m, f) => (isFem(S.B) ? f : m)).replace(/<([^|<>]*)\|([^|<>]*)>/g, (_, m, f) => (isFem(S.A) ? f : m))
    .replace(/\{(\^?)([deap]?)([ABL])\}/g, (_, up, mod, slot) => { const t = form(S[slot], mod); return up ? cap(t) : t; });
}
const hash = (...n) => { let h = 2166136261; for (const x of n) { h ^= (x | 0) + 0x9e3779b9; h = Math.imul(h, 16777619); h ^= h >>> 13; } return h >>> 0; };
const pickH = (arr, ...seed) => arr[hash(...seed) % arr.length]; const round5 = (n) => Math.round(n / 5) * 5; const r1 = (n) => Math.round(n * 10) / 10;
// ---- escalas e intenções: TODO custo de escolha é em OURO (recursos secundários podem estar em zero e o custo sumiria)
const SC = { g: [70, 180, 420], h: [1, 1.8, 3], st: [0.4, 0.9, 1.6], f: [50, 130, 300] };
const amounts = (scale) => { const i = Math.min(3, Math.max(1, scale)) - 1; return { g: SC.g[i], h: SC.h[i], st: SC.st[i], f: SC.f[i] }; };
const RES_FACTOR = { gold: 1, food: 0.75, wood: 0.7, stone: 0.7, iron: 0.6 };
function effects(intent, scale) {
  const a = amounts(scale); const gold = (v) => ({ gold: round5(v) });
  switch (intent) {
    case 'pagar': return { effect: { ...gold(-a.g), stability: r1(a.st * 0.6), happiness: r1(a.h * 0.5) } };
    case 'negociar': return { chance: 0.62, effect: { ...gold(a.g * 0.35), stability: r1(a.st * 0.5) }, fail: { ...gold(-a.g * 0.25), happiness: -r1(a.h * 0.5) } };
    case 'punir': return { effect: { stability: r1(a.st), happiness: -r1(a.h), ...gold(a.g * 0.1) } };
    case 'ignorar': return { effect: scale >= 2 ? { happiness: -r1(a.h * 0.4), stability: -r1(a.st * 0.3) } : { happiness: -r1(a.h * 0.4) } };
    case 'conceder': return { effect: { happiness: r1(a.h), stability: -r1(a.st * 0.5), ...gold(-a.g * 0.2) } };
    case 'investigar': return { chance: 0.55, cost: -a.g * 0.3, effect: { ...gold(a.g * 0.8), stability: r1(a.st * 0.4) }, fail: gold(-a.g * 0.3) };
    case 'aproveitar': return { chance: 0.5, effect: { ...gold(a.g * 1.6), happiness: r1(a.h * 0.5) }, fail: { ...gold(-a.g * 0.9), stability: -r1(a.st * 0.5) } };
    case 'proteger': return { effect: { ...gold(-a.g * 0.7), stability: r1(a.st), happiness: r1(a.h * 0.3) } };
    case 'recompensar': return { effect: { ...gold(-a.g * 0.7), happiness: r1(a.h * 1.4) } };
    case 'mobilizar': return { effect: { food: -round5(a.f * 0.5), stability: r1(a.st * 0.6), happiness: r1(a.h * 0.3) } };
    case 'taxar': return { effect: { ...gold(a.g), happiness: -r1(a.h) } };
    case 'delegar': return { chance: 0.7, effect: { ...gold(-a.g * 0.15), happiness: r1(a.h * 0.5) }, fail: { stability: -r1(a.st * 0.4) } };
    default: throw new Error('intenção desconhecida: ' + intent);
  }
}
function ambientEffect(valence, scale, res) { const a = amounts(scale); const R = res || 'gold'; const amt = round5(a.g * 0.5 * (RES_FACTOR[R] ?? 1)); if (valence === '+') return { [R]: amt, happiness: r1(a.h * 0.4) }; if (valence === '-') return { [R]: -amt, happiness: -r1(a.h * 0.4) }; return { happiness: r1(a.h * 0.2) }; }
function parseCond(tag) { if (!tag) return null; const c = {}; for (const part of String(tag).split(' ')) { let m; if ((m = /^s:(.+)$/.exec(part))) c.seasons = m[1].split('|'); else if (part === 'w:guerra') c.war = true; else if (part === 'w:paz') c.war = false; else if ((m = /^d>(\d+)$/.exec(part))) c.minDay = Number(m[1]); else if ((m = /^d<(\d+)$/.exec(part))) c.maxDay = Number(m[1]); else if (part === 'r:1') c.religion = true; } return Object.keys(c).length ? c : null; }
function slots(theme, ai, li) { const n = theme.actors.length, m = theme.places.length; return { A: theme.actors[ai % n], B: theme.actors[(ai + 1 + (hash(ai, li) % (n - 1))) % n], L: theme.places[li % m] }; }
function titleOf(kind, core, fi, S) { const pat = (kind === 'd' ? ['{T} {eL}', '{T}', '{T} {eL}', '{T} {eL}'] : ['{T}', '{T} {eL}', '{T} {eL}', '{T}, {dA}'])[fi % 4]; return cap(fill(pat.replace('{T}', core[0]), S)).replace(/\s+/g, ' '); }
function buildEvent(theme, kind, ci, ai, li, fi) {
  const core = (kind === 'd' ? theme.decisions : theme.ambient)[ci]; const S = slots(theme, ai, li); const key = `cx_${theme.key}_${kind}${ci}_${ai}_${li}_${fi}`;
  const title = titleOf(kind, core, fi, S); const clause = fill(core[1], S); const keepCap = /^\{\^L\}/.test(core[1]) && !/^(o|a|os|as) /i.test(S.L);
  const base = { key, icon: pickH(theme.icons, ci, 3), title, category: theme.category, theme: theme.key, core: `${theme.key}.${kind}${ci}`, composed: true };
  if (kind === 'a') {
    const valence = core[2], scale = core[3]; const lead = fi % 3 === 0 ? '' : pickH(SHARED.ambientLead, ci, ai, li, fi); const out = cap(fill(pickH((theme.ambientOutcomes || SHARED.ambientOutcomes)[valence], ci, ai, li), S));
    return { ...base, weight: 1, autoResolve: true, text: cap(joinLead(lead, clause, keepCap).replace(/\s+/g, ' ')), cond: parseCond(core[4]), options: [{ key: 'ok', label: 'Acompanhar', effect: ambientEffect(valence, scale, theme.res), outcome: out }] };
  }
  const intents = core[2].split(',').map(s => s.trim()); const scale = core[3]; const layout = fi % 8;
  const lead = [1, 3, 4, 6, 7].includes(layout) ? pickH(SHARED.lead, ci, ai, li, fi) : ''; const press = [0, 1, 4, 5, 7].includes(layout) ? ' ' + pickH(SHARED.press, ci, li, fi) : ''; const ask = [0, 1, 2, 3, 5, 6].includes(layout) ? ' ' + pickH(SHARED.ask, ai, li, fi) : '';
  const text = cap(`${joinLead(lead, clause, keepCap)}${press}${ask}`.replace(/\s+/g, ' ').trim());
  const options = intents.map((it) => {
    const ov = theme.overrides && theme.overrides[core[0]] && theme.overrides[core[0]][it]; // Etapa 73: rótulos/desfechos/falhas próprios da decisão (o tema só tem textos genéricos por verbo)
    // Etapa 73: os rótulos/desfechos/falhas COLORIDOS do tema só valem se o tema foi AUDITADO (theme.audited): numa auditoria do mar e da saúde, ~metade das decisões tinha botões incoerentes ("escoltar com navios armados" numa peste; "comprar remédios" para um orfanato sem pão). Sem auditoria usam-se os textos NEUTROS compartilhados.
    const own = theme.audited === true; const e = effects(it, scale); const labels = (ov && ov.labels) || (own && theme.labels && theme.labels[it]) || SHARED.labels[it]; const outs = (ov && ov.outs) || (own && theme.outcomes && theme.outcomes[it]) || SHARED.outcomes[it]; const fails = (ov && ov.fails) || (own && theme.fails && theme.fails[it]) || SHARED.fails[it];
    const o = { key: it, label: fill(pickH(labels, ci, ai, li, it.length), S), effect: e.effect, outcome: cap(fill(pickH(outs, ci, ai, li, 5), S)) };
    if (e.chance) { o.successChance = e.chance; o.failureEffect = e.fail; o.failureOutcome = cap(fill(pickH(fails || SHARED.fails.negociar, ci, ai, li, 9), S)); }
    if (e.cost) o.effect = { ...e.effect, gold: round5(e.cost + (e.effect.gold || 0)) };
    return o;
  });
  const ev = { ...base, weight: 2.5, text, cond: parseCond(core[4]), options };
  if (scale >= 2 && hash(ci, ai, li, 17) % 100 < 38) { const a = amounts(scale); ev.deadlineDays = 3 + (hash(ci, li) % 4); ev.expireEffect = { happiness: -r1(a.h * 0.6), stability: -r1(a.st * 0.4) }; ev.expireText = cap(fill(pickH(SHARED.expire, ci, ai, li), S)); }
  return ev;
}
let CACHE = null;
function build() {
  if (CACHE) return CACHE; const out = [];
  for (const theme of THEME_KEYS.map(k => require('./packs/' + k))) for (const kind of ['d', 'a']) {
    const cores = kind === 'd' ? theme.decisions : theme.ambient; const total = kind === 'd' ? (theme.decisionEvents || 200) : (theme.ambientEvents || 120); const seen = new Set(); let made = 0;
    for (let round = 0; made < total && round < 40; round++) for (let ci = 0; ci < cores.length && made < total; ci++) {
      const ai = (round * 7 + ci * 3) % theme.actors.length, li = (round * 5 + ci * 11 + round * round) % theme.places.length, fi = (round * 3 + ci) % 8; let e = null;
      for (let k = 0; k < theme.places.length && !e; k++) { const cand = buildEvent(theme, kind, ci, ai, (li + k) % theme.places.length, (fi + (k % 3)) % 8); if (!seen.has(cand.title)) { seen.add(cand.title); e = cand; } } // título único por tema
      if (e) { out.push(e); made++; }
    }
  }
  try { out.push(...require('./packs/arcos').EVENTS); } catch (err) { if (err.code !== 'MODULE_NOT_FOUND') throw err; }
  try { out.push(...require('./packs/arcos2').EVENTS); } catch (err) { if (err.code !== 'MODULE_NOT_FOUND') throw err; } // Etapa 63: 6 arcos novos
  try { out.push(...require('./packs/arcos3').EVENTS); } catch (err) { if (err.code !== 'MODULE_NOT_FOUND') throw err; } // Etapa 71: mais 6 arcos
  try { out.push(...require('./packs/arcos4').EVENTS); } catch (err) { if (err.code !== 'MODULE_NOT_FOUND') throw err; } // Etapa 74: mais 6 arcos
  try { out.push(...require('./packs/arcos5').EVENTS); } catch (err) { if (err.code !== 'MODULE_NOT_FOUND') throw err; } // Etapa 79: mais 6 arcos
  try { out.push(...require('./packs/arcos6').EVENTS); } catch (err) { if (err.code !== 'MODULE_NOT_FOUND') throw err; } // Etapa 92: 6 arcos de ORIGEM (chainOnly: só para quem escolheu a origem)
  try { out.push(...require('./packs/arcos7').EVENTS); } catch (err) { if (err.code !== 'MODULE_NOT_FOUND') throw err; } // Etapa 118: mais 6 arcos (cometa, carregadores, filho do general, fonte das visões, navio fantasma, colheita dourada)
  CACHE = out; return out;
}
module.exports = { build, buildEvent, THEME_KEYS, fill, form, effects, parseCond, SHARED };
