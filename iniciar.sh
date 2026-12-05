#!/bin/bash
# Kings or Thrones  iniciar (Mac e Linux). Uso: ./iniciar.sh   (ou ./iniciar.sh --sem-navegador).   No Mac, se o sistema bloquear o arquivo, abra o Terminal na pasta do jogo e rode:  bash iniciar.sh
RAIZ="$(cd "$(dirname "$0")" && pwd)"; cd "$RAIZ/backend" || exit 1
if ! command -v node >/dev/null 2>&1; then echo "Node.js nao encontrado. Instale a versao LTS em https://nodejs.org e rode de novo."; exit 1; fi
V=$(node -p "process.versions.node.split('.')[0]")
case "$V" in 20|22|24) ;; *) echo "Seu Node.js e a versao $V. O jogo precisa da versao 20, 22 ou 24 (instale a LTS em https://nodejs.org; as versoes impares, como 21, 23 e 25, nao funcionam) e rode de novo."; node "$RAIZ/diagnostico.js" 2>/dev/null; exit 1;; esac
if [ ! -d node_modules ]; then echo "Instalando o jogo (so na primeira vez, cerca de 1 minuto)..."; npm install --omit=dev --no-audit --no-fund || { echo "A instalacao falhou. Veja o relatorio abaixo e mande esta tela para quem te enviou o jogo."; node "$RAIZ/diagnostico.js" 2>/dev/null; exit 1; }; fi
# (o pacote de teste insere aqui: export KOT_ENABLE_ADMIN=0 e export KOT_TEST_SHORTCUTS=1)
PORT=${PORT:-3000}; URL="http://localhost:$PORT"
echo ""; echo "O jogo vai abrir em $URL"; echo "Para PARAR o jogo, feche esta janela (ou aperte Ctrl+C)."; echo ""
if [ "$1" != "--sem-navegador" ]; then ( sleep 3; ( xdg-open "$URL" || open "$URL" ) >/dev/null 2>&1 & ) ; fi
PORT=$PORT exec node server.js
