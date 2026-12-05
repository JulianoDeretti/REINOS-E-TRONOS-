// js/tutorial-conteudo.js — texto do tutorial (abas de mecânicas + Guia do Reino), compartilhado entre tutorial.html e o painel Hoje do jogo.
(function () {
  'use strict';
  const MECH = [
    { id: 'bemvindo', icon: '👑', title: 'Bem-vindo', html: `
      <h2>👑 Bem-vindo a Kings or Thrones</h2>
      <p class="lead">Você vai governar um reino durante décadas, séculos, gerações — um dia de cada vez.</p>
      <p>Este tutorial tem duas partes. Na primeira (as abas desta lista) você aprende <b>onde fica cada coisa na tela</b> e o que cada parte faz. Na segunda — a última aba, <b>🏰 Guia do Reino</b> — você aprende <b>como o jogo funciona de ponta a ponta, qual é o objetivo e o que fazer nos três primeiros meses</b>. Nada aqui é obrigatório: você pode tocar em <b>Jogar agora</b> a qualquer momento, e o guia continua disponível no painel <b>Hoje</b> quando quiser consultar.</p>
      <h3>Como usar esta página</h3>
      <ol>
        <li>Leia uma aba inteira, de cima a baixo. Não precisa decorar — tudo isto fica disponível depois, dentro do jogo (tecla <kbd>?</kbd> ou botão ❓).</li>
        <li>Use <b>Próxima ▶</b> (embaixo) ou clique nas abas à esquerda. As abas já lidas ganham um ✓.</li>
        <li>Quando todas as abas de mecânicas tiverem sido visitadas, a aba <b>🏰 Guia do Reino</b> se destrava.</li>
        <li>Leia o guia até o final. No fim aparece o botão que libera o jogo.</li>
      </ol>
      <div class="box"><b class="t">Tempo estimado</b>Cerca de 10 a 15 minutos de leitura. É bem menos do que você perderia tentando descobrir tudo sozinho.</div>` },
    { id: 'recursos', icon: '📦', title: 'Seus recursos', html: `
      <h2>📦 Seus recursos</h2>
      <p class="lead">A faixa de recursos fica no topo da tela do reino. Ela é o “painel do carro” do seu governo.</p>
      <p>Cada recurso tem um papel. Quando um deles acaba, algo para de funcionar:</p>
      <table class="tt"><tr><th>Recurso</th><th>Para que serve</th><th>O que acontece se acabar</th></tr>
        <tr><td>🪙 Ouro</td><td>Paga obras, pesquisas, exército, manutenção e diplomacia.</td><td>Você não consegue construir nem pagar o que deve; dívidas trazem problemas.</td></tr>
        <tr><td>🌾 Comida</td><td>O povo come todo dia.</td><td><b>Fome</b>: o povo fica infeliz, a estabilidade despenca e a população encolhe.</td></tr>
        <tr><td>🪵 Madeira</td><td>Matéria-prima da maioria das construções (casas, fazendas, mercado…).</td><td>Você não consegue iniciar construções que a usam.</td></tr>
        <tr><td>🪨 Pedra</td><td>Casas, muralhas, bibliotecas e obras maiores.</td><td>Idem: as obras de pedra param.</td></tr>
        <tr><td>⛏️ Ferro</td><td>Armas, ferramentas e construções militares.</td><td>Exército e obras avançadas ficam travados.</td></tr>
        <tr><td>💎 Cristais</td><td>Recurso raro, usado em itens e sistemas especiais.</td><td>Só trava o que depende deles.</td></tr>
      </table>
      <h3>O que você tem no dia 1</h3>
      <p><b>{{inicio.recursos}}.</b> Parece muito, mas a comida é a pegadinha: com mil habitantes, <b>{{inicio.comida}} de comida acabam em cerca de {{comida.dias10}} dias</b> se você não plantar nada (conta direta: {{inicio.pop}} pessoas × {{comida.percapita}} de comida por dia; veja o Guia do Reino). Nos primeiros <b>{{comida.carencia}} dias</b> o povo come só metade, para você ter tempo de aprender; depois a conta fecha inteira, então plante antes disso.</p>
      <div class="box warn"><b class="t">Limite de armazenamento</b>Cada recurso tem um teto de estoque (no começo, {{teto.comum}} para a maioria e {{teto.ouro}} para o ouro). O que passa do teto é desperdiçado — então não adianta construir fazendas sem fim.</div>` },
    { id: 'tempo', icon: '⏳', title: 'O tempo é seu', html: `
      <h2>⏳ O tempo é seu</h2>
      <p class="lead">Kings or Thrones não é em tempo real. O mundo só se move quando <b>você</b> manda.</p>
      <p>No topo da tela há os botões de avançar: <b>1 dia</b>, <b>7 dias</b> e <b>30 dias</b>. Atalhos de teclado: <kbd>A</kbd> (1 dia), <kbd>7</kbd> (7 dias) e <kbd>3</kbd> (30 dias).</p>
      <h3>O que acontece em cada dia que passa</h3>
      <ol>
        <li>As construções produzem (fazendas dão comida, serrarias dão madeira…).</li>
        <li>O povo come e paga impostos; a população cresce ou encolhe.</li>
        <li>As obras avançam um dia em direção a ficar prontas.</li>
        <li>Eventos acontecem: pedidos, crises, oportunidades, notícias do mundo.</li>
        <li>Os outros reinos, a religião, a ciência e a economia também se movem.</li>
      </ol>
      <h3>O calendário</h3>
      <p>O ano tem <b>400 dias</b>, divididos em 4 estações de 100 dias. Você começa em <b>Março</b>, na primavera. Os três primeiros meses (Março com 33 dias, Abril com 33 e Maio com 34) somam <b>100 dias</b> — exatamente uma estação. É por isso que o Guia do Reino é organizado em Mês 1, Mês 2 e Mês 3.</p>
      <div class="box ok"><b class="t">Regra de ouro do ritmo</b>No começo, avance poucos dias por vez (1 a 5), olhe o que mudou e então decida. Só use “30 dias” quando seu reino estiver estável e com obras em andamento.</div>` },
    { id: 'hoje', icon: '📋', title: 'Hoje: sua central', html: `
      <h2>📋 Hoje: o que exige atenção</h2>
      <p class="lead">Se você se perder, abra o painel <b>Hoje</b> (tecla <kbd>H</kbd>). Ele é a central de comando.</p>
      <p>Ali o jogo junta, numa lista só, tudo o que pede uma decisão sua: eventos, crises, pedidos do povo, dívidas, oportunidades ociosas (por exemplo, construtores parados sem nada para fazer), avisos de fome e de desemprego.</p>
      <h3>Como usar</h3>
      <ol>
        <li>Abra o painel <b>Hoje</b> antes de avançar o tempo.</li>
        <li>Resolva primeiro o que estiver em <b>vermelho</b> (urgente).</li>
        <li>Depois olhe o que estiver em amarelo (importante, mas não explode amanhã).</li>
        <li>Só então avance o tempo.</li>
      </ol>
      <div class="box"><b class="t">Hábito vencedor</b>Abrir <b>Hoje</b> → resolver o urgente → avançar → repetir. É o ciclo de jogo básico, e o Guia do Reino se apoia nele.</div>` },
    { id: 'construir', icon: '🏗️', title: 'Construções', html: `
      <h2>🏗️ Construções</h2>
      <p class="lead">Tudo o que seu reino produz sai de um prédio. No início você <b>não tem nenhum</b>.</p>
      <p>No painel <b>Construções</b> você escolhe o que erguer. Cada prédio mostra custo, tempo de obra, quantos trabalhadores exige e o que entrega. Os que ainda não estão liberados aparecem com 🔒 e dizem qual tecnologia falta.</p>
      <h3>Os primeiros prédios (valores reais do jogo)</h3>
      <table class="tt"><tr><th>Prédio</th><th>Custo</th><th>Obra</th><th>Entrega</th></tr>
        <tr><td>🌾 Fazenda de Trigo</td><td>{{fazenda.custo}}</td><td>{{fazenda.dias}}</td><td>{{fazenda.comida}} comida/dia; usa {{fazenda.trab}} agricultores</td></tr>
        <tr><td>🪓 Serraria</td><td>{{serraria.custo}}</td><td>{{serraria.dias}}</td><td>{{serraria.madeira}} madeira/dia; usa {{serraria.trab}} lenhadores</td></tr>
        <tr><td>🪨 Pedreira</td><td>{{pedreira.custo}}</td><td>{{pedreira.dias}}</td><td>{{pedreira.pedra}} pedra/dia; usa {{pedreira.trab}} pedreiros</td></tr>
        <tr><td>🏠 Casa</td><td>{{casa.custo}}</td><td>{{casa.dias}}</td><td>Moradia para {{casa.moradia}} pessoas (manutenção {{casa.manut}} ouro)</td></tr>
        <tr><td>🏪 Mercado</td><td>{{mercado.custo}}</td><td>{{mercado.dias}}</td><td>{{mercado.ouro}} ouro/dia (cresce com a população); {{mercado.trab}} mercadores</td></tr>
        <tr><td>📚 Biblioteca</td><td>{{biblioteca.custo}}</td><td>{{biblioteca.dias}}</td><td>+{{biblioteca.felic}} de felicidade e conhecimento; {{biblioteca.trab}} bibliotecários</td></tr>
        <tr><td>🛡️ Quartel</td><td>{{quartel.custo}}</td><td>{{quartel.dias}}</td><td>+{{quartel.estab}} de estabilidade; {{quartel.trab}} guardas (manutenção {{quartel.manut}} ouro)</td></tr>
      </table>
      <h3>Construtores e fila</h3>
      <ul>
        <li>Você tem <b>20 construtores</b>. Cada obra em andamento ocupa alguns deles.</li>
        <li>No máximo <b>{{obras.max}} obras em andamento</b> ao mesmo tempo.</li>
        <li>Se pedir várias do mesmo tipo (“lote”), as 4 primeiras começam e as outras entram na <b>fila</b> e começam sozinhas conforme vagas aparecem.</li>
        <li><b>Atenção:</b> enquanto houver {{obras.max}} obras em andamento, o jogo recusa começar um tipo novo de prédio (“Você já tem {{obras.max}} construções em andamento”). Isso não é erro: é só esperar alguns dias.</li>
      </ul>
      <div class="box warn"><b class="t">Prédio sem trabalhador não produz</b>Uma fazenda só rende {{fazenda.comida}} de comida se tiver seus {{fazenda.trab}} agricultores. Por isso a aba seguinte (População) é tão importante.</div>` },
    { id: 'populacao', icon: '👥', title: 'População e empregos', html: `
      <h2>👥 População e empregos</h2>
      <p class="lead">Gente sem emprego não produz. Gente sem casa não aparece.</p>
      <p>Você começa com <b>1.000 habitantes</b>: 500 agricultores, 250 operários, 100 mercadores, 20 nobres, 100 guardas e 30 outros. Cada profissão só preenche prédios do seu tipo (agricultores nas fazendas, mercadores nos mercados, etc.).</p>
      <h3>Três números para vigiar no painel População</h3>
      <ul>
        <li><b>Desemprego:</b> quanto do povo não tem vaga. No começo é altíssimo (nas nossas simulações passou de 90%), porque você ainda não construiu nada. Se passar de 50%, o painel Hoje avisa. Cada prédio novo abre vagas.</li>
        <li><b>Moradia:</b> a capacidade de abrigar gente. Quando a ocupação chega a 100%, <b>o crescimento da população para</b>. Cada casa abriga {{casa.moradia}} pessoas.</li>
        <li><b>Crescimento:</b> quanto mais comida e moradia sobrando, mais a população cresce — e população maior paga mais imposto e come mais.</li>
      </ul>
      <div class="box"><b class="t">Ligação importante</b>Mais gente → mais comida consumida → precisa de mais fazendas → mais empregos → mais imposto → mais ouro para construir. É um ciclo; o Guia do Reino mostra como entrar nele.</div>` },
    { id: 'governo', icon: '🏛️', title: 'Governo', html: `
      <h2>🏛️ Governo é estratégia</h2>
      <p class="lead">Você escolheu um tipo de governo ao fundar o reino. Ele muda como você joga.</p>
      <p>Existem muitos regimes (monarquias, repúblicas, teocracias…) e cada um tem seus próprios <b>poderes e limitações</b>: decretos, aprovação do povo, ministros, facções internas, eleições, Constituição. Um rei absoluto decide quase tudo, mas arrisca revolta; uma república depende de votos e de equilíbrio.</p>
      <h3>O que fazer no começo</h3>
      <ul>
        <li>Abra o painel <b>Governo</b> uma vez e leia o que o <b>seu</b> regime permite e o que ele exige.</li>
        <li><b>Não mexa em tudo.</b> Nas primeiras semanas, o importante é comida, moradia e trabalho. O governo refina depois.</li>
        <li>Fique de olho em <b>estabilidade</b> e <b>felicidade</b>: se caírem muito, o reino entra em crise (protestos, revoltas, perda de controle).</li>
      </ul>
      <div class="box warn"><b class="t">Imposto</b>A taxa começa em 10%. Em geral, subir o imposto rende mais ouro e irrita mais o povo; baixar faz o contrário. Cada regime tem um teto de imposto. Mexa aos poucos e observe a felicidade.</div>` },
    { id: 'mundo', icon: '🌍', title: 'O mundo reage', html: `
      <h2>🌍 O mundo reage</h2>
      <p class="lead">Você não joga sozinho. Existe um mundo vivo ao redor do seu reino.</p>
      <ul>
        <li><b>Outros reinos</b> têm objetivos próprios, líderes com personalidade e humor. Podem virar aliados, rivais ou ameaças.</li>
        <li><b>Mercado:</b> preços sobem e descem por oferta e demanda.</li>
        <li><b>Religião, ciência e magia</b> se influenciam: uma descoberta pode mudar a fé; uma crise pode mudar o comércio.</li>
        <li><b>Cadeias de causa e efeito:</b> uma seca encarece a comida, que irrita o povo, que enfraquece o governo.</li>
        <li><b>Marcos e decisões da capital:</b> momentos importantes pedem escolhas suas.</li>
      </ul>
      <p>No começo, você pode ignorar quase tudo isso e cuidar da sua casa. Mas saiba que o mundo está lá: no <b>Mês 3</b> do guia você vai dar uma primeira olhada nele.</p>
      <div class="box"><b class="t">Dica</b>O painel <b>Mundo</b> reúne tudo isso em abas. Visite-o depois de estabilizar a comida.</div>` },
    { id: 'notif', icon: '🔔', title: 'Notificações', html: `
      <h2>🔔 Notificações com filtro</h2>
      <p class="lead">O sino 🔔 no topo guarda tudo o que aconteceu enquanto você avançava o tempo.</p>
      <ul>
        <li>Filtre por <b>sistema</b> (economia, política, guerra…), só as <b>importantes</b> ou só as <b>não lidas</b>.</li>
        <li>Você pode <b>silenciar as informativas</b> e ver só o que importa.</li>
        <li>Clique numa notificação para <b>ir direto ao assunto</b>.</li>
      </ul>
      <div class="box warn"><b class="t">Depois de avançar vários dias</b>Sempre olhe o sino. Avisos de fome, de dívida e de revolta aparecem ali antes de virar desastre.</div>` },
    { id: 'busca', icon: '🔎', title: 'Busca e atalhos', html: `
      <h2>🔎 Busca e atalhos</h2>
      <p class="lead">O jogo é grande. A busca e os atalhos poupam muito clique.</p>
      <table class="tt"><tr><th>Tecla</th><th>O que faz</th></tr>
        <tr><td><kbd>Ctrl</kbd>+<kbd>K</kbd></td><td>Busca qualquer coisa: construções, tecnologias, leis, decretos, cidades, personagens e reinos.</td></tr>
        <tr><td><kbd>H</kbd></td><td>Abre o painel Hoje.</td></tr>
        <tr><td><kbd>A</kbd> / <kbd>7</kbd> / <kbd>3</kbd></td><td>Avança 1 / 7 / 30 dias.</td></tr>
        <tr><td><kbd>G</kbd> + letra</td><td>Navega entre as abas do jogo.</td></tr>
        <tr><td><kbd>D</kbd></td><td>Alterna o modo escuro.</td></tr>
        <tr><td><kbd>?</kbd></td><td>Mostra a ajuda com todos os atalhos e refaz o tour guiado sobre a tela.</td></tr>
      </table>
      <p>O jogo é pensado para o computador, mas funciona no celular também.</p>` },
  ];

  const GUIDE = { id: 'guia', icon: '🏰', title: 'Guia do Reino', html: `
    <h2>🏰 Guia do Reino</h2>
    <p class="lead">Explicação geral do jogo + roteiro dos seus três primeiros meses. Escrito para quem nunca jogou.</p>

    <h3>1. Como o jogo funciona</h3>
    <p>Pense em Kings or Thrones como <b>um grande ciclo</b> que se repete a cada dia do jogo. Se você entender este ciclo, entende o jogo inteiro.</p>
    <h4>O ciclo básico, passo a passo</h4>
    <ol>
      <li><b>Você olha a situação.</b> Abra o painel <b>Hoje</b> e a faixa de recursos. Pergunte: “Tenho comida? Tenho vaga de moradia? Tem gente sem emprego? Algo em vermelho?”.</li>
      <li><b>Você decide.</b> Constrói prédios, ajusta imposto, aprova decretos, pesquisa tecnologias, responde a eventos.</li>
      <li><b>Você avança o tempo.</b> 1, 7 ou 30 dias. Só aí o mundo se move.</li>
      <li><b>O reino responde.</b> Prédios produzem, o povo come e paga imposto, a população cresce ou encolhe, obras terminam, eventos acontecem.</li>
      <li><b>Você lê o resultado</b> (notificações 🔔 e o painel Hoje) e volta ao passo 1.</li>
    </ol>
    <h4>Como os sistemas se conectam</h4>
    <p>Quase nada no jogo é isolado. A cadeia principal é esta:</p>
    <div class="box"><b class="t">Fazendas → Comida → População → Empregos → Impostos (Ouro) → Novas construções</b>
      Fazendas alimentam o povo. Povo alimentado e com casa cresce. Povo crescendo precisa de mais empregos (mais prédios) e paga mais imposto. O ouro dos impostos paga novos prédios, que abrem empregos e produzem mais recursos. E assim por diante.</div>
    <p>E há três “termômetros” que ligam tudo ao governo:</p>
    <ul>
      <li><b>Felicidade</b> (começa em 70): sobe com comida, emprego e bons prédios (a biblioteca dá +3); cai com fome, impostos pesados e crises.</li>
      <li><b>Estabilidade</b> (começa em 100): mede o quanto o reino está sob controle. O quartel dá +3. Se despenca, vêm protestos e revoltas.</li>
      <li><b>Ouro</b>: o combustível. Sem ele, nada de obras, pesquisa ou exército.</li>
    </ul>
    <div class="box bad"><b class="t">O que acontece se você não fizer nada</b>Em simulação, um reino que só avança o tempo, sem construir: a comida chegou a <b>zero por volta do dia 10</b>, a estabilidade caiu de 100 para cerca de 30 em 20 dias e, em 100 dias, a população encolheu de 1.000 para cerca de 600. Ou seja: o jogo não espera por você — mas também só anda quando você deixa.</div>

    <h3>2. Objetivo do jogo</h3>
    <p><b>Meta principal:</b> fazer seu reino <b>sobreviver, crescer e deixar sua marca ao longo das gerações</b>. Não há um botão “ganhar o jogo” logo no começo; você persegue um caminho de vitória que combina com seu estilo.</p>
    <h4>O que define o progresso</h4>
    <ul>
      <li><b>Reino saudável:</b> povo alimentado, empregado, com casa, feliz e estável.</li>
      <li><b>Crescimento:</b> mais população, mais construções, mais ouro, mais tecnologia.</li>
      <li><b>Influência:</b> alianças, comércio, território e respeito dos outros reinos.</li>
      <li><b>Legado:</b> Grandes Obras (existem 20), fé, conhecimento e a história que sua dinastia escreve.</li>
    </ul>
    <h4>Caminhos de vitória</h4>
    <p>Conquista, prosperidade, fé, conhecimento, legado e mudança de regime são os caminhos de vitória do jogo.</p>
    <h4>Como se perde</h4>
    <ul>
      <li><b>Colapso:</b> o reino desmorona por dentro (estabilidade e felicidade no fundo).</li>
      <li><b>Extinção:</b> a população chega a zero (fome prolongada, por exemplo).</li>
      <li><b>Capital tomada:</b> um inimigo conquista sua capital.</li>
    </ul>
    <p>Nos primeiros meses o único inimigo realmente perigoso é a <b>fome</b>. Resolva-a e você já estará à frente da maioria dos iniciantes.</p>

    <h3>3. Guia passo a passo: os primeiros 3 meses</h3>
    <p>Os números abaixo vêm de simulações reais do jogo (reino novo, governo padrão, seguindo exatamente este roteiro). O seu pode variar um pouco conforme o terreno, o regime e os eventos. Siga a <b>lógica</b>, não só os números.</p>

    <h4>📅 MÊS 1 — Março (dias 1 a 33): Não deixe o povo passar fome</h4>
    <p><b>Objetivo do mês:</b> comida garantida e as primeiras fontes de matéria-prima.</p>
    <ol>
      <li><b>Dia 1 — olhe, não corra.</b> Abra o painel <b>Hoje</b> e confira seus recursos ({{inicio.ouro}} ouro, {{inicio.comida}} comida, {{inicio.madeira}} madeira, {{inicio.pedra}} pedra).</li>
      <li><b>Dia 1 — construa fazendas.</b> Vá em <b>Construções</b> e peça um lote de <b>{{fazenda.lote}} Fazendas de Trigo</b> (custo total: {{fazenda.lote.ouro}} ouro + {{fazenda.lote.madeira}} madeira). Por quê {{fazenda.lote}}? Cada pessoa come {{comida.percapita}} de comida por dia e uma fazenda rende {{fazenda.comida}}; para {{inicio.pop}} habitantes, o lote de {{fazenda.lote}} fazendas sustenta o reino logo no começo, e menos que isso deixa a comida acabar em poucas semanas.</li>
      <li><b>Dias 1 a 6 — espere as obras.</b> As {{obras.max}} primeiras começam na hora e as outras entram na fila sozinhas. Avance de 2 em 2 dias. Enquanto {{obras.max}} obras estiverem em andamento, você não consegue iniciar prédios de outro tipo — é normal.</li>
      <li><b>Por volta do dia 6 — matérias-primas.</b> Construa <b>2 Serrarias</b> (madeira) e <b>1 Pedreira</b> (pedra). Sua madeira cai rápido com as obras; sem serraria, ela vira o próximo gargalo.</li>
      <li><b>Dia 6 em diante — dinheiro.</b> Construa <b>2 Mercados</b> ({{mercado.custo}} cada). Dão ouro e criam vagas para seus 100 mercadores.</li>
      <li><b>Por volta do dia 10 — as primeiras casas.</b> Quando as obras do passo anterior terminarem, peça um lote de <b>4 Casas</b>. Nas simulações a moradia lotou antes do fim do mês, e população sem casa nova para de crescer.</li>
      <li><b>Fim do mês — confira.</b> Abra a aba População: os empregos devem ter subido e a comida deve estar <b>estável ou crescendo</b>. Se ainda cai, construa mais fazendas.</li>
    </ol>
    <div class="box ok"><b class="t">Resultado esperado (medido)</b>Com este roteiro, no dia 20 a comida já estava em torno de 4.900 (subindo), os prédios todos com 100% dos trabalhadores e o ouro em ~3.600 (gastou-se bastante em obras — é esperado).</div>
    <div class="box bad"><b class="t">Erros comuns do Mês 1</b>
      <ul>
        <li><b>Não construir fazendas</b> (ou construir poucas): a comida acaba em ~10 dias e a espiral de fome começa.</li>
        <li><b>Gastar todo o ouro</b> de uma vez: sempre deixe uma reserva para imprevistos.</li>
        <li><b>Avançar 30 dias logo no começo</b> sem olhar nada: você só percebe o desastre depois que ele aconteceu.</li>
        <li><b>Tentar iniciar prédios diferentes com {{obras.max}} obras em andamento</b> e achar que o jogo travou. Aguarde.</li>
      </ul></div>

    <h4>📅 MÊS 2 — Abril (dias 34 a 66): Moradia, emprego e economia</h4>
    <p><b>Objetivo do mês:</b> deixar o povo crescer e ter o que fazer.</p>
    <ol>
      <li><b>Confira a moradia.</b> No painel População, veja a ocupação. Mesmo com {{casa.min}} casas, nas simulações <b>a moradia chegou a 100% por volta do dia 30</b> e a população <b>parou de crescer</b> em ~1.226 pessoas. Se isso acontecer com você, é a hora de mais casas.</li>
      <li><b>Construa Casas.</b> Cada casa abriga {{casa.moradia}} pessoas ({{casa.custo}}). Um lote de 4 a 6 casas é um bom começo; repita quando a ocupação passar de ~90%.</li>
      <li><b>Abra mais empregos.</b> O desemprego começa altíssimo (acima de 90% nas simulações). Mais fazendas, serrarias, pedreiras e mercados dão vagas. Avance e observe a taxa em População.</li>
      <li><b>Não deixe a comida ficar parada no teto.</b> O estoque de comida tem teto ({{teto.comum}} no começo). Se está sempre lotado, <b>pare de construir fazendas</b> — o excesso é desperdiçado — e invista em outra coisa.</li>
      <li><b>Cuide dos termômetros.</b> Se a felicidade ou a estabilidade estiverem muito baixas, veja o painel Governo e considere uma <b>Biblioteca</b> (+3 de felicidade) ou um <b>Quartel</b> (+3 de estabilidade). Nas simulações, mesmo com tudo certo, a felicidade ficou em torno de 50 e a estabilidade em torno de 37–40 — acompanhe e reaja se piorar.</li>
      <li><b>Comece a pesquisar.</b> Abra o painel Tecnologia e inicie algo barato e útil; tecnologias liberam prédios novos.</li>
    </ol>
    <div class="box ok"><b class="t">Resultado esperado (medido)</b>Ao final do mês 2 (~dia 66) o ouro estava em torno de 7.000 e crescendo cerca de 60–100 por dia; madeira e pedra em alta, comida no teto.</div>
    <div class="box bad"><b class="t">Erros comuns do Mês 2</b>
      <ul>
        <li><b>Esquecer das casas:</b> o povo para de crescer e você não percebe o porquê.</li>
        <li><b>Ignorar o desemprego:</b> gente parada não produz e não gera riqueza.</li>
        <li><b>Superproduzir comida</b> além do teto de armazenamento.</li>
        <li><b>Subir o imposto de uma vez</b> para “ganhar mais ouro”: a felicidade cai e a estabilidade junto.</li>
      </ul></div>

    <h4>📅 MÊS 3 — Maio (dias 67 a 100): Sobra de caixa e olhar para fora</h4>
    <p><b>Objetivo do mês:</b> transformar o excedente em crescimento e se preparar para o mundo.</p>
    <ol>
      <li><b>Invista o ouro que sobrou.</b> Mais mercados e casas; uma Biblioteca para conhecimento e felicidade.</li>
      <li><b>Garanta o básico militar.</b> Um <b>Quartel</b> reforça a estabilidade e prepara a defesa. Você começa com 100 guardas.</li>
      <li><b>Escolha um rumo.</b> Olhe os caminhos de vitória (conquista, prosperidade, fé, conhecimento, legado, regime) e escolha o que combina com você; isso orienta o que construir e pesquisar a seguir.</li>
      <li><b>Olhe para o mundo.</b> Abra o painel <b>Mundo</b> e a Diplomacia. Veja quem são seus vizinhos e como eles agem.</li>
      <li><b>Faça um balanço.</b> Compare: ouro, população, empregos, comida. Se tudo cresce, você está no caminho.</li>
    </ol>
    <div class="box ok"><b class="t">Resultado esperado (medido)</b>No dia 100 o reino de simulação tinha ~9.900 de ouro, comida no teto, madeira em ~4.600 e pedra em ~2.900. Boa base para obras maiores.</div>
    <div class="box bad"><b class="t">Erros comuns do Mês 3</b>
      <ul>
        <li><b>Deixar o ouro parado:</b> dinheiro acumulado sem uso não faz o reino crescer.</li>
        <li><b>Ignorar a defesa e a diplomacia</b> até aparecer um problema.</li>
        <li><b>Mudar de plano toda semana:</b> escolha um rumo e construa em direção a ele.</li>
      </ul></div>

    <h3>Resumo em 8 regras</h3>
    <ol>
      <li>Comida primeiro: ~{{fazenda.lote}} fazendas no começo.</li>
      <li>Abra o painel <b>Hoje</b> antes de avançar o tempo.</li>
      <li>No início, avance pouco e olhe muito.</li>
      <li>Matéria-prima (serraria, pedreira) antes de obras grandes.</li>
      <li>Moradia: casa nova quando a ocupação passa de ~90%.</li>
      <li>Empregos: mais prédios = mais vagas.</li>
      <li>Nunca gaste todo o ouro.</li>
      <li>Vigie felicidade e estabilidade; mexa em imposto aos poucos.</li>
    </ol>
    <div id="guideEnd"></div>` };

  window.KOT_TUT = { MECH, GUIDE };
})();
