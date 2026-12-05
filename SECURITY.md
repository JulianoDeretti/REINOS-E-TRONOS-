# Segurança e proteção de dados

Estado em 2026-11 (Etapa 103). Este é um jogo com contas de usuário (e-mail + senha); o que se protege é a **conta** e o **progresso** de cada pessoa.

## O que já existe (e está testado em `tests/seguranca.test.js`)
- **Senhas:** bcrypt (custo 12), política de senha forte, bloqueio progressivo por tentativas, resposta de tempo igualado (não revela se o usuário existe), troca de senha derruba as sessões antigas (`token_version`).
- **Sessão:** JWT em cookie `HttpOnly` + `SameSite=Strict` (+ `Secure` e HSTS atrás de HTTPS); segredo gerado e guardado com permissão 600; também aceita Bearer.
- **Cabeçalhos:** CSP restritiva (`default-src 'self'`, sem script inline), `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, COOP/CORP; não anuncia o Express.
- **Limites de uso** por IP e por conta (login, cadastro, troca de senha, exclusão, exportação).
- **Injeção de SQL:** consultas preparadas em todo o jogo (testado com payloads no login e no cadastro). O console SQL existe **só para o admin**, com confirmação para escrita, um comando por vez e `ATTACH` bloqueado.
- **Isolamento entre jogadores:** toda rota do jogo usa só a sessão; parâmetros de "outro reino" são ignorados (testado). Cadastro e `PUT` não aceitam campos como `is_admin` ou `user_id` (mass-assignment testado).
- **Admin:** permissão checada no servidor a cada chamada; desligado em produção por padrão; tudo registrado em `admin_log`.
- **Dados em repouso:** pasta de dados 0700; banco, WAL e SHM 0600; backups do admin 0600 (**Etapa 99**).
- **Direitos do titular (LGPD):** **exportar** todos os seus dados (`GET /api/auth/export`, sem hash de senha nem dados de terceiros) e **excluir** a conta (`POST /api/auth/delete-account`).
- **Dependências:** `npm audit --omit=dev` = 0 vulnerabilidades (Etapa 99; antes 1 alta e 1 moderada).

- **2FA (Etapa 103):** TOTP RFC 6238 com 8 códigos de recuperação de uso único (só como hash), segredo criptografado (AES-256-GCM), recusa de reuso do código e bloqueio por tentativas; trocar e-mail e usuário e desligar o 2FA pedem a senha; tudo auditado.

## O que NÃO existe ainda (lacunas honestas)
1. **Criptografia em repouso:** o arquivo SQLite não é criptografado (a permissão 600 só protege contra outros usuários da máquina, não contra quem leva o disco). Opções: SQLCipher, ou criptografia de disco/volume no servidor.
2. **Backups fora da máquina e criptografados:** hoje só há `VACUUM INTO` local.
3. **Recuperação de senha por e-mail** (não há envio de e-mail). **O 2FA (TOTP) existe desde a Etapa 103**, mas não é obrigatório, nem para o admin.
4. **Verificação de e-mail** no cadastro.
5. **Monitoramento e alertas:** não há detecção de abuso além dos limites de uso; os logs vão para o console.
6. **HTTPS:** o servidor **não termina TLS**; em produção precisa de um proxy reverso (Caddy/nginx) com certificado.
7. **Banco único (SQLite):** serve a um servidor; muitos jogadores simultâneos pedem PostgreSQL, com usuário de banco de privilégio mínimo.
8. **Teste de invasão independente** e **análise de dependências contínua** (CI com `npm audit`).
9. **Política de privacidade, base legal, prazo de retenção e encarregado (DPO)** para a LGPD: são documentos e decisões suas, não código.
10. **Dados de menores:** não há verificação de idade.

## Plano sugerido (ordem)
1. Proxy HTTPS + `NODE_ENV=production` + `KOT_ENABLE_ADMIN` desligado.
2. Backups automáticos criptografados fora do servidor (e teste de restauração).
3. Verificação de e-mail + recuperação de senha; tornar o 2FA obrigatório para admin.
4. PostgreSQL, segredos em um cofre (não em arquivo), usuário de banco com privilégio mínimo.
5. CI com auditoria de dependências e testes de segurança; depois, teste de invasão externo.
6. Política de privacidade e termos (LGPD), com o fluxo de exportação/exclusão já pronto.
