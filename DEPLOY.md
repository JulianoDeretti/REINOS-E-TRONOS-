# Como colocar o Kings or Thrones no ar

O jogo é um servidor Node (Express) com banco **SQLite em disco**. Por isso ele precisa de um host com **disco persistente** (não serverless), para que contas e saves não se percam. O repositório já vem pronto para isso.

## Opção recomendada: Render (1 clique via Blueprint)

1. Crie/entre numa conta em https://render.com e conecte seu GitHub.
2. **New → Blueprint** e escolha o repositório `REINOS-E-TRONOS-`.
3. O Render lê o `render.yaml` automaticamente e monta tudo: serviço web, disco persistente em `/data`, `JWT_SECRET` gerado sozinho, admin ligado.
4. Ele vai pedir **uma** variável: `KOT_ADMIN_PASSWORD` — digite ali a senha do seu usuário admin (ela fica no painel do Render, nunca no código).
5. Clique em **Apply / Deploy**. Em alguns minutos o jogo sobe num endereço tipo `https://kings-or-thrones.onrender.com`.

O nome do serviço é `kings-or-thrones`, então o link já fica com o nome do jogo. Dá para trocar depois em Settings, ou ligar um domínio próprio.

> **Custo:** o disco persistente no Render faz parte de um plano pago (Starter, ~US$7/mês). Sem o disco, o SQLite seria apagado a cada deploy — por isso ele está no blueprint. Se o serviço ficar sem disco, os saves não sobrevivem.

## Alternativa gratuita com disco: Fly.io

O Fly.io oferece **volumes** (disco persistente) com uma franquia gratuita. Resumo:

```bash
# instale o flyctl e faça login (flyctl auth login)
cd backend
fly launch --no-deploy            # crie o app (ex.: kings-or-thrones)
fly volumes create kot_data --size 1 --region gru   # gru = São Paulo
# no fly.toml, monte o volume em /data e exponha a porta do app
fly secrets set NODE_ENV=production KOT_ENABLE_ADMIN=1 KOT_TRUST_PROXY=1 \
  KOT_DATA_DIR=/data JWT_SECRET=$(node -e "console.log(require('crypto').randomBytes(48).toString('hex'))")
fly deploy
```

No `fly.toml`, o mount fica assim:

```toml
[[mounts]]
  source = "kot_data"
  destination = "/data"
```

## Rodar no seu próprio computador

```bash
cd backend
npm install
# defina um segredo (veja .env.example) em backend/.env: JWT_SECRET=...
npm start
```
Abre em `http://localhost:3000`. Para amigos acessarem de fora, use um túnel (ex.: `cloudflared tunnel`).

## Variáveis de ambiente (todas no .env.example)

| Variável | Para quê |
|---|---|
| `JWT_SECRET` | Segredo que assina as sessões. **Obrigatório** em produção (≥32 caracteres). |
| `NODE_ENV=production` | Liga o modo de produção (exige o `JWT_SECRET`). |
| `KOT_DATA_DIR` | Pasta onde o progresso é salvo. Aponte para o disco persistente (`/data`). |
| `KOT_ENABLE_ADMIN=1` | Liga o painel de administrador (em produção fica desligado sem isso). |
| `KOT_ADMIN_PASSWORD` | Senha do seu usuário admin. Se vazio, uma aleatória é gerada em `KOT_DATA_DIR/ADMIN-LOGIN.txt`. |
| `KOT_TRUST_PROXY=1` | Necessário atrás de proxy/CDN (IP real para o limitador de taxa). |
| `PORT` | Porta (o host normalmente define sozinho). |
