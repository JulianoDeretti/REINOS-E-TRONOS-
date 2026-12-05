// ARCOS DE HISTÓRIA — Etapa 71: mais seis arcos escritos à mão (27 no total), no formato de arcos.js. Cada opção tem custo, risco ou compensação (regra de qualidade do jogo); sem prazo, como os da Etapa 63.
// Passo: [id, título, texto, [ [chave, rótulo, efeito, desfecho, próximoPasso|null, dias, chance?, efeitoFalha?, desfechoFalha?] ]]
const { build } = require('./arcos');
const ARCS3 = [
  { id: 'orfanato', icon: '🧒', category: 'povo', steps: [
    ['a', 'A Casa dos Órfãos', 'Depois do inverno duro, quarenta crianças sem pais vagam pelas vielas. Uma viúva de mãos calejadas pede à corte o telhado de um velho celeiro para acolhê-las.', [
      ['apoiar', 'Ceder o celeiro e pagar a primeira lenha', { gold: -120, happiness: 0.4 }, 'A viúva reforma o celeiro com ajuda dos vizinhos, e no primeiro mês já há sopa e canções no lugar do silêncio.', 'b', 7],
      ['oficios', 'Colocar as crianças como aprendizes nas corporações', { gold: -60, happiness: -0.3 }, 'As corporações aceitam os aprendizes, mas as crianças saem de casa antes do dia clarear e voltam depois do pôr do sol.', 'c', 6],
      ['ignorar', 'Dizer que a corte não tem como ajudar', { happiness: -0.6, stability: -0.2 }, 'A viúva agradece sem rancor e leva as crianças para o próprio quintal. A cidade, por sua vez, não esquece o que viu.', null]]],
    ['b', 'A Viúva e o Nobre', 'A casa prospera, e um nobre de passagem se oferece para "adotar" as crianças mais bem ensinadas, prometendo-lhes serviço digno em seu palácio.', [
      ['recusar', 'Recusar: elas ficam onde estão', { gold: -80, stability: -0.3, happiness: 0.5 }, 'O nobre parte ofendido, e a viúva chora de alívio. A corte discute por dias o preço dessa recusa.', 'd', 8],
      ['aceitar', 'Aceitar a oferta e receber uma doação', { gold: 150, happiness: -0.8 }, 'As crianças partem de carruagem, e a doação enche o cofre. Na casa, as camas vazias pesam mais que o ouro.', 'd', 8],
      ['dividir', 'Deixar que cada criança escolha', { gold: -40, stability: -0.2, happiness: 0.3 }, 'Metade parte, metade fica. A viúva diz que nenhuma escolha foi forçada, e isso já é uma vitória.', 'd', 8]]],
    ['c', 'Aprendizes Cansados', 'Mestres das corporações exigem demais dos pequenos. Uma menina desmaiou diante da forja, e o assunto virou conversa em todas as tavernas.', [
      ['fiscalizar', 'Mandar fiscais às oficinas', { gold: -90, stability: 0.3 }, 'Os fiscais limitam as horas e proíbem o trabalho com fogo para os menores. Os mestres reclamam, mas obedecem.', 'd', 7],
      ['deixar', 'Deixar como está: sempre foi assim', { gold: 80, happiness: -1.0 }, 'As corporações agradecem com um donativo, e o povo comenta, baixinho, de quem é a culpa da menina desmaiada.', 'd', 7]]],
    ['d', 'A Primeira Turma', 'Os mais velhos do grupo completam o aprendizado. A viúva pergunta ao rei o que será desses jovens agora que sabem ler, contar e trabalhar.', [
      ['escola', 'Fundar uma escola em nome dos órfãos', { gold: -200, happiness: 0.9, stability: 0.4 }, 'A escola recebe o nome da viúva. Os jovens viram mestres, e nenhum deles esquece de onde veio.', null],
      ['guarda', 'Convidá-los para a guarda da cidade', { gold: -100, stability: 0.8, happiness: -0.2 }, 'A guarda ganha jovens leais, que defendem a cidade como quem defende a própria casa.', null]]],
  ] },
  { id: 'tunel', icon: '🕳️', category: 'obras', steps: [
    ['a', 'O Túnel sob o Castelo', 'Operários que cavam um porão novo atravessam uma parede falsa e dão num túnel antigo, úmido e cheio de ecos. Ninguém na corte sabe quem o fez, nem para onde leva.', [
      ['explorar', 'Mandar uma equipe explorar o túnel', { gold: -100 }, 'A equipe volta cinco dias depois, cansada e com lama até a cintura, trazendo mapas rabiscados e uma lanterna estranha.', 'b', 5],
      ['vigiar', 'Pôr guardas na entrada e esperar', { gold: -40, happiness: -0.2 }, 'Os guardas ficam de turno na boca do túnel. Em poucas noites, passos estranhos soam lá embaixo.', 'c', 6],
      ['selar', 'Murar de novo e esquecer', { gold: -70, stability: 0.3 }, 'A parede é refeita com pedra nova. O castelo ganha um porão a menos e um segredo a mais.', null]]],
    ['b', 'A Câmara das Moedas', 'No fim do túnel há uma câmara com moedas de um reino que já não existe e uma porta de ferro lacrada com cera e símbolos.', [
      ['abrir', 'Forçar a porta de ferro', { gold: 250, stability: -0.2 }, 'A porta cede com um rangido. Atrás dela havia uma arca de prata antiga, e o cofre real agradece.', 'd', 6, 0.55, { gold: -150, stability: -0.6 }, 'A porta desaba sobre dois operários e levanta uma nuvem de pó envenenado. Há feridos, e o preço do conserto pesa no cofre.'],
      ['catalogar', 'Catalogar as moedas sem mexer na porta', { gold: -60, happiness: 0.4 }, 'Os escribas passam semanas anotando cada moeda. O saber cresce, a porta continua fechada.', 'd', 6]]],
    ['c', 'O Contrabandista', 'Os passos eram de um contrabandista que usa o túnel para fugir dos impostos da cidade. Ele foi pego e jura saber outros caminhos secretos.', [
      ['prender', 'Prendê-lo e fechar a saída', { gold: -80, stability: 0.5 }, 'O contrabandista vai para a cadeia, e o túnel passa a ter uma grade de ferro. Os mercadores da cidade respiram aliviados.', 'd', 6],
      ['subornar', 'Fazer dele um informante', { gold: 120, stability: -0.7 }, 'O homem passa a vender segredos à corte, e a corte passa a depender dele. A ideia soa esperta, mas deixa um gosto estranho.', 'd', 6]]],
    ['d', 'O Destino do Túnel', 'Com o mistério esclarecido, resta decidir o que fazer de um corredor secreto sob o castelo. Cada conselheiro defende um uso diferente.', [
      ['fuga', 'Transformar em rota de fuga da família real', { gold: -180, stability: 0.8 }, 'O túnel ganha escoras, tochas e uma saída oculta no bosque. Dormir no castelo fica mais tranquilo.', null],
      ['adega', 'Fazer dele adega e armazém frio', { gold: -120, happiness: 0.6 }, 'O frio do subsolo conserva queijos e vinhos. A cozinha real não poderia estar mais satisfeita.', null],
      ['selar', 'Selar de vez, com uma lápide', { gold: -60, stability: 0.2, happiness: -0.2 }, 'A lápide leva o nome de quem ficou sem nome. O túnel agora é um assunto das velhas crônicas.', null]]],
  ] },
  { id: 'espelho', icon: '🪞', category: 'arcano', steps: [
    ['a', 'O Espelho do Mago', 'Um mago itinerante morre na estalagem e deixa um espelho de moldura negra, com um bilhete: "Mostra o que o coração teme saber". Ninguém reclama a herança.', [
      ['consultar', 'Consultar o espelho em segredo', { gold: -50 }, 'À luz de velas, a superfície se turva e revela uma cena que o rei jamais pediu para ver.', 'b', 3],
      ['estudar', 'Entregá-lo aos sábios da corte', { gold: -120 }, 'Os sábios cobrem o espelho com panos e fazem listas de perguntas. A moldura parece esquentar quando alguém se aproxima.', 'c', 6],
      ['destruir', 'Quebrá-lo antes que cause problemas', { happiness: -0.4, stability: 0.3 }, 'O espelho se parte em mil estilhaços, e por uma noite inteira o castelo ouve sussurros que ninguém explica.', null]]],
    ['b', 'A Verdade Incômoda', 'O espelho mostra que o tesoureiro desvia moedas pequenas, mas constantes, há anos. A prova é um espelho: ninguém mais acreditaria.', [
      ['confrontar', 'Confrontar o tesoureiro com o que viu', { gold: 100, stability: -0.6 }, 'O tesoureiro devolve parte do que tomou, chorando. A corte ouve rumores de bruxaria e começa a olhar torto para o rei.', 'd', 7],
      ['ocultar', 'Guardar o segredo e vigiar de longe', { stability: 0.3, happiness: -0.5 }, 'O rei passa a conferir os livros por conta própria. O tesoureiro nunca saberá por que ficou tão pontual de repente.', 'd', 7]]],
    ['c', 'O Preço do Estudo', 'Os sábios dizem que entender o espelho exige tempo, tinta rara e uma torre só para ele. Pedem recursos e silêncio.', [
      ['financiar', 'Financiar a torre de estudo', { gold: -220, happiness: 0.2 }, 'A torre sobe depressa. Os sábios trabalham dia e noite e mandam recados cada vez mais enigmáticos.', 'd', 8],
      ['limitar', 'Dar só uma sala e uma bolsa pequena', { gold: -60, stability: -0.2 }, 'Os sábios se queixam do pouco, mas trabalham. O espelho, dizem, parece gostar de quem economiza.', 'd', 8]]],
    ['d', 'O Último Reflexo', 'Numa noite de lua nova, o espelho mostra o fim do reinado em imagens confusas: festas, muralhas, um rio de gente. Ninguém sabe se é futuro, aviso ou espelho.', [
      ['publicar', 'Contar à cidade o que o espelho mostrou', { gold: -100, happiness: 0.8, stability: -0.3 }, 'A cidade debate por semanas o que as imagens significam. Alguns choram, outros brindam, e todos prestam mais atenção ao rei.', null],
      ['selar', 'Trancar o espelho no cofre da torre', { gold: -80, stability: 0.7 }, 'O espelho é trancado com sete chaves. Dizem que, em noites de lua nova, ainda se vê luz sob a porta.', null]]],
  ] },
  { id: 'estiagem', icon: '🌵', category: 'natureza', steps: [
    ['a', 'A Longa Estiagem', 'Três meses sem uma gota de chuva. O rio recua, as nascentes secam e as plantações amarelam como palha. A corte espera uma palavra do rei.', [
      ['pocos', 'Mandar cavar poços fundos nas aldeias', { gold: -160, happiness: 0.3 }, 'Os poços descem até onde a terra ainda guarda água. As aldeias ganham um novo ponto de encontro e uma nova fonte de brigas.', 'b', 7],
      ['rezar', 'Convocar procissões e pedir a chuva', { gold: -60, happiness: 0.4, stability: -0.2 }, 'As procissões enchem as estradas de poeira e de fé. As nuvens, por enquanto, preferem ficar onde estão.', 'c', 6],
      ['racionar', 'Racionar a água e proibir os desperdícios', { happiness: -0.7, stability: 0.3 }, 'Os guardas medem cada balde. O povo obedece, de má vontade, e conta os dias para a próxima nuvem.', 'b', 7]]],
    ['b', 'A Disputa pelos Poços', 'Aldeias vizinhas brigam pelo uso dos poços. Num deles, dois camponeses se feriram com enxadas, e o resto cerra fileiras atrás de cada lado.', [
      ['regular', 'Criar regras e turnos para os poços', { gold: -70, stability: 0.4 }, 'Cada aldeia ganha um dia e um fiscal. A regra é injusta para todos por igual, o que, dizem, é o começo da justiça.', 'd', 7],
      ['taxar', 'Cobrar uma taxa pela água', { gold: 140, happiness: -0.9 }, 'O cofre se enche de moedas, e as aldeias se enchem de ressentimento. A água, agora, tem preço.', 'd', 7]]],
    ['c', 'Os Sacerdotes da Chuva', 'Uma seita itinerante promete trazer a chuva em troca de um dízimo extraordinário e de um templo erguido em três dias.', [
      ['aceitar', 'Aceitar o trato e pagar o dízimo', { happiness: 1.2, gold: -100 }, 'Quatro dias depois, o céu se fecha e a chuva cai em torrente. O povo dança na lama, e a seita parte carregada de bênçãos.', 'd', 6, 0.45, { happiness: -1.0, gold: -200 }, 'Os sacerdotes partem com o dízimo, e o céu continua limpo. O povo percebe que foi enganado e a corte, que foi cúmplice.'],
      ['expulsar', 'Mandá-los embora da cidade', { stability: 0.3, happiness: -0.4 }, 'Os sacerdotes saem sob vaias e promessas de maldição. Se chover, o povo dirá que foi o rei; se não chover, também.', 'd', 6]]],
    ['d', 'A Chuva Chega', 'Na primeira semana de outono, finalmente, nuvens negras tomam o céu. A chuva cai mansa e depois com força, e o rio volta a ocupar o leito.', [
      ['cisternas', 'Construir cisternas para a próxima seca', { gold: -200, happiness: 0.6, stability: 0.4 }, 'Cada aldeia ganha uma cisterna de pedra com o brasão do reino. Na próxima estiagem, o rei não será pego desprevenido.', null],
      ['festa', 'Fazer uma festa da chuva', { gold: -120, happiness: 1.1 }, 'A praça se enche de crianças molhadas, música e barracas. É a festa mais barulhenta que a cidade já viu.', null]]],
  ] },
  { id: 'bandeira', icon: '🚩', category: 'militar', steps: [
    ['a', 'A Bandeira Rasgada', 'Num fim de festa, um velho soldado, bêbado e furioso, rasga a bandeira do regimento diante dos recrutas e grita que o reino esqueceu seus veteranos.', [
      ['punir', 'Puni-lo diante dos recrutas', { stability: 0.3, happiness: -0.5 }, 'O velho é chicoteado em público. Os recrutas aprendem a lição, e os veteranos aprendem a guardar rancor.', 'b', 6],
      ['perdoar', 'Perdoá-lo e ouvi-lo em particular', { gold: -40, happiness: 0.3 }, 'No gabinete do rei, o soldado fala por uma hora sobre guerras que ninguém mais lembra. Sai de lá mais calmo e mais respeitado.', 'c', 5],
      ['ignorar', 'Fingir que nada aconteceu', { stability: -0.3 }, 'A corte faz de conta, e o regimento sabe que o rei faz de conta. A bandeira continua rasgada num canto do quartel.', 'c', 5]]],
    ['b', 'Os Veteranos Ressentidos', 'Os antigos companheiros do soldado punido deixam de comparecer aos treinos. Ninguém desertou, mas ninguém aparece.', [
      ['dialogar', 'Chamá-los e prometer pensões justas', { gold: -90, stability: 0.3 }, 'Os veteranos voltam ao quartel, desconfiados, mas voltam. A promessa de pensão agora pesa no orçamento.', 'd', 7],
      ['dispensar', 'Dispensá-los e chamar recrutas novos', { gold: -30, stability: -0.5, happiness: -0.3 }, 'O regimento se renova, e a experiência vai embora com os dispensados. O quartel fica mais barulhento e menos sábio.', 'd', 7]]],
    ['c', 'A Nova Bandeira', 'Alguém sugere substituir a bandeira rasgada por uma nova, com o brasão do rei. O alfaiate real pede o preço do bordado.', [
      ['bordar', 'Encomendar um bordado caprichado', { gold: -130, happiness: 0.5 }, 'A nova bandeira, bordada a ouro, é entregue em cerimônia. Os soldados a olham com um orgulho que não sentiam há anos.', 'd', 6],
      ['reaproveitar', 'Remendar a velha e hasteá-la', { gold: -30, stability: -0.2 }, 'A bandeira remendada é hasteada com uma cicatriz visível. Alguns veteranos acham que é a mais honrada de todas.', 'd', 6]]],
    ['d', 'O Desfile', 'O regimento pede para desfilar, bandeira à frente, pela avenida principal. O povo gosta de desfiles, e o tesoureiro, nem tanto.', [
      ['publico', 'Realizar um grande desfile público', { gold: -150, happiness: 0.9, stability: 0.4 }, 'A cidade inteira acompanha o regimento com flores e gritos. Os veteranos choram, os recrutas marcham mais altos.', null],
      ['privada', 'Fazer uma cerimônia só para a tropa', { gold: -50, stability: 0.6 }, 'A cerimônia é simples e solene. A bandeira é hasteada, e o velho soldado recebe uma medalha sem discurso.', null]]],
  ] },
  { id: 'banquete', icon: '🍷', category: 'diplomacia', steps: [
    ['a', 'O Banquete dos Embaixadores', 'A corte prepara um banquete para os embaixadores de três reinos. Na véspera, um criado sussurra que alguém planeja envenenar o vinho para criar um escândalo.', [
      ['provadores', 'Pôr provadores em todas as taças', { gold: -60 }, 'Seis provadores prestam seu serviço silencioso. O banquete segue, mas o vinho chega à mesa morno e tenso.', 'b', 5],
      ['cancelar', 'Cancelar o banquete por precaução', { gold: -40, stability: -0.4, happiness: -0.2 }, 'Os embaixadores recebem um bilhete elegante de desculpas, e a corte passa semanas explicando o que não pode explicar.', null],
      ['seguir', 'Seguir como planejado, sem alarde', { gold: -100, happiness: 0.3 }, 'As taças tilintam, os brindes soam e ninguém sabe do boato. Os convidados comem tranquilos. O rei, nem tanto.', 'c', 5]]],
    ['b', 'O Provador Cai', 'No meio do jantar, um dos provadores tomba. Era só um desmaio por nervosismo, mas três embaixadores já se levantaram da mesa.', [
      ['investigar', 'Investigar e mostrar transparência', { gold: -110, stability: 0.3 }, 'O rei pede um médico em voz alta e explica tudo aos convidados. A calma do trono acalma a sala inteira.', 'd', 6],
      ['abafar', 'Dizer que foi um mal-estar e seguir', { stability: -0.2, happiness: 0.2 }, 'O desmaio vira anedota, e a verdade vira rumor. Um dos embaixadores sai sem sobremesa.', 'd', 6]]],
    ['c', 'O Brinde Perigoso', 'O embaixador do reino rival levanta a taça e propõe um brinde a "tempos de paz duradoura". Seu sorriso é largo demais para ser inocente.', [
      ['brindar', 'Brindar à paz', { happiness: 0.8, gold: -80 }, 'As taças se encontram, e o salão inteiro aplaude. Naquela noite, até os rivais parecem amigos.', 'd', 5, 0.7, { stability: -0.9, gold: -160 }, 'O brinde é seguido de uma frase venenosa do embaixador, e o salão congela. O rei responde à altura, mas o escândalo já está servido.'],
      ['recusar', 'Recusar educadamente o brinde', { happiness: -0.3, stability: 0.2 }, 'O rei diz que prefere brindar a atos e não a palavras. O embaixador sorri sem graça, e o salão toma nota.', 'd', 5]]],
    ['d', 'A Carta do Embaixador', 'Dias depois, chega uma carta do embaixador do reino mais poderoso. Ele agradece a hospitalidade e sugere, entre linhas, uma aproximação.', [
      ['agradecer', 'Responder com cortesia e cautela', { gold: -70, stability: 0.5 }, 'A resposta é educada e vaga. A porta fica aberta, mas ninguém entra por ela com pressa.', null],
      ['retribuir', 'Enviar presentes e um convite de volta', { gold: -200, happiness: 0.7 }, 'Os presentes cruzam a fronteira em carroças enfeitadas. A cortesia, afinal, é a moeda mais antiga da diplomacia.', null]]],
  ] },
];
module.exports = { ARCS: ARCS3, EVENTS: build(ARCS3) };
