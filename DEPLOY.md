# Como colocar o Kings or Thrones no ar — DE GRAÇA

O jogo é um servidor Node (Express) com banco **SQLite em disco**, então precisa de um lugar com **disco que não apaga** (não serverless). Abaixo, as duas formas realmente gratuitas. O repositório já vem pronto para as duas.

> Importante: os tiers "grátis" de Render/Railway **apagam o banco** a cada deploy (sem disco persistente). Por isso eles **não** servem para guardar contas e saves. Use uma das opções abaixo.

---

## Opção A — Fly.io (sempre online, grátis dentro da franquia)

Guarda os saves num **volume grátis**, região **São Paulo (gru)**, e dorme quando ninguém joga (economiza a franquia). Pede um **cartão** só para verificar a conta — não cobra um app pequeno como esse.

Pré-requisito: instalar o `flyctl` (https://fly.io/docs/flyctl/install/).

```bash
fly auth signup                 # ou: fly auth login
# na pasta do repositório (onde estão Dockerfile e fly.toml):
fly launch --no-deploy --copy-config --name kings-or-thrones --region gru
fly volumes create kot_data --size 1 --region gru -a kings-or-thrones
# segredos (ficam no Fly, nunca no código):
fly secrets set \
  JWT_SECRET=$(node -e "console.log(require('crypto').randomBytes(48).toString('hex'))") \
  KOT_ADMIN_PASSWORD="ponha-aqui-a-senha-do-seu-admin" \
  -a kings-or-thrones
fly deploy -a kings-or-thrones
```

Pronto: o jogo fica em **https://kings-or-thrones.fly.dev** (se o nome estiver em uso, escolha outro no `fly launch`; o endereço vira `<app>.fly.dev`). O volume `kot_data` e o `KOT_DATA_DIR=/data` do `fly.toml` já garantem que contas/saves persistem.

---

## Opção B — Seu PC + túnel Cloudflare (zero custo, zero cartão)

100% grátis, sem cartão. O jogo roda no seu computador e o túnel dá um endereço público para os amigos. Só precisa do PC ligado na hora de jogar. (Era o seu plano original de "rodar o PC como servidor".)

```bash
cd backend
npm install
# crie backend/.env (veja .env.example) com pelo menos:
#   JWT_SECRET=...   (gere: node -e "console.log(require('crypto').randomBytes(48).toString('hex'))")
#   NODE_ENV=production
#   KOT_ENABLE_ADMIN=1
#   KOT_ADMIN_PASSWORD=sua-senha
npm start                      # sobe em http://localhost:3000
```

Em outro terminal, instale o `cloudflared` (https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/) e rode:

```bash
cloudflared tunnel --url http://localhost:3000
```

Ele imprime um endereço grátis tipo `https://algo-aleatorio.trycloudflare.com` — é só mandar para os amigos. Esse endereço **muda** a cada vez. Para um endereço **fixo** (e com seu próprio domínio), crie um *named tunnel* (conta gratuita da Cloudflare): `cloudflared tunnel login`, `cloudflared tunnel create kot`, aponte o DNS e rode `cloudflared tunnel run kot`.

---

## Pago, se um dia quiser (Render)

O `render.yaml` deixa o deploy no Render em 1 clique (**New → Blueprint**), mas o disco persistente do Render faz parte de um plano pago (~US$7/mês). Está aqui só como atalho caso você queira depois.

---

## Variáveis de ambiente (modelo em `.env.example`)

| Variável | Para quê |
|---|---|
| `JWT_SECRET` | Assina as sessões. **Obrigatório** em produção (≥32 caracteres). |
| `NODE_ENV=production` | Modo de produção (exige o `JWT_SECRET`). |
| `KOT_DATA_DIR` | Pasta do progresso. Aponte para o disco persistente (`/data` no Fly). |
| `KOT_ENABLE_ADMIN=1` | Liga o painel de administrador. |
| `KOT_ADMIN_PASSWORD` | Senha do seu usuário admin. Vazio = uma aleatória em `KOT_DATA_DIR/ADMIN-LOGIN.txt`. |
| `KOT_TRUST_PROXY=1` | Atrás de proxy/CDN (IP real para o limitador de taxa). |
| `PORT` | Porta (o host costuma definir sozinho). |
