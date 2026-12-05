// ARCOS DE HISTÓRIA — Etapa 74: mais seis arcos escritos à mão (33 no total), no formato de arcos.js. Cada opção custa, arrisca ou compensa algo; sem prazo, como os das Etapas 63 e 71.
// Passo: [id, título, texto, [ [chave, rótulo, efeito, desfecho, próximoPasso|null, dias, chance?, efeitoFalha?, desfechoFalha?] ]]
const { build } = require('./arcos');
const ARCS4 = [
  { id: 'caravana', icon: '🐪', category: 'comercio', steps: [
    ['a', 'A Caravana Perdida', 'Uma caravana de mercadores deveria ter chegado há doze dias. Os parentes esperam no portão, e um camponês jura ter visto fumaça nas montanhas, onde a estrada se estreita.', [
      ['resgate', 'Mandar uma tropa de resgate pela estrada', { gold: -140, stability: -0.2 }, 'A tropa parte ao amanhecer, levando água e cordas. Os parentes choram no portão, e ninguém sabe o que ela vai encontrar.', 'b', 6],
      ['esperar', 'Esperar mais uma semana, sem alarde', { happiness: -0.4 }, 'O rei diz que a estrada às vezes engole os atrasados e devolve-os depois. As famílias, no portão, não acham graça nenhuma.', 'c', 7],
      ['guias', 'Contratar guias da montanha para procurar', { gold: -70, happiness: 0.2 }, 'Os guias conhecem atalhos que ninguém mais conhece, e partem rindo da pressa dos soldados.', 'b', 5]]],
    ['b', 'Fumaça na Montanha', 'Os batedores encontram os restos de uma fogueira e carroças viradas, mas nenhum corpo. Pegadas estranhas levam a uma gruta escondida entre as rochas.', [
      ['gruta', 'Entrar na gruta com a tropa inteira', { gold: -60, stability: -0.3 }, 'A tropa avança com tochas, e o eco dos passos faz até os veteranos engolirem em seco.', 'd', 5, 0.6, { gold: -180, stability: -0.8 }, 'A gruta era uma armadilha de bandidos: a tropa foge ferida e deixa para trás as armas e a pressa.'],
      ['negociar', 'Chamar os autores das pegadas para conversar', { gold: -90, happiness: 0.3 }, 'Uma voz responde de dentro da gruta, pedindo garantias de que ninguém será preso. A conversa começa devagar.', 'd', 5]]],
    ['c', 'Os Sobreviventes', 'Três mercadores chegam a pé, esfarrapados e famintos. Dizem que a caravana foi parada por um desabamento e que os outros ficaram esperando ajuda na serra.', [
      ['socorro', 'Mandar mantimentos e médicos à serra', { gold: -160, happiness: 0.5 }, 'Os médicos chegam a tempo de salvar duas mulheres doentes. A serra, enfim, volta a ser caminho e não sepultura.', 'd', 6],
      ['indenizar', 'Indenizar as famílias e esquecer o assunto', { gold: -110, stability: -0.2 }, 'As moedas calam algumas bocas, mas não todas. Há quem diga que um rei devia ter ido buscar os seus.', 'd', 6]]],
    ['d', 'A Estrada Segura', 'Com os mercadores de volta, a corte discute como evitar que aconteça outra vez. O melhor caminho é caro, e o mais barato é uma promessa.', [
      ['posto', 'Construir um posto de guarda na estrada', { gold: -200, stability: 0.7, happiness: 0.4 }, 'O posto de pedra é erguido na curva mais perigosa. Os mercadores passam a viajar com a confiança de quem tem a guarda do rei por perto.', null],
      ['seguro', 'Criar um fundo de seguro para as caravanas', { gold: -150, happiness: 0.6 }, 'O fundo promete pagar parte das perdas. Os mercadores, tranquilos, passam a arriscar mais, e os seus lucros crescem.', null]]],
  ] },
  { id: 'duelo', icon: '⚔️', category: 'corte', steps: [
    ['a', 'O Duelo dos Nobres', 'Dois nobres, um velho conde e um jovem barão, trocam insultos no meio de um banquete. Ao fim da noite, o barão joga a luva, e o salão inteiro prende a respiração.', [
      ['proibir', 'Proibir o duelo em nome do rei', { stability: 0.3, happiness: -0.4 }, 'O rei bate na mesa e proíbe o duelo. O barão obedece, de queixo erguido, e o conde finge que nem se importa.', 'b', 6],
      ['permitir', 'Permitir o duelo, com testemunhas e médicos', { gold: -80, stability: -0.3 }, 'O duelo é marcado para a manhã seguinte. A cidade inteira, secretamente, quer assistir.', 'c', 6],
      ['mediar', 'Chamar os dois para uma conversa a portas fechadas', { gold: -50, happiness: 0.2 }, 'Na sala fechada, os dois falam muito mais baixo do que no banquete. O rei ouve, e ouve com paciência.', 'd', 6]]],
    ['b', 'A Ofensa Guardada', 'O barão obedece, mas começa a espalhar versos zombeteiros sobre o conde. O conde responde com rumores sobre as dívidas do barão. A corte, dividida, escolhe lados.', [
      ['calar', 'Calar os dois com uma multa e um aviso', { gold: 90, happiness: -0.4 }, 'Os dois pagam e fecham a cara. O assunto morre nos salões, mas vive nas cozinhas.', 'd', 6],
      ['arbitro', 'Nomear um árbitro respeitado para julgar a ofensa', { gold: -70, stability: 0.4 }, 'O árbitro ouve ambos e dá uma sentença salomônica: cada um pede desculpas ao outro diante da corte.', 'd', 6]]],
    ['c', 'O Campo de Honra', 'No campo, ao amanhecer, o conde e o barão se enfrentam com espadas rombas. O povo comenta que o conde é cansado e o barão, imprudente.', [
      ['arbitrar', 'Presidir o duelo pessoalmente', { stability: 0.2, happiness: 0.3 }, 'O rei conduz o duelo com firmeza: primeiro sangue encerra o assunto. O barão ganha um corte; o conde, a admiração do povo.', 'd', 5, 0.65, { stability: -0.8, happiness: -0.4 }, 'O duelo foge ao controle, e o conde cai ferido de verdade. A corte acusa o rei de ter permitido uma tragédia.'],
      ['interromper', 'Interromper o duelo antes do primeiro golpe', { gold: -40, happiness: -0.3 }, 'O rei ergue a mão, e os dois baixam as armas, aliviados e frustrados. A plateia vaia, mas ninguém se fere.', 'd', 5]]],
    ['d', 'A Paz da Corte', 'Seja qual for o caminho, os dois nobres ainda estão na corte, e sua inimizade pode envenenar decisões futuras. O rei precisa escolher como reconciliá-los.', [
      ['casamento', 'Propor o casamento de seus filhos', { gold: -160, stability: 0.7 }, 'A proposta cai como bomba, mas o orgulho cede ao interesse. Com o tempo, as duas casas se tornam aliadas.', null],
      ['distante', 'Enviar cada um a uma província diferente', { gold: -80, stability: 0.4, happiness: -0.3 }, 'Cada um recebe uma província para governar, longe do outro. A corte respira, e as duas províncias ganham administradores zelosos.', null]]],
  ] },
  { id: 'biblioteca', icon: '📚', category: 'saber', steps: [
    ['a', 'O Incêndio da Biblioteca', 'Num fim de tarde, o cheiro de fumaça toma o salão dos escribas. A biblioteca da corte está em chamas, e os eruditos gritam que há séculos de saber entre as estantes.', [
      ['salvar', 'Mandar todos salvarem os livros mais antigos', { gold: -60, stability: -0.2 }, 'Uma corrente humana tira livros das chamas, passando-os de mão em mão. Alguns se queimam, e quase todos choram.', 'b', 5],
      ['apagar', 'Priorizar apagar o fogo antes que se espalhe', { gold: -90, happiness: -0.3 }, 'Os baldes passam de mão em mão, e as chamas morrem antes de alcançar o salão vizinho. Os livros já perdidos não voltam.', 'c', 5],
      ['cercar', 'Cercar o prédio e deixar queimar', { stability: 0.2, happiness: -0.8 }, 'O fogo consome tudo, mas não alcança mais nenhum prédio. Os eruditos olham as chamas em silêncio, como quem vê um parente morrer.', 'c', 5]]],
    ['b', 'O Que se Salvou', 'Entre as cinzas, os eruditos separam o que se salvou. Há livros inteiros, páginas soltas e um manuscrito muito velho cuja língua ninguém lê.', [
      ['copiar', 'Mandar copiar tudo o que sobrou, depressa', { gold: -150, happiness: 0.3 }, 'Os escribas passam semanas copiando, de manhã à noite. Cada página salva é uma pequena vitória contra o esquecimento.', 'd', 7],
      ['decifrar', 'Dar prioridade ao manuscrito desconhecido', { gold: -110, stability: -0.1 }, 'Os sábios se debruçam sobre o manuscrito e, aos poucos, reconhecem símbolos de uma língua antiga. Será uma obra longa.', 'd', 7, 0.55, { gold: -90, happiness: -0.3 }, 'O manuscrito se desfaz em pó ao ser aberto, e os sábios, envergonhados, voltam às outras obras.']]],
    ['c', 'A Causa do Fogo', 'Descobre-se que o incêndio começou numa vela deixada acesa por um aprendiz exausto. O rapaz foge pelas ruas, e a corte divide-se entre perdão e castigo.', [
      ['perdoar', 'Perdoar o aprendiz e castigar só a negligência', { stability: -0.2, happiness: 0.4 }, 'O aprendiz volta chorando e promete nunca mais deixar uma vela sozinha. Os eruditos decidem aceitá-lo de volta.', 'd', 6],
      ['punir', 'Punir o aprendiz para servir de exemplo', { stability: 0.3, happiness: -0.7 }, 'O castigo é público, e as velas passam a ser apagadas com um zelo quase religioso. O aprendiz nunca mais é visto.', 'd', 6]]],
    ['d', 'A Nova Biblioteca', 'A corte discute como reconstruir. Alguns querem a biblioteca de antes; outros, algo diferente, mais seguro e aberto a quem quiser ler.', [
      ['pedra', 'Construir uma biblioteca de pedra, sem madeira', { gold: -260, stability: 0.5, happiness: 0.5 }, 'A nova biblioteca é erguida em pedra, com janelas altas e cofres de ferro. O fogo, dizem, nunca mais a ameaçará.', null],
      ['publica', 'Abrir a biblioteca ao povo, com horários fixos', { gold: -180, happiness: 0.9, stability: -0.2 }, 'Pela primeira vez, filhos de artesãos entram na biblioteca para ler. Os eruditos resmungam, e o povo agradece.', null]]],
  ] },
  { id: 'moinho', icon: '🌾', category: 'povo', steps: [
    ['a', 'O Moinho Assombrado', 'Na beira do rio, o velho moinho passou a ranger de noite sem ninguém dentro. Os moleiros juram ouvir uma voz de mulher, e os camponeses, por precaução, levam o trigo para moer longe.', [
      ['investigar', 'Mandar investigar o moinho de noite', { gold: -60 }, 'Dois guardas passam a noite no moinho, armados e desconfiados. Voltam de manhã pálidos e calados.', 'b', 5],
      ['padre', 'Pedir ao capelão que abençoe o moinho', { gold: -40, happiness: 0.2 }, 'O capelão asperge água benta nas pás do moinho e reza um bom tempo. O ranger, por algumas noites, cessa.', 'c', 5],
      ['ignorar', 'Tratar como superstição de camponês', { happiness: -0.5 }, 'O rei dá de ombros. Os camponeses, ofendidos, continuam a levar o trigo para outro lugar.', 'c', 7]]],
    ['b', 'A Voz do Rio', 'Os guardas contam o que viram: uma mulher que chora sozinha à beira d\'água e desaparece ao ser chamada. Um velho moleiro diz conhecer a história e pede para falar com o rei.', [
      ['ouvir', 'Ouvir o velho moleiro em audiência', { gold: -30, happiness: 0.3 }, 'O velho conta a história de uma moça que se afogou no rio, anos atrás, depois de uma briga com o noivo. Ninguém lhe fez enterro decente.', 'd', 5],
      ['recusar', 'Recusar-se a dar crédito a histórias de assombração', { stability: 0.2, happiness: -0.4 }, 'O rei diz que não perde tempo com fantasmas. O velho sai calado, e o ranger continua.', 'd', 5]]],
    ['c', 'O Moleiro Furioso', 'O moleiro mais velho, farto de perder clientes, acusa os vizinhos de espalharem a assombração para arruinar seu negócio, e quer reparação.', [
      ['mediar', 'Mediar a disputa entre moleiros e vizinhos', { gold: -70, stability: 0.3 }, 'A disputa termina num acordo constrangido, com um brinde de cerveja morna. Ninguém sai satisfeito, ninguém sai ferido.', 'd', 6],
      ['indenizar', 'Indenizar o moleiro pelos prejuízos', { gold: -130, happiness: 0.2 }, 'Com o cofre do rei a seu lado, o moleiro cala a queixa e volta a moer. Os vizinhos reclamam, baixinho, da regalia.', 'd', 6]]],
    ['d', 'O Último Ranger', 'Seja qual for a verdade, o moinho precisa voltar ao trabalho. Falta decidir o que fazer com a assombração, real ou não.', [
      ['funeral', 'Fazer o funeral que a moça nunca teve', { gold: -90, happiness: 0.7 }, 'Num dia cinzento, a cidade inteira acompanha um funeral simples à beira do rio. Naquela noite, dizem, o moinho calou para sempre.', null],
      ['demolir', 'Demolir o moinho e construir outro adiante', { gold: -200, stability: 0.3, happiness: -0.2 }, 'O velho moinho é desmontado tábua por tábua. O novo gira sem ruído, e a cidade passa a falar da assombração só em histórias.', null]]],
  ] },
  { id: 'medica', icon: '🩺', category: 'saude', steps: [
    ['a', 'A Primeira Médica', 'Uma jovem curandeira, filha de um boticário, pede para estudar medicina nos mesmos bancos dos rapazes da corte. A guilda dos físicos recusa, dizendo que isso nunca se fez.', [
      ['permitir', 'Ordenar que a guilda a aceite', { gold: -60, stability: -0.4, happiness: 0.3 }, 'O rei assina a ordem. A guilda obedece a contragosto e passa a observar cada passo da moça, à espera do primeiro erro.', 'b', 6],
      ['patrono', 'Patrocinar os estudos dela fora da guilda', { gold: -140, happiness: 0.4 }, 'A jovem estuda com um velho físico aposentado, num sótão da cidade. O rei paga os livros e o carvão, e a guilda finge não ver.', 'c', 6],
      ['recusar', 'Apoiar a guilda e recusar o pedido', { stability: 0.2, happiness: -0.6 }, 'O rei concorda com a tradição. A jovem agradece com frieza e parte. A cidade comenta, baixinho, que ela tinha razão.', 'd', 7]]],
    ['b', 'Os Primeiros Meses', 'A jovem aprende depressa e, em poucos meses, diagnostica corretamente um caso que três físicos haviam errado. A guilda, constrangida, ameaça sair da corte.', [
      ['sustentar', 'Sustentar a jovem e enfrentar a guilda', { gold: -90, stability: -0.5, happiness: 0.5 }, 'O rei mantém a decisão, e a guilda recua, rangendo os dentes. A jovem continua a estudar, mais ocupada do que nunca.', 'd', 7],
      ['conciliar', 'Propor um exame público para ela e para os físicos', { gold: -70, stability: 0.2 }, 'O exame público atrai a cidade inteira. A jovem passa com louvor, e os físicos, atônitos, não sabem se aplaudem.', 'd', 7, 0.6, { happiness: -0.5, stability: -0.4 }, 'O exame sai mal: um físico invejoso faz uma pergunta capciosa, e a jovem tropeça diante da cidade inteira.']]],
    ['c', 'O Sótão da Médica', 'No sótão, a jovem atende os pobres que a guilda não atende. Aos poucos, a fila na porta cresce até a rua, e os vizinhos reclamam do barulho.', [
      ['hospital', 'Dar-lhe uma casa maior para atender os pobres', { gold: -180, happiness: 0.6 }, 'A casa recebe camas, panos limpos e ervas. A fila na rua diminui, e a gratidão da vizinhança aumenta.', 'd', 7],
      ['dispersar', 'Mandar dispersar a fila e limitar o atendimento', { stability: 0.2, happiness: -0.7 }, 'A guarda dispersa a fila, e a jovem passa a atender poucos por dia. Os doentes, simplesmente, voltam a sofrer em silêncio.', 'd', 7]]],
    ['d', 'O Legado da Médica', 'Com o tempo, a jovem se torna uma figura conhecida em todo o reino. Pessoas chegam de longe só para ser atendidas por ela ou por seus alunos.', [
      ['escola', 'Fundar uma escola de medicina aberta a todos', { gold: -240, happiness: 0.8, stability: 0.4 }, 'A escola ganha o nome da médica. Os primeiros alunos são rapazes e moças, e a guilda, enfim, aprende a conviver com ela.', null],
      ['honrar', 'Concedê-la um título e uma pensão vitalícia', { gold: -120, stability: 0.5, happiness: 0.3 }, 'A cerimônia é simples e comovente. A médica agradece e promete continuar atendendo quem precisar, como sempre fez.', null]]],
  ] },
  { id: 'peregrino', icon: '🙏', category: 'religiao', steps: [
    ['a', 'O Peregrino Santo', 'Um peregrino descalço atravessa o reino, e dizem que cura doentes com a imposição das mãos. Multidões o seguem, e o clero local começa a murmurar sobre milagres e charlatanismo.', [
      ['receber', 'Receber o peregrino na corte', { gold: -70, happiness: 0.3 }, 'O peregrino é recebido com honras e fala pouco. Os olhos, dizem os cortesãos, parecem ver bem mais do que mostram.', 'b', 5],
      ['vigiar', 'Mandar vigiá-lo de longe', { gold: -50, stability: 0.2 }, 'Dois espiões seguem o peregrino de aldeia em aldeia, anotando o que ele faz e o que ele cobra.', 'c', 6],
      ['proibir', 'Proibir a passagem do peregrino pela cidade', { stability: 0.3, happiness: -0.8 }, 'Os guardas bloqueiam as portas, e a multidão, furiosa, se acumula do lado de fora, rezando e cantando.', 'd', 6]]],
    ['b', 'Os Milagres', 'Diante do rei, o peregrino cura um menino aleijado. A corte se divide entre o assombro e a desconfiança, e o bispo pede uma investigação.', [
      ['investigar', 'Aceitar a investigação do bispo', { gold: -90, stability: 0.3 }, 'O bispo ouve testemunhas por semanas. Algumas curas parecem verdadeiras, outras, mais discutíveis.', 'd', 7],
      ['proclamar', 'Proclamar o milagre ao reino inteiro', { gold: -60, happiness: 1.0, stability: -0.4 }, 'A notícia corre o reino. Cidades inteiras se enfeitam, e o clero, ofendido por não ter sido consultado, cerra fileiras.', 'd', 7, 0.55, { happiness: -0.6, stability: -0.7 }, 'Um cético desmascara a cura num dia de feira, diante de todos. O reino ri do rei que proclamou o que não verificou.']]],
    ['c', 'O Que os Espiões Viram', 'Os espiões voltam divididos: viram curas que não souberam explicar, mas também viram o peregrino aceitar presentes de ricos e ignorar os pobres.', [
      ['confrontar', 'Confrontar o peregrino com o que se viu', { stability: 0.2, happiness: -0.3 }, 'O peregrino ouve em silêncio e, no dia seguinte, distribui tudo o que recebera aos pobres da cidade, sem uma palavra.', 'd', 6],
      ['usar', 'Usar a influência dele a favor da corte', { gold: 130, stability: -0.5 }, 'O peregrino, vigiado e pressionado, apoia o rei em seus sermões. Os fiéis aplaudem, mas os mais atentos desconfiam do negócio.', 'd', 6]]],
    ['d', 'A Partida do Peregrino', 'O peregrino, enfim, anuncia que vai partir para outras terras. A cidade se divide entre os que querem que fique e os que querem vê-lo longe.', [
      ['capela', 'Erguer uma capela no lugar onde ele pregou', { gold: -180, happiness: 0.8, stability: 0.3 }, 'A capela é pequena e simples, e dizem que a água do poço ao lado cura quem pede com fé.', null],
      ['despedida', 'Dar-lhe uma despedida solene e deixá-lo partir', { gold: -60, happiness: 0.4 }, 'O peregrino parte ao amanhecer, entre canções e lágrimas. Nunca mais é visto, mas as histórias sobre ele continuam.', null]]],
  ] },
];
module.exports = { ARCS: ARCS4, EVENTS: build(ARCS4) };
