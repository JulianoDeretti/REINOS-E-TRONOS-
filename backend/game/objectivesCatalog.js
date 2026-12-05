// game/objectivesCatalog.js
// Sistema de objetivos ESCALAVEL. Em vez de escrever centenas de objetivos
// um por um, geramos a lista combinando "templates" (populacao, recursos,
// construcoes, territorio, personagens, tempo, governo...) com listas de
// metas (tiers). Isso produz mais de 500 objetivos concretos e, mais
// importante, permite adicionar categorias inteiras novas (ex: magia,
// tecnologia) no futuro só acrescentando um bloco, sem reescrever nada.
//
// Cada objetivo gerado tem o mesmo formato usado pelo resto do sistema:
//   { key, icon, title, desc, category, reward, progress(snapshot) }
// onde progress(snapshot) devolve { current, target }.

const Buildings = require('./buildingsCatalog');
const Governments = require('./governmentsCatalog');
const Military = require('./militaryUnitsCatalog');

const RESOURCE_META = {
  gold: { icon: '💰', label: 'Ouro' }, food: { icon: '🌾', label: 'Comida' },
  wood: { icon: '🌳', label: 'Madeira' }, stone: { icon: '🧱', label: 'Pedra' },
  iron: { icon: '⛏️', label: 'Ferro' }, crystals: { icon: '💎', label: 'Cristais' },
  coal: { icon: '⚫', label: 'Carvão' }, copper: { icon: '🟤', label: 'Cobre' },
  silver: { icon: '🥈', label: 'Prata' }, marble: { icon: '⬜', label: 'Mármore' },
  mana: { icon: '🔮', label: 'Mana' },
};

const TERRAIN_LABELS = {
  floresta: 'Floresta', montanha: 'Montanha', planicie: 'Planície', deserto: 'Deserto',
  pantano: 'Pântano', tundra: 'Tundra', selva: 'Selva', costa: 'Costa', vale: 'Vale',
  colina: 'Colina', vulcanica: 'Vulcânica', congelada: 'Congelada', magico: 'Mágica',
  ruinas: 'Ruínas', antigas: 'Terras Antigas', savana: 'Savana', recife: 'Recife',
};

const CATEGORY_LABELS = {
  fundacao: 'Fundação', populacao: 'População', construcao: 'Construção', economia: 'Economia',
  territorio: 'Território', sociedade: 'População e Sociedade', personagens: 'Personagens',
  tempo: 'Tempo', eventos: 'Eventos', governo: 'Governo', exploracao: 'Exploração',
  exercito: 'Exército', cidades: 'Cidades e Assentamentos', politica: 'Política', tecnologia: 'Tecnologia', exploracao_mundo: 'Exploração', comercio_intl: 'Comércio Internacional', diplomacia: 'Diplomacia', guerra: 'Guerra', cultura: 'Religião e Cultura', seguranca: 'Segurança e Justiça', gestao: 'Gestão do Reino', magia: 'Magia e Arcano', dinastia: 'Dinastias e Famílias', fe: 'Fé e Religiões', infra: 'Infraestrutura e Transporte',
};

const objectives = [];
function add(obj) { objectives.push(obj); }

// ------------------------------------------------------------------
// FUNDAÇÃO
// ------------------------------------------------------------------
add({ key: 'f_found', icon: '👑', title: 'Fundar o Reino', desc: 'Dê início à sua civilização.', category: 'fundacao',
  reward: { gold: 0 }, progress: () => ({ current: 1, target: 1 }) });
add({ key: 'f_flag', icon: '🏳️', title: 'Criar uma Bandeira', desc: 'Escolha o símbolo do seu povo.', category: 'fundacao',
  reward: { gold: 0 }, progress: () => ({ current: 1, target: 1 }) });
add({ key: 'f_government', icon: '🏛️', title: 'Escolher um Governo', desc: 'Defina como seu reino será governado.', category: 'fundacao',
  reward: { gold: 0 }, progress: () => ({ current: 1, target: 1 }) });
add({ key: 'f_first_territory', icon: '🗺️', title: 'Primeira Região', desc: 'Seu reino nasce com um território inicial.', category: 'fundacao',
  reward: { gold: 0 }, progress: s => ({ current: Math.min(1, s.territoriesCount), target: 1 }) });

// ------------------------------------------------------------------
// POPULAÇÃO
// ------------------------------------------------------------------
const POP_TIERS = [200, 500, 1000, 1500, 2000, 3000, 5000, 10000, 25000, 50000, 100000, 500000, 1000000];
POP_TIERS.forEach((tier, i) => {
  add({
    key: `pop_${tier}`, icon: '👥', title: `${tier.toLocaleString('pt-BR')} Habitantes`,
    desc: `Faça sua população crescer para ${tier.toLocaleString('pt-BR')}.`,
    category: 'populacao', reward: { gold: 50 * (i + 1) },
    progress: s => ({ current: s.population, target: tier }),
  });
});

// ------------------------------------------------------------------
// RECURSOS / ECONOMIA
// ------------------------------------------------------------------
const RESOURCE_TIERS = [500, 1000, 2500, 5000, 10000, 25000, 50000, 100000];
Object.entries(RESOURCE_META).forEach(([key, meta]) => {
  RESOURCE_TIERS.forEach((tier, i) => {
    add({
      key: `res_${key}_${tier}`, icon: meta.icon, title: `${tier.toLocaleString('pt-BR')} de ${meta.label}`,
      desc: `Acumule ${tier.toLocaleString('pt-BR')} de ${meta.label.toLowerCase()} em estoque.`,
      category: 'economia', reward: { gold: 20 * (i + 1) },
      progress: s => ({ current: s.resources[key] || 0, target: tier }),
    });
  });
});

// ------------------------------------------------------------------
// CONSTRUÇÃO — quantidade de cada construção
// ------------------------------------------------------------------
const BUILD_COUNT_TIERS = [1, 3, 5, 10, 20, 50];
Buildings.BUILDINGS.forEach((def) => {
  if (def.expansion && def.tier < 4) return; // expansão autoral: objetivos só para as construções de tier 4–5 (as marcantes)
  BUILD_COUNT_TIERS.forEach((tier, i) => {
    add({
      key: `build_count_${def.key}_${tier}`, icon: def.icon,
      title: tier === 1 ? `Primeira ${def.name}` : `${tier} ${def.name}${tier > 1 ? 's' : ''}`,
      desc: tier === 1 ? `Construa sua primeira ${def.name.toLowerCase()}.` : `Construa ${tier} unidades de ${def.name.toLowerCase()}.`,
      category: 'construcao', reward: { gold: 15 * (i + 1) },
      progress: s => ({ current: s.buildingCounts[def.key] || 0, target: tier }),
    });
  });
});

// ------------------------------------------------------------------
// CONSTRUÇÃO — nível das construções
// ------------------------------------------------------------------
Buildings.BUILDINGS.forEach((def) => {
  if (def.expansion && def.tier < 4) return; // expansão autoral: objetivos só para as construções de tier 4–5 (as marcantes)
  for (let lvl = 2; lvl <= (def.baseMaxLevel || def.maxLevel); lvl++) { // objetivos só até o limite antigo (os níveis novos ganham eventos, não conquistas em massa)
    add({
      key: `build_level_${def.key}_${lvl}`, icon: def.icon,
      title: `${def.name} Nível ${lvl}`,
      desc: `Evolua uma ${def.name.toLowerCase()} até o nível ${lvl}.`,
      category: 'construcao', reward: { gold: 25 * lvl },
      progress: s => ({ current: s.buildingLevels[def.key] || 0, target: lvl }),
    });
  }
});

// ------------------------------------------------------------------
// TERRITÓRIO
// ------------------------------------------------------------------
const TERRITORY_TIERS = [1, 5, 10, 25, 50, 100];
TERRITORY_TIERS.forEach((tier, i) => {
  add({
    key: `territory_count_${tier}`, icon: '🗺️',
    title: tier === 1 ? 'Primeira Reivindicação' : `${tier} Territórios`,
    desc: tier === 1 ? 'Reivindique sua primeira região além da capital.' : `Controle ${tier} territórios.`,
    category: 'territorio', reward: { gold: 40 * (i + 1) },
    progress: s => ({ current: s.territoriesCount, target: tier }),
  });
});
Object.entries(TERRAIN_LABELS).forEach(([key, label]) => {
  add({
    key: `territory_terrain_${key}`, icon: '🧭', title: `Domínio: ${label}`,
    desc: `Controle uma região do tipo ${label.toLowerCase()}.`,
    category: 'territorio', reward: { gold: 60 },
    progress: s => ({ current: s.terrainsControlled.includes(key) ? 1 : 0, target: 1 }),
  });
});

// ------------------------------------------------------------------
// POPULAÇÃO E SOCIEDADE
// ------------------------------------------------------------------
const JOB_TIERS = [10, 25, 50, 100, 250, 500, 1000];
JOB_TIERS.forEach((tier, i) => {
  add({
    key: `jobs_${tier}`, icon: '👷', title: `${tier} Trabalhadores Empregados`,
    desc: `Tenha ${tier} habitantes trabalhando em suas construções.`,
    category: 'sociedade', reward: { gold: 25 * (i + 1) },
    progress: s => ({ current: s.totalWorkersAssigned, target: tier }),
  });
});
const PERCENT_TIERS = [50, 60, 70, 80, 90, 100];
PERCENT_TIERS.forEach((tier, i) => {
  add({
    key: `happiness_${tier}`, icon: '😊', title: `Felicidade ${tier}%`,
    desc: `Alcance ${tier}% de felicidade no reino.`, category: 'sociedade',
    reward: { gold: 20 * (i + 1) }, progress: s => ({ current: s.happiness, target: tier }),
  });
  add({
    key: `stability_${tier}`, icon: '🛡️', title: `Estabilidade ${tier}%`,
    desc: `Alcance ${tier}% de estabilidade no reino.`, category: 'sociedade',
    reward: { gold: 20 * (i + 1) }, progress: s => ({ current: s.stability, target: tier }),
  });
});

// ------------------------------------------------------------------
// PERSONAGENS
// ------------------------------------------------------------------
const CHAR_TIERS = [3, 5, 10, 15, 20, 25];
CHAR_TIERS.forEach((tier, i) => {
  add({
    key: `characters_${tier}`, icon: '👥', title: `${tier} Personagens no Reino`,
    desc: `Tenha ${tier} personagens importantes servindo o reino.`,
    category: 'personagens', reward: { gold: 30 * (i + 1) },
    progress: s => ({ current: s.charactersCount, target: tier }),
  });
});

// ------------------------------------------------------------------
// TEMPO
// ------------------------------------------------------------------
const YEAR_TIERS = [1, 5, 10, 25, 50, 100];
YEAR_TIERS.forEach((years, i) => {
  add({
    key: `years_${years}`, icon: '📅', title: years === 1 ? 'Primeiro Ano' : `${years} Anos de Reinado`,
    desc: years === 1 ? 'Sobreviva ao primeiro ano completo do seu reino.' : `Complete ${years} anos de história.`,
    category: 'tempo', reward: { gold: 50 * (i + 1) },
    progress: s => ({ current: s.year, target: years }),
  });
});

// ------------------------------------------------------------------
// EVENTOS
// ------------------------------------------------------------------
const EVENT_TIERS = [1, 5, 10, 25];
EVENT_TIERS.forEach((tier, i) => {
  add({
    key: `events_resolved_${tier}`, icon: '📯', title: tier === 1 ? 'Primeira Decisão' : `${tier} Eventos Resolvidos`,
    desc: tier === 1 ? 'Tome sua primeira decisão diante de um evento do reino.' : `Resolva ${tier} eventos do reino.`,
    category: 'eventos', reward: { gold: 20 * (i + 1) },
    progress: s => ({ current: s.eventsResolvedCount, target: tier }),
  });
});

// ------------------------------------------------------------------
// GOVERNO
// ------------------------------------------------------------------
Governments.GOVERNMENTS.forEach((gov) => {
  add({
    key: `government_${gov.key}`, icon: gov.icon, title: `Governo: ${gov.name}`,
    desc: `Governe seu reino sob o sistema de ${gov.name}.`,
    category: 'governo', reward: { gold: 40 },
    progress: s => ({ current: s.government === gov.key ? 1 : 0, target: 1 }),
  });
});

// ------------------------------------------------------------------
// EXÉRCITO
// ------------------------------------------------------------------
const ARMY_TIERS = [10, 25, 50, 100, 250, 500, 1000];
ARMY_TIERS.forEach((tier, i) => {
  add({
    key: `army_${tier}`, icon: '⚔️', title: `Exército de ${tier}`,
    desc: `Recrute um exército de ${tier} unidades.`,
    category: 'exercito', reward: { gold: 30 * (i + 1) },
    progress: s => ({ current: s.armyTotal, target: tier }),
  });
});
Military.UNITS.forEach((u) => {
  add({
    key: `army_unit_${u.key}`, icon: u.icon, title: `Recrutar ${u.name}`,
    desc: `Tenha ao menos 1 unidade de ${u.name} em seu exército.`,
    category: 'exercito', reward: { gold: 25 },
    progress: s => ({ current: (s.armyByUnit && s.armyByUnit[u.key]) || 0, target: 1 }),
  });
});

// ------------------------------------------------------------------
// ASSENTAMENTOS E CIDADES
// ------------------------------------------------------------------
const SETTLEMENT_TIERS = [1, 2, 3, 5, 10];
SETTLEMENT_TIERS.forEach((tier, i) => {
  add({
    key: `settlements_${tier}`, icon: '🏘️', title: tier === 1 ? 'Sua Capital' : `${tier} Assentamentos`,
    desc: tier === 1 ? 'Todo reino começa com uma capital.' : `Funde ou possua ${tier} assentamentos.`,
    category: 'cidades', reward: { gold: 60 * (i + 1) },
    progress: s => ({ current: s.settlementsCount, target: tier }),
  });
});

// ------------------------------------------------------------------
// CONSTRUTORES
// ------------------------------------------------------------------
const BUILDER_TIERS = [30, 50, 100, 200, 400];
BUILDER_TIERS.forEach((tier, i) => {
  add({
    key: `builders_${tier}`, icon: '🔨', title: `Capacidade de ${tier} Construtores`,
    desc: `Expanda sua capacidade de construtores para ${tier}.`,
    category: 'construcao', reward: { gold: 25 * (i + 1) },
    progress: s => ({ current: s.buildersCapacity, target: tier }),
  });
});

// ------------------------------------------------------------------
// POLÍTICA (Etapa 9)
// ------------------------------------------------------------------
[1, 3, 6, 10, 20].forEach((n, i) => add({ key: `pol_laws_${n}`, icon: '📜', title: n === 1 ? 'Aprovar uma Lei' : `${n} Leis Alteradas`,
  desc: `Altere ${n} lei(s) do reino.`, category: 'politica', reward: { gold: 40 * (i + 1) }, progress: s => ({ current: s.lawsChanged, target: n }) }));
[60, 70, 80, 90].forEach((n, i) => add({ key: `pol_popularity_${n}`, icon: '❤️', title: `Popularidade ${n}%`,
  desc: `Alcance ${n}% de popularidade.`, category: 'politica', reward: { gold: 60 * (i + 1) }, progress: s => ({ current: s.popularity, target: n }) }));
[70, 80, 90].forEach((n, i) => add({ key: `pol_stability_${n}`, icon: '🛡️', title: `Estabilidade ${n}%`,
  desc: `Alcance ${n}% de estabilidade.`, category: 'politica', reward: { gold: 60 * (i + 1) }, progress: s => ({ current: s.stability, target: n }) }));
[60, 70, 80].forEach((n, i) => add({ key: `pol_reputation_${n}`, icon: '🎖️', title: `Reputação ${n}%`,
  desc: `Alcance ${n}% de reputação.`, category: 'politica', reward: { gold: 60 * (i + 1) }, progress: s => ({ current: s.reputation, target: n }) }));
[1, 3, 5, 10].forEach((n, i) => add({ key: `pol_reforms_${n}`, icon: '🗳️', title: n === 1 ? 'Primeira Reforma' : `${n} Reformas Concluídas`,
  desc: `Conclua ${n} reforma(s).`, category: 'politica', reward: { gold: 100 * (i + 1) }, progress: s => ({ current: s.reformsDone, target: n }) }));
[2, 4, 6, 8].forEach((n, i) => add({ key: `pol_groups_${n}`, icon: '🤝', title: `${n} Grupos Satisfeitos`,
  desc: `Mantenha ${n} grupos políticos com 60%+ de satisfação.`, category: 'politica', reward: { gold: 70 * (i + 1) }, progress: s => ({ current: s.groupsSatisfied, target: n }) }));
add({ key: 'pol_low_corruption', icon: '🕵️', title: 'Governo Limpo', desc: 'Reduza a corrupção a 10% ou menos.', category: 'politica', reward: { gold: 200 },
  progress: s => ({ current: s.corruption <= 10 ? 1 : 0, target: 1 }) });
add({ key: 'pol_council', icon: '🏛️', title: 'Governo com Conselho', desc: 'Governe com um parlamento ou conselho.', category: 'politica', reward: { gold: 100 },
  progress: s => ({ current: s.hasCouncil ? 1 : 0, target: 1 }) });
add({ key: 'pol_coup', icon: '🕵️', title: 'Sobrevivente', desc: 'Descubra uma conspiração de golpe.', category: 'politica', reward: { gold: 150 },
  progress: s => ({ current: s.coupsSurvived, target: 1 }) });
add({ key: 'pol_revolt', icon: '🕊️', title: 'Pacificador', desc: 'Negocie o fim de uma revolta.', category: 'politica', reward: { gold: 150 },
  progress: s => ({ current: s.revoltsSurvived, target: 1 }) });

// ------------------------------------------------------------------
// TECNOLOGIA (Etapa 10)
// ------------------------------------------------------------------
const TechCatalog = require('./techCatalog');
[1, 5, 10, 25, 50, 100].forEach((n, i) => add({ key: `tech_done_${n}`, icon: '🔬', title: n === 1 ? 'Primeira Tecnologia' : `${n} Tecnologias`, desc: `Pesquise ${n} tecnologia(s).`,
  category: 'tecnologia', reward: { gold: 50 * (i + 1) }, progress: s => ({ current: s.techsDone, target: n }) }));
TechCatalog.ERAS.slice(1).forEach((era, i) => add({ key: `tech_era_${era.key}`, icon: era.icon, title: `Alcançar a ${era.name}`, desc: `Evolua a civilização até a ${era.name}.`,
  category: 'tecnologia', reward: { gold: 120 * (i + 1) }, progress: s => ({ current: s.eraIndex, target: i + 1 }) }));
[100, 500, 2000, 10000].forEach((n, i) => add({ key: `tech_knowledge_${n}`, icon: '📚', title: `${n} de Conhecimento`, desc: `Acumule ${n} pontos de conhecimento.`,
  category: 'tecnologia', reward: { gold: 60 * (i + 1) }, progress: s => ({ current: s.knowledge, target: n }) }));
[1, 3, 6, 10].forEach((n, i) => add({ key: `tech_researchers_${n}`, icon: '🎓', title: n === 1 ? 'Primeiro Pesquisador' : `${n} Pesquisadores`, desc: `Tenha ${n} pesquisador(es) ativos.`,
  category: 'tecnologia', reward: { gold: 60 * (i + 1) }, progress: s => ({ current: s.researchersCount, target: n }) }));
[1, 3, 5].forEach((n, i) => add({ key: `tech_inventions_${n}`, icon: '💡', title: n === 1 ? 'Primeira Invenção' : `${n} Invenções`, desc: `Crie ${n} invenção(ões).`,
  category: 'tecnologia', reward: { gold: 80 * (i + 1) }, progress: s => ({ current: s.inventionsCount, target: n }) }));
[1, 3].forEach((n, i) => add({ key: `tech_patents_${n}`, icon: '📜', title: n === 1 ? 'Primeira Patente' : `${n} Patentes`, desc: `Patenteie ou licencie ${n} invenção(ões).`,
  category: 'tecnologia', reward: { gold: 100 * (i + 1) }, progress: s => ({ current: s.patentsCount, target: n }) }));
[1, 5, 15, 30].forEach((n, i) => add({ key: `tech_discoveries_${n}`, icon: '🌠', title: `${n} Descoberta(s)`, desc: `Registre ${n} descoberta(s) científicas.`,
  category: 'tecnologia', reward: { gold: 60 * (i + 1) }, progress: s => ({ current: s.discoveriesCount, target: n }) }));
add({ key: 'tech_lost', icon: '📜', title: 'Tecnologia Perdida', desc: 'Recupere uma tecnologia esquecida.', category: 'tecnologia', reward: { gold: 200 }, progress: s => ({ current: s.lostRecovered, target: 1 }) });
add({ key: 'tech_spy', icon: '🕵️', title: 'Espião Científico', desc: 'Roube uma tecnologia de outro reino.', category: 'tecnologia', reward: { gold: 200 }, progress: s => ({ current: s.spiesDone, target: 1 }) });
TechCatalog.CAT_KEYS.forEach((c) => add({ key: `tech_cat_${c}`, icon: TechCatalog.CATS[c].icon, title: `Especialista em ${TechCatalog.CATS[c].name}`, desc: `Pesquise 3 tecnologias de ${TechCatalog.CATS[c].name}.`,
  category: 'tecnologia', reward: { gold: 90 }, progress: s => ({ current: (s.techByCategory && s.techByCategory[c]) || 0, target: 3 }) }));

// ------------------------------------------------------------------
// EXPLORAÇÃO (Etapa 11)
// ------------------------------------------------------------------
[1, 3, 10, 25, 50].forEach((n, i) => add({ key: `exp_expeditions_${n}`, icon: '🧭', title: n === 1 ? 'Primeira Expedição' : `${n} Expedições`, desc: `Complete ${n} expedição(ões).`, category: 'exploracao_mundo', reward: { gold: 60 * (i + 1) }, progress: s => ({ current: s.expeditionsDone, target: n }) }));
[5, 15, 30, 50, 75].forEach((n, i) => add({ key: `exp_percent_${n}`, icon: '🗺️', title: `${n}% do Mundo Conhecido`, desc: `Conheça (nível 3+) ${n}% das terras do mundo.`, category: 'exploracao_mundo', reward: { gold: 80 * (i + 1) }, progress: s => ({ current: s.exploredLandPct, target: n }) }));
[1, 5, 15, 30].forEach((n, i) => add({ key: `exp_sites_${n}`, icon: '🏛️', title: n === 1 ? 'Primeira Estrutura Avistada' : `${n} Locais Descobertos`, desc: `Descubra ${n} locais misteriosos.`, category: 'exploracao_mundo', reward: { gold: 60 * (i + 1) }, progress: s => ({ current: s.sitesFound, target: n }) }));
[1, 5, 15, 30].forEach((n, i) => add({ key: `exp_investigated_${n}`, icon: '🔍', title: `${n} Locais Investigados`, desc: `Investigue ${n} local(is) com sucesso.`, category: 'exploracao_mundo', reward: { gold: 80 * (i + 1) }, progress: s => ({ current: s.sitesInvestigated, target: n }) }));
[1, 3, 8].forEach((n, i) => add({ key: `exp_maps_${n}`, icon: '🧭', title: n === 1 ? 'Primeiro Mapa' : `${n} Mapas`, desc: `Crie ${n} mapa(s).`, category: 'exploracao_mundo', reward: { gold: 60 * (i + 1) }, progress: s => ({ current: s.mapsMade, target: n }) }));
[1, 5, 15, 30].forEach((n, i) => add({ key: `exp_species_${n}`, icon: '🐉', title: `${n} Espécie(s) Catalogada(s)`, desc: `Descubra ${n} espécie(s) de fauna ou flora.`, category: 'exploracao_mundo', reward: { gold: 60 * (i + 1) }, progress: s => ({ current: s.speciesCount, target: n }) }));
[1, 3, 8].forEach((n, i) => add({ key: `exp_artifacts_${n}`, icon: '🏺', title: n === 1 ? 'Primeiro Artefato' : `${n} Artefatos`, desc: `Encontre ${n} artefato(s).`, category: 'exploracao_mundo', reward: { gold: 100 * (i + 1) }, progress: s => ({ current: s.artifactsCount, target: n }) }));
[1, 3, 6].forEach((n, i) => add({ key: `exp_rare_${n}`, icon: '💎', title: `${n} Recurso(s) Raro(s)`, desc: `Possua ${n} tipo(s) de recurso raro.`, category: 'exploracao_mundo', reward: { gold: 100 * (i + 1) }, progress: s => ({ current: s.rareTypes, target: n }) }));
[1, 3].forEach((n, i) => add({ key: `exp_projects_${n}`, icon: '🏰', title: n === 1 ? 'Primeira Maravilha' : `${n} Maravilhas`, desc: `Construa ${n} projeto(s) único(s).`, category: 'exploracao_mundo', reward: { gold: 200 * (i + 1) }, progress: s => ({ current: s.projectsCount, target: n }) }));
[1, 3, 10].forEach((n, i) => add({ key: `exp_deposits_${n}`, icon: '⛏️', title: `${n} Veio(s) Descoberto(s)`, desc: `Investigue ${n} depósito(s) ou mina(s).`, category: 'exploracao_mundo', reward: { gold: 80 * (i + 1) }, progress: s => ({ current: s.depositsFound, target: n }) }));
[1, 3, 8].forEach((n, i) => add({ key: `exp_ruins_${n}`, icon: '🗿', title: `${n} Ruína(s) Investigada(s)`, desc: `Investigue ${n} ruína(s), templo(s) ou civilização(ões).`, category: 'exploracao_mundo', reward: { gold: 100 * (i + 1) }, progress: s => ({ current: s.ruinsInvestigated, target: n }) }));
[1, 3, 8].forEach((n, i) => add({ key: `exp_missions_${n}`, icon: '📌', title: `${n} Missão(ões) de Exploração`, desc: `Cumpra ${n} missão(ões).`, category: 'exploracao_mundo', reward: { gold: 100 * (i + 1) }, progress: s => ({ current: s.explorationMissions, target: n }) }));
[5, 15, 40].forEach((n, i) => add({ key: `exp_fame_${n}`, icon: '⭐', title: `Explorador com ${n} de Fama`, desc: `Tenha um explorador com ${n} pontos de fama.`, category: 'exploracao_mundo', reward: { gold: 100 * (i + 1) }, progress: s => ({ current: s.maxExplorerFame, target: n }) }));
[10, 30, 80].forEach((n, i) => add({ key: `exp_prestige_${n}`, icon: '🏅', title: `Prestígio de Exploração ${n}`, desc: `Alcance ${n} de prestígio de exploração.`, category: 'exploracao_mundo', reward: { gold: 120 * (i + 1) }, progress: s => ({ current: s.explorationPrestige, target: n }) }));

// ------------------------------------------------------------------
// COMÉRCIO INTERNACIONAL (Etapa 12)
// ------------------------------------------------------------------
[1, 3, 10, 25].forEach((n, i) => add({ key: `trade_caravans_${n}`, icon: '🐫', title: n === 1 ? 'Primeira Caravana' : `${n} Caravanas Concluídas`, desc: `Complete ${n} viagem(ns) de caravana ou navio.`, category: 'comercio_intl', reward: { gold: 60 * (i + 1) }, progress: s => ({ current: s.caravansDone, target: n }) }));
[1, 3, 6].forEach((n, i) => add({ key: `trade_routes_${n}`, icon: '🧭', title: n === 1 ? 'Primeira Rota Comercial' : `${n} Rotas Estabelecidas`, desc: `Estabeleça ${n} rota(s) comercial(is) com outros reinos.`, category: 'comercio_intl', reward: { gold: 80 * (i + 1) }, progress: s => ({ current: s.routesEstablished, target: n }) }));
[1, 3, 6].forEach((n, i) => add({ key: `trade_contracts_${n}`, icon: '📜', title: n === 1 ? 'Primeiro Contrato' : `${n} Contratos Assinados`, desc: `Assine ${n} contrato(s) comercial(is).`, category: 'comercio_intl', reward: { gold: 100 * (i + 1) }, progress: s => ({ current: s.contractsSigned, target: n }) }));
[1, 3, 5].forEach((n, i) => add({ key: `trade_companies_${n}`, icon: '🏪', title: n === 1 ? 'Primeira Empresa' : `${n} Empresas Fundadas`, desc: `Funde ${n} empresa(s) comercial(is).`, category: 'comercio_intl', reward: { gold: 80 * (i + 1) }, progress: s => ({ current: s.companiesFounded, target: n }) }));
[500, 2000, 10000].forEach((n, i) => add({ key: `trade_volume_${n}`, icon: '📦', title: `${n} de Volume Comercial`, desc: `Movimente ${n} unidades de recursos no comércio internacional.`, category: 'comercio_intl', reward: { gold: 100 * (i + 1) }, progress: s => ({ current: s.tradeVolume, target: n }) }));
[1, 2, 3].forEach((n, i) => add({ key: `trade_active_routes_${n}`, icon: '🔗', title: `${n} Rota(s) Ativa(s) ao Mesmo Tempo`, desc: `Mantenha ${n} rota(s) comercial(is) ativas simultaneamente.`, category: 'comercio_intl', reward: { gold: 90 * (i + 1) }, progress: s => ({ current: s.activeRoutes, target: n }) }));
add({ key: 'trade_relation', icon: '🤝', title: 'Grande Parceiro Comercial', desc: 'Alcance 80+ de relação com um reino vizinho.', category: 'comercio_intl', reward: { gold: 150 }, progress: s => ({ current: s.aiRelationMax, target: 80 }) });
[10, 40].forEach((n, i) => add({ key: `trade_prestige_${n}`, icon: '🏅', title: `Prestígio Comercial ${n}`, desc: `Alcance ${n} de prestígio comercial.`, category: 'comercio_intl', reward: { gold: 100 * (i + 1) }, progress: s => ({ current: s.tradePrestige, target: n }) }));
[1, 3].forEach((n, i) => add({ key: `trade_merchants_${n}`, icon: '🎒', title: n === 1 ? 'Primeiro Mercador' : `${n} Mercadores`, desc: `Tenha ${n} mercador(es) a serviço do reino.`, category: 'comercio_intl', reward: { gold: 70 * (i + 1) }, progress: s => ({ current: s.merchantsCount, target: n }) }));

// ------------------------------------------------------------------
// DIPLOMACIA (Etapa 13)
// ------------------------------------------------------------------
[1, 3, 6, 10].forEach((n, i) => add({ key: `dip_treaties_${n}`, icon: '📜', title: n === 1 ? 'Primeiro Tratado' : `${n} Tratados Assinados`, desc: `Assine ${n} tratado(s) com outros reinos.`, category: 'diplomacia', reward: { gold: 70 * (i + 1) }, progress: s => ({ current: s.treatiesSigned, target: n }) }));
[1, 2, 3].forEach((n, i) => add({ key: `dip_alliances_${n}`, icon: '⚔️', title: n === 1 ? 'Primeira Aliança' : `${n} Alianças Ativas`, desc: `Mantenha ${n} aliança(s) ativa(s).`, category: 'diplomacia', reward: { gold: 150 * (i + 1) }, progress: s => ({ current: s.alliancesActive, target: n }) }));
[1, 3, 6].forEach((n, i) => add({ key: `dip_embassies_${n}`, icon: '🏛️', title: n === 1 ? 'Primeira Embaixada' : `${n} Embaixadas`, desc: `Estabeleça ${n} embaixada(s).`, category: 'diplomacia', reward: { gold: 80 * (i + 1) }, progress: s => ({ current: s.embassiesBuilt, target: n }) }));
[20, 50, 80].forEach((n, i) => add({ key: `dip_influence_${n}`, icon: '🌍', title: `Influência Diplomática ${n}`, desc: `Alcance ${n} de influência diplomática.`, category: 'diplomacia', reward: { gold: 100 * (i + 1) }, progress: s => ({ current: s.diplomacyInfluence, target: n }) }));
[10, 30, 60].forEach((n, i) => add({ key: `dip_prestige_${n}`, icon: '🏅', title: `Prestígio Diplomático ${n}`, desc: `Alcance ${n} de prestígio diplomático.`, category: 'diplomacia', reward: { gold: 100 * (i + 1) }, progress: s => ({ current: s.diplomacyPrestige, target: n }) }));
add({ key: 'dip_trust_max', icon: '🙂', title: 'Grande Amizade', desc: 'Alcance 90+ de confiança com um reino.', category: 'diplomacia', reward: { gold: 150 }, progress: s => ({ current: s.maxTrust, target: 90 }) });
add({ key: 'dip_peace', icon: '🕊️', title: 'Pacificador', desc: 'Encerre uma guerra com um tratado de paz.', category: 'diplomacia', reward: { gold: 150 }, progress: s => ({ current: s.warsEnded, target: 1 }) });
[1, 3].forEach((n, i) => add({ key: `dip_diplomats_${n}`, icon: '🕊️', title: n === 1 ? 'Primeiro Diplomata' : `${n} Diplomatas`, desc: `Tenha ${n} diplomata(s) a serviço do reino.`, category: 'diplomacia', reward: { gold: 70 * (i + 1) }, progress: s => ({ current: s.diplomatsCount, target: n }) }));

// ------------------------------------------------------------------
// GUERRA (Etapa 15)
// ------------------------------------------------------------------
[1, 3, 10].forEach((n, i) => add({ key: `war_battles_${n}`, icon: '⚔️', title: n === 1 ? 'Primeira Batalha' : `${n} Batalhas`, desc: `Participe de ${n} batalha(s).`, category: 'guerra', reward: { gold: 80 * (i + 1) }, progress: s => ({ current: s.battlesFought, target: n }) }));
[1, 5, 15].forEach((n, i) => add({ key: `war_wins_${n}`, icon: '🏆', title: n === 1 ? 'Primeira Vitória' : `${n} Vitórias`, desc: `Vença ${n} batalha(s).`, category: 'guerra', reward: { gold: 100 * (i + 1) }, progress: s => ({ current: s.battlesWon, target: n }) }));
[1, 3, 8].forEach((n, i) => add({ key: `war_conquest_${n}`, icon: '🗺️', title: n === 1 ? 'Primeira Conquista' : `${n} Territórios Conquistados`, desc: `Conquiste ${n} território(s) em batalha.`, category: 'guerra', reward: { gold: 150 * (i + 1) }, progress: s => ({ current: s.territoriesConquered, target: n }) }));
[1, 3].forEach((n, i) => add({ key: `war_armies_${n}`, icon: '🎖️', title: n === 1 ? 'Primeiro Exército' : `${n} Exércitos Formados`, desc: `Forme ${n} exército(s).`, category: 'guerra', reward: { gold: 80 * (i + 1) }, progress: s => ({ current: s.armiesCreated, target: n }) }));
[1, 3].forEach((n, i) => add({ key: `war_generals_${n}`, icon: '🫡', title: n === 1 ? 'Primeiro General' : `${n} Generais`, desc: `Tenha ${n} general(is) a serviço do reino.`, category: 'guerra', reward: { gold: 90 * (i + 1) }, progress: s => ({ current: s.generalsCount, target: n }) }));

// ------------------------------------------------------------------
// RELIGIÃO E CULTURA (Etapa 16)
// ------------------------------------------------------------------
add({ key: 'cult_religion', icon: '⛪', title: 'Fundar uma Religião', desc: 'Funde a religião do reino.', category: 'cultura', reward: { gold: 100 }, progress: s => ({ current: s.hasReligion, target: 1 }) });
[30, 60, 90].forEach((n, i) => add({ key: `cult_faith_${n}`, icon: '🙏', title: `Fé de ${n}%`, desc: `Alcance ${n}% de fiéis na população.`, category: 'cultura', reward: { gold: 80 * (i + 1) }, progress: s => ({ current: s.faithPct, target: n }) }));
[1, 3].forEach((n, i) => add({ key: `cult_priests_${n}`, icon: '🙏', title: n === 1 ? 'Primeiro Sacerdote' : `${n} Sacerdotes`, desc: `Tenha ${n} sacerdote(s) a serviço do reino.`, category: 'cultura', reward: { gold: 70 * (i + 1) }, progress: s => ({ current: s.priestsCount, target: n }) }));
[1, 3].forEach((n, i) => add({ key: `cult_artists_${n}`, icon: '🎨', title: n === 1 ? 'Primeiro Artista' : `${n} Artistas`, desc: `Patrocine ${n} artista(s).`, category: 'cultura', reward: { gold: 70 * (i + 1) }, progress: s => ({ current: s.artistsCount, target: n }) }));
[1, 5, 15].forEach((n, i) => add({ key: `cult_artworks_${n}`, icon: '🖼️', title: n === 1 ? 'Primeira Obra' : `${n} Obras de Arte`, desc: `Encomende ${n} obra(s) de arte.`, category: 'cultura', reward: { gold: 80 * (i + 1) }, progress: s => ({ current: s.artworksCount, target: n }) }));
[1, 5, 15].forEach((n, i) => add({ key: `cult_festivals_${n}`, icon: '🎉', title: n === 1 ? 'Primeiro Festival' : `${n} Festivais Realizados`, desc: `Realize ${n} festival(is).`, category: 'cultura', reward: { gold: 70 * (i + 1) }, progress: s => ({ current: s.festivalsHeld, target: n }) }));
[1, 3].forEach((n, i) => add({ key: `cult_monuments_${n}`, icon: '🗿', title: n === 1 ? 'Primeiro Monumento' : `${n} Monumentos`, desc: `Dedique ${n} monumento(s).`, category: 'cultura', reward: { gold: 100 * (i + 1) }, progress: s => ({ current: s.monumentsDedicated, target: n }) }));
[10, 30, 60].forEach((n, i) => add({ key: `cult_prestige_${n}`, icon: '🏅', title: `Prestígio Cultural ${n}`, desc: `Alcance ${n} de prestígio cultural.`, category: 'cultura', reward: { gold: 100 * (i + 1) }, progress: s => ({ current: s.culturalPrestige, target: n }) }));
[10, 30].forEach((n, i) => add({ key: `cult_relprestige_${n}`, icon: '✨', title: `Prestígio Religioso ${n}`, desc: `Alcance ${n} de prestígio religioso.`, category: 'cultura', reward: { gold: 100 * (i + 1) }, progress: s => ({ current: s.religiousPrestige, target: n }) }));

// ------------------------------------------------------------------
// ETAPA 17 — CERCOS, NAVAL, PRISIONEIROS, ESPIONAGEM, IDIOMAS, MISSÕES
// ------------------------------------------------------------------
add({ key: 'war_siege_won', icon: '🏰', title: 'Primeiro Cerco Vencido', desc: 'Vença um cerco.', category: 'guerra', reward: { gold: 200 }, progress: s => ({ current: s.siegesWon, target: 1 }) });
[1, 5].forEach((n, i) => add({ key: `war_prisoners_${n}`, icon: '⛓️', title: n === 1 ? 'Primeiro Prisioneiro' : `${n} Prisioneiros`, desc: `Capture ${n} prisioneiro(s) de guerra.`, category: 'guerra', reward: { gold: 80 * (i + 1) }, progress: s => ({ current: s.prisonersCount, target: n }) }));
add({ key: 'cult_language', icon: '🗣️', title: 'Primeiro Idioma Estrangeiro', desc: 'Aprenda um idioma estrangeiro.', category: 'cultura', reward: { gold: 100 }, progress: s => ({ current: s.languagesKnown || 0, target: 1 }) });
add({ key: 'cult_syncretism', icon: '🕯️', title: 'Sincretismo Religioso', desc: 'Veja uma nova crença local surgir.', category: 'cultura', reward: { gold: 120 }, progress: s => ({ current: s.localBeliefsCount || 0, target: 1 }) });
add({ key: 'cult_missionary', icon: '⛪', title: 'Primeira Missão Religiosa', desc: 'Envie um missionário a outro reino.', category: 'cultura', reward: { gold: 90 }, progress: s => ({ current: s.missionariesSent || 0, target: 1 }) });
add({ key: 'cult_pilgrimage', icon: '🚶', title: 'Primeira Peregrinação', desc: 'Complete uma peregrinação.', category: 'cultura', reward: { gold: 90 }, progress: s => ({ current: s.pilgrimagesDone || 0, target: 1 }) });

// ------------------------------------------------------------------
// SEGURANÇA E JUSTIÇA (Etapa 18)
// ------------------------------------------------------------------
[1, 5, 20].forEach((n, i) => add({ key: `sec_cases_${n}`, icon: '🔍', title: n === 1 ? 'Primeiro Caso Solucionado' : `${n} Casos Solucionados`, desc: `Solucione ${n} caso(s) criminal(is).`, category: 'seguranca', reward: { gold: 70 * (i + 1) }, progress: s => ({ current: s.casesSolved, target: n }) }));
add({ key: 'sec_org', icon: '💥', title: 'Primeira Organização Desmontada', desc: 'Desmonte uma organização criminosa.', category: 'seguranca', reward: { gold: 200 }, progress: s => ({ current: s.orgsDismantled, target: 1 }) });
[1, 3, 6].forEach((n, i) => add({ key: `sec_personnel_${n}`, icon: '👮', title: n === 1 ? 'Primeiro Funcionário de Segurança' : `${n} Funcionários de Segurança`, desc: `Tenha ${n} guarda(s), detetive(s) ou juiz(es).`, category: 'seguranca', reward: { gold: 70 * (i + 1) }, progress: s => ({ current: s.personnelCount, target: n }) }));
[60, 80].forEach((n, i) => add({ key: `sec_safety_${n}`, icon: '🛡️', title: `Segurança ${n}%`, desc: `Alcance ${n}% de segurança (100 − criminalidade).`, category: 'seguranca', reward: { gold: 100 * (i + 1) }, progress: s => ({ current: 100 - s.crimeRate, target: n }) }));
add({ key: 'sec_wanted', icon: '🎯', title: 'Primeiro Procurado Capturado', desc: 'Capture um criminoso procurado.', category: 'seguranca', reward: { gold: 120 }, progress: s => ({ current: s.wantedCaptured, target: 1 }) });

// ------------------------------------------------------------------
// ETAPA 19 — Provas, suspeitos, reabilitação, extradição
// ------------------------------------------------------------------
add({ key: 'sec_interrogate', icon: '🎙️', title: 'Primeiro Interrogatório', desc: 'Interrogue um suspeito.', category: 'seguranca', reward: { gold: 80 }, progress: s => ({ current: s.interrogationsDone, target: 1 }) });
add({ key: 'sec_rehab', icon: '📚', title: 'Primeira Reabilitação', desc: 'Complete uma reabilitação sem reincidência.', category: 'seguranca', reward: { gold: 100 }, progress: s => ({ current: s.rehabCompletions, target: 1 }) });
add({ key: 'sec_extradition', icon: '🛂', title: 'Primeira Extradição', desc: 'Consiga extraditar um criminoso.', category: 'seguranca', reward: { gold: 150 }, progress: s => ({ current: s.extraditionsGranted, target: 1 }) });

// ------------------------------------------------------------------
// ETAPA 20 — Gestão em massa e eventos avançados
// ------------------------------------------------------------------
add({ key: 'mgmt_bulk_upgrade', icon: '⬆️', title: 'Primeira Evolução em Massa', desc: 'Evolua 3 ou mais construções de uma vez.', category: 'gestao', reward: { gold: 100 }, progress: s => ({ current: s.bulkUpgradesDone ? 1 : 0, target: 1 }) });
add({ key: 'mgmt_chain_event', icon: '🔗', title: 'Uma História Continua', desc: 'Complete um evento em cadeia até o fim.', category: 'gestao', reward: { gold: 120 }, progress: s => ({ current: s.chainEventsCompleted || 0, target: 1 }) });
add({ key: 'mgmt_timed_event', icon: '⏱️', title: 'Decisão sob Pressão', desc: 'Responda a um evento com prazo antes que expire.', category: 'gestao', reward: { gold: 80 }, progress: s => ({ current: s.timedEventsHandled || 0, target: 1 }) });

// ------------------------------------------------------------------
// ETAPA 21 — MAGIA E ARCANO
// ------------------------------------------------------------------
[1, 3, 6].forEach((n, i) => add({ key: `magic_mages_${n}`, icon: '🧙', title: n === 1 ? 'Primeiro Mago' : `${n} Magos`, desc: `Tenha ${n} mago(s) a serviço do reino.`, category: 'magia', reward: { gold: 80 * (i + 1) }, progress: s => ({ current: s.mageCount, target: n }) }));
[1, 10, 30].forEach((n, i) => add({ key: `magic_spells_${n}`, icon: '✨', title: n === 1 ? 'Primeiro Feitiço' : `${n} Feitiços Lançados`, desc: `Lance ${n} feitiço(s).`, category: 'magia', reward: { gold: 70 * (i + 1) }, progress: s => ({ current: s.spellsCast, target: n }) }));
[1, 5].forEach((n, i) => add({ key: `magic_artifacts_${n}`, icon: '🏺', title: n === 1 ? 'Primeiro Artefato' : `${n} Artefatos`, desc: `Descubra ${n} artefato(s) mágico(s).`, category: 'magia', reward: { gold: 120 * (i + 1) }, progress: s => ({ current: s.artifactsFound, target: n }) }));
add({ key: 'magic_creature', icon: '🐉', title: 'Primeira Criatura Convocada', desc: 'Convoque uma criatura mágica.', category: 'magia', reward: { gold: 150 }, progress: s => ({ current: s.creaturesSummoned, target: 1 }) });
add({ key: 'magic_portal', icon: '🌀', title: 'Primeiro Portal', desc: 'Abra um portal dimensional.', category: 'magia', reward: { gold: 130 }, progress: s => ({ current: s.portalsOpened, target: 1 }) });
add({ key: 'magic_guild', icon: '🏛️', title: 'Fundar uma Guilda Mágica', desc: 'Funde a guilda mágica do reino.', category: 'magia', reward: { gold: 150 }, progress: s => ({ current: s.hasGuild, target: 1 }) });

// ------------------------------------------------------------------
// ETAPA 23 — Sanções, casamento, ajuda internacional, fronteiras
// ------------------------------------------------------------------
add({ key: 'dip_marriage', icon: '💍', title: 'Primeiro Casamento Diplomático', desc: 'Realize um casamento diplomático.', category: 'diplomacia', reward: { gold: 150 }, progress: s => ({ current: s.marriagesMade, target: 1 }) });
add({ key: 'dip_sanction', icon: '🚫', title: 'Primeira Sanção Imposta', desc: 'Imponha uma sanção a outro reino.', category: 'diplomacia', reward: { gold: 80 }, progress: s => ({ current: s.sanctionsImposed, target: 1 }) });
[1, 5].forEach((n, i) => add({ key: `dip_aid_${n}`, icon: '🤝', title: n === 1 ? 'Primeira Ajuda Enviada' : `${n} Ajudas Enviadas`, desc: `Envie ajuda internacional ${n} vez(es).`, category: 'diplomacia', reward: { gold: 70 * (i + 1) }, progress: s => ({ current: s.aidSent, target: n }) }));
add({ key: 'dip_border', icon: '🗺️', title: 'Primeira Disputa de Fronteira Resolvida', desc: 'Resolva uma disputa de fronteira.', category: 'diplomacia', reward: { gold: 100 }, progress: s => ({ current: s.disputesResolved, target: 1 }) });
[60, 80].forEach((n, i) => add({ key: `dip_reputation_${n}`, icon: '🌟', title: `Reputação Internacional ${n}`, desc: `Alcance ${n} de reputação internacional.`, category: 'diplomacia', reward: { gold: 100 * (i + 1) }, progress: s => ({ current: s.reputation, target: n }) }));

// ------------------------------------------------------------------
// ETAPA 24 — Organizações votáveis, refugiados, diplomacia municipal
// ------------------------------------------------------------------
[1, 3].forEach((n, i) => add({ key: `dip_orgs_${n}`, icon: '🏛️', title: n === 1 ? 'Primeira Organização' : `${n} Organizações`, desc: `Ingresse em ${n} organização(ões) internacional(is).`, category: 'diplomacia', reward: { gold: 90 * (i + 1) }, progress: s => ({ current: s.orgsJoined, target: n }) }));
add({ key: 'dip_resolution', icon: '✅', title: 'Primeira Resolução Aprovada', desc: 'Tenha uma resolução internacional aprovada.', category: 'diplomacia', reward: { gold: 130 }, progress: s => ({ current: s.resolutionsPassed, target: 1 }) });
[1, 5].forEach((n, i) => add({ key: `dip_refugees_${n}`, icon: '🧳', title: n === 1 ? 'Primeiros Refugiados Acolhidos' : `${n} Levas de Refugiados Acolhidas`, desc: `Acolha refugiados ${n} vez(es).`, category: 'diplomacia', reward: { gold: 80 * (i + 1) }, progress: s => ({ current: s.refugeesAccepted, target: n }) }));
add({ key: 'dip_citypact', icon: '🏘️', title: 'Primeiro Pacto Municipal', desc: 'Assine um pacto municipal entre uma cidade sua e um reino de IA.', category: 'diplomacia', reward: { gold: 100 }, progress: s => ({ current: s.cityPactsSigned, target: 1 }) });

// ------------------------------------------------------------------
// ETAPA 25 — DINASTIAS E FAMÍLIAS
// ------------------------------------------------------------------
[1, 3, 5].forEach((n, i) => add({ key: `dyn_heirs_${n}`, icon: '👶', title: n === 1 ? 'Primeiro Herdeiro' : `${n} Herdeiros Vivos`, desc: `Tenha ${n} filho(s) do governante vivo(s).`, category: 'dinastia', reward: { gold: 80 * (i + 1) }, progress: s => ({ current: s.dynHeirs, target: n }) }));
[2, 3, 4, 5].forEach((n, i) => add({ key: `dyn_gens_${n}`, icon: '🌳', title: `${n} Gerações Vivas`, desc: `Tenha ${n} gerações da família real vivas ao mesmo tempo.`, category: 'dinastia', reward: { gold: 120 * (i + 1) }, progress: s => ({ current: s.dynLivingGens, target: n }) }));
[1, 5, 10].forEach((n, i) => add({ key: `dyn_births_${n}`, icon: '🍼', title: n === 1 ? 'Primeiro Nascimento' : `${n} Nascimentos`, desc: `Presencie ${n} nascimento(s) nas famílias do reino.`, category: 'dinastia', reward: { gold: 60 * (i + 1) }, progress: s => ({ current: s.dynBirths, target: n }) }));
[1, 3, 6].forEach((n, i) => add({ key: `dyn_marriages_${n}`, icon: '💍', title: n === 1 ? 'Primeiro Casamento' : `${n} Casamentos`, desc: `Realize ou presencie ${n} casamento(s).`, category: 'dinastia', reward: { gold: 70 * (i + 1) }, progress: s => ({ current: s.dynMarriages, target: n }) }));
add({ key: 'dyn_foreign', icon: '🌍', title: 'Casamento Entre Reinos', desc: 'Case alguém da família com a corte de outro reino.', category: 'dinastia', reward: { gold: 200 }, progress: s => ({ current: s.dynForeignMarriages, target: 1 }) });
[1, 3, 6].forEach((n, i) => add({ key: `dyn_titles_${n}`, icon: '🏰', title: n === 1 ? 'Primeiro Título de Nobreza' : `${n} Títulos Concedidos`, desc: `Conceda ${n} título(s) de nobreza.`, category: 'dinastia', reward: { gold: 90 * (i + 1) }, progress: s => ({ current: s.dynTitles, target: n }) }));
[3, 6, 10].forEach((n, i) => add({ key: `dyn_houses_${n}`, icon: '🏛️', title: `${n} Casas Nobres`, desc: `Tenha ${n} casas nobres ativas (incluindo a real).`, category: 'dinastia', reward: { gold: 100 * (i + 1) }, progress: s => ({ current: s.dynNobleHouses, target: n }) }));
[8, 14, 20].forEach((n, i) => add({ key: `dyn_fams_${n}`, icon: '👪', title: `${n} Famílias`, desc: `Mantenha ${n} famílias ativas no reino.`, category: 'dinastia', reward: { gold: 80 * (i + 1) }, progress: s => ({ current: s.dynFamilies, target: n }) }));
[['dynMagicFam', 'magica', '🔮', 'Linhagem Mágica'], ['dynSciFam', 'cientifica', '🔬', 'Família Científica'], ['dynTradeFam', 'comercial', '💰', 'Família Comerciante'], ['dynWarFam', 'militar', '⚔️', 'Família Militar'], ['dynRelFam', 'religiosa', '⛪', 'Família Religiosa']]
  .forEach(([f, k, ic, nm]) => add({ key: `dyn_kind_${k}`, icon: ic, title: `Criar uma ${nm}`, desc: `Tenha uma ${nm.toLowerCase()} ativa.`, category: 'dinastia', reward: { gold: 120 }, progress: s => ({ current: s[f], target: 1 }) }));
[60, 75, 85].forEach((n, i) => add({ key: `dyn_besthier_${n}`, icon: '🌟', title: `Herdeiro Brilhante (${n})`, desc: `Tenha um filho do governante com média de habilidades ${n}+.`, category: 'dinastia', reward: { gold: 120 * (i + 1) }, progress: s => ({ current: s.dynBestHeir, target: n }) }));
add({ key: 'dyn_dispute', icon: '⚖️', title: 'Disputa Resolvida', desc: 'Resolva uma disputa sucessória (pretendente).', category: 'dinastia', reward: { gold: 150 }, progress: s => ({ current: s.dynDisputes, target: 1 }) });
add({ key: 'dyn_ascension', icon: '📈', title: 'Ascensão Social', desc: 'Veja uma família comum subir de posição.', category: 'dinastia', reward: { gold: 130 }, progress: s => ({ current: s.dynAscensions, target: 1 }) });

// ------------------------------------------------------------------
// ETAPA 26 — FÉ E RELIGIÕES
// ------------------------------------------------------------------
[500, 1000, 5000, 10000, 50000].forEach((n, i) => add({ key: `rel_followers_${n}`, icon: '🙏', title: `${n.toLocaleString('pt-BR')} Seguidores`, desc: `Tenha uma religião com ${n.toLocaleString('pt-BR')} seguidores.`, category: 'fe', reward: { gold: 80 * (i + 1) }, progress: s => ({ current: s.relMaxFollowers, target: n }) }));
[2, 3, 5].forEach((n, i) => add({ key: `rel_plural_${n}`, icon: '🕊️', title: `${n} Religiões Convivendo`, desc: `Mantenha ${n} religiões com pelo menos 1% da população.`, category: 'fe', reward: { gold: 90 * (i + 1) }, progress: s => ({ current: s.relReligions, target: n }) }));
[1, 3, 6].forEach((n, i) => add({ key: `rel_orders_${n}`, icon: '🛡️', title: n === 1 ? 'Primeira Ordem Religiosa' : `${n} Ordens Religiosas`, desc: `Funde ${n} ordem(ns) religiosa(s).`, category: 'fe', reward: { gold: 100 * (i + 1) }, progress: s => ({ current: s.relOrders, target: n }) }));
[1, 5, 15].forEach((n, i) => add({ key: `rel_miracles_${n}`, icon: '🌟', title: n === 1 ? 'Primeiro Milagre' : `${n} Milagres`, desc: `Realize ${n} milagre(s) com sucesso.`, category: 'fe', reward: { gold: 90 * (i + 1) }, progress: s => ({ current: s.relMiracles, target: n }) }));
[1, 3, 8].forEach((n, i) => add({ key: `rel_relics_${n}`, icon: '🏺', title: n === 1 ? 'Primeira Relíquia Autêntica' : `${n} Relíquias Autênticas`, desc: `Possua ${n} relíquia(s) comprovadamente autêntica(s) ou ainda não desmentida(s).`, category: 'fe', reward: { gold: 110 * (i + 1) }, progress: s => ({ current: s.relRelics, target: n }) }));
[1, 5].forEach((n, i) => add({ key: `rel_texts_${n}`, icon: '📖', title: n === 1 ? 'Primeiro Texto Sagrado' : `${n} Textos Sagrados`, desc: `Encomende ${n} texto(s) sagrado(s).`, category: 'fe', reward: { gold: 70 * (i + 1) }, progress: s => ({ current: s.relTexts, target: n }) }));
add({ key: 'rel_schism', icon: '✂️', title: 'Um Cisma Testemunhado', desc: 'Veja uma religião se dividir.', category: 'fe', reward: { gold: 100 }, progress: s => ({ current: s.relSchisms, target: 1 }) });
add({ key: 'rel_cult', icon: '🕯️', title: 'Culto Secreto Descoberto', desc: 'Descubra um culto secreto no reino.', category: 'fe', reward: { gold: 120 }, progress: s => ({ current: s.relCults, target: 1 }) });
[1, 4].forEach((n, i) => add({ key: `rel_conflict_${n}`, icon: '⚖️', title: n === 1 ? 'Conflito Religioso Resolvido' : `${n} Conflitos Resolvidos`, desc: `Resolva ${n} conflito(s) religioso(s) pacificamente.`, category: 'fe', reward: { gold: 120 * (i + 1) }, progress: s => ({ current: s.relConflicts, target: n }) }));
add({ key: 'rel_ancient', icon: '🗿', title: 'Religião Esquecida', desc: 'Descubra uma religião antiga por exploração.', category: 'fe', reward: { gold: 160 }, progress: s => ({ current: s.relAncients, target: 1 }) });
add({ key: 'rel_custom', icon: '✨', title: 'Fundador de uma Fé', desc: 'Funde sua própria religião.', category: 'fe', reward: { gold: 140 }, progress: s => ({ current: s.relCustom, target: 1 }) });
add({ key: 'rel_state', icon: '🏛️', title: 'Religião de Estado', desc: 'Declare uma religião oficial.', category: 'fe', reward: { gold: 80 }, progress: s => ({ current: s.relStateSet, target: 1 }) });
[40, 70].forEach((n, i) => add({ key: `rel_prestige_${n}`, icon: '⭐', title: `Prestígio Religioso ${n}`, desc: `Alcance ${n} de prestígio em uma religião.`, category: 'fe', reward: { gold: 100 * (i + 1) }, progress: s => ({ current: s.relPrestige, target: n }) }));
[1000, 10000].forEach((n, i) => add({ key: `rel_conv_${n}`, icon: '📣', title: `${n.toLocaleString('pt-BR')} Conversões`, desc: `Acumule ${n.toLocaleString('pt-BR')} conversões religiosas.`, category: 'fe', reward: { gold: 90 * (i + 1) }, progress: s => ({ current: s.relConversions, target: n }) }));
[1, 5, 15].forEach((n, i) => add({ key: `rel_temples_${n}`, icon: '⛪', title: n === 1 ? 'Primeiro Templo' : `${n} Construções Religiosas`, desc: `Tenha ${n} construção(ões) religiosa(s) ativa(s).`, category: 'fe', reward: { gold: 60 * (i + 1) }, progress: s => ({ current: s.relTemples, target: n }) }));

// ------------------------------------------------------------------
// ETAPA 27 — INFRAESTRUTURA E TRANSPORTE
// ------------------------------------------------------------------
[10, 25, 50, 100, 250].forEach((n, i) => add({ key: `inf_tiles_${n}`, icon: '🛣️', title: `${n} Regiões de Estrada`, desc: `Tenha ${n} regiões com estradas construídas.`, category: 'infra', reward: { gold: 70 * (i + 1) }, progress: s => ({ current: s.infRoadTiles, target: n }) }));
[1, 3, 8].forEach((n, i) => add({ key: `inf_projects_${n}`, icon: '🏗️', title: n === 1 ? 'Primeira Obra Concluída' : `${n} Obras Concluídas`, desc: `Conclua ${n} obra(s) de infraestrutura.`, category: 'infra', reward: { gold: 80 * (i + 1) }, progress: s => ({ current: s.infProjects, target: n }) }));
[1, 3].forEach((n, i) => add({ key: `inf_bridges_${n}`, icon: '🌉', title: n === 1 ? 'Primeira Ponte' : `${n} Pontes`, desc: `Construa ${n} região(ões) de ponte.`, category: 'infra', reward: { gold: 100 * (i + 1) }, progress: s => ({ current: s.infBridges, target: n }) }));
add({ key: 'inf_tunnel', icon: '🕳️', title: 'Túnel de Montanha', desc: 'Construa um túnel.', category: 'infra', reward: { gold: 150 }, progress: s => ({ current: s.infTunnels, target: 1 }) });
[1, 3].forEach((n, i) => add({ key: `inf_ports_${n}`, icon: '⚓', title: n === 1 ? 'Primeiro Porto' : `${n} Portos`, desc: `Tenha ${n} porto(s) ativo(s).`, category: 'infra', reward: { gold: 100 * (i + 1) }, progress: s => ({ current: s.infPorts, target: n }) }));
[3, 5].forEach((n, i) => add({ key: `inf_portlevel_${n}`, icon: '🚢', title: `Porto de Nível ${n}`, desc: `Amplie um porto até o nível ${n}.`, category: 'infra', reward: { gold: 150 * (i + 1) }, progress: s => ({ current: s.infPortLevel, target: n }) }));
[1, 5, 15].forEach((n, i) => add({ key: `inf_ships_${n}`, icon: '⛵', title: n === 1 ? 'Primeiro Navio' : `${n} Navios`, desc: `Tenha ${n} navio(s) na frota.`, category: 'infra', reward: { gold: 80 * (i + 1) }, progress: s => ({ current: s.infShips, target: n }) }));
[1, 3, 6].forEach((n, i) => add({ key: `inf_fac_${n}`, icon: '📦', title: n === 1 ? 'Primeira Instalação Logística' : `${n} Instalações Logísticas`, desc: `Tenha ${n} instalação(ões) logística(s) ativa(s).`, category: 'infra', reward: { gold: 90 * (i + 1) }, progress: s => ({ current: s.infFacilities, target: n }) }));
[1, 3, 6].forEach((n, i) => add({ key: `inf_conn_${n}`, icon: '🔗', title: n === 1 ? 'Conectar uma Cidade' : `Conectar ${n} Cidades`, desc: `Conecte ${n} cidade(s) à capital por estrada.`, category: 'infra', reward: { gold: 110 * (i + 1) }, progress: s => ({ current: s.infConnected, target: n }) }));
[10, 40].forEach((n, i) => add({ key: `inf_rail_${n}`, icon: '🚂', title: `${n} Regiões de Ferrovia`, desc: `Construa ${n} regiões de ferrovia.`, category: 'infra', reward: { gold: 200 * (i + 1) }, progress: s => ({ current: s.infRail, target: n }) }));
[1, 10, 30].forEach((n, i) => add({ key: `inf_shipments_${n}`, icon: '🛒', title: n === 1 ? 'Primeiro Comboio' : `${n} Comboios Entregues`, desc: `Entregue ${n} comboio(s) interno(s).`, category: 'infra', reward: { gold: 70 * (i + 1) }, progress: s => ({ current: s.infShipments, target: n }) }));
[1, 5].forEach((n, i) => add({ key: `inf_repairs_${n}`, icon: '🔧', title: n === 1 ? 'Primeiro Reparo' : `${n} Reparos`, desc: `Conclua ${n} reparo(s) com sucesso.`, category: 'infra', reward: { gold: 60 * (i + 1) }, progress: s => ({ current: s.infRepairs, target: n }) }));
add({ key: 'inf_intl', icon: '🌍', title: 'Rota Internacional', desc: 'Leve uma estrada até a fronteira de outro reino.', category: 'infra', reward: { gold: 180 }, progress: s => ({ current: s.infIntl, target: 1 }) });
[1, 20].forEach((n, i) => add({ key: `inf_royal_${n}`, icon: '👑', title: n === 1 ? 'Primeira Estrada Real' : `${n} Regiões de Estrada Real/Imperial`, desc: `Tenha ${n} região(ões) de estrada real ou imperial.`, category: 'infra', reward: { gold: 150 * (i + 1) }, progress: s => ({ current: s.infRoyal, target: n }) }));
[1, 5].forEach((n, i) => add({ key: `inf_missions_${n}`, icon: '🧭', title: n === 1 ? 'Primeira Missão Naval' : `${n} Missões Navais`, desc: `Conclua ${n} missão(ões) naval(is) com sucesso.`, category: 'infra', reward: { gold: 80 * (i + 1) }, progress: s => ({ current: s.infMissions, target: n }) }));
[2, 4].forEach((n, i) => add({ key: `inf_comm_${n}`, icon: '✉️', title: `Comunicação Nível ${n}`, desc: `Alcance ${n} de nível de comunicação.`, category: 'infra', reward: { gold: 100 * (i + 1) }, progress: s => ({ current: s.infComm, target: n }) }));
[500, 2000, 6000].forEach((n, i) => add({ key: `inf_value_${n}`, icon: '💎', title: `Valor de Território ${n}`, desc: `Some ${n} de valor nos territórios da sua rede.`, category: 'infra', reward: { gold: 100 * (i + 1) }, progress: s => ({ current: s.infValue, target: n }) }));

// ------------------------------------------------------------------
// ETAPA 28 — RIOS, AR, URBANO, GUERRA LOGÍSTICA, EMPRESAS
// ------------------------------------------------------------------
[1, 3, 8].forEach((n, i) => add({ key: `inf_canal_${n}`, icon: '🌊', title: n === 1 ? 'Primeiro Canal' : `${n} Regiões de Canal`, desc: `Escave ${n} região(ões) de canal artificial.`, category: 'infra', reward: { gold: 120 * (i + 1) }, progress: s => ({ current: s.infCanals, target: n }) }));
[1, 2].forEach((n, i) => add({ key: `inf_riverport_${n}`, icon: '🛶', title: n === 1 ? 'Primeiro Porto Fluvial' : `${n} Portos Fluviais`, desc: `Tenha ${n} porto(s) fluvial(is) ativo(s).`, category: 'infra', reward: { gold: 110 * (i + 1) }, progress: s => ({ current: s.infRiverPorts, target: n }) }));
[1, 3].forEach((n, i) => add({ key: `inf_air_${n}`, icon: '🎈', title: n === 1 ? 'Primeira Aeronave' : `${n} Aeronaves`, desc: `Tenha ${n} aeronave(s) em serviço.`, category: 'infra', reward: { gold: 150 * (i + 1) }, progress: s => ({ current: s.infAircraft, target: n }) }));
add({ key: 'inf_airmission', icon: '🔭', title: 'Primeira Missão Aérea', desc: 'Conclua uma missão aérea com sucesso.', category: 'infra', reward: { gold: 120 }, progress: s => ({ current: s.infAirMissions, target: 1 }) });
[1, 2, 3].forEach((n, i) => add({ key: `inf_publictransport_${n}`, icon: '🚋', title: `Transporte Público Nível ${n}`, desc: `Tenha uma rede de transporte público de nível ${n}.`, category: 'infra', reward: { gold: 100 * (i + 1) }, progress: s => ({ current: s.infPublicTransport, target: n }) }));
[1, 3].forEach((n, i) => add({ key: `inf_company_${n}`, icon: '🏢', title: n === 1 ? 'Primeira Empresa de Transporte' : `${n} Empresas Ativas`, desc: `Mantenha ${n} empresa(s) de transporte ativa(s).`, category: 'infra', reward: { gold: 100 * (i + 1) }, progress: s => ({ current: s.infCompanies, target: n }) }));
[1, 3].forEach((n, i) => add({ key: `inf_dispute_${n}`, icon: '🤝', title: n === 1 ? 'Disputa de Rota Vencida' : `${n} Disputas de Rota`, desc: `Resolva ${n} disputa(s) de rota a seu favor.`, category: 'infra', reward: { gold: 110 * (i + 1) }, progress: s => ({ current: s.infDisputesWon, target: n }) }));
[1, 3].forEach((n, i) => add({ key: `inf_supplyconv_${n}`, icon: '🛒', title: n === 1 ? 'Primeiro Comboio de Suprimentos' : `${n} Comboios de Suprimentos`, desc: `Entregue ${n} comboio(s) de suprimentos a exércitos.`, category: 'infra', reward: { gold: 100 * (i + 1) }, progress: s => ({ current: s.infSupply, target: n }) }));
add({ key: 'inf_blockade', icon: '🚧', title: 'Bloqueio de Rotas Inimigas', desc: 'Bloqueie com sucesso as rotas de um reino em guerra.', category: 'infra', reward: { gold: 150 }, progress: s => ({ current: s.infBlockades, target: 1 }) });
[1, 5].forEach((n, i) => add({ key: `inf_spiescaught_${n}`, icon: '🕵️', title: n === 1 ? 'Primeiro Espião Capturado' : `${n} Espiões Capturados`, desc: `Capture ${n} agente(s) inimigo(s) que visavam a infraestrutura.`, category: 'infra', reward: { gold: 100 * (i + 1) }, progress: s => ({ current: s.infSpies, target: n }) }));

// ------------------------------------------------------------------
// MERCADO E COMÉRCIO
// ------------------------------------------------------------------
const TRADE_TIERS = [1, 5, 10, 25, 50, 100, 250];
TRADE_TIERS.forEach((tier, i) => {
  add({
    key: `market_trades_${tier}`, icon: '⚖️', title: tier === 1 ? 'Primeiro Negócio' : `${tier} Negociações`,
    desc: tier === 1 ? 'Faça sua primeira negociação no mercado.' : `Realize ${tier} negociações no mercado.`,
    category: 'economia', reward: { gold: 20 * (i + 1) },
    progress: s => ({ current: s.marketTradesCount, target: tier }),
  });
});

// ------------------------------------------------------------------
// Avaliação (usada pelos controllers)
// ------------------------------------------------------------------
const QUALITY = require('./objectivesQuality').apply(objectives); // corrige textos e separa nucleo x extras
function evaluateObjectives(snapshot, claimedKeys, { onlyRelevant = false } = {}) {
  return objectives.map((obj) => {
    const { current, target } = obj.progress(snapshot);
    const cappedCurrent = Math.min(current, target);
    const completed = current >= target;
    return {
      key: obj.key, icon: obj.icon, title: obj.title, desc: obj.desc,
      category: obj.category, categoryLabel: CATEGORY_LABELS[obj.category], tier: obj.tier,
      reward: obj.reward, current: cappedCurrent, target, completed,
      claimed: claimedKeys.has(obj.key),
    };
  });
}

module.exports = {
  OBJECTIVES: objectives,
  CATEGORY_LABELS,
  evaluateObjectives,
  TOTAL_COUNT: objectives.length,
  CORE_COUNT: QUALITY.core,
  EXTRA_COUNT: QUALITY.extra,
};
