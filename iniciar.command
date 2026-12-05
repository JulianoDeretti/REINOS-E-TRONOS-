#!/bin/bash
# Kings or Thrones - iniciar no Mac com DOIS CLIQUES (abre o Terminal e roda o jogo). Se o Mac avisar que o arquivo vem de um desenvolvedor nao identificado: clique com o botao direito > Abrir.
cd "$(dirname "$0")" || exit 1
bash ./iniciar.sh
echo ""; read -n 1 -s -r -p "Aperte qualquer tecla para fechar..."
