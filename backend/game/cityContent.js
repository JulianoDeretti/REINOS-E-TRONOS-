// game/cityContent.js — Etapa 91: conteúdo de eventos e decisões das cidades, POR VOCAÇÃO E TERRENO (antes: 8 eventos e 5 decisões iguais para todas),
// mais petições, projetos do governador (conforme o traço dele) e dois arcos encadeados. Sem pronomes de gênero: o personagem sorteado pode ser qualquer pessoa.
const has = (i, k) => i.voc === k || i.voc2 === k;
const coast = (i) => ['costa', 'recife'].includes(i.terrain); const hills = (i) => ['colina', 'montanha', 'vulcanica'].includes(i.terrain); const cold = (i) => ['tundra', 'congelada', 'montanha'].includes(i.terrain);
const rnd = Math.random; const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));

// ---------------------------------------------------------------- EVENTOS AUTOMÁTICOS (sem decisão; entram no registro)
const AUTO = [
  { key: 'naufragio_cais', icon: '⚓', w: 2, when: (i) => has(i, 'porto') || coast(i), run: (c) => { const n = ri(60, 180); c.res({ gold: n }); return `Um navio naufragou perto do cais; os salvados rendem ${n} de ouro à cidade.`; } },
  { key: 'piratas_cais', icon: '🏴‍☠️', w: 2, when: (i) => has(i, 'porto') || coast(i), run: (c) => { if (rnd() < c.sv.seguranca * 0.8) return 'Piratas rondaram o cais, mas a guarda os afugentou.'; const n = ri(50, 140); c.res({ gold: -n }); c.stat({ security: -4 }); return `Piratas saquearam o cais: ${n} de ouro perdidos.`; } },
  { key: 'mercador_estrangeiro', icon: '🧳', w: 2, when: (i) => has(i, 'porto'), run: (c) => { const n = ri(90, 220); c.res({ gold: n }); c.stat({ prosperity: 2 }); return `Um mercador estrangeiro fechou negócio no porto e deixou ${n} de ouro.`; } },
  { key: 'desabamento_galeria', icon: '⛏️', w: 2, when: (i) => has(i, 'forja') || hills(i), run: (c) => { const n = Math.round(c.pop0 * 0.01); c.pop(-n); c.stat({ health: -5, happiness: -2 }); return `Uma galeria desabou numa mina: ${n} trabalhadores perdidos e o povo está abalado.`; } },
  { key: 'veio_de_prata', icon: '🪙', w: 1, when: (i) => has(i, 'forja') || hills(i), run: (c) => { const n = ri(150, 360); c.res({ gold: n }); c.stat({ prosperity: 3 }); return `Os mineiros acharam um veio de prata: ${n} de ouro em minério.`; } },
  { key: 'greve_mineiros', icon: '✊', w: 1, when: (i) => has(i, 'forja'), run: (c) => { const n = ri(40, 110); c.res({ gold: -n }); c.stat({ happiness: -3, stability: -2 }); return `Uma greve nas forjas custou ${n} de ouro e abalou a confiança.`; } },
  { key: 'refugiados_fronteira', icon: '🧳', w: 2, when: (i) => has(i, 'fronteira'), run: (c) => { const n = ri(20, 60); c.pop(n); c.res({ food: -n }); return `${n} refugiados cruzaram a fronteira e se instalaram na cidade.`; } },
  { key: 'batedores_inimigos', icon: '🔭', w: 2, when: (i) => has(i, 'fronteira'), run: (c) => { if (c.sv.seguranca > 0.5) return 'Batedores inimigos foram vistos na fronteira, mas a vigilância os afastou.'; c.stat({ security: -3, stability: -2 }); return 'Batedores inimigos observaram a cidade sem serem incomodados: o medo cresce.'; } },
  { key: 'peregrinos', icon: '🕯️', w: 3, when: (i) => has(i, 'santa'), run: (c) => { const n = ri(60, 160); c.res({ gold: n }); c.stat({ happiness: 3, stability: 2 }); return `Uma caravana de peregrinos visitou a cidade santa e deixou ${n} de ouro em oferendas.`; } },
  { key: 'procissao', icon: '⛪', w: 2, when: (i) => has(i, 'santa'), run: (c) => { c.stat({ stability: 4, happiness: 2 }); return 'Uma grande procissão uniu a cidade em oração.'; } },
  { key: 'colheita_recorde', icon: '🌾', w: 3, when: (i) => has(i, 'celeiro'), run: (c) => { const n = ri(250, 520); c.res({ food: n }); return `Uma colheita recorde encheu os celeiros: +${n} de comida.`; } },
  { key: 'praga_do_trigo', icon: '🐛', w: 1, when: (i) => has(i, 'celeiro'), run: (c) => { const n = Math.round(ri(150, 340) * (1 - c.sv.infra * 0.5)); c.res({ food: -n }); return `Uma praga atacou o trigo: ${n} de comida perdidos.`; } },
  { key: 'descoberta_universidade', icon: '🔬', w: 2, when: (i) => has(i, 'universitaria'), run: (c) => { c.stat({ prosperity: 4, happiness: 1 }); return 'Uma descoberta da universidade encheu a cidade de orgulho e atraiu estudantes.'; } },
  { key: 'debate_publico', icon: '📖', w: 2, when: (i) => has(i, 'universitaria'), run: (c) => { c.stat({ happiness: 2, stability: -1 }); return 'Um debate público inflamou as praças: ideias novas e alguns ânimos exaltados.'; } },
  { key: 'cheia_do_rio', icon: '🌊', w: 2, when: (i) => ['vale', 'costa', 'pantano'].includes(i.terrain), run: (c) => { const n = Math.round(ri(40, 120) * (1 - c.sv.infra * 0.6)); c.res({ gold: -n }); c.stat({ health: -3 }); return `A cheia do rio alagou ruas e armazéns: ${n} de ouro em prejuízos.`; } },
  { key: 'nevasca', icon: '❄️', w: 2, when: (i) => cold(i), run: (c) => { const n = ri(30, 90); c.res({ food: -n }); c.stat({ health: -3, happiness: -2 }); return `Uma nevasca isolou a cidade por dias: ${n} de comida consumidos a mais.`; } },
  { key: 'feira_regional', icon: '🎪', w: 2, when: (i) => i.level >= 2 && (has(i, 'porto') || has(i, 'celeiro') || i.level >= 3), run: (c) => { const n = ri(60, 150); c.res({ gold: n }); c.stat({ happiness: 2 }); return `A feira regional atraiu gente de toda a região e rendeu ${n} de ouro.`; } },
];

// ---------------------------------------------------------------- DECISÕES POR VOCAÇÃO E TERRENO
const D = {
  porto_naufragio: { icon: '⚓', title: 'Navio encalhado no cais', text: 'Um navio mercante encalhou perto do porto, com a carga em risco e a tripulação pedindo ajuda.', when: (i) => has(i, 'porto') || coast(i), options: [
    { key: 'resgatar', label: 'Resgatar a carga e a tripulação (60)', cost: 60, chance: 70, good: { gold: 160, happiness: 2, text: 'A tripulação foi salva e a carga rendeu uma boa recompensa.' }, bad: { gold: -40, text: 'O resgate falhou e parte da carga se perdeu.' } },
    { key: 'cobrar', label: 'Cobrar uma taxa de salvamento', chance: 100, good: { gold: 70, happiness: -2, text: 'A taxa foi paga, mas a fama do porto sofreu.' }, bad: {} },
    { key: 'ignorar', label: 'Deixar para a maré', chance: 100, good: { happiness: -2, text: 'O navio se perdeu e os marinheiros murmuraram.' }, bad: {} } ] },
  porto_piratas: { icon: '🏴‍☠️', title: 'Piratas na baía', text: 'Uma frota pirata ancorou na baía e exige passagem livre e tributo.', when: (i) => has(i, 'porto') || coast(i), options: [
    { key: 'reforcar', label: 'Reforçar o cais e a guarda (80)', cost: 80, chance: 65, secBonus: 20, good: { security: 6, text: 'A guarda expulsou os piratas da baía.' }, bad: { security: -3, gold: -60, text: 'Os piratas saquearam parte do cais antes de partir.' } },
    { key: 'pagar', label: 'Pagar o tributo (100)', cost: 100, chance: 100, good: { stability: -1, text: 'O tributo foi pago e a frota seguiu viagem.' }, bad: {} },
    { key: 'ignorar', label: 'Ignorar a ameaça', chance: 100, good: { security: -6, gold: -90, text: 'Sem resposta, os piratas fizeram o que quiseram.' }, bad: {} } ] },
  mina_desabamento: { icon: '⛏️', title: 'Desabamento na mina', text: 'Uma galeria desabou com mineiros presos lá dentro.', when: (i) => has(i, 'forja') || hills(i), options: [
    { key: 'resgatar', label: 'Mobilizar o resgate (90)', cost: 90, chance: 65, good: { happiness: 3, health: 1, text: 'Os mineiros foram resgatados com vida e a cidade respirou.' }, bad: { pop: -8, happiness: -3, text: 'O resgate chegou tarde demais para alguns.' } },
    { key: 'lacrar', label: 'Lacrar a galeria e seguir', chance: 100, good: { pop: -6, happiness: -5, stability: -2, text: 'A galeria foi lacrada e as famílias jamais perdoaram a pressa.' }, bad: {} } ] },
  mina_veio: { icon: '🪙', title: 'Novo veio de minério', text: 'Os prospectores acham que há um veio rico logo abaixo da mina atual, mas escavar custa caro.', when: (i) => has(i, 'forja') || hills(i), options: [
    { key: 'explorar', label: 'Escavar o veio (70)', cost: 70, chance: 60, good: { gold: 280, prosperity: 3, text: 'O veio era farto e a mina ganhou nova vida.' }, bad: { gold: -50, text: 'A escavação não achou nada de valor.' } },
    { key: 'vender', label: 'Vender os direitos de exploração', chance: 100, good: { gold: 110, text: 'Os direitos foram vendidos por um bom preço.' }, bad: {} },
    { key: 'ignorar', label: 'Deixar como está', chance: 100, good: { text: 'O veio ficou onde estava.' }, bad: {} } ] },
  fronteira_refugiados: { icon: '🧳', title: 'Refugiados na fronteira', text: 'Famílias fogem de um conflito do outro lado da fronteira e pedem para entrar.', when: (i) => has(i, 'fronteira') || i.cs.security < 60, options: [
    { key: 'acolher', label: 'Acolher as famílias', chance: 70, good: { pop: 45, happiness: 1, text: 'As famílias foram acolhidas e já trabalham.' }, bad: { pop: 30, food: -90, security: -3, text: 'Acolhidas, mas com custos e alguns espiões entre elas.' } },
    { key: 'barrar', label: 'Fechar a fronteira', chance: 100, good: { security: 3, happiness: -2, text: 'A fronteira foi fechada, com murmúrios na cidade.' }, bad: {} } ] },
  fronteira_batedores: { icon: '🔭', title: 'Batedores inimigos', text: 'Batedores de um reino vizinho foram flagrados medindo as muralhas da cidade.', when: (i) => has(i, 'fronteira'), options: [
    { key: 'prender', label: 'Prender os batedores (40)', cost: 40, chance: 70, secBonus: 15, good: { security: 5, stability: 2, text: 'Os batedores foram presos e o vizinho entendeu o recado.' }, bad: { security: -2, text: 'Os batedores escaparam levando o que viram.' } },
    { key: 'ignorar', label: 'Fingir que não viu', chance: 100, good: { security: -4, stability: -2, text: 'Sem resposta, a cidade ficou mais exposta.' }, bad: {} } ] },
  santa_peregrinos: { icon: '🕯️', title: 'Caravana de peregrinos', text: 'Uma grande caravana de peregrinos chegou à cidade santa, pedindo abrigo, comida e proteção.', when: (i) => has(i, 'santa'), options: [
    { key: 'hospedar', label: 'Hospedar com festa (60)', cost: 60, chance: 75, good: { gold: 170, happiness: 4, stability: 2, text: 'Os peregrinos encheram as casas de oferendas e orações.' }, bad: { food: -70, happiness: -1, text: 'A hospedagem foi cara e confusa.' } },
    { key: 'cobrar', label: 'Cobrar a hospedagem', chance: 100, good: { gold: 90, happiness: -2, text: 'A cobrança rendeu ouro, mas esfriou a devoção.' }, bad: {} } ] },
  santa_heresia: { icon: '📜', title: 'Um pregador contesta a fé', text: 'Um pregador percorre as praças contestando os ensinamentos da cidade e atraindo seguidores.', when: (i) => has(i, 'santa'), options: [
    { key: 'debater', label: 'Convidar a um debate público', chance: 60, good: { stability: 3, happiness: 2, text: 'O debate fortaleceu a fé e esvaziou a pregação.' }, bad: { stability: -4, text: 'O debate dividiu a cidade ao meio.' } },
    { key: 'expulsar', label: 'Expulsar o pregador', chance: 100, good: { stability: 2, happiness: -3, text: 'O pregador foi expulso, mas a cidade ficou rancorosa.' }, bad: {} },
    { key: 'tolerar', label: 'Tolerar as pregações', chance: 100, good: { stability: -3, happiness: 1, text: 'As pregações continuaram e a cidade ficou dividida.' }, bad: {} } ] },
  celeiro_excedente: { icon: '🌾', title: 'Excedente de grãos', text: 'A colheita foi tão farta que os celeiros transbordam e o preço do grão despenca.', when: (i) => has(i, 'celeiro'), options: [
    { key: 'vender', label: 'Vender para as cidades vizinhas', chance: 80, good: { gold: 200, text: 'O grão foi vendido a bom preço pelas estradas.' }, bad: { gold: 60, food: -60, text: 'Parte do grão estragou no caminho.' } },
    { key: 'guardar', label: 'Construir reservas', chance: 100, good: { food: 220, text: 'As reservas foram guardadas para os anos magros.' }, bad: {} },
    { key: 'doar', label: 'Distribuir ao povo', chance: 100, good: { happiness: 4, food: -60, text: 'O povo festejou a fartura.' }, bad: {} } ] },
  universitaria_debate: { icon: '📖', title: 'Debate na universidade', text: 'Os mestres discordam publicamente sobre um ponto polêmico, e a cidade acompanha cada palavra.', when: (i) => has(i, 'universitaria'), options: [
    { key: 'apoiar', label: 'Apoiar a liberdade de debate', chance: 70, good: { prosperity: 4, happiness: 2, text: 'A liberdade de debate atraiu novos estudantes.' }, bad: { stability: -4, happiness: -1, text: 'O debate fugiu do controle e dividiu a cidade.' } },
    { key: 'censurar', label: 'Censurar o debate', chance: 100, good: { stability: 2, prosperity: -3, text: 'A censura acalmou a cidade e esfriou a universidade.' }, bad: {} } ] },
  universitaria_inventor: { icon: '🛠️', title: 'Inventor pede patrono', text: 'Um inventor da universidade pede ouro para construir uma máquina que promete mudar a cidade.', when: (i) => has(i, 'universitaria'), options: [
    { key: 'patrocinar', label: 'Patrocinar a invenção (90)', cost: 90, chance: 55, good: { prosperity: 5, gold: 120, text: 'A máquina funcionou e a cidade foi aplaudida.' }, bad: { text: 'A máquina explodiu na primeira prova, felizmente sem feridos.' } },
    { key: 'recusar', label: 'Recusar o pedido', chance: 100, good: { text: 'O inventor foi buscar outro patrono.' }, bad: {} } ] },
  cheia_decisao: { icon: '🌊', title: 'Cheia do rio ameaça a cidade', text: 'As águas do rio sobem depressa e ameaçam as casas das margens.', when: (i) => ['vale', 'costa', 'pantano'].includes(i.terrain), options: [
    { key: 'diques', label: 'Erguer diques às pressas (70)', cost: 70, chance: 65, infraBonus: 25, good: { text: 'Os diques seguraram a cheia.' }, bad: { gold: -80, pop: -10, text: 'A água rompeu os diques e levou casas.' } },
    { key: 'evacuar', label: 'Evacuar as margens', chance: 100, good: { happiness: -2, gold: -30, text: 'As margens foram evacuadas e ninguém se feriu.' }, bad: {} } ] },
  nevasca_decisao: { icon: '❄️', title: 'Nevasca isola a cidade', text: 'Uma nevasca fechou as estradas e a lenha está acabando.', when: (i) => cold(i), options: [
    { key: 'racionar', label: 'Racionar lenha e comida', chance: 100, good: { happiness: -3, health: -2, text: 'O racionamento segurou a cidade até o degelo.' }, bad: {} },
    { key: 'comprar', label: 'Comprar mantimentos a preço de nevasca (90)', cost: 90, chance: 100, good: { food: 80, happiness: 1, text: 'Os mantimentos chegaram por trilhas difíceis.' }, bad: {} } ] },
};

// ---------------------------------------------------------------- SISTEMA: petição do povo e projetos do governador (não sorteados; criados pelo motor)
D.peticao = { icon: '📜', title: 'Petição do povo à coroa', text: 'Os moradores da cidade enviam uma petição: o tributo pesa, o governo está distante e eles querem ser ouvidos.', sys: true, options: [
  { key: 'tributo', label: 'Reduzir o tributo em 5 pontos', chance: 100, good: { tribute: -5, loyalty: 6, text: 'O tributo foi reduzido e a cidade respirou aliviada.' }, bad: {} },
  { key: 'foral', label: 'Conceder o Foral de cidade livre', chance: 100, good: { foral: true, loyalty: 4, happiness: 3, text: 'A cidade recebeu o Foral e agradeceu à coroa.' }, bad: {} },
  { key: 'ignorar', label: 'Ignorar a petição', chance: 100, good: { loyalty: -8, happiness: -2, text: 'A petição ficou sem resposta e o ressentimento cresceu.' }, bad: {} } ] };
const proj = (key, icon, title, text, cost, perk, label) => { D[key] = { icon, title, text, sys: true, options: [
  { key: 'aprovar', label: `${label} (${cost})`, costK: cost, chance: 100, good: { perk, loyalty: 2, govLoyalty: 4, text: `O projeto foi aprovado e ${label.toLowerCase()} começou.` }, bad: {} },
  { key: 'adiar', label: 'Adiar para outra época', chance: 100, good: { govLoyalty: -2, text: 'O projeto foi adiado para uma época melhor, e o governo local anotou o pedido.' }, bad: {} },
  { key: 'recusar', label: 'Recusar o projeto', chance: 100, good: { govLoyalty: -6, loyalty: -1, text: 'O projeto foi recusado e o governo local ficou ressentido.' }, bad: {} } ] }; };
proj('projeto_aqueduto', '🚰', 'O governo local pede um aqueduto', 'Quem governa a cidade quer um aqueduto: água limpa, menos doenças e mais gente.', 160, { hlt: 2, pros: 1 }, 'Construir o aqueduto');
proj('projeto_muralha', '🧱', 'O governo local pede muralhas', 'Quem governa a cidade teme ataques e pede ouro para reforçar as muralhas e a vigilância.', 180, { sec: 3, stab: 1 }, 'Reforçar as muralhas');
proj('projeto_mercado', '🏪', 'O governo local pede um mercado maior', 'Quem governa a cidade quer ampliar o mercado para atrair mercadores de fora.', 150, { pros: 3, gold: 0.002 }, 'Ampliar o mercado');
proj('projeto_escola', '🏫', 'O governo local pede uma escola', 'Quem governa a cidade quer abrir uma escola para formar escribas e administradores.', 140, { pros: 3, hap: 1 }, 'Abrir a escola');
proj('projeto_templo', '⛪', 'O governo local pede um templo', 'Quem governa a cidade quer erguer um templo que reúna o povo e acalme os ânimos.', 150, { stab: 3, hap: 1 }, 'Erguer o templo');
proj('projeto_hospital', '🏥', 'O governo local pede um hospital', 'Quem governa a cidade quer um hospital para atender os doentes e conter os surtos.', 170, { hlt: 4 }, 'Abrir o hospital');

// ---------------------------------------------------------------- ARCO 1: A cidade que queria ser capital (3 passos)
D.arco_capital_1 = { icon: '👑', title: 'A cidade que queria ser capital', text: 'Os notáveis da cidade se reúnem e pedem formalmente que a corte se mude para cá: dizem que a capital atual não os representa.', sys: true, options: [
  { key: 'prometer', label: 'Prometer honrarias e obras (150)', costK: 150, chance: 100, good: { loyalty: 6, next: 'arco_capital_2', delay: 25, text: 'As promessas acalmaram os notáveis, por enquanto.' }, bad: {} },
  { key: 'recusar', label: 'Recusar com firmeza', chance: 100, good: { loyalty: -6, happiness: -2, next: 'arco_capital_2', delay: 25, text: 'A recusa foi seca e os notáveis saíram ofendidos.' }, bad: {} },
  { key: 'conselho', label: 'Criar um conselho da cidade', chance: 100, good: { foral: true, loyalty: 8, next: 'arco_capital_3', delay: 25, text: 'O conselho deu voz aos notáveis e o Foral foi concedido.' }, bad: {} } ] };
D.arco_capital_2 = { icon: '👑', title: 'Os notáveis insistem', text: 'Semanas depois, os notáveis voltam com panfletos, discursos nas praças e a ameaça de pagar o tributo só quando for ouvido.', sys: true, options: [
  { key: 'honras', label: 'Conceder títulos e honrarias (250)', costK: 250, chance: 100, good: { perk: { pros: 3, hap: 2 }, loyalty: 6, text: 'Os títulos satisfizeram os notáveis, e a cidade ganhou orgulho.' }, bad: {} },
  { key: 'firmeza', label: 'Mandar a guarda dispersar os discursos', chance: 100, good: { loyalty: -8, security: 3, next: 'arco_capital_3', delay: 25, text: 'Os discursos cessaram, e o rancor ficou.' }, bad: {} },
  { key: 'ignorar', label: 'Ignorar os panfletos', chance: 100, good: { loyalty: -10, next: 'arco_capital_3', delay: 25, text: 'Ninguém respondeu, e a cidade passou a falar em separação.' }, bad: {} } ] };
D.arco_capital_3 = { icon: '🏴', title: 'A cidade se declara rival', text: 'Os notáveis proclamam que a cidade é a verdadeira sede do reino e passam a desobedecer às ordens da capital.', sys: true, options: [
  { key: 'negociar', label: 'Negociar um acordo', chance: 60, good: { loyalty: 12, happiness: 2, text: 'O acordo devolveu a cidade à obediência.' }, bad: { loyalty: -12, happiness: -3, text: 'A negociação fracassou e o rompimento se aprofundou.' } },
  { key: 'forca', label: 'Mostrar força', chance: 50, secBonus: 25, good: { loyalty: 5, stability: 3, text: 'A demonstração de força sufocou a ideia.' }, bad: { loyalty: -15, stability: -4, happiness: -3, text: 'A demonstração de força azedou a cidade de vez.' } },
  { key: 'foral', label: 'Conceder o Foral e aceitar o equilíbrio', chance: 100, good: { foral: true, loyalty: 10, text: 'O Foral encerrou a disputa, ao custo de autonomia.' }, bad: {} } ] };
// ---------------------------------------------------------------- ARCO 2: O governador que sumiu com o tesouro (3 passos)
D.arco_governador_1 = { icon: '🪙', title: 'Rumores sobre o tesouro da cidade', text: 'Comerciantes cochicham que as contas da cidade não fecham e que o governo local anda com dinheiro demais.', sys: true, options: [
  { key: 'investigar', label: 'Auditar as contas (40)', cost: 40, chance: 70, good: { next: 'arco_governador_2', delay: 15, text: 'A auditoria achou lançamentos suspeitos.' }, bad: { govLoyalty: -4, text: 'A auditoria não achou nada, e o governo local se ofendeu.' } },
  { key: 'confiar', label: 'Confiar em quem governa', chance: 100, good: { govLoyalty: 4, stability: -1, next: 'arco_governador_3', delay: 30, text: 'A confiança foi mantida, mas os rumores continuaram a corroer a fé dos comerciantes nas contas da cidade.' }, bad: {} },
  { key: 'afastar', label: 'Afastar o governo local por precaução', chance: 100, good: { fireGovernor: true, loyalty: -3, happiness: -1, text: 'O governo local foi afastado, e a cidade ficou sem comando por ora.' }, bad: {} } ] };
D.arco_governador_2 = { icon: '🪙', title: 'A auditoria acha o desvio', text: 'Os livros mostram saques repetidos do tesouro da cidade, sempre em dias em que só o governo local tinha as chaves.', sys: true, options: [
  { key: 'afastar', label: 'Afastar e cobrar o dinheiro', chance: 75, good: { fireGovernor: true, kgold: 120, loyalty: 3, text: 'O governo local foi afastado e parte do dinheiro voltou ao tesouro.' }, bad: { fireGovernor: true, loyalty: -3, text: 'O governo local foi afastado, mas o dinheiro sumiu de vez.' } },
  { key: 'perdoar', label: 'Perdoar em troca de devolução', chance: 60, good: { kgold: 60, govLoyalty: 6, text: 'O dinheiro voltou em parte, e o perdão rendeu gratidão.' }, bad: { next: 'arco_governador_3', delay: 20, text: 'A devolução não veio, e o governo local seguiu com as chaves.' } } ] };
D.arco_governador_3 = { icon: '🪙', title: 'O governador sumiu com o tesouro', text: 'O cofre da cidade amanheceu vazio e o governo local não foi encontrado em lugar nenhum.', sys: true, options: [
  { key: 'perseguir', label: 'Mandar perseguir o fugitivo (80)', cost: 80, chance: 50, good: { kgold: 150, fireGovernor: true, loyalty: 2, text: 'O fugitivo foi alcançado e parte do tesouro voltou.' }, bad: { fireGovernor: true, gold: -120, loyalty: -4, text: 'O fugitivo escapou levando o tesouro.' } },
  { key: 'esquecer', label: 'Registrar a perda e seguir', chance: 100, good: { fireGovernor: true, gold: -90, happiness: -2, text: 'A perda foi registrada, e a cidade precisa de um novo governo local.' }, bad: {} } ] };


// ---------------------------------------------------------------- 6 ARCOS DE CIDADE POR VOCAÇÃO (Etapa 95): 3 passos encadeados cada; começam só em cidade com aquela vocação (ARC_STARTS)
// `next: true` liga ao passo seguinte do mesmo arco (agendado 20 dias depois). Toda opção custa, arrisca ou compensa algo (teste em arcos-cidade.test.js). Sem pronomes de gênero.
const ARC = (prefix, icon, steps) => { steps.forEach((st, i) => { const last = i === steps.length - 1; const fix = (o) => { if (o && o.next === true) { if (last) delete o.next; else { o.next = `${prefix}_${i + 2}`; o.delay = 20; } } return o; };
  D[`${prefix}_${i + 1}`] = { icon, title: st.t, text: st.x, sys: true, options: st.o.map((x) => { const op = { key: x.k, label: x.l, chance: x.chance || 100, good: fix({ ...x.good }), bad: fix({ ...(x.bad || {}) }) }; if (x.cost) op.cost = x.cost; if (x.costK) op.costK = x.costK; return op; }) }; }); };
ARC('arco_porto', '⚓', [
  { t: 'A galé sem bandeira', x: 'A baía amanheceu com uma galé à deriva, sem tripulação e sem bandeira, com a carga intacta no porão. Os estivadores já estão de olho nos fardos.', o: [
    { k: 'rebocar', l: 'Rebocar a galé até o cais (60)', cost: 60, chance: 70, good: { gold: 180, prosperity: 2, next: true, text: 'A galé chega ao cais e a carga vale uma pequena fortuna.' }, bad: { gold: -30, next: true, text: 'O cabo rebenta, a galé encalha e só parte da carga se salva.' } },
    { k: 'revistar', l: 'Mandar a guarda revistar antes de mexer em qualquer coisa', good: { security: 2, gold: 40, happiness: -1, next: true, text: 'A guarda acha papéis de bordo e uma lista de nomes; os estivadores reclamam da demora.' } },
    { k: 'afundar', l: 'Afundar a galé: carga suspeita não traz coisa boa', good: { security: 3, happiness: -2, text: 'A galé vai ao fundo com a carga, e os estivadores guardam o rancor.' } }] },
  { t: 'O dono da galé aparece', x: 'Um almirante desembarca com uma escolta e reclama a galé e a carga, jurando que foram roubadas. Os papéis de bordo dizem que ele fala a verdade; a boca dos estivadores diz outra coisa.', o: [
    { k: 'devolver', l: 'Devolver a galé e a carga', good: { gold: -100, happiness: 1, next: true, text: 'O almirante agradece em voz alta e a notícia da honestidade do porto corre as rotas.' } },
    { k: 'cobrar', l: 'Cobrar o salvamento e devolver só metade', chance: 60, good: { gold: 120, next: true, text: 'O almirante paga o salvamento, de cara amarrada, e promete lembrar do porto.' }, bad: { security: -3, gold: -60, next: true, text: 'O almirante sai furioso, jurando voltar com o dobro de homens.' } },
    { k: 'recusar', l: 'Ficar com a galé: achado não é roubado', chance: 50, good: { gold: 200, prosperity: 2, next: true, text: 'A galé vira do porto, e o almirante parte sem poder provar nada.' }, bad: { security: -5, gold: -100, next: true, text: 'O almirante apresenta provas, e o porto paga caro pela teimosia.' } }] },
  { t: 'A frota do almirante', x: 'O almirante volta com uma frota e uma pergunta: aliar-se ao porto ou cobrar à força o que acha que lhe devem.', o: [
    { k: 'aliar', l: 'Aliar-se e abrir o porto à frota (100 do reino)', costK: 100, good: { perk: { pros: 3, gold: 0.003 }, text: 'A frota passa a atracar no porto, e o comércio da cidade sobe para sempre.' } },
    { k: 'indenizar', l: 'Pagar uma indenização e encerrar o assunto', good: { gold: -150, security: 3, text: 'A indenização é paga e o almirante leva a frota embora, sem mais ameaças.' } },
    { k: 'resistir', l: 'Fechar o porto e mostrar os canhões', chance: 50, good: { security: 4, prosperity: 2, text: 'A frota recua diante dos canhões, e o porto ganha fama de duro.' }, bad: { gold: -200, pop: -20, security: -5, text: 'A frota bombardeia o cais antes de se retirar.' } }] }]);
ARC('arco_mina', '⛏️', [
  { t: 'O som no fundo da mina', x: 'Os mineiros juram ouvir batidas regulares vindas de uma galeria selada há gerações. Ninguém quer trabalhar perto dela.', o: [
    { k: 'abrir', l: 'Abrir a galeria selada (70)', cost: 70, chance: 60, good: { gold: 200, prosperity: 3, next: true, text: 'A galeria dá em uma câmara intacta, e as batidas eram água pingando em metal.' }, bad: { pop: -6, happiness: -3, next: true, text: 'O teto cede durante a abertura, e a câmara ao fundo continua misteriosa.' } },
    { k: 'ouvir', l: 'Mandar escutar por uma semana antes de agir', good: { happiness: -1, gold: -30, next: true, text: 'As batidas seguem um padrão, e os mineiros voltam ao trabalho mais calmos.' } },
    { k: 'lacrar', l: 'Lacrar de vez a galeria e proibir a conversa', good: { happiness: -2, stability: 2, text: 'A galeria é lacrada com pedra e a história vira lenda proibida.' } }] },
  { t: 'A câmara antiga', x: 'A galeria dava em uma câmara com inscrições e um minério que brilha sozinho no escuro. Os eruditos pedem acesso; os mineiros pedem que ninguém toque.', o: [
    { k: 'explorar', l: 'Mandar os mineiros explorar a câmara (120)', cost: 120, chance: 65, good: { gold: 250, prosperity: 3, next: true, text: 'O minério brilhante rende uma fortuna e os mineiros ganham a sua parte.' }, bad: { gold: -60, health: -4, pop: -4, next: true, text: 'O minério adoece quem o toca, e a exploração é suspensa.' } },
    { k: 'eruditos', l: 'Chamar eruditos para estudar com cautela (80 do reino)', costK: 80, good: { prosperity: 3, happiness: -1, next: true, text: 'Os eruditos copiam as inscrições e descobrem que o brilho é perigoso, mas útil.' } },
    { k: 'tapar', l: 'Tapar a câmara de novo e esquecer', good: { stability: 2, happiness: -1, text: 'A câmara some de novo sob a pedra, e a cidade segue a vida.' } }] },
  { t: 'O veio vivo', x: 'Estudado ou não, o minério brilhante atrai gente de longe: mercadores, curiosos e quem só quer pegar um pedaço sem avisar.', o: [
    { k: 'monopolio', l: 'Reservar o veio à coroa e vigiá-lo (100 do reino)', costK: 100, good: { perk: { pros: 4, sec: 1 }, text: 'O veio vira monopólio da coroa e a cidade enriquece de forma estável, mas sob vigia.' } },
    { k: 'livre', l: 'Deixar a mineração livre sob uma taxa', good: { gold: 120, security: -3, happiness: 1, text: 'A taxa rende bem, mas a vigilância fica frouxa e os brigões aparecem.' } },
    { k: 'doar', l: 'Doar o veio à guilda dos mineiros', good: { happiness: 3, loyalty: 6, gold: -80, text: 'A guilda agradece, a cidade ama a coroa, e o cofre sente a generosidade.' } }] }]);
ARC('arco_fronteira', '🔭', [
  { t: 'O espião do outro lado', x: 'Um mercador sem bagagem e com sotaque estranho tem circulado perto das torres da fronteira e conversa demais com os guardas.', o: [
    { k: 'prender', l: 'Prender o mercador para interrogar', chance: 70, good: { security: 3, next: true, text: 'O interrogatório revela um espião de um reino vizinho e uma lista de perguntas sobre as muralhas.' }, bad: { stability: -2, happiness: -1, next: true, text: 'O mercador era inocente, e a cidade se revolta com a prisão injusta.' } },
    { k: 'seguir', l: 'Mandar segui-lo discretamente (40)', cost: 40, chance: 75, good: { security: 2, gold: 60, next: true, text: 'O rastro leva a uma casa de contato e a uma rede de informantes.' }, bad: { gold: -20, next: true, text: 'O mercador some na neblina, e o rastro esfria.' } },
    { k: 'ignorar', l: 'Fingir que não viu e vigiar à distância', good: { security: -3, next: true, text: 'O mercador parte, e ninguém sabe o que ele levou na cabeça.' } }] },
  { t: 'A lista de nomes', x: 'Entre as coisas do espião há uma lista de nomes da cidade: gente que vendeu informação por ouro. Dois deles são da própria guarda.', o: [
    { k: 'punir', l: 'Punir publicamente os traidores', good: { security: 3, stability: 2, happiness: -2, next: true, text: 'Os traidores são punidos diante da cidade, e o medo da guarda cresce.' } },
    { k: 'virar', l: 'Fazer dos traidores informantes da coroa', chance: 60, good: { security: 4, next: true, text: 'Os traidores passam a alimentar o outro lado com informação falsa.' }, bad: { security: -5, gold: -50, next: true, text: 'Os traidores avisam o outro lado, e o plano fracassa.' } },
    { k: 'silencio', l: 'Calar tudo para não abalar a guarnição', good: { stability: 1, security: -2, text: 'O assunto morre em silêncio, mas a desconfiança fica no ar.' } }] },
  { t: 'A noite dos sinais', x: 'Sinais luminosos aparecem do outro lado da fronteira, respondendo aos que a cidade acendeu. Algo está por vir antes do amanhecer.', o: [
    { k: 'emboscada', l: 'Armar uma emboscada na passagem (80)', cost: 80, chance: 60, good: { security: 5, prosperity: 2, text: 'A emboscada pega o destacamento de surpresa, e a fronteira ganha respeito.' }, bad: { pop: -10, security: -4, gold: -50, text: 'O destacamento estava preparado, e a emboscada vira combate aberto.' } },
    { k: 'fortificar', l: 'Dobrar a guarda e fechar os portões', good: { security: 3, gold: -60, happiness: -1, text: 'A noite passa sem ataque, e a cidade amanhece cansada e segura.' } },
    { k: 'parlamentar', l: 'Enviar um parlamentar com a lista de nomes', chance: 50, good: { stability: 3, prosperity: 2, text: 'O outro lado recua para evitar um escândalo, e a fronteira respira.' }, bad: { security: -4, text: 'O parlamentar é recusado, e a tensão aumenta.' } }] }]);
ARC('arco_santa', '🕯️', [
  { t: 'A relíquia no rio', x: 'Pescadores trouxeram na rede um objeto antigo e brilhante, e o povo já comenta que seja uma relíquia perdida do culto da cidade.', o: [
    { k: 'exibir', l: 'Expor o objeto no templo com festa (60)', cost: 60, chance: 70, good: { happiness: 4, gold: 100, next: true, text: 'O povo fila diante da relíquia, e a cidade enche de peregrinos.' }, bad: { happiness: -2, stability: -2, next: true, text: 'Alguém aponta que o objeto é só um enfeite antigo, e a festa azeda.' } },
    { k: 'examinar', l: 'Pedir aos eruditos que examinem antes', good: { gold: -40, stability: 1, next: true, text: 'Os eruditos dizem que é antigo, mas não sagrado; a cidade decide decidir depois.' } },
    { k: 'devolver', l: 'Devolver o objeto ao rio', good: { happiness: -3, stability: 2, text: 'O objeto volta às águas, e o povo discute por semanas se foi sacrilégio ou humildade.' } }] },
  { t: 'Os dois templos', x: 'Duas correntes do culto discordam: uma quer guardar a relíquia no templo velho; a outra quer um templo novo só para ela.', o: [
    { k: 'velho', l: 'Guardar no templo velho', good: { stability: 3, happiness: -1, next: true, text: 'Os tradicionais comemoram, e os da corrente nova guardam o ressentimento.' } },
    { k: 'novo', l: 'Erguer um templo novo (100 do reino)', costK: 100, good: { happiness: 3, prosperity: 2, next: true, text: 'O templo novo atrai peregrinos, mas os tradicionais se sentem traídos.' } },
    { k: 'mediar', l: 'Convocar uma assembleia dos dois lados', chance: 55, good: { stability: 4, happiness: 2, next: true, text: 'A assembleia chega a um acordo, e os dois lados dividem as honras.' }, bad: { stability: -4, happiness: -2, next: true, text: 'A assembleia vira discussão, e a cidade se divide.' } }] },
  { t: 'O sinal na madrugada', x: 'Numa madrugada, a relíquia começa a emitir uma luz fraca, e todos que a veem acreditam em milagre. Ou em outra coisa.', o: [
    { k: 'proclamar', l: 'Proclamar o milagre', good: { perk: { stab: 3, hap: 1 }, gold: -50, text: 'O milagre é proclamado, e a cidade ganha uma fé renovada, que custa caro em ofertas.' } },
    { k: 'investigar', l: 'Investigar antes de proclamar (50)', cost: 50, chance: 60, good: { stability: 4, prosperity: 2, text: 'A luz tinha uma causa natural, mas bela, e a cidade a aceita com humildade.' }, bad: { stability: -3, happiness: -3, text: 'A investigação estraga o clima, e muitos se sentem enganados.' } },
    { k: 'calar', l: 'Pedir silêncio e não dizer nada', good: { happiness: -2, stability: 2, text: 'O assunto vai sendo esquecido, mas muitos guardam a lembrança da luz.' } }] }]);
ARC('arco_celeiro', '🌾', [
  { t: 'O ano da fartura estranha', x: 'A colheita foi tão grande que ninguém lembra de algo parecido, e justamente por isso os mais velhos pedem cautela: dizem que fartura assim vem antes de uma desgraça.', o: [
    { k: 'guardar', l: 'Guardar o excedente em celeiros novos (60)', cost: 60, good: { food: 250, next: true, text: 'Os celeiros novos se enchem, e a cidade respira com folga.' } },
    { k: 'vender', l: 'Vender o excedente enquanto o preço está alto', chance: 80, good: { gold: 220, next: true, text: 'O grão vira ouro, e os mercadores aplaudem a cidade.' }, bad: { gold: 60, food: -80, next: true, text: 'O preço cai no meio da venda, e a cidade fica com pouco de ambos.' } },
    { k: 'festa', l: 'Fazer uma grande festa da colheita', good: { happiness: 4, food: -100, next: true, text: 'A festa dura três dias e a cidade se lembra dela por anos.' } }] },
  { t: 'O inverno que não acaba', x: 'O inverno chega mais cedo e vai ficando cada vez mais longo. Os celeiros começam a esvaziar, e os preços sobem nas estradas.', o: [
    { k: 'racionar', l: 'Racionar a comida desde já', good: { happiness: -3, stability: 2, food: 100, next: true, text: 'O racionamento é duro, mas poupa o que há nos celeiros.' } },
    { k: 'comprar', l: 'Comprar comida a preço de crise (120)', cost: 120, good: { food: 200, next: true, text: 'A comida chega por trilhas caras, e a cidade respira por mais algumas semanas.' } },
    { k: 'distribuir', l: 'Distribuir o que resta e confiar na primavera', chance: 55, good: { happiness: 3, stability: 2, next: true, text: 'A primavera chega mais cedo do que se temia, e a cidade comemora a aposta.' }, bad: { pop: -15, happiness: -4, next: true, text: 'A primavera atrasa, e a cidade passa fome antes do degelo.' } }] },
  { t: 'A semente do vale', x: 'Com o degelo, um lavrador traz uma semente que ninguém conhece e jura que é a única que sobreviveu ao inverno. Plantá-la em grande escala é arriscar tudo.', o: [
    { k: 'plantar', l: 'Plantar a semente em larga escala (80)', cost: 80, chance: 60, good: { perk: { pros: 3 }, food: 300, text: 'A semente vinga, e a cidade ganha uma nova cultura que alimenta gerações.' }, bad: { food: -150, happiness: -3, text: 'A semente apodrece no solo, e a aposta custa uma estação de comida.' } },
    { k: 'testar', l: 'Testar em um canteiro pequeno antes', good: { food: 60, prosperity: 1, gold: -30, text: 'O canteiro dá bons frutos, e a cidade aprende devagar, mas com segurança.' } },
    { k: 'recusar', l: 'Recusar: ninguém arrisca a safra por uma semente desconhecida', good: { stability: 2, happiness: -1, text: 'A semente é guardada num potinho, e a cidade segue com o que sempre plantou.' } }] }]);
ARC('arco_universidade', '🔬', [
  { t: 'A máquina de pensar', x: 'Um grupo de estudantes monta uma máquina de engrenagens que promete calcular sozinha o que os mestres levam semanas fazendo. Pedem ouro e uma sala.', o: [
    { k: 'patrocinar', l: 'Patrocinar a máquina (90)', cost: 90, chance: 60, good: { prosperity: 4, next: true, text: 'A máquina funciona, e a universidade vira assunto em toda a região.' }, bad: { gold: -30, happiness: -1, next: true, text: 'A máquina trava na primeira demonstração, e o fiasco vira piada.' } },
    { k: 'sala', l: 'Dar só a sala, sem ouro', good: { prosperity: 1, happiness: -1, next: true, text: 'Os estudantes aceitam, de cara feia, e trabalham em segredo.' } },
    { k: 'proibir', l: 'Proibir: máquinas que pensam são perigosas', good: { stability: 2, prosperity: -3, text: 'A máquina é desmontada, e os estudantes se espalham pelas estradas.' } }] },
  { t: 'O debate dos mestres', x: 'Os mestres se dividem: uns defendem a máquina como o futuro do saber, outros a acusam de roubar a alma do ofício. A disputa chega às praças.', o: [
    { k: 'apoiar', l: 'Apoiar publicamente os estudantes', good: { prosperity: 3, stability: -2, next: true, text: 'A cidade se enche de jovens animados, e os mestres antigos se sentem ofendidos.' } },
    { k: 'equilibrar', l: 'Convocar um debate com regras', chance: 65, good: { stability: 3, prosperity: 2, next: true, text: 'O debate esclarece as dúvidas, e os dois lados saem respeitados.' }, bad: { stability: -3, happiness: -2, next: true, text: 'O debate vira gritaria, e a universidade perde prestígio.' } },
    { k: 'calar', l: 'Pedir que a disputa fique entre os muros da universidade', good: { happiness: -1, stability: 1, next: true, text: 'A disputa esfria nas praças, mas segue fervendo nos corredores.' } }] },
  { t: 'O convite de longe', x: 'Uma escola de outro reino convida os estudantes, com a máquina, a se mudarem para lá. Seria o fim do sonho, ou o começo de uma rede de saber.', o: [
    { k: 'reter', l: 'Reter a máquina e os estudantes com uma bolsa (100 do reino)', costK: 100, good: { perk: { pros: 4, hlt: 1 }, text: 'A bolsa segura os estudantes, e a máquina fica para sempre na cidade.' } },
    { k: 'parceria', l: 'Propor uma parceria entre as duas escolas', chance: 60, good: { prosperity: 4, gold: 100, text: 'A parceria rende visitas, ouro e prestígio para a universidade.' }, bad: { prosperity: -2, gold: -60, text: 'A outra escola leva a ideia e rompe a parceria.' } },
    { k: 'deixar', l: 'Deixar que partam com a bênção da cidade', good: { prosperity: -3, happiness: 2, loyalty: 4, text: 'Os estudantes partem agradecidos, e a cidade fica orgulhosa e um pouco menor.' } }] }]);


// ---------------------------------------------------------------- RESPOSTAS AOS PROTESTOS (Etapa 101): 4 exigências × 4 respostas. `protest` é tratado por cityProtests.respond.
const PROTESTO = (demanda, icon, titulo, texto, conceder) => { D[`protesto_${demanda}`] = { icon, title: titulo, text: texto, sys: true, options: [conceder,
  { key: 'negociar', label: 'Negociar com os líderes do protesto (40)', cost: 40, chance: 60, good: { loyalty: 6, protest: 'end-cede', text: 'Os líderes aceitam uma solução parcial e a multidão volta para casa, desconfiada.' }, bad: { loyalty: -3, protest: 'escalate', text: 'A negociação fracassa: os líderes saem furiosos e o protesto se radicaliza.' } },
  { key: 'reprimir', label: 'Mandar a guarda dispersar a multidão', chance: 55, good: { loyalty: -8, security: 4, protest: 'end-repress', text: 'A guarda dispersa a multidão, mas a cidade não esquece quem mandou bater.' }, bad: { loyalty: -6, pop: -25, protest: 'escalate', text: 'A dispersão vira briga: há mortos e feridos, e a raiva do povo só cresce.' } },
  { key: 'ignorar', label: 'Fingir que não é com você', chance: 100, good: { loyalty: -4, text: 'Você deixa a multidão gritar. Ninguém responde, e o povo anota o desprezo.' }, bad: {} }].map((o) => ({ chance: 100, bad: {}, ...o })) }; };
// ---------------------------------------------------------------- VASSALO PEDE AUTONOMIA (Etapa 109): o governante vassalo decide pedir; `vassal` é tratado por vassalRulers.applyEffect.
D.vassalo_autonomia = { icon: '👑', title: 'O governante vassalo pede mais autonomia', text: 'O governante da cidade vassala pede à coroa mais liberdade para governar: menos tributo e menos ordens vindas de longe. Ele deixa claro que o povo dele observa a resposta.', sys: true, options: [
  { key: 'conceder', label: 'Conceder mais autonomia, com menos tributo (80)', cost: 80, chance: 100, good: { vassal: { autonomy: 15, ruler: 8 }, loyalty: 3, text: 'A coroa concede: o governante agradece publicamente e o povo comemora o tributo menor.' }, bad: {} },
  { key: 'negociar', label: 'Negociar uma autonomia parcial (40)', cost: 40, chance: 60, good: { vassal: { autonomy: 7, ruler: 3 }, text: 'Um meio-termo agrada: um pouco mais de liberdade e o governante aceita esperar pelo resto.' }, bad: { vassal: { ruler: -4 }, loyalty: -2, text: 'A negociação azeda: o governante sai convencido de que a coroa só enrola.' } },
  { key: 'negar', label: 'Negar o pedido', chance: 100, good: { vassal: { ruler: -8 }, loyalty: -3, text: 'A resposta seca ofende o governante, que guarda a lembrança.' }, bad: {} },
  { key: 'ignorar', label: 'Deixar o pedido sem resposta', chance: 100, good: { vassal: { ruler: -4 }, loyalty: -2, text: 'O silêncio é uma resposta, e ele entendeu: a coroa não o ouve.' }, bad: {} }].map((o) => ({ chance: 100, bad: {}, ...o })) };
PROTESTO('tributo', '✊', 'O povo exige menos tributo', 'Uma multidão toma a praça da cidade com panelas e faixas: o tributo da coroa está pesado demais e ninguém aguenta mais pagar.', { key: 'conceder', label: 'Reduzir o tributo em 8 pontos', chance: 100, good: { tribute: -8, loyalty: 14, protest: 'end-cede', text: 'Você reduz o tributo e a multidão comemora; o tesouro do reino passa a receber menos.' }, bad: {} });
PROTESTO('comida', '✊', 'O povo exige comida', 'A fome chegou às ruas: filas diante dos celeiros vazios, crianças chorando e uma multidão que não vai sair de lá sem pão.', { key: 'conceder', label: 'Mandar comida do tesouro do reino (150)', chance: 100, costK: 150, good: { food: 150, loyalty: 12, protest: 'end-cede', text: 'Carroças de comida chegam à cidade e a fila se desfaz, aliviada.' }, bad: {} });
PROTESTO('protecao', '✊', 'O povo exige proteção', 'Saqueadores rondam e a cidade está sem guarda: os moradores fecharam as portas e exigem, aos gritos, soldados nas muralhas.', { key: 'conceder', label: 'Reforçar a guarnição com 12 soldados (60)', chance: 100, cost: 60, good: { garrison: 12, loyalty: 10, protest: 'end-cede', text: 'Soldados chegam e se postam nas muralhas; os moradores respiram mais tranquilos.' }, bad: {} });
PROTESTO('atencao', '✊', 'O povo exige ser ouvido', 'Os moradores cansaram de pedidos sem resposta: uma multidão silenciosa cerca a sede do governo local, exigindo que alguém os escute.', { key: 'conceder', label: 'Receber os líderes e atender os pedidos (50)', chance: 100, cost: 50, good: { loyalty: 12, protest: 'end-cede', text: 'Você recebe os líderes, ouve as queixas e promete resolvê-las: a praça esvazia.' }, bad: {} });

// gatilhos: cada arco começa uma única vez por cidade, só se a vocação (ou o terreno) combinar; ~0,3% por dia (ou sempre com KOT_CITY_ARCS=sempre)
const has2 = (i, k) => i.voc === k || i.voc2 === k;
const ARC_STARTS = [
  { prefix: 'arco_porto', first: 'arco_porto_1', icon: '⚓', log: 'Uma galé sem bandeira apareceu na baía.', when: (i) => has2(i, 'porto') && i.level >= 2 },
  { prefix: 'arco_mina', first: 'arco_mina_1', icon: '⛏️', log: 'Os mineiros ouvem batidas numa galeria selada.', when: (i) => (has2(i, 'forja') || ['colina', 'montanha', 'vulcanica'].includes(i.terrain)) && i.level >= 2 },
  { prefix: 'arco_fronteira', first: 'arco_fronteira_1', icon: '🔭', log: 'Um mercador estranho circula perto das torres da fronteira.', when: (i) => has2(i, 'fronteira') && i.level >= 2 },
  { prefix: 'arco_santa', first: 'arco_santa_1', icon: '🕯️', log: 'Pescadores acharam um objeto antigo no rio.', when: (i) => has2(i, 'santa') && i.level >= 2 },
  { prefix: 'arco_celeiro', first: 'arco_celeiro_1', icon: '🌾', log: 'A colheita foi grande demais para ser normal.', when: (i) => has2(i, 'celeiro') && i.level >= 2 },
  { prefix: 'arco_universidade', first: 'arco_universidade_1', icon: '🔬', log: 'Estudantes montaram uma máquina estranha.', when: (i) => has2(i, 'universitaria') && i.level >= 2 },
];

function register({ DECISIONS, AUTO_EVENTS }) { Object.assign(DECISIONS, D); for (const e of AUTO) AUTO_EVENTS.push(e); }
module.exports = { register, AUTO, D, ARC_STARTS };
