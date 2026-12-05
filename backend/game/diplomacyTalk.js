// game/diplomacyTalk.js — Etapa 135: CONVERSA DIPLOMÁTICA. O jogador fala com o soberano de outro reino (3 respostas prontas OU texto livre) e uma "IA de resposta" responde
// no mesmo tom, levando em conta a relação real entre os reinos (guerra, confiança, rancor/gratidão, tratados, personalidade do reino).
// HONESTIDADE: a "IA" é um motor local de regras (léxico em português + humor da conversa + bancos de frases), NÃO um modelo de linguagem. Ele entende intenções
// (paz, aliança, comércio, pedidos, presentes, insultos, ameaças, desculpas, guerra...) e tom; o que ele não reconhece vira uma resposta no tom certo que cita o que foi dito.
// O que a conversa FAZ DE VERDADE: assina tratados/paz (com o custo normal em ouro, confirmado pelo jogador), declara guerra (a do jogador passa pela aprovação do governo),
// pode ser a IA a declarar guerra, envia presentes, rende pedidos e, se acabar em briga, a confiança cai e o soberano não recebe o jogador por alguns dias.
const db = require('../database/db');
const D = require('./diplomacyCatalog');
const X = () => require('./diplomacyEngine');
const E = () => require('./gameEngine');
const R = () => require('./rivals');

const MAX_TURNS = 12, MAX_TEXT = 280, BLOCK_DAYS = 10, WAR_BLOCK_DAYS = 3, GAIN_GAP = 5, GRANT_GAP = 30;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function ensureTables() {
  db.exec(`CREATE TABLE IF NOT EXISTS diplo_talks (
    id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL, ai_id INTEGER NOT NULL, day INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'aberta',
    mood REAL NOT NULL DEFAULT 0, mood_start REAL NOT NULL DEFAULT 0, turns INTEGER NOT NULL DEFAULT 0, pending_json TEXT, outcome TEXT NOT NULL DEFAULT '',
    flags_json TEXT NOT NULL DEFAULT '{}', msgs_json TEXT NOT NULL DEFAULT '[]'
  );
  CREATE INDEX IF NOT EXISTS idx_diplo_talks_k ON diplo_talks(kingdom_id, ai_id, status);
  CREATE TABLE IF NOT EXISTS diplo_talk_state (kingdom_id INTEGER NOT NULL, ai_id INTEGER NOT NULL, blocked_until INTEGER NOT NULL DEFAULT 0, last_gain_day INTEGER NOT NULL DEFAULT -9999, last_grant_day INTEGER NOT NULL DEFAULT -9999, PRIMARY KEY (kingdom_id, ai_id));`);
}
const kday = (k) => db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(k).current_day;
const aiRow = (id) => db.prepare('SELECT * FROM ai_kingdoms WHERE id = ?').get(id);
const stateOf = (k, ai) => { ensureTables(); let s = db.prepare('SELECT * FROM diplo_talk_state WHERE kingdom_id = ? AND ai_id = ?').get(k, ai); if (!s) { db.prepare('INSERT INTO diplo_talk_state (kingdom_id, ai_id) VALUES (?,?)').run(k, ai); s = db.prepare('SELECT * FROM diplo_talk_state WHERE kingdom_id = ? AND ai_id = ?').get(k, ai); } return s; };
function hist(k, day, icon, title) { try { db.prepare('INSERT INTO history_events (kingdom_id, year, icon, title, category) VALUES (?,?,?,?,?)').run(k, E().getYear(day), icon, title, 'diplomacia'); } catch (_e) { /* histórico é opcional */ } }
function ensureRel(kid, aiId) { X().ensureState(kid); return db.prepare('SELECT * FROM diplomacy_relations WHERE kingdom_id = ? AND ai_kingdom_id = ?').get(kid, aiId); }
const shortName = (n) => R().shortName(n);
const pickBy = (arr, seed) => arr[Math.abs(Math.floor(seed)) % arr.length];
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

/* ============================================================ 1. ENTENDER O TEXTO (léxico em português) */
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9$%\s!?-]/g, ' ').replace(/\s+/g, ' ').trim();
// cada lista: [trecho, peso]. O trecho casa por "contém" (sobre o texto normalizado, com espaços nas pontas) — por isso "paz" também casa "pazes"; use espaços para palavras curtas.
const LEX = {
  praise: ['parabens', 'admiro', 'respeito', ' honra', 'amigo', 'amizade', 'irmao', ' nobre', ' sabio', 'generoso', 'prospero', 'glorioso', 'magnifico', 'excelente', 'esplendid', 'valoroso', 'bravo', 'sabedoria', 'confio', 'estimado', 'prezado', 'querido', 'bem-vindo', 'maravilh', 'poderoso', 'justo', 'grande rei', 'grande reino', 'orgulho'],
  thanks: ['obrigad', 'agradeco', 'agradecid', ' grato', 'gratidao', 'muito gentil'],
  greet: ['ola', 'saudac', 'salve', 'bom dia', 'boa tarde', 'boa noite', 'ave ', 'cumprimento', 'majestade', 'vossa alteza', 'vossa graca', 'meu caro', 'caro vizinho'],
  insult: ['idiota', 'imbecil', ' fraco', 'fraqueza', 'covarde', 'patetic', 'ridicul', ' lixo', 'verme', 'miseravel', 'inutil', 'estupid', ' burro', 'maldit', 'porcaria', 'desprezivel', 'vergonha', 'cretino', ' tolo', 'fedid', 'nojent', ' feio', ' feia', 'horrivel', 'pessimo', 'odeio', 'escoria', 'bastardo', 'humilh', 'miseria', 'incompetente', 'ladrao', 'mentiroso', 'canalha', 'infame', 'desgracad', 'insignificante', 'tirano', 'fracassad', 'mediocre', 'cachorro', 'rato', 'porco'],
  threat: ['destruir', 'destruirei', 'esmagar', 'aniquil', 'invadir', 'invadirei', 'queimar', 'queimarei', 'massacr', 'matar', 'matarei', 'morrer', 'conquistar', 'conquistarei', 'submeter', 'ajoelh', 'rendicao', 'rendam-se', 'rendei-vos', 'render-se', 'pagar caro', 'pagara', 'pagarao', 'arrepender', 'sangue', 'cabeca', 'ruina', 'cinzas', 'exercito marchara', 'nossos exercitos', 'cuidado com', 'avisei', 'ultimo aviso', 'ultimato', 'ou entao', 'senao'],
  apology: ['desculp', 'perdao', 'perdoe', 'perdoa', 'lamento', 'sinto muito', 'arrependo', 'errei', 'culpa minha', 'foi um erro', 'me retrato', 'reparar', 'recomecar', 'reconciliar', 'reconciliacao', 'refazer', 'pedir perdao'],
  warDecl: ['declaro guerra', 'declaramos guerra', 'declaro-vos guerra', 'guerra a vos', 'guerra a voce', 'guerra contra vos', 'guerra contra voce', 'isto e guerra', 'isso e guerra', 'e guerra', 'teremos guerra', 'vamos a guerra', 'estamos em guerra', 'quero guerra', 'prepare-se para a guerra', 'preparem-se para a guerra', 'a guerra comeca', 'guerra!'],
  peace: ['paz', 'cessar', 'tregua', 'armisticio', 'baixar armas', 'baixemos as armas', 'depor armas', 'encerrar a guerra', 'fim da guerra', 'acabar com a guerra', 'acabar a guerra', 'terminar a guerra', 'fim do conflito', 'parar a guerra', 'parar de lutar', 'chega de guerra', 'pacificar'],
  ceasefire: ['cessar', 'tregua', 'armisticio', 'cessar-fogo', 'cessar fogo', 'suspender a guerra', 'suspender os combates', 'pausa na guerra'],
  alliance: ['alianca', ' aliar', 'aliados', ' aliado', 'defesa mutua', 'uniao militar', 'lado a lado', 'unir nossos exercitos', 'unir forcas', 'irmaos de armas', 'pacto militar'],
  defense: ['defesa mutua', 'pacto de defesa', 'tratado de defesa', 'nos defender', 'proteger um ao outro', 'protecao mutua', 'defender-nos', 'defendermos'],
  trade: ['comercio', 'comercial', 'negocio', 'mercadoria', 'tarifa', 'caravana', 'comerciar', 'lucro', 'mercadores', 'trocar mercadorias', 'parceria', 'parceiros', 'associar', 'prosperar juntos', 'sociedade'],
  freetrade: ['livre comercio', 'sem tarifas', 'tarifa zero', 'abolir tarifas', 'comercio livre', 'zerar as tarifas'],
  nonAgg: ['nao agressao', 'nao-agressao', 'nao nos ataquemos', 'nao atacar', 'nao nos atacar', 'nao atacarmos', 'nao se atacar', 'convivencia pacifica', 'paz duradoura', 'prometer nao atacar', 'jurar nao atacar', 'respeitar nossas fronteiras'],
  science: ['ciencia', 'conhecimento', 'pesquisa', 'estudiosos', 'tecnologia', 'academia', 'universidade', 'inventos', 'trocar saberes', 'sabios'],
  culture: ['cultura', 'festival', 'artistas', 'musica', ' arte', 'artes', 'poetas', 'teatro', 'intercambio cultural', 'tradicoes'],
  passage: ['passagem', 'atravessar', 'expedic', 'viajantes', 'rota segura', 'cruzar suas terras', 'cruzar vossas terras'],
  border: ['fronteira', 'limites', 'divisa', 'terras disputadas', 'marcos', 'demarcar', 'demarcacao'],
  askHelp: ['ajuda', 'preciso de ouro', 'precisamos de ouro', 'emprest', 'doe ', ' doar', 'doacao', 'socorro', 'precisamos de comida', 'preciso de comida', 'pedir ouro', 'me de ', 'nos de ', 'contribuicao', 'auxilio', 'apoio financeiro', 'preciso de recursos', 'precisamos de recursos', 'pedir recursos', 'cesta'],
  gift: ['presente', 'ofereco', 'oferecemos', ' dou ', ' damos', 'envio', 'enviamos', 'mando ', 'mandamos', 'tributo', 'oferta', 'regalo', 'brinde', 'mimo'],
  marriage: ['casamento', 'casar', 'noiva', 'noivo', 'matrimonio', 'nupcias', 'uniao das casas', 'unir nossas familias', 'unir as casas', 'unir as dinastias', 'herdeiro', 'herdeira', 'principe', 'princesa'],
  inquiry: ['como esta', 'como vai', 'como anda', 'tudo bem', 'como esta o reino', 'e seu reino', 'e o seu reino', 'e seu povo', 'e sua corte', 'novidades', 'como estao as coisas', 'o que ha de novo', 'como tem passado', 'como tem estado', 'como vao', 'o que acha', 'o que pensa', 'qual a sua opiniao', 'quem e voce', 'qual seu nome', 'quem sois', 'quem es', 'que acha'],
  bye: ['adeus', 'ate logo', 'ate mais', 'ate breve', 'tchau', 'me retiro', 'encerro', 'despeco', 'vou embora', 'fim da conversa', 'nada mais', 'preciso ir', 'devo partir', 'devo ir', 'e e tudo', 'fim da audiencia', 'ate a proxima'],
  joke: ['haha', 'kkk', 'rsrs', 'piada', 'engracad', 'hehe', 'lol', 'risos'],
  question: ['?'],
};
const NEG = new Set(['nao', 'nunca', 'jamais', 'sem', 'nem', 'ninguem', 'tampouco']);
function matchList(t, list) { const hits = []; for (const w of list) { const idx = t.indexOf(w); if (idx >= 0) hits.push({ w: w.trim(), idx }); } return hits; }
// "nao" imediatamente antes do trecho (até 2 palavras antes) nega o sentido ("não sois fraco")
function negated(t, idx) { const before = t.slice(0, idx).trim().split(' ').slice(-2); return before.some((w) => NEG.has(w)); }
const NUM_RE = /(\d{1,6})(?:\s*(?:mil|k)\b)?/;
function parseAmount(raw) { const m = String(raw).toLowerCase().match(/(\d{1,3}(?:[.\s]\d{3})+|\d+)(\s*(?:mil|k)\b)?/); if (!m) return null; let n = parseInt(m[1].replace(/[.\s]/g, ''), 10); if (m[2]) n *= 1000; return Number.isFinite(n) ? n : null; }

/** Lê a mensagem: intenção principal, tom (-3..+3), intensidade, trecho que motivou, tipo de tratado/pedido. */
function understand(rawText) {
  const text = String(rawText || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, MAX_TEXT);
  const t = ' ' + norm(text) + ' ';
  const caps = text.replace(/[^A-Za-zÀ-ú]/g, ''); const shout = caps.length >= 8 && caps === caps.toUpperCase();
  const excl = (text.match(/!/g) || []).length;
  const intensity = clamp(1 + (shout ? 0.8 : 0) + Math.min(excl, 3) * 0.15 + (text.length > 140 ? 0.2 : 0), 1, 2);
  const f = {}; for (const k of Object.keys(LEX)) { f[k] = matchList(t, LEX[k]); }
  const cnt = (k) => f[k].filter((h) => !negated(t, h.idx)).length;
  const negCnt = (k) => f[k].filter((h) => negated(t, h.idx)).length;
  let tone = 0; // positivo/negativo
  tone += cnt('praise') * 1 + cnt('thanks') * 1 + cnt('apology') * 1.4 + cnt('greet') * 0.3;
  tone -= cnt('insult') * 2 + cnt('threat') * 1.6 + cnt('warDecl') * 2;
  tone -= negCnt('praise') * 1 - 0; tone += negCnt('insult') * 1.2; // "não sois fraco" é elogio
  const polite = /\b(por favor|vossa|vosso|vos |majestade|alteza|senhor|senhora|respeitosamente|humildemente|gentileza)\b/.test(t) ? 1 : 0;
  tone += polite * 0.5;
  // intenção: a mais forte vence; guerra/ameaça/insulto têm prioridade sobre pedidos
  const sc = {
    war_declare: cnt('warDecl') * 4, threat: cnt('threat') * 2.2, insult: cnt('insult') * 2.4,
    apology: cnt('apology') * 2.6, peace: cnt('peace') * 2.8 + cnt('ceasefire') * 1, alliance: cnt('alliance') * 3.2, defense: cnt('defense') * 3.4, trade: cnt('trade') * 2, freetrade: cnt('freetrade') * 3.5,
    nonagg: cnt('nonAgg') * 3.4, science: cnt('science') * 2, culture: cnt('culture') * 2, passage: cnt('passage') * 2, border: cnt('border') * 2.2, ask_help: cnt('askHelp') * 2.4, gift: cnt('gift') * 2.4,
    marriage: cnt('marriage') * 3, inquiry: cnt('inquiry') * 2.2, bye: cnt('bye') * 3, praise: cnt('praise') * 1.4 + cnt('thanks') * 1.6, greet: cnt('greet') * 1, joke: cnt('joke') * 1.4,
  };
  const num = parseAmount(text);
  if (num && /\b(ouro|moedas?|coroas?|pecas?|tesouro|ouros)\b/.test(t) || (num && sc.gift > 0)) sc.gift += 2;
  if (num && sc.ask_help > 0) sc.ask_help += 1;
  if (/\b(te|vos|lhe) (dou|ofereco|envio|mando)\b|\bpresente\b|\bofereco\b|\bvos envio\b/.test(t) && sc.ask_help < 4) sc.gift += 1.5; // "te dou" é oferta, "me dê" é pedido
  if (/\b(me|nos) (de|doe|empreste|manda|envie|ofereca)\b/.test(t) || /\bpreciso\b|\bprecisamos\b/.test(t)) sc.ask_help += 1.5;
  // "paz" em frase de ameaça ("ou paz ou guerra") não é proposta de paz
  if (sc.war_declare > 0) sc.peace *= 0.3;
  if (sc.threat > 0 && sc.peace > 0 && sc.threat >= sc.peace) sc.peace *= 0.5;
  let intent = 'unknown', best = 0;
  const order = ['war_declare', 'threat', 'insult', 'apology', 'bye', 'peace', 'defense', 'alliance', 'nonagg', 'freetrade', 'ask_help', 'gift', 'marriage', 'science', 'culture', 'passage', 'border', 'trade', 'inquiry', 'praise', 'joke', 'greet'];
  for (const k of order) if (sc[k] > best + 0.001) { best = sc[k]; intent = k; }
  if (intent === 'peace' && cnt('ceasefire') && !f.peace.some((h) => h.w === 'paz')) intent = 'ceasefire';
  if (intent === 'unknown' && f.question.length) intent = 'question';
  const hit = (k) => (f[k][0] ? f[k][0].w : '');
  const quote = hit('insult') || hit('threat') || hit('warDecl') || hit('praise') || '';
  const words = text.split(/\s+/).filter(Boolean);
  const snippet = words.slice(0, 7).join(' ') + (words.length > 7 ? '…' : '');
  const tag = tone <= -2 ? 'hostil' : tone < -0.4 ? 'frio' : tone >= 2 ? 'caloroso' : tone >= 0.6 ? 'cordial' : 'neutro';
  return { text, intent, tone: clamp(tone, -5, 5), intensity, tag, quote, snippet, amount: num, norm: t, shout };
}

/* ============================================================ 2. QUEM É O OUTRO LADO */
function cast(kid, aiId) {
  const ai = aiRow(aiId); if (!ai) return null;
  const k = db.prepare('SELECT name, ruler_name, color, banner_symbol FROM kingdoms WHERE id = ?').get(kid) || {};
  let ruler = null; try { ruler = (db.prepare('SELECT name FROM ai_rulers WHERE ai_kingdom_id = ?').get(aiId) || {}).name; } catch (_e) { /* tabela criada depois */ }
  if (!ruler) { const p = db.prepare("SELECT name FROM ai_people WHERE kingdom_id = ? AND ai_id = ? AND role = 'governante' ORDER BY id LIMIT 1").get(kid, aiId); ruler = p ? p.name : null; }
  if (!ruler) { const FIRST = ['Aldric', 'Berengar', 'Cassian', 'Doran', 'Edric', 'Fenwick', 'Gareth', 'Halvard', 'Isolde', 'Jorund', 'Kaelen', 'Leofric', 'Marwen', 'Ottar', 'Ysolde']; ruler = pickBy(FIRST, aiId * 7 + 3); }
  const h = hashStr(`${ai.id}:${ai.name}`);
  return {
    you: { name: k.ruler_name || 'Vossa Majestade', kingdom: k.name || 'nosso reino', color: k.color || '#c9a24b', symbol: k.banner_symbol || '👑' },
    them: { id: ai.id, name: ruler, kingdom: ai.name, short: shortName(ai.name), color: ai.color, symbol: ai.banner_symbol, personality: ai.personality, look: { skin: h % 5, hair: (h >> 3) % 6, beard: ((h >> 6) % 3) !== 0 ? (h >> 8) % 3 + 1 : 0, gear: ai.personality } },
  };
}
const PLABEL = { expansionista: 'Expansionista', militarista: 'Militarista', mercantil: 'Mercantil', diplomatico: 'Diplomático', isolacionista: 'Isolacionista' };

/* ============================================================ 3. O CLIMA DA CONVERSA (humor) */
function relationFacts(kid, aiId) {
  const rel = ensureRel(kid, aiId);
  const day = kday(kid); const ai = aiRow(aiId);
  const treaties = db.prepare("SELECT type FROM treaties WHERE kingdom_id = ? AND ai_kingdom_id = ? AND status = 'ativo'").all(kid, aiId).map((t) => t.type);
  let st = { rancor: 0, gratitude: 0, net: 0 }; try { st = R().standing(kid, aiId, day); } catch (_e) { /* sem memória */ }
  let refusesPeace = false; try { refusesPeace = !!R().peaceRefusal(kid, aiId); } catch (_e) { /* ok */ }
  const warDays = rel.at_war && rel.war_started_day != null ? Math.max(0, day - rel.war_started_day) : 0;
  return { rel, day, treaties, st, refusesPeace, warDays, atWar: !!rel.at_war, trust: rel.trust, respect: rel.respect, fear: rel.fear, personality: ai.personality };
}
function initialMood(facts) {
  let m = (facts.trust - 50) * 1.0 + (facts.respect - 45) * 0.3 + facts.st.net * 0.4;
  if (facts.atWar) m -= 38;
  if (facts.treaties.includes('alianca')) m += 12; else if (facts.treaties.length) m += 4;
  return Math.round(clamp(m, -95, 95));
}
// cada personalidade pesa de um jeito: [elogio, insulto, ameaça, presente, comércio, aliança, desculpa, cortesia]
const PERS = {
  militarista: { praise: 0.7, insult: 1.3, threat: 0.55, gift: 0.8, trade: 0.6, alliance: 1.2, apology: 0.8 },
  expansionista: { praise: 1, insult: 1.2, threat: 0.8, gift: 1, trade: 0.9, alliance: 0.9, apology: 0.9 },
  mercantil: { praise: 1, insult: 1, threat: 1.3, gift: 1.7, trade: 1.5, alliance: 0.8, apology: 1.1 },
  diplomatico: { praise: 1.2, insult: 1.2, threat: 1.2, gift: 1, trade: 1.1, alliance: 1.1, apology: 1.5 },
  isolacionista: { praise: 0.7, insult: 1, threat: 1.2, gift: 0.9, trade: 0.6, alliance: 0.5, apology: 1 },
};
function moodDelta(u, facts) {
  const p = PERS[facts.personality] || PERS.expansionista; const I = u.intensity;
  let d = 0;
  switch (u.intent) {
    case 'praise': d = 7 * p.praise; break; case 'greet': d = 3; break; case 'insult': d = -18 * p.insult * I; break; case 'threat': d = -15 * p.threat * (facts.fear > 60 ? 0.7 : 1) * I; break;
    case 'war_declare': d = -30; break; case 'apology': d = 11 * p.apology; break; case 'joke': d = 2; break; case 'inquiry': d = 3; break; case 'marriage': d = 3; break;
    case 'trade': case 'freetrade': case 'science': case 'culture': d = 2 * p.trade; break; case 'alliance': case 'defense': d = 1.5 * p.alliance; break; case 'nonagg': case 'passage': case 'border': d = 2; break;
    case 'peace': case 'ceasefire': d = facts.atWar ? 3 : 1; break; case 'bye': d = 1; break; default: d = u.tone * 2.5;
  }
  // o tom da mensagem pesa mesmo quando a intenção é outra ("proponho aliança, seu fraco!")
  if (!['insult', 'threat', 'war_declare', 'praise', 'apology'].includes(u.intent)) d += u.tone * 3 * (u.tone < 0 ? p.insult : p.praise);
  return Math.round(clamp(d, -40, 25) * 10) / 10;
}
function registerOf(mood, atWar) { if (mood <= -40) return 'hostil'; if (mood <= -10) return 'frio'; if (mood < 25) return 'neutro'; if (mood < 60) return 'caloroso'; return 'devoto'; }
const MOOD_LABEL = { hostil: 'Hostil', frio: 'Frio', neutro: 'Neutro', caloroso: 'Caloroso', devoto: 'Muito amigável' };
const tierOf = (reg) => (reg === 'hostil' || reg === 'frio' ? 'hard' : reg === 'neutro' ? 'mid' : 'soft');

/* ============================================================ 4. O QUE O SOBERANO DIZ (bancos de frases) */
const OPEN = {
  hostil: { pos: ['Ora, agora vens com palavras doces?', 'Palavras bonitas não apagam o que passou.', 'Hum. Tardias, vossas gentilezas.'], neg: ['Insolente!', 'Como ousais falar assim comigo?', 'Cuidado com a língua, forasteiro.'], neu: ['Falai logo e sede breve.', 'Não tenho paciência para vós.', 'O que quereis agora?'] },
  frio: { pos: ['Vossas palavras são agradáveis, mas veremos os atos.', 'Hum. Continuai, estou ouvindo.', 'Cortês, ao menos. Não é pouco.'], neg: ['Isso foi desnecessário.', 'Medi vossas palavras.', 'Não é assim que se fala a um soberano.'], neu: ['Estou ouvindo.', 'Sede direto.', 'Prossegui.'] },
  neutro: { pos: ['Fico satisfeito em ouvir isso.', 'Palavras bem escolhidas.', 'Agradeço a cortesia.'], neg: ['Não esperava isso de vós.', 'Hmm, tom curioso para uma conversa civilizada.', 'Peço que modereis o tom.'], neu: ['Entendo.', 'Certo.', 'Compreendo o que dizeis.'] },
  caloroso: { pos: ['Que alegria ouvir isso!', 'Vossas palavras aquecem esta sala, meu amigo.', 'Sois sempre gentil, {you}.'], neg: ['Surpreende-me, vindo de um amigo.', 'Prefiro acreditar que foi um mau momento.', 'Isso doeu, {you}… vindo de vós.'], neu: ['Sempre é bom conversar convosco.', 'Falai, meu amigo.', 'Com prazer, {you}.'] },
  devoto: { pos: ['Meu bom amigo, que bênção ouvir-vos!', 'Há poucos como vós, {you}!', 'Meu coração se alegra, {you}!'], neg: ['Não creio no que ouço… mas vos conheço, e perdoarei.', 'Isso não parece coisa de vós, meu amigo.', 'Estranho. Entre irmãos, ofensas pesam mais.'], neu: ['Nosso laço faz esta conversa mais fácil, {you}.', 'Falai, meu irmão de reino.', 'Sempre às ordens, {you}.'] },
};
const BODY = {
  greet: { hard: ['Saudações não mudam o fato de sermos desafetos.', 'Dispensemos as formalidades. O que quereis?'], mid: ['Saudações, {you}. Em que posso servir?', 'Sede bem-vindo. Que assunto vos traz a {short}?'], soft: ['Saudações, {you}! Sede muito bem-vindo a {short}.', 'Que prazer! Há muito não conversávamos.'] },
  praise: { hard: ['Elogios não pagam dívidas. Mas… registrei.', 'Tentais me amansar? Talvez funcione, um pouco.'], mid: ['Tomo isso como sinceridade. Obrigado.', 'Sois generoso nas palavras.'], soft: ['Vossa amizade é um tesouro para {short}.', 'Vindo de vós, é um grande elogio.'] },
  insult: { hard: ['Chamar-me de "{quote}"? Lembrarei disto.', 'Guardai vossos insultos; ninguém em {short} esquece.'], mid: ['Insultos não resolvem nada, {you}. Esperava mais.', 'Isso foi uma ofensa, e foi ouvida por toda a corte.'], soft: ['Ofender-me assim… justo vós? Estou magoado, {you}.', 'Entre amigos, "{quote}" pesa em dobro. Retirai.'] },
  threat: { hard: ['Ameaças? {short} já viu exércitos maiores que o vosso. Tentai.', 'Falais de destruir, mas esquecei: nós também temos lanças.'], mid: ['Ameaçar não é diplomacia. Reconsiderai.', 'Prefiro acreditar que foi exagero. Prosseguireis assim?'], soft: ['Ameaças entre amigos? Que triste fim de tarde.', 'Não creio que falais sério, {you}. Dizei que não.'] },
  apology: { hard: ['Desculpas… vindas tarde. Mas ouvi-vos.', 'Palavras de perdão são um começo — só um começo.'], mid: ['Aceito as desculpas. Recomecemos.', 'Reconhecer um erro é raro. Respeito isso.'], soft: ['Perdoado, {you}! Amigos tropeçam, e depois seguem.', 'Seu pedido me comove. Esqueçamos isso.'] },
  inquiry: { hard: ['Meu reino vai como sempre foi: de pé, apesar de vós.', 'Perguntais por cortesia ou por espionagem?'], mid: ['{short} segue em frente. Ainda não vos devo explicações, mas agradeço a pergunta.', 'Tivemos dias melhores e piores. E o vosso reino?'], soft: ['{short} vai bem, graças aos deuses e a bons vizinhos como vós!', 'O povo está animado. E por aí, {you}, como vão as coisas?'] },
  joke: { hard: ['Não vejo graça alguma.', 'Guardai o humor para quem vos aprecia.'], mid: ['Hah! Quase me fez sorrir.', 'Tenho humor para boas piadas, esta quase foi.'], soft: ['Haha! Sempre sabeis me alegrar, {you}.', 'Boa! Contarei esta à corte.'] },
  question: { hard: ['Perguntas, perguntas… e eu devo respostas a quem?', 'Se queríeis resposta, deveríeis ter melhores modos.'], mid: ['Boa pergunta. Posso pensar a respeito, se for importante.', 'Não tenho resposta pronta, mas gostaria de saber mais.'], soft: ['Hmm, boa pergunta, {you}. Posso refletir sobre isso.', 'Conversemos mais sobre isso — gosto de vossas perguntas.'] },
  unknown: { hard: ['Dizeis "{snippet}"… e esperais que eu leve a sério?', 'Não vejo propósito em "{snippet}". Sede claro.'], mid: ['Sobre "{snippet}" — entendi em parte. Podeis esclarecer o que desejais de {short}?', 'Interessante: "{snippet}". Aonde quereis chegar?'], soft: ['Quanto a "{snippet}", gosto de ouvir vossas ideias, {you}. Dizei mais.', '"{snippet}"… fascinante! Mas o que propondes, de fato?'] },
  marriage: { hard: ['Casamento? Entre nossas casas, só depois que houver confiança.', 'Falar em casamento com quem nos ameaça? Impossível.'], mid: ['Um casamento entre casas… é assunto sério. Primeiro, estreitemos nossa confiança. Quando for a hora, a aba Dinastia ajuda nisso.', 'Interessante proposta. Precisaria de mais laços para considerar.'], soft: ['Casamento entre nossas casas! Seria uma honra… Procurai-me na Diplomacia e formalizemos.', 'Que ideia deliciosa! Os dois povos celebrariam. Formalizai o pedido na Diplomacia, {you}.'] },
  bye: { hard: ['Pelo menos nisso concordamos. Ide.', 'Que a porta vos conduza para fora.'], mid: ['Até breve, {you}. Que a conversa renda frutos.', 'Despeço-me cordialmente.'], soft: ['Até logo, meu amigo! Voltai quando quiserdes.', 'Que os deuses guiem vossa estrada, {you}!'] },
  // acordos
  war_refuse_treaty: { hard: ['Falar de {deal} em plena guerra? Primeiro silenciemos as armas.', 'Não há {deal} entre quem se mata. Peça a paz antes.'], mid: ['Em guerra não se firma {deal}. Primeiro a paz, depois falamos.'], soft: ['Gostaria muito de {deal}, mas estamos em guerra. Cessemos o fogo primeiro.'] },
  accept_deal: { hard: ['…Está bem. Que seja {deal}. Mas ficarei de olho em vós.', 'Aceito {deal}, não por simpatia — por conveniência.'], mid: ['{deal}? Parece-me razoável. A cerimônia custa {cost} de ouro; selamos?', 'Concordo com {deal}. Apenas as despesas da cerimônia ({cost} de ouro).'], soft: ['Com prazer! {deal} é um passo excelente. Custos da cerimônia: {cost} de ouro. Selamos?', 'Sim, sim, sim! {deal}! Só falta a assinatura ({cost} de ouro).'] },
  accept_free: { hard: ['…Está bem. Que seja {deal}. Mas ficarei de olho em vós.'], mid: ['{deal}? Razoável. Selamos agora, sem custo.'], soft: ['Com prazer! {deal} sem custo, entre amigos!'] },
  refuse_deal: { hard: ['{deal}? Nem em sonhos. Nossa confiança é insuficiente — e vós sabeis por quê.', 'Recuso {deal}. Reconstruí a relação primeiro.'], mid: ['{deal} ainda é cedo. Preciso de mais confiança antes de assinar. Conversemos mais, ou enviai um gesto de boa vontade.', 'Agradeço a proposta de {deal}, mas ainda não confio o bastante.'], soft: ['Quase, {you}! Mas para {deal} ainda preciso de um pouco mais de confiança. Sigamos conversando — estamos perto!'] },
  deal_known: { hard: ['Já temos {deal}. Contentai-vos.'], mid: ['Já firmamos {deal}; continua valendo.'], soft: ['Já temos {deal}, meu amigo — e funciona às mil maravilhas!'] },
  peace_not_at_war: { hard: ['Paz? Não estamos em guerra… ainda.'], mid: ['Mas já estamos em paz, {you}. Falais de outra coisa?'], soft: ['Estamos em paz, graças aos deuses! Quereis algo mais firme — um pacto?'] },
  peace_counter: { hard: ['Paz formal, ainda não. Mas um cessar-fogo de 30 dias… aceito. Para que o sangue pare de correr.'], mid: ['A paz plena ainda é cedo. Um cessar-fogo de 30 dias, sim.'], soft: ['A paz plena vem logo; por ora, um cessar-fogo.'] },
  peace_refuse: { hard: ['Paz? Jamais com quem fez o que fizestes. Meu povo ainda sangra, e meu orgulho ainda dói.', 'Não. Nem cessar-fogo. A guerra continua até haver arrependimento — de verdade.'], mid: ['Ainda não, {you}. Peço um gesto — desculpas, presente, ajuda — antes de pensar em paz.'], soft: ['Quero a paz, mas meu conselho recusa por ora. Um gesto vosso, e eu convenço a corte.'] },
  war_by_you: { hard: ['Guerra? Excelente. Estávamos mesmo esperando um pretexto.', 'Então é guerra! Que os deuses julguem quem a quis.'], mid: ['Guerra… Lamento profundamente. Que seja, então.'], soft: ['Guerra?! Entre nós? Que pena, {you}. Vós a quisestes.'] },
  war_failed: { hard: ['Vossa corte hesita? Que fraqueza. Voltai quando decidirdes.'], mid: ['Declarar guerra exige que vosso governo concorde, parece. Voltai quando decidirdes.'], soft: ['Vossa corte não aprovou — melhor assim, meu amigo.'] },
  war_by_me: { hard: ['CHEGA! Por este insulto, {short} declara GUERRA a vós. Mensageiros, cavalos!', 'Já aguentei demais. A guerra é entre nós — que vossos deuses vos protejam.'], mid: ['Cheguei ao fim da paciência. {short} declara guerra.'], soft: ['Não esperava dizer isto… mas é guerra, {you}.'] },
  war_already: { hard: ['Já estamos em guerra, tolo. Ou esquecestes?'], mid: ['Já estamos em guerra, {you}. Falai de paz ou de batalha.'], soft: ['Já estamos em guerra, e é isso que me entristece.'] },
  gift_ok: { hard: ['…Um presente? Seria um suborno? Aceito. Mas não compra tudo.', 'Hum. {n} de ouro. Aceito — sem prometer nada.'], mid: ['Recebo {n} de ouro como gesto de boa vontade. Obrigado.', 'Generoso. Aceito de bom grado os {n}.'], soft: ['{n} de ouro! Que generosidade, {you}! Não esquecerei.', 'Vosso presente é maior do que o valor. Obrigado, amigo.'] },
  gift_nogold: { hard: ['Prometer o que não tendes? Típico.'], mid: ['Vosso cofre não tem esse valor, {you}. Reconsiderai.'], soft: ['Gentileza vossa — mas vosso cofre não comporta isso. Doai o que puderdes.'] },
  gift_none: { hard: ['Oferecer o quê? Falai claro, ou calai.'], mid: ['Dizei o valor, que enviarei o recibo.'], soft: ['Qual valor ofereceis, {you}? Dizei o número e eu aceito com gratidão.'] },
  help_ok: { hard: ['…Está bem. {res}. Que isto sirva de lição sobre quem tem coração.', 'Dou-vos {res}. Não por vós — por vosso povo.'], mid: ['Está bem: {res}. Que isso ajude.', 'Concedo {res}, como gesto entre reinos.'], soft: ['Claro, {you}! {res}. É para isso que servem os amigos.', 'Vosso pedido foi bem-vindo. {res}, de coração.'] },
  help_no: { hard: ['Pedir ajuda a quem desprezais? Descarado. Não.', 'Nem um centavo. Pedi a quem vos ama.'], mid: ['Não por agora, {you}. Nossa confiança ainda não chega a isso.', 'Desculpai, mas não posso ajudar neste momento.'], soft: ['Gostaria, {you}, mas já ajudei há pouco — o conselho exige um intervalo. Tentai mais adiante.'] },
  help_cd: { hard: ['Já vos ajudei. Chega.'], mid: ['Já vos ajudamos recentemente. Voltai mais adiante.'], soft: ['Já vos ajudei há pouco, meu amigo — mas conversaremos de novo em breve.'] },
  suggest_deal: { hard: [], mid: ['Aliás, penso que um {deal} serviria bem a ambos. Que dizeis? (custa {cost} de ouro)'], soft: ['E aproveitando, {you}: que tal um {deal}? Eu gostaria muito. ({cost} de ouro)'] },
  ends_angry: { hard: ['Chega. Guardas, acompanhai este visitante até a saída. Estamos conversados.', 'Esta audiência acabou. Não me procureis tão cedo.'], mid: ['Esta conversa não está levando a lugar algum. Encerro a audiência.'], soft: ['Estou triste com isso. Peço licença: encerro a conversa.'] },
  ends_patience: { hard: ['Já ouvi o bastante. A audiência termina aqui.'], mid: ['Já falamos bastante hoje. Voltai quando houver algo novo.'], soft: ['Foi uma ótima conversa, {you}! Mas meu conselho me chama. Até breve!'] },
};
const FLAVOR = {
  militarista: { hard: ['Aço fala mais alto que palavras.', 'Meus capitães estão inquietos.'], mid: ['Um soldado prefere a franqueza.', 'Fala direta é o que respeito.'], soft: ['Um aliado fiel vale mais que mil lanças.', 'Cavalgaríamos lado a lado, se preciso.'] },
  expansionista: { hard: ['As fronteiras de {short} crescem — e podem crescer sobre vós.', 'Nossa fome de terras é antiga.'], mid: ['Um reino que não cresce, apodrece. Pensai nisso.', 'Há muito mundo a conquistar. Talvez junto.'], soft: ['Juntos, que reinos nos resistiriam?', 'O mapa é grande demais para um só.'] },
  mercantil: { hard: ['Tudo tem preço — inclusive o perdão.', 'Contas se acertam; guerras custam caro demais.'], mid: ['Em primeiro lugar, bons negócios.', 'O ouro costuma vencer onde a espada falha.'], soft: ['Amizade é o melhor investimento.', 'Nossos mercadores sorriem sempre que vos citam.'] },
  diplomatico: { hard: ['Mesmo a hostilidade pode ser educada.', 'Há sempre uma saída — mesmo para vós.'], mid: ['A boa conversa é a maior arma.', 'Quem escuta, ganha.'], soft: ['A palavra bem dita constrói pontes.', 'A paz é obra de paciência — e de amigos.'] },
  isolacionista: { hard: ['Preferiria ser deixado em paz.', 'O melhor vizinho é o que não bate à porta.'], mid: ['Valorizo meu sossego.', 'Pouca conversa, pouca confusão.'], soft: ['Raramente digo isso, mas gosto de vossa companhia.', 'Convosco, até um recluso fala.'] },
};
const REG_REACT = { hostil: 'neg', frio: 'neg', neutro: 'neu', caloroso: 'pos', devoto: 'pos' };

function fill(s, v) { return s.replace(/\{(\w+)\}/g, (_m, k) => (v[k] != null ? v[k] : '')); }
function say(key, reg, v, seed) { const b = BODY[key]; if (!b) return ''; const arr = b[tierOf(reg)] && b[tierOf(reg)].length ? b[tierOf(reg)] : (b.mid && b.mid.length ? b.mid : b.hard || b.soft || []); return arr.length ? fill(pickBy(arr, seed), v) : ''; }
// respostas que já são, por si, a reação (aceitar, recusar, conceder...) não levam a abertura de humor: ficaria "Com prazer! Claro!"
const NO_OPEN = new Set(['help_ok', 'help_no', 'help_cd', 'accept_deal', 'accept_free', 'refuse_deal', 'deal_known', 'war_refuse_treaty', 'peace_refuse', 'peace_counter', 'peace_not_at_war', 'war_by_you', 'war_by_me', 'war_failed', 'war_already', 'gift_ok', 'gift_nogold', 'gift_none', 'ends_angry']);
function compose({ reg, u, key, v, seed, tonePlayer, withFlavor, lastFlavor }) {
  const react = tonePlayer; // pos/neg/neu: como o jogador falou
  const open = NO_OPEN.has(key) ? '' : pickBy(OPEN[reg][react], seed + 1);
  const body = say(key, reg, v, seed + 2);
  const fls = FLAVOR[v.personality || 'expansionista'][tierOf(reg)]; let fl = withFlavor ? pickBy(fls, seed + 3) : '';
  if (fl && fl === lastFlavor) fl = fls.length > 1 ? fls[(fls.indexOf(fl) + 1) % fls.length] : '';
  compose.last = fl;
  return fill([open, body, fl].filter(Boolean).join(' '), v).replace(/\s+/g, ' ').trim();
}

/* ============================================================ 5. ACORDOS / EFEITOS REAIS */
const DEAL_FROM_INTENT = { alliance: 'alianca', defense: 'defesa', nonagg: 'nao_agressao', freetrade: 'livre_comercio', trade: 'comercial', science: 'cientifico', culture: 'cultural', passage: 'passagem', border: 'fronteira' };
function dealView(type) { const def = D.TREATY_TYPES[type]; return def ? { type, name: def.name, icon: def.icon, cost: def.cost, days: def.days, desc: def.desc } : null; }
function applyDeal(kid, aiId, type) {
  const def = D.TREATY_TYPES[type]; if (!def) throw new Error('Acordo inválido.');
  const ai = aiRow(aiId); const rel = ensureRel(kid, aiId); const day = kday(kid);
  if (def.onlyAtWar && !rel.at_war) throw new Error('Este acordo só vale durante uma guerra.');
  const active = db.prepare("SELECT 1 FROM treaties WHERE kingdom_id = ? AND ai_kingdom_id = ? AND type = ? AND status = 'ativo'").get(kid, aiId, type);
  if (active) throw new Error('Este tratado já está em vigor.');
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold;
  if (gold < def.cost) throw new Error(`Custo da cerimônia: ${def.cost} de ouro (você tem ${Math.floor(gold)}).`);
  db.transaction(() => {
    if (def.cost) db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(def.cost, kid);
    db.prepare('INSERT INTO treaties (kingdom_id, ai_kingdom_id, type, started_day, deadline_day) VALUES (?,?,?,?,?)').run(kid, aiId, type, day, def.days ? day + def.days : null);
    if (type === 'paz') { db.prepare('UPDATE diplomacy_relations SET at_war = 0 WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(kid, aiId); db.prepare('UPDATE diplomacy_state SET wars_ended = wars_ended + 1 WHERE kingdom_id = ?').run(kid); }
    if (type === 'cessar_fogo') db.prepare('UPDATE diplomacy_relations SET at_war = 0 WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(kid, aiId);
    db.prepare('UPDATE diplomacy_state SET treaties_signed = treaties_signed + 1 WHERE kingdom_id = ?').run(kid);
  })();
  X().adjustRelation(kid, aiId, { trust: type === 'alianca' ? 8 : 3, respect: 3 });
  try { R().record(kid, aiId, 'tratado', type); } catch (_e) { /* memória opcional */ }
  hist(kid, day, def.icon, `${def.name} firmado em conversa com ${ai.name}.`);
  return { message: `${def.name} firmado com ${ai.name}${def.days ? ` — válido por ${def.days} dias` : ''}.` };
}
// o soberano aceita, recusa ou contra-propõe um tratado?
function judgeDeal(type, facts, mood) {
  const def = D.TREATY_TYPES[type];
  if (facts.atWar && !def.onlyAtWar) return { ok: false, why: 'guerra' };
  if (facts.treaties.includes(type)) return { ok: false, why: 'ja' };
  if (def.onlyAtWar && !facts.atWar) return { ok: false, why: 'sem_guerra' };
  if (def.onlyAtWar) {
    if (facts.refusesPeace && type === 'paz') return { ok: false, why: 'rancor' };
    const need = type === 'paz' ? -20 : -40; // paz plena exige mais boa vontade que um cessar-fogo
    if (facts.refusesPeace) return { ok: false, why: 'rancor' };
    if (mood >= need) return { ok: true };
    if (type === 'paz' && mood >= -40) return { ok: false, why: 'contra', counter: 'cessar_fogo' };
    return { ok: false, why: 'rancor' };
  }
  const p = PERS[facts.personality] || PERS.expansionista;
  const bonus = (type === 'alianca' || type === 'defesa') ? (p.alliance - 1) * 8 : (['comercial', 'livre_comercio'].includes(type) ? (p.trade - 1) * 8 : 0);
  const effective = facts.trust + mood * 0.25 + bonus - (facts.st.net < 0 ? Math.min(10, -facts.st.net * 0.3) : 0);
  const need = Math.max(0, def.minTrust - 5); // a conversa ajuda: 5 pontos de folga em relação à aba Tratados
  return effective >= need ? { ok: true } : { ok: false, why: 'confianca', need: Math.round(need), have: Math.round(effective) };
}

/* ============================================================ 6. SUGESTÕES (as 3 respostas prontas) */
function suggest(kid, aiId, talk, facts, c) {
  const seed = talk.id * 13 + talk.turns * 7; const reg = registerOf(talk.mood, facts.atWar); const you = c.you; const them = c.them;
  const S = (label, text, tone) => ({ label, text, tone });
  const flags = JSON.parse(talk.flags_json || '{}');
  const kind = (arr) => pickBy(arr, seed);
  const out = [];
  if (talk.turns === 0) {
    if (facts.atWar) {
      out.push(S('🕊️ Propor cessar-fogo', kind(['Majestade, há sangue demais derramado. Proponho um cessar-fogo.', 'Vim propor o fim dos combates. Já basta de mortes.']), 'cordial'));
      out.push(S('🤝 Pedir paz', kind(['Peço paz entre nossos reinos. Podemos reparar o que houve.', 'Estou aqui para conversar sobre a paz, sem rancor.']), 'neutro'));
      out.push(S('🔥 Exigir rendição', kind(['Rendei-vos agora, ou sereis esmagados por nossos exércitos!', 'Vosso reino é fraco. Ajoelhai-vos ou pereceis.']), 'hostil'));
    } else if (reg === 'hostil' || reg === 'frio') {
      out.push(S('🙏 Pedir desculpas', kind(['Lamento nossos desentendimentos. Quero reparar nossa relação.', 'Peço perdão pelo que houve. Recomecemos?']), 'cordial'));
      out.push(S('🤝 Propor não agressão', kind(['Proponho um pacto de não agressão entre nossos reinos.', 'Que tal jurarmos não atacar um ao outro?']), 'neutro'));
      out.push(S('😠 Provocar', kind(['Vosso reino é patético, e todos sabem disso.', 'Ouvi dizer que vossos soldados são covardes.']), 'hostil'));
    } else {
      out.push(S('👋 Cumprimentar', kind([`Saudações, Majestade! Admiro a prosperidade de ${them.short}.`, `Salve, ${them.name}! Vim em paz e com boas intenções.`]), 'caloroso'));
      out.push(S('🤝 Propor parceria', kind(['Proponho uma parceria comercial entre nossos reinos.', 'Que tal um tratado comercial? Nossos mercadores agradeceriam.']), 'cordial'));
      out.push(S('⚔️ Falar de aliança', kind(['Quero propor uma aliança entre nossos reinos.', 'Um pacto de defesa mútua nos protegeria a ambos.']), 'neutro'));
    }
    return out;
  }
  const last = talk.lastIntent || '';
  if (talk.pending) { // há um acordo pendente na mesa: respostas dão sentido ao diálogo
    out.push(S('✅ Agradecer', 'Agradeço a sensatez, Majestade.', 'caloroso')); out.push(S('💬 Negociar outra coisa', 'Antes de assinar, posso fazer outra proposta?', 'neutro')); out.push(S('🙄 Zombar', 'Não esperava que fosseis tão fácil de convencer.', 'frio'));
    return out;
  }
  if (facts.atWar) {
    out.push(S('🕊️ Propor cessar-fogo', kind(['Aceitais um cessar-fogo de 30 dias?', 'Baixemos as armas. Um cessar-fogo nos faria bem.']), 'cordial'));
    out.push(S('🎁 Oferecer presente', 'Envio 150 de ouro como gesto de boa vontade.', 'cordial'));
    out.push(S('💢 Ameaçar', kind(['Cuidado, ou nossos exércitos vão invadir vossas terras!', 'Última chance: aceitai a paz ou sereis destruídos.']), 'hostil'));
  } else if (reg === 'hostil' || reg === 'frio') {
    out.push(S('🙏 Desculpar-se', 'Reconheço meus erros. Peço perdão de coração.', 'cordial'));
    out.push(S('🎁 Oferecer presente', 'Aceitai 100 de ouro como presente de reconciliação.', 'cordial'));
    out.push(S('😤 Rebater', kind(['Não aceitarei ser desrespeitado. Medi vossas palavras.', 'Se quereis guerra, tereis guerra.']), 'hostil'));
  } else {
    const have = new Set(facts.treaties); const opts = [];
    if (!have.has('comercial') && !have.has('livre_comercio')) opts.push(S('💰 Parceria comercial', 'Que tal um tratado comercial, para nossos mercadores prosperarem?', 'cordial'));
    else if (!have.has('livre_comercio')) opts.push(S('🛒 Livre comércio', 'Podemos zerar as tarifas com um tratado de livre comércio?', 'cordial'));
    if (!have.has('nao_agressao')) opts.push(S('🤝 Não agressão', 'Proponho um pacto de não agressão entre nossos reinos.', 'neutro'));
    if (!have.has('alianca') && facts.trust >= 50) opts.push(S('⚔️ Aliança', 'Quero propor uma aliança entre nossos reinos.', 'neutro'));
    if (!have.has('defesa') && facts.trust >= 55) opts.push(S('🛡️ Defesa mútua', 'Um pacto de defesa mútua protegeria nossos povos.', 'neutro'));
    if (!have.has('cultural')) opts.push(S('🎭 Intercâmbio cultural', 'Gostaria de um intercâmbio cultural entre nossas cortes.', 'caloroso'));
    if (!have.has('cientifico')) opts.push(S('🔬 Troca de saberes', 'Nossos sábios poderiam trocar conhecimento. Que acha?', 'cordial'));
    opts.push(S('🙋 Pedir ajuda', 'Poderíeis nos ajudar com um pouco de ouro? Retribuiremos.', 'neutro'));
    opts.push(S('💬 Perguntar do reino', `Como vai ${them.short}? Contai-me novidades.`, 'caloroso'));
    opts.push(S('🎁 Presentear', 'Aceitai 200 de ouro como presente de amizade.', 'caloroso'));
    // 2 propostas diferentes + 1 hostil/atrevida ou de despedida
    const pool = opts.filter((o) => !last || !o.text.toLowerCase().includes(last)); const a = pickBy(pool, seed), b = pool[(Math.abs(seed) + 3) % pool.length] === a ? pool[(Math.abs(seed) + 4) % pool.length] : pool[(Math.abs(seed) + 3) % pool.length];
    out.push(a, b === a ? pool[0] : b);
    out.push(talk.turns >= 3 ? S('👋 Despedir-se', 'Foi uma boa conversa. Até logo, Majestade.', 'caloroso') : S('😠 Provocar', kind(['Vosso reino é fraco e todos sabem.', 'Sois um governante medíocre, para dizer a verdade.']), 'hostil'));
  }
  // garante 3 respostas distintas
  const seen = new Set(); return out.filter((o) => { if (seen.has(o.text)) return false; seen.add(o.text); return true; }).slice(0, 3);
}

/* ============================================================ 7. O TURNO */
const parse = (s, d) => { try { return JSON.parse(s); } catch { return d; } };
function getRow(kid, id) { ensureTables(); const t = db.prepare('SELECT * FROM diplo_talks WHERE id = ? AND kingdom_id = ?').get(id, kid); if (!t) { const e = new Error('Conversa não encontrada.'); e.status = 404; throw e; } return t; }
function view(kid, row) {
  const c = cast(kid, row.ai_id); const facts = relationFacts(kid, row.ai_id); const msgs = parse(row.msgs_json, []); const flags = parse(row.flags_json, {});
  const pending = parse(row.pending_json, null);
  const reg = registerOf(row.mood, facts.atWar);
  const talk = { ...row, pending, lastIntent: flags.lastIntent };
  const open = row.status === 'aberta';
  const mapOf = (r) => r.status === 'aberta';
  return {
    id: row.id, aiId: row.ai_id, status: row.status, day: row.day, turns: row.turns, maxTurns: MAX_TURNS, turnsLeft: Math.max(0, MAX_TURNS - row.turns),
    mood: Math.round(row.mood), moodStart: Math.round(row.mood_start), register: reg, moodLabel: MOOD_LABEL[reg], atWar: facts.atWar, scene: facts.atWar ? 'guerra' : (reg === 'hostil' || reg === 'frio') ? 'tenso' : (reg === 'caloroso' || reg === 'devoto') ? 'festivo' : 'salao',
    you: c.you, them: { ...c.them, personalityLabel: PLABEL[c.them.personality] || c.them.personality },
    relation: { trust: Math.round(facts.trust), respect: Math.round(facts.respect), fear: Math.round(facts.fear), atWar: facts.atWar, treaties: facts.treaties.map((t) => (D.TREATY_TYPES[t] || {}).name || t), warDays: facts.warDays },
    messages: msgs, pending, outcome: row.outcome,
    suggestions: open && !(talk.turns >= MAX_TURNS) ? suggest(kid, row.ai_id, talk, facts, c) : [],
  };
}
function blockInfo(kid, aiId) { const s = stateOf(kid, aiId); const day = kday(kid); return s.blocked_until > day ? { blocked: true, until: s.blocked_until, daysLeft: s.blocked_until - day } : { blocked: false }; }

function overviewFor(kid, aiId) {
  ensureTables(); const ai = aiRow(aiId); if (!ai) { const e = new Error('Reino não encontrado.'); e.status = 404; throw e; }
  const open = db.prepare("SELECT * FROM diplo_talks WHERE kingdom_id = ? AND ai_id = ? AND status = 'aberta' ORDER BY id DESC LIMIT 1").get(kid, aiId);
  const b = blockInfo(kid, aiId); const c = cast(kid, aiId); const facts = relationFacts(kid, aiId);
  const last = db.prepare("SELECT id, day, outcome, mood, mood_start FROM diplo_talks WHERE kingdom_id = ? AND ai_id = ? AND status != 'aberta' ORDER BY id DESC LIMIT 1").get(kid, aiId);
  return { aiId, you: c.you, them: { ...c.them, personalityLabel: PLABEL[c.them.personality] || c.them.personality }, block: b, open: open ? view(kid, open) : null, last: last || null, mood: Math.round(initialMood(facts)), atWar: facts.atWar };
}

function start(kid, aiId) {
  ensureTables(); const ai = aiRow(aiId); if (!ai) { const e = new Error('Reino não encontrado.'); e.status = 404; throw e; }
  try { if (require('./dominion').isConquered(kid, aiId)) throw new Error(`${ai.name} foi conquistado: já não há um soberano para conversar.`); } catch (e) { if (/conquistado/.test(e.message)) throw e; }
  const b = blockInfo(kid, aiId); if (b.blocked) throw new Error(`${cast(kid, aiId).them.name} recusa-se a receber vocês por mais ${b.daysLeft} dia(s), depois da última briga.`);
  const prev = db.prepare("SELECT * FROM diplo_talks WHERE kingdom_id = ? AND ai_id = ? AND status = 'aberta'").all(kid, aiId); for (const p of prev) finish(kid, p, 'saiu');
  const facts = relationFacts(kid, aiId); const c = cast(kid, aiId); const day = kday(kid); const mood = initialMood(facts);
  const reg = registerOf(mood, facts.atWar);
  const v = { you: c.you.name, short: c.them.short, personality: c.them.personality, kingdom: c.them.kingdom };
  const seed = hashStr(`${kid}:${aiId}:${day}`) % 100000;
  let greet;
  if (facts.atWar) greet = pickBy([`Então ousais vir falar comigo em plena guerra, {you}? Falai, e que seja rápido: ${facts.warDays > 0 ? facts.warDays + ' dia(s) de guerra já bastam' : 'a guerra mal começou, e já cansa'}.`, `Um mensageiro de {kingdom}? Em meio ao fogo? Falai — e esperai que eu escute.`], seed);
  else if (reg === 'hostil') greet = pickBy(['Vós, de novo. Não esqueci o que fizestes. Dizei o que quereis.', 'Não costumo receber desafetos. Vossa sorte é eu estar curioso.'], seed);
  else if (reg === 'frio') greet = pickBy(['Saudações. Sede breve — nossa relação anda fria.', 'Recebo-vos, {you}, mas sem grandes alegrias.'], seed);
  else if (reg === 'neutro') greet = pickBy(['Saudações, {you}. Em que posso servir ao vosso reino?', 'Sede bem-vindo à corte de {short}. O que vos traz?'], seed);
  else if (reg === 'caloroso') greet = pickBy(['{you}! Que alegria ver-vos! Entrai, entrai.', 'Meu bom vizinho! Sede bem-vindo a {short}.'], seed);
  else greet = pickBy(['Meu irmão de reino! Meu coração se alegra de vos receber.', '{you}! Há poucos a quem eu abra a casa assim. Falai à vontade.'], seed);
  greet = fill(greet, { ...v, kingdom: c.them.short });
  const msgs = [{ who: 'them', text: greet, mood: mood, emo: emotionOf(reg, 'greet'), at: Date.now() }];
  const info = db.prepare('INSERT INTO diplo_talks (kingdom_id, ai_id, day, mood, mood_start, msgs_json, flags_json) VALUES (?,?,?,?,?,?,?)').run(kid, aiId, day, mood, mood, JSON.stringify(msgs), JSON.stringify({}));
  return { talk: view(kid, getRow(kid, info.lastInsertRowid)) };
}
function emotionOf(reg, intent) { if (['threat', 'insult', 'war_declare'].includes(intent) && reg !== 'devoto') return reg === 'caloroso' ? 'surpreso' : 'raiva'; if (reg === 'hostil') return 'raiva'; if (reg === 'frio') return 'serio'; if (reg === 'neutro') return 'neutro'; return intent === 'joke' ? 'riso' : 'feliz'; }
function playerEmotion(u) { return u.tag === 'hostil' ? 'raiva' : u.tag === 'frio' ? 'serio' : u.tag === 'caloroso' || u.tag === 'cordial' ? 'feliz' : 'neutro'; }

function say_(kid, id, rawText) {
  const row = getRow(kid, id); if (row.status !== 'aberta') throw new Error('Esta conversa já terminou. Inicie outra.');
  const text = String(rawText || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, MAX_TEXT); if (!text) throw new Error('Escreva ou escolha uma resposta.');
  if (row.turns >= MAX_TURNS) throw new Error('O soberano já não tem paciência para continuar.');
  const aiId = row.ai_id; const c = cast(kid, aiId); const facts = relationFacts(kid, aiId); const flags = parse(row.flags_json, {}); const msgs = parse(row.msgs_json, []);
  const u = understand(text); const effects = []; const day = kday(kid);
  const dMood = moodDelta(u, facts); let mood = clamp(row.mood + dMood, -100, 100);
  if (u.tag === 'hostil' && !['insult', 'threat', 'war_declare'].includes(u.intent)) flags.hostile = (flags.hostile || 0) + 1;
  if (['insult', 'threat', 'war_declare'].includes(u.intent)) flags.hostile = (flags.hostile || 0) + 1; else if (u.tone > 0.5) flags.hostile = Math.max(0, (flags.hostile || 0) - 1);
  let pending = null; let key = u.intent; let ended = false; let endKind = ''; const nowFacts = facts;
  const seed = hashStr(`${id}:${row.turns}:${u.text}`);
  let reg = registerOf(mood, nowFacts.atWar);
  const v = { you: c.you.name, short: c.them.short, kingdom: c.them.kingdom, quote: u.quote || 'isso', snippet: u.snippet, personality: c.them.personality, n: '' };
  const fx = (icon, text2, kind) => effects.push({ icon, text: text2, kind: kind || 'info' });
  let aiWar = false, warByYou = false, dealEvent = null;

  // ---- intenções com efeito de verdade ----
  if (u.intent === 'war_declare') {
    if (nowFacts.atWar) key = 'war_already';
    else {
      try { X().declareWar(kid, aiId); key = 'war_by_you'; warByYou = true; fx('⚔️', `Guerra declarada contra ${c.them.kingdom}!`, 'guerra'); mood = Math.min(mood, -60); nowFacts.atWar = true; } catch (e) { key = 'war_failed'; fx('⚠️', e.message, 'aviso'); }
    }
  } else if (['peace', 'ceasefire'].includes(u.intent)) {
    if (!nowFacts.atWar) key = 'peace_not_at_war';
    else {
      const want = u.intent === 'ceasefire' ? 'cessar_fogo' : 'paz'; let j = judgeDeal(want, nowFacts, mood);
      if (j.ok) { pending = dealView(want); key = 'accept_deal'; v.deal = `${pending.icon} ${pending.name}`; v.cost = pending.cost; if (!pending.cost) key = 'accept_free'; }
      else if (j.counter) { pending = dealView(j.counter); key = 'peace_counter'; v.deal = pending.name; }
      else { key = 'peace_refuse'; }
    }
  } else if (DEAL_FROM_INTENT[u.intent]) {
    let type = DEAL_FROM_INTENT[u.intent];
    if (u.intent === 'trade' && /livre|tarifa/.test(u.norm)) type = 'livre_comercio';
    if (u.intent === 'alliance' && /defesa|proteg/.test(u.norm)) type = 'defesa';
    const j = judgeDeal(type, nowFacts, mood); const dv = dealView(type);
    v.deal = `${dv.icon} ${dv.name}`; v.cost = dv.cost;
    if (j.ok) { pending = dv; key = dv.cost ? 'accept_deal' : 'accept_free'; }
    else if (j.why === 'guerra') key = 'war_refuse_treaty'; else if (j.why === 'ja') key = 'deal_known'; else key = 'refuse_deal';
  } else if (u.intent === 'gift') {
    const amt = u.amount && u.amount >= 10 ? Math.min(u.amount, 5000) : null;
    if (!amt) key = 'gift_none';
    else {
      const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold;
      if (gold < amt) key = 'gift_nogold';
      else {
        const r = X().sendGift(kid, aiId, 'ouro', amt); key = 'gift_ok'; v.n = amt; fx('🎁', `Presente de ${amt} de ouro entregue. ${r.message}`, 'bom');
        mood = clamp(mood + Math.min(22, 6 + amt / 60) * ((PERS[nowFacts.personality] || PERS.expansionista).gift), -100, 100);
      }
    }
  } else if (u.intent === 'ask_help') {
    const st = stateOf(kid, aiId); const ok = mood >= 15 && nowFacts.trust >= 40 && !nowFacts.atWar;
    if (day - st.last_grant_day < GRANT_GAP) key = 'help_cd';
    else if (ok && !flags.granted) {
      const res = /comida|fome|pao|graos|cesta/.test(u.norm) ? 'food' : /madeira|lenha/.test(u.norm) ? 'wood' : /pedra/.test(u.norm) ? 'stone' : /ferro/.test(u.norm) ? 'iron' : 'gold';
      const amt = res === 'gold' ? 60 + Math.round((hashStr(`${id}${row.turns}`) % 120) * (0.6 + mood / 250)) : 80 + (hashStr(`${id}${row.turns}`) % 120);
      E().applyEffectToKingdom(kid, { [res]: amt }); db.prepare('UPDATE diplo_talk_state SET last_grant_day = ? WHERE kingdom_id = ? AND ai_id = ?').run(day, kid, aiId); flags.granted = true;
      const nameR = { gold: 'ouro', food: 'comida', wood: 'madeira', stone: 'pedra', iron: 'ferro' }[res]; v.res = `${amt} de ${nameR}`; key = 'help_ok'; fx('🤲', `Recebido: +${amt} de ${nameR}.`, 'bom');
      mood = clamp(mood - 2, -100, 100);
    } else key = 'help_no';
  }

  // ---- guerra iniciada PELA IA ----
  if (!nowFacts.atWar && !warByYou && mood <= -65 && (flags.hostile || 0) >= 2 && ['insult', 'threat', 'war_declare', 'unknown', 'question'].includes(u.intent) && (u.tag === 'hostil' || u.tag === 'frio')) {
    const day2 = day; try {
      db.transaction(() => {
        db.prepare('UPDATE diplomacy_relations SET at_war = 1, war_started_day = ?, wars_count = wars_count + 1 WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(day2, kid, aiId);
        db.prepare("UPDATE treaties SET status = 'quebrado', broken_day = ? WHERE kingdom_id = ? AND ai_kingdom_id = ? AND status = 'ativo' AND type != 'cessar_fogo'").run(day2, kid, aiId);
      })();
      X().adjustRelation(kid, aiId, { trust: -15 }); hist(kid, day2, '⚔️', `${c.them.kingdom} declarou guerra depois de uma conversa que azedou.`);
      aiWar = true; key = 'war_by_me'; nowFacts.atWar = true; pending = null; ended = true; endKind = 'guerra'; fx('⚔️', `${c.them.kingdom} DECLAROU GUERRA!`, 'guerra'); mood = -100;
    } catch (_e) { /* mantém a conversa */ }
  }

  reg = registerOf(mood, nowFacts.atWar);
  // ---- a IA propõe algo por conta própria quando está bem disposta ----
  let proposeNote = '';
  if (!pending && !ended && !nowFacts.atWar && mood >= 45 && !flags.proposed && row.turns >= 2 && !['bye'].includes(u.intent) && u.tone >= 0) {
    const have = new Set(nowFacts.treaties); const wants = ({ mercantil: ['comercial', 'livre_comercio'], militarista: ['defesa', 'alianca'], diplomatico: ['nao_agressao', 'cultural'], expansionista: ['alianca', 'passagem'], isolacionista: ['nao_agressao'] }[nowFacts.personality] || ['nao_agressao']).filter((t) => !have.has(t));
    const pick = wants.find((t) => judgeDeal(t, nowFacts, mood).ok);
    if (pick) { const dv = dealView(pick); pending = dv; flags.proposed = true; v.deal = `${dv.icon} ${dv.name}`; v.cost = dv.cost; proposeNote = say('suggest_deal', reg, v, seed + 9); }
  }

  // ---- fim por briga / paciência ----
  if (!ended && (u.intent === 'bye')) { ended = true; endKind = mood <= -40 ? 'briga' : 'saiu'; }
  if (!ended && mood <= -75 && (dMood < 0 || mood <= -92)) { ended = true; endKind = 'briga'; key = 'ends_angry'; }
  if (!ended && row.turns + 1 >= MAX_TURNS) { ended = true; endKind = endKind || 'cansou'; if (!pending) key = key === 'bye' ? key : key; }

  // ---- compone a fala ----
  let line;
  const tonePlayer = u.tone <= -0.6 ? 'neg' : u.tone >= 0.6 ? 'pos' : 'neu';
  const history = [];
  if (key === 'accept_deal' || key === 'accept_free') line = compose({ reg, u, key, v, seed, tonePlayer, withFlavor: false });
  else line = compose({ reg, u, key: BODY[key] ? key : 'unknown', v, seed, tonePlayer, withFlavor: seed % 3 === 0 && !NO_OPEN.has(key), lastFlavor: flags.lastFlavor }); if (compose.last) flags.lastFlavor = compose.last;
  if (proposeNote) line += ' ' + proposeNote;
  if (nowFacts.atWar && !['war_by_you', 'war_by_me', 'peace_refuse', 'peace_counter', 'accept_deal', 'accept_free', 'war_already'].includes(key) && seed % 4 === 0) line += nowFacts.warDays > 0 ? ` Lembrai: já ${nowFacts.warDays === 1 ? 'é 1 dia' : 'são ' + nowFacts.warDays + ' dias'} de guerra.` : '';
  else if (nowFacts.st.rancor > 30 && ['hostil', 'frio'].includes(reg) && seed % 4 === 1) line += ' Não esqueci vossas ofensas passadas.';
  else if (nowFacts.st.gratitude > 30 && ['caloroso', 'devoto', 'neutro'].includes(reg) && seed % 4 === 1) line += ' Lembro com gratidão de tudo o que fizestes por nós.';
  if (ended && endKind === 'briga' && key !== 'ends_angry' && key !== 'war_by_me' && u.intent !== 'bye') line += ' ' + say('ends_angry', reg, v, seed + 5);
  if (ended && endKind === 'cansou' && !pending) line += ' ' + say('ends_patience', reg, v, seed + 6);
  const turnNo = row.turns + 1;
  msgs.push({ who: 'you', text: u.text, emo: playerEmotion(u), tone: u.tag, at: Date.now() });
  msgs.push({ who: 'them', text: line, emo: emotionOf(reg, u.intent), mood: Math.round(mood), at: Date.now(), intent: u.intent });
  if (msgs.length > 80) msgs.splice(0, msgs.length - 80);
  flags.lastIntent = u.intent;
  db.prepare('UPDATE diplo_talks SET mood = ?, turns = ?, pending_json = ?, flags_json = ?, msgs_json = ? WHERE id = ?').run(mood, turnNo, pending ? JSON.stringify(pending) : null, JSON.stringify(flags), JSON.stringify(msgs), id);
  let result = null;
  if (ended) result = finish(kid, getRow(kid, id), endKind);
  const fresh = getRow(kid, id);
  return { talk: view(kid, fresh), effects, understood: { intent: u.intent, tone: u.tag }, result, aiWar };
}

// confirmar ou recusar o acordo que está na mesa
function decide(kid, id, accept) {
  const row = getRow(kid, id); if (row.status !== 'aberta') throw new Error('Esta conversa já terminou.');
  const pending = parse(row.pending_json, null); if (!pending) throw new Error('Não há nenhum acordo na mesa.');
  const c = cast(kid, row.ai_id); const msgs = parse(row.msgs_json, []); const facts = relationFacts(kid, row.ai_id); const effects = [];
  let mood = row.mood; let result = null;
  if (accept) {
    const j = judgeDeal(pending.type, facts, mood);
    if (!j.ok) { db.prepare('UPDATE diplo_talks SET pending_json = NULL WHERE id = ?').run(id); throw new Error('As condições mudaram: o soberano retirou a oferta.'); }
    const r = applyDeal(kid, row.ai_id, pending.type); effects.push({ icon: pending.icon, text: r.message, kind: pending.type === 'paz' || pending.type === 'cessar_fogo' ? 'paz' : 'tratado', deal: pending.type });
    mood = clamp(mood + 12, -100, 100);
    msgs.push({ who: 'you', text: `Aceito os termos: ${pending.name}.`, emo: 'feliz', at: Date.now() });
    const reg = registerOf(mood, false);
    msgs.push({ who: 'them', text: pickBy({ hostil: ['Está feito. Que dure mais do que a nossa desconfiança.'], frio: ['Está feito. Que seja cumprido por ambos os lados.'], neutro: ['Selado. Que seja proveitoso para os dois reinos.'], caloroso: ['Selado, meu amigo! Que nossas casas prosperem juntas.'], devoto: ['Selado! Que nossos filhos recordem este dia com orgulho!'] }[reg], row.id), emo: 'feliz', at: Date.now(), mood: Math.round(mood), intent: 'deal' });
    const flags = parse(row.flags_json, {}); flags.deals = (flags.deals || 0) + 1;
    db.prepare('UPDATE diplo_talks SET mood = ?, pending_json = NULL, msgs_json = ?, flags_json = ? WHERE id = ?').run(mood, JSON.stringify(msgs), JSON.stringify(flags), id);
  } else {
    mood = clamp(mood - 4, -100, 100);
    msgs.push({ who: 'you', text: 'Prefiro não assinar agora.', emo: 'neutro', at: Date.now() });
    msgs.push({ who: 'them', text: 'Como quiserdes. A oferta pode voltar à mesa quando estiverdes pronto.', emo: 'neutro', at: Date.now(), mood: Math.round(mood), intent: 'deal_no' });
    db.prepare('UPDATE diplo_talks SET mood = ?, pending_json = NULL, msgs_json = ? WHERE id = ?').run(mood, JSON.stringify(msgs), id);
  }
  return { talk: view(kid, getRow(kid, id)), effects, result };
}

// encerra: converte o clima da conversa em mudança de confiança (com teto e intervalo) e, se acabou em briga, bloqueia novas audiências por alguns dias
function finish(kid, row, kind) {
  if (row.status !== 'aberta') return null;
  const aiId = row.ai_id; const day = kday(kid); const st = stateOf(kid, aiId); const c = cast(kid, aiId); const delta = row.mood - row.mood_start; const facts = relationFacts(kid, aiId);
  let trust = 0, note = '';
  if (kind === 'briga' && delta > -3) kind = 'saiu'; // sair de uma conversa que já nasceu azeda não é briga
  if (kind === 'briga' || (delta <= -20 && kind !== 'guerra')) {
    trust = clamp(Math.round(delta / 4), -14, -3); kind = kind === 'guerra' ? 'guerra' : 'briga';
    db.prepare('UPDATE diplo_talk_state SET blocked_until = ? WHERE kingdom_id = ? AND ai_id = ?').run(day + (facts.atWar ? WAR_BLOCK_DAYS : BLOCK_DAYS), kid, aiId);
    note = `A conversa terminou em briga: a confiança de ${c.them.kingdom} caiu ${Math.abs(trust)} e o soberano não receberá você por ${facts.atWar ? WAR_BLOCK_DAYS : BLOCK_DAYS} dias.`;
  } else if (kind === 'guerra') { note = `${c.them.kingdom} declarou guerra no meio da conversa.`; }
  else if (delta >= 6) {
    if (day - st.last_gain_day >= GAIN_GAP) { trust = clamp(Math.round(delta / 8), 1, 5); db.prepare('UPDATE diplo_talk_state SET last_gain_day = ? WHERE kingdom_id = ? AND ai_id = ?').run(day, kid, aiId); note = `A conversa aproximou os reinos: confiança +${trust}.`; }
    else note = 'A conversa foi boa, mas vocês já conversaram há poucos dias: sem novo ganho de confiança (o intervalo é de 5 dias).';
  } else if (delta <= -8) { trust = clamp(Math.round(delta / 6), -6, -1); note = `A conversa esfriou a relação: confiança ${trust}.`; }
  else note = 'Conversa sem grandes mudanças na relação.';
  if (trust) X().adjustRelation(kid, aiId, { trust, respect: kind === 'briga' ? -3 : 0 });
  const label = { briga: 'brigaram', guerra: 'guerra', saiu: 'conversa encerrada', cansou: 'conversa encerrada' }[kind] || kind;
  db.prepare("UPDATE diplo_talks SET status = 'encerrada', outcome = ? WHERE id = ?").run(`${label}|${trust}`, row.id);
  const flags = parse(row.flags_json, {});
  hist(kid, day, kind === 'briga' ? '💢' : kind === 'guerra' ? '⚔️' : '💬', `Conversa com ${c.them.name} de ${c.them.kingdom}${flags.deals ? ` (acordos: ${flags.deals})` : ''}: ${note}`);
  return { kind, trust, note, deals: flags.deals || 0, moodChange: Math.round(delta) };
}
function end(kid, id) { const row = getRow(kid, id); if (row.status !== 'aberta') return { talk: view(kid, row), result: null }; const r = finish(kid, row, row.mood <= -40 ? 'briga' : 'saiu'); return { talk: view(kid, getRow(kid, id)), result: r }; }

module.exports = { understand, moodDelta, initialMood, registerOf, overviewFor, start, say: say_, decide, end, view, MAX_TURNS, MAX_TEXT, BLOCK_DAYS, GAIN_GAP, GRANT_GAP, DEAL_FROM_INTENT, judgeDeal, cast, PERS, hashStr };
