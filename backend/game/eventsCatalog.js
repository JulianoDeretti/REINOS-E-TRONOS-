// game/eventsCatalog.js
// Duas camadas de eventos:
//  1) EVENTOS CURADOS (poucos, escritos a mao, com escolhas ricas e efeitos
//     bem calibrados) -- sao os "eventos de destaque" e tem peso maior no
//     sorteio.
//  2) EVENTOS GERADOS (milhares, combinando listas de assuntos x listas de
//     desfechos por categoria) -- garantem a variedade exigida pela Etapa 4
//     (200+ por categoria) sem depender de escrever cada um a mao. A mesma
//     tecnica usada em objectivesCatalog.js.
//
// pickRandomEvent() sorteia pelo peso combinado de toda a lista.

const CURATED_WEIGHT = 6;
const GENERATED_WEIGHT = 0.4;

// ------------------------------------------------------------------
// CAMADA 1 — Eventos curados (mantidos da Etapa 2/3)
// ------------------------------------------------------------------
const CURATED_EVENTS = [
  { key: 'boa_colheita', icon: '🌾', title: 'Boa Colheita', weight: CURATED_WEIGHT, category: 'economia',
    text: 'As chuvas favoreceram as plantações este ano. Os celeiros transbordam.',
    autoResolve: true,
    options: [{ key: 'ok', label: 'Celebrar', effect: { food: 300, happiness: 2 }, outcome: 'O povo celebra a fartura.' }] },

  { key: 'pessima_colheita', icon: '🥀', title: 'Péssima Colheita', weight: CURATED_WEIGHT, category: 'economia',
    text: 'Uma praga atingiu as plantações. A produção de alimentos despencou.',
    autoResolve: true,
    options: [{ key: 'ok', label: 'Lamentar', effect: { food: -250, happiness: -3 }, outcome: 'O povo aperta o cinto.' }] },

  { key: 'seca', icon: '🏜️', title: 'Seca Prolongada', weight: CURATED_WEIGHT, category: 'ambiental',
    text: 'Meses sem chuva ameaçam as reservas de água e comida.',
    options: [
      { key: 'racionar', label: 'Racionar água e comida', successChance: 0.65,
        effect: { food: -150, happiness: -2 }, outcome: 'O racionamento evita o pior, mas incomoda o povo.',
        failureEffect: { food: -280, happiness: -4 }, failureOutcome: 'O racionamento não foi suficiente — a seca é pior do que o previsto.' },
      { key: 'comprar', label: 'Comprar suprimentos de emergência', successChance: 0.85,
        effect: { gold: -300, food: 100 }, outcome: 'O tesouro real socorre a população.',
        failureEffect: { gold: -300 }, failureOutcome: 'As rotas de suprimento estão bloqueadas pela seca — o ouro foi gasto, mas os suprimentos não chegam a tempo.' },
    ] },

  { key: 'incendio', icon: '🔥', title: 'Incêndio na Capital', weight: CURATED_WEIGHT, category: 'cidade',
    text: 'Um incêndio se espalha por parte da capital antes de ser controlado.',
    options: [
      { key: 'combater', label: 'Mobilizar todos para apagar', successChance: 0.7,
        effect: { wood: -150, stone: -50, happiness: -1 }, outcome: 'O fogo é controlado a tempo, com danos moderados.',
        failureEffect: { wood: -280, stone: -140, happiness: -3, removeWorkers: 5 }, failureOutcome: 'O vento espalha as chamas antes que consigam contê-las — os danos são muito piores.' },
      { key: 'ignorar', label: 'Deixar queimar e reconstruir depois', effect: { wood: -300, stone: -150, happiness: -4 }, outcome: 'O incêndio destrói mais do que deveria.' },
    ] },

  { key: 'epidemia', icon: '🤒', title: 'Epidemia', weight: CURATED_WEIGHT, category: 'populacao',
    text: 'Uma doença se espalha entre a população mais pobre.',
    options: [
      { key: 'quarentena', label: 'Impor quarentena',
        resolve: (helpers) => {
          const hasCare = helpers.hasBuilding('hospital') || helpers.hasBuilding('casa_curandeiro') || helpers.hasBuilding('clinica') || helpers.hasBuilding('casa_quarentena');
          if (hasCare) {
            return { effect: { happiness: -2, population: -6, removeWorkers: 15 },
              outcome: 'Graças aos cuidados de saúde do reino, a quarentena contém a doença com poucas perdas — alguns trabalhadores ficam doentes e se afastam temporariamente.' };
          }
          return { effect: { happiness: -5, population: -35, removeWorkers: 40 },
            outcome: 'Sem nenhum hospital, curandeiro ou casa de quarentena, a doença se espalha sem controle — muitos morrem e boa parte da mão de obra fica doente demais para trabalhar.' };
        } },
      { key: 'ignorar', label: 'Deixar seguir seu curso', effect: { population: -50, happiness: -6, removeWorkers: 30 }, outcome: 'A doença se espalha sem controle e cobra um preço muito alto.' },
    ] },

  { key: 'minerio_raro', icon: '💎', title: 'Descoberta de Minério', weight: CURATED_WEIGHT, category: 'exploracao',
    text: 'Mineiros encontram um veio raro de cristais nas profundezas.',
    autoResolve: true,
    options: [{ key: 'ok', label: 'Extrair', effect: { crystals: 15, happiness: 1 }, outcome: 'Os cristais são trazidos à superfície.' }] },

  { key: 'comerciante_estrangeiro', icon: '🐫', title: 'Comerciante Estrangeiro', weight: CURATED_WEIGHT, category: 'economia',
    text: 'Uma caravana estrangeira chega à capital, oferecendo uma barganha.',
    options: [
      { key: 'comprar', label: 'Comprar suprimentos (100 ouro → recursos)', successChance: 0.5,
        effect: { gold: -100, wood: 80, stone: 60 }, outcome: 'A troca é vantajosa para o reino.',
        failureEffect: { gold: -100 }, failureOutcome: 'O comerciante era um vigarista — o ouro se foi e as mercadorias eram falsas.' },
      { key: 'vender', label: 'Vender excedentes (recursos → ouro)', successChance: 0.5,
        effect: { food: -100, gold: 150 }, outcome: 'O comerciante paga bem pelos excedentes.',
        failureEffect: { food: -100, gold: 20 }, failureOutcome: 'O comerciante paga muito menos do que prometeu, alegando problemas na rota.' },
      { key: 'recusar', label: 'Recusar a oferta', effect: {}, outcome: 'O comerciante segue viagem sem negociar.' },
    ] },

  { key: 'festival', icon: '🎉', title: 'Festival Popular', weight: CURATED_WEIGHT, category: 'cidade',
    text: 'O povo propõe um grande festival para celebrar o reino.',
    options: [
      { key: 'patrocinar', label: 'Patrocinar o festival (150 ouro)', effect: { gold: -150, happiness: 6 }, outcome: 'O festival é um enorme sucesso.' },
      { key: 'recusar', label: 'Recusar por falta de recursos', effect: { happiness: -2 }, outcome: 'O povo fica desapontado, mas compreende.' },
    ] },

  { key: 'nascimento_real', icon: '👶', title: 'Notícia Feliz', weight: CURATED_WEIGHT, category: 'populacao',
    text: 'Uma onda de nascimentos é registrada nas famílias do reino.',
    autoResolve: true,
    options: [{ key: 'ok', label: 'Celebrar', effect: { population: 15, happiness: 2 }, outcome: 'Novas vidas trazem esperança ao reino.' }] },

  { key: 'roubo', icon: '🗝️', title: 'Roubo no Tesouro', weight: CURATED_WEIGHT, category: 'crime',
    text: 'Ladrões escapam com parte do ouro guardado nos cofres reais.',
    options: [
      { key: 'investigar', label: 'Investigar e reforçar a segurança (80 ouro)', successChance: 0.6,
        effect: { gold: -80, stability: 1 }, outcome: 'Os culpados são encontrados; a segurança melhora.',
        failureEffect: { gold: -180 }, failureOutcome: 'A investigação não encontra os culpados — o prejuízo se soma ao custo da busca.' },
      { key: 'ignorar', label: 'Deixar como está', effect: { gold: -200 }, outcome: 'O prejuízo é maior sem investigação.' },
    ] },

  { key: 'protesto', icon: '📢', title: 'Protesto Popular', weight: CURATED_WEIGHT, category: 'politica',
    text: 'Trabalhadores descontentes se reúnem exigindo melhores condições.',
    options: [
      { key: 'atender', label: 'Atender as demandas (200 ouro)', effect: { gold: -200, happiness: 4, stability: 2 }, outcome: 'As demandas são atendidas; o povo se acalma.' },
      { key: 'reprimir', label: 'Reprimir o protesto', effect: { stability: -3, happiness: -3 }, outcome: 'O protesto é contido, mas o ressentimento cresce.' },
      { key: 'ignorar', label: 'Ignorar por enquanto', effect: { happiness: -1, stability: -1 }, outcome: 'O descontentamento permanece latente.' },
    ] },

  { key: 'acidente_mineracao', icon: '⛏️', title: 'Acidente na Mina', weight: CURATED_WEIGHT, category: 'construcao',
    text: 'Um desabamento fere trabalhadores em uma das minas.',
    options: [
      { key: 'socorrer', label: 'Socorrer e reforçar a mina (100 ouro)', successChance: 0.75,
        effect: { gold: -100, happiness: -1, removeWorkers: 3 }, outcome: 'Os feridos recebem cuidado; a mina é reforçada.',
        failureEffect: { gold: -100, happiness: -3, removeWorkers: 8, iron: -10 }, failureOutcome: 'Apesar do esforço, o resgate é mais difícil do que o esperado e a produção para por mais tempo.' },
      { key: 'ignorar', label: 'Retomar o trabalho imediatamente', effect: { happiness: -4, iron: -20, removeWorkers: 5 }, outcome: 'A produção para e o moral despenca.' },
    ] },

  { key: 'ruina_descoberta', icon: '🏺', title: 'Ruína Antiga Encontrada', weight: CURATED_WEIGHT, category: 'exploracao',
    text: 'Exploradores encontram ruínas de uma civilização esquecida nos arredores.',
    autoResolve: true,
    options: [{ key: 'ok', label: 'Explorar', effect: { gold: 200, happiness: 1 }, outcome: 'Artefatos valiosos são vendidos aos colecionadores.' }] },

  { key: 'praga_agricola', icon: '🐛', title: 'Praga Agrícola', weight: CURATED_WEIGHT, category: 'economia',
    text: 'Insetos destroem parte das plantações do reino.',
    options: [
      { key: 'combater', label: 'Combater a praga (80 ouro)', successChance: 0.7,
        effect: { gold: -80, food: -50 }, outcome: 'A praga é controlada a tempo.',
        failureEffect: { gold: -80, food: -180 }, failureOutcome: 'Mesmo com o combate, a praga já havia se espalhado demais.' },
      { key: 'ignorar', label: 'Deixar a natureza seguir seu curso', effect: { food: -200 }, outcome: 'A colheita é seriamente prejudicada.' },
    ] },

  { key: 'refugiados', icon: '🚶', title: 'Refugiados à Porta', weight: CURATED_WEIGHT, category: 'populacao',
    text: 'Um grupo de refugiados pede abrigo dentro das muralhas do reino.',
    options: [
      { key: 'acolher', label: 'Acolher os refugiados', effect: { population: 30, food: -80, happiness: 1 }, outcome: 'Os recém-chegados juntam-se ao reino, gratos.' },
      { key: 'recusar', label: 'Recusar a entrada', effect: { happiness: -2, stability: 1 }, outcome: 'Os refugiados seguem viagem; alguns questionam a decisão.' },
    ] },

  { key: 'torneio', icon: '🏹', title: 'Torneio Real', weight: CURATED_WEIGHT, category: 'militar',
    text: 'Um cavaleiro propõe organizar um torneio para entreter o povo.',
    options: [
      { key: 'organizar', label: 'Organizar o torneio (120 ouro)', effect: { gold: -120, happiness: 4, stability: 1 }, outcome: 'O torneio atrai visitantes e alegra o reino.' },
      { key: 'recusar', label: 'Recusar por ora', effect: {}, outcome: 'O cavaleiro segue para outro reino.' },
    ] },

  { key: 'caravana_perdida', icon: '🧭', title: 'Caravana Perdida', weight: CURATED_WEIGHT, category: 'exploracao',
    text: 'Uma caravana perdida é encontrada nos arredores do território, carregada de mercadorias.',
    autoResolve: true,
    options: [{ key: 'ok', label: 'Resgatar', effect: { gold: 120, wood: 40 }, outcome: 'A caravana é escoltada em segurança até a capital, grata pela ajuda.' }] },

  { key: 'tempestade', icon: '⛈️', title: 'Tempestade Forte', weight: CURATED_WEIGHT, category: 'ambiental',
    text: 'Uma tempestade severa danifica estruturas e estradas.',
    options: [
      { key: 'reparar', label: 'Reparar rapidamente (100 ouro)', successChance: 0.75,
        effect: { gold: -100 }, outcome: 'Os reparos são concluídos sem maiores transtornos.',
        failureEffect: { gold: -100, happiness: -2, stability: -1 }, failureOutcome: 'Os reparos custam o ouro, mas os danos eram maiores do que pareciam — a população ainda sente o impacto.' },
      { key: 'esperar', label: 'Deixar para depois', effect: { happiness: -2, stability: -1 }, outcome: 'Os danos incomodam a população por semanas.' },
    ] },

  { key: 'surto_mana', icon: '🔮', title: 'Surto de Mana', weight: CURATED_WEIGHT, category: 'magia',
    text: 'Uma anomalia mágica libera uma onda de energia arcana sobre o reino.',
    options: [
      { key: 'canalizar', label: 'Canalizar a energia com os magos', effect: { mana: 40, happiness: 1 }, outcome: 'Os magos capturam a energia com sucesso.' },
      { key: 'conter', label: 'Conter o surto por segurança', effect: { mana: 10, stability: 1 }, outcome: 'O surto é contido antes de causar danos.' },
    ] },

  { key: 'gangue_capturada', icon: '🚔', title: 'Gangue Capturada', weight: CURATED_WEIGHT, category: 'crime',
    text: 'A guarda captura uma gangue que operava contrabando na capital.',
    autoResolve: true,
    options: [{ key: 'ok', label: 'Julgar', effect: { gold: 60, stability: 2 }, outcome: 'Os bens confiscados reforçam o tesouro real.' }] },
];

// ------------------------------------------------------------------
// CAMADA 2 — Gerador combinatorio (assunto x desfecho), por categoria.
// Produz 200+ eventos por categoria sem escrever cada um a mao.
// ------------------------------------------------------------------
const generated = [];

function genericChoices(effectA, textA, effectB, textB) {
  return [
    { key: 'a', label: textA.label, effect: effectA, outcome: textA.outcome },
    { key: 'b', label: textB.label, effect: effectB, outcome: textB.outcome },
  ];
}

function addGenerated(category, icon, subjects, outcomes) {
  subjects.forEach((subject, si) => {
    outcomes.forEach((outcome, oi) => {
      const key = `gen_${category}_${si}_${oi}`;
      const title = outcome.title(subject);
      const text = outcome.text(subject);
      if (outcome.choices) {
        generated.push({
          key, icon: outcome.icon || icon, title, category, weight: GENERATED_WEIGHT, text,
          options: outcome.choices.map((c, ci) => ({ key: `o${ci}`, label: c.label, effect: c.effect, outcome: c.outcome(subject) })),
        });
      } else {
        generated.push({
          key, icon: outcome.icon || icon, title, category, weight: GENERATED_WEIGHT, text, autoResolve: true,
          options: [{ key: 'ok', label: 'Registrar', effect: outcome.effect || {}, outcome: outcome.outcomeText(subject) }],
        });
      }
    });
  });
}

// --- POPULAÇÃO (nomes x acontecimentos de vida) ---
const CITIZEN_NAMES = [
  'Elandra', 'Miriel', 'Sansa', 'Brienne', 'Elowen', 'Isolde', 'Rowena', 'Seraphina', 'Talia', 'Vesper',
  'Bram', 'Cedric', 'Doran', 'Edric', 'Garrick', 'Hollis', 'Ivor', 'Joren', 'Kellan', 'Lucan',
  'Magnus', 'Osric', 'Quinlan', 'Roderic', 'Thaddeus', 'Wren', 'Yselle', 'Ophira', 'Nerys', 'Calantha',
];
const POP_OUTCOMES = [
  { title: s => `${s} teve um Filho`, text: s => `A família de ${s} celebra a chegada de um novo membro.`, effect: { happiness: 1 }, outcomeText: s => `${s} recebe os parabéns dos vizinhos.` },
  { title: s => `Casamento de ${s}`, text: s => `${s} se casa em uma pequena cerimônia na capital.`, effect: { happiness: 1 }, outcomeText: () => 'A união é celebrada com um brinde.' },
  { title: s => `${s} foi Promovido`, text: s => `${s} recebeu uma promoção em seu ofício.`, effect: {}, outcomeText: s => `${s} agradece publicamente ao reino.` },
  { title: s => `${s} Mudou de Profissão`, text: s => `${s} decidiu abandonar seu ofício antigo por um novo caminho.`, effect: {}, outcomeText: () => 'A mudança é bem recebida pela comunidade.' },
  { title: s => `${s} Ficou Doente`, text: s => `${s} contraiu uma doença leve, mas está sendo cuidado(a).`, effect: { happiness: -1 }, outcomeText: () => 'Os curandeiros locais cuidam do caso.' },
  { title: s => `${s} se Recuperou`, text: s => `${s} se recuperou completamente de uma doença recente.`, effect: { happiness: 1 }, outcomeText: () => 'A notícia alivia a família.' },
  { title: s => `${s} Faleceu de Velhice`, text: s => `${s} faleceu pacificamente após uma vida longa.`, effect: { population: -1 }, outcomeText: () => 'O reino presta suas condolências.' },
  { title: s => `${s} Faleceu em Acidente`, text: s => `${s} morreu em um acidente de trabalho.`, effect: { population: -1, happiness: -1 }, outcomeText: () => 'A comunidade lamenta a perda.' },
  { title: s => `${s} Deixou o Reino`, text: s => `${s} partiu em busca de melhores oportunidades em outras terras.`, effect: { population: -1 }, outcomeText: () => 'Poucos souberam da partida.' },
  { title: s => `${s} Chegou ao Reino`, text: s => `${s} chegou à capital buscando uma vida nova.`, effect: { population: 1 }, outcomeText: () => 'É recebido(a) com cautela, mas hospitalidade.' },
  { title: s => `${s} Teve uma Ideia Brilhante`, text: s => `${s} propôs uma melhoria simples que agradou os vizinhos.`, effect: { happiness: 1 }, outcomeText: () => 'A ideia se espalha pela vizinhança.' },
  { title: s => `${s} Brigou com um Vizinho`, text: s => `${s} teve uma discussão pública que chamou atenção.`, effect: { happiness: -1 }, outcomeText: () => 'A guarda local intervém e acalma os ânimos.' },
  { title: s => `${s} Ajudou um Estranho`, text: s => `${s} auxiliou um viajante perdido nas ruas da capital.`, effect: { happiness: 1 }, outcomeText: () => 'O gesto é lembrado com carinho.' },
  { title: s => `${s} Teve um Sonho Estranho`, text: s => `${s} conta ter sonhado com presságios sobre o reino.`, effect: {}, outcomeText: () => 'Poucos levam o sonho a sério — por enquanto.' },
  { title: s => `Aniversário de ${s}`, text: s => `${s} celebra mais um ano de vida junto à família.`, effect: {}, outcomeText: () => 'Uma pequena festa é realizada.' },
  { title: s => `${s} Perdeu um Familiar`, text: s => `${s} está de luto pela perda de um ente querido.`, effect: { happiness: -1 }, outcomeText: () => 'Os vizinhos oferecem apoio.' },
  { title: s => `${s} Encontrou Trabalho`, text: s => `${s} finalmente conseguiu um emprego estável.`, effect: { happiness: 1 }, outcomeText: () => 'A notícia anima a família.' },
  { title: s => `${s} Ficou Desempregado`, text: s => `${s} perdeu seu posto de trabalho recentemente.`, effect: { happiness: -1 }, outcomeText: () => 'Busca por uma nova oportunidade.' },
  { title: s => `${s} Fez uma Doação`, text: s => `${s} doou parte de seus bens para os mais necessitados.`, effect: { happiness: 1 }, outcomeText: () => 'O gesto generoso é elogiado.' },
  { title: s => `${s} foi Ferido`, text: s => `${s} se feriu levemente em um acidente doméstico.`, effect: { happiness: -1 }, outcomeText: () => 'Já está em recuperação.' },
  { title: s => `${s} Pede Ajuda ao Reino`, text: s => `${s} está passando por dificuldades e pede apoio das autoridades.`,
    choices: [
      { label: 'Conceder ajuda financeira', effect: { gold: -30, happiness: 2 }, outcome: () => 'O apoio é recebido com gratidão.' },
      { label: 'Recusar o pedido', effect: { happiness: -1 }, outcome: () => 'O pedido é negado; o descontentamento cresce um pouco.' },
    ] },
];
addGenerated('populacao', '👤', CITIZEN_NAMES, POP_OUTCOMES);

// --- ECONOMIA (recursos x situações de mercado) ---
const RESOURCE_LABELS = ['ouro', 'comida', 'madeira', 'pedra', 'ferro', 'cristais', 'carvão', 'cobre', 'prata', 'mármore', 'mana'];
const ECON_OUTCOMES = [
  { title: r => `Alta no Preço do ${cap(r)}`, text: r => `O preço do ${r} subiu no mercado regional.`, effect: {}, outcomeText: () => 'Os comerciantes ajustam suas tabelas.' },
  { title: r => `Escassez de ${cap(r)}`, text: r => `A oferta de ${r} caiu drasticamente esta semana.`, effect: {}, outcomeText: () => 'O reino busca alternativas.' },
  { title: r => `Excedente de ${cap(r)}`, text: r => `A produção de ${r} superou as expectativas.`, effect: {}, outcomeText: () => 'Os armazéns recebem o excedente.' },
  { title: r => `Comerciante Interessado em ${cap(r)}`, text: r => `Um mercador ofereceu um bom preço por ${r}.`, effect: { gold: 40 }, outcomeText: () => 'A negociação rende um pequeno lucro.' },
  { title: r => `Contrabando de ${cap(r)} Apreendido`, text: r => `A guarda apreendeu um carregamento ilegal de ${r}.`, effect: { gold: 30 }, outcomeText: () => 'O confisco reforça o tesouro real.' },
  { title: r => `Mercado de ${cap(r)} Aquecido`, text: r => `A demanda por ${r} aumentou entre os reinos vizinhos.`, effect: { gold: 20 }, outcomeText: () => 'Os mercadores locais lucram com a alta.' },
  { title: r => `Falsificação de ${cap(r)} Descoberta`, text: r => `Um lote falsificado de ${r} foi identificado a tempo.`, effect: {}, outcomeText: () => 'O responsável é multado.' },
  { title: r => `Rota Comercial de ${cap(r)} Aberta`, text: r => `Uma nova rota facilita o transporte de ${r}.`, effect: {}, outcomeText: () => 'O comércio local se beneficia.' },
  { title: r => `Investidor Interessado em ${cap(r)}`, text: r => `Um nobre estrangeiro propôs investir na produção de ${r}.`, effect: { gold: 50 }, outcomeText: () => 'O investimento é bem-vindo.' },
  { title: r => `Taxação sobre ${cap(r)} Revisada`, text: r => `O conselho revisou as taxas cobradas sobre ${r}.`, effect: {}, outcomeText: () => 'A mudança passa despercebida pela maioria.' },
  { title: r => `Leilão de ${cap(r)}`, text: r => `Um leilão de ${r} atraiu compradores de longe.`, effect: { gold: 35 }, outcomeText: () => 'O leilão rende bons lucros ao reino.' },
  { title: r => `Perda de Estoque de ${cap(r)}`, text: r => `Um erro de armazenamento causou perda parcial de ${r}.`, effect: {}, outcomeText: () => 'Os responsáveis revisam os procedimentos.' },
  { title: r => `Feira de ${cap(r)}`, text: r => `Uma pequena feira dedicada ao comércio de ${r} atraiu visitantes.`, effect: { happiness: 1 }, outcomeText: () => 'O evento anima o povo.' },
  { title: r => `Disputa Comercial por ${cap(r)}`, text: r => `Dois mercadores locais disputam o controle do comércio de ${r}.`, effect: {}, outcomeText: () => 'O conselho medeia a disputa.' },
  { title: r => `Doação de ${cap(r)}`, text: r => `Um nobre generoso doou ${r} para os cofres reais.`, effect: { happiness: 1 }, outcomeText: () => 'O gesto é bem recebido.' },
  { title: r => `Auditoria de ${cap(r)}`, text: r => `Os administradores revisaram os registros de ${r}.`, effect: {}, outcomeText: () => 'Nenhuma irregularidade foi encontrada.' },
  { title: r => `Nova Técnica de Extração de ${cap(r)}`, text: r => `Artesãos locais propuseram uma técnica melhor para lidar com ${r}.`, effect: {}, outcomeText: () => 'A ideia será avaliada pelo conselho.' },
  { title: r => `Roubo de ${cap(r)}`, text: r => `Um pequeno roubo de ${r} foi reportado no mercado.`, effect: {}, outcomeText: () => 'A guarda investiga o caso.' },
  { title: r => `Proposta de Taxação sobre ${cap(r)}`, text: r => `O conselho propõe uma nova taxa sobre o comércio de ${r}.`,
    choices: [
      { label: 'Aprovar a taxa (+ouro, -felicidade)', effect: { gold: 60, happiness: -2 }, outcome: () => 'A taxa entra em vigor, rendendo mais ao tesouro.' },
      { label: 'Rejeitar a taxa', effect: { happiness: 1 }, outcome: () => 'O povo agradece a decisão.' },
    ] },
];
addGenerated('economia', '💰', RESOURCE_LABELS, ECON_OUTCOMES);

// --- CONSTRUÇÃO (nomes de construções x pequenos acontecimentos) ---
const Buildings = require('./buildingsCatalog');
const BUILDING_NAMES = Buildings.BUILDINGS.filter(b => !b.expansion).map(b => b.name); // modelos genéricos só para as construções originais (a expansão autoral não infla os eventos nem dilui o conteúdo bom)
const CONSTR_OUTCOMES = [
  { title: b => `Atraso na Obra: ${b}`, text: b => `Chuvas atrasaram a construção de ${b}.`, effect: {}, outcomeText: () => 'Os trabalhadores retomam assim que possível.' },
  { title: b => `Acidente Leve em ${b}`, text: b => `Um pequeno acidente ocorreu durante a obra de ${b}.`, effect: { happiness: -1 }, outcomeText: () => 'Os feridos recebem cuidados básicos.' },
  { title: b => `Doação de Material para ${b}`, text: b => `Um morador doou materiais extras para a obra de ${b}.`, effect: { happiness: 1 }, outcomeText: () => 'O gesto acelera um pouco os trabalhos.' },
  { title: b => `${b} Elogiada pelo Povo`, text: b => `Os moradores elogiaram o design de ${b}.`, effect: { happiness: 1 }, outcomeText: () => 'Os construtores se orgulham do resultado.' },
  { title: b => `Inspeção em ${b}`, text: b => `Administradores locais inspecionaram a obra de ${b}.`, effect: {}, outcomeText: () => 'Tudo está dentro do esperado.' },
  { title: b => `Descoberta Durante Escavação de ${b}`, text: b => `Os construtores encontraram algo curioso ao escavar as fundações de ${b}.`, effect: { gold: 15 }, outcomeText: () => 'O achado é vendido a um colecionador local.' },
  { title: b => `Atraso Crítico em ${b}`, text: b => `A obra de ${b} está seriamente atrasada por falta de materiais.`,
    choices: [
      { label: 'Comprar materiais extras (100 ouro)', effect: { gold: -100 }, outcome: () => 'A obra retoma o ritmo normal.' },
      { label: 'Deixar a obra atrasar', effect: { happiness: -1 }, outcome: () => 'O povo reclama da demora.' },
    ] },
];
addGenerated('construcao', '🏗️', BUILDING_NAMES, CONSTR_OUTCOMES);

// --- PERSONAGENS (papeis x acontecimentos) ---
const { ROLES } = require('./charactersCatalog');
const ROLE_NAMES = ROLES.map(r => r.role).concat(['Governante']);
const CHAR_OUTCOMES = [
  { title: r => `${r} Recebeu Elogios`, text: r => `${r} foi elogiado(a) publicamente por seu trabalho.`, effect: { happiness: 1 }, outcomeText: () => 'A reputação melhora.' },
  { title: r => `${r} Cometeu um Erro`, text: r => `${r} cometeu um pequeno erro administrativo.`, effect: { happiness: -1 }, outcomeText: () => 'O erro é corrigido rapidamente.' },
  { title: r => `${r} Fez uma Nova Amizade`, text: r => `${r} formou uma aliança pessoal com outro membro da corte.`, effect: {}, outcomeText: () => 'A amizade pode ser útil no futuro.' },
  { title: r => `${r} Teve uma Desavença`, text: r => `${r} discordou publicamente de uma decisão do conselho.`, effect: { stability: -1 }, outcomeText: () => 'O desentendimento é resolvido com diplomacia.' },
  { title: r => `${r} Ficou Doente`, text: r => `${r} precisou se afastar temporariamente por motivos de saúde.`, effect: {}, outcomeText: () => 'Está sob os cuidados dos curandeiros.' },
  { title: r => `${r} Teve uma Ideia Brilhante`, text: r => `${r} propôs uma mudança que pode beneficiar o reino.`, effect: { happiness: 1 }, outcomeText: () => 'A ideia será estudada com atenção.' },
  { title: r => `${r} Pediu uma Folga`, text: r => `${r} solicitou um tempo de descanso após meses de trabalho.`, effect: {}, outcomeText: () => 'O pedido é concedido sem problemas.' },
  { title: r => `${r} foi Visto na Taverna`, text: r => `${r} foi visto(a) socializando com o povo em uma taverna local.`, effect: { happiness: 1 }, outcomeText: () => 'O gesto humaniza a figura pública.' },
  { title: r => `${r} Defendeu sua Posição no Conselho`, text: r => `${r} defendeu firmemente sua visão durante uma reunião.`, effect: {}, outcomeText: () => 'O debate é produtivo.' },
  { title: r => `${r} Viajou a Trabalho`, text: r => `${r} partiu em uma breve viagem administrativa.`, effect: {}, outcomeText: () => 'Retorna em poucos dias com novidades.' },
  { title: r => `${r} Recebeu um Presente`, text: r => `${r} recebeu um presente de um admirador anônimo.`, effect: { happiness: 1 }, outcomeText: () => 'O gesto é motivo de fofoca na corte.' },
  { title: r => `${r} Enfrentou Críticas`, text: r => `${r} foi criticado(a) por parte da população.`, effect: { happiness: -1 }, outcomeText: () => 'As críticas são ouvidas com atenção.' },
  { title: r => `${r} Pede uma Promoção`, text: r => `${r} solicita formalmente uma promoção de cargo.`,
    choices: [
      { label: 'Conceder a promoção', effect: { happiness: 1, stability: 1 }, outcome: () => 'A promoção é celebrada e motiva os demais.' },
      { label: 'Negar por ora', effect: { happiness: -1 }, outcome: () => 'A recusa causa um leve desconforto.' },
    ] },
];
addGenerated('personagens', '🧑', ROLE_NAMES, CHAR_OUTCOMES);

// --- POLÍTICA (governos x situações políticas) ---
const { GOVERNMENTS } = require('./governmentsCatalog');
const GOV_NAMES = GOVERNMENTS.map(g => g.name);
const POLIT_OUTCOMES = [
  { title: g => `Debate sobre ${g}`, text: g => `O conselho debateu os rumos do sistema de ${g}.`, effect: {}, outcomeText: () => 'Nenhuma mudança imediata foi decidida.' },
  { title: g => `Proposta de Reforma em ${g}`, text: g => `Um conselheiro propôs pequenos ajustes ao sistema de ${g}.`, effect: {},
    choices: true,
    outcomeText: () => '' },
  { title: g => `Elogios ao Sistema de ${g}`, text: g => `Estudiosos elogiaram publicamente o funcionamento de ${g}.`, effect: { happiness: 1 }, outcomeText: () => 'A opinião pública melhora.' },
  { title: g => `Crítica ao Sistema de ${g}`, text: g => `Alguns setores criticaram os efeitos de ${g}.`, effect: { happiness: -1 }, outcomeText: () => 'O conselho promete ouvir as críticas.' },
  { title: g => `Apoio Inesperado a ${g}`, text: g => `Um grupo influente declarou apoio ao sistema de ${g}.`, effect: { stability: 1 }, outcomeText: () => 'A legitimidade do governo aumenta.' },
  { title: g => `Escândalo Evitado em ${g}`, text: g => `Uma possível crise dentro do sistema de ${g} foi contida a tempo.`, effect: {}, outcomeText: () => 'Poucos souberam do ocorrido.' },
  { title: g => `Estudo Comparado sobre ${g}`, text: g => `Estudiosos estrangeiros vieram estudar o sistema de ${g} do reino.`, effect: { happiness: 1 }, outcomeText: () => 'O reino ganha prestígio acadêmico.' },
  { title: g => `Tensão Interna sobre ${g}`, text: g => `Facções internas discordam sobre os rumos de ${g}.`, effect: { stability: -1 }, outcomeText: () => 'O conselho tenta apaziguar os ânimos.' },
  { title: g => `Celebração do Sistema de ${g}`, text: g => `Um aniversário simbólico do sistema de ${g} é celebrado.`, effect: { happiness: 1 }, outcomeText: () => 'O povo participa das celebrações.' },
  { title: g => `Relatório sobre ${g}`, text: g => `Administradores compilaram um relatório sobre a eficácia de ${g}.`, effect: {}, outcomeText: () => 'O relatório será arquivado para consulta futura.' },
  { title: g => `Delegação Estrangeira Estuda ${g}`, text: g => `Diplomatas de outro reino vieram entender como funciona ${g}.`, effect: { happiness: 1 }, outcomeText: () => 'O prestígio diplomático do reino aumenta.' },
];
POLIT_OUTCOMES.forEach((o) => {
  if (o.choices) {
    o.choices = [
      { label: 'Aprovar a reforma', effect: { stability: 1, happiness: -1 }, outcome: () => 'A reforma é aprovada, dividindo opiniões.' },
      { label: 'Rejeitar a reforma', effect: { stability: -1, happiness: 1 }, outcome: () => 'A rejeição agrada aos tradicionalistas.' },
    ];
  }
});
addGenerated('politica', '🏛️', GOV_NAMES, POLIT_OUTCOMES);

// --- MILITAR (unidades x situações) ---
const { UNITS } = require('./militaryUnitsCatalog');
const UNIT_NAMES = UNITS.map(u => u.name);
const MILIT_OUTCOMES = [
  { title: u => `Treinamento Intenso: ${u}`, text: u => `As tropas de ${u} passaram por um treinamento rigoroso.`, effect: {}, outcomeText: () => 'A disciplina das tropas melhora.' },
  { title: u => `Moral Elevada entre ${u}`, text: u => `As tropas de ${u} estão com o moral em alta.`, effect: { happiness: 1 }, outcomeText: () => 'O entusiasmo se espalha pelo quartel.' },
  { title: u => `Deserção Evitada em ${u}`, text: u => `Um caso de deserção entre ${u} foi resolvido a tempo.`, effect: {}, outcomeText: () => 'O soldado permanece nas fileiras.' },
  { title: u => `Exercício de Patrulha: ${u}`, text: u => `Uma patrulha de ${u} percorreu as fronteiras sem incidentes.`, effect: {}, outcomeText: () => 'Tudo tranquilo nas redondezas.' },
  { title: u => `Equipamento de ${u} Revisado`, text: u => `O equipamento das tropas de ${u} foi inspecionado e revisado.`, effect: {}, outcomeText: () => 'As tropas seguem bem equipadas.' },
  { title: u => `Veterano de ${u} Promovido`, text: u => `Um veterano entre ${u} foi promovido por bravura.`, effect: { happiness: 1 }, outcomeText: () => 'A promoção inspira os demais.' },
  { title: u => `Ferimento Leve em ${u}`, text: u => `Um integrante de ${u} se feriu durante o treinamento.`, effect: { happiness: -1 }, outcomeText: () => 'Já está em recuperação.' },
  { title: u => `Recrutamento de ${u} Bem-sucedido`, text: u => `Novos recrutas se juntaram às fileiras de ${u}.`, effect: {}, outcomeText: () => 'O quartel recebe os novatos.' },
  { title: u => `Falta de Suprimentos para ${u}`, text: u => `As tropas de ${u} enfrentaram uma escassez temporária de suprimentos.`, effect: { happiness: -1 }, outcomeText: () => 'O problema é resolvido em poucos dias.' },
  { title: u => `Desfile de ${u}`, text: u => `Um desfile das tropas de ${u} animou a população.`, effect: { happiness: 1 }, outcomeText: () => 'O povo aplaude a demonstração de força.' },
  { title: u => `Rivalidade entre ${u} e Outra Unidade`, text: u => `Uma rivalidade amistosa surgiu entre ${u} e outra unidade.`, effect: {}, outcomeText: () => 'A competição melhora o desempenho de ambos.' },
  { title: u => `Pedido de Reforço para ${u}`, text: u => `Os comandantes pedem mais recursos para equipar as tropas de ${u}.`,
    choices: [
      { label: 'Atender o pedido (80 ouro)', effect: { gold: -80, stability: 1 }, outcome: () => 'As tropas ficam mais bem equipadas.' },
      { label: 'Negar o pedido', effect: { stability: -1 }, outcome: () => 'O moral das tropas cai um pouco.' },
    ] },
];
addGenerated('militar', '⚔️', UNIT_NAMES, MILIT_OUTCOMES);

// --- CIDADE (locais genéricos x acontecimentos urbanos) ---
const CITY_PLACES = [
  'Bairro Norte', 'Bairro Sul', 'Distrito Comercial', 'Praça Central', 'Bairro dos Artesãos',
  'Distrito Portuário', 'Bairro Nobre', 'Mercado Central', 'Distrito dos Templos', 'Bairro Operário',
  'Ruela dos Ferreiros', 'Avenida Principal', 'Distrito Universitário', 'Bairro dos Pescadores', 'Vila Baixa',
  'Colina do Castelo', 'Distrito das Guildas', 'Bairro Novo', 'Feira Popular', 'Muralha Leste',
];
const CITY_OUTCOMES = [
  { title: p => `Festival em ${p}`, text: p => `Um pequeno festival espontâneo animou ${p}.`, effect: { happiness: 1 }, outcomeText: () => 'A alegria contagia os moradores.' },
  { title: p => `Protesto em ${p}`, text: p => `Moradores de ${p} se reuniram para protestar por melhorias.`, effect: { happiness: -1 }, outcomeText: () => 'As autoridades prometem avaliar a situação.' },
  { title: p => `Reparo de Rua em ${p}`, text: p => `As estradas de ${p} passaram por reparos.`, effect: {}, outcomeText: () => 'O trânsito de mercadorias melhora.' },
  { title: p => `Chegada de Artesãos em ${p}`, text: p => `Novos artesãos se instalaram em ${p}.`, effect: {}, outcomeText: () => 'O comércio local se diversifica.' },
  { title: p => `Superlotação em ${p}`, text: p => `${p} está enfrentando superlotação temporária.`, effect: { happiness: -1 }, outcomeText: () => 'O conselho estuda soluções habitacionais.' },
  { title: p => `Descoberta em ${p}`, text: p => `Trabalhadores encontraram algo interessante enquanto escavavam em ${p}.`, effect: { gold: 20 }, outcomeText: () => 'O achado é vendido a bom preço.' },
  { title: p => `Casamento Popular em ${p}`, text: p => `Um casamento animado reuniu vizinhos em ${p}.`, effect: { happiness: 1 }, outcomeText: () => 'A celebração dura até tarde da noite.' },
  { title: p => `Falta de Água em ${p}`, text: p => `${p} enfrentou uma escassez temporária de água limpa.`, effect: { happiness: -1 }, outcomeText: () => 'O problema é resolvido rapidamente.' },
  { title: p => `Visita de Nobre a ${p}`, text: p => `Um nobre visitante passeou por ${p}, impressionado.`, effect: { happiness: 1 }, outcomeText: () => 'O prestígio do bairro aumenta.' },
  { title: p => `Pequeno Incêndio em ${p}`, text: p => `Um pequeno incêndio foi controlado rapidamente em ${p}.`, effect: {}, outcomeText: () => 'Os danos foram mínimos.' },
  { title: p => `Investimento Privado em ${p}`, text: p => `Um comerciante investiu na infraestrutura de ${p}.`, effect: { happiness: 1 }, outcomeText: () => 'A região se beneficia da melhoria.' },
  { title: p => `Torneio Local em ${p}`, text: p => `Um pequeno torneio popular foi realizado em ${p}.`, effect: { happiness: 1 }, outcomeText: () => 'Os vencedores são celebrados como heróis locais.' },
  { title: p => `Moradores de ${p} Pedem Melhorias`, text: p => `Os moradores de ${p} pedem investimento em infraestrutura local.`,
    choices: [
      { label: 'Investir na região (120 ouro)', effect: { gold: -120, happiness: 3 }, outcome: () => 'A região melhora visivelmente.' },
      { label: 'Adiar o investimento', effect: { happiness: -1 }, outcome: () => 'Os moradores ficam frustrados com a demora.' },
    ] },
];
addGenerated('cidade', '🏘️', CITY_PLACES, CITY_OUTCOMES);

// --- MAGIA (escolas x acontecimentos arcanos) ---
const MAGIC_SCHOOLS = [
  'Fogo', 'Água', 'Gelo', 'Terra', 'Vento', 'Raio', 'Natureza', 'Luz', 'Trevas', 'Espírito',
  'Veneno', 'Metal', 'Gravidade', 'Sangue', 'Tempo', 'Espaço', 'Arcana', 'Cósmica', 'Ilusão', 'Invocação',
];
const MAGIC_OUTCOMES = [
  { title: s => `Avanço na Escola de ${s}`, text: s => `Magos da escola de ${s} fizeram um pequeno avanço em suas pesquisas.`, effect: { mana: 8 }, outcomeText: () => 'O conhecimento arcano do reino cresce.' },
  { title: s => `Feitiço de ${s} Falhou`, text: s => `Um experimento com magia de ${s} não saiu como planejado.`, effect: { happiness: -1 }, outcomeText: () => 'Ninguém se feriu gravemente.' },
  { title: s => `Cristal de ${s} Encontrado`, text: s => `Um cristal imbuído com energia de ${s} foi encontrado.`, effect: { crystals: 5 }, outcomeText: () => 'O cristal é levado à torre arcana.' },
  { title: s => `Mago de ${s} Chegou ao Reino`, text: s => `Um mago especializado em ${s} pediu para se juntar ao reino.`, effect: { happiness: 1 }, outcomeText: () => 'É bem recebido pela academia local.' },
  { title: s => `Anomalia de ${s}`, text: s => `Uma pequena anomalia mágica de ${s} foi detectada e contida.`, effect: {}, outcomeText: () => 'Os magos monitoram a situação de perto.' },
  { title: s => `Bênção de ${s}`, text: s => `Uma bênção associada à magia de ${s} trouxe boa sorte ao reino.`, effect: { happiness: 1 }, outcomeText: () => 'O povo vê isso como um bom presságio.' },
  { title: s => `Maldição Leve de ${s}`, text: s => `Um pequeno incidente ligado à magia de ${s} preocupou os moradores.`, effect: { happiness: -1 }, outcomeText: () => 'Os sacerdotes arcanos resolvem a situação.' },
  { title: s => `Ritual de ${s} Concluído`, text: s => `Um ritual da escola de ${s} foi concluído com sucesso.`, effect: { mana: 12 }, outcomeText: () => 'A energia acumulada é armazenada com segurança.' },
  { title: s => `Aluno Promissor em ${s}`, text: s => `Um jovem aluno se destacou nos estudos de ${s}.`, effect: { happiness: 1 }, outcomeText: () => 'A academia celebra o talento.' },
  { title: s => `Artefato de ${s} Descoberto`, text: s => `Um artefato antigo ligado à escola de ${s} foi desenterrado.`, effect: { gold: 40 }, outcomeText: () => 'O artefato é vendido a um colecionador.' },
  { title: s => `Debate Acadêmico sobre ${s}`, text: s => `Estudiosos debateram os limites da magia de ${s}.`, effect: {}, outcomeText: () => 'O debate enriquece o conhecimento local.' },
  { title: s => `Ritual Perigoso de ${s} Proposto`, text: s => `Magos propõem um ritual arriscado da escola de ${s} em troca de grande poder.`,
    choices: [
      { label: 'Autorizar o ritual', effect: { mana: 30, happiness: -1 }, outcome: () => 'O ritual é um sucesso, mas deixa o povo apreensivo.' },
      { label: 'Proibir o ritual', effect: { happiness: 1 }, outcome: () => 'A proibição é vista como prudente.' },
    ] },
];
addGenerated('magia', '🔮', MAGIC_SCHOOLS, MAGIC_OUTCOMES);

// --- CRIME (tipos de crime x desfechos) ---
const CRIME_TYPES = [
  'Roubo', 'Furto', 'Assassinato', 'Fraude', 'Contrabando', 'Corrupção', 'Suborno', 'Extorsão',
  'Vandalismo', 'Briga de Rua', 'Falsificação', 'Comércio Ilegal', 'Tráfico', 'Espionagem', 'Traição', 'Sabotagem', 'Invasão de Propriedade',
];
const CRIME_OUTCOMES = [
  { title: c => `Caso de ${c} Resolvido`, text: c => `A guarda resolveu rapidamente um caso de ${c}.`, effect: { stability: 1 }, outcomeText: () => 'A população se sente mais segura.' },
  { title: c => `Suspeito de ${c} Preso`, text: c => `Um suspeito envolvido em ${c} foi capturado.`, effect: { stability: 1 }, outcomeText: () => 'O caso segue para julgamento.' },
  { title: c => `Investigação de ${c} sem Pistas`, text: c => `A investigação sobre um caso de ${c} não encontrou pistas ainda.`, effect: { stability: -1 }, outcomeText: () => 'A guarda promete continuar investigando.' },
  { title: c => `Testemunha de ${c} Encontrada`, text: c => `Uma testemunha se apresentou em um caso de ${c}.`, effect: {}, outcomeText: () => 'O depoimento ajuda a investigação.' },
  { title: c => `Onda de ${c} Preocupa Moradores`, text: c => `Casos recentes de ${c} deixaram os moradores em alerta.`, effect: { happiness: -1, stability: -1 }, outcomeText: () => 'A guarda reforça o patrulhamento.' },
  { title: c => `Julgamento por ${c}`, text: c => `Um julgamento por ${c} foi concluído no tribunal local.`, effect: {}, outcomeText: () => 'A sentença é aceita pela maioria.' },
  { title: c => `Tentativa de ${c} Frustrada`, text: c => `A guarda impediu uma tentativa de ${c} antes que causasse dano.`, effect: { stability: 1 }, outcomeText: () => 'A ação rápida é elogiada.' },
  { title: c => `Rede de ${c} Desmantelada`, text: c => `Uma pequena rede criminosa ligada a ${c} foi desmantelada.`, effect: { gold: 30, stability: 1 }, outcomeText: () => 'Os bens apreendidos reforçam o tesouro.' },
  { title: c => `Denúncia Anônima de ${c}`, text: c => `Uma denúncia anônima levou a guarda a investigar um caso de ${c}.`, effect: {}, outcomeText: () => 'A investigação está em andamento.' },
  { title: c => `Perdão Concedido em Caso de ${c}`, text: c => `O governante concedeu perdão em um caso menor de ${c}.`, effect: { happiness: 1, stability: -1 }, outcomeText: () => 'A decisão divide opiniões.' },
  { title: c => `Multa Aplicada por ${c}`, text: c => `Uma multa foi aplicada a um responsável por ${c}.`, effect: { gold: 15 }, outcomeText: () => 'O valor é revertido ao tesouro real.' },
  { title: c => `Reincidência de ${c}`, text: c => `Um caso de reincidência em ${c} preocupa as autoridades.`, effect: { stability: -1 }, outcomeText: () => 'As penas são revisadas para casos futuros.' },
  { title: c => `Julgamento Difícil de ${c}`, text: c => `Um caso complexo de ${c} exige uma decisão do governante.`,
    choices: [
      { label: 'Aplicar pena severa', effect: { stability: 2, happiness: -1 }, outcome: () => 'A punição exemplar reforça a ordem.' },
      { label: 'Aplicar pena branda', effect: { happiness: 1, stability: -1 }, outcome: () => 'A clemência é vista com bons olhos por parte do povo.' },
    ] },
];
addGenerated('crime', '🚨', CRIME_TYPES, CRIME_OUTCOMES);

// --- EXPLORAÇÃO (achados x tipos de terreno) ---
const EXPLORATION_FINDS = [
  'Recursos Valiosos', 'Ruínas Antigas', 'uma Caverna', 'Monstro Adormecido', 'Artefato Misterioso',
  'um Viajante Perdido', 'um Tesouro Enterrado', 'uma Cidade Abandonada', 'um Local Mágico', 'uma Região Perigosa',
];
const EXPLORATION_TERRAINS = [
  'floresta', 'montanha', 'planície', 'deserto', 'pântano', 'tundra', 'selva', 'costa', 'vale', 'colina',
  'região vulcânica', 'região congelada', 'terreno mágico', 'ruínas antigas', 'terras esquecidas', 'litoral rochoso',
  'vale escondido', 'desfiladeiro', 'bosque sombrio', 'planalto', 'gruta profunda',
];
const EXPLORATION_OUTCOMES = [
  { title: (find, terrain) => `Exploradores Encontram ${find}`, text: (find, terrain) => `Uma expedição a uma região de ${terrain} encontrou ${find.toLowerCase()}.`,
    effect: { gold: 25 }, outcomeText: () => 'A descoberta é registrada nos arquivos do reino.' },
];
// gerador especial: achado x terreno (produtos cartesianos com 2 parametros)
EXPLORATION_FINDS.forEach((find, fi) => {
  EXPLORATION_TERRAINS.forEach((terrain, ti) => {
    const key = `gen_exploracao_${fi}_${ti}`;
    generated.push({
      key, icon: '🧭', category: 'exploracao', weight: GENERATED_WEIGHT,
      title: `Exploradores Encontram ${find}`,
      text: `Uma expedição a uma região de ${terrain} encontrou ${find.toLowerCase()}.`,
      autoResolve: true,
      options: [{ key: 'ok', label: 'Registrar', effect: { gold: 20 }, outcome: `A descoberta em terreno de ${terrain} é registrada nos arquivos do reino.` }],
    });
  });
});

function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

// --- AMBIENTAL (terrenos x fenômenos climáticos/naturais) ---
const ENV_TERRAINS = [
  'floresta', 'montanha', 'planície', 'deserto', 'pântano', 'tundra', 'selva', 'costa', 'vale',
  'colina', 'região vulcânica', 'região congelada', 'litoral', 'planalto', 'vale escondido',
];
const ENV_OUTCOMES = [
  { title: t => `Chuva Forte na Região de ${cap(t)}`, text: t => `Chuvas intensas atingiram a região de ${t}.`, effect: {}, outcomeText: () => 'A colheita local se beneficia da umidade.' },
  { title: t => `Vento Forte na Região de ${cap(t)}`, text: t => `Ventos fortes varreram a região de ${t}.`, effect: {}, outcomeText: () => 'Alguns telhados precisam de reparo.' },
  { title: t => `Geada na Região de ${cap(t)}`, text: t => `Uma geada inesperada atingiu a região de ${t}.`, effect: { food: -20 }, outcomeText: () => 'Parte da colheita é perdida.' },
  { title: t => `Céu Limpo sobre ${cap(t)}`, text: t => `Dias de céu limpo favoreceram os trabalhos na região de ${t}.`, effect: { happiness: 1 }, outcomeText: () => 'Os trabalhadores aproveitam o bom tempo.' },
  { title: t => `Nevoeiro na Região de ${cap(t)}`, text: t => `Um denso nevoeiro cobriu a região de ${t} por dias.`, effect: {}, outcomeText: () => 'O transporte foi levemente afetado.' },
  { title: t => `Animais Migrando por ${cap(t)}`, text: t => `Um grupo de animais selvagens foi avistado migrando por ${t}.`, effect: {}, outcomeText: () => 'Caçadores locais aproveitam a oportunidade.' },
  { title: t => `Tremor Leve na Região de ${cap(t)}`, text: t => `Um pequeno tremor foi sentido na região de ${t}.`, effect: { happiness: -1 }, outcomeText: () => 'Nenhum dano significativo foi registrado.' },
  { title: t => `Floração Rara em ${cap(t)}`, text: t => `Uma floração rara embelezou a paisagem de ${t}.`, effect: { happiness: 1 }, outcomeText: () => 'Viajantes vêm apenas para admirar a vista.' },
  { title: t => `Seca Localizada em ${cap(t)}`, text: t => `Uma seca localizada afetou temporariamente ${t}.`, effect: { food: -15 }, outcomeText: () => 'A situação se normaliza em poucos dias.' },
  { title: t => `Aurora Vista sobre ${cap(t)}`, text: t => `Um fenômeno luminoso raro foi avistado sobre ${t}.`, effect: { happiness: 1 }, outcomeText: () => 'O povo interpreta como um bom presságio.' },
  { title: t => `Enchente Leve em ${cap(t)}`, text: t => `Uma enchente leve atingiu partes baixas de ${t}.`, effect: { wood: -20 }, outcomeText: () => 'Os reparos são feitos rapidamente.' },
  { title: t => `Brisa Favorável em ${cap(t)}`, text: t => `Uma brisa constante favoreceu o trabalho nos campos de ${t}.`, effect: { food: 15 }, outcomeText: () => 'A colheita é ligeiramente melhor que o esperado.' },
  { title: t => `Nuvem de Poeira sobre ${cap(t)}`, text: t => `Uma nuvem de poeira cobriu temporariamente ${t}.`, effect: {}, outcomeText: () => 'A visibilidade volta ao normal em breve.' },
  { title: t => `Noite Estrelada em ${cap(t)}`, text: t => `Uma noite particularmente estrelada foi observada em ${t}.`, effect: { happiness: 1 }, outcomeText: () => 'Os moradores se reúnem para observar o céu.' },
];
addGenerated('ambiental', '🌦️', ENV_TERRAINS, ENV_OUTCOMES);

// ------------------------------------------------------------------
// Combinar as duas camadas
// ------------------------------------------------------------------
// ------------------------------------------------------------------
// Etapa 20: eventos com PRAZO (pioram/expiram se ignorados) e eventos
// em CADEIA (um desfecho agenda o proximo capitulo alguns dias depois)
// ------------------------------------------------------------------
const TIMED_CHAIN_EVENTS = [
  { key: 'incendio_urgente', icon: '🔥', title: 'Incêndio na Capital!', weight: CURATED_WEIGHT, category: 'desastre',
    text: 'Um incêndio começou em um bairro da capital. Agir rápido pode salvar mais construções.',
    deadlineDays: 2,
    options: [
      { key: 'combater', label: 'Mobilizar todos para apagar', effect: { gold: -80, stability: 1 }, outcome: 'O incêndio foi controlado rapidamente, com poucos danos.' },
      { key: 'ignorar', label: 'Deixar que se resolva sozinho', effect: { happiness: -1 }, outcome: 'O fogo se apagou sozinho, mas o povo notou a demora.' },
    ],
    expireEffect: { gold: -250, happiness: -4, stability: -2 }, expireText: 'Ninguém agiu a tempo: o incêndio se espalhou e destruiu parte do bairro.' },

  { key: 'doenca_urgente', icon: '🤒', title: 'Surto de Doença', weight: CURATED_WEIGHT, category: 'saude',
    text: 'Uma doença começou a se espalhar entre a população. Uma resposta rápida pode conter o surto.',
    deadlineDays: 3,
    options: [
      { key: 'quarentena', label: 'Impor quarentena', effect: { gold: -60, happiness: -1, stability: 1 }, outcome: 'A quarentena conteve o surto a tempo.' },
      { key: 'tratar', label: 'Tratar os doentes diretamente', effect: { gold: -120 }, outcome: 'O tratamento foi caro, mas eficaz.' },
    ],
    expireEffect: { happiness: -5, stability: -2, population: -15 }, expireText: 'Sem resposta, a doença se espalhou por toda a capital antes de arrefecer.' },

  { key: 'comerciante_estranho', icon: '🧳', title: 'Um Comerciante Estranho Chegou', weight: CURATED_WEIGHT, category: 'comercio',
    text: 'Um comerciante desconhecido pede audiência, carregando uma bagagem pesada e incomum.',
    deadlineDays: 2,
    options: [
      { key: 'receber', label: 'Recebê-lo na corte', effect: { gold: -20 }, outcome: 'Você o recebe com cautela. Ele agradece e promete voltar.', spawnsEvent: 'comerciante_mercadoria_rara', spawnAfterDays: 4 },
      { key: 'recusar', label: 'Recusar audiência', effect: { happiness: 0 }, outcome: 'O comerciante vai embora sem incidentes.' },
    ],
    expireEffect: {}, expireText: 'O comerciante cansou de esperar e partiu para outro reino.' },
  { key: 'comerciante_mercadoria_rara', icon: '📦', title: 'A Mercadoria Rara', weight: CURATED_WEIGHT, category: 'comercio',
    text: 'O comerciante que você recebeu antes retornou: ele carregava uma mercadoria rara e quer vendê-la ao seu reino.',
    deadlineDays: 3,
    options: [
      { key: 'comprar', label: 'Comprar a mercadoria', effect: { gold: -200, happiness: 2 }, outcome: 'A mercadoria rara impressionou a corte.', spawnsEvent: 'comerciante_organizacao_interessada', spawnAfterDays: 6 },
      { key: 'recusar', label: 'Recusar a oferta', effect: {}, outcome: 'Você recusa; o comerciante segue viagem.' },
    ],
    expireEffect: {}, expireText: 'Sem resposta, o comerciante vendeu a mercadoria em outro lugar.' },
  { key: 'comerciante_organizacao_interessada', icon: '🏴', title: 'Uma Organização Quer a Mercadoria', weight: CURATED_WEIGHT, category: 'seguranca',
    text: 'Rumores indicam que uma organização criminosa soube da mercadoria rara comprada e planeja roubá-la.',
    deadlineDays: 2,
    options: [
      { key: 'proteger', label: 'Reforçar a segurança do tesouro', effect: { gold: -100, stability: 1 }, outcome: 'A segurança reforçada afastou os ladrões.' },
      { key: 'arriscar', label: 'Não fazer nada', effect: {}, outcome: 'Nada aconteceu desta vez — mas foi por sorte.' },
    ],
    expireEffect: { gold: -180, happiness: -1 }, expireText: 'A organização criminosa roubou a mercadoria durante a noite.' },

  { key: 'fugitivo_avistado', icon: '🏃', title: 'Fugitivo Avistado', weight: CURATED_WEIGHT, category: 'seguranca',
    text: 'Um criminoso procurado foi avistado nos arredores da capital. Agir rápido aumenta a chance de captura.',
    deadlineDays: 1,
    options: [
      { key: 'perseguir', label: 'Enviar guardas imediatamente', effect: { gold: -40, stability: 1 }, outcome: 'Os guardas alcançaram o fugitivo a tempo.' },
      { key: 'ignorar', label: 'Não priorizar', effect: {}, outcome: 'Os guardas normais cuidarão disso eventualmente.' },
    ],
    expireEffect: { stability: -1 }, expireText: 'O fugitivo ganhou distância e escapou da região.' },

  { key: 'caravana_oportunidade', icon: '🐫', title: 'Caravana com Oportunidade Rara', weight: CURATED_WEIGHT, category: 'comercio',
    text: 'Uma caravana estrangeira oferece um carregamento raro por um preço abaixo do mercado, mas só ficará na região por pouco tempo.',
    deadlineDays: 2,
    options: [
      { key: 'negociar', label: 'Negociar e comprar', effect: { gold: -150, food: 200 }, outcome: 'O negócio foi fechado a tempo, com ótimo proveito.' },
      { key: 'ignorar', label: 'Deixar passar', effect: {}, outcome: 'Você decide não se arriscar.' },
    ],
    expireEffect: {}, expireText: 'A caravana partiu antes que você decidisse — a oportunidade se foi.' },
];
generated.length; // no-op, mantem referencia
const MagicEvents = require('./magicCatalog').GENERATED_MAGIC_EVENTS;

// ------------------------------------------------------------------
// Etapa 25: eventos dinasticos (curados, com prazo/cadeia) + lote procedural
// ------------------------------------------------------------------
const DYNASTIC_CURATED = [
  { key: 'dyn_visita_principe', icon: '🤴', title: 'Um Príncipe Estrangeiro Pede Audiência', weight: CURATED_WEIGHT, category: 'dinastia',
    text: 'Um jovem príncipe de outro reino chegou à capital, interessado em conhecer a corte — e, talvez, a família real.',
    deadlineDays: 3,
    options: [
      { key: 'banquete', label: 'Oferecer um grande banquete', effect: { gold: -120, happiness: 1 }, outcome: 'O banquete encantou o príncipe e a corte.', spawnsEvent: 'dyn_proposta_casamento', spawnAfterDays: 6 },
      { key: 'recepcao_simples', label: 'Recepção simples', effect: { gold: -20 }, outcome: 'A visita foi cordial, sem grandes consequências.' },
    ],
    expireEffect: { stability: -0.5 }, expireText: 'O príncipe se sentiu ignorado e partiu ofendido.' },
  { key: 'dyn_proposta_casamento', icon: '💌', title: 'Proposta de Casamento Real', weight: CURATED_WEIGHT, category: 'dinastia',
    text: 'Depois da visita, o reino do príncipe propõe formalmente uma união entre as duas famílias reais.',
    deadlineDays: 5,
    options: [
      { key: 'aceitar', label: 'Aceitar a proposta', effect: { gold: -150, stability: 1, happiness: 0.5 }, outcome: 'O noivado foi anunciado com festa em toda a capital.', spawnsEvent: 'dyn_festa_real', spawnAfterDays: 8 },
      { key: 'recusar', label: 'Recusar com cortesia', effect: { stability: 0 }, outcome: 'A proposta foi recusada com elegância.' },
    ],
    expireEffect: { stability: -1 }, expireText: 'Sem resposta, a proposta de casamento foi retirada — e a corte estrangeira se ofendeu.' },
  { key: 'dyn_festa_real', icon: '🎊', title: 'Grande Festa Real', weight: CURATED_WEIGHT, category: 'dinastia',
    text: 'A família real celebra o noivado com uma festa que atrai nobres de todo o reino.',
    deadlineDays: 4,
    options: [
      { key: 'luxo', label: 'Gastar sem medida', effect: { gold: -250, happiness: 2.5, stability: 1 }, outcome: 'A festa foi inesquecível e o povo adorou.' },
      { key: 'moderada', label: 'Festa moderada', effect: { gold: -90, happiness: 1 }, outcome: 'Uma festa elegante e contida.' },
    ],
    expireEffect: { happiness: -1 }, expireText: 'Sem preparativos a tempo, a festa foi um fiasco.' },
  { key: 'dyn_irmaos_brigam', icon: '⚔️', title: 'Briga Entre Irmãos Reais', weight: CURATED_WEIGHT, category: 'dinastia',
    text: 'Dois filhos do governante se desentenderam em público, e a corte já toma partido.',
    deadlineDays: 3,
    options: [
      { key: 'mediar', label: 'Mediar pessoalmente', effect: { stability: 1 }, outcome: 'A mediação acalmou os ânimos por ora.' },
      { key: 'punir', label: 'Punir o mais exaltado', effect: { stability: -0.5, happiness: -0.3 }, outcome: 'A punição impôs ordem, mas deixou ressentimento.' },
    ],
    expireEffect: { stability: -2 }, expireText: 'A briga cresceu e a corte se dividiu em facções.' },
  { key: 'dyn_testamento_achado', icon: '📜', title: 'Um Testamento Esquecido', weight: CURATED_WEIGHT, category: 'dinastia',
    text: 'Documentos antigos revelam um testamento esquecido que favorece um ramo distante de uma casa nobre.',
    deadlineDays: 4,
    options: [
      { key: 'honrar', label: 'Honrar o testamento', effect: { stability: 0.5, gold: -60 }, outcome: 'A decisão foi vista como justa pelos nobres.' },
      { key: 'esconder', label: 'Manter em segredo', effect: { stability: -0.5 }, outcome: 'O documento voltou ao arquivo — por enquanto.' },
    ],
    expireEffect: { stability: -1 }, expireText: 'O documento vazou entre os nobres e gerou uma disputa.' },
  { key: 'dyn_heredeiro_recusa', icon: '🚪', title: 'O Herdeiro Recusa o Trono', weight: CURATED_WEIGHT, category: 'dinastia',
    text: 'O herdeiro, cansado das obrigações da corte, declara em voz baixa que talvez não queira governar.',
    deadlineDays: 4,
    options: [
      { key: 'conversar', label: 'Conversar e convencê-lo', effect: { stability: 0.5 }, outcome: 'Depois de uma longa conversa, o herdeiro aceitou seu dever.' },
      { key: 'forcar', label: 'Impor o dever', effect: { stability: -1, happiness: -0.3 }, outcome: 'O herdeiro obedeceu, mas com ressentimento.' },
    ],
    expireEffect: { stability: -1.5 }, expireText: 'A dúvida do herdeiro virou rumor, e a nobreza começou a questionar a sucessão.' },
  { key: 'dyn_familia_reliquia', icon: '🏺', title: 'Uma Família Encontra uma Relíquia', weight: CURATED_WEIGHT, category: 'dinastia',
    text: 'Uma casa nobre desenterrou uma relíquia de seus antepassados e oferece compartilhar a fama com o reino.',
    deadlineDays: 4,
    options: [
      { key: 'exibir', label: 'Exibir a relíquia na capital', effect: { happiness: 1, gold: 60 }, outcome: 'A exibição atraiu visitantes e orgulho.' },
      { key: 'deixar', label: 'Deixá-la com a família', effect: { stability: 0.3 }, outcome: 'A casa ficou agradecida pela confiança.' },
    ],
    expireEffect: {}, expireText: 'A família guardou a relíquia para si.' },
];
function generateDynasticEvents() {
  const subjects = [
    { icon: '👶', text: 'o nascimento de um herdeiro de uma casa nobre', eff: { happiness: 0.8 } },
    { icon: '💍', text: 'um noivado entre duas casas', eff: { stability: 0.6 } },
    { icon: '🕯️', text: 'a morte de um velho patriarca', eff: { stability: -0.5 } },
    { icon: '🏰', text: 'uma disputa de terras entre casas rivais', eff: { stability: -0.8 } },
    { icon: '📜', text: 'uma pendência de herança', eff: { gold: -40 } },
    { icon: '🎂', text: 'o aniversário de um príncipe', eff: { happiness: 0.7 } },
    { icon: '🤫', text: 'um segredo de família', eff: { stability: -0.4 } },
    { icon: '🌹', text: 'um romance entre jovens nobres', eff: { happiness: 0.4 } },
    { icon: '💰', text: 'uma família comerciante em ascensão', eff: { gold: 50 } },
    { icon: '⚔️', text: 'uma velha rivalidade entre famílias militares', eff: { stability: -0.6 } },
  ];
  const verbs = ['Rumores sobre', 'Notícias de', 'Comentários sobre', 'Cartas sobre', 'Alvoroço com', 'Conversas na corte sobre'];
  const out = [];
  for (const s of subjects) for (const v of verbs) {
    out.push({
      key: `dynevt_${v.toLowerCase().replace(/\s+/g, '_')}_${s.text.replace(/[^a-z]+/gi, '_').slice(0, 24)}`.normalize('NFD').replace(/[\u0300-\u036f]/g, ''),
      icon: s.icon, title: `${v} ${s.text}`, category: 'dinastia', weight: 3, text: `${v} ${s.text} circulam pela corte.`,
      options: [
        { key: 'interferir', label: 'Interferir diretamente', effect: s.eff, outcome: 'Sua intervenção teve efeito, para o bem ou para o mal.' },
        { key: 'observar', label: 'Observar e esperar', effect: {}, outcome: 'Você decide não se envolver.' },
      ],
    });
  }
  return out;
}
const DynasticEvents = [...DYNASTIC_CURATED, ...generateDynasticEvents()];

// ------------------------------------------------------------------
// Etapa 26: eventos religiosos (curados com prazo/cadeia + procedurais)
// ------------------------------------------------------------------
const RELIGIOUS_CURATED = [
  { key: 'rel_profeta_surge', icon: '📣', title: 'Um Profeta Surge nas Estradas', weight: CURATED_WEIGHT, category: 'religiao',
    text: 'Um pregador esfarrapado atrai multidões nas estradas, anunciando uma nova mensagem divina.',
    deadlineDays: 3,
    options: [
      { key: 'ouvir', label: 'Recebê-lo e ouvi-lo', effect: { happiness: 0.8, gold: -30 }, outcome: 'O profeta impressionou a corte com sua sinceridade.', spawnsEvent: 'rel_profeta_discipulos', spawnAfterDays: 7 },
      { key: 'expulsar', label: 'Expulsá-lo do reino', effect: { stability: 0.3, happiness: -0.5 }, outcome: 'O profeta partiu, e seus seguidores murmuraram.' },
    ],
    expireEffect: { stability: -0.5 }, expireText: 'Sem resposta, o profeta seguiu pregando livre pelo campo.' },
  { key: 'rel_profeta_discipulos', icon: '🕯️', title: 'Os Discípulos do Profeta', weight: CURATED_WEIGHT, category: 'religiao',
    text: 'O profeta que você ouviu reuniu discípulos fervorosos, e uma nova corrente de fé começa a se formar.',
    deadlineDays: 4,
    options: [
      { key: 'apoiar', label: 'Apoiar o movimento', effect: { gold: -100, happiness: 1.2 }, outcome: 'O movimento cresceu sob sua proteção.', spawnsEvent: 'rel_profeta_cisma', spawnAfterDays: 9 },
      { key: 'vigiar', label: 'Apenas vigiar', effect: {}, outcome: 'Você acompanha o movimento à distância.' },
    ],
    expireEffect: { stability: -0.8 }, expireText: 'O movimento cresceu sem supervisão e começou a desafiar os sacerdotes locais.' },
  { key: 'rel_profeta_cisma', icon: '✂️', title: 'Os Discípulos se Dividem', weight: CURATED_WEIGHT, category: 'religiao',
    text: 'Depois de crescer, o movimento do profeta se rachou: duas facções disputam a herança da mensagem.',
    deadlineDays: 4,
    options: [
      { key: 'mediar', label: 'Mediar a disputa', effect: { gold: -80, stability: 1 }, outcome: 'A mediação evitou um racha violento.' },
      { key: 'deixar', label: 'Deixar que resolvam', effect: { stability: -1 }, outcome: 'As facções se separaram com ressentimento.' },
    ],
    expireEffect: { stability: -2 }, expireText: 'A disputa virou briga de rua entre os fiéis.' },
  { key: 'rel_falso_milagre', icon: '🎭', title: 'Um "Milagre" Suspeito', weight: CURATED_WEIGHT, category: 'religiao',
    text: 'Um sacerdote anuncia um milagre espetacular, mas há quem diga que foi tudo encenado.',
    deadlineDays: 3,
    options: [
      { key: 'investigar', label: 'Investigar discretamente', effect: { gold: -50 }, outcome: 'A investigação trouxe respostas — nem todas agradáveis.' },
      { key: 'celebrar', label: 'Celebrar publicamente', effect: { happiness: 1.5, stability: -0.3 }, outcome: 'O povo festejou, ignorando as dúvidas.' },
    ],
    expireEffect: { happiness: -0.5 }, expireText: 'As dúvidas se espalharam e a fé de muita gente ficou abalada.' },
  { key: 'rel_nobre_converte', icon: '🏰', title: 'Um Nobre Anuncia Sua Conversão', weight: CURATED_WEIGHT, category: 'religiao',
    text: 'Um nobre influente anunciou que abandonará a fé de seus pais por outra religião.',
    deadlineDays: 3,
    options: [
      { key: 'aceitar', label: 'Respeitar a escolha', effect: { stability: -0.3, happiness: 0.3 }, outcome: 'A corte aceitou, a contragosto.' },
      { key: 'pressionar', label: 'Pressioná-lo a recuar', effect: { stability: 0.2, happiness: -0.5 }, outcome: 'O nobre recuou publicamente — mas guardou rancor.' },
    ],
    expireEffect: { stability: -0.4 }, expireText: 'A conversão aconteceu sem qualquer resposta da coroa.' },
  { key: 'rel_sacerdote_corrupto', icon: '🤝', title: 'Sacerdote Acusado de Corrupção', weight: CURATED_WEIGHT, category: 'religiao',
    text: 'Fiéis acusam um sacerdote de desviar as doações do templo.',
    deadlineDays: 3,
    options: [
      { key: 'punir', label: 'Punir o sacerdote', effect: { stability: 0.8, happiness: 0.3 }, outcome: 'A punição restaurou a confiança no clero.' },
      { key: 'abafar', label: 'Abafar o caso', effect: { gold: 60, happiness: -0.8 }, outcome: 'O caso foi abafado — por enquanto.' },
    ],
    expireEffect: { happiness: -1 }, expireText: 'O escândalo explodiu e abalou a confiança no clero.' },
  { key: 'rel_escritura', icon: '📜', title: 'Escrituras Antigas Descobertas', weight: CURATED_WEIGHT, category: 'religiao',
    text: 'Camponeses encontraram pergaminhos antigos num poço seco: parecem textos sagrados de uma fé esquecida.',
    deadlineDays: 4,
    options: [
      { key: 'estudar', label: 'Entregar aos estudiosos', effect: { gold: -70, knowledgePct: 0 }, outcome: 'Os escribas começaram a decifrar os textos.' },
      { key: 'vender', label: 'Vender a colecionadores', effect: { gold: 140 }, outcome: 'Os pergaminhos foram vendidos por um bom preço.' },
    ],
    expireEffect: {}, expireText: 'Os pergaminhos desapareceram do poço.' },
  { key: 'rel_templo_incendio', icon: '🔥', title: 'Incêndio em um Templo', weight: CURATED_WEIGHT, category: 'religiao',
    text: 'Chamas atingiram um templo antigo durante a noite.',
    deadlineDays: 2,
    options: [
      { key: 'combater', label: 'Mobilizar todos para apagar', effect: { gold: -90, happiness: 0.5 }, outcome: 'O templo foi salvo, com poucos danos.' },
      { key: 'esperar', label: 'Esperar o fogo baixar', effect: { happiness: -0.5 }, outcome: 'O fogo baixou, mas parte do templo se perdeu.' },
    ],
    expireEffect: { gold: -160, happiness: -1.5 }, expireText: 'O templo queimou por completo antes que alguém agisse.' },
];
function generateReligiousEvents() {
  const subjects = [
    { icon: '⛪', text: 'a construção de um novo templo', eff: { happiness: 0.6 } }, { icon: '🕯️', text: 'um festival de velas', eff: { happiness: 0.8 } },
    { icon: '📖', text: 'uma nova interpretação das escrituras', eff: { knowledgePct: 0 } }, { icon: '🙏', text: 'uma grande peregrinação', eff: { gold: 60 } },
    { icon: '😇', text: 'um sacerdote exemplar', eff: { stability: 0.5 } }, { icon: '🧘', text: 'um eremita que fez voto de silêncio', eff: { happiness: 0.3 } },
    { icon: '🔥', text: 'um pregador inflamado', eff: { stability: -0.6 } }, { icon: '🏺', text: 'uma suposta relíquia', eff: { gold: 40 } },
    { icon: '🌟', text: 'um sinal no céu', eff: { happiness: 0.7 } }, { icon: '⚖️', text: 'uma disputa entre dois templos', eff: { stability: -0.5 } },
    { icon: '🕊️', text: 'um encontro inter-religioso', eff: { stability: 0.5 } }, { icon: '🧳', text: 'refugiados religiosos', eff: { happiness: -0.3 } },
  ];
  const verbs = ['Rumores sobre', 'Notícias de', 'Discussões sobre', 'Cartas sobre', 'Murmúrios sobre', 'Sermões sobre'];
  const out = [];
  subjects.forEach((s, si) => verbs.forEach((v, vi) => out.push({
    key: `relevt_${si}_${vi}`, icon: s.icon, title: `${v} ${s.text}`, category: 'religiao', weight: 3, text: `${v} ${s.text} animam as conversas nas praças e nos templos.`,
    options: [
      { key: 'participar', label: 'Participar ativamente', effect: s.eff, outcome: 'Sua participação teve efeito, para o bem ou para o mal.' },
      { key: 'observar', label: 'Observar com cautela', effect: {}, outcome: 'Você prefere não se envolver.' },
    ],
  })));
  return out;
}
const ReligiousEvents = [...RELIGIOUS_CURATED, ...generateReligiousEvents()];

// ------------------------------------------------------------------
// Etapa 27: eventos de transporte e infraestrutura
// ------------------------------------------------------------------
const TRANSPORT_CURATED = [
  { key: 'tr_estrada_antiga', icon: '🛤️', title: 'Uma Estrada Antiga Foi Encontrada', weight: CURATED_WEIGHT, category: 'transporte',
    text: 'Camponeses descobriram os restos de uma estrada pavimentada muito antiga, soterrada sob o mato.',
    deadlineDays: 4,
    options: [
      { key: 'restaurar', label: 'Restaurá-la', effect: { gold: -90, happiness: 0.4 }, outcome: 'A estrada antiga voltou a ser usada e agradou os comerciantes.' },
      { key: 'estudar', label: 'Estudar a construção', effect: { gold: -30 }, outcome: 'Engenheiros copiaram as técnicas dos antigos construtores.' },
    ],
    expireEffect: {}, expireText: 'O mato voltou a cobrir a estrada antiga.' },
  { key: 'tr_comerciante_rota', icon: '🧳', title: 'Um Comerciante Oferece uma Rota', weight: CURATED_WEIGHT, category: 'transporte',
    text: 'Um comerciante experiente propõe abrir uma rota regular para o seu reino em troca de proteção na estrada.',
    deadlineDays: 3,
    options: [
      { key: 'aceitar', label: 'Aceitar e proteger a rota', effect: { gold: -60, happiness: 0.5 }, outcome: 'A rota foi aberta e os mercados ficaram mais movimentados.', spawnsEvent: 'tr_rota_prospera', spawnAfterDays: 8 },
      { key: 'recusar', label: 'Recusar', effect: {}, outcome: 'O comerciante seguiu para outro reino.' },
    ],
    expireEffect: {}, expireText: 'O comerciante cansou de esperar e partiu.' },
  { key: 'tr_rota_prospera', icon: '📈', title: 'A Rota Prospera', weight: CURATED_WEIGHT, category: 'transporte',
    text: 'A rota aberta pelo comerciante atraiu outros mercadores, e o movimento cresce. Há uma oportunidade de ampliar o negócio.',
    deadlineDays: 4,
    options: [
      { key: 'investir', label: 'Investir em hospedarias e armazéns', effect: { gold: -150, happiness: 0.6 }, outcome: 'O investimento atraiu ainda mais viajantes.', spawnsEvent: 'tr_bandidos_rota', spawnAfterDays: 7 },
      { key: 'cobrar', label: 'Apenas cobrar pedágio', effect: { gold: 90 }, outcome: 'O pedágio rendeu um bom dinheiro, sem investimento.' },
    ],
    expireEffect: {}, expireText: 'Sem investimento, os mercadores buscaram rotas melhores.' },
  { key: 'tr_bandidos_rota', icon: '🗡️', title: 'Bandidos Atacam a Nova Rota', weight: CURATED_WEIGHT, category: 'transporte',
    text: 'Atraídos pelo movimento, bandidos passaram a assaltar as caravanas da rota próspera.',
    deadlineDays: 3,
    options: [
      { key: 'patrulha', label: 'Enviar patrulhas', effect: { gold: -100, stability: 0.5 }, outcome: 'As patrulhas expulsaram os bandidos por ora.' },
      { key: 'ignorar', label: 'Deixar por conta dos comerciantes', effect: { gold: -60, happiness: -0.4 }, outcome: 'Os comerciantes sofreram perdas e reclamaram da coroa.' },
    ],
    expireEffect: { gold: -140, happiness: -0.8 }, expireText: 'Os assaltos continuaram e a rota perdeu fama de segura.' },
  { key: 'tr_ponte_danificada', icon: '🌉', title: 'Uma Ponte Foi Danificada', weight: CURATED_WEIGHT, category: 'transporte',
    text: 'Uma ponte importante apareceu com rachaduras depois das últimas chuvas.',
    deadlineDays: 2,
    options: [
      { key: 'reparar', label: 'Reparar imediatamente', effect: { gold: -110, stability: 0.3 }, outcome: 'A ponte foi reforçada a tempo.' },
      { key: 'interditar', label: 'Interditar por precaução', effect: { gold: -20, happiness: -0.4 }, outcome: 'A ponte foi fechada, causando transtorno.' },
    ],
    expireEffect: { gold: -220, happiness: -1, stability: -0.5 }, expireText: 'A ponte desabou, ferindo viajantes e interrompendo a rota.' },
  { key: 'tr_naufragio_avistado', icon: '🚢', title: 'Um Naufrágio na Costa', weight: CURATED_WEIGHT, category: 'transporte',
    text: 'Pescadores avistaram os restos de um naufrágio com caixas flutuando perto da praia.',
    deadlineDays: 2,
    options: [
      { key: 'resgatar', label: 'Enviar barcos para resgatar a carga', effect: { gold: 120 }, outcome: 'O resgate trouxe mercadorias valiosas.' },
      { key: 'ajudar', label: 'Socorrer os sobreviventes', effect: { happiness: 0.8, gold: -30 }, outcome: 'Os sobreviventes foram acolhidos e a fama do reino cresceu.' },
    ],
    expireEffect: {}, expireText: 'A maré levou os destroços antes que alguém agisse.' },
  { key: 'tr_passagem_descoberta', icon: '⛰️', title: 'Uma Passagem na Montanha', weight: CURATED_WEIGHT, category: 'transporte',
    text: 'Batedores descobriram uma passagem natural que poderia encurtar a viagem entre duas regiões.',
    deadlineDays: 4,
    options: [
      { key: 'mapear', label: 'Mapear e fortificar', effect: { gold: -100, stability: 0.4 }, outcome: 'A passagem foi mapeada e passou a ser usada pelo reino.' },
      { key: 'segredo', label: 'Manter em segredo', effect: {}, outcome: 'A passagem permanece conhecida só por poucos.' },
    ],
    expireEffect: {}, expireText: 'Uma avalanche fechou a passagem antes de ser aproveitada.' },
];
function generateTransportEvents() {
  const subjects = [
    { icon: '🛒', text: 'uma caravana perdida', eff: { gold: -40 } }, { icon: '💰', text: 'uma caravana enriquecida', eff: { gold: 70 } },
    { icon: '⚓', text: 'um porto congestionado', eff: { gold: -30 } }, { icon: '🌊', text: 'uma estrada inundada', eff: { happiness: -0.4 } },
    { icon: '⛈️', text: 'uma tempestade no mar', eff: { gold: -50 } }, { icon: '🏴‍☠️', text: 'piratas no litoral', eff: { gold: -60 } },
    { icon: '🚧', text: 'uma rota bloqueada', eff: { happiness: -0.3 } }, { icon: '📦', text: 'falta de carroças', eff: { gold: -20 } },
    { icon: '📈', text: 'um aumento inesperado da demanda', eff: { gold: 80 } }, { icon: '🔥', text: 'um incêndio num armazém', eff: { gold: -90 } },
    { icon: '⛰️', text: 'um deslizamento de terra', eff: { stability: -0.4 } }, { icon: '🧭', text: 'um guia que conhece atalhos', eff: { gold: 40 } },
  ];
  const verbs = ['Notícias sobre', 'Relatos de', 'Preocupação com', 'Comerciantes comentam', 'Mensageiros trazem aviso de', 'Rumores de'];
  const out = [];
  subjects.forEach((s, si) => verbs.forEach((v, vi) => out.push({
    key: `trevt_${si}_${vi}`, icon: s.icon, title: `${v} ${s.text}`, category: 'transporte', weight: 3, text: `${v} ${s.text} chegam à capital pelas estradas.`,
    options: [
      { key: 'agir', label: 'Tomar providências', effect: s.eff, outcome: 'Suas providências tiveram efeito, para o bem ou para o mal.' },
      { key: 'observar', label: 'Acompanhar de longe', effect: {}, outcome: 'Você decide não intervir.' },
    ],
  })));
  return out;
}
const TransportEvents = [...TRANSPORT_CURATED, ...generateTransportEvents()];
const LEGACY = [...CURATED_EVENTS, ...TIMED_CHAIN_EVENTS, ...MagicEvents, ...DynasticEvents, ...ReligiousEvents, ...TransportEvents, ...generated];
// Etapa 41: milhares de situações compostas a partir de pacotes escritos à mão (game/content) + arcos de história de várias etapas.
// Os modelos antigos (construção × construção, 'Notícias sobre…') perdem peso: continuam existindo, mas o conteúdo novo domina o sorteio.
for (const e of LEGACY) { if (/^gen_/.test(e.key)) e.weight = (e.weight || 1) * 0.3; else if (/_\d+_\d+$/.test(e.key)) e.weight = (e.weight || 1) * 0.5; }
const COMPOSED = process.env.KOT_NO_COMPOSED ? [] : [...require('./content/eventComposer').build(), ...require('./content/minigameEvents').EVENTS]; // KOT_NO_COMPOSED=1: só para medir A/B contra o catálogo antigo
const EVENTS = [...LEGACY, ...COMPOSED];
const BY_KEY = Object.fromEntries(EVENTS.map(e => [e.key, e]));
const buildPool = (items) => { let acc = 0; const cum = items.map(e => (acc += (e.weight > 0 ? e.weight : 1))); return { items, cum, total: acc }; };
const POOLS = { decision: buildPool(EVENTS.filter(e => !e.autoResolve && !e.chainOnly)), auto: buildPool(EVENTS.filter(e => e.autoResolve && !e.chainOnly)) };
function pickFromPool(pool) { const r = Math.random() * pool.total; let lo = 0, hi = pool.cum.length - 1; while (lo < hi) { const mid = (lo + hi) >> 1; if (pool.cum[mid] >= r) hi = mid; else lo = mid + 1; } return pool.items[lo]; }

function getEventDef(key) {
  const d = BY_KEY[key]; if (d) return d;
  if (typeof key === 'string' && (key.startsWith('lvl|') || key.startsWith('op|'))) return require('./buildingPerks').dynamicEvent(key); // eventos dinâmicos: marcos de nível e oportunidades do diretor de ritmo
  return null;
}

/** Sorteia um evento com base no peso relativo de cada um. Aceita um filtro opcional. */
function pickRandomEvent(filterFn) {
  const pool = filterFn ? EVENTS.filter(e => !e.chainOnly && filterFn(e)) : EVENTS.filter(e => !e.chainOnly);
  if (!pool.length) return null;
  const totalWeight = pool.reduce((sum, e) => sum + (e.weight || 1), 0);
  let roll = Math.random() * totalWeight;
  for (const event of pool) {
    roll -= (event.weight || 1);
    if (roll <= 0) return event;
  }
  return pool[pool.length - 1];
}

/** Sorteia especificamente um evento de DECISAO (o jogador escolhe o que acontece). */
function pickDecisionEvent() {
  // Etapa 63: com o diretor de arcos ligado, os inícios de arco NÃO saem do sorteio comum (senão furam o "um arco por vez, com intervalo"); só o diretor os escolhe.
  if (process.env.KOT_ARC_DIRECTOR === '0') return pickFromPool(POOLS.decision);
  for (let i = 0; i < 25; i++) { const e = pickFromPool(POOLS.decision); if (!(e && e.arc)) return e; }
  return pickFromPool(POOLS.decision);
}

/** Sorteia especificamente um evento automatico (mundo vivo, sem decisao do jogador). */
function pickAutoEvent() {
  return pickFromPool(POOLS.auto);
}

function countByCategory() {
  const counts = {};
  for (const e of EVENTS) counts[e.category] = (counts[e.category] || 0) + 1;
  return counts;
}

module.exports = { EVENTS, getEventDef, pickRandomEvent, pickDecisionEvent, pickAutoEvent, countByCategory };
