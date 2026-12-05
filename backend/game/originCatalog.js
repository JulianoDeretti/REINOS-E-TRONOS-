// game/originCatalog.js — Etapa 92: CRIAÇÃO DO REINO com identidade. Origem (6), passado do governante (4), tradição cultural (4), fé inicial (nome + 2 princípios), traços do governante (2 dos 31) e heráldica (dinastia, lema, divisão de duas cores).
// TUDO é opcional: quem cria o reino do jeito antigo (só nome, cor, símbolo, governo e território) continua funcionando. Os efeitos são pequenos (±~10%) e equilibrados: cada bônus tem um custo.
const Sec = require('../middleware/security');
const ORIGINS = {
  imperio_caido: { name: 'Herdeiros de um império caído', icon: '🏛️', story: 'Seu povo guarda os restos da glória de um império: títulos, tesouros e uma enorme pretensão. E pouca comida.', bonus: '+1.500 de ouro, nobres e estabilidade', cost: 'fome (−600 de comida) e saudade do passado (felicidade −3)', res: { gold: 1500, food: -600 }, pop: { nobles: 25, farmers: -25 }, stab: 5, hap: -3, arc: 'origem_imperio' },
  colonos_alem_mar: { name: 'Colonos de além-mar', icon: '⛵', story: 'Seu povo cruzou o oceano com sementes, madeira dos navios e a vontade de recomeçar. Faltam pedra e ferro.', bonus: '+800 de comida, +700 de madeira, comerciantes e esperança', cost: 'pouca pedra e ferro (−500 e −200) e poucos guardas', res: { food: 800, wood: 700, stone: -500, iron: -200 }, pop: { merchants: 20, workers: 10, guards: -30 }, stab: -2, hap: 2, arc: 'origem_colonos', coastal: true },
  cla_montanhas: { name: 'Clã das montanhas', icon: '⛰️', story: 'Seu povo vem de vales altos, de pedra e de ferro. Duro, leal ao clã e desconfiado de moedas.', bonus: '+900 de pedra, +400 de ferro, mais guardas', cost: 'fome (−600) e ouro curto (−1.000)', res: { stone: 900, iron: 400, food: -600, gold: -1000 }, pop: { guards: 40, farmers: -30, merchants: -10 }, stab: 3, hap: 0, arc: 'origem_cla' },
  republica_mercantil: { name: 'República mercantil', icon: '⚖️', story: 'Seu povo é feito de guildas, contratos e navios. O ouro corre, a lealdade tem preço.', bonus: '+1.800 de ouro e muitos comerciantes', cost: 'pouca pedra e ferro, poucos guardas e instabilidade (−4)', res: { gold: 1800, iron: -300, stone: -400 }, pop: { merchants: 60, guards: -40, farmers: -20 }, stab: -4, hap: 2, arc: 'origem_republica' },
  ordem_religiosa: { name: 'Ordem religiosa', icon: '⛪', story: 'Seu povo é uma ordem de fiéis que fundou um reino em torno de um voto. Unidos, mas pobres.', bonus: 'estabilidade +8, felicidade +3, comida +400', cost: 'ouro curto (−1.000), pouco ferro e poucos guardas', res: { gold: -1000, iron: -200, food: 400 }, pop: { nobles: 15, farmers: 5, guards: -20 }, stab: 8, hap: 3, arc: 'origem_ordem' },
  tribo_magos: { name: 'Tribo dos primeiros magos', icon: '🔮', story: 'Seu povo guarda o segredo dos cristais e fala com o que a maioria não vê. Mas não sabe plantar.', bonus: '+450 de cristais e um povo curioso', cost: 'ouro e comida curtos (−800 e −400)', res: { crystals: 450, gold: -800, food: -400 }, pop: { others: 20, farmers: -20 }, stab: -1, hap: 1, arc: 'origem_magos' },
};
const PASTS = {
  soldado: { name: 'Soldado', bonus: '+100 de ferro, +20 guardas, estabilidade +2', cost: 'menos lavradores (−20)', icon: '⚔️', text: 'Passou a juventude em campanhas e aprendeu que o reino se defende com disciplina.', res: { iron: 100 }, pop: { guards: 20, farmers: -20 }, stab: 2, hap: 0 },
  erudito: { name: 'Erudito', bonus: '+80 de cristais, felicidade +1', cost: '−300 de ouro', icon: '📚', text: 'Cresceu entre livros e mestres e acredita que o reino se governa com conhecimento.', res: { crystals: 80, gold: -300 }, pop: {}, stab: 0, hap: 1 },
  mercador: { name: 'Mercador', bonus: '+600 de ouro, +10 comerciantes', cost: 'menos lavradores (−10)', icon: '💰', text: 'Aprendeu a contar moedas e a ler gente em feiras e portos.', res: { gold: 600 }, pop: { merchants: 10, farmers: -10 }, stab: 0, hap: 0 },
  sacerdote: { name: 'Sacerdote', bonus: '+200 de comida, estabilidade +3, felicidade +1', cost: 'nenhum custo direto', icon: '🕯️', text: 'Serviu num templo antes da coroa e acredita que o reino se governa com fé.', res: { food: 200 }, pop: {}, stab: 3, hap: 1 },
};
const TRADITIONS = {
  hospitalidade: { name: 'Hospitalidade', bonus: 'felicidade +2, +5 comerciantes', cost: '−5 lavradores', icon: '🍻', text: 'Quem chega é recebido à mesa.', res: {}, pop: { merchants: 5, farmers: -5 }, stab: 0, hap: 2 },
  ancestrais: { name: 'Culto aos ancestrais', bonus: 'estabilidade +3', cost: 'nenhum custo direto', icon: '🕯️', text: 'Os mortos aconselham os vivos.', res: {}, pop: {}, stab: 3, hap: 0 },
  engenho: { name: 'Engenho', bonus: '+300 de madeira, +200 de pedra', cost: 'nenhum custo direto', icon: '🛠️', text: 'Todo mundo constrói, conserta e inventa.', res: { wood: 300, stone: 200 }, pop: {}, stab: 0, hap: 0 },
  bravura: { name: 'Bravura', bonus: '+100 de ferro, +15 guardas', cost: '−15 lavradores', icon: '🦁', text: 'Coragem é a maior virtude.', res: { iron: 100 }, pop: { guards: 15, farmers: -15 }, stab: 0, hap: 0 },
};
// princípios da fé inicial: cada um fixa um eixo de doutrina do jogo e um domínio do deus
const PRINCIPLES = {
  paz: { name: 'Paz', icon: '🕊️', doctrine: { guerra: 'pacifista' }, domain: 'paz' }, armas: { name: 'A espada sagrada', icon: '⚔️', doctrine: { guerra: 'sagrada' }, domain: 'guerra' },
  fartura: { name: 'Fartura', icon: '🌾', doctrine: { riqueza: 'prosperidade' }, domain: 'agricultura' }, humildade: { name: 'Humildade', icon: '🙏', doctrine: { riqueza: 'asceta' }, domain: 'protecao' },
  saber: { name: 'Saber', icon: '📖', doctrine: { ciencia: 'apoia', educacao: 'universal' }, domain: 'conhecimento' }, tradicao: { name: 'Tradição', icon: '🏺', doctrine: { familia: 'tradicional', educacao: 'clero' }, domain: 'familia' },
  acolher: { name: 'Acolher o estrangeiro', icon: '🤝', doctrine: { estrangeiros: 'acolhe' }, domain: 'viagens' }, rigor: { name: 'Rigor', icon: '⚖️', doctrine: { punicao: 'severa' }, domain: 'justica' },
};
const ORIGIN_KEYS = Object.keys(ORIGINS);
function validate(body) {
  const b = body || {}; const out = {};
  if (b.origin) { if (!ORIGINS[b.origin]) throw new Error('Origem inválida.'); out.origin = b.origin; }
  if (b.rulerPast) { if (!PASTS[b.rulerPast]) throw new Error('Passado do governante inválido.'); out.rulerPast = b.rulerPast; }
  if (b.tradition) { if (!TRADITIONS[b.tradition]) throw new Error('Tradição inválida.'); out.tradition = b.tradition; }
  if (b.rulerTraits !== undefined && b.rulerTraits !== null) { const T = require('./lifeCatalog').TRAITS; if (!Array.isArray(b.rulerTraits) || b.rulerTraits.length > 2) throw new Error('Escolha no máximo 2 traços para o governante.'); const u = [...new Set(b.rulerTraits)]; if (u.some((k) => !T[k])) throw new Error('Traço do governante inválido.'); if (u.length) out.rulerTraits = u; }
  if (b.faith && (b.faith.name || (b.faith.principles || []).length)) { const f = b.faith; const name = Sec.sanitizeText(f.name, { label: 'Nome da fé', max: 30 }); if (name.length < 3) throw new Error('O nome da fé precisa de pelo menos 3 letras.'); const pr = [...new Set(f.principles || [])]; if (pr.length !== 2 || pr.some((k) => !PRINCIPLES[k])) throw new Error('Escolha exatamente 2 princípios diferentes para a fé.'); out.faith = { name, principles: pr }; }
  for (const [k, lab, max] of [['dynasty', 'Nome da dinastia', 40], ['motto', 'Lema', 60]]) { if (b[k] && String(b[k]).trim()) out[k] = Sec.sanitizeText(b[k], { label: lab, max }); }
  { // Etapa 104: toda a heráldica (segunda cor, divisão, borda, base, segundo símbolo, tamanho, formato) pelo catálogo único de frontend/js/bandeira.js
    const Ban = require('../../frontend/js/bandeira.js'); const campos = { bannerBg2: 'bg2', bannerDivision: 'division', bannerBorder: 'border', bannerBorderColor: 'borderColor', bannerBase: 'base', bannerSymbol2: 'symbol2', bannerSize: 'size', bannerShape: 'shape', bannerPatternColor: 'patternColor' };
    for (const [k, n] of Object.entries(campos)) { if (b[k] === undefined || b[k] === null || b[k] === '') continue; const r = Ban.validate({ [n]: b[k] }); if (!r.ok) throw new Error(r.errors[0].replace(/inválid[oa]\.?$/, 'inválida.')); out[k] = b[k]; }
  }
  return out;
}
// soma os deltas de origem, passado e tradição; nunca deixa nada negativo
function startDeltas(c) {
  const res = { gold: 0, food: 0, wood: 0, stone: 0, iron: 0, crystals: 0 }; const pop = { farmers: 0, workers: 0, merchants: 0, nobles: 0, guards: 0, others: 0 }; let stab = 0, hap = 0;
  for (const src of [ORIGINS[c.origin], PASTS[c.rulerPast], TRADITIONS[c.tradition]]) { if (!src) continue; for (const [k, v] of Object.entries(src.res || {})) res[k] += v; for (const [k, v] of Object.entries(src.pop || {})) pop[k] += v; stab += src.stab || 0; hap += src.hap || 0; }
  return { res, pop, stab, hap };
}
// Etapa 98: a TRADIÇÃO do povo tem efeito permanente na CULTURA (festivais, obras de arte, monumentos). Funções puras: o motor de cultura só consulta.
const TRADITION_CULTURE = {
  hospitalidade: { festAll: 1.25, text: 'os festivais rendem 25% mais (o povo recebe bem quem chega)' },
  ancestrais: { monument: 6, festTypes: { religioso: 1.5, colheita: 1.5, fundacao: 1.5 }, text: 'cada monumento rende 6 de prestígio cultural (em vez de 4) e os festivais religiosos, da colheita e de fundação rendem 50% mais' },
  engenho: { art: 1.25, text: 'as obras de arte rendem 25% mais prestígio cultural' },
  bravura: { festTypes: { militar: 1.5, vitoria: 1.5 }, text: 'os festivais militares e de vitória rendem 50% mais' },
};
const festMult = (trad, type) => { const c = TRADITION_CULTURE[trad]; if (!c) return 1; return (c.festAll || 1) * ((c.festTypes && c.festTypes[type]) || 1); };
const monumentPrestige = (trad) => (TRADITION_CULTURE[trad] && TRADITION_CULTURE[trad].monument) || 4;
const artMult = (trad) => (TRADITION_CULTURE[trad] && TRADITION_CULTURE[trad].art) || 1;
const traditionInfo = (trad) => (TRADITIONS[trad] && TRADITION_CULTURE[trad]) ? { key: trad, name: TRADITIONS[trad].name, culture: TRADITION_CULTURE[trad].text } : null;
module.exports = { TRADITION_CULTURE, festMult, monumentPrestige, artMult, traditionInfo, ORIGINS, PASTS, TRADITIONS, PRINCIPLES, ORIGIN_KEYS, validate, startDeltas };
