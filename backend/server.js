// server.js
// Ponto de entrada do backend de KINGS OR THRONES.

require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const compression = require('compression');

const { seedMap } = require('./database/seedMap');
seedMap(); // garante que o mapa do mundo exista antes de qualquer requisicao

const { seedAiKingdoms } = require('./game/aiKingdoms');
seedAiKingdoms(); // planta os reinos do mundo no mapa, uma unica vez
require('./game/explorationEngine').seedWorldSites(); // segredos do mundo (ruinas, depositos, criaturas...)

const authRoutes = require('./routes/auth');
const kingdomRoutes = require('./routes/kingdom');
const mapRoutes = require('./routes/map');
const buildingsRoutes = require('./routes/buildings');
const populationRoutes = require('./routes/population');
const shortcutsRoutes = require('./routes/shortcuts');
const economyRoutes = require('./routes/economy');
const eventsRoutes = require('./routes/events');
const notificationsRoutes = require('./routes/notifications');
const objectivesRoutes = require('./routes/objectives');
const timeRoutes = require('./routes/time');
const charactersRoutes = require('./routes/characters');
const territoriesRoutes = require('./routes/territories');
const governmentsRoutes = require('./routes/governments');
const militaryRoutes = require('./routes/military');
const settlementsRoutes = require('./routes/settlements');
const marketRoutes = require('./routes/market');
const politicsRoutes = require('./routes/politics');
const techRoutes = require('./routes/tech');
const explorationRoutes = require('./routes/exploration');
const tradeRoutes = require('./routes/trade');
const diplomacyRoutes = require('./routes/diplomacy');
const warRoutes = require('./routes/war');
const cultureRoutes = require('./routes/culture');
const securityRoutes = require('./routes/security');
const magicRoutes = require('./routes/magic');
const dynastyRoutes = require('./routes/dynasty');
const religionRoutes = require('./routes/religion');
const infraRoutes = require('./routes/infrastructure');
const campaignRoutes = require('./routes/campaign');
const governmentRoutes = require('./routes/government');
const worldRoutes = require('./routes/world');

const Security = require('./middleware/security');

const app = express();
const PORT = process.env.PORT || 3000;
if (process.env.KOT_TRUST_PROXY) app.set('trust proxy', Number(process.env.KOT_TRUST_PROXY) || process.env.KOT_TRUST_PROXY); // atrás de proxy/CDN: IP real para o limitador
app.disable('x-powered-by');

app.use(Security.securityHeaders);
app.use(compression());
// CORS: fechado por padrão (mesma origem). Para liberar outro site: KOT_CORS_ORIGINS=https://meu.site,https://outro.site
if (process.env.KOT_CORS_ORIGINS) app.use(cors({ origin: process.env.KOT_CORS_ORIGINS.split(',').map(s => s.trim()), credentials: true }));
app.use(express.json({ limit: '200kb' }));
app.use('/api', Security.limiter({ name: 'api', windowMs: 60000, max: 1500, message: 'Muitas requisições. Aguarde alguns segundos.' }));
app.use('/api', Security.originGuard);
app.use('/api', require('./game/ledger').middleware); // Etapa 132: livro de ações (alimenta reputação, finais e relatório)

// --- API ---
app.use('/api/auth', authRoutes);
app.use('/api/kingdom', kingdomRoutes);
app.use('/api/map', mapRoutes);
app.use('/api/buildings', buildingsRoutes);
app.use('/api/population', populationRoutes);
app.use('/api/shortcuts', shortcutsRoutes);
app.use('/api/guardiao', require('./routes/guardiao'));
app.use('/api/mysteries', require('./routes/mysteries'));
app.use('/api/saves', require('./routes/saves'));
app.use('/api/economy', economyRoutes);
app.use('/api/guide', require('./routes/guide')); // Etapa 128: fatos do catálogo, progresso automático e guia personalizado
app.use('/api/events', eventsRoutes);
app.use('/api/secrets', require('./routes/secrets'));
app.use('/api/casino', require('./routes/casino'));
app.use('/api/arcade', require('./routes/arcade'));
app.use('/api/underworld', require('./routes/underworld'));
app.use('/api/dominion', require('./routes/dominion')); // Etapa 125
app.use('/api/scenarios', require('./routes/scenarios'));
app.use('/api/throne', require('./routes/throne')); // Etapa 129: Sala do Trono
const miniRoutes = require('./routes/minigames'); app.use('/api/minigames', miniRoutes.minigames); app.use('/api/festivals', miniRoutes.festivals);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/objectives', objectivesRoutes);
app.use('/api/time', timeRoutes);
app.use('/api/characters', charactersRoutes);
app.use('/api/territories', territoriesRoutes);
app.use('/api/governments', governmentsRoutes);
app.use('/api/military', militaryRoutes);
app.use('/api/settlements', settlementsRoutes);
app.use('/api/admin', require('./routes/admin')); // Etapa 97: administrador (testes)
app.use('/api/test-shortcuts', require('./routes/testShortcuts')); // Etapa 110: atalhos de teste (só com KOT_TEST_SHORTCUTS=1)
app.use('/api/market', marketRoutes);
app.use('/api/politics', politicsRoutes);
app.use('/api/tech', techRoutes);
app.use('/api/exploration', explorationRoutes);
app.use('/api/trade-intl', tradeRoutes);
app.use('/api/diplomacy', diplomacyRoutes);
app.use('/api/war', warRoutes);
app.use('/api/culture', cultureRoutes);
app.use('/api/security', securityRoutes);
app.use('/api/magic', magicRoutes);
app.use('/api/dynasty', dynastyRoutes);
app.use('/api/religion', religionRoutes);
app.use('/api/infrastructure', infraRoutes);
app.use('/api/campaign', campaignRoutes);
app.use('/api/government', governmentRoutes);
app.use('/api/world', worldRoutes.world);
app.use('/api/tactical', worldRoutes.tactical);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', game: 'Kings or Thrones', stage: 'Etapa 128 - Guia Vivo, Tutorial Pulável e Cassino por Tecnologia' });
});

// --- Frontend estatico (SPA simples de multiplas paginas) ---
const FRONTEND_DIR = path.join(__dirname, '..', 'frontend');
app.use(express.static(FRONTEND_DIR));

// Qualquer rota nao-API que nao seja um arquivo estatico cai no index.
app.get(/^(?!\/api).*/, (req, res) => {
  res.sendFile(path.join(FRONTEND_DIR, 'index.html'));
});

// --- Tratamento de erros ---
// Controllers podem lancar Error com um `.status` customizado (ex: 404
// quando o usuario ainda nao tem reino). Se nao houver status, e um erro
// inesperado mesmo e respondemos 500 sem vazar detalhes internos.
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Corpo da requisição não é um JSON válido.' });
  if (err && err.type === 'entity.too.large') return res.status(413).json({ error: 'Requisição grande demais.' });
  if (!err.status) console.error(err);
  res.status(err.status || 500).json({ error: err.status ? err.message : 'Erro interno do servidor.' });
});

// Etapa 97: conta de administrador (testes). Sem KOT_ENABLE_ADMIN=0 ela é criada/atualizada aqui.
let ADMIN_INFO = { enabled: false }; try { ADMIN_INFO = require('./game/adminSetup').ensureAdmin(); } catch (err) { console.error('Admin:', err.message); }
app.listen(PORT, () => {
  console.log('👑 ============================================');
  console.log(`   KINGS OR THRONES rodando em http://localhost:${PORT}`);
  if (ADMIN_INFO.enabled) { if (ADMIN_INFO.password) console.log(`   ADMIN criado — usuário: ${ADMIN_INFO.username}  senha: ${ADMIN_INFO.password}  (guardada em ${ADMIN_INFO.file || 'nenhum arquivo'})`); else console.log(`   Admin: usuário "${ADMIN_INFO.username}" (${ADMIN_INFO.passwordSource === 'env' ? 'senha em KOT_ADMIN_PASSWORD' : 'senha em data/ADMIN-LOGIN.txt'})`); } else console.log('   Admin desligado (KOT_ENABLE_ADMIN=0)');
  try { const I = require('./database/dataDir'); console.log(`   💾 Seu progresso fica salvo em: ${I.DATA_DIR}`); console.log(`      (${I.INFO.origem}; cópias automáticas em "backups". Pode trocar a versão do jogo à vontade: o progresso continua lá.)`); } catch (_e) { /* */ }
  console.log('👑 ============================================');
});

// Etapa 143: fechar o jogo de qualquer jeito (Ctrl+C, fechar a janela do terminal, desligar) fecha o banco direito antes de sair
for (const sig of ['SIGTERM', 'SIGINT', 'SIGHUP', 'SIGBREAK']) { try { process.on(sig, () => { try { require('./database/db').kotFechar(); } catch (_e) { /* */ } process.exit(0); }); } catch (_e) { /* sinal inexistente neste sistema */ } }
try { require('./game/saves').iniciar(); } catch (e) { console.error('Cópias automáticas:', e.message); }
