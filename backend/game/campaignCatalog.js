// game/campaignCatalog.js — Etapa 34: ritmo de campanha, vitoria e derrota
// Metricas (calculadas por campaignEngine.metrics): pop, gold, food, happiness, stability, popularity, cities, territories,
// landShare (% das terras do mundo), techs, techTotal, knowledge, religionShare, armySize, tradeRoutes, rulers, crisesSurvived,
// milestonesDone, years, wars

const DIFFICULTIES = {
  tranquilo: { label: 'Tranquilo', icon: '🌱', desc: 'Crises mais raras e fracas, renda +10%. Pontuação final ×0,7.', crisisMult: 0.6, incomeMult: 1.1, scoreMult: 0.7 },
  normal: { label: 'Normal', icon: '⚖️', desc: 'O equilíbrio padrão. Pontuação ×1.', crisisMult: 1, incomeMult: 1, scoreMult: 1 },
  dificil: { label: 'Difícil', icon: '🔥', desc: 'Crises mais frequentes e fortes, renda −5%. Pontuação ×1,3.', crisisMult: 1.4, incomeMult: 0.95, scoreMult: 1.3 },
  brutal: { label: 'Brutal', icon: '💀', desc: 'Crises implacáveis, renda −10%. Pontuação ×1,7.', crisisMult: 1.9, incomeMult: 0.9, scoreMult: 1.7 },
};

// Eras: o tempo muda o jogo. crisisLevel cresce; cada era tem marcos proprios e uma recompensa de entrada.
const ERAS = [
  { n: 1, fromYear: 0, name: 'Era da Fundação', icon: '🏕️', crisisLevel: 1, desc: 'Um reino jovem: foque em comida, abrigo e uma economia que se sustente.', perk: { gold: 300, label: '💰 300' } },
  { n: 2, fromYear: 36, name: 'Era da Expansão', icon: '🗺️', crisisLevel: 2, desc: 'As fronteiras se abrem. Cidades, rotas e territórios decidem quem cresce.', perk: { gold: 800, knowledge: 40, label: '💰 800 e 📚 40' } },
  { n: 3, fromYear: 100, name: 'Era das Potências', icon: '🏰', crisisLevel: 3, desc: 'Reinos rivais se fortalecem. Diplomacia, fé e exércitos pesam.', perk: { gold: 1500, knowledge: 80, label: '💰 1.500 e 📚 80' } },
  { n: 4, fromYear: 182, name: 'Era das Grandes Crises', icon: '🌪️', crisisLevel: 4, desc: 'Pragas, coalizões e colapsos testam tudo o que você construiu.', perk: { gold: 2500, knowledge: 120, label: '💰 2.500 e 📚 120' } },
  { n: 5, fromYear: 297, name: 'Era da Hegemonia', icon: '👑', crisisLevel: 5, desc: 'Só os maiores reinos sobram. É hora de decidir seu caminho até a vitória.', perk: { gold: 4000, knowledge: 160, label: '💰 4.000 e 📚 160' } },
  { n: 6, fromYear: 411, name: 'Era do Legado', icon: '🗿', crisisLevel: 6, desc: 'A história lembrará seu reino. Consolide o legado antes que o tempo o cobre.', perk: { gold: 6000, knowledge: 220, label: '💰 6.000 e 📚 220' } },
];

// Marcos de era: a "direcao" do jogo. Cada um: [rotulo, metrica, alvo]
const MILESTONES = {
  1: [['Chegar a 1.500 habitantes', 'pop', 1500], ['Ter 15 construções', 'buildings', 15], ['Fundar uma cidade (2 assentamentos)', 'cities', 2], ['Descobrir 3 tecnologias', 'techs', 3]],
  2: [['Erguer uma Grande Obra', 'projectsBuilt', 1], ['Chegar a 4.000 habitantes', 'pop', 4000], ['Dominar 8 territórios', 'territories', 8], ['Ter 3 assentamentos', 'cities', 3], ['Descobrir 15 tecnologias', 'techs', 15], ['Estabelecer uma rota comercial', 'tradeRoutes', 1]],
  3: [['Chegar a 8.000 habitantes', 'pop', 8000], ['Ter 5 assentamentos', 'cities', 5], ['Descobrir 35 tecnologias', 'techs', 35], ['Religião de Estado com 50% dos fiéis', 'religionShare', 50], ['Manter 100 soldados', 'armySize', 100]],
  4: [['Erguer 4 Grandes Obras', 'projectsBuilt', 4], ['Sobreviver a 3 crises', 'crisesSurvived', 3], ['Estabilidade 65 ou mais', 'stability', 65], ['Chegar a 12.000 habitantes', 'pop', 12000], ['Dominar 15 territórios', 'territories', 15], ['Ter 1 Metrópole', 'metropolises', 1]],
  5: [['Dominar 25 territórios', 'territories', 25], ['Descobrir 70 tecnologias', 'techs', 70], ['Felicidade 70 ou mais', 'happiness', 70], ['Sobreviver a 5 crises', 'crisesSurvived', 5]],
  6: [['Erguer 9 Grandes Obras', 'projectsBuilt', 9], ['Ser governado por 5 governantes (dinastia)', 'rulers', 5], ['Descobrir 100 tecnologias', 'techs', 100], ['Chegar a 20.000 habitantes', 'pop', 20000], ['Sobreviver a 8 crises', 'crisesSurvived', 8], ['Ter 3 Metrópoles', 'metropolises', 3]],
};

// Caminhos de vitoria: todos os requisitos juntos por holdDays seguidos
const VICTORIES = {
  conquista: { name: 'Conquista', icon: '⚔️', desc: 'Domine boa parte do mundo conhecido.', holdDays: 60,
    reqs: [['Chegar ao ano 137 de reinado', 'years', 137], ['Controlar 40 regiões', 'territories', 40], ['Ter 8 assentamentos', 'cities', 8], ['Manter 300 soldados', 'armySize', 300]] },
  prosperidade: { name: 'Prosperidade', icon: '💰', desc: 'Um povo numeroso, feliz e rico.', holdDays: 120,
    reqs: [['Chegar ao ano 205 de reinado', 'years', 205], ['Chegar a 150.000 habitantes', 'pop', 150000], ['Felicidade 80', 'happiness', 80], ['Estabilidade 72', 'stability', 72], ['Ter 8.000 de ouro em caixa', 'gold', 8000], ['Erguer 6 Grandes Obras', 'projectsBuilt', 6]] },
  fe: { name: 'Hegemonia da Fé', icon: '⛪', desc: 'Uma única fé unifica o reino.', holdDays: 120,
    reqs: [['Chegar ao ano 205 de reinado', 'years', 205], ['85% dos fiéis na religião de Estado', 'religionShare', 85], ['Estabilidade 70', 'stability', 70], ['Chegar a 30.000 habitantes', 'pop', 30000], ['Erguer 4 Grandes Obras', 'projectsBuilt', 4]] },
  conhecimento: { name: 'Era do Conhecimento', icon: '📚', desc: 'Domine as artes e as ciências.', holdDays: 90,
    reqs: [['Chegar ao ano 251 de reinado', 'years', 251], ['Descobrir todas as 137 tecnologias', 'techs', 137], ['Ter 800 de conhecimento acumulado', 'knowledge', 800], ['Estabilidade 65', 'stability', 65], ['Erguer 7 Grandes Obras', 'projectsBuilt', 7]] },
  legado: { name: 'Legado Eterno', icon: '🗿', desc: 'Sobreviva por gerações e conclua a maior parte dos marcos.', holdDays: 30,
    reqs: [['Chegar à Era do Legado (ano 411+)', 'years', 411], ['Concluir 18 marcos de era', 'milestonesDone', 18], ['Erguer 8 Grandes Obras', 'projectsBuilt', 8], ['Sobreviver a 8 crises', 'crisesSurvived', 8]] },
};

// Etapa 93: caminho de vitória das cidades (a Prosperidade NÃO foi alterada: exigir Metrópoles nela poderia torná-la inalcançável)
VICTORIES.metropoles = { name: 'Rede de Metrópoles', icon: '🏙️', desc: 'Três metrópoles prósperas e leais sustentam o reino.', holdDays: 90,
  reqs: [['Chegar ao ano 120 de reinado', 'years', 120], ['Ter 3 Metrópoles', 'metropolises', 3], ['Lealdade média das cidades 60', 'cityLoyalty', 60], ['Ter 5 assentamentos', 'cities', 5], ['Felicidade 65', 'happiness', 65], ['Estabilidade 65', 'stability', 65]] };

// Derrotas: perigo sustentado por holdDays (a capital perdida e imediata)
const DEFEATS = {
  colapso: { name: 'Colapso do Reino', icon: '🔥', desc: 'Anarquia: ninguém mais obedece.', holdDays: 60,
    reqs: [['Estabilidade 8 ou menos', 'stability', 8, 'lte'], ['Felicidade 12 ou menos', 'happiness', 12, 'lte']] },
  extincao: { name: 'Extinção', icon: '☠️', desc: 'O povo desapareceu.', holdDays: 30,
    reqs: [['População em menos de 15% do pico', 'popPeakPct', 15, 'lte'], ['Menos de 120 habitantes', 'pop', 120, 'lte']] },
  conquistado: { name: 'Capital Tomada', icon: '🏴', desc: 'Um inimigo tomou sua capital.', holdDays: 0, immediate: true,
    reqs: [['Capital sob domínio estrangeiro', 'capitalLost', 1]] },
};

// Crises: aviso -> ativa -> encerrada. effects(sev) = efeitos DIARIOS enquanto ativa; onStart(sev) = dano imediato.
const CRISES = {
  desastre: { name: 'Desastre Natural', icon: '🌋', minEra: 1, warn: [10, 25], dur: [20, 45], desc: 'Terremotos, enchentes e tempestades ameaçam as cidades.',
    effects: (s) => ({ happiness: -1.0 * s, stability: -0.3 * s }), onStart: (s) => ({ popPct: -2.5 * s, goldStockPct: -10 * s }) },
  fome: { name: 'Grande Fome', icon: '🌾', minEra: 1, warn: [20, 40], dur: [50, 100], desc: 'As colheitas falham em toda a região.',
    effects: (s) => ({ foodPct: -20 * s, foodStockPct: -2.5 * s, happiness: -1.0 * s, stability: -0.3 * s }) },
  peste: { name: 'Peste Mundial', icon: '☣️', minEra: 1, warn: [15, 35], dur: [40, 90], desc: 'Uma doença cruza as fronteiras.',
    effects: (s) => ({ happiness: -2.0 * s, stability: -0.6 * s, popPctDay: -0.03 * s }) },
  depressao: { name: 'Depressão Econômica', icon: '📉', minEra: 2, warn: [20, 45], dur: [60, 120], desc: 'O comércio encolhe e o ouro some.',
    effects: (s) => ({ goldPct: -12 * s, goldStockPct: -0.8 * s, stability: -0.8 * s, happiness: -0.5 * s }) },
  horda: { name: 'Horda Bárbara', icon: '🪓', minEra: 2, warn: [15, 30], dur: [25, 60], desc: 'Bandos armados atacam as fronteiras.',
    effects: (s, ctx) => { const f = ctx.armySize >= 60 * s ? 0.35 : 1; return { goldStockPct: -1.5 * s * f, popPctDay: -0.02 * s * f, happiness: -1.0 * s * f, stability: -0.5 * s * f }; } },
  coalizao: { name: 'Coalizão de Reinos', icon: '🤝', minEra: 3, warn: [20, 40], dur: [50, 100], desc: 'Os rivais se unem contra o mais forte.',
    effects: (s) => ({ aiTrust: -1.0 * s, stability: -0.8 * s, goldPct: -4 * s }) },
  revolta: { name: 'Revolta Geral', icon: '✊', minEra: 3, warn: [10, 25], dur: [25, 55], desc: 'O povo se levanta nas cidades.',
    effects: (s) => ({ stability: -2.2 * s, happiness: -1.2 * s, goldStockPct: -0.5 * s }) },
  heresia: { name: 'Cisma Religioso', icon: '🕯️', minEra: 3, warn: [15, 35], dur: [40, 90], desc: 'Uma heresia divide os fiéis.',
    effects: (s) => ({ stability: -1.2 * s, happiness: -0.8 * s, tension: 0.5 * s }) },
  arcana: { name: 'Tempestade Arcana', icon: '🌀', minEra: 4, warn: [10, 25], dur: [30, 70], desc: 'A magia fica instável em todo o mundo.',
    effects: (s) => ({ mana: -6 * s, happiness: -0.6 * s, stability: -0.5 * s, popPctDay: -0.008 * s }) },
  colapso_comercial: { name: 'Colapso Comercial', icon: '🚢', minEra: 4, warn: [15, 30], dur: [50, 100], desc: 'As rotas de comércio se rompem.',
    effects: (s) => ({ goldPct: -10 * s, goldStockPct: -0.6 * s, stability: -0.5 * s }) },
  // Etapa 78 — ameaças PRÓPRIAS das eras 4 e 5 (a era 5, "Era da Magia", não tinha nenhuma; a 4 tinha duas)
  imperio: { name: 'Ascensão de um Império', icon: '🦅', minEra: 4, warn: [20, 40], dur: [60, 120], desc: 'Um reino vizinho cresce depressa e ameaça engolir os demais.',
    effects: (s, ctx) => { const f = ctx.armySize >= 80 * s ? 0.5 : 1; return { aiTrust: -0.8 * s * f, stability: -0.6 * s * f, goldPct: -5 * s * f }; } },
  invasao: { name: 'Invasão Planar', icon: '🕳️', minEra: 6, /* escala ANTIGA de 6 eras: ERA_MAP a converte para a era 5 atual */ warn: [10, 20], dur: [40, 90], desc: 'Criaturas de outros planos rasgam o véu e atacam as fronteiras.',
    effects: (s, ctx) => { const f = ctx.armySize >= 100 * s ? 0.35 : 1; return { mana: -4 * s * f, popPctDay: -0.03 * s * f, happiness: -1.0 * s * f, stability: -0.7 * s * f, goldStockPct: -1.0 * s * f }; } },
  ocaso: { name: 'Ocaso da Magia', icon: '🌑', minEra: 6, /* idem: 6 → era 5 atual */ warn: [20, 40], dur: [50, 110], desc: 'A magia que sustentava o reino se esvai: rituais falham e a fé vacila.',
    effects: (s) => ({ mana: -10 * s, tension: 2 * s, happiness: -0.8 * s, goldPct: -6 * s, stability: -0.6 * s }) },
};

// Respostas: opcoes com custo (escala com a era e a severidade), chance e efeito. sev/dur mudam a crise.
const RESPONSES = {
  prep: [ // fase de aviso
    { key: 'preparar', label: 'Preparar o reino', costBase: 150, chance: 72, good: { sev: -1, text: 'Os preparativos reduziram a força da crise.' }, bad: { text: 'Os preparativos foram insuficientes.' } },
    { key: 'ignorar', label: 'Ignorar o aviso', costBase: 0, chance: 100, good: { text: 'Você decidiu não agir.' } },
  ],
  resp: [ // fase ativa
    { key: 'conter', label: 'Conter os danos', costBase: 200, chance: 66, good: { dur: -0.35, text: 'A resposta firme encurtou a crise.' }, bad: { dur: 0.15, text: 'A resposta falhou e a crise se arrastou.' } },
    { key: 'amparar', label: 'Amparar o povo', costBase: 120, chance: 85, good: { happiness: 4, stability: 2, text: 'O povo se sentiu amparado.' }, bad: { happiness: 1, text: 'A ajuda mal chegou.' } },
    { key: 'esperar', label: 'Resistir sem gastar', costBase: 0, chance: 100, good: { text: 'Você decidiu resistir.' } },
  ],
};

module.exports = { DIFFICULTIES, ERAS, MILESTONES, VICTORIES, DEFEATS, CRISES, RESPONSES };

// Grandes Obras: projetos de era. Ralo de ouro, direcao e alavanca permanente de estabilidade/felicidade/renda.
// effects: stability/happiness (pontos), goldPct/foodPct (%), knowledge (instantaneo), prestige (instantaneo)
const PROJECTS = {
  muralhas: { era: 1, name: 'Muralhas da Capital', icon: '🧱', cost: { gold: 4000, stone: 600 }, effects: { stability: 4, prestige: 40 }, desc: 'Muralhas imponentes: o povo se sente seguro.' },
  celeiro_real: { era: 1, name: 'Celeiro Real', icon: '🌾', cost: { gold: 3500, wood: 500 }, effects: { foodPct: 5, happiness: 1, prestige: 30 }, desc: 'Reservas que suavizam as más colheitas.' },
  grande_biblioteca: { era: 2, name: 'Grande Biblioteca', icon: '📚', cost: { gold: 7000 }, effects: { happiness: 3, knowledge: 150, prestige: 60 }, desc: 'O saber do mundo reunido sob o seu teto.' },
  porto_real: { era: 2, name: 'Porto Real', icon: '⚓', cost: { gold: 8000, wood: 800 }, effects: { goldPct: 5, prestige: 60 }, desc: 'Comércio fluindo pelo cais do reino.' },
  palacio_justica: { era: 3, name: 'Palácio da Justiça', icon: '⚖️', cost: { gold: 10000 }, effects: { stability: 5, prestige: 90 }, desc: 'Leis claras e juízes respeitados.' },
  catedral: { era: 3, name: 'Catedral do Reino', icon: '⛪', cost: { gold: 9000, stone: 800 }, effects: { happiness: 4, stability: 2, prestige: 80 }, desc: 'A fé unifica e consola.' },
  academia_imperial: { era: 4, name: 'Academia Imperial', icon: '🎓', cost: { gold: 12000 }, effects: { knowledge: 300, goldPct: 3, prestige: 120 }, desc: 'Formando os melhores talentos do mundo.' },
  aquedutos: { era: 4, name: 'Sistema de Aquedutos', icon: '💧', cost: { gold: 11000, stone: 1000 }, effects: { foodPct: 6, happiness: 2, prestige: 100 }, desc: 'Água limpa e campos irrigados em todo o reino.' },
  fortaleza_eterna: { era: 5, name: 'Fortaleza Eterna', icon: '🏯', cost: { gold: 13000, stone: 1500 }, effects: { stability: 5, prestige: 160 }, desc: 'Um símbolo de poder inabalável.' },
  mercado_universal: { era: 5, name: 'Mercado Universal', icon: '🏛️', cost: { gold: 13000 }, effects: { goldPct: 8, prestige: 150 }, desc: 'Mercadores de todos os reinos negociam aqui.' },
  monumento_legado: { era: 6, name: 'Monumento ao Legado', icon: '🗿', cost: { gold: 14000, marble: 500 }, effects: { stability: 3, happiness: 3, prestige: 300 }, desc: 'A sua dinastia, esculpida para a eternidade.' },
  observatorio_eterno: { era: 6, name: 'Observatório Eterno', icon: '🔭', cost: { gold: 14000 }, effects: { knowledge: 400, happiness: 2, prestige: 250 }, desc: 'Os céus e o futuro ao alcance das lunetas.' },
};
module.exports.PROJECTS = PROJECTS;

// ======================================================================
// Etapa 46 — ANO DE 400 DIAS e 5 ERAS (as 4 normais + a Era da Magia).
// O catálogo foi escrito em "anos de 80 dias". Em vez de reescrever cada número, convertemos aqui: o RITMO EM DIAS fica o mesmo (a Era 2 continua
// começando no mesmo dia), só que contado em anos de 400 dias. Hegemonia foi fundida às Grandes Crises e o Legado virou a Era da Magia.
// ======================================================================
(function () {
  const M = module.exports; const Yn = (n) => Math.max(1, Math.round(n * 80 / 400)); const ERA_MAP = { 1: 1, 2: 2, 3: 3, 4: 4, 5: 4, 6: 5 };
  const old = M.ERAS.slice(); M.ERAS.length = 0;
  M.ERAS.push({ ...old[0], fromYear: 0 }, { ...old[1], fromYear: Yn(36) }, { ...old[2], fromYear: Yn(100) },
    { ...old[3], n: 4, fromYear: Yn(182), crisisLevel: 5, desc: 'Pragas, coalizões e colapsos testam tudo o que você construiu, e só os maiores reinos sobram. É hora de decidir o caminho até a vitória.', perk: { gold: 3200, knowledge: 150, label: '💰 3.200 e 🔬 150' } },
    { n: 5, fromYear: Yn(411), name: 'Era da Magia', icon: '🔮', crisisLevel: 6, magic: true, desc: 'A magia transborda no mundo: a mana rende +50%, os cristais +30% e o saber +10%. Consolide o seu legado enquanto os feitiços estão no auge.', perk: { gold: 6000, knowledge: 220, label: '💰 6.000 e 🔬 220' } });
  M.MILESTONES[4] = [...M.MILESTONES[4], ...(M.MILESTONES[5] || [])]; M.MILESTONES[5] = M.MILESTONES[6]; delete M.MILESTONES[6];
  for (const c of Object.values(M.CRISES)) c.minEra = ERA_MAP[c.minEra] || c.minEra;
  for (const p of Object.values(M.PROJECTS)) p.era = ERA_MAP[p.era] || p.era;
  for (const v of Object.values(M.VICTORIES)) for (const r of v.reqs) if (r[1] === 'years') { r[2] = Yn(r[2]); r[0] = /Legado/.test(r[0]) ? `Chegar à Era da Magia (ano ${r[2]}+)` : `Chegar ao ano ${r[2]} de reinado`; }
  M.MAGIC_ERA_BONUS = { manaPct: 50, crystalsPct: 30, knowledgePct: 10 };
})();

// Etapa 49 — MARAVILHAS: de 12 para 20 Grandes Obras, cada uma com combinação própria de efeito (e visível no panorama da capital).
(function () {
  const P = module.exports.PROJECTS;
  Object.assign(P, {
    farol_navegantes: { era: 2, name: 'Farol dos Navegantes', icon: '🗼', cost: { gold: 4500, stone: 500, wood: 300 }, effects: { goldPct: 3, prestige: 25, stability: 2 }, desc: 'Um farol que guia navios de todo o mundo até o seu porto: o comércio agradece.' },
    jardins_suspensos: { era: 2, name: 'Jardins Suspensos', icon: '🌿', cost: { gold: 5000, stone: 400, wood: 500 }, effects: { foodPct: 4, happiness: 4 }, desc: 'Terraços floridos regados por engenhos de água: o povo come melhor e sorri mais.' },
    colosso: { era: 3, name: 'O Colosso do Reino', icon: '🗿', cost: { gold: 8000, stone: 1200, iron: 300 }, effects: { stability: 6, prestige: 60 }, desc: 'Uma estátua gigantesca, vista de longe, que faz inimigos pensarem duas vezes.' },
    universidade_magna: { era: 3, name: 'Universidade Magna', icon: '🎓', cost: { gold: 7500, stone: 700, wood: 500 }, effects: { knowledge: 6, goldPct: 2 }, desc: 'Mestres de todas as terras ensinam aqui, e o saber vira riqueza.' },
    anfiteatro_imperial: { era: 3, name: 'Anfiteatro Imperial', icon: '🏟️', cost: { gold: 9000, stone: 1000 }, effects: { happiness: 8, goldPct: 1 }, desc: 'Jogos, teatro e torneios para dezenas de milhares de pessoas.' },
    torre_arcana_mestra: { era: 4, name: 'Torre Arcana Mestra', icon: '🔮', cost: { gold: 12000, stone: 1500, crystals: 120 }, effects: { knowledge: 5, stability: 3, prestige: 40 }, desc: 'Uma torre onde os maiores magos do reino estudam e protegem as fronteiras.' },
    arco_triunfal: { era: 4, name: 'Arco do Triunfo', icon: '🏛️', cost: { gold: 10000, stone: 1400, marble: 100 }, effects: { prestige: 80, stability: 4, happiness: 3 }, desc: 'Um arco monumental por onde passam os exércitos vitoriosos.' },
    mausoleu_reis: { era: 5, name: 'Mausoléu dos Reis', icon: '⚱️', cost: { gold: 14000, stone: 2000, marble: 200 }, effects: { stability: 8, prestige: 100 }, desc: 'O repouso eterno da dinastia: a memória dos reis protege o trono.' },
  });
})();

// Etapa 49 — SANDBOX: sem derrota, crises raras e fracas, renda +20%, sem pontuação (a interface libera todas as abas)
module.exports.DIFFICULTIES.sandbox = { label: 'Sandbox', icon: '🏗️', desc: 'Sem derrota: construa à vontade. Crises raras e fracas, renda +20%, todas as abas liberadas. Sem pontuação final.', crisisMult: 0.3, incomeMult: 1.2, scoreMult: 0 };
