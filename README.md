# Kings or Thrones

Um simulador de reinos medievais jogado no navegador: funde uma cidade, administre população, economia, exército, diplomacia, magia, dinastia e muito mais — com eventos, missões, minijogos e mistérios de detetive para desvendar.

## Como rodar localmente

Requisitos: **Node.js 20+**.

```bash
cd backend
npm install
# (produção) defina um segredo de sessão:
# node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
# e coloque em backend/.env como JWT_SECRET=...  (veja .env.example)
npm start
```

O servidor sobe em `http://localhost:3000` e já serve o jogo (frontend) na mesma porta.

Nos sistemas com atalho, dá para usar `iniciar.sh` (Linux/macOS) ou `iniciar.bat` (Windows) na raiz.

## Estrutura

- `backend/` — API em Node.js + Express, com banco SQLite (`better-sqlite3`). Todo o estado do jogo fica aqui.
- `frontend/` — o jogo em si (HTML/CSS/JavaScript, sem framework).

## Segurança

O projeto já vem com: cabeçalhos de segurança + CSP, limitação de taxa, proteção contra CSRF, cookies de sessão `HttpOnly`/`Secure`/`SameSite`, validação e sanitização de entradas, política de senha forte, tokens de sessão assinados (JWT) com segredo em variável de ambiente e revogação por versão, painel de administrador verificado no servidor com registro de auditoria, e consultas SQL parametrizadas. Veja `SECURITY.md`.

**Nunca** versione `backend/data/` (banco, backups, segredo do JWT) nem o `.env` — já estão no `.gitignore`.

## Hospedagem

Por usar um servidor Node persistente com SQLite em disco, o jogo roda bem em hosts com disco persistente (uma VPS, Render, Railway, Fly.io, ou o seu próprio computador). Plataformas **apenas serverless** não mantêm o banco em disco entre requisições.
