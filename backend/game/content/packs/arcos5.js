// ARCOS DE HISTÓRIA — Etapa 79: mais seis arcos escritos à mão (39 no total), no formato de arcos.js; sem prazo, como os das Etapas 63, 71 e 74.
// Passo: [id, título, texto, [ [chave, rótulo, efeito, desfecho, próximoPasso|null, dias, chance?, efeitoFalha?, desfechoFalha?] ]]
const { build } = require('./arcos');
const ARCS5 = [
  { id: 'ferreiro', icon: '🗡️', category: 'tecnologia', steps: [
    ['a', 'A Espada Sem Nome', 'O melhor ferreiro da cidade pede ouro e carvão para forjar uma lâmina que, jura ele, será a maior que o reino já viu. Os aprendizes dizem que ele não dorme há três dias.', [
      ['financiar', 'Financiar a obra por inteiro', { gold: -180, stability: 0.2 }, 'O ferreiro agradece em silêncio e acende a forja. Pela janela, a luz vermelha não se apaga por noites seguidas.', 'b', 7],
      ['limite', 'Dar-lhe uma quantia limitada e pedir contas', { gold: -80, happiness: -0.2 }, 'O ferreiro aceita com cara de ofendido. Dali em diante cada moeda é anotada num livro, e cada gasto, discutido.', 'c', 7],
      ['recusar', 'Recusar: o reino tem gastos mais urgentes', { stability: 0.2, happiness: -0.4 }, 'O mestre guarda o martelo e vai embora sem dizer palavra. Boatos dizem que algum reino rival já o chamou.', 'd', 6]]],
    ['b', 'A Lâmina na Forja', 'Depois de semanas, a espada ganha forma, mas o ferreiro recusa-se a mostrá-la. Pede mais ouro e promete que o último ajuste fará toda a diferença.', [
      ['pagar', 'Pagar o ajuste final', { gold: -120, stability: 0.2 }, 'O ferreiro trabalha mais três noites e, ao amanhecer, entrega a espada embrulhada em panos negros.', 'd', 6, 0.7, { gold: -60, happiness: -0.4 }, 'O ajuste racha a lâmina na última têmpera. O ferreiro chora, e o ouro vira sucata.'],
      ['ver', 'Exigir ver a espada antes de pagar mais', { stability: -0.2, happiness: 0.2 }, 'O ferreiro estremece, mas obedece. A espada é bela e ainda áspera, e o rei decide o que fazer.', 'c', 6]]],
    ['c', 'O Nome da Espada', 'A lâmina está pronta, e a corte discute como chamá-la. Os cavaleiros querem um nome de guerra; os clérigos, um nome santo; o ferreiro só pede que ninguém lhe dê nome nenhum.', [
      ['guerra', 'Dar-lhe um nome de guerra e entregá-la à guarda', { gold: -40, stability: 0.5 }, 'A espada recebe um nome feroz e passa a ser levada nos desfiles. Os soldados a olham como se fosse uma relíquia.', 'd', 6],
      ['sem_nome', 'Respeitar o ferreiro e deixá-la sem nome', { happiness: 0.4, stability: -0.2 }, 'A espada fica sem nome, e a lenda cresce por causa disso. O povo inventa um nome novo por semana.', 'd', 6]]],
    ['d', 'O Legado do Mestre', 'Seja qual for a espada, o ferreiro já tem fama. Aprendizes de longe batem à porta da oficina, e o reino precisa decidir se esse talento fica ou se vai embora.', [
      ['escola', 'Fundar uma escola de ferreiros em seu nome', { gold: -220, stability: 0.6, happiness: 0.5 }, 'A escola nasce ao lado da forja. Em poucos anos, o reino ganha ferreiros que sabem tratar o aço como seu mestre.', null],
      ['pensao', 'Dar-lhe uma pensão e um título', { gold: -120, stability: 0.4 }, 'O ferreiro recebe o título sem sorrir e continua a trabalhar na mesma bancada, como se nada tivesse mudado.', null]]],
  ] },
  { id: 'jardim', icon: '🌿', category: 'natureza', steps: [
    ['a', 'O Jardim Proibido', 'Atrás dos muros da corte, um botânico cultiva plantas que ninguém conhece. Diz que podem curar febres, mas o capelão avisa que algumas parecem ter sido trazidas de terras malditas.', [
      ['apoiar', 'Apoiar o botânico e abrir verba para o jardim', { gold: -90, stability: -0.2 }, 'O botânico ganha seu canteiro, uma estufa de vidro e a desconfiança do capelão, que passa a rezar em frente ao muro.', 'b', 6],
      ['inspecionar', 'Mandar inspecionar as plantas antes de decidir', { gold: -40 }, 'Dois sábios percorrem o jardim com lupas. Voltam divididos: uma planta é suspeita, e as demais parecem comuns.', 'c', 5],
      ['proibir', 'Proibir o jardim a pedido do capelão', { stability: 0.2, happiness: -0.4 }, 'O capelão sorri e o botânico não. Os canteiros são arrancados, e as plantas, queimadas num fim de tarde silencioso.', 'd', 6]]],
    ['b', 'As Primeiras Colheitas', 'As plantas florescem, e uma delas, uma raiz amarga, mostra-se de fato capaz de baixar a febre. Mas o botânico ainda não sabe a dose certa.', [
      ['testar', 'Testar a raiz num hospital, com cuidado', { gold: -70, happiness: 0.3 }, 'No hospital, os médicos ajustam a dose com paciência. Aos poucos, a febre começa a ceder nos doentes mais fracos.', 'd', 7, 0.65, { happiness: -0.6, stability: -0.4 }, 'Um paciente piora com a raiz, e o capelão aponta o dedo. A corte exige que o jardim seja fechado até segunda ordem.'],
      ['guardar', 'Guardar a raiz até que se saiba mais', { happiness: -0.3 }, 'A raiz fica no cofre e a cidade continua com febre. O botânico diz que a ciência não espera, e o rei diz que sim.', 'd', 7]]],
    ['c', 'O Que Disseram os Sábios', 'A planta suspeita tem nome numa língua antiga, e os sábios discutem o seu significado. Uns dizem que é só uma erva de pântano; outros juram que é um veneno disfarçado.', [
      ['destruir', 'Destruir só a planta suspeita e manter o resto', { stability: 0.3, happiness: -0.2 }, 'A erva é arrancada e queimada. O botânico resmunga, mas aceita, e o jardim volta a ser regado.', 'd', 6],
      ['estudar', 'Mandar estudá-la em segredo, com cautela', { gold: -100, stability: -0.3 }, 'A erva é trancada numa sala de pedra e estudada por noites. Ninguém sabe ao certo o que os sábios descobriram.', 'd', 6]]],
    ['d', 'O Futuro do Jardim', 'O que quer que tenha acontecido, o jardim ainda desperta curiosidade e medo. Falta decidir o que fazer com ele, se é que ainda há um jardim.', [
      ['hospital', 'Transformá-lo em jardim de um hospital', { gold: -200, happiness: 0.7, stability: 0.3 }, 'As ervas passam a abastecer a botica do hospital. O capelão, a contragosto, abençoa o portão de entrada.', null],
      ['publico', 'Abri-lo ao povo como jardim público', { gold: -120, happiness: 0.5 }, 'Famílias passeiam entre os canteiros aos domingos. O botânico, vigilante, explica cada planta a quem perguntar.', null]]],
  ] },
  { id: 'tecelas', icon: '🧵', category: 'economia', steps: [
    ['a', 'As Tecelãs em Greve', 'Cem tecelãs param os teares exigindo salário justo e menos horas. O mercador que as emprega diz que, se ceder, fecha as portas. A cidade, sem tecido, já sente falta.', [
      ['negociar', 'Chamar as duas partes para negociar na corte', { gold: -40, happiness: 0.2 }, 'Na sala da corte, as tecelãs e o mercador falam ao mesmo tempo. O rei espera o primeiro silêncio e propõe um acordo.', 'b', 6],
      ['mercador', 'Apoiar o mercador e mandar as tecelãs voltarem', { stability: 0.3, happiness: -0.7 }, 'A guarda acompanha as tecelãs de volta aos teares. Elas obedecem, mas as canções que cantam ao trabalhar mudam de tom.', 'c', 6],
      ['tecelas', 'Apoiar as tecelãs e pressionar o mercador', { gold: -60, stability: -0.3, happiness: 0.5 }, 'O mercador ameaça fechar a casa, e a cidade assiste à queda de braço com interesse e pipoca.', 'd', 6]]],
    ['b', 'O Acordo Difícil', 'Depois de dias, as partes aceitam um meio-termo, mas ninguém acha justo. As tecelãs querem garantias, e o mercador, tempo para se reerguer.', [
      ['subsidiar', 'Subsidiar o mercador por alguns meses', { gold: -150, happiness: 0.4 }, 'Por seis meses o tesouro paga parte da folha. As tecelãs voltam aos teares, e o mercador deixa de ameaçar a casa.', 'd', 7],
      ['guilda', 'Criar uma guilda das tecelãs com voz na corte', { gold: -70, stability: -0.2, happiness: 0.6 }, 'A guilda ganha um assento e um selo. O mercador diz que é o fim do comércio livre, e as tecelãs, que é o começo do trabalho justo.', 'd', 7]]],
    ['c', 'O Silêncio dos Teares', 'Os teares voltam a girar, mas o tecido sai torto e a qualidade cai. O mercador reclama que as tecelãs estão sabotando, e as tecelãs juram que só trabalham no ritmo imposto.', [
      ['inspetor', 'Mandar um inspetor da corte avaliar as oficinas', { gold: -60, stability: 0.2 }, 'O inspetor percorre as oficinas por uma semana e volta com um relatório que desagrada a ambos os lados.', 'd', 6],
      ['ignorar', 'Ignorar: o problema se resolve com o tempo', { happiness: -0.4 }, 'O tempo, como de costume, resolve pouco. Os teares seguem girando de má vontade, e o tecido, torto.', 'd', 6]]],
    ['d', 'O Tecido da Cidade', 'A greve passou, mas o assunto ficou na boca do povo. Há quem queira regras claras para que nunca mais se repita, e quem teme que as regras sufoquem o comércio.', [
      ['lei', 'Promulgar uma lei de salários e horas das oficinas', { gold: -80, stability: 0.5, happiness: 0.6 }, 'A lei é lida nas praças e copiada nas portas das oficinas. Os mercadores a odeiam e, com o tempo, aprendem a viver com ela.', null],
      ['liberdade', 'Deixar o comércio livre, sem lei nova', { stability: -0.3, happiness: -0.3 }, 'Nenhuma lei nova é escrita. Os mercadores aplaudem, e as tecelãs guardam as agulhas para a próxima ocasião.', null]]],
  ] },
  { id: 'fugitivo', icon: '🏃', category: 'crime', steps: [
    ['a', 'O Fugitivo Inocente', 'Um homem ferido e sujo pede asilo no castelo, jurando que não matou o mercador de que o acusam. Os guardas da cidade vizinha estão a um dia de distância, exigindo que ele seja entregue.', [
      ['asilo', 'Conceder asilo e investigar o caso', { gold: -60, stability: -0.3 }, 'O homem é levado às cozinhas, onde come como quem não vê comida há dias. Os guardas vizinhos recebem uma carta educada e firme.', 'b', 6],
      ['entregar', 'Entregá-lo aos guardas da cidade vizinha', { stability: 0.3, happiness: -0.5 }, 'Os guardas levam o homem acorrentado. Ele olha para trás uma vez e não diz nada, e o castelo fica estranhamente silencioso.', 'd', 6],
      ['julgar', 'Julgá-lo aqui, diante da corte', { gold: -40, stability: -0.2 }, 'Um tribunal improvisado é montado no salão. O homem fala por horas, e a corte, entre o tédio e a curiosidade, escuta.', 'c', 6]]],
    ['b', 'As Provas', 'Os investigadores descobrem que o mercador devia dinheiro a um nobre da vizinhança e que o fugitivo era seu criado. Sozinhas, essas provas não bastam para livrá-lo.', [
      ['viajar', 'Enviar um investigador à cidade vizinha', { gold: -100 }, 'O investigador parte numa manhã fria e volta dez dias depois, com lama até os joelhos e uma carta de testemunha.', 'd', 7, 0.65, { gold: -40, stability: -0.4 }, 'O investigador é recebido com portas fechadas, e a cidade vizinha vê no gesto uma afronta.'],
      ['negociar', 'Negociar com o nobre devedor um depoimento', { gold: -80, stability: -0.2 }, 'O nobre aceita depor em troca de um favor futuro. O rei guarda a promessa, sabendo que cobrará caro.', 'd', 7]]],
    ['c', 'O Veredito', 'Depois de ouvir tudo, a corte aguarda o veredito do rei. A prova é fraca, mas o homem parece sincero, e os guardas vizinhos esperam do lado de fora.', [
      ['absolver', 'Absolver o homem por falta de provas', { stability: -0.4, happiness: 0.5 }, 'O homem é solto e agradece de joelhos. A cidade vizinha escreve duas cartas furiosas, e o rei responde com uma.', 'd', 6],
      ['condenar', 'Condenar o homem à prisão em vez de entregá-lo', { stability: 0.3, happiness: -0.4 }, 'O homem é preso numa torre do castelo. A decisão agrada à lei e desagrada a ele, que continua a jurar inocência.', 'd', 6]]],
    ['d', 'A Verdade do Caso', 'Meses depois, uma confissão inesperada muda o rumo do caso. A justiça do reino é posta à prova, e a corte discute como encerrá-lo.', [
      ['reparar', 'Reparar publicamente o erro, se houve erro', { gold: -120, stability: 0.4, happiness: 0.6 }, 'O rei lê, numa praça lotada, um pedido de desculpas ao homem e à família. A cidade entende o gesto, ainda que murmure.', null],
      ['silencio', 'Encerrar o caso em silêncio', { stability: -0.2, happiness: -0.4 }, 'O caso é arquivado sem cerimônia. Os arquivistas guardam os papéis numa caixa e o assunto some das conversas, não dos corações.', null]]],
  ] },
  { id: 'circo', icon: '🎪', category: 'cultura', steps: [
    ['a', 'O Circo das Maravilhas', 'Uma caravana colorida pára às portas da cidade: acrobatas, engolidores de fogo e um homem que diz conversar com os mortos. O dono pede licença para armar a lona por um mês.', [
      ['permitir', 'Permitir a lona por um mês, com uma taxa', { gold: 60, happiness: 0.3, stability: -0.2 }, 'A lona sobe no campo da feira, e a cidade inteira parece se esquecer das contas por algumas noites.', 'b', 6],
      ['recusar', 'Recusar: a cidade já tem confusão demais', { stability: 0.2, happiness: -0.5 }, 'A caravana parte ao amanhecer, e as crianças correm atrás dela até o fim da estrada, com cara de funeral.', 'd', 6],
      ['patrocinar', 'Patrocinar o circo e dividir a bilheteria', { gold: -80, happiness: 0.5 }, 'O rei assina o contrato com um sorriso. Os cartazes anunciam a estreia do espetáculo real, e a cidade vira festa.', 'b', 6]]],
    ['b', 'A Noite dos Mortos', 'O homem que conversa com os mortos faz sua estreia. A plateia chora, ri e, no fim, pede que ele conte o que o seu pai teria dito. O capelão observa, de braços cruzados.', [
      ['deixar', 'Deixar o espetáculo seguir', { happiness: 0.4, stability: -0.3 }, 'Durante duas noites, a cidade ouve, em voz emprestada, recados que lhe aquecem o coração e a ressaca.', 'c', 6, 0.6, { happiness: -0.5, stability: -0.5 }, 'Um truque do homem é descoberto por uma criança. A plateia ri, depois vaia, e o circo perde metade do público.'],
      ['vigiar', 'Mandar o capelão vigiar de perto', { gold: -30, stability: 0.2 }, 'O capelão assiste a todas as sessões, anotando em silêncio. No fim da semana, entrega ao rei um relatório sóbrio.', 'c', 6]]],
    ['c', 'Os Acrobatas', 'Os acrobatas oferecem treinar os guardas da cidade em troca de comida e abrigo durante o inverno. Os guardas riem, mas alguns se oferecem, curiosos.', [
      ['treinar', 'Aceitar o treinamento dos guardas', { gold: -50, stability: 0.4 }, 'Os guardas aprendem a cair, a escalar e a rir de si mesmos. A cidade nota que os seus soldados andam mais ágeis.', 'd', 7],
      ['recusar2', 'Recusar e pagar-lhes só pelo espetáculo', { gold: -30, happiness: 0.2 }, 'Os acrobatas aceitam as moedas e fazem um último espetáculo na praça, sem pressa e sem plateia desinteressada.', 'd', 7]]],
    ['d', 'A Despedida do Circo', 'O mês chega ao fim, e o dono do circo pergunta se pode voltar todos os anos. O povo gosta, e a corte hesita entre a tradição e as suspeitas.', [
      ['tradicao', 'Fazer do circo uma tradição anual', { gold: -80, happiness: 0.7 }, 'Todo ano, na mesma semana, a lona sobe no campo da feira. As crianças marcam os dias num calendário riscado a carvão.', null],
      ['partir', 'Deixar o circo partir sem compromisso', { happiness: -0.2 }, 'A caravana parte sem promessa e sem rancor. Em algum ano, talvez volte; em outros, o campo da feira ficará em silêncio.', null]]],
  ] },
  { id: 'emissario', icon: '🕊️', category: 'diplomacia', steps: [
    ['a', 'O Emissário Silencioso', 'Um emissário estrangeiro chega à corte, entrega suas credenciais e se recusa a dizer uma palavra além de "o meu senhor falará no momento certo". Os cortesãos, intrigados, apostam entre si.', [
      ['honrar', 'Recebê-lo com honras e esperar', { gold: -60, happiness: 0.2 }, 'O emissário é hospedado na melhor ala do castelo. Os criados notam que ele não toca na comida sem a provar antes.', 'b', 6],
      ['pressionar', 'Pressioná-lo a falar logo', { stability: -0.3 }, 'O rei exige que o emissário fale. Ele inclina a cabeça, sorri e repete a mesma frase, devagar, como quem ensaia.', 'c', 6],
      ['vigiar', 'Mandar vigiá-lo discretamente', { gold: -50, stability: 0.2 }, 'Dois espiões passam a seguir o emissário. Ele percebe, e parece satisfeito de ser seguido.', 'c', 6]]],
    ['b', 'A Mensagem', 'Ao fim da semana, o emissário fala, finalmente: seu senhor oferece uma aliança, mas exige em troca algo que o rei não esperava. O pedido é audacioso e o prazo, curto.', [
      ['aceitar', 'Aceitar o pedido e fechar a aliança', { gold: -180, stability: 0.5 }, 'O rei assina o tratado sob olhares atentos. A aliança fortalece a fronteira, e o preço, discretamente pago, preocupa o tesoureiro.', 'd', 7, 0.7, { gold: -80, stability: -0.6 }, 'O tratado é assinado, mas o aliado se mostra exigente demais. O rei passa meses tentando contornar as suas cobranças.'],
      ['recusar', 'Recusar e agradecer a oferta', { stability: 0.2, happiness: -0.2 }, 'O emissário inclina-se, agradece e parte sem alarde. A porta fecha-se devagar, e o rei sente uma ponta de arrependimento.', 'd', 7]]],
    ['c', 'A Verdade do Silêncio', 'Os espiões descobrem que o silêncio do emissário era uma tática: seu senhor queria medir a paciência do rei antes de propor algo. O rei decide como reagir ao teste.', [
      ['mostrar', 'Mostrar que percebeu o teste e propor condições', { stability: 0.4, gold: -40 }, 'O rei sorri, cita a tática do emissário e propõe condições próprias. O emissário, pela primeira vez, ri alto.', 'd', 6],
      ['fingir', 'Fingir que não percebeu e jogar o seu jogo', { stability: -0.2 }, 'O rei deixa o jogo continuar. O emissário, sem saber o que o rei sabe, passa a falar mais do que pretendia.', 'd', 6]]],
    ['d', 'O Laço Entre os Reinos', 'Seja qual for o caminho, o contato com o reino estrangeiro mudou algo. Resta decidir como transformar uma conversa difícil em algo mais duradouro.', [
      ['embaixada', 'Abrir uma embaixada permanente no reino vizinho', { gold: -200, stability: 0.6, happiness: 0.3 }, 'A embaixada é inaugurada com música e discursos longos. Dali em diante, o rei passa a receber notícias antes de todos.', null],
      ['carta', 'Manter só a correspondência entre os soberanos', { gold: -40, stability: 0.2 }, 'Cartas trocam de mãos duas vezes por ano, em tom cerimonioso. A relação é fria e, por isso mesmo, estável.', null]]],
  ] },
];
module.exports = { ARCS: ARCS5, EVENTS: build(ARCS5) };
