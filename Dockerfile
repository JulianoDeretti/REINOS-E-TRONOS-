# Kings or Thrones — imagem para hosts com disco persistente (Fly.io, Koyeb, Oracle, etc.)
FROM node:20-bookworm-slim

# Ferramentas para compilar módulos nativos (better-sqlite3), caso não haja binário pronto.
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Instala dependências primeiro (cache de build)
COPY backend/package*.json ./backend/
RUN cd backend && npm install --omit=dev && npm cache clean --force

# Código do jogo (o backend serve o frontend)
COPY backend ./backend
COPY frontend ./frontend

ENV NODE_ENV=production
ENV PORT=8080
EXPOSE 8080

WORKDIR /app/backend
CMD ["node", "server.js"]
