// ARCOS DE HISTÓRIA — Etapa 63: seis arcos novos, escritos à mão, no mesmo formato de arcos.js (3 a 4 passos, ramificação pelas escolhas, atraso entre etapas).
// Passo: [id, título, texto, [ [chave, rótulo, efeito, desfecho, próximoPasso|null, dias, chance?, efeitoFalha?, desfechoFalha?] ], prazoDias?]
const { build } = require('./arcos');
const ARCS2 = [
  { id: 'cartografo', icon: '🗺️', category: 'exploracao', steps: [
    ['a', 'O Cartógrafo Cego', 'Um velho cartógrafo, já sem a vista, pede abrigo e jura ter desenhado de memória as terras além das montanhas. Seus mapas são belos, mas ninguém sabe se são verdadeiros.', [
      ['abrigar', 'Dar-lhe abrigo e tinta', { gold: -70, happiness: 0.4 }, 'O velho trabalha dia e noite, e as paredes do seu quarto se cobrem de linhas e nomes que ninguém conhece.', 'b', 6],
      ['testar', 'Mandar conferir um dos mapas antes', { gold: -110 }, 'Dois batedores voltam em três semanas: o mapa errava as distâncias, mas acertava um rio que ninguém conhecia.', 'c', 5],
      ['dispensar', 'Agradecer e dispensá-lo', { happiness: -0.3 }, 'O cartógrafo parte em silêncio, levando consigo o que ninguém mais saberá.', null]]],
    ['b', 'A Rota das Estrelas', 'O cartógrafo afirma que as terras do além-montanha se orientam pelas estrelas, e que há uma rota segura se alguém aprender a lê-las. Pede um aprendiz e um observatório.', [
      ['aprendiz', 'Dar-lhe um aprendiz e uma torre de observação', { gold: -200, stability: 0.4, happiness: 0.5 }, 'O aprendiz aprende a ler o céu. O cartógrafo sorri pela primeira vez, e a torre da capital passa a ter um novo morador.', 'd', 8],
      ['guardar', 'Guardar os mapas apenas para o trono', { gold: -60 }, 'Os mapas são trancados no arquivo real. O cartógrafo se cala, e ninguém mais os verá.', null]]],
    ['c', 'O Rio Desconhecido', 'O rio do mapa existe, mas corta terras de um clã que ninguém conhece. Os batedores voltaram com um convite estranho para um banquete na margem.', [
      ['banquete', 'Aceitar o convite e ir à margem do rio', { gold: -100, happiness: 0.6 }, 'O clã recebe os enviados com mel e carne assada, e pede apenas notícias do mundo em troca.', 'd', 7, 0.65, { gold: -120, happiness: -0.6 }, 'O banquete era uma emboscada educada: os enviados voltam descalços e sem as mulas.'],
      ['ignorar', 'Ignorar o convite', { stability: -0.2 }, 'O convite fica sem resposta. O rio continua lá, e o clã também.', null]]],
    ['d', 'O Atlas do Reino', 'O cartógrafo termina o seu atlas. Pede que seja copiado e distribuído, ou que seja guardado como segredo de Estado. A corte se divide.', [
      ['publicar', 'Copiar o atlas e distribuí-lo a viajantes e mercadores', { gold: -180, happiness: 1.2, stability: 0.4 }, 'O atlas circula, e mercadores de longe passam a chegar com histórias novas e moedas antigas.', null],
      ['segredo', 'Guardar o atlas como segredo de Estado', { gold: -60, stability: 1.0 }, 'O atlas é trancado, e o reino ganha uma vantagem que só quem conhece o segredo pode usar.', null],
      ['vender', 'Vender cópias a reinos amigos', { gold: 260, happiness: -0.3 }, 'Os cofres recebem uma boa soma, e a corte discute por semanas se foi bom negócio.', null]]],
  ] },
  { id: 'peste_corvos', icon: '🐦‍⬛', category: 'saude', steps: [
    ['a', 'Os Corvos da Torre', 'Corvos em bandos negros começam a pousar sobre os telhados do bairro dos curtumes. O povo murmura que é presságio, e dois velhos juram que o mesmo aconteceu antes da grande febre.', [
      ['espantar', 'Mandar espantar os corvos com fogueiras', { gold: -50, happiness: -0.2 }, 'Os corvos partem, mas voltam na noite seguinte, mais numerosos.', 'b', 4],
      ['observar', 'Mandar um médico observar o bairro', { gold: -80 }, 'O médico passa três dias entre curtidores e volta com notas e uma pergunta incômoda.', 'c', 5],
      ['ignorar', 'Tratar como superstição', { happiness: -0.4 }, 'A corte dá de ombros. O povo, não.', 'b', 9]]],
    ['b', 'Os Primeiros Doentes', 'Três curtidores caem de cama com tosse e manchas escuras. O bairro pede ajuda, e os vizinhos já fecham as portas.', [
      ['isolar', 'Isolar o bairro dos curtumes', { gold: -120, happiness: -1.0, stability: 0.4 }, 'Cordões e guardas cercam o bairro. O povo reclama, mas a doença não passa para além das cordas.', 'd', 8],
      ['hospital', 'Abrir um hospital de campanha', { gold: -220, happiness: 0.6, stability: 0.5 }, 'Tendas, água fervida e panos limpos. Os médicos trabalham com máscaras de linho e ervas.', 'd', 8],
      ['rezar', 'Convocar procissões de oração', { gold: -40, happiness: 0.4, stability: -0.4 }, 'As procissões enchem as ruas — e espalham a doença com a mesma força com que consolam o povo.', 'd', 6]]],
    ['c', 'A Pergunta do Médico', 'O médico acha que os corvos comem a carniça dos curtumes e que o mal sai da água suja dos tanques. Pede para mudar os curtumes para fora das muralhas, o que arruinará muitos artesãos.', [
      ['mudar', 'Mudar os curtumes para fora das muralhas', { gold: -260, happiness: -0.5, stability: 0.6 }, 'Os curtidores protestam, mas o bairro novo tem água corrente, e os corvos seguem os tanques para longe.', 'd', 9],
      ['limpar', 'Limpar os tanques e fiscalizar', { gold: -120, stability: 0.3 }, 'Os fiscais multam quem joga carniça nos tanques. O cheiro melhora, e a dúvida também.', 'd', 7]]],
    ['d', 'O Fim dos Corvos', 'Os corvos somem como vieram. O médico pede que o aprendizado seja registrado e que um posto de vigia sanitária fique nos curtumes. Os nobres acham caro.', [
      ['posto', 'Criar o posto de vigia sanitária', { gold: -200, stability: 0.8, happiness: 0.8 }, 'O posto fica, o livro do médico é copiado, e na próxima vez que os corvos pousarem, o reino já saberá o que fazer.', null],
      ['esquecer', 'Encerrar o assunto sem novos gastos', { stability: -0.2 }, 'A economia é aplaudida, e o livro do médico fica na estante. Os corvos, talvez, também lembrem.', null]]],
  ] },
  { id: 'cavaleiro', icon: '🛡️', category: 'militar', steps: [
    ['a', 'O Cavaleiro sem Senhor', 'Um cavaleiro de armadura riscada chega ao portão, sem brasão nem senhor. Diz ter perdido o rei que servia e oferece a espada a quem lhe der um propósito.', [
      ['aceitar', 'Aceitar o seu juramento', { gold: -90, stability: 0.4 }, 'O cavaleiro se ajoelha e jura. Seus olhos, porém, parecem fixos em algo muito distante.', 'b', 7],
      ['provar', 'Pedir uma prova de valor antes', { gold: -60 }, 'O cavaleiro vence três guardas em duelo sem tirar sangue de nenhum. A corte se impressiona.', 'b', 5],
      ['recusar', 'Recusar sem ouvi-lo', { happiness: -0.3 }, 'O cavaleiro parte pela estrada sem protestar. Pela primeira vez em meses, alguém parece aliviado.', null]]],
    ['b', 'O Voto Secreto', 'O cavaleiro confessa o seu passado: fez um voto de proteger uma família inteira, e falhou. Procura o filho mais novo dessa família, hoje criado como camponês nas suas terras.', [
      ['buscar', 'Ajudá-lo a buscar o menino', { gold: -120, happiness: 0.5 }, 'Cavaleiro e batedores percorrem aldeias por duas semanas, sem pressa e sem desistir.', 'c', 8],
      ['proibir', 'Proibir a busca: o menino vive em paz', { stability: 0.3, happiness: -0.4 }, 'O cavaleiro obedece, mas passa a olhar para os campos com uma tristeza que a corte nota.', 'd', 10]]],
    ['c', 'O Menino e o Penhasco', 'O menino é encontrado, mas está doente, e a aldeia o esconde por medo do cavaleiro. O povo pede que o rei decida entre a vontade do cavaleiro, a do menino e a da aldeia.', [
      ['menino', 'Deixar que o menino escolha e pagar os cuidados da sua doença', { gold: -40, happiness: 1.0, stability: 0.2 }, 'O menino, tímido, escolhe ficar na aldeia — mas aceita que o cavaleiro vá visitá-lo uma vez por ano.', 'd', 6],
      ['cavaleiro', 'Entregar o menino ao cavaleiro', { stability: 0.4, happiness: -1.2 }, 'A aldeia chora, e o cavaleiro, envergonhado, prefere partir sem agradecer.', 'd', 6],
      ['aldeia', 'Dar a palavra final à aldeia', { gold: -40, happiness: 0.5 }, 'A aldeia mantém o menino. O cavaleiro baixa a cabeça e aceita, sem uma palavra.', 'd', 6]]],
    ['d', 'O Juramento Cumprido', 'O cavaleiro, enfim em paz, pede apenas um posto discreto na muralha, longe das honrarias. A corte oferece mais; ele recusa tudo e pede uma coisa só: que o seu nome nunca seja gravado em pedra.', [
      ['posto', 'Dar-lhe o posto discreto que pediu, com soldo vitalício', { gold: -30, stability: 0.8, happiness: 0.6 }, 'O cavaleiro vira o vigia mais respeitado do reino, sem nome gravado em lugar algum.', null],
      ['honrar', 'Honrá-lo em público, apesar do pedido', { gold: -150, happiness: 1.2, stability: 0.3 }, 'A cerimônia emociona o povo, e o cavaleiro agradece — com uma tristeza gentil no rosto.', null]]],
  ] },
  { id: 'sal', icon: '🧂', category: 'economia', steps: [
    ['a', 'O Sal que Sumiu', 'Os armazéns do sal estão quase vazios, e os preços da carne salgada dobraram em três semanas. Os comerciantes culpam o inverno; o povo culpa os comerciantes.', [
      ['investigar', 'Mandar investigar os armazéns', { gold: -90 }, 'Os fiscais acham sacos reabertos, números rasurados e um escrivão que sorri demais.', 'b', 6],
      ['importar', 'Importar sal de fora, a preço alto', { gold: -200, happiness: 0.6 }, 'Chega sal importado, e o preço cai. Mas a pergunta continua: para onde foi o sal daqui?', 'b', 8],
      ['esperar', 'Esperar o inverno passar', { happiness: -0.8 }, 'O povo reclama, e a carne salgada continua cara.', 'b', 10]]],
    ['b', 'O Escrivão que Sorria', 'O escrivão dos armazéns confessa, entre lágrimas: um nobre local vinha desviando o sal para vendê-lo a caravanas de fora, e ameaçou sua família. Ele pede proteção e clemência.', [
      ['proteger', 'Proteger o escrivão e abrir o processo', { gold: -80, stability: -0.4, happiness: 0.5 }, 'O escrivão é escondido, e o processo começa. A corte se divide em apoiadores e inimigos.', 'c', 7],
      ['abafar', 'Abafar o caso para evitar uma crise', { stability: 0.4, happiness: -0.8 }, 'O escrivão é transferido para longe. O nobre continua a receber a corte, sorrindo.', 'd', 9]]],
    ['c', 'O Julgamento do Nobre', 'O nobre tem aliados, e o julgamento será visto por todo o reino. Se condenado, perde terras e honra; se absolvido, o rei perde crédito.', [
      ['condenar', 'Conduzir o julgamento até a condenação', { stability: -0.6, happiness: 1.2, gold: 140 }, 'O nobre perde terras e honra. O sal volta aos armazéns, e o povo aplaude na praça.', 'd', 6, 0.6, { stability: -1.0, happiness: -0.8 }, 'O nobre é absolvido por um voto, e a corte comenta por meses que o rei não conseguiu o que quis.'],
      ['acordo', 'Fechar um acordo: multa e exílio', { gold: 100, stability: 0.4, happiness: -0.4 }, 'O nobre paga uma multa pesada e parte para o exílio. Ninguém fica totalmente satisfeito.', 'd', 6]]],
    ['d', 'Os Armazéns Novos', 'Passado o escândalo, o conselho propõe armazéns novos, com dois escrivães, selos duplos e inspeção surpresa. Custará caro, mas ninguém quer ver o sal sumir outra vez.', [
      ['construir', 'Construir os armazéns com selos duplos', { gold: -220, stability: 0.8, happiness: 0.6 }, 'Os novos armazéns são inaugurados com festa, e uma lei obriga a contagem pública do sal a cada estação.', null],
      ['manter', 'Manter os armazéns antigos e fiscalizar mais', { gold: -60, stability: 0.2 }, 'A fiscalização melhora um pouco. O velho cheiro de sal e de segredo permanece.', null]]],
  ] },
  { id: 'menestrel', icon: '🎻', category: 'cultura', steps: [
    ['a', 'A Canção Proibida', 'Um menestrel canta numa taverna uma balada que zomba do conselheiro-mor, e a platéia repete o refrão. O conselheiro exige que o cantor seja preso.', [
      ['prender', 'Prender o menestrel', { stability: 0.4, happiness: -1.0 }, 'O menestrel é preso, e a balada se espalha mais depressa do que antes, agora em tom de lamento.', 'b', 6],
      ['ouvir', 'Mandar chamá-lo para cantar na corte', { gold: -40, happiness: 0.6 }, 'O menestrel canta a balada diante do rei. O conselheiro-mor empalidece, e a corte tenta não rir.', 'c', 5],
      ['ignorar', 'Deixar o povo cantar', { happiness: 0.3, stability: -0.2 }, 'A balada vira moda. O conselheiro-mor se retira para a sua propriedade por uma semana.', 'c', 8]]],
    ['b', 'O Menestrel na Masmorra', 'Da cela, o menestrel compõe uma nova canção — agora sobre o rei. O carcereiro, comovido, a canta aos guardas, e os guardas à cidade. A pressão cresce.', [
      ['soltar', 'Soltá-lo com um aviso severo', { happiness: 0.8, stability: -0.3 }, 'O menestrel sai com um sorriso e promete cantar apenas coisas belas — por algum tempo.', 'd', 6],
      ['manter', 'Mantê-lo preso até a poeira baixar', { stability: 0.4, happiness: -1.2 }, 'O menestrel fica preso, e a cidade não esquece. Os cantos agora são sussurros.', 'd', 9]]],
    ['c', 'O Concurso das Vozes', 'A corte, entre risadas, propõe um concurso de menestréis para o festival. O conselheiro-mor insiste que as canções sejam aprovadas antes. O povo quer liberdade para cantar.', [
      ['livre', 'Concurso livre, sem aprovação prévia', { gold: -120, happiness: 1.4, stability: -0.3 }, 'O festival tem canções belas, outras cruéis, e muitas sobre o conselheiro. A praça nunca esteve tão cheia.', 'd', 7],
      ['aprovado', 'Exigir aprovação prévia das letras', { gold: -80, stability: 0.5, happiness: -0.6 }, 'As letras aprovadas são corretas e frias. O festival acontece, mas poucos lembram dele.', 'd', 7]]],
    ['d', 'A Última Estrofe', 'O menestrel pede uma audiência final. Quer cantar uma última canção — que ninguém ouviu — diante de toda a corte. O que ela dirá, só ele sabe.', [
      ['ouvir', 'Ouvir a última canção em silêncio, com banquete para a corte', { gold: -60, happiness: 1.4, stability: 0.4 }, 'A canção é sobre o povo, o rei e o conselheiro, e ninguém ri nem se ofende. Quando termina, o silêncio dura um bom tempo.', null],
      ['recusar', 'Recusar: já basta de canções', { stability: 0.2, happiness: -0.6 }, 'O menestrel parte sem cantar. Dizem que a sua última canção ainda é cantada, em segredo, por quem a imagina.', null]]],
  ] },
  { id: 'comete', icon: '☄️', category: 'religiao', steps: [
    ['a', 'A Estrela de Cauda Longa', 'Uma estrela com cauda de fogo cruza o céu por noites seguidas. Os sacerdotes falam em juízo, os astrólogos em oportunidade, e o povo, em medo.', [
      ['calma', 'Pedir calma e mandar observá-la com cuidado', { gold: -60, happiness: 0.3 }, 'Os observadores anotam cada noite o caminho da estrela, e a corte tem algo para responder quando o povo pergunta.', 'b', 5],
      ['oracao', 'Convocar três dias de orações públicas', { gold: -80, happiness: 0.6, stability: 0.3 }, 'Os templos ficam cheios. A estrela segue no céu, e a fé dos presentes, também.', 'b', 6],
      ['ignorar', 'Tratar como fenômeno sem importância', { happiness: -0.8 }, 'O povo percebe a indiferença e o medo cresce, de casa em casa.', 'c', 4]]],
    ['b', 'Os Profetas do Fim', 'Pregadores nas praças dizem que o fim do mundo chegará quando a estrela sumir. Alguns vendem amuletos, outros pedem que se deixe o trabalho e se espere.', [
      ['proibir', 'Proibir pregações e venda de amuletos', { stability: 0.5, happiness: -0.8 }, 'Os pregadores se escondem em porões, e os amuletos passam a ser vendidos em segredo.', 'd', 6],
      ['dialogar', 'Chamar os pregadores ao conselho para ouvi-los', { gold: -40, happiness: 0.4 }, 'Os pregadores, ouvidos, se acalmam um pouco e prometem não convocar o povo a abandonar o trabalho.', 'd', 6],
      ['aproveitar', 'Cobrar uma taxa sobre os amuletos', { gold: 160, happiness: -0.5, stability: -0.3 }, 'O cofre ganha, e metade do povo comenta que o rei lucra com o medo.', 'd', 6]]],
    ['c', 'O Medo nas Ruas', 'Sem uma palavra do trono, o medo toma as ruas: lojas fechadas, trabalhadores ausentes e famílias rezando em porões. O mestre de cerimônias pede uma decisão firme.', [
      ['falar', 'O rei fala ao povo na praça', { happiness: 1.0, stability: 0.4 }, 'A voz do rei, firme e calma, devolve ao povo algo que a estrela havia levado.', 'd', 5, 0.7, { happiness: -0.8 }, 'O rei fala, mas a voz falha, e o povo percebe o medo dele também.'],
      ['festa', 'Declarar uma festa da luz', { gold: -140, happiness: 1.4 }, 'Lanternas, música e danças tomam as ruas. Sob a estrela, o povo aprende a rir dela.', 'd', 6]]],
    ['d', 'A Noite em que a Estrela Sumiu', 'Numa noite clara, a estrela desaparece. Nada acontece. Os sacerdotes explicam, os astrólogos se vangloriam e o povo respira. Cabe ao rei dar sentido ao que passou.', [
      ['registro', 'Mandar registrar tudo para as próximas gerações', { gold: -100, stability: 0.8, happiness: 0.6 }, 'O livro da estrela é guardado no arquivo real, e na próxima vez que ela voltar, o reino saberá o que fazer.', null],
      ['monumento', 'Erguer um pequeno monumento à noite sem fim', { gold: -180, happiness: 1.2, stability: 0.4 }, 'Uma coluna de pedra pálida é erguida na praça. Os mais velhos contam às crianças a história da estrela.', null]]],
  ] },
];
module.exports = { ARCS: ARCS2, EVENTS: build(ARCS2) };
