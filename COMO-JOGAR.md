# Kings or Thrones — como jogar (1 página)

Obrigado por testar! O jogo é um simulador de reino: você governa uma cidade por décadas, toma decisões e acompanha as consequências. **Você não precisa ler nada antes.** O que eu quero saber é onde **você se perde**, não se você sabe jogar.

## 1. Abrir o jogo (uma vez só)
1. Instale o **Node.js** versão **LTS** em <https://nodejs.org> — como instalar qualquer programa. **Importante:** o jogo funciona com o Node **20, 22 ou 24**. As versões ímpares (21, 23, 25), que o site às vezes oferece como "Current", **não funcionam**; se tiver uma delas, instale a LTS por cima.
2. Descompacte esta pasta (num lugar seu, como Documentos ou Área de Trabalho).
3. **Windows:** dê dois cliques em `iniciar.bat`.
   **Mac:** dê dois cliques em `iniciar.command` (se o Mac reclamar que o arquivo vem de um desenvolvedor não identificado: clique com o botão direito → Abrir). Se ainda assim não abrir: abra o **Terminal** na pasta e rode `bash iniciar.sh`.
   **Linux:** abra o terminal na pasta e rode `./iniciar.sh`.
4. Na primeira vez, ele instala o necessário (~1 minuto, precisa de internet). Depois o jogo abre no seu navegador em `http://localhost:3000`.
5. Para **parar** o jogo, feche a janela preta que abriu.

> Tudo roda **no seu computador**. Nada é enviado para a internet.

**Se não abrir:** abra um terminal na pasta do jogo e rode `node diagnostico.js`. Ele diz o que está faltando e imprime um relatório curto: **copie o relatório inteiro e me mande** (não precisa entender).

## 2. Fase 1 — jogar sem ajuda (uns 45 minutos)
- Crie a sua conta e o seu reino.
- **Jogue do seu jeito.** Fale em voz alta o que está pensando, se estiver com alguém.
- Se travar, não tem problema: **é justamente isso que eu quero ver**. Tente por 2 minutos antes de desistir.
- **Não leia a Fase 2 antes de terminar a Fase 1.** Ela lista coisas para procurar, e eu quero saber o que você acha sozinho.

## 3. Se quiser ajudar ainda mais (opcional)
No menu **Configurações**, ligue **"Gravar o registro de uso neste navegador"** *antes de começar a Fase 1*. Ele guarda só quais telas você abriu, por quanto tempo e quais botões usou (nunca o que você digita), e só no seu navegador. No fim, baixe o arquivo (botão **"Baixar registro (JSON)"**) e me mande.

## 4. Depois da Fase 1, me responda (de cabeça, sem pensar muito)
1. O que você achou que era o objetivo do jogo?
2. Qual foi o momento mais divertido? E o mais chato?
3. Houve algo que você quis fazer e não achou como?
4. O que você mudaria primeiro?
5. Você jogaria de novo amanhã? Por quê?

## 5. Fase 2 — missões (uns 20 minutos, depois de responder a seção 4)
Agora que você já jogou do seu jeito, procure estas coisas e me diga **se encontrou, se entendeu e se achou bom**. Para chegar rápido a cada coisa, use **Configurações → 🧪 Atalhos de teste** (botões que agem só no seu reino).

1. **Protestos:** funde uma cidade além da capital e use o atalho **"Provocar um protesto"** (ou deixe a cidade sem comida e sem soldados por um tempo). Ela protesta? Você entendeu o aviso e o que responder (conceder, negociar, reprimir, ignorar)? A resposta teve o efeito que você esperava?
2. **Vassalos:** use o atalho **"Tornar uma cidade vassala"**. Veja o **governante** dela (aba Governo da cidade). Tente **convocar tropas**. Ele aceitou, regateou ou recusou? Fez sentido? Tente **substituí-lo**.
3. **Reinos vizinhos:** use o atalho **"Agitar um reino vizinho"**, avance alguns dias e abra o painel **Mundo → Crônica**; use também **"Fazer um reino vizinho seu vassalo"** e veja o cartão **Reinos vassalos** (tente convocar tropas e mexer na autonomia dele). Dá para entender o que os outros reinos fazem? Algum protestou ou se revoltou? Você sentiu que o mundo vive sem você?
4. **Bandeira:** em **Configurações → Bandeira do reino**, mude a bandeira. É fácil? Ela aparece no cabeçalho e no mapa?
5. **Conta:** em **Configurações**, veja o perfil e a **verificação em duas etapas** (só se quiser mexer; não é obrigatório).

## 6. Sala de escuta (10 minutos, opcional, mas me ajuda muito)
Quem fez o jogo **não consegue ouvir** a música, só medir. Em **Configurações → 🎧 Sala de escuta**, ouça as faixas, dê de **1 a 5 estrelas** (1 = desagradável, 5 = ótima) e escreva o que sentiu (alta demais, estridente, repetitiva, combina com o momento…). No fim, clique em **"Baixar minhas avaliações"** e me mande o arquivo.

## O que me mandar
Suas respostas da seção 4 e da Fase 2; o arquivo de registro (seção 3), se ligou; o arquivo da sala de escuta, se usou; e, se algo falhou ao abrir, o relatório do `node diagnostico.js`.

## Deu problema?
- **"Node.js não encontrado":** instale o Node (passo 1) e abra de novo.
- **"Seu Node.js é a versão X":** instale a versão LTS (20, 22 ou 24) e abra de novo.
- **A página não abre:** confira se a janela preta continua aberta e entre em `http://localhost:3000`.
- **A porta 3000 está ocupada:** no Mac/Linux rode `PORT=3100 ./iniciar.sh` e entre em `http://localhost:3100`.
- **Qualquer outra coisa:** rode `node diagnostico.js` e me mande o relatório, ou tire uma foto da tela.
