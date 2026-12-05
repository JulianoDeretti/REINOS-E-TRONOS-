// database/db.js
// Etapa 129: os `catch` que antes engoliam erros em silêncio chamam __kotDev. Sem KOT_DEBUG=1 não faz nada (custo ~zero);
// com KOT_DEBUG=1 mostra cada erro engolido (até 3 por mensagem), para bugs de lógica não ficarem invisíveis.
if (typeof global.__kotDev !== 'function') { const vistos = new Map(); global.__kotDev = (e) => { if (process.env.KOT_DEBUG !== '1') return; const m = String((e && e.message) || e); const c = (vistos.get(m) || 0) + 1; vistos.set(m, c); if (c <= 3) { const onde = String((e && e.stack) || '').split('\n').slice(1, 3).map((x) => x.trim()).join(' <- '); console.warn(`[erro engolido] ${m} @ ${onde}`); } }; }
// Conexao com o banco SQLite + criacao do schema inicial.
// A ideia e manter aqui SOMENTE a conexao e a definicao das tabelas.
// Regras de negocio ficam nos controllers/services, nunca aqui.

const path = require('path');
const fs = require('fs');
let Database; try { Database = require('better-sqlite3'); } catch (e) { // Etapa 110: o módulo do banco é NATIVO (precisa de um binário pronto para este sistema e esta versão do Node): se falhar, explica em português em vez de despejar um erro técnico
  console.error('\n[ERRO] O banco de dados do jogo (better-sqlite3) não carregou neste computador.\n  Node.js: ' + process.versions.node + '  |  sistema: ' + process.platform + '/' + process.arch + '\n  Motivo: ' + String(e.message).split('\n')[0] + '\n  O jogo funciona com o Node.js 20, 22 ou 24 (instale a versão LTS em https://nodejs.org) e precisa rodar "npm install --omit=dev" na pasta backend com internet.\n  Rode "node diagnostico.js" na pasta do jogo e envie o relatório para quem te mandou o jogo.\n'); process.exit(1); }

const { DATA_DIR } = require('./dataDir'); // Etapa 143: pasta FIXA do usuário (o progresso sobrevive a versões novas e a rodar o jogo de pastas diferentes)

const DB_PATH = path.join(DATA_DIR, 'kings-or-thrones.sqlite');
const db = new Database(DB_PATH);
// Etapa 99: o banco guarda senhas (hash), e-mails e tudo dos jogadores: só o dono do processo lê. A pasta de dados fica 0700 e os arquivos do banco 0600 (o WAL e o SHM nascem depois, por isso reaplicamos ao abrir e a cada minuto, sem segurar o processo).
const protegerDados = () => { try { fs.chmodSync(DATA_DIR, 0o700); for (const suf of ['', '-wal', '-shm']) { const f = DB_PATH + suf; if (fs.existsSync(f)) fs.chmodSync(f, 0o600); } } catch { /* Windows/FS sem permissões POSIX: segue */ } };
protegerDados(); { const iv = setInterval(protegerDados, 60000); if (iv.unref) iv.unref(); }

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('synchronous = FULL'); // Etapa 143: cada jogada confirmada vai para o disco antes de responder (resiste a fechar a janela de repente)
// Etapa 143: de minuto em minuto o diário (WAL) é passado para o arquivo principal — o arquivo do banco está sempre quase em dia
{ const iv = setInterval(() => { try { db.pragma('wal_checkpoint(PASSIVE)'); } catch (_e) { /* ocupado: tenta no próximo */ } }, 60000); if (iv.unref) iv.unref(); }
// e ao fechar o servidor (Ctrl+C, fechar a janela, desligar) o banco é fechado direito
let fechado = false; const fecharBanco = () => { if (fechado) return; fechado = true; try { db.pragma('wal_checkpoint(TRUNCATE)'); } catch (_e) { /* */ } try { db.close(); } catch (_e) { /* */ } };
process.on('exit', fecharBanco);
db.kotFechar = fecharBanco; db.kotDataDir = DATA_DIR;

// ------------------------------------------------------------------
// SCHEMA
// Cada tabela representa uma entidade descrita no documento de design.
// Mantemos os campos da Etapa 1 e ja deixamos espaco (colunas nullable,
// tabelas separadas) para as proximas etapas (exercito, diplomacia, etc).
// ------------------------------------------------------------------

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT NOT NULL UNIQUE,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS territories (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  row         INTEGER NOT NULL,
  col         INTEGER NOT NULL,
  terrain     TEXT NOT NULL,            -- floresta, montanha, planicie, deserto, oceano
  owner_kingdom_id INTEGER,             -- preenchido quando um reino ocupa a regiao
  UNIQUE(row, col)
);

CREATE TABLE IF NOT EXISTS kingdoms (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id        INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  name           TEXT NOT NULL,
  ruler_name     TEXT NOT NULL,
  capital_name   TEXT NOT NULL,
  government     TEXT NOT NULL,         -- monarquia | republica | imperio
  color          TEXT NOT NULL,         -- hex da cor principal
  banner_symbol  TEXT NOT NULL,         -- emoji/simbolo escolhido
  banner_bg      TEXT NOT NULL,         -- cor de fundo da bandeira
  banner_pattern TEXT NOT NULL DEFAULT 'solid', -- solid | stripes | cross | diagonal
  territory_id   INTEGER NOT NULL REFERENCES territories(id),
  stability      INTEGER NOT NULL DEFAULT 100,
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS capitals (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id  INTEGER NOT NULL UNIQUE REFERENCES kingdoms(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  level       INTEGER NOT NULL DEFAULT 1,
  population  INTEGER NOT NULL DEFAULT 1000
);

CREATE TABLE IF NOT EXISTS resources (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id  INTEGER NOT NULL UNIQUE REFERENCES kingdoms(id) ON DELETE CASCADE,
  gold        INTEGER NOT NULL DEFAULT 5000,
  food        INTEGER NOT NULL DEFAULT 3000,
  wood        INTEGER NOT NULL DEFAULT 2000,
  stone       INTEGER NOT NULL DEFAULT 1500,
  iron        INTEGER NOT NULL DEFAULT 500,
  crystals    INTEGER NOT NULL DEFAULT 50
);

CREATE TABLE IF NOT EXISTS population (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id    INTEGER NOT NULL UNIQUE REFERENCES kingdoms(id) ON DELETE CASCADE,
  total         INTEGER NOT NULL DEFAULT 1000,
  farmers       INTEGER NOT NULL DEFAULT 500,
  workers       INTEGER NOT NULL DEFAULT 250,
  merchants     INTEGER NOT NULL DEFAULT 100,
  nobles        INTEGER NOT NULL DEFAULT 20,
  guards        INTEGER NOT NULL DEFAULT 100,
  others        INTEGER NOT NULL DEFAULT 30
);

CREATE TABLE IF NOT EXISTS history_events (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id  INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  year        INTEGER NOT NULL DEFAULT 1,
  icon        TEXT NOT NULL DEFAULT '📜',
  title       TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ================================================================
-- ETAPA 2 — Civilizacao: construcoes, populacao/profissoes, economia,
-- tempo, eventos, notificacoes, objetivos e personagens.
-- ================================================================

-- Instancias de construcoes do jogador. A definicao "estatica" (custos,
-- producao base, categoria, etc) vive no catalogo em code
-- (backend/game/buildingsCatalog.js) e e referenciada por building_key.
CREATE TABLE IF NOT EXISTS buildings (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id         INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  building_key       TEXT NOT NULL,
  level              INTEGER NOT NULL DEFAULT 0,   -- 0 = ainda nao concluiu a 1a construcao
  target_level       INTEGER NOT NULL DEFAULT 1,   -- nivel para o qual esta construindo/evoluindo
  workers_assigned   INTEGER NOT NULL DEFAULT 0,
  days_remaining     INTEGER NOT NULL DEFAULT 0,   -- >0 enquanto construindo/evoluindo
  status             TEXT NOT NULL DEFAULT 'building', -- building | active
  position_index     INTEGER NOT NULL DEFAULT 0,   -- posicao na grade visual da capital
  created_at         TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_buildings_kingdom ON buildings(kingdom_id);

-- Log economico diario (para historico/grafico de receitas e despesas).
CREATE TABLE IF NOT EXISTS economy_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id  INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  day         INTEGER NOT NULL,
  income      INTEGER NOT NULL DEFAULT 0,
  expense     INTEGER NOT NULL DEFAULT 0,
  balance     INTEGER NOT NULL DEFAULT 0,
  gold_after  INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_economy_kingdom_day ON economy_log(kingdom_id, day);

-- Notificacoes geradas pelo motor do jogo.
CREATE TABLE IF NOT EXISTS notifications (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id  INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  day         INTEGER NOT NULL DEFAULT 1,
  icon        TEXT NOT NULL DEFAULT '📜',
  category    TEXT NOT NULL DEFAULT 'info', -- info | success | warning | alert
  message     TEXT NOT NULL,
  is_read     INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_notifications_kingdom ON notifications(kingdom_id);

-- Eventos disparados (definicao estatica no catalogo em code).
CREATE TABLE IF NOT EXISTS kingdom_events (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id     INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  event_key      TEXT NOT NULL,
  day            INTEGER NOT NULL,
  status         TEXT NOT NULL DEFAULT 'pending', -- pending | resolved
  chosen_option  TEXT,
  outcome_text   TEXT,
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  resolved_at    TEXT
);
CREATE INDEX IF NOT EXISTS idx_kingdom_events_kingdom ON kingdom_events(kingdom_id);

-- Objetivos ja recompensados (evita reivindicar duas vezes). O progresso
-- em si e calculado dinamicamente a partir do estado atual do reino.
CREATE TABLE IF NOT EXISTS objective_claims (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id     INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  objective_key  TEXT NOT NULL,
  claimed_at     TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(kingdom_id, objective_key)
);

-- Personagens importantes do reino (estrutura inicial).
CREATE TABLE IF NOT EXISTS characters (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id  INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  role        TEXT NOT NULL,
  icon        TEXT NOT NULL DEFAULT '🧑',
  loyalty     INTEGER NOT NULL DEFAULT 70,
  reputation  INTEGER NOT NULL DEFAULT 50,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ================================================================
-- ETAPA 3 — Expansao, territorio, personagens e aprofundamento.
-- ================================================================

-- Cada evento importante na vida de um personagem (usado para montar a
-- "historia dinamica" da ficha de personagem).
CREATE TABLE IF NOT EXISTS character_history (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  character_id  INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  day           INTEGER NOT NULL DEFAULT 1,
  icon          TEXT NOT NULL DEFAULT '📜',
  title         TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_character_history_char ON character_history(character_id);

-- ================================================================
-- ETAPA 4 — Exercitos, magia, cidades, policiamento e mundo vivo.
-- ================================================================

-- Assentamentos do reino (a capital tambem vira uma linha aqui, marcada
-- is_capital=1, criada automaticamente na fundacao do reino).
CREATE TABLE IF NOT EXISTS settlements (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id    INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  territory_id  INTEGER NOT NULL REFERENCES territories(id),
  name          TEXT NOT NULL,
  type          TEXT NOT NULL DEFAULT 'vila',
  is_capital    INTEGER NOT NULL DEFAULT 0,
  population    INTEGER NOT NULL DEFAULT 0,
  founded_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_settlements_kingdom ON settlements(kingdom_id);

-- Unidades do exercito (uma linha por tipo de unidade recrutada).
CREATE TABLE IF NOT EXISTS army_units (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id   INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  unit_key     TEXT NOT NULL,
  quantity     INTEGER NOT NULL DEFAULT 0,
  experience   INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(kingdom_id, unit_key)
);
CREATE INDEX IF NOT EXISTS idx_army_units_kingdom ON army_units(kingdom_id);

-- Log de transacoes do mercado (compra/venda de recursos a preco dinamico).
CREATE TABLE IF NOT EXISTS market_trades (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id    INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  day           INTEGER NOT NULL,
  resource_key  TEXT NOT NULL,
  action        TEXT NOT NULL, -- buy | sell
  quantity      INTEGER NOT NULL,
  unit_price    REAL NOT NULL,
  total_gold    REAL NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_market_trades_kingdom ON market_trades(kingdom_id);

-- Reinos controlados pelo mundo (nao pelo jogador). Expandem territorio
-- sozinhos conforme o tempo avanca, dando a sensacao de um mundo
-- compartilhado e vivo no mapa.
CREATE TABLE IF NOT EXISTS ai_kingdoms (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  name           TEXT NOT NULL,
  color          TEXT NOT NULL,
  banner_symbol  TEXT NOT NULL,
  personality    TEXT NOT NULL, -- militarista | mercantil | expansionista | diplomatico | isolacionista
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Cada assentamento (exceto a capital, que usa resources/population do
-- proprio reino) tem seu PROPRIO estoque de recursos e populacao, para
-- ser de verdade administravel de forma independente.
CREATE TABLE IF NOT EXISTS settlement_resources (
  settlement_id INTEGER PRIMARY KEY REFERENCES settlements(id) ON DELETE CASCADE,
  gold      INTEGER NOT NULL DEFAULT 200,
  food      INTEGER NOT NULL DEFAULT 300,
  wood      INTEGER NOT NULL DEFAULT 200,
  stone     INTEGER NOT NULL DEFAULT 150,
  iron      INTEGER NOT NULL DEFAULT 50,
  crystals  INTEGER NOT NULL DEFAULT 0,
  coal      INTEGER NOT NULL DEFAULT 0,
  copper    INTEGER NOT NULL DEFAULT 0,
  silver    INTEGER NOT NULL DEFAULT 0,
  marble    INTEGER NOT NULL DEFAULT 0,
  mana      INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS settlement_population (
  settlement_id     INTEGER PRIMARY KEY REFERENCES settlements(id) ON DELETE CASCADE,
  total             INTEGER NOT NULL DEFAULT 0,
  unemployed        INTEGER NOT NULL DEFAULT 0,
  housing_capacity  INTEGER NOT NULL DEFAULT 300,
  growth_buffer     REAL NOT NULL DEFAULT 0
);
`);

// ------------------------------------------------------------------
// Migracoes leves para bancos criados na Etapa 1 (ALTER TABLE guardado
// por try/catch, ja que SQLite nao suporta "ADD COLUMN IF NOT EXISTS").
// ------------------------------------------------------------------
function safeAlter(sql) {
  try { db.exec(sql); return true; } catch (err) {
    if (!/duplicate column/i.test(err.message)) throw err;
    return false;
  }
}

// Etapa 128: telemetria do guia/tutorial — o que o testador faz sozinho (pula? abre o guia? quando?). Só ids e rótulos curtos, sem texto livre.
db.exec(`CREATE TABLE IF NOT EXISTS guide_events (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, kind TEXT NOT NULL, tab TEXT NOT NULL DEFAULT '', game_day INTEGER, secs_since_signup INTEGER, created_at TEXT NOT NULL DEFAULT (datetime('now')))`);
db.exec(`CREATE INDEX IF NOT EXISTS idx_guide_events_user ON guide_events(user_id, id)`);
// Etapa 124: onboarding. 0 = ainda precisa passar pelo tutorial + Guia do Reino; 1 = concluído.
// Quem já tinha reino quando a coluna nasceu já jogava: marca como concluído (não manda veterano de volta ao tutorial).
if (safeAlter(`ALTER TABLE users ADD COLUMN onboarding_done INTEGER NOT NULL DEFAULT 0`)) {
  db.exec(`UPDATE users SET onboarding_done = 1 WHERE id IN (SELECT user_id FROM kingdoms)`);
}

safeAlter(`ALTER TABLE kingdoms ADD COLUMN current_day INTEGER NOT NULL DEFAULT 1`);
safeAlter(`ALTER TABLE kingdoms ADD COLUMN tax_rate INTEGER NOT NULL DEFAULT 10`);
safeAlter(`ALTER TABLE kingdoms ADD COLUMN happiness INTEGER NOT NULL DEFAULT 70`);

safeAlter(`ALTER TABLE resources ADD COLUMN coal INTEGER NOT NULL DEFAULT 0`);
safeAlter(`ALTER TABLE resources ADD COLUMN copper INTEGER NOT NULL DEFAULT 0`);
safeAlter(`ALTER TABLE resources ADD COLUMN silver INTEGER NOT NULL DEFAULT 0`);
safeAlter(`ALTER TABLE resources ADD COLUMN marble INTEGER NOT NULL DEFAULT 0`);

safeAlter(`ALTER TABLE population ADD COLUMN unemployed INTEGER NOT NULL DEFAULT 0`);
safeAlter(`ALTER TABLE population ADD COLUMN housing_capacity INTEGER NOT NULL DEFAULT 0`);
safeAlter(`ALTER TABLE population ADD COLUMN growth_buffer REAL NOT NULL DEFAULT 0`);
safeAlter(`ALTER TABLE buildings ADD COLUMN cost_paid_json TEXT NOT NULL DEFAULT '{}'`);

// Etapa 3: territorios ricos em informacao
safeAlter(`ALTER TABLE territories ADD COLUMN resources_json TEXT NOT NULL DEFAULT '[]'`);
safeAlter(`ALTER TABLE territories ADD COLUMN fertility INTEGER NOT NULL DEFAULT 50`);
safeAlter(`ALTER TABLE territories ADD COLUMN strategic_value INTEGER NOT NULL DEFAULT 50`);
safeAlter(`ALTER TABLE territories ADD COLUMN claimed_at TEXT`);

// Etapa 3: ficha completa de personagens
safeAlter(`ALTER TABLE characters ADD COLUMN age INTEGER NOT NULL DEFAULT 30`);
safeAlter(`ALTER TABLE characters ADD COLUMN sex TEXT NOT NULL DEFAULT 'F'`);
safeAlter(`ALTER TABLE characters ADD COLUMN personality TEXT NOT NULL DEFAULT 'Leal'`);
safeAlter(`ALTER TABLE characters ADD COLUMN attributes_json TEXT NOT NULL DEFAULT '{}'`);
safeAlter(`ALTER TABLE characters ADD COLUMN bio TEXT NOT NULL DEFAULT ''`);
safeAlter(`ALTER TABLE characters ADD COLUMN wealth INTEGER NOT NULL DEFAULT 0`);
safeAlter(`ALTER TABLE characters ADD COLUMN influence INTEGER NOT NULL DEFAULT 0`);
safeAlter(`ALTER TABLE characters ADD COLUMN status TEXT NOT NULL DEFAULT 'ativo'`);
safeAlter(`ALTER TABLE characters ADD COLUMN birthplace TEXT NOT NULL DEFAULT ''`);

// Etapa 4: mana (recurso magico), construtores e assentamento de origem
safeAlter(`ALTER TABLE resources ADD COLUMN mana INTEGER NOT NULL DEFAULT 0`);
safeAlter(`ALTER TABLE population ADD COLUMN builders_total INTEGER NOT NULL DEFAULT 20`);
safeAlter(`ALTER TABLE buildings ADD COLUMN settlement_id INTEGER`);
safeAlter(`ALTER TABLE kingdoms ADD COLUMN tax_rate_max INTEGER NOT NULL DEFAULT 100`);

// Etapa 6: territorio de reinos controlados pelo mundo (IA)
safeAlter(`ALTER TABLE territories ADD COLUMN owner_ai_kingdom_id INTEGER`);

// Compatibilidade: reinos fundados na Etapa 1/2 usavam a chave curta
// 'monarquia'. O catálogo da Etapa 3 usa 'monarquia_absoluta'.
db.exec(`UPDATE kingdoms SET government = 'monarquia_absoluta' WHERE government = 'monarquia'`);

// Compatibilidade: reinos fundados antes da Etapa 4 nao tem uma linha
// de assentamento para a propria capital. Cria uma vez.
db.exec(`
  INSERT INTO settlements (kingdom_id, territory_id, name, type, is_capital, population)
  SELECT k.id, k.territory_id, k.capital_name, 'capital', 1, COALESCE(p.total, 1000)
  FROM kingdoms k
  LEFT JOIN population p ON p.kingdom_id = k.id
  WHERE NOT EXISTS (SELECT 1 FROM settlements s WHERE s.kingdom_id = k.id AND s.is_capital = 1)
`);

// Compatibilidade: assentamentos nao-capitais fundados antes da Etapa 7
// nao tinham recursos/populacao proprios. Cria uma vez, com valores base.
db.exec(`
  INSERT INTO settlement_resources (settlement_id)
  SELECT s.id FROM settlements s
  WHERE s.is_capital = 0 AND NOT EXISTS (SELECT 1 FROM settlement_resources r WHERE r.settlement_id = s.id)
`);
db.exec(`
  INSERT INTO settlement_population (settlement_id, total)
  SELECT s.id, s.population FROM settlements s
  WHERE s.is_capital = 0 AND NOT EXISTS (SELECT 1 FROM settlement_population p WHERE p.settlement_id = s.id)
`);

// Etapa 143 — CORREÇÃO GRAVE: aqui havia uma "compatibilidade" antiga que, A CADA SUBIDA DO SERVIDOR, gravava o id da capital
// nas construções da capital. Só que o jogo inteiro identifica as construções da capital por settlement_id NULO: depois de
// reiniciar o servidor (fechar e abrir o jogo), TODAS as construções da capital sumiam das telas e da produção — o reino
// parecia ter voltado ao primeiro dia. Agora fazemos o contrário: a capital é sempre NULO, e isto RECUPERA os saves já afetados
// (as construções continuavam no banco, só "escondidas").
db.exec(`
  UPDATE buildings SET settlement_id = NULL
  WHERE settlement_id IN (SELECT id FROM settlements WHERE is_capital = 1)
`);


// ------------------------------------------------------------------
// Etapa 9 — Politica interna, leis, grupos, conselho, dinastia
// ------------------------------------------------------------------
db.exec(`
CREATE TABLE IF NOT EXISTS politics (
  kingdom_id   INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE,
  popularity   REAL NOT NULL DEFAULT 55,
  reputation   REAL NOT NULL DEFAULT 50,
  corruption   REAL NOT NULL DEFAULT 15,
  ruler_age    INTEGER NOT NULL DEFAULT 35,
  last_election_day INTEGER NOT NULL DEFAULT 0,
  last_investigation_day INTEGER NOT NULL DEFAULT -100,
  laws_changed INTEGER NOT NULL DEFAULT 0,
  coups_survived INTEGER NOT NULL DEFAULT 0,
  revolts_survived INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS political_groups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  group_key TEXT NOT NULL,
  leader_name TEXT NOT NULL,
  satisfaction REAL NOT NULL DEFAULT 50,
  UNIQUE(kingdom_id, group_key)
);
CREATE TABLE IF NOT EXISTS laws (
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  law_key TEXT NOT NULL,
  option_key TEXT NOT NULL,
  changed_day INTEGER NOT NULL DEFAULT -100,
  PRIMARY KEY (kingdom_id, law_key)
);
CREATE TABLE IF NOT EXISTS political_demands (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  demand_key TEXT NOT NULL,
  group_key TEXT NOT NULL,
  day INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  outcome_text TEXT
);
CREATE TABLE IF NOT EXISTS council_members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  name TEXT NOT NULL, age INTEGER NOT NULL, sex TEXT NOT NULL,
  group_key TEXT NOT NULL, loyalty INTEGER NOT NULL, wealth INTEGER NOT NULL, influence INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'ativo'
);
CREATE TABLE IF NOT EXISTS dynasty_members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  name TEXT NOT NULL, role TEXT NOT NULL, age INTEGER NOT NULL, sex TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'vivo'
);
CREATE TABLE IF NOT EXISTS reforms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  reform_key TEXT NOT NULL,
  days_remaining INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  UNIQUE(kingdom_id, reform_key)
);
CREATE TABLE IF NOT EXISTS political_votes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  day INTEGER NOT NULL, title TEXT NOT NULL,
  yes INTEGER NOT NULL, no INTEGER NOT NULL, abstain INTEGER NOT NULL, passed INTEGER NOT NULL,
  detail_json TEXT NOT NULL
);
`);
safeAlter(`ALTER TABLE history_events ADD COLUMN category TEXT NOT NULL DEFAULT 'geral'`);

// ------------------------------------------------------------------
// Etapa 10 — Tecnologia, pesquisa, conhecimento, invencoes
// ------------------------------------------------------------------
db.exec(`
CREATE TABLE IF NOT EXISTS tech_state (
  kingdom_id INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE,
  knowledge REAL NOT NULL DEFAULT 30,
  budget TEXT NOT NULL DEFAULT 'moderado',
  priority TEXT NOT NULL DEFAULT '',
  era_index INTEGER NOT NULL DEFAULT 0,
  discoveries_count INTEGER NOT NULL DEFAULT 0,
  spies_done INTEGER NOT NULL DEFAULT 0,
  lost_recovered INTEGER NOT NULL DEFAULT 0,
  tech_lost INTEGER NOT NULL DEFAULT 0,
  last_spy_day INTEGER NOT NULL DEFAULT -100
);
CREATE TABLE IF NOT EXISTS tech_research (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  tech_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  days_remaining REAL NOT NULL DEFAULT 0,
  days_total REAL NOT NULL DEFAULT 0,
  researcher_id INTEGER,
  started_day INTEGER NOT NULL DEFAULT 0,
  done_day INTEGER,
  source TEXT NOT NULL DEFAULT 'pesquisa',
  UNIQUE(kingdom_id, tech_key)
);
CREATE TABLE IF NOT EXISTS researchers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  name TEXT NOT NULL, age INTEGER NOT NULL, sex TEXT NOT NULL,
  specialty TEXT NOT NULL, skill INTEGER NOT NULL, experience INTEGER NOT NULL DEFAULT 0,
  loyalty INTEGER NOT NULL DEFAULT 60, discoveries INTEGER NOT NULL DEFAULT 0,
  origin TEXT NOT NULL DEFAULT 'contratado', status TEXT NOT NULL DEFAULT 'ativo', joined_day INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS inventions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  name TEXT NOT NULL, category TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'nova',
  day INTEGER NOT NULL, income REAL NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS tech_discoveries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  day INTEGER NOT NULL, icon TEXT NOT NULL, title TEXT NOT NULL, text TEXT NOT NULL, good INTEGER NOT NULL DEFAULT 1
);
`);
safeAlter(`ALTER TABLE ai_kingdoms ADD COLUMN tech_level REAL NOT NULL DEFAULT 6`);
safeAlter(`ALTER TABLE ai_kingdoms ADD COLUMN tech_focus TEXT`);

// ------------------------------------------------------------------
// Etapa 11 — Exploracao, expedicoes, descobertas, cartografia
// ------------------------------------------------------------------
db.exec(`
CREATE TABLE IF NOT EXISTS exploration_state (
  kingdom_id INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE,
  prestige REAL NOT NULL DEFAULT 0,
  expeditions_done INTEGER NOT NULL DEFAULT 0,
  expeditions_lost INTEGER NOT NULL DEFAULT 0,
  sites_found INTEGER NOT NULL DEFAULT 0,
  sites_investigated INTEGER NOT NULL DEFAULT 0,
  maps_made INTEGER NOT NULL DEFAULT 0,
  missions_done INTEGER NOT NULL DEFAULT 0,
  last_mission_day INTEGER NOT NULL DEFAULT -100,
  explorers_lost INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS region_knowledge (
  kingdom_id INTEGER NOT NULL, territory_id INTEGER NOT NULL, level INTEGER NOT NULL,
  PRIMARY KEY (kingdom_id, territory_id)
);
CREATE TABLE IF NOT EXISTS world_sites (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  territory_id INTEGER NOT NULL, type TEXT NOT NULL, name TEXT NOT NULL,
  data_json TEXT NOT NULL DEFAULT '{}', parent_id INTEGER
);
CREATE INDEX IF NOT EXISTS idx_world_sites_terr ON world_sites(territory_id);
CREATE TABLE IF NOT EXISTS kingdom_sites (
  kingdom_id INTEGER NOT NULL, site_id INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'avistado', day INTEGER NOT NULL DEFAULT 0, note TEXT,
  PRIMARY KEY (kingdom_id, site_id)
);
CREATE TABLE IF NOT EXISTS explorers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  character_id INTEGER, name TEXT NOT NULL, age INTEGER NOT NULL, sex TEXT NOT NULL, specialty TEXT NOT NULL,
  skills_json TEXT NOT NULL, courage INTEGER NOT NULL DEFAULT 50, luck INTEGER NOT NULL DEFAULT 50,
  experience INTEGER NOT NULL DEFAULT 0, fame INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'ativo',
  expeditions_done INTEGER NOT NULL DEFAULT 0, discoveries INTEGER NOT NULL DEFAULT 0, joined_day INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS expeditions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  name TEXT NOT NULL, type TEXT NOT NULL, transport TEXT NOT NULL, target_territory_id INTEGER NOT NULL,
  leader_id INTEGER, members INTEGER NOT NULL, alive INTEGER NOT NULL, injured INTEGER NOT NULL DEFAULT 0,
  supplies REAL NOT NULL, supply_level TEXT NOT NULL DEFAULT 'normal', equipment TEXT NOT NULL DEFAULT 'basico',
  status TEXT NOT NULL DEFAULT 'em_curso', day_start INTEGER NOT NULL, travel_days INTEGER NOT NULL, total_days INTEGER NOT NULL,
  elapsed REAL NOT NULL DEFAULT 0, pending_json TEXT, revealed INTEGER NOT NULL DEFAULT 0, haul_json TEXT NOT NULL DEFAULT '{}',
  result_text TEXT, day_end INTEGER, waiting_days INTEGER NOT NULL DEFAULT 0, companions_json TEXT NOT NULL DEFAULT '[]'
);
CREATE TABLE IF NOT EXISTS expedition_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT, expedition_id INTEGER NOT NULL, day INTEGER NOT NULL, icon TEXT NOT NULL, text TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_expedition_log ON expedition_log(expedition_id);
CREATE TABLE IF NOT EXISTS exp_maps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  name TEXT NOT NULL, kind TEXT NOT NULL, center_row INTEGER NOT NULL, center_col INTEGER NOT NULL, radius INTEGER NOT NULL,
  accuracy REAL NOT NULL, created_day INTEGER NOT NULL, updated_day INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS kingdom_species (
  kingdom_id INTEGER NOT NULL, species_key TEXT NOT NULL, discovered_day INTEGER NOT NULL, encounters INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (kingdom_id, species_key)
);
CREATE TABLE IF NOT EXISTS rare_resources (
  kingdom_id INTEGER NOT NULL, res_key TEXT NOT NULL, quantity INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (kingdom_id, res_key)
);
CREATE TABLE IF NOT EXISTS exp_artifacts (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL, art_key TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'guardado', day INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS exp_projects (
  kingdom_id INTEGER NOT NULL, project_key TEXT NOT NULL, PRIMARY KEY (kingdom_id, project_key)
);
CREATE TABLE IF NOT EXISTS exp_missions (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL,
  target_territory_id INTEGER, site_id INTEGER, reward_json TEXT NOT NULL, deadline_day INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'aberta', baseline INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS ai_site_claims (site_id INTEGER PRIMARY KEY, ai_id INTEGER NOT NULL, day INTEGER NOT NULL);
`);
safeAlter(`ALTER TABLE ai_kingdoms ADD COLUMN explored INTEGER NOT NULL DEFAULT 12`);

// ------------------------------------------------------------------
// Etapa 12 — Comercio internacional, rotas, caravanas, empresas, contratos
// ------------------------------------------------------------------
db.exec(`
CREATE TABLE IF NOT EXISTS trade_state (
  kingdom_id INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE,
  prestige REAL NOT NULL DEFAULT 0,
  caravans_done INTEGER NOT NULL DEFAULT 0, caravans_lost INTEGER NOT NULL DEFAULT 0,
  routes_established INTEGER NOT NULL DEFAULT 0, contracts_signed INTEGER NOT NULL DEFAULT 0,
  companies_founded INTEGER NOT NULL DEFAULT 0, companies_failed INTEGER NOT NULL DEFAULT 0,
  trade_volume REAL NOT NULL DEFAULT 0, black_market_uses INTEGER NOT NULL DEFAULT 0, black_market_caught INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS merchants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  character_id INTEGER, name TEXT NOT NULL, age INTEGER NOT NULL, sex TEXT NOT NULL, specialty TEXT NOT NULL,
  skill INTEGER NOT NULL, experience INTEGER NOT NULL DEFAULT 0, reputation INTEGER NOT NULL DEFAULT 50,
  status TEXT NOT NULL DEFAULT 'ativo', trips_done INTEGER NOT NULL DEFAULT 0, joined_day INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS trade_routes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  ai_kingdom_id INTEGER NOT NULL, resource TEXT NOT NULL, direction TEXT NOT NULL, transport TEXT NOT NULL,
  volume_per_cycle INTEGER NOT NULL, cycle_days INTEGER NOT NULL DEFAULT 10, merchant_id INTEGER,
  status TEXT NOT NULL DEFAULT 'ativa', established_day INTEGER NOT NULL, last_run_day INTEGER NOT NULL DEFAULT 0,
  total_volume REAL NOT NULL DEFAULT 0, total_gold REAL NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS caravans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  name TEXT NOT NULL, ai_kingdom_id INTEGER NOT NULL, transport TEXT NOT NULL, resource TEXT NOT NULL, quantity INTEGER NOT NULL,
  merchant_id INTEGER, guards INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'em_curso',
  day_start INTEGER NOT NULL, travel_days INTEGER NOT NULL, total_days INTEGER NOT NULL, elapsed REAL NOT NULL DEFAULT 0,
  pending_json TEXT, price_bonus REAL NOT NULL DEFAULT 0, result_text TEXT, day_end INTEGER, route_id INTEGER
);
CREATE TABLE IF NOT EXISTS caravan_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT, caravan_id INTEGER NOT NULL, day INTEGER NOT NULL, icon TEXT NOT NULL, text TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_caravan_log ON caravan_log(caravan_id);
CREATE TABLE IF NOT EXISTS companies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  name TEXT NOT NULL, type TEXT NOT NULL, capital REAL NOT NULL, status TEXT NOT NULL DEFAULT 'ativa',
  founded_day INTEGER NOT NULL, total_profit REAL NOT NULL DEFAULT 0, failed_day INTEGER
);
CREATE TABLE IF NOT EXISTS trade_contracts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  ai_kingdom_id INTEGER NOT NULL, resource TEXT NOT NULL, direction TEXT NOT NULL, qty_per_cycle INTEGER NOT NULL,
  price REAL NOT NULL, duration TEXT NOT NULL, started_day INTEGER NOT NULL, deadline_day INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'ativo', last_run_day INTEGER NOT NULL DEFAULT 0, cycles_done INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS market_price_history (
  kingdom_id INTEGER NOT NULL, day INTEGER NOT NULL, resource TEXT NOT NULL, price REAL NOT NULL,
  PRIMARY KEY (kingdom_id, day, resource)
);
`);
safeAlter(`ALTER TABLE ai_kingdoms ADD COLUMN relation INTEGER NOT NULL DEFAULT 50`);

// ------------------------------------------------------------------
// Etapa 13 — Diplomacia, relacoes, tratados, embaixadas, aliancas
// ------------------------------------------------------------------
db.exec(`
CREATE TABLE IF NOT EXISTS diplomacy_state (
  kingdom_id INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE,
  influence REAL NOT NULL DEFAULT 10, prestige REAL NOT NULL DEFAULT 0,
  treaties_signed INTEGER NOT NULL DEFAULT 0, treaties_broken INTEGER NOT NULL DEFAULT 0,
  wars_declared INTEGER NOT NULL DEFAULT 0, wars_ended INTEGER NOT NULL DEFAULT 0, peaces_mediated INTEGER NOT NULL DEFAULT 0,
  embassies_built INTEGER NOT NULL DEFAULT 0, gifts_sent INTEGER NOT NULL DEFAULT 0, last_congress_day INTEGER NOT NULL DEFAULT -100
);
CREATE TABLE IF NOT EXISTS diplomacy_relations (
  kingdom_id INTEGER NOT NULL, ai_kingdom_id INTEGER NOT NULL,
  trust REAL NOT NULL DEFAULT 50, respect REAL NOT NULL DEFAULT 40, fear REAL NOT NULL DEFAULT 20,
  at_war INTEGER NOT NULL DEFAULT 0, war_started_day INTEGER, wars_count INTEGER NOT NULL DEFAULT 0,
  embassy_level INTEGER NOT NULL DEFAULT 0, embassy_diplomat_id INTEGER,
  last_interaction_day INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (kingdom_id, ai_kingdom_id)
);
CREATE TABLE IF NOT EXISTS diplomats (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  character_id INTEGER, name TEXT NOT NULL, age INTEGER NOT NULL, sex TEXT NOT NULL, specialty TEXT NOT NULL,
  skill INTEGER NOT NULL, experience INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'ativo', joined_day INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS treaties (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  ai_kingdom_id INTEGER NOT NULL, type TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'ativo',
  started_day INTEGER NOT NULL, deadline_day INTEGER, broken_day INTEGER
);
CREATE TABLE IF NOT EXISTS diplomacy_demands (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  ai_kingdom_id INTEGER NOT NULL, demand_key TEXT NOT NULL, day INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending'
);
CREATE TABLE IF NOT EXISTS org_council (
  kingdom_id INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE, joined_day INTEGER NOT NULL
);
`);

// ------------------------------------------------------------------
// Etapa 15 — Exercitos, generais, batalhas e guerra em grande escala
// ------------------------------------------------------------------
db.exec(`
CREATE TABLE IF NOT EXISTS generals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  character_id INTEGER, name TEXT NOT NULL, age INTEGER NOT NULL, sex TEXT NOT NULL, specialty TEXT NOT NULL,
  leadership INTEGER NOT NULL, strategy INTEGER NOT NULL, tactics INTEGER NOT NULL,
  experience INTEGER NOT NULL DEFAULT 0, victories INTEGER NOT NULL DEFAULT 0, defeats INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ativo', joined_day INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS armies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  name TEXT NOT NULL, general_id INTEGER, composition_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'em_casa', target_ai_kingdom_id INTEGER, target_territory_id INTEGER,
  morale REAL NOT NULL DEFAULT 70, supplies REAL NOT NULL DEFAULT 100, is_home INTEGER NOT NULL DEFAULT 0,
  created_day INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS battles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  day INTEGER NOT NULL, army_id INTEGER, ai_kingdom_id INTEGER NOT NULL, territory_id INTEGER,
  mode TEXT NOT NULL DEFAULT 'ataque', result TEXT NOT NULL, report_json TEXT NOT NULL,
  territory_captured INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS war_state (
  kingdom_id INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE,
  battles_fought INTEGER NOT NULL DEFAULT 0, battles_won INTEGER NOT NULL DEFAULT 0, battles_lost INTEGER NOT NULL DEFAULT 0,
  territories_conquered INTEGER NOT NULL DEFAULT 0, territories_lost INTEGER NOT NULL DEFAULT 0,
  armies_created INTEGER NOT NULL DEFAULT 0, generals_lost INTEGER NOT NULL DEFAULT 0
);
`);

// ------------------------------------------------------------------
// Etapa 16 — Religiao, cultura, entretenimento + complementos da Etapa 15
// ------------------------------------------------------------------
db.exec(`
CREATE TABLE IF NOT EXISTS culture_state (
  kingdom_id INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE,
  religion_key TEXT, deity_name TEXT, founded_day INTEGER,
  faith_pct REAL NOT NULL DEFAULT 0, tolerance TEXT NOT NULL DEFAULT 'parcial',
  religious_prestige REAL NOT NULL DEFAULT 0, cultural_prestige REAL NOT NULL DEFAULT 0,
  conversions INTEGER NOT NULL DEFAULT 0, festivals_held INTEGER NOT NULL DEFAULT 0,
  festivals_failed INTEGER NOT NULL DEFAULT 0, monuments_dedicated INTEGER NOT NULL DEFAULT 0, relics_enshrined INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS priests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  character_id INTEGER, name TEXT NOT NULL, age INTEGER NOT NULL, sex TEXT NOT NULL,
  faith INTEGER NOT NULL, charisma INTEGER NOT NULL, experience INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ativo', joined_day INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS artists (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  character_id INTEGER, name TEXT NOT NULL, age INTEGER NOT NULL, sex TEXT NOT NULL, specialty TEXT NOT NULL,
  skill INTEGER NOT NULL, experience INTEGER NOT NULL DEFAULT 0, works_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ativo', joined_day INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS artworks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  artist_id INTEGER, name TEXT NOT NULL, category TEXT NOT NULL, quality TEXT NOT NULL, value INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'museu', day INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS monuments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  event_key TEXT NOT NULL, label TEXT NOT NULL, day INTEGER NOT NULL
);
`);
safeAlter(`ALTER TABLE war_state ADD COLUMN mobilization TEXT NOT NULL DEFAULT 'normal'`);
safeAlter(`ALTER TABLE army_units ADD COLUMN is_mercenary INTEGER NOT NULL DEFAULT 0`);

// ------------------------------------------------------------------
// Etapa 17 — Cerco, naval, prisioneiros, espionagem militar, resistencia,
// idiomas, sincretismo, missionarios/peregrinacoes, cultura regional
// ------------------------------------------------------------------
db.exec(`
CREATE TABLE IF NOT EXISTS sieges (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  army_id INTEGER NOT NULL, ai_kingdom_id INTEGER NOT NULL, territory_id INTEGER NOT NULL,
  started_day INTEGER NOT NULL, days_elapsed INTEGER NOT NULL DEFAULT 0,
  defense_remaining REAL NOT NULL, status TEXT NOT NULL DEFAULT 'ativo'
);
CREATE TABLE IF NOT EXISTS prisoners (
  kingdom_id INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE,
  count INTEGER NOT NULL DEFAULT 0, in_labor INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS territory_unrest (
  kingdom_id INTEGER NOT NULL, territory_id INTEGER NOT NULL, day_conquered INTEGER NOT NULL,
  unrest REAL NOT NULL DEFAULT 60, PRIMARY KEY (kingdom_id, territory_id)
);
CREATE TABLE IF NOT EXISTS kingdom_languages (
  kingdom_id INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE, language_key TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS known_languages (
  kingdom_id INTEGER NOT NULL, language_key TEXT NOT NULL, learned_day INTEGER NOT NULL,
  PRIMARY KEY (kingdom_id, language_key)
);
CREATE TABLE IF NOT EXISTS local_beliefs (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL, name TEXT NOT NULL, day INTEGER NOT NULL, effect_json TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS missions_culture (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL, kind TEXT NOT NULL, priest_id INTEGER,
  ai_kingdom_id INTEGER, day INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'concluida'
);
`);
safeAlter(`ALTER TABLE ai_kingdoms ADD COLUMN defense_debuff_until INTEGER NOT NULL DEFAULT 0`);
safeAlter(`ALTER TABLE missions_culture ADD COLUMN day_complete INTEGER`);
safeAlter(`ALTER TABLE missions_culture ADD COLUMN kind_data TEXT`);

// ------------------------------------------------------------------
// Etapa 18 — Crime, seguranca, policia, justica e prisoes
// ------------------------------------------------------------------
db.exec(`
CREATE TABLE IF NOT EXISTS security_state (
  kingdom_id INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE,
  crime_rate REAL NOT NULL DEFAULT 20, patrol_boost_until INTEGER NOT NULL DEFAULT 0,
  cases_opened INTEGER NOT NULL DEFAULT 0, cases_solved INTEGER NOT NULL DEFAULT 0, cases_unsolved INTEGER NOT NULL DEFAULT 0,
  operations_run INTEGER NOT NULL DEFAULT 0, orgs_dismantled INTEGER NOT NULL DEFAULT 0, escapes INTEGER NOT NULL DEFAULT 0,
  riots INTEGER NOT NULL DEFAULT 0, corruption_investigations INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS security_personnel (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  character_id INTEGER, name TEXT NOT NULL, age INTEGER NOT NULL, sex TEXT NOT NULL, role TEXT NOT NULL,
  skill INTEGER NOT NULL, experience INTEGER NOT NULL DEFAULT 0, loyalty INTEGER NOT NULL DEFAULT 60,
  status TEXT NOT NULL DEFAULT 'ativo', cases_closed INTEGER NOT NULL DEFAULT 0, joined_day INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS criminal_cases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  crime_key TEXT NOT NULL, day_opened INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'aberto',
  detective_id INTEGER, progress REAL NOT NULL DEFAULT 0, org_id INTEGER, day_closed INTEGER, outcome TEXT
);
CREATE TABLE IF NOT EXISTS convicts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  name TEXT NOT NULL, crime_key TEXT NOT NULL, sentence_key TEXT NOT NULL, day_start INTEGER NOT NULL,
  days_remaining INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'preso'
);
CREATE TABLE IF NOT EXISTS criminal_orgs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  name TEXT NOT NULL, strength REAL NOT NULL DEFAULT 20, day_formed INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'ativa'
);
CREATE TABLE IF NOT EXISTS wanted_criminals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  name TEXT NOT NULL, crime_key TEXT NOT NULL, reward INTEGER NOT NULL, day_wanted INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'procurado'
);
`);

// ------------------------------------------------------------------
// Etapa 19 — Provas, testemunhas, suspeitos, reabilitacao, seguranca do
// governante, mercado negro de itens roubados, extradicao
// ------------------------------------------------------------------
db.exec(`
CREATE TABLE IF NOT EXISTS case_evidence (
  id INTEGER PRIMARY KEY AUTOINCREMENT, case_id INTEGER NOT NULL, kind TEXT NOT NULL, reliability INTEGER NOT NULL, day INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS case_witnesses (
  id INTEGER PRIMARY KEY AUTOINCREMENT, case_id INTEGER NOT NULL, name TEXT NOT NULL, credibility INTEGER NOT NULL, lied INTEGER NOT NULL DEFAULT 0, day INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS case_suspects (
  id INTEGER PRIMARY KEY AUTOINCREMENT, case_id INTEGER NOT NULL, name TEXT NOT NULL, is_guilty INTEGER NOT NULL DEFAULT 0,
  alibi_strength INTEGER NOT NULL, interrogated INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'suspeito'
);
CREATE TABLE IF NOT EXISTS stolen_goods (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  name TEXT NOT NULL, price INTEGER NOT NULL, source_case_id INTEGER, day INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'disponivel'
);
`);
safeAlter(`ALTER TABLE convicts ADD COLUMN recidivist INTEGER NOT NULL DEFAULT 0`);
safeAlter(`ALTER TABLE convicts ADD COLUMN rehab_program TEXT`);
safeAlter(`ALTER TABLE convicts ADD COLUMN rehab_days INTEGER NOT NULL DEFAULT 0`);
safeAlter(`ALTER TABLE convicts ADD COLUMN sentence_total INTEGER NOT NULL DEFAULT 0`);
safeAlter(`ALTER TABLE security_state ADD COLUMN protection_level TEXT NOT NULL DEFAULT 'normal'`);
safeAlter(`ALTER TABLE security_state ADD COLUMN assassination_attempts INTEGER NOT NULL DEFAULT 0`);
safeAlter(`ALTER TABLE security_state ADD COLUMN kidnap_attempts INTEGER NOT NULL DEFAULT 0`);
safeAlter(`ALTER TABLE security_state ADD COLUMN interrogations INTEGER NOT NULL DEFAULT 0`);
safeAlter(`ALTER TABLE security_state ADD COLUMN extraditions INTEGER NOT NULL DEFAULT 0`);
safeAlter(`ALTER TABLE security_state ADD COLUMN stolen_recovered INTEGER NOT NULL DEFAULT 0`);
safeAlter(`ALTER TABLE wanted_criminals ADD COLUMN fled_to_ai_kingdom_id INTEGER`);

// ------------------------------------------------------------------
// Etapa 20 — Eventos com prazo/cadeia, evolucao em massa, painel de armazem
// ------------------------------------------------------------------
safeAlter(`ALTER TABLE kingdom_events ADD COLUMN deadline_day INTEGER`);
safeAlter(`ALTER TABLE kingdoms ADD COLUMN bulk_upgrades_count INTEGER NOT NULL DEFAULT 0`);
db.exec(`
CREATE TABLE IF NOT EXISTS scheduled_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  event_key TEXT NOT NULL, spawn_day INTEGER NOT NULL
);
`);

// ------------------------------------------------------------------
// Etapa 21 — Magia: magos, feiticos, artefatos, criaturas, portais, guilda
// ------------------------------------------------------------------
db.exec(`
CREATE TABLE IF NOT EXISTS magic_state (
  kingdom_id INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE,
  arcane_development REAL NOT NULL DEFAULT 0, guild_name TEXT, guild_founded_day INTEGER,
  spells_cast INTEGER NOT NULL DEFAULT 0, artifacts_found INTEGER NOT NULL DEFAULT 0,
  creatures_summoned INTEGER NOT NULL DEFAULT 0, portals_opened INTEGER NOT NULL DEFAULT 0, rituals_failed INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS mages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  character_id INTEGER, name TEXT NOT NULL, age INTEGER NOT NULL, sex TEXT NOT NULL, school TEXT NOT NULL,
  power INTEGER NOT NULL, control INTEGER NOT NULL, experience INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ativo', joined_day INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS magic_artifacts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  name TEXT NOT NULL, school TEXT NOT NULL, rarity TEXT NOT NULL, power INTEGER NOT NULL, day INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'guardado'
);
CREATE TABLE IF NOT EXISTS magic_creatures (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  creature_key TEXT NOT NULL, name TEXT NOT NULL, day INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'domesticada'
);
`);

// ------------------------------------------------------------------
// Etapa 22 — Magia em batalha, dimensoes persistentes, investigador
// magico dedicado, magia visivel nos reinos de IA
// ------------------------------------------------------------------
safeAlter(`ALTER TABLE armies ADD COLUMN mage_id INTEGER`);
safeAlter(`ALTER TABLE ai_kingdoms ADD COLUMN magic_school TEXT`);
safeAlter(`ALTER TABLE ai_kingdoms ADD COLUMN magic_level INTEGER NOT NULL DEFAULT 0`);
db.exec(`
CREATE TABLE IF NOT EXISTS dimensions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  name TEXT NOT NULL, danger INTEGER NOT NULL, discovered_day INTEGER NOT NULL, explorations INTEGER NOT NULL DEFAULT 0
);
`);

// ------------------------------------------------------------------
// Etapa 23 — Sancoes, casamento diplomatico, ajuda internacional,
// espionagem diplomatica, disputas de fronteira
// ------------------------------------------------------------------
db.exec(`
CREATE TABLE IF NOT EXISTS diplomacy_sanctions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  ai_kingdom_id INTEGER NOT NULL, type TEXT NOT NULL, imposed_by TEXT NOT NULL,
  day INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'ativa'
);
CREATE TABLE IF NOT EXISTS diplomacy_marriages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  ai_kingdom_id INTEGER NOT NULL, day INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS diplomacy_aid_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  ai_kingdom_id INTEGER NOT NULL, direction TEXT NOT NULL, aid_type TEXT NOT NULL, amount INTEGER NOT NULL, day INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS border_disputes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  ai_kingdom_id INTEGER NOT NULL, territory_id INTEGER NOT NULL, day INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pendente'
);
`);
safeAlter(`ALTER TABLE diplomacy_state ADD COLUMN reputation REAL NOT NULL DEFAULT 50`);
safeAlter(`ALTER TABLE diplomacy_state ADD COLUMN marriages_made INTEGER NOT NULL DEFAULT 0`);
safeAlter(`ALTER TABLE diplomacy_state ADD COLUMN sanctions_imposed INTEGER NOT NULL DEFAULT 0`);
safeAlter(`ALTER TABLE diplomacy_state ADD COLUMN aid_sent INTEGER NOT NULL DEFAULT 0`);
safeAlter(`ALTER TABLE diplomacy_state ADD COLUMN aid_received INTEGER NOT NULL DEFAULT 0`);
safeAlter(`ALTER TABLE diplomacy_state ADD COLUMN disputes_resolved INTEGER NOT NULL DEFAULT 0`);

// ------------------------------------------------------------------
// Etapa 24 — Organizacoes internacionais votaveis, refugiados,
// diplomacia municipal
// ------------------------------------------------------------------
db.exec(`
CREATE TABLE IF NOT EXISTS org_memberships (
  kingdom_id INTEGER NOT NULL, org_key TEXT NOT NULL, joined_day INTEGER NOT NULL,
  PRIMARY KEY (kingdom_id, org_key)
);
CREATE TABLE IF NOT EXISTS org_resolutions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  org_key TEXT NOT NULL, template_key TEXT NOT NULL, target_ai_id INTEGER,
  day INTEGER NOT NULL, deadline_day INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'votando',
  yes_weight REAL NOT NULL DEFAULT 0, no_weight REAL NOT NULL DEFAULT 0, player_vote TEXT
);
CREATE TABLE IF NOT EXISTS refugee_waves (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  origin_ai_id INTEGER NOT NULL, size INTEGER NOT NULL, day INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pendente'
);
CREATE TABLE IF NOT EXISTS settlement_pacts (
  settlement_id INTEGER PRIMARY KEY, ai_kingdom_id INTEGER NOT NULL, day INTEGER NOT NULL
);
`);
safeAlter(`ALTER TABLE diplomacy_state ADD COLUMN refugees_accepted INTEGER NOT NULL DEFAULT 0`);
safeAlter(`ALTER TABLE diplomacy_state ADD COLUMN refugees_rejected INTEGER NOT NULL DEFAULT 0`);
safeAlter(`ALTER TABLE diplomacy_state ADD COLUMN resolutions_proposed INTEGER NOT NULL DEFAULT 0`);
safeAlter(`ALTER TABLE diplomacy_state ADD COLUMN resolutions_passed INTEGER NOT NULL DEFAULT 0`);
safeAlter(`ALTER TABLE diplomacy_state ADD COLUMN city_pacts_signed INTEGER NOT NULL DEFAULT 0`);

// ------------------------------------------------------------------
// Etapa 25 — Dinastias: familias, genealogia, nobreza, heranca, sucessao
// (estende dynasty_members da Etapa 9 em vez de substitui-la)
// ------------------------------------------------------------------
db.exec(`
CREATE TABLE IF NOT EXISTS families (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  name TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'comum', symbol TEXT NOT NULL DEFAULT '🛡️',
  prestige REAL NOT NULL DEFAULT 20, wealth INTEGER NOT NULL DEFAULT 100, loyalty REAL NOT NULL DEFAULT 55,
  title_level INTEGER NOT NULL DEFAULT 0, is_royal INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'ativa',
  founded_day INTEGER NOT NULL DEFAULT 0, origin TEXT, head_id INTEGER
);
CREATE TABLE IF NOT EXISTS dynasty_state (
  kingdom_id INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE,
  births INTEGER NOT NULL DEFAULT 0, deaths INTEGER NOT NULL DEFAULT 0, marriages INTEGER NOT NULL DEFAULT 0,
  foreign_marriages INTEGER NOT NULL DEFAULT 0, titles_granted INTEGER NOT NULL DEFAULT 0, houses_created INTEGER NOT NULL DEFAULT 0,
  scandals INTEGER NOT NULL DEFAULT 0, adoptions INTEGER NOT NULL DEFAULT 0, disputes_resolved INTEGER NOT NULL DEFAULT 0,
  noble_revolts INTEGER NOT NULL DEFAULT 0, extinctions INTEGER NOT NULL DEFAULT 0, ascensions INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS dynasty_decisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, member_id INTEGER, day INTEGER NOT NULL, deadline_day INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pendente', outcome TEXT
);
CREATE TABLE IF NOT EXISTS wills (
  member_id INTEGER PRIMARY KEY, kingdom_id INTEGER NOT NULL, heir_id INTEGER, note TEXT
);
CREATE TABLE IF NOT EXISTS ai_rulers (
  ai_kingdom_id INTEGER PRIMARY KEY, name TEXT NOT NULL, dynasty TEXT NOT NULL, base_age INTEGER NOT NULL, since_day INTEGER NOT NULL,
  personality TEXT NOT NULL, heirs INTEGER NOT NULL DEFAULT 1, generation INTEGER NOT NULL DEFAULT 1
);
`);
for (const col of [
  'family_id INTEGER', 'father_id INTEGER', 'mother_id INTEGER', 'spouse_id INTEGER', 'birth_day INTEGER', 'death_day INTEGER', 'death_cause TEXT',
  "personality TEXT", "education TEXT", "title TEXT", "stats_json TEXT", "health INTEGER NOT NULL DEFAULT 80", "disease TEXT",
  "legit INTEGER NOT NULL DEFAULT 1", "designated INTEGER NOT NULL DEFAULT 0", "adopted INTEGER NOT NULL DEFAULT 0", "foreign_ai_id INTEGER", "pretender INTEGER NOT NULL DEFAULT 0",
]) safeAlter('ALTER TABLE dynasty_members ADD COLUMN ' + col);

// ------------------------------------------------------------------
// Etapa 26 — Religioes multiplas, doutrinas, ordens, cismas, cultos,
// milagres, reliquias, textos sagrados, tesouro religioso
// ------------------------------------------------------------------
db.exec(`
CREATE TABLE IF NOT EXISTS religions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  catalog_key TEXT, name TEXT NOT NULL, symbol TEXT NOT NULL DEFAULT '⛪', color TEXT NOT NULL DEFAULT '#8a6a2f',
  type TEXT NOT NULL DEFAULT 'popular', deity_name TEXT, deity_title TEXT, deity_domain TEXT,
  doctrines_json TEXT NOT NULL DEFAULT '{}', hierarchy TEXT NOT NULL DEFAULT 'simples', origin TEXT, founder TEXT,
  parent_id INTEGER, founded_day INTEGER NOT NULL DEFAULT 0, share REAL NOT NULL DEFAULT 0, fervor REAL NOT NULL DEFAULT 50,
  prestige REAL NOT NULL DEFAULT 10, wealth REAL NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'ativa',
  is_state INTEGER NOT NULL DEFAULT 0, custom INTEGER NOT NULL DEFAULT 0, converts INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS religion_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  religion_id INTEGER NOT NULL, order_key TEXT NOT NULL, members INTEGER NOT NULL DEFAULT 12, wealth REAL NOT NULL DEFAULT 0,
  influence REAL NOT NULL DEFAULT 5, leader TEXT, founded_day INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'ativa'
);
CREATE TABLE IF NOT EXISTS holy_relics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  religion_id INTEGER, name TEXT NOT NULL, kind TEXT NOT NULL, rarity TEXT NOT NULL, authentic INTEGER NOT NULL DEFAULT 1,
  verified INTEGER NOT NULL DEFAULT 0, power REAL NOT NULL DEFAULT 1, origin TEXT, status TEXT NOT NULL DEFAULT 'guardada', day INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS sacred_texts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  religion_id INTEGER, title TEXT NOT NULL, kind TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'preservado', day INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS secret_cults (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  name TEXT NOT NULL, origin_religion_id INTEGER, goal TEXT, members INTEGER NOT NULL DEFAULT 8, secrecy REAL NOT NULL DEFAULT 80,
  status TEXT NOT NULL DEFAULT 'oculto', day INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS religion_decisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, ref_id INTEGER, day INTEGER NOT NULL, deadline_day INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pendente', outcome TEXT
);
CREATE TABLE IF NOT EXISTS religion_state (
  kingdom_id INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE,
  tithe_pct INTEGER NOT NULL DEFAULT 0, subsidy INTEGER NOT NULL DEFAULT 0, tension REAL NOT NULL DEFAULT 0,
  miracles_ok INTEGER NOT NULL DEFAULT 0, miracles_fail INTEGER NOT NULL DEFAULT 0, conversions INTEGER NOT NULL DEFAULT 0, schisms INTEGER NOT NULL DEFAULT 0,
  relics_found INTEGER NOT NULL DEFAULT 0, texts_written INTEGER NOT NULL DEFAULT 0, cults_found INTEGER NOT NULL DEFAULT 0, conflicts_resolved INTEGER NOT NULL DEFAULT 0,
  treasury_in REAL NOT NULL DEFAULT 0, treasury_out REAL NOT NULL DEFAULT 0, tithe_collected REAL NOT NULL DEFAULT 0, ancients_found INTEGER NOT NULL DEFAULT 0,
  festival_bonus_until INTEGER NOT NULL DEFAULT 0
);
`);
safeAlter(`ALTER TABLE ai_kingdoms ADD COLUMN faith_key TEXT`);
safeAlter(`ALTER TABLE ai_kingdoms ADD COLUMN faith_fervor INTEGER NOT NULL DEFAULT 50`);

// ------------------------------------------------------------------
// Etapa 27 — Infraestrutura: estradas, pontes, tuneis, ferrovias, portos,
// navios, instalacoes logisticas, comboios internos
// ------------------------------------------------------------------
db.exec(`
CREATE TABLE IF NOT EXISTS infra_state (
  kingdom_id INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE,
  maint_level INTEGER NOT NULL DEFAULT 1, toll_pct INTEGER NOT NULL DEFAULT 5, port_tax_pct INTEGER NOT NULL DEFAULT 5, border_tax_pct INTEGER NOT NULL DEFAULT 5,
  rev INTEGER NOT NULL DEFAULT 1, network_version INTEGER NOT NULL DEFAULT 1,
  tiles_built INTEGER NOT NULL DEFAULT 0, projects_done INTEGER NOT NULL DEFAULT 0, bridges_built INTEGER NOT NULL DEFAULT 0, tunnels_built INTEGER NOT NULL DEFAULT 0,
  repairs_ok INTEGER NOT NULL DEFAULT 0, repairs_failed INTEGER NOT NULL DEFAULT 0, disasters INTEGER NOT NULL DEFAULT 0, sabotages INTEGER NOT NULL DEFAULT 0,
  shipments_done INTEGER NOT NULL DEFAULT 0, shipments_lost INTEGER NOT NULL DEFAULT 0, missions_ok INTEGER NOT NULL DEFAULT 0, missions_fail INTEGER NOT NULL DEFAULT 0,
  ships_lost INTEGER NOT NULL DEFAULT 0, income_total REAL NOT NULL DEFAULT 0, maint_spent REAL NOT NULL DEFAULT 0, rail_starved INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS road_segments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  territory_id INTEGER NOT NULL, row INTEGER NOT NULL, col INTEGER NOT NULL,
  road_type TEXT NOT NULL, structure TEXT, condition REAL NOT NULL DEFAULT 100, route_id INTEGER, built_day INTEGER NOT NULL DEFAULT 0,
  UNIQUE(kingdom_id, territory_id)
);
CREATE INDEX IF NOT EXISTS idx_road_kingdom ON road_segments(kingdom_id);
CREATE TABLE IF NOT EXISTS infra_projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  name TEXT NOT NULL, road_type TEXT NOT NULL, from_node INTEGER, to_node INTEGER, tiles_json TEXT NOT NULL, cost_json TEXT NOT NULL,
  days_total INTEGER NOT NULL, days_left INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'em_obra', start_day INTEGER NOT NULL DEFAULT 0, length INTEGER NOT NULL DEFAULT 0, bridges INTEGER NOT NULL DEFAULT 0, tunnels INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS ports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  settlement_id INTEGER NOT NULL, level INTEGER NOT NULL DEFAULT 1, target_level INTEGER NOT NULL DEFAULT 1, specialty TEXT NOT NULL DEFAULT 'nenhuma',
  condition REAL NOT NULL DEFAULT 100, status TEXT NOT NULL DEFAULT 'em_obra', days_left INTEGER NOT NULL DEFAULT 0, built_day INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS ships (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  port_id INTEGER NOT NULL, type TEXT NOT NULL, name TEXT NOT NULL, condition REAL NOT NULL DEFAULT 100, status TEXT NOT NULL DEFAULT 'porto',
  mission TEXT, mission_end INTEGER, built_day INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS facilities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  settlement_id INTEGER NOT NULL, kind TEXT NOT NULL, level INTEGER NOT NULL DEFAULT 1, target_level INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'em_obra', days_left INTEGER NOT NULL DEFAULT 0, built_day INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS shipments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  settlement_id INTEGER NOT NULL, direction TEXT NOT NULL, resource TEXT NOT NULL, quantity INTEGER NOT NULL, vehicles INTEGER NOT NULL DEFAULT 1, guards INTEGER NOT NULL DEFAULT 0,
  day_start INTEGER NOT NULL, travel_days INTEGER NOT NULL, elapsed INTEGER NOT NULL DEFAULT 0, loss_pct REAL NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'em_curso',
  security REAL NOT NULL DEFAULT 50, log_json TEXT NOT NULL DEFAULT '[]', result_text TEXT
);
`);
safeAlter(`ALTER TABLE ai_kingdoms ADD COLUMN infra_level REAL`);
safeAlter(`ALTER TABLE ai_kingdoms ADD COLUMN infra_strategy TEXT`);

// ------------------------------------------------------------------
// Etapa 28 — Rios e canais, transporte aereo e urbano, disputas e
// logistica de guerra, empresas e contraespionagem de infraestrutura
// ------------------------------------------------------------------
safeAlter(`ALTER TABLE territories ADD COLUMN river INTEGER NOT NULL DEFAULT 0`);
safeAlter(`ALTER TABLE ports ADD COLUMN kind TEXT NOT NULL DEFAULT 'mar'`);
for (const col of ['counter_level INTEGER NOT NULL DEFAULT 0', 'blockades_done INTEGER NOT NULL DEFAULT 0', 'spies_caught INTEGER NOT NULL DEFAULT 0', 'spy_hits INTEGER NOT NULL DEFAULT 0',
  'supply_convoys_done INTEGER NOT NULL DEFAULT 0', 'disputes_won INTEGER NOT NULL DEFAULT 0', 'air_missions_ok INTEGER NOT NULL DEFAULT 0', 'aircraft_lost INTEGER NOT NULL DEFAULT 0', 'company_profit REAL NOT NULL DEFAULT 0'])
  safeAlter('ALTER TABLE infra_state ADD COLUMN ' + col);
db.exec(`
CREATE TABLE IF NOT EXISTS canal_segments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  territory_id INTEGER NOT NULL, row INTEGER NOT NULL, col INTEGER NOT NULL, condition REAL NOT NULL DEFAULT 100, route_id INTEGER, built_day INTEGER NOT NULL DEFAULT 0,
  UNIQUE(kingdom_id, territory_id)
);
CREATE TABLE IF NOT EXISTS aircraft (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  facility_id INTEGER NOT NULL, type TEXT NOT NULL, name TEXT NOT NULL, condition REAL NOT NULL DEFAULT 100, status TEXT NOT NULL DEFAULT 'base',
  mission TEXT, mission_end INTEGER, built_day INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS transport_companies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, name TEXT NOT NULL, capital REAL NOT NULL, vehicles INTEGER NOT NULL DEFAULT 1, status TEXT NOT NULL DEFAULT 'ativa',
  profit_total REAL NOT NULL DEFAULT 0, losing_streak INTEGER NOT NULL DEFAULT 0, contracts INTEGER NOT NULL DEFAULT 0, founded_day INTEGER NOT NULL DEFAULT 0, last_profit REAL NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS route_disputes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  ai_kingdom_id INTEGER NOT NULL, kind TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pendente', toll_pct INTEGER NOT NULL DEFAULT 0,
  day INTEGER NOT NULL, deadline_day INTEGER NOT NULL, until_day INTEGER, outcome TEXT
);
CREATE TABLE IF NOT EXISTS supply_convoys (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  army_id INTEGER NOT NULL, vehicles INTEGER NOT NULL, guards INTEGER NOT NULL DEFAULT 0, supply_points REAL NOT NULL,
  day_start INTEGER NOT NULL, travel_days INTEGER NOT NULL, elapsed INTEGER NOT NULL DEFAULT 0, loss_pct REAL NOT NULL DEFAULT 0, security REAL NOT NULL DEFAULT 50,
  status TEXT NOT NULL DEFAULT 'em_curso', log_json TEXT NOT NULL DEFAULT '[]'
);
CREATE TABLE IF NOT EXISTS infra_intel (
  kingdom_id INTEGER NOT NULL, ai_kingdom_id INTEGER NOT NULL, until_day INTEGER NOT NULL, PRIMARY KEY (kingdom_id, ai_kingdom_id)
);
`);

// ------------------------------------------------------------------
// Etapa 29 — Vida dos personagens (familia, tracos, vinculos) e
// cidades (estado, politicas, eventos e decisoes)
// ------------------------------------------------------------------
db.exec(`
CREATE TABLE IF NOT EXISTS character_life (
  character_id INTEGER PRIMARY KEY REFERENCES characters(id) ON DELETE CASCADE,
  traits_json TEXT NOT NULL DEFAULT '[]', backstory TEXT NOT NULL DEFAULT '', hobby TEXT, fear TEXT, ambition TEXT, motto TEXT, secret TEXT, secret_known INTEGER NOT NULL DEFAULT 0,
  marital TEXT NOT NULL DEFAULT 'solteiro', health INTEGER NOT NULL DEFAULT 80, mood INTEGER NOT NULL DEFAULT 60, residence_id INTEGER,
  birth_offset INTEGER NOT NULL DEFAULT 0, last_event_day INTEGER NOT NULL DEFAULT 0, talked_day INTEGER NOT NULL DEFAULT -999
);
CREATE TABLE IF NOT EXISTS character_relatives (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  character_id INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  relation TEXT NOT NULL, name TEXT NOT NULL, sex TEXT NOT NULL DEFAULT 'M', age INTEGER NOT NULL DEFAULT 30,
  status TEXT NOT NULL DEFAULT 'vivo', occupation TEXT, note TEXT, born_day INTEGER, died_day INTEGER
);
CREATE INDEX IF NOT EXISTS idx_char_rel ON character_relatives(character_id);
CREATE TABLE IF NOT EXISTS character_bonds (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  a_id INTEGER NOT NULL, b_id INTEGER NOT NULL, kind TEXT NOT NULL, strength INTEGER NOT NULL DEFAULT 50, since_day INTEGER NOT NULL DEFAULT 0,
  UNIQUE(a_id, b_id)
);
CREATE TABLE IF NOT EXISTS city_state (
  settlement_id INTEGER PRIMARY KEY REFERENCES settlements(id) ON DELETE CASCADE,
  happiness REAL NOT NULL DEFAULT 65, stability REAL NOT NULL DEFAULT 70, security REAL NOT NULL DEFAULT 50, health REAL NOT NULL DEFAULT 60, prosperity REAL NOT NULL DEFAULT 40,
  tax_rate INTEGER NOT NULL DEFAULT 10, tribute_pct INTEGER NOT NULL DEFAULT 0, ration INTEGER NOT NULL DEFAULT 1, stance TEXT NOT NULL DEFAULT 'normal',
  governor_id INTEGER, level INTEGER NOT NULL DEFAULT 1, festival_until INTEGER NOT NULL DEFAULT 0,
  immigrants INTEGER NOT NULL DEFAULT 0, emigrants INTEGER NOT NULL DEFAULT 0, tax_collected REAL NOT NULL DEFAULT 0, tribute_paid REAL NOT NULL DEFAULT 0,
  net_json TEXT NOT NULL DEFAULT '{}', last_pop INTEGER NOT NULL DEFAULT 0, last_event_day INTEGER NOT NULL DEFAULT 0, days_alive INTEGER NOT NULL DEFAULT 0, auto_workers INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS city_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  settlement_id INTEGER NOT NULL REFERENCES settlements(id) ON DELETE CASCADE,
  day INTEGER NOT NULL, icon TEXT NOT NULL DEFAULT '📜', title TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_city_log ON city_log(settlement_id);
CREATE TABLE IF NOT EXISTS city_decisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  settlement_id INTEGER NOT NULL REFERENCES settlements(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, day INTEGER NOT NULL, deadline_day INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pendente', outcome TEXT
);
`);

// ------------------------------------------------------------------
// Etapa 30 — sucessao de personagens, segredos com consequencias,
// politica da capital, lotes urbanos e comercio entre cidades
// ------------------------------------------------------------------
for (const col of ['secret_key TEXT', "secret_state TEXT NOT NULL DEFAULT 'oculto'", 'secret_outcome TEXT', 'heir_id INTEGER', 'died_day INTEGER', 'death_cause TEXT', 'predecessor_id INTEGER', 'secret_partner_id INTEGER', 'secret_ai_id INTEGER'])
  safeAlter('ALTER TABLE character_life ADD COLUMN ' + col);
db.exec(`
CREATE TABLE IF NOT EXISTS character_vacancies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  role TEXT NOT NULL, former_id INTEGER, former_name TEXT, since_day INTEGER NOT NULL, fill_day INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'vaga', city_id INTEGER
);
CREATE TABLE IF NOT EXISTS city_trade_routes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  from_id INTEGER NOT NULL, to_id INTEGER NOT NULL, resource TEXT NOT NULL, qty INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'ativa',
  created_day INTEGER NOT NULL DEFAULT 0, total_qty REAL NOT NULL DEFAULT 0, total_gold REAL NOT NULL DEFAULT 0, last_result TEXT, last_loss REAL NOT NULL DEFAULT 0
);
`);

// ------------------------------------------------------------------
// Etapa 32 — conspiracoes (redes), agentes estrangeiros nomeados
// ------------------------------------------------------------------
safeAlter(`ALTER TABLE character_life ADD COLUMN secret_agent_id INTEGER`);
db.exec(`
CREATE TABLE IF NOT EXISTS foreign_agents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  ai_kingdom_id INTEGER NOT NULL, name TEXT NOT NULL, role TEXT NOT NULL, sex TEXT NOT NULL DEFAULT 'M', status TEXT NOT NULL DEFAULT 'ativo', since_day INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS conspiracies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  name TEXT NOT NULL, goal TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'oculta', leader_id INTEGER, ai_kingdom_id INTEGER, agent_id INTEGER,
  strength REAL NOT NULL DEFAULT 30, progress REAL NOT NULL DEFAULT 5, created_day INTEGER NOT NULL DEFAULT 0, revealed INTEGER NOT NULL DEFAULT 0, rumored INTEGER NOT NULL DEFAULT 0, outcome TEXT
);
CREATE TABLE IF NOT EXISTS conspiracy_members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  conspiracy_id INTEGER NOT NULL REFERENCES conspiracies(id) ON DELETE CASCADE,
  character_id INTEGER NOT NULL, role TEXT NOT NULL DEFAULT 'membro', known INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1,
  UNIQUE(conspiracy_id, character_id)
);
`);

// ------------------------------------------------------------------
// Etapa 33 — varias conspiracoes com varios objetivos, redes de espioes
// ------------------------------------------------------------------
safeAlter(`ALTER TABLE conspiracies ADD COLUMN goals_json TEXT`);
safeAlter(`ALTER TABLE conspiracies ADD COLUMN infiltrated INTEGER NOT NULL DEFAULT 0`);
safeAlter(`ALTER TABLE foreign_agents ADD COLUMN network_id INTEGER`);
safeAlter(`ALTER TABLE foreign_agents ADD COLUMN rank TEXT NOT NULL DEFAULT 'agente'`);
safeAlter(`ALTER TABLE foreign_agents ADD COLUMN known INTEGER NOT NULL DEFAULT 0`);
db.exec(`
CREATE TABLE IF NOT EXISTS spy_networks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  ai_kingdom_id INTEGER NOT NULL, strength REAL NOT NULL DEFAULT 40, status TEXT NOT NULL DEFAULT 'ativa', created_day INTEGER NOT NULL DEFAULT 0, last_event TEXT
);
`);

// ------------------------------------------------------------------
// Etapa 34 — campanha: eras, crises, vitoria e derrota
// ------------------------------------------------------------------
db.exec(`
CREATE TABLE IF NOT EXISTS campaign_state (
  kingdom_id INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE,
  difficulty TEXT NOT NULL DEFAULT 'normal', era INTEGER NOT NULL DEFAULT 1, era_start_day INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ativa', end_type TEXT, end_day INTEGER, end_score INTEGER, epilogue TEXT, free_mode INTEGER NOT NULL DEFAULT 0,
  peak_pop INTEGER NOT NULL DEFAULT 0, prestige INTEGER NOT NULL DEFAULT 0, milestones_json TEXT NOT NULL DEFAULT '[]', hold_json TEXT NOT NULL DEFAULT '{}',
  crisis_next_day INTEGER NOT NULL DEFAULT 1100, created_day INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS campaign_crises (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, sev INTEGER NOT NULL DEFAULT 1, status TEXT NOT NULL DEFAULT 'aviso',
  start_day INTEGER NOT NULL, active_day INTEGER NOT NULL, end_day INTEGER, dur INTEGER NOT NULL DEFAULT 40,
  prep_done INTEGER NOT NULL DEFAULT 0, resp_done INTEGER NOT NULL DEFAULT 0, outcome TEXT
);
CREATE INDEX IF NOT EXISTS idx_camp_crises ON campaign_crises(kingdom_id, status);
CREATE TABLE IF NOT EXISTS campaign_projects (
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, project_key TEXT NOT NULL, built_day INTEGER NOT NULL, PRIMARY KEY (kingdom_id, project_key)
);
CREATE TABLE IF NOT EXISTS campaign_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  day INTEGER NOT NULL, icon TEXT NOT NULL DEFAULT '📜', title TEXT NOT NULL
);
`);

// ------------------------------------------------------------------
// Desempenho (Etapa 34): reaproveita comandos SQL ja compilados. O perfil de CPU mostrou que
// ~22% do tempo de um reino grande era so recompilar os mesmos SELECT/UPDATE a cada chamada.
// ------------------------------------------------------------------
const _prepare = db.prepare.bind(db); const _stmtCache = new Map();
// versao da tabela de construcoes: sobe a cada escrita nela (permite memorizar leituras caras com seguranca)
const WRITES_BUILDINGS = /^\s*(INSERT\s+(OR\s+\w+\s+)?INTO|UPDATE|DELETE\s+FROM|REPLACE\s+INTO)\s+buildings\b/i;
db.buildingsVersion = 0;
db.prepare = (sql) => {
  let st = _stmtCache.get(sql);
  if (!st) {
    st = _prepare(sql);
    if (WRITES_BUILDINGS.test(sql)) {
      const raw = st;
      st = new Proxy(raw, { get(t, k) { const v = t[k]; if (typeof v !== 'function') return v; return (...a) => { const r = v.apply(t, a); if (k === 'run' || k === 'get' || k === 'all' || k === 'iterate') db.buildingsVersion++; return r; }; } });
    }
    if (_stmtCache.size > 4000) _stmtCache.clear();
    _stmtCache.set(sql, st);
  }
  return st;
};

// ------------------------------------------------------------------
// Etapa 35 — Reformulacao do governo: poder, decretos, partidos, regioes, crises politicas
// ------------------------------------------------------------------
db.exec(`
CREATE TABLE IF NOT EXISTS gov_state (
  kingdom_id INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE,
  gov_key TEXT NOT NULL DEFAULT '', capital REAL NOT NULL DEFAULT 50,
  legitimacy REAL NOT NULL DEFAULT 55, centralization REAL NOT NULL DEFAULT 50, liberty REAL NOT NULL DEFAULT 50, participation REAL NOT NULL DEFAULT 50,
  cooldowns_json TEXT NOT NULL DEFAULT '{}', temps_json TEXT NOT NULL DEFAULT '[]',
  opposition INTEGER NOT NULL DEFAULT 0, opposition_until INTEGER NOT NULL DEFAULT 0,
  last_election_day INTEGER NOT NULL DEFAULT 0, ideal_claimed INTEGER NOT NULL DEFAULT 0,
  regime_since_day INTEGER NOT NULL DEFAULT 0, last_crisis_day INTEGER NOT NULL DEFAULT 0, last_confidence_day INTEGER NOT NULL DEFAULT 0,
  extra_json TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS gov_parties (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  arch TEXT NOT NULL, name TEXT NOT NULL, icon TEXT NOT NULL DEFAULT '🏳️', leader TEXT NOT NULL DEFAULT '',
  popularity REAL NOT NULL DEFAULT 20, seats INTEGER NOT NULL DEFAULT 0, is_player INTEGER NOT NULL DEFAULT 0, in_coalition INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS gov_regions (
  settlement_id INTEGER PRIMARY KEY REFERENCES settlements(id) ON DELETE CASCADE,
  kingdom_id INTEGER NOT NULL, autonomy REAL NOT NULL DEFAULT 50, loyalty REAL NOT NULL DEFAULT 60, integration REAL NOT NULL DEFAULT 50, budget_share REAL NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS gov_crises (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, day INTEGER NOT NULL, deadline_day INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pendente', factors_json TEXT NOT NULL DEFAULT '[]', outcome TEXT
);
CREATE TABLE IF NOT EXISTS gov_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  day INTEGER NOT NULL, icon TEXT NOT NULL DEFAULT '🏛️', title TEXT NOT NULL
);
`);

// ------------------------------------------------------------------
// Etapa 36 — Gabinete e orcamento, partidos/campanha/constituicao, faccoes, IA com governos
// ------------------------------------------------------------------
db.exec(`
CREATE TABLE IF NOT EXISTS gov_ministers (
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, ministry_key TEXT NOT NULL,
  character_id INTEGER, party_id INTEGER, name TEXT NOT NULL, competence REAL NOT NULL DEFAULT 55, appointed_day INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (kingdom_id, ministry_key)
);
CREATE TABLE IF NOT EXISTS emergency_log (id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, key TEXT NOT NULL, day INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS emergency_debts (id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, amount REAL NOT NULL, due_day INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'aberta');
CREATE TABLE IF NOT EXISTS audiences (id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, key TEXT NOT NULL, day INTEGER NOT NULL, deadline_day INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pendente', choice TEXT, outcome TEXT);
CREATE TABLE IF NOT EXISTS rumors (id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, day INTEGER NOT NULL, ai_id INTEGER NOT NULL DEFAULT 0, kind TEXT NOT NULL, text TEXT NOT NULL, tier TEXT NOT NULL, batch INTEGER NOT NULL DEFAULT 0, batch_id INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS program_ratio (
  kingdom_id INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE,
  ratio REAL NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS gov_budget (
  kingdom_id INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE,
  rate REAL NOT NULL DEFAULT 0.12, alloc_json TEXT NOT NULL DEFAULT '{}', approved_year INTEGER NOT NULL DEFAULT 0,
  income_ema REAL NOT NULL DEFAULT 60, exec_ema REAL NOT NULL DEFAULT 1, debt REAL NOT NULL DEFAULT 0,
  spent_total REAL NOT NULL DEFAULT 0, last_audit_day INTEGER NOT NULL DEFAULT 0, last_rejected_year INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS gov_factions (
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, faction_key TEXT NOT NULL,
  support REAL NOT NULL DEFAULT 50, wealth REAL NOT NULL DEFAULT 50, mobilization REAL NOT NULL DEFAULT 10,
  demand_json TEXT, last_demand_day INTEGER NOT NULL DEFAULT 0, pressure_until INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (kingdom_id, faction_key)
);
CREATE TABLE IF NOT EXISTS gov_proposals (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, key TEXT NOT NULL, option TEXT NOT NULL, title TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'aberta',
  polls_json TEXT NOT NULL DEFAULT '[]', result_json TEXT, opened_day INTEGER NOT NULL
);
`);
for (const sql of [
  "ALTER TABLE gov_parties ADD COLUMN candidate TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE gov_parties ADD COLUMN charisma REAL NOT NULL DEFAULT 50",
  "ALTER TABLE gov_parties ADD COLUMN scandal INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE gov_parties ADD COLUMN planks_json TEXT NOT NULL DEFAULT '[]'",
  "ALTER TABLE gov_parties ADD COLUMN relation REAL NOT NULL DEFAULT 50",
  "ALTER TABLE gov_parties ADD COLUMN campaign_bonus REAL NOT NULL DEFAULT 0",
  "ALTER TABLE ai_kingdoms ADD COLUMN government TEXT",
]) { try { db.exec(sql); } catch { /* coluna ja existe */ } }

// ------------------------------------------------------------------
// Etapa 37 — Interface (Hoje/busca/animacoes) e profundidade (cadeias, mercado, IA, cidades, batalhas taticas)
// ------------------------------------------------------------------
db.exec(`
CREATE TABLE IF NOT EXISTS world_chains (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  chain_key TEXT NOT NULL, since_day INTEGER NOT NULL, until_day INTEGER NOT NULL, strength REAL NOT NULL DEFAULT 0.5, causes_json TEXT NOT NULL DEFAULT '[]'
);
CREATE TABLE IF NOT EXISTS world_flags (kingdom_id INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE, flags_json TEXT NOT NULL DEFAULT '{}');
CREATE TABLE IF NOT EXISTS market_idx (
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, resource TEXT NOT NULL, idx REAL NOT NULL DEFAULT 1, prev REAL NOT NULL DEFAULT 1, last_trade_id INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (kingdom_id, resource)
);
CREATE TABLE IF NOT EXISTS market_crises (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, resource TEXT, start_day INTEGER NOT NULL, phase_day INTEGER NOT NULL, end_day INTEGER NOT NULL, phase TEXT NOT NULL DEFAULT 'alta', strength REAL NOT NULL DEFAULT 1, status TEXT NOT NULL DEFAULT 'ativa'
);
CREATE TABLE IF NOT EXISTS ai_world (
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, ai_id INTEGER NOT NULL, goal_key TEXT NOT NULL, goal_target INTEGER, progress REAL NOT NULL DEFAULT 0, goal_since INTEGER NOT NULL DEFAULT 0, revealed INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (kingdom_id, ai_id)
);
CREATE TABLE IF NOT EXISTS ai_pacts (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, members_json TEXT NOT NULL, target_player INTEGER NOT NULL DEFAULT 0, target_ai INTEGER, since_day INTEGER NOT NULL, until_day INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'ativo'
);
CREATE TABLE IF NOT EXISTS ai_people (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, ai_id INTEGER NOT NULL,
  role TEXT NOT NULL, name TEXT NOT NULL, age INTEGER NOT NULL DEFAULT 40, traits_json TEXT NOT NULL DEFAULT '[]', opinion REAL NOT NULL DEFAULT 50, loyalty REAL NOT NULL DEFAULT 70, status TEXT NOT NULL DEFAULT 'ativo', bio TEXT NOT NULL DEFAULT '', last_act_day INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS landmarks (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, settlement_id INTEGER,
  lm_key TEXT NOT NULL, name TEXT NOT NULL, built_day INTEGER NOT NULL, fame REAL NOT NULL DEFAULT 0, tier INTEGER NOT NULL DEFAULT 0, history_json TEXT NOT NULL DEFAULT '[]'
);
CREATE TABLE IF NOT EXISTS capital_decisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, decision_key TEXT NOT NULL, option_key TEXT NOT NULL, day INTEGER NOT NULL, outcome TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS tac_settings (kingdom_id INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE, mode TEXT NOT NULL DEFAULT 'auto');
-- Etapa 42: minijogos e festas
CREATE TABLE IF NOT EXISTS mini_runs (event_id INTEGER PRIMARY KEY, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, game TEXT NOT NULL, state_json TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'jogando', score REAL, tier TEXT, created_day INTEGER);
CREATE TABLE IF NOT EXISTS mini_records (kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, game TEXT NOT NULL, plays INTEGER NOT NULL DEFAULT 0, best REAL NOT NULL DEFAULT 0, masters INTEGER NOT NULL DEFAULT 0, last_day INTEGER, PRIMARY KEY (kingdom_id, game));
CREATE TABLE IF NOT EXISTS festival_log (kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, festival TEXT NOT NULL, year INTEGER NOT NULL, mode TEXT, tier TEXT, PRIMARY KEY (kingdom_id, festival, year));
CREATE INDEX IF NOT EXISTS idx_mini_runs_k ON mini_runs(kingdom_id);
-- Etapa 71: vagas extras de construção alugadas com ouro
CREATE TABLE IF NOT EXISTS build_slot_rentals (id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, slots INTEGER NOT NULL, until_day INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_bslots_k ON build_slot_rentals(kingdom_id);
-- Etapa 76: regiões perdidas para uma IA (para poderem ser RESGATADAS por ouro)
CREATE TABLE IF NOT EXISTS lost_territories (id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, territory_id INTEGER NOT NULL, ai_id INTEGER NOT NULL, day INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_lostt_k ON lost_territories(kingdom_id);
-- Etapa 77: trabalhadores tirados por eventos (greve, doença) ficam INDISPONÍVEIS até uma data; sem isto a alocação automática os recontratava no dia seguinte
CREATE TABLE IF NOT EXISTS workers_out (id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, count INTEGER NOT NULL, until_day INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_wout_k ON workers_out(kingdom_id);
-- Etapa 91: PROFUNDIDADE DAS CIDADES (fora a capital): escolhas a cada nível, defesa
CREATE TABLE IF NOT EXISTS city_choices (id INTEGER PRIMARY KEY AUTOINCREMENT, settlement_id INTEGER NOT NULL REFERENCES settlements(id) ON DELETE CASCADE, level INTEGER NOT NULL, kind TEXT NOT NULL, options_json TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pendente', chosen TEXT, day INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_cchoice_s ON city_choices(settlement_id);
-- Etapa 97: ADMINISTRADOR (testes): registro de tudo o que o admin faz e os "modos" ligados por reino
CREATE TABLE IF NOT EXISTS admin_log (id INTEGER PRIMARY KEY AUTOINCREMENT, admin_id INTEGER NOT NULL, kingdom_id INTEGER, action TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')));
-- Etapa 101: escada de protestos das cidades (protesto, greve, tumulto, revolta)
CREATE TABLE IF NOT EXISTS vassal_rulers (settlement_id INTEGER PRIMARY KEY, name TEXT NOT NULL, age INTEGER NOT NULL DEFAULT 40, traits_json TEXT NOT NULL DEFAULT '[]', loyalty REAL NOT NULL DEFAULT 60, since_day INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'ativo', last_action TEXT NOT NULL DEFAULT '', last_action_day INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS vassal_levies (id INTEGER PRIMARY KEY AUTOINCREMENT, settlement_id INTEGER NOT NULL, kingdom_id INTEGER NOT NULL, quantity INTEGER NOT NULL, start_day INTEGER NOT NULL, until_day INTEGER NOT NULL, returned INTEGER NOT NULL DEFAULT 0, survivors INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS idx_notif_k_day ON notifications(kingdom_id, day);
CREATE TABLE IF NOT EXISTS vassal_candidates (settlement_id INTEGER NOT NULL, idx INTEGER NOT NULL, name TEXT NOT NULL, age INTEGER NOT NULL, traits_json TEXT NOT NULL DEFAULT '[]', day INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (settlement_id, idx));
CREATE TABLE IF NOT EXISTS ai_vassal (kingdom_id INTEGER NOT NULL, ai_id INTEGER NOT NULL, autonomy INTEGER NOT NULL DEFAULT 50, loyalty REAL NOT NULL DEFAULT 60, since_day INTEGER NOT NULL DEFAULT 0, autonomy_day INTEGER NOT NULL DEFAULT -9999, last_action TEXT NOT NULL DEFAULT '', last_action_day INTEGER NOT NULL DEFAULT 0, request_kind TEXT NOT NULL DEFAULT '', request_day INTEGER NOT NULL DEFAULT 0, request_until INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (kingdom_id, ai_id));
CREATE TABLE IF NOT EXISTS city_protests (id INTEGER PRIMARY KEY AUTOINCREMENT, settlement_id INTEGER NOT NULL, stage INTEGER NOT NULL DEFAULT 1, cause TEXT NOT NULL DEFAULT '', demand TEXT NOT NULL DEFAULT 'atencao', start_day INTEGER NOT NULL DEFAULT 0, stage_day INTEGER NOT NULL DEFAULT 0, review_day INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'ativo', outcome TEXT NOT NULL DEFAULT '', result_day INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS idx_city_protests_s ON city_protests(settlement_id, status);
-- Etapa 102: a MENTE dos reinos de IA (estado interno por mundo de jogador) e a crônica do mundo
CREATE TABLE IF NOT EXISTS ai_state (kingdom_id INTEGER NOT NULL, ai_id INTEGER NOT NULL, unrest REAL NOT NULL DEFAULT 20, wealth REAL NOT NULL DEFAULT 50, military REAL NOT NULL DEFAULT 40, legitimacy REAL NOT NULL DEFAULT 60, stage INTEGER NOT NULL DEFAULT 0, revolts INTEGER NOT NULL DEFAULT 0, last_think INTEGER NOT NULL DEFAULT 0, last_action TEXT NOT NULL DEFAULT '', last_action_day INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (kingdom_id, ai_id));
CREATE TABLE IF NOT EXISTS ai_chronicle (id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL, ai_id INTEGER NOT NULL, day INTEGER NOT NULL, kind TEXT NOT NULL, text TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_ai_chronicle_k ON ai_chronicle(kingdom_id, id);
CREATE TABLE IF NOT EXISTS admin_flags (kingdom_id INTEGER NOT NULL, flag TEXT NOT NULL, value INTEGER NOT NULL DEFAULT 1, PRIMARY KEY (kingdom_id, flag));
CREATE TABLE IF NOT EXISTS city_defense (settlement_id INTEGER PRIMARY KEY REFERENCES settlements(id) ON DELETE CASCADE, garrison INTEGER NOT NULL DEFAULT 0, walls INTEGER NOT NULL DEFAULT 0, last_raid_day INTEGER NOT NULL DEFAULT 0, repelled INTEGER NOT NULL DEFAULT 0, suffered INTEGER NOT NULL DEFAULT 0);
-- Etapa 59: rivais memoráveis (memórias do que o jogador fez e cartas dos governantes de IA)
CREATE TABLE IF NOT EXISTS ai_memories (id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, ai_id INTEGER NOT NULL, kind TEXT NOT NULL, day INTEGER NOT NULL, weight REAL NOT NULL, detail TEXT NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS idx_ai_mem ON ai_memories(kingdom_id, ai_id);
CREATE TABLE IF NOT EXISTS ai_letters (id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, ai_id INTEGER NOT NULL, day INTEGER NOT NULL, kind TEXT NOT NULL, sign INTEGER NOT NULL, text TEXT NOT NULL, effect TEXT NOT NULL DEFAULT '');
-- Etapa 55: Programas do Reino (escoadouros recorrentes de ouro, % da renda)
CREATE TABLE IF NOT EXISTS kingdom_programs (kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, key TEXT NOT NULL, pct INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (kingdom_id, key));
-- Etapa 50: sorte do reino (balanço de falhas/sucessos recentes nos dados d100)
CREATE TABLE IF NOT EXISTS luck_state (kingdom_id INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE, balance REAL NOT NULL DEFAULT 0);
-- Etapa 49: cenários com história e desafios curtos
CREATE TABLE IF NOT EXISTS scenario_state (kingdom_id INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE, key TEXT NOT NULL, start_day INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'ativo', end_day INTEGER);
-- Etapa 47: automações opcionais (Tesoureira, Capelão)
CREATE TABLE IF NOT EXISTS automation (kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, key TEXT NOT NULL, on_flag INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (kingdom_id, key));
-- Etapa 46: prêmios dos easter eggs (um por reino e por segredo)
CREATE TABLE IF NOT EXISTS secrets_claimed (kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, secret_id TEXT NOT NULL, day INTEGER, PRIMARY KEY (kingdom_id, secret_id));
CREATE TABLE IF NOT EXISTS casino_games (id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, game TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', state_json TEXT NOT NULL, bet INTEGER NOT NULL, paid INTEGER NOT NULL DEFAULT 0, payout INTEGER, outcome TEXT, day INTEGER, summary TEXT);
CREATE INDEX IF NOT EXISTS idx_casino_games_k ON casino_games (kingdom_id, status);
CREATE TABLE IF NOT EXISTS casino_daily (kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, day INTEGER NOT NULL, wagered INTEGER NOT NULL DEFAULT 0, net INTEGER NOT NULL DEFAULT 0, hands INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (kingdom_id, day));
-- Etapa 122: o submundo (diário das facções; as colunas novas de criminal_orgs entram por ALTER logo abaixo)
CREATE TABLE IF NOT EXISTS underworld_log (id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, day INTEGER NOT NULL, icon TEXT, text TEXT NOT NULL, org_id INTEGER);
CREATE TABLE IF NOT EXISTS underworld_ops (id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, org_id INTEGER NOT NULL, stage INTEGER NOT NULL DEFAULT 1, phase TEXT NOT NULL DEFAULT 'escolher', due_day INTEGER NOT NULL DEFAULT 0, score REAL NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'ativa', started_day INTEGER NOT NULL, result TEXT, trail TEXT NOT NULL DEFAULT '[]');
CREATE TABLE IF NOT EXISTS underworld_actions (kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, org_id INTEGER NOT NULL, action TEXT NOT NULL, day INTEGER NOT NULL, PRIMARY KEY (kingdom_id, org_id, action));
-- Etapa 45: diretor de ritmo (oportunidades quando o reino fica rico)
CREATE TABLE IF NOT EXISTS pace_state (kingdom_id INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE, rich_days INTEGER NOT NULL DEFAULT 0, last_spawn_day INTEGER NOT NULL DEFAULT -99, recent TEXT NOT NULL DEFAULT '[]');
CREATE TABLE IF NOT EXISTS tac_battles (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, kind TEXT NOT NULL, ai_id INTEGER,
  status TEXT NOT NULL DEFAULT 'pendente', state_json TEXT NOT NULL, day INTEGER NOT NULL, deadline_day INTEGER NOT NULL DEFAULT 0, result_json TEXT
);
`);

for (const c of ['specialty TEXT', 'boss TEXT', 'faction_key TEXT', 'hq TEXT', 'treasury REAL NOT NULL DEFAULT 0', 'control REAL NOT NULL DEFAULT 0', 'known INTEGER NOT NULL DEFAULT 0', 'stage INTEGER NOT NULL DEFAULT 0', 'truce_until INTEGER NOT NULL DEFAULT 0', 'agent_until INTEGER NOT NULL DEFAULT 0', 'revenge_until INTEGER NOT NULL DEFAULT 0', 'epilogue INTEGER NOT NULL DEFAULT 0', 'paid_total REAL NOT NULL DEFAULT 0']) safeAlter('ALTER TABLE criminal_orgs ADD COLUMN ' + c);

// ------------------------------------------------------------------
// Etapa 39 — Segurança da conta: versão do token (revogação), bloqueio por tentativas e registro de atividade
// ------------------------------------------------------------------
{
  const cols = db.prepare('PRAGMA table_info(users)').all().map(c => c.name);
  const add = (name, ddl) => { if (!cols.includes(name)) db.exec(`ALTER TABLE users ADD COLUMN ${name} ${ddl}`); };
  add('token_version', 'INTEGER NOT NULL DEFAULT 0');
  { const ccols = db.prepare('PRAGMA table_info(campaign_state)').all().map(c => c.name); if (!ccols.includes('ironman')) db.exec('ALTER TABLE campaign_state ADD COLUMN ironman INTEGER NOT NULL DEFAULT 0'); if (!ccols.includes('ironman_day')) db.exec('ALTER TABLE campaign_state ADD COLUMN ironman_day INTEGER'); } // Etapa 65: modo ironman
  { const addc = (table, col, ddl) => { const c = db.prepare(`PRAGMA table_info(${table})`).all().map((x) => x.name); if (c.length && !c.includes(col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`); }; /* Etapa 110: vassalos (migração para bancos da Etapa 109) */
    addc('vassal_rulers', 'age_day', 'age_day INTEGER NOT NULL DEFAULT 0'); addc('vassal_rulers', 'predecessor', "predecessor TEXT NOT NULL DEFAULT ''"); addc('vassal_rulers', 'succession_n', 'succession_n INTEGER NOT NULL DEFAULT 0'); addc('vassal_rulers', 'expired_n', 'expired_n INTEGER NOT NULL DEFAULT 0'); addc('vassal_rulers', 'last_change_day', 'last_change_day INTEGER NOT NULL DEFAULT -9999');
    addc('ai_vassal', 'tribute_paid', 'tribute_paid REAL NOT NULL DEFAULT 0'); addc('vassal_levies', 'unit_key', "unit_key TEXT NOT NULL DEFAULT 'soldado'"); addc('vassal_levies', 'settled', 'settled INTEGER NOT NULL DEFAULT 0'); addc('vassal_levies', 'ai_id', 'ai_id INTEGER NOT NULL DEFAULT 0'); addc('vassal_levies', 'pending_since', 'pending_since INTEGER NOT NULL DEFAULT 0'); }
  { const uc = db.prepare('PRAGMA table_info(users)').all().map(c => c.name); if (!uc.includes('is_admin')) db.exec('ALTER TABLE users ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0'); for (const [c, ddl] of [['display_name', "display_name TEXT NOT NULL DEFAULT ''"], ['avatar', "avatar TEXT NOT NULL DEFAULT ''"], ['bio', "bio TEXT NOT NULL DEFAULT ''"], ['totp_enabled', 'totp_enabled INTEGER NOT NULL DEFAULT 0'], ['totp_secret_enc', "totp_secret_enc TEXT NOT NULL DEFAULT ''"], ['totp_pending_enc', "totp_pending_enc TEXT NOT NULL DEFAULT ''"], ['totp_last_step', 'totp_last_step INTEGER NOT NULL DEFAULT 0'], ['recovery_json', "recovery_json TEXT NOT NULL DEFAULT '[]'"], ['username_changed_at', "username_changed_at TEXT NOT NULL DEFAULT ''"], ['email_changed_at', "email_changed_at TEXT NOT NULL DEFAULT ''"]]) if (!uc.includes(c)) db.exec(`ALTER TABLE users ADD COLUMN ${ddl}`); /* Etapa 103: conta */ } // Etapa 97
  { const kc = db.prepare('PRAGMA table_info(kingdoms)').all().map(c => c.name); const addk = (n, ddl) => { if (!kc.includes(n)) db.exec('ALTER TABLE kingdoms ADD COLUMN ' + ddl); };
    addk('origin', "origin TEXT NOT NULL DEFAULT ''"); addk('ruler_past', "ruler_past TEXT NOT NULL DEFAULT ''"); addk('tradition', "tradition TEXT NOT NULL DEFAULT ''"); addk('dynasty', "dynasty TEXT NOT NULL DEFAULT ''"); addk('motto', "motto TEXT NOT NULL DEFAULT ''"); addk('banner_bg2', "banner_bg2 TEXT NOT NULL DEFAULT ''"); addk('banner_division', "banner_division TEXT NOT NULL DEFAULT 'inteira'"); addk('capital_moved_day', 'capital_moved_day INTEGER NOT NULL DEFAULT -99999'); for (const [c, ddl] of [['banner_border', "banner_border TEXT NOT NULL DEFAULT 'nenhuma'"], ['banner_border_color', "banner_border_color TEXT NOT NULL DEFAULT ''"], ['banner_base', "banner_base TEXT NOT NULL DEFAULT 'nenhuma'"], ['banner_symbol2', "banner_symbol2 TEXT NOT NULL DEFAULT ''"], ['banner_size', "banner_size TEXT NOT NULL DEFAULT 'medio'"], ['banner_shape', "banner_shape TEXT NOT NULL DEFAULT 'retangular'"], ['banner_pattern_color', "banner_pattern_color TEXT NOT NULL DEFAULT ''"]]) addk(c, ddl); /* Etapa 104: bandeiras */ } // Etapa 92: identidade do reino na criação
  { const cc = db.prepare('PRAGMA table_info(city_state)').all().map(c => c.name); const add = (n, ddl) => { if (!cc.includes(n)) db.exec('ALTER TABLE city_state ADD COLUMN ' + ddl); };
    add('protest_until', 'protest_until INTEGER NOT NULL DEFAULT 0'); add('martyr_until', 'martyr_until INTEGER NOT NULL DEFAULT 0'); /* Etapa 101 */ add('autonomy', 'autonomy INTEGER NOT NULL DEFAULT 50'); add('autonomy_day', 'autonomy_day INTEGER NOT NULL DEFAULT -9999'); /* Etapa 98: autonomia do vassalo */ add('vocation', "vocation TEXT NOT NULL DEFAULT ''"); add('vocation2', "vocation2 TEXT NOT NULL DEFAULT ''"); add('loyalty', 'loyalty REAL NOT NULL DEFAULT 70'); add('status', "status TEXT NOT NULL DEFAULT 'leal'"); add('charter', "charter TEXT NOT NULL DEFAULT 'padrao'"); add('unrest_days', 'unrest_days INTEGER NOT NULL DEFAULT 0'); add('status_day', 'status_day INTEGER NOT NULL DEFAULT 0'); add('perks_json', "perks_json TEXT NOT NULL DEFAULT '{}'"); add('vocation_depth', 'vocation_depth INTEGER NOT NULL DEFAULT 1'); add('occupier_ai', 'occupier_ai INTEGER NOT NULL DEFAULT 0'); add('last_proposal_day', 'last_proposal_day INTEGER NOT NULL DEFAULT 0'); } // Etapa 91: vocação, lealdade, foral, estado político da cidade
  { const pcols = db.prepare('PRAGMA table_info(population)').all().map(c => c.name); if (!pcols.includes('last_food_net')) db.exec('ALTER TABLE population ADD COLUMN last_food_net REAL'); } // Etapa 72: saldo diário de comida do último dia (para avisar quando ela vai acabar)
  { const tcols = db.prepare('PRAGMA table_info(tac_settings)').all().map(c => c.name); if (!tcols.includes('offense')) db.exec("ALTER TABLE tac_settings ADD COLUMN offense TEXT NOT NULL DEFAULT 'auto'"); } add('failed_logins', 'INTEGER NOT NULL DEFAULT 0'); add('locked_until', 'INTEGER NOT NULL DEFAULT 0'); add('last_login_at', 'TEXT'); add('password_changed_at', 'TEXT');
  db.exec(`CREATE TABLE IF NOT EXISTS auth_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, ip TEXT, user_agent TEXT, at TEXT NOT NULL DEFAULT (datetime('now'))
  ); CREATE INDEX IF NOT EXISTS idx_auth_events_user ON auth_events(user_id, id);`);
}

// Etapa 113 — Dinastias: guerras de sucessão, heranças concretas, famílias das cortes de IA
db.exec(`
CREATE TABLE IF NOT EXISTS succession_wars (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  claimant_id INTEGER, rival_name TEXT NOT NULL, kind TEXT NOT NULL, rival_ai_id INTEGER,
  start_day INTEGER NOT NULL, end_day INTEGER, status TEXT NOT NULL DEFAULT 'ativa',
  support REAL NOT NULL DEFAULT 50, rival_support REAL NOT NULL DEFAULT 40, rival_force REAL NOT NULL DEFAULT 20,
  committed INTEGER NOT NULL DEFAULT 0, won INTEGER NOT NULL DEFAULT 0, lost INTEGER NOT NULL DEFAULT 0, rounds INTEGER NOT NULL DEFAULT 0,
  cause TEXT, outcome TEXT
);
CREATE TABLE IF NOT EXISTS member_estate (
  member_id INTEGER PRIMARY KEY, kingdom_id INTEGER NOT NULL, gold INTEGER NOT NULL DEFAULT 0, lands INTEGER NOT NULL DEFAULT 0, relic TEXT
);
CREATE TABLE IF NOT EXISTS estate_disputes (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  deceased TEXT NOT NULL, heir_id INTEGER, rival_id INTEGER, gold INTEGER NOT NULL DEFAULT 0, lands INTEGER NOT NULL DEFAULT 0, relic TEXT,
  day INTEGER NOT NULL, deadline_day INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pendente', outcome TEXT
);
CREATE TABLE IF NOT EXISTS dynasty_extra_state (
  kingdom_id INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE,
  wars_won INTEGER NOT NULL DEFAULT 0, wars_lost INTEGER NOT NULL DEFAULT 0, wars_settled INTEGER NOT NULL DEFAULT 0,
  divorces INTEGER NOT NULL DEFAULT 0, inheritances INTEGER NOT NULL DEFAULT 0, disputes INTEGER NOT NULL DEFAULT 0, confiscated_gold INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS ai_family (
  id INTEGER PRIMARY KEY AUTOINCREMENT, ai_id INTEGER NOT NULL, name TEXT NOT NULL, sex TEXT NOT NULL, role TEXT NOT NULL,
  birth_day INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'vivo', death_day INTEGER, parent_id INTEGER, married TEXT
);
CREATE INDEX IF NOT EXISTS idx_ai_family_ai ON ai_family(ai_id, status);
CREATE TABLE IF NOT EXISTS dynasty_kv (k TEXT PRIMARY KEY, v TEXT NOT NULL);
`);


// ------------------------------------------------------------------
// Etapa 115 — Religião: fé por família/cidade, figuras religiosas, guerra santa, bênçãos, cismas de IA, livro-caixa
// ------------------------------------------------------------------
db.exec(`
CREATE TABLE IF NOT EXISTS faith_units (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, unit_id INTEGER NOT NULL, religion_id INTEGER NOT NULL, fervor REAL NOT NULL DEFAULT 50, since_day INTEGER NOT NULL DEFAULT 0, last_try INTEGER NOT NULL DEFAULT -999,
  UNIQUE(kind, unit_id)
);
CREATE TABLE IF NOT EXISTS religious_figures (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  religion_id INTEGER, name TEXT NOT NULL, profession TEXT NOT NULL, piety REAL NOT NULL DEFAULT 60, age INTEGER NOT NULL DEFAULT 30,
  status TEXT NOT NULL DEFAULT 'ativo', day INTEGER NOT NULL DEFAULT 0, death_day INTEGER
);
CREATE TABLE IF NOT EXISTS holy_wars (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  ai_id INTEGER NOT NULL, start_day INTEGER NOT NULL, end_day INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'ativa', zeal REAL NOT NULL DEFAULT 50, outcome TEXT
);
CREATE TABLE IF NOT EXISTS battle_blessings (
  kingdom_id INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE, power INTEGER NOT NULL DEFAULT 0, until_day INTEGER NOT NULL DEFAULT 0, tries INTEGER NOT NULL DEFAULT 0, granted INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS ai_sects (
  id INTEGER PRIMARY KEY AUTOINCREMENT, ai_id INTEGER NOT NULL, name TEXT NOT NULL, parent_faith TEXT, born_day INTEGER NOT NULL,
  followers INTEGER NOT NULL DEFAULT 20, status TEXT NOT NULL DEFAULT 'tolerada', outcome TEXT
);
CREATE TABLE IF NOT EXISTS religion_ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  day INTEGER NOT NULL, kind TEXT NOT NULL, amount REAL NOT NULL, label TEXT NOT NULL
);
`);


// Etapa 116 — Diplomacia: IAs membros das organizações internacionais
db.exec(`
CREATE TABLE IF NOT EXISTS ai_org_members (
  org_key TEXT NOT NULL, ai_id INTEGER NOT NULL, joined_day INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (org_key, ai_id)
);
-- Etapa 118: ameaças das eras 4-5 e operações pagas em reinos rivais
CREATE TABLE IF NOT EXISTS era_threats (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, era INTEGER NOT NULL, power INTEGER NOT NULL, day INTEGER NOT NULL, deadline_day INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'aberta', outcome TEXT
);
CREATE TABLE IF NOT EXISTS rival_ops (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  ai_id INTEGER NOT NULL, kind TEXT NOT NULL, day INTEGER NOT NULL, until_day INTEGER NOT NULL, roll INTEGER, chance INTEGER, result TEXT
);
`);


// ------------------------------------------------------------------
// Etapa 125 — governante local, domínios conquistados, corrupção/facções, pactos secretos e rebeliões
// ------------------------------------------------------------------
db.exec(`
CREATE TABLE IF NOT EXISTS local_governors (settlement_id INTEGER PRIMARY KEY REFERENCES settlements(id) ON DELETE CASCADE, name TEXT NOT NULL, traits_json TEXT NOT NULL DEFAULT '[]', skill INTEGER NOT NULL DEFAULT 50, loyalty INTEGER NOT NULL DEFAULT 70, honesty INTEGER NOT NULL DEFAULT 70, ambition INTEGER NOT NULL DEFAULT 30, since_day INTEGER NOT NULL DEFAULT 1, last_day INTEGER NOT NULL DEFAULT 0, acts INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS governor_msgs (id INTEGER PRIMARY KEY AUTOINCREMENT, settlement_id INTEGER NOT NULL REFERENCES settlements(id) ON DELETE CASCADE, day INTEGER NOT NULL, kind TEXT NOT NULL, text TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'nova', req_json TEXT, cost INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS idx_gov_msgs ON governor_msgs(settlement_id, id);
CREATE TABLE IF NOT EXISTS conquered_realms (kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, ai_id INTEGER NOT NULL, kind TEXT NOT NULL, since_day INTEGER NOT NULL, gov_character_id INTEGER, gov_name TEXT, gov_skill INTEGER NOT NULL DEFAULT 50, gov_loyalty INTEGER NOT NULL DEFAULT 80, tax_rate INTEGER NOT NULL DEFAULT 10, tribute_pct INTEGER NOT NULL DEFAULT 15, focus TEXT NOT NULL DEFAULT 'gold', loyalty REAL NOT NULL DEFAULT 55, unrest REAL NOT NULL DEFAULT 10, ambition INTEGER NOT NULL DEFAULT 40, status TEXT NOT NULL DEFAULT 'ativo', last_tick INTEGER NOT NULL DEFAULT 0, last_mind INTEGER NOT NULL DEFAULT 0, total_paid REAL NOT NULL DEFAULT 0, PRIMARY KEY (kingdom_id, ai_id));
CREATE TABLE IF NOT EXISTS secret_pacts (id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, src_type TEXT NOT NULL, src_id INTEGER NOT NULL, partner_type TEXT NOT NULL, partner_id INTEGER NOT NULL, partner_name TEXT NOT NULL, day INTEGER NOT NULL, strength INTEGER NOT NULL DEFAULT 20, revealed INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'ativo');
CREATE TABLE IF NOT EXISTS rebellions (id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, src_type TEXT NOT NULL, src_id INTEGER NOT NULL, name TEXT NOT NULL, day INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'guerra', backers_json TEXT NOT NULL DEFAULT '[]', enemies_json TEXT NOT NULL DEFAULT '[]', strength INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS corrupt_state (kingdom_id INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE, active INTEGER NOT NULL DEFAULT 0, since_day INTEGER NOT NULL DEFAULT 0, exposure REAL NOT NULL DEFAULT 0, scandals INTEGER NOT NULL DEFAULT 0, earned REAL NOT NULL DEFAULT 0, last_day INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS faction_alliances (id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, org_id INTEGER NOT NULL, since_day INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'ativa', level INTEGER NOT NULL DEFAULT 1, earned REAL NOT NULL DEFAULT 0, UNIQUE (kingdom_id, org_id));
CREATE TABLE IF NOT EXISTS dominion_log (id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, day INTEGER NOT NULL, icon TEXT, text TEXT NOT NULL);
`);


// Etapa 126 — fim de guerra (paz ou rei morto) e guerras entre reinos de IA causadas por rebeliões
db.exec(`
CREATE TABLE IF NOT EXISTS war_outcomes (kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, ai_id INTEGER NOT NULL, kind TEXT NOT NULL, day INTEGER NOT NULL, text TEXT, PRIMARY KEY (kingdom_id, ai_id, kind));
CREATE TABLE IF NOT EXISTS ai_wars (id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, a_id INTEGER NOT NULL, b_id INTEGER NOT NULL, since_day INTEGER NOT NULL, rebellion_id INTEGER, status TEXT NOT NULL DEFAULT 'ativa', a_wins INTEGER NOT NULL DEFAULT 0, b_wins INTEGER NOT NULL DEFAULT 0, battles INTEGER NOT NULL DEFAULT 0);

`);

try { db.exec('ALTER TABLE ai_wars ADD COLUMN a_wins INTEGER NOT NULL DEFAULT 0'); db.exec('ALTER TABLE ai_wars ADD COLUMN b_wins INTEGER NOT NULL DEFAULT 0'); db.exec('ALTER TABLE ai_wars ADD COLUMN battles INTEGER NOT NULL DEFAULT 0'); } catch { /* colunas já existem */ }

safeAlter(`ALTER TABLE ai_kingdoms ADD COLUMN capital_territory_id INTEGER`);
safeAlter(`ALTER TABLE ai_kingdoms ADD COLUMN fallen INTEGER NOT NULL DEFAULT 0`);
safeAlter(`ALTER TABLE ai_kingdoms ADD COLUMN fallen_day INTEGER`);
safeAlter(`ALTER TABLE ai_kingdoms ADD COLUMN fallen_to INTEGER`);
safeAlter(`ALTER TABLE ai_wars ADD COLUMN a_tiles INTEGER NOT NULL DEFAULT 0`);
safeAlter(`ALTER TABLE ai_wars ADD COLUMN b_tiles INTEGER NOT NULL DEFAULT 0`);

try { db.exec("UPDATE conquered_realms SET kind = 'servo' WHERE kind = 'escravo'"); } catch { /* tabela ainda não existe */ }

module.exports = db;
