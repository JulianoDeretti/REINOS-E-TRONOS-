// ARCOS DE ORIGEM — Etapa 92: um arco de abertura (3 passos) para cada origem do reino. Ficam FORA do sorteio comum (chainOnly): só aparecem, no 8º dia, para quem escolheu aquela origem.
// Passo: [id, título, texto, [ [chave, rótulo, efeito, desfecho, próximoPasso|null, dias, chance?, efeitoFalha?, desfechoFalha?] ]]. Sem pronomes de gênero para o governante.
const { build } = require('./arcos');
const ARCS6 = [
  { id: 'origem_imperio', icon: '🏛️', category: 'dinastia', steps: [
    ['a', 'O Selo do Império', 'Entre os pertences do povo há um selo imperial que ainda abre portas, e mais de um mercador de fora pergunta se o novo reino pretende se dizer herdeiro do império caído.', [
      ['reivindicar', 'Reivindicar a herança do império', { stability: 0.6, happiness: -0.3 }, 'A palavra "império" volta aos discursos, e os vizinhos passam a olhar o reino com respeito e desconfiança.', 'b', 8],
      ['discreto', 'Guardar o selo e falar pouco', { gold: 60, stability: 0.2, happiness: -0.2 }, 'O selo vai para um cofre. Quem sabe dele guarda silêncio, e o reino cresce sem alarde.', 'c', 8]]],
    ['b', 'Os Embaixadores', 'Dois reinos vizinhos enviam embaixadores para saber se o novo trono quer ser aliado ou rival. A corte se divide sobre qual resposta dar.', [
      ['aliar', 'Oferecer uma aliança', { gold: -100, happiness: 0.5, stability: 0.4 }, 'A aliança é assinada em pergaminho caro. Os embaixadores partem satisfeitos e deixam presentes.', 'c', 8],
      ['altivez', 'Responder com altivez', { stability: 0.5, happiness: -0.5 }, 'Os embaixadores saem ofendidos, e a corte aplaude a firmeza, mas ninguém dorme tranquilo.', 'c', 8]]],
    ['c', 'O Primeiro Tributo', 'Um comerciante de fora oferece pagar um tributo para usar o nome do império como garantia de seus negócios.', [
      ['aceitar', 'Aceitar o tributo', { gold: 220, stability: -0.2 }, 'O ouro entra, e o nome do império vira mercadoria. Alguns nobres torcem o nariz.', null, 0],
      ['recusar', 'Recusar: o nome não está à venda', { stability: 0.5, happiness: 0.4, gold: -40 }, 'A recusa corre as ruas, e o povo se sente parte de algo maior do que uma conta.', null, 0]]],
  ] },
  { id: 'origem_colonos', icon: '⛵', category: 'populacao', steps: [
    ['a', 'Os Navios na Praia', 'Os navios que trouxeram o povo estão encalhados na praia. Há quem queira desmontá-los para a madeira e quem queira guardá-los para o caso de precisar partir.', [
      ['desmontar', 'Desmontar os navios para a madeira', { wood: 300, happiness: -0.4 }, 'As tábuas viram casas e celeiros, e alguns velhos ficam olhando o mar em silêncio.', 'b', 8],
      ['guardar', 'Guardar um navio para emergências', { gold: -80, stability: 0.4 }, 'Um navio fica de pé no estaleiro: promessa de saída e de comércio.', 'b', 8]]],
    ['b', 'A Primeira Colheita', 'A terra nova é estranha, e as sementes trazidas do outro lado do mar não pegam bem. Os mais velhos pedem calma, os jovens pedem pressa.', [
      ['pressa', 'Plantar tudo de uma vez', { food: -150, happiness: 0.3 }, 'Parte da semente apodrece, mas o que vinga alimenta o povo mais cedo do que se esperava.', 'c', 8, 0.6, { food: -250, happiness: -0.5 }, 'A pressa custou caro: boa parte da semente se perdeu e o povo passou fome.'],
      ['calma', 'Testar a terra em pequenos canteiros', { food: -60, stability: 0.3 }, 'A cautela salva a semente, e o povo aprende o que a terra aceita.', 'c', 8]]],
    ['c', 'O Nome da Terra', 'Os colonos discutem como chamar a terra nova: com o nome da terra que deixaram, ou com um nome novo.', [
      ['antigo', 'Manter o nome de origem', { happiness: 0.8, stability: 0.2, gold: -30 }, 'O nome antigo atravessa o mar de novo, e o povo se sente em casa.', null, 0],
      ['novo', 'Criar um nome novo', { stability: 0.6, happiness: -0.3 }, 'A terra ganha nome, e o povo ganha um motivo para deixar de olhar para trás.', null, 0]]],
  ] },
  { id: 'origem_cla', icon: '⛰️', category: 'militar', steps: [
    ['a', 'O Conselho de Anciãos', 'Os anciãos do clã exigem ser ouvidos antes de qualquer decisão do trono, como sempre foi nas montanhas.', [
      ['ouvir', 'Dar assento aos anciãos no conselho', { stability: 0.7, gold: -60 }, 'Os anciãos sentam-se à mesa do conselho e as decisões passam a levar mais tempo e a ter mais raiz.', 'b', 8],
      ['limitar', 'Ouvi-los, mas decidir sozinho o que for urgente', { stability: 0.2, happiness: -0.3 }, 'Os anciãos aceitam, de má vontade, e guardam a lista dos assuntos em que não foram ouvidos.', 'b', 8]]],
    ['b', 'O Desfiladeiro', 'Um desfiladeiro estreito é a única entrada do vale. Fortificá-lo custa ouro e homens; deixá-lo aberto é arriscar tudo numa noite.', [
      ['fortificar', 'Fortificar o desfiladeiro', { gold: -200, stability: 0.8 }, 'As pedras do vale viram uma muralha, e o clã dorme com a certeza de que ninguém passa sem pedir licença.', 'c', 8],
      ['vigias', 'Manter só vigias nas pontas', { gold: -50, stability: 0.2 }, 'Os vigias ficam acordados em turnos, e o clã aposta na vigilância mais do que na pedra.', 'c', 8]]],
    ['c', 'A Pedra de Fundação', 'O clã quer erguer uma grande pedra no centro da capital, para lembrar de onde veio.', [
      ['erguer', 'Erguer a pedra com a ajuda de todos', { stone: -150, happiness: 1.0, stability: 0.4 }, 'A pedra sobe ao som de cantos antigos, e o povo passa a chamar a capital de "a casa do vale".', null, 0],
      ['adiar', 'Adiar: há obras mais urgentes', { stone: 0, happiness: -0.4 }, 'A pedra fica deitada na praça por um bom tempo, e muita gente se senta nela para conversar.', null, 0]]],
  ] },
  { id: 'origem_republica', icon: '⚖️', category: 'economia', steps: [
    ['a', 'A Guilda dos Cambistas', 'A guilda mais poderosa da cidade oferece financiar as primeiras obras, em troca de uma cadeira cativa no conselho.', [
      ['aceitar', 'Aceitar o dinheiro e a cadeira', { gold: 300, stability: -0.4 }, 'O ouro entra rápido, e a guilda passa a ter voz em decisões que não lhe dizem respeito.', 'b', 8],
      ['recusar', 'Recusar: o conselho não se vende', { stability: 0.5, gold: -60 }, 'A guilda se retira, ofendida, e promete lembrar disso na hora de renovar contratos.', 'b', 8]]],
    ['b', 'O Contrato do Porto', 'Duas casas comerciais disputam o contrato do porto. Uma paga mais; a outra promete ensinar ofício aos filhos do povo.', [
      ['pagar_mais', 'Fechar com quem paga mais', { gold: 250, happiness: -0.4 }, 'O ouro entra, e os filhos do povo seguem sem ofício.', 'c', 8],
      ['ofício', 'Fechar com quem ensina ofício', { gold: -40, happiness: 0.7, stability: 0.3 }, 'As oficinas se enchem de aprendizes, e a cidade ganha mãos habilidosas.', 'c', 8]]],
    ['c', 'O Imposto Justo', 'Os comerciantes pedem um imposto único e simples, em vez das taxas que mudam a cada mês.', [
      ['unico', 'Adotar o imposto único', { gold: 120, stability: 0.4, happiness: -0.3 }, 'As contas ficam claras, e o ouro corre sem as tradicionais voltas.', null, 0],
      ['manter', 'Manter as taxas como estão', { stability: -0.2, happiness: 0.3 }, 'Ninguém gosta, mas ninguém se rebela: os costumes se mantêm.', null, 0]]],
  ] },
  { id: 'origem_ordem', icon: '⛪', category: 'religiao', steps: [
    ['a', 'O Voto Fundador', 'A ordem que fundou o reino guarda um voto antigo: não cobrar mais do que o necessário. Cumpri-lo à risca esvazia o cofre.', [
      ['cumprir', 'Cumprir o voto à risca', { gold: -120, happiness: 0.8, stability: 0.5 }, 'O voto é cumprido, e o povo vê no trono um exemplo de fé.', 'b', 8],
      ['interpretar', 'Reinterpretar o voto para o tempo de hoje', { gold: 80, stability: -0.3 }, 'Os mais rígidos da ordem murmuram, mas o cofre respira.', 'b', 8]]],
    ['b', 'O Mosteiro', 'Os irmãos pedem pedra e mão de obra para erguer um mosteiro que acolha viajantes e doentes.', [
      ['erguer', 'Erguer o mosteiro', { stone: -150, happiness: 0.9, stability: 0.4 }, 'Os sinos do mosteiro marcam as horas, e os doentes têm onde se tratar.', 'c', 8],
      ['simples', 'Apenas uma capela simples', { stone: -40, stability: 0.2 }, 'Uma capela cabe no orçamento e resolve parte do problema.', 'c', 8]]],
    ['c', 'A Dúvida de um Irmão', 'Um irmão da ordem questiona publicamente se o reino está se afastando do voto original.', [
      ['debate', 'Convidar a um debate aberto', { happiness: 0.5, stability: 0.2, gold: -30 }, 'O debate dura uma noite e termina em respeito mútuo.', null, 0],
      ['silenciar', 'Pedir que a dúvida fique dentro do claustro', { stability: 0.4, happiness: -0.5 }, 'A dúvida some das praças, mas a conversa continua em voz baixa.', null, 0]]],
  ] },
  { id: 'origem_magos', icon: '🔮', category: 'magia', steps: [
    ['a', 'O Círculo de Cristais', 'Os magos pedem um espaço só deles para estudar os cristais, longe de olhos curiosos.', [
      ['torre', 'Dar-lhes uma torre isolada', { gold: -120, crystals: 40, stability: -0.2 }, 'A torre acende luzes estranhas à noite, e o povo cochicha enquanto os cristais crescem em quantidade.', 'b', 8],
      ['praca', 'Pedir que estudem em local aberto', { crystals: 10, happiness: 0.5, stability: -0.2 }, 'Os estudos viram espetáculo, e o povo aprende a não temer o que vê.', 'b', 8]]],
    ['b', 'A Experiência', 'Uma experiência dos magos dá errado e deixa a vizinhança com os cabelos arrepiados e as galinhas sem botar.', [
      ['compensar', 'Compensar os vizinhos', { gold: -90, happiness: 0.4 }, 'Os vizinhos recebem ouro e perdoam. As galinhas voltam a botar em poucos dias.', 'c', 8],
      ['proibir', 'Proibir experiências perto de casas', { stability: 0.3, crystals: -10 }, 'A regra acalma o povo e irrita os magos, que passam a trabalhar em segredo.', 'c', 8]]],
    ['c', 'O Aprendiz', 'Um jovem do povo mostra um talento estranho e pede para ser aprendiz dos magos.', [
      ['aceitar', 'Aceitar o aprendiz', { crystals: 30, happiness: 0.3, food: -40 }, 'O jovem aprende depressa e logo faz brilhar um cristal que ninguém conseguia acender.', null, 0],
      ['recusar', 'Recusar: o povo precisa de braços para o trabalho', { food: 60, happiness: -0.2 }, 'O jovem volta aos campos, e a colheita agradece.', null, 0]]],
  ] },
];
const EVENTS = build(ARCS6).map((e) => ({ ...e, chainOnly: true, weight: 0 }));
module.exports = { ARCS6, EVENTS };
