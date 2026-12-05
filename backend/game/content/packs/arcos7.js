// ARCOS DE HISTÓRIA — Etapa 118: mais seis arcos escritos à mão (45 no total), para partidas longas repetirem menos texto. Mesmo formato de arcos.js.
// Cada opção cobra algo (ouro, felicidade, estabilidade) ou arrisca algo; sem prazo, como os da Etapa 63.
// Passo: [id, título, texto, [ [chave, rótulo, efeito, desfecho, próximoPasso|null, dias, chance?, efeitoFalha?, desfechoFalha?] ]]
const { build } = require('./arcos');
const ARCS7 = [
  { id: 'cometa', icon: '☄️', category: 'saber', steps: [
    ['a', 'O Cometa de Cauda Vermelha', 'Numa noite sem lua, um cometa de cauda vermelha corta o céu sobre o castelo. Os astrônomos juram que ele só passa a cada geração, e as ruas se enchem de gente rezando, chorando ou vendendo amuletos.', [
      ['observar', 'Financiar os astrônomos na torre mais alta', { gold: -140, happiness: 0.2 }, 'Os astrônomos passam noites em claro, anotando a rota do cometa em pergaminhos que ninguém mais entende.', 'b', 6],
      ['calar', 'Proibir profecias para evitar o pânico', { stability: 0.3, happiness: -0.6 }, 'Os arautos calam os profetas de esquina, mas o povo cochicha mais alto o que não pode dizer em voz alta.', 'c', 6],
      ['festa', 'Declarar uma festa do cometa', { gold: -100, happiness: 0.8 }, 'A cidade acende fogueiras e dança sob a cauda vermelha. A despesa é real, e o sorriso do povo também.', 'd', 7]]],
    ['b', 'As Contas do Astrônomo', 'O mestre da torre mostra um cálculo que diz que o cometa voltará em quarenta anos e que a ordem das estações vai mudar. Ele pede mais ouro e uma biblioteca só para as estrelas.', [
      ['biblioteca', 'Erguer a biblioteca das estrelas', { gold: -220, stability: 0.4, happiness: 0.3 }, 'A biblioteca nasce com poucas estantes e muitos mapas do céu, e as gerações seguintes aprendem a ler o tempo.', 'd', 8],
      ['guardar', 'Guardar o cálculo em segredo na corte', { gold: -60, stability: -0.2 }, 'O cálculo é lacrado num cofre. Alguns nobres sussurram que o rei esconde o que sabe.', 'd', 8]]],
    ['c', 'O Profeta da Praça', 'Um profeta barbudo anuncia que o cometa é um aviso de fome e pede ao povo que largue as plantações para fazer penitência. A multidão cresce a cada dia.', [
      ['prender', 'Prender o profeta por perturbar a ordem', { stability: 0.4, happiness: -0.8 }, 'O profeta vai para a cela cantando, e metade da praça jura que o rei prendeu a verdade.', 'd', 6],
      ['ouvir', 'Ouvi-lo em audiência e propor um jejum curto', { gold: -80, happiness: 0.2, stability: -0.2 }, 'O jejum dura três dias, o profeta se acalma e os campos ficam semeados, embora a corte ria às escondidas.', 'd', 6],
      ['pagar', 'Pagar para que ele deixe a cidade', { gold: -130, happiness: -0.2 }, 'O profeta parte com uma bolsa pesada e uma barba mais orgulhosa. A praça esvazia em poucos dias.', 'd', 6]]],
    ['d', 'A Marca do Cometa', 'Passados os meses, o cometa se apaga no céu e todos precisam decidir como lembrá-lo. Os cronistas pedem um registro, os padres pedem uma capela, e o tesoureiro pede silêncio.', [
      ['crônica', 'Gravar o cometa nas crônicas do reino', { gold: -90, stability: 0.5 }, 'O cometa entra nos livros do reino com data, rota e testemunhas, e a corte ganha orgulho de seu próprio século.', null],
      ['capela', 'Erguer uma pequena capela do cometa', { gold: -160, happiness: 0.9 }, 'A capela abriga velas e orações por gerações, e o povo a visita nas noites de céu limpo.', null],
      ['esquecer', 'Deixar o assunto morrer sozinho', { happiness: -0.3 }, 'Ninguém ergue monumento algum, e o cometa vira conversa de velhos nas tavernas.', null]]],
  ] },
  { id: 'carregadores', icon: '⚓', category: 'economia', steps: [
    ['a', 'A Greve dos Carregadores', 'Os carregadores do cais largam os sacos e cruzam os braços: querem pagamento por peso e não por dia. Os navios param na baía, e os mercadores já gritam por soluções.', [
      ['negociar', 'Negociar com os líderes dos carregadores', { gold: -80, happiness: 0.3 }, 'A mesa de negociação demora, mas os carregadores voltam ao trabalho com a promessa de uma nova tabela.', 'b', 6],
      ['guardas', 'Mandar a guarda reabrir o cais à força', { gold: -50, stability: -0.6, happiness: -0.8 }, 'A guarda abre o cais, mas deixa para trás vidros quebrados e um rancor que não vai passar logo.', 'c', 5],
      ['contratar', 'Contratar estrangeiros para o lugar deles', { gold: -120, happiness: -0.5 }, 'Os navios descarregam de novo, enquanto os carregadores antigos olham, de longe, os rostos novos.', 'c', 6]]],
    ['b', 'A Tabela do Cais', 'Os mercadores recusam pagar mais por saco, e os carregadores recusam voltar por menos. Um escrivão propõe um imposto pequeno sobre as cargas para cobrir a diferença.', [
      ['imposto', 'Criar o imposto sobre as cargas', { gold: 120, happiness: -0.4, stability: 0.2 }, 'O imposto cobre a diferença, e os mercadores reclamam sem deixar o porto, que ainda é o melhor da costa.', 'd', 7],
      ['subsidio', 'Pagar a diferença do tesouro por um ano', { gold: -200, happiness: 0.6, stability: 0.3 }, 'O cais volta a funcionar, e o tesoureiro anota o gasto com cara fechada.', 'd', 7]]],
    ['c', 'O Cais Dividido', 'Depois da briga, o cais ficou dividido: de um lado, os novos carregadores; do outro, os antigos, que bloqueiam as passagens. Um barco já pegou fogo à noite, sem culpado.', [
      ['investigar', 'Investigar o incêndio com a guarda do porto', { gold: -90, stability: 0.4 }, 'A guarda não acha culpado, mas a presença constante nos armazéns esfria os ânimos.', 'd', 6, 0.55, { gold: -90, stability: -0.5, happiness: -0.4 }, 'A investigação acusa os homens errados, e o cais fica ainda mais dividido.'],
      ['misturar', 'Misturar as duas equipes em turnos comuns', { gold: -60, happiness: 0.2 }, 'Os turnos juntam antigos e novos. Ninguém gosta no começo, e todos se acostumam com o tempo.', 'd', 7]]],
    ['d', 'A Guilda dos Carregadores', 'O ano termina com uma proposta ousada: os carregadores querem fundar uma guilda própria, com caixa de ajuda, e pedem o selo real. Os mercadores já ameaçam retirar suas cargas.', [
      ['selo', 'Conceder o selo real à guilda', { gold: -110, happiness: 1.0, stability: 0.4 }, 'A guilda nasce com um estandarte e um caixa de ajuda. O cais nunca mais pára por falta de entendimento.', null],
      ['recusar', 'Recusar o selo e manter o cais como está', { gold: 100, happiness: -0.7, stability: -0.2 }, 'Os mercadores agradecem com um donativo, e os carregadores voltam ao trabalho de cabeça baixa.', null]]],
  ] },
  { id: 'bastardo_general', icon: '🎖️', category: 'militar', steps: [
    ['a', 'O Filho Esquecido do General', 'Um jovem soldado aparece no quartel com uma carta do velho general, já falecido, que o reconhece como filho. O rapaz não pede nada além de uma espada e um lugar na fileira.', [
      ['aceitar', 'Aceitá-lo no regimento como qualquer soldado', { gold: -50, happiness: 0.2 }, 'O jovem veste o uniforme e se mistura aos outros sem pedir tratamento especial. Os sargentos já o vigiam de olho.', 'b', 6],
      ['honras', 'Dar-lhe honras e um posto de oficial', { gold: -140, stability: -0.4, happiness: 0.3 }, 'O rapaz recebe a insígnia de alferes, e os oficiais mais velhos olham de lado para a nova estrela.', 'c', 6],
      ['recusar', 'Recusar a carta por falta de provas', { stability: 0.2, happiness: -0.4 }, 'O jovem sai do quartel sem pedir nada, mas os antigos soldados do general não esquecem.', null]]],
    ['b', 'O Primeiro Teste', 'Numa patrulha de fronteira, o jovem soldado enfrenta saqueadores e traz de volta dois feridos nas costas. O sargento o elogia, e o capitão fecha a cara.', [
      ['promover', 'Promovê-lo a cabo por bravura', { gold: -60, happiness: 0.5 }, 'O cabo ganha a lealdade dos homens que carregou, e o capitão engole a inveja.', 'd', 7],
      ['punir', 'Punir a quebra da formação, mesmo com o resultado', { stability: 0.3, happiness: -0.5 }, 'A disciplina se mantém, mas os soldados passam a olhar o capitão com desconfiança.', 'd', 7]]],
    ['c', 'A Inveja dos Oficiais', 'Os oficiais antigos pedem uma audiência: acham que o filho do general não merece o posto e ameaçam pedir baixa em bloco. O jovem espera do lado de fora, sem saber o que dizem dele.', [
      ['ouvir', 'Ouvir os oficiais e rever o posto', { gold: -80, stability: 0.3, happiness: -0.4 }, 'O posto é revisto e rebaixado, e o jovem aceita a decisão com um aceno seco.', 'd', 6],
      ['manter', 'Manter o posto e aceitar a baixa dos mais velhos', { gold: -150, stability: -0.6 }, 'Três oficiais deixam o quartel, e o regimento fica menor, mas mais calado.', 'd', 6]]],
    ['d', 'A Espada do General', 'No fim do ano, o jovem pede uma única coisa: a espada do velho general, guardada no arsenal. Alguns dizem que ela deve ir para o museu real, outros para o filho.', [
      ['entregar', 'Entregar a espada ao jovem', { gold: -40, happiness: 0.8, stability: 0.2 }, 'O arsenal cobra o registro e a limpeza da lâmina. O jovem ergue a espada diante do regimento, e o quartel inteiro bate os pés no chão em silêncio.', null],
      ['museu', 'Guardar a espada no museu real', { gold: -70, stability: 0.4, happiness: -0.4 }, 'A espada vai para uma vitrine, e o jovem a visita nos domingos sem dizer nada.', null]]],
  ] },
  { id: 'fonte_visoes', icon: '⛲', category: 'religiao', steps: [
    ['a', 'A Fonte das Visões', 'Uma velha fonte na periferia começou a jorrar água turva, e quem bebe dela jura ver o futuro em sonhos. Pessoas de longe já chegam em peregrinação, e o padre local não sabe o que dizer.', [
      ['abençoar', 'Pedir ao clero que abençoe a fonte', { gold: -90, happiness: 0.6 }, 'O clero abençoa a água em cerimônia solene, e a fila de peregrinos ganha um sentido sagrado.', 'b', 6],
      ['investigar', 'Mandar alquimistas analisar a água', { gold: -110, stability: 0.2 }, 'Os alquimistas voltam com frascos e ressalvas: a água tem algo, mas ninguém sabe o quê.', 'c', 6],
      ['cercar', 'Cercar a fonte com guardas e proibir o acesso', { gold: -60, stability: 0.2, happiness: -0.8 }, 'Os guardas barram o acesso, e a fila de peregrinos se espalha pelos campos vizinhos.', 'd', 5]]],
    ['b', 'Os Peregrinos', 'Os peregrinos enchem a estrada, vendem pão e velas, e deixam moedas no chão da fonte. Um mercador sugere cobrar uma pequena taxa pelo acesso.', [
      ['taxar', 'Cobrar a taxa de acesso à fonte', { gold: 180, happiness: -0.6, stability: -0.2 }, 'A taxa enche o cofre e esvazia a fila de pobres. O clero resmunga em silêncio.', 'd', 7],
      ['gratuito', 'Manter o acesso gratuito e abrir uma hospedaria', { gold: -150, happiness: 0.9, stability: 0.3 }, 'A hospedaria acolhe os peregrinos sem cobrar, e a fama do reino viaja mais longe que a da fonte.', 'd', 7]]],
    ['c', 'O Que Disse o Alquimista', 'Os alquimistas descobrem que a água contém vapores de uma erva rara que faz sonhar. Alguns querem engarrafar e vender, outros temem o que a erva faz com a cabeça das pessoas.', [
      ['vender', 'Engarrafar a água e vendê-la aos mercadores', { gold: 220, happiness: -0.5, stability: -0.3 }, 'As garrafas viajam para longe, e uma onda de sonhos estranhos toma conta de duas cidades vizinhas.', 'd', 7, 0.6, { gold: 80, happiness: -1.0, stability: -0.6 }, 'Os mercadores se queixam de sonhos ruins e devolvem metade da carga.'],
      ['proibir', 'Proibir a venda e guardar o segredo', { gold: -70, stability: 0.4 }, 'O segredo fica trancado num cofre, e a fonte volta a ser só uma fonte, para quem não souber.', 'd', 7]]],
    ['d', 'A Água Que Volta ao Normal', 'Passadas as estações, a água da fonte clareia, e as visões desaparecem. O povo se divide entre os que dizem que foi um milagre e os que dizem que nunca passou de ilusão.', [
      ['santuario', 'Erguer um santuário no local da fonte', { gold: -170, happiness: 0.9, stability: 0.3 }, 'O santuário guarda a memória do que houve, e o povo vai lá nas noites de lua cheia.', null],
      ['tampar', 'Tampar a fonte e plantar um jardim', { gold: -60, happiness: 0.3 }, 'O jardim cobre o lugar da fonte, e as crianças brincam ali sem saber que houve visões.', null]]],
  ] },
  { id: 'navio_fantasma', icon: '🚢', category: 'exploracao', steps: [
    ['a', 'O Casco Abandonado na Praia', 'Pescadores avistam um navio de velas rasgadas encalhado na costa, sem ninguém a bordo e com a mesa posta na cabine. As mesas estão cheias de comida ainda quente.', [
      ['abordar', 'Mandar uma equipe abordar o navio', { gold: -80 }, 'A equipe sobe a bordo com tochas e armas, e volta com o diário do capitão e um baú selado.', 'b', 6],
      ['rebocar', 'Rebocar o navio para o porto', { gold: -130, happiness: -0.2 }, 'O navio é rebocado com cordas e muita gritaria, e metade da cidade vai ver a carcaça de perto.', 'c', 6],
      ['queimar', 'Queimar o navio na praia por precaução', { stability: 0.3, happiness: -0.4 }, 'O navio queima a noite toda, e os pescadores olham o fogo com um alívio estranho.', null]]],
    ['b', 'O Diário do Capitão', 'O diário narra uma tempestade, uma ilha sem nome e uma tripulação que sumiu uma noite depois da outra. A última página tem apenas um mapa rabiscado.', [
      ['expedicao', 'Montar uma expedição até a ilha do mapa', { gold: -260, happiness: 0.2 }, 'A expedição parte com três navios e muita comida, rumo a um ponto no mapa que ninguém conhece.', 'd', 9, 0.5, { gold: -260, happiness: -0.8, stability: -0.4 }, 'A expedição se perde na névoa e volta sem metade dos homens e sem resposta alguma.'],
      ['arquivar', 'Arquivar o diário e esquecer o mapa', { gold: -30, stability: 0.2 }, 'O diário vai para um cofre de arquivo, e o mapa vira curiosidade de bibliotecário.', 'd', 7]]],
    ['c', 'O Navio no Porto', 'Os estaleiros examinam o casco e acham a madeira de uma árvore que não existe nos mapas. Um mestre de obras oferece comprar o casco para estudar seu ofício.', [
      ['estudar', 'Vender o casco aos estaleiros para estudo', { gold: 140, happiness: -0.3 }, 'Os estaleiros desmontam o casco peça por peça e aprendem um truque de calafetagem novo, enquanto os curiosos do cais reclamam de ver a lenda virar lenha.', 'd', 7],
      ['museu', 'Expor o navio como curiosidade no cais', { gold: -100, happiness: 0.8 }, 'O navio atrai visitantes de longe, e os pescadores vendem lembranças de madeira escura.', 'd', 7]]],
    ['d', 'O Fim do Mistério', 'Meses depois, um marinheiro de outra costa aparece afirmando ter sido o último a deixar o navio vivo. Ele conta uma história que ninguém na corte sabe se acredita.', [
      ['acreditar', 'Aceitar a história e dar-lhe abrigo', { gold: -80, happiness: 0.6 }, 'O marinheiro conta sua história todas as noites na taverna, e o porto ganha uma lenda.', null],
      ['desconfiar', 'Desconfiar e expulsá-lo do reino', { stability: 0.2, happiness: -0.5 }, 'O marinheiro parte num barco emprestado, e a lenda fica pela metade.', null]]],
  ] },
  { id: 'colheita_dourada', icon: '🌾', category: 'natureza', steps: [
    ['a', 'A Colheita Dourada', 'O verão foi tão generoso que os trigais se dobram sob o peso das espigas. Os camponeses não têm celeiros para tanto grão, e um mercador já oferece comprar tudo por um preço baixo.', [
      ['celeiros', 'Mandar erguer celeiros novos às pressas', { gold: -150, food: 120, happiness: 0.3 }, 'Os celeiros sobem em semanas, e o grão excedente é guardado seco para o inverno.', 'b', 6],
      ['vender', 'Vender o excedente ao mercador', { gold: 200, food: -40, happiness: -0.2 }, 'O mercador paga pouco e leva muito, e o inverno seguinte vai pedir contas.', 'c', 6],
      ['distribuir', 'Distribuir parte do grão ao povo', { food: -60, happiness: 0.9 }, 'O povo recebe sacos de grão e canta nas ruas por três dias.', 'd', 6]]],
    ['b', 'Ratos nos Celeiros', 'Com o calor, ratos tomam conta dos celeiros novos e começam a roer os sacos. O mestre dos celeiros pede dinheiro para gatos, armadilhas e um guarda por turno.', [
      ['gatos', 'Comprar gatos e armadilhas', { gold: -90, food: 60 }, 'Os gatos tomam conta dos celeiros, e os ratos vão procurar outra casa.', 'd', 7],
      ['veneno', 'Usar veneno de um boticário', { gold: -60, food: 30, happiness: -0.3 }, 'O veneno acaba com os ratos, mas mata também dois cães e um gato do vizinho.', 'd', 7]]],
    ['c', 'O Inverno Cobra', 'O inverno chega mais frio que o previsto, e o grão vendido faz falta. Um conselheiro lembra que o mesmo mercador agora vende o grão de volta, três vezes mais caro.', [
      ['recomprar', 'Recomprar o grão pelo preço alto', { gold: -250, food: 150, happiness: 0.2 }, 'O mercador sorri, o tesoureiro chora e o povo come bem durante o frio.', 'd', 7],
      ['racionar', 'Impor racionamento até a primavera', { food: 40, happiness: -0.9, stability: -0.3 }, 'O racionamento segura a fome, mas deixa a cidade de mau humor até as primeiras flores.', 'd', 7]]],
    ['d', 'A Festa da Colheita', 'No fim do ciclo, os camponeses pedem uma festa para lembrar o ano da abundância. A corte pondera o gasto, e o padre lembra que a gratidão é um tipo de tesouro.', [
      ['festa', 'Patrocinar a festa da colheita', { gold: -120, happiness: 1.0, stability: 0.3 }, 'A festa dura uma semana, e o povo promete trabalhar dobrado no ano seguinte.', null],
      ['modesta', 'Fazer uma festa modesta com o que sobrou', { gold: -40, happiness: 0.4 }, 'A festa é pequena, mas ninguém passa fome, e isso já é motivo de brinde.', null]]],
  ] },
];
const EVENTS = build(ARCS7);
module.exports = { ARCS7, EVENTS };
