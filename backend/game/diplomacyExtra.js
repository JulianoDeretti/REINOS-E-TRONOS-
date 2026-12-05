// game/diplomacyExtra.js — Etapa 116: IAs MEMBROS das organizações internacionais (só membros votam), 30 EVENTOS DIPLOMÁTICOS
// condicionais (paz, guerra, aliança, comércio, embaixada, hostilidade) e LINHAS DIPLOMÁTICAS desenhadas no mapa.
// Estende diplomacyEngine.js (não o substitui).
const db = require('../database/db');
const D = require('./diplomacyCatalog');

const E = () => require('./gameEngine');
const Dip = () => require('./diplomacyEngine');
const rnd = Math.random;
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = (a) => a[Math.floor(rnd() * a.length)];
const kingdomDay = (kid) => db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kid).current_day;
const envOf = (n) => process.env[n];
const ais = () => db.prepare('SELECT * FROM ai_kingdoms ORDER BY id').all();
function hist(kid, day, icon, title) { db.prepare('INSERT INTO history_events (kingdom_id, year, icon, title, category) VALUES (?, ?, ?, ?, ?)').run(kid, E().getYear(day), icon, title, 'diplomacia'); }

// ------------------------------------------------------------------
// 1. IAs MEMBROS DAS ORGANIZAÇÕES
// ------------------------------------------------------------------
// chance base de uma IA pertencer a cada organização, por personalidade
const JOIN = {
  liga_comercial: { mercantil: 0.85, diplomatico: 0.6, expansionista: 0.4, militarista: 0.25, isolacionista: 0.1 },
  conselho_magico: { diplomatico: 0.5, mercantil: 0.35, expansionista: 0.35, militarista: 0.3, isolacionista: 0.4 },
  conselho_cientifico: { diplomatico: 0.7, mercantil: 0.5, expansionista: 0.35, militarista: 0.2, isolacionista: 0.25 },
  tribunal_internacional: { diplomatico: 0.85, mercantil: 0.5, isolacionista: 0.3, expansionista: 0.2, militarista: 0.1 },
  uniao_militar: { militarista: 0.85, expansionista: 0.6, diplomatico: 0.3, mercantil: 0.25, isolacionista: 0.1 },
};
const MIN_AI_MEMBERS = 3;
function ensureAiMembers() {
  const all = ais(); if (!all.length) return;
  for (const orgKey of Object.keys(D.ORGANIZATIONS)) {
    const have = new Set(db.prepare('SELECT ai_id FROM ai_org_members WHERE org_key = ?').all(orgKey).map((r) => r.ai_id));
    if (db.prepare('SELECT COUNT(*) c FROM ai_org_members WHERE org_key = ?').get(orgKey).c > 0 && have.size >= MIN_AI_MEMBERS) continue;
    if (!db.prepare('SELECT 1 FROM dynasty_kv WHERE k = ?').get(`ai_org_seed:${orgKey}`)) {
      for (const ai of all) if (rnd() < ((JOIN[orgKey] || {})[ai.personality] ?? 0.3)) { db.prepare('INSERT OR IGNORE INTO ai_org_members (org_key, ai_id, joined_day) VALUES (?,?,0)').run(orgKey, ai.id); have.add(ai.id); }
      db.prepare('INSERT OR REPLACE INTO dynasty_kv (k, v) VALUES (?, ?)').run(`ai_org_seed:${orgKey}`, '1');
    }
    // garante o quórum mínimo: as IAs de maior afinidade entram
    const rest = all.filter((a) => !have.has(a.id)).sort((x, y) => ((JOIN[orgKey] || {})[y.personality] ?? 0.3) - ((JOIN[orgKey] || {})[x.personality] ?? 0.3));
    for (const ai of rest) { if (have.size >= MIN_AI_MEMBERS) break; db.prepare('INSERT OR IGNORE INTO ai_org_members (org_key, ai_id, joined_day) VALUES (?,?,0)').run(orgKey, ai.id); have.add(ai.id); }
  }
}
// IAs que votam numa organização: só as que são membros
function votingAis(orgKey, allAiRows) {
  ensureAiMembers();
  const ids = new Set(db.prepare('SELECT ai_id FROM ai_org_members WHERE org_key = ?').all(orgKey).map((r) => r.ai_id));
  return allAiRows.filter((a) => ids.has(a.id));
}
function membershipTick(kid, day) {
  if (day % 20 !== 0) return; ensureAiMembers();
  const orgKey = pick(Object.keys(D.ORGANIZATIONS)); const ai = pick(ais()); if (!ai) return;
  const is = db.prepare('SELECT 1 FROM ai_org_members WHERE org_key = ? AND ai_id = ?').get(orgKey, ai.id); const aff = (JOIN[orgKey] || {})[ai.personality] ?? 0.3; const org = D.ORGANIZATIONS[orgKey];
  const rel = db.prepare('SELECT embassy_level FROM diplomacy_relations WHERE kingdom_id = ? AND ai_kingdom_id = ?').get(kid, ai.id); const seen = rel && rel.embassy_level > 0;
  if (!is && rnd() < aff * 0.4) { db.prepare('INSERT OR IGNORE INTO ai_org_members (org_key, ai_id, joined_day) VALUES (?,?,?)').run(orgKey, ai.id, day); if (seen) hist(kid, day, org.icon || '🏛️', `${ai.name} entrou na ${org.name}.`); }
  else if (is && rnd() < (1 - aff) * 0.15 && db.prepare('SELECT COUNT(*) c FROM ai_org_members WHERE org_key = ?').get(orgKey).c > MIN_AI_MEMBERS) { db.prepare('DELETE FROM ai_org_members WHERE org_key = ? AND ai_id = ?').run(orgKey, ai.id); if (seen) hist(kid, day, org.icon || '🏛️', `${ai.name} deixou a ${org.name}.`); }
}
function orgsView(kid) {
  ensureAiMembers(); const mine = new Set(db.prepare('SELECT org_key FROM org_memberships WHERE kingdom_id = ?').all(kid).map((r) => r.org_key));
  const playerW = Dip().orgMemberWeight(kid);
  return Object.entries(D.ORGANIZATIONS).map(([key, o]) => {
    const rows = db.prepare('SELECT a.* FROM ai_org_members m JOIN ai_kingdoms a ON a.id = m.ai_id WHERE m.org_key = ? ORDER BY a.id').all(key);
    const members = rows.map((a) => { const rel = db.prepare('SELECT trust, embassy_level FROM diplomacy_relations WHERE kingdom_id = ? AND ai_kingdom_id = ?').get(kid, a.id); return { aiId: a.id, name: a.name, personality: a.personality, weight: Dip().aiOrgWeight(a), trust: rel ? Math.round(rel.trust) : null }; });
    const aiTotal = members.reduce((s, m) => s + m.weight, 0); const isMember = mine.has(key);
    return { key, name: o.name, icon: o.icon, playerMember: isMember, playerWeight: isMember ? playerW : 0, members, aiWeight: Math.round(aiTotal * 10) / 10, playerShare: isMember ? Math.round(playerW / (playerW + aiTotal) * 100) : 0 };
  });
}

// ------------------------------------------------------------------
// 2. EVENTOS DIPLOMÁTICOS (30)
// ------------------------------------------------------------------
// cond: quando pode ocorrer. fx: trust/respect/fear (relação), gold, stability, happiness, influence (reino)
const C = { any: () => true, paz: (c) => !c.war, guerra: (c) => c.war, aliado: (c) => c.ally, comercio: (c) => c.trade, embaixada: (c) => c.embassy, hostil: (c) => !c.war && c.trust < 35, amigo: (c) => c.trust >= 60 };
const EV = [
  ['caravana_rica', '🐪', 'comercio', (a) => `Uma caravana rica de ${a} trouxe presentes e fechou bons negócios.`, { trust: 2, gold: 90 }],
  ['escassez_sal', '🧂', 'comercio', (a) => `Uma escassez de sal em ${a} elevou os preços e atrasou entregas.`, { trust: -1, gold: -50 }],
  ['peregrinos_estrangeiros', '🥾', 'paz', (a) => `Peregrinos de ${a} visitam seus templos e deixam oferendas.`, { trust: 2, gold: 50, happiness: 0.5 }],
  ['embaixada_herege', '⛔', 'hostil', (a) => `Padres de ${a} pregaram em público e a corte se irritou.`, { trust: -3, stability: -0.5 }],
  ['tropas_na_fronteira', '🪖', 'hostil', (a) => `${a} concentrou tropas na fronteira. Ninguém explicou por quê.`, { trust: -3, fear: 4, stability: -0.5 }],
  ['desertores', '🏃', 'guerra', (a) => `Desertores de ${a} cruzaram a linha de frente pedindo asilo.`, { respect: 2, stability: 0.3 }],
  ['artistas_visitantes', '🎭', 'paz', (a) => `Artistas de ${a} se apresentaram na corte; o povo adorou.`, { trust: 2, happiness: 1 }],
  ['torneio_internacional', '🏇', 'paz', (a) => `${a} convidou seu reino para um torneio de cavaleiros.`, { respect: 3, gold: -40, happiness: 1 }],
  ['academico_exilado', '📚', 'embaixada', (a) => `Um estudioso exilado de ${a} pediu abrigo e ensinou na capital.`, { trust: 1, influence: 1 }],
  ['casamento_real_ia', '💍', 'amigo', (a) => `${a} celebrou um casamento real e convidou sua corte.`, { trust: 3, gold: -60, happiness: 1 }],
  ['herdeiro_nasceu', '👶', 'amigo', (a) => `Nasceu um herdeiro em ${a}; enviaram doces e convites.`, { trust: 2 }],
  ['peste_vinda', '☠️', 'comercio', (a) => `Mercadores de ${a} trouxeram uma doença leve ao porto.`, { trust: -2, happiness: -1, stability: -0.3 }],
  ['espionagem_descoberta', '🕵️', 'hostil', (a) => `Um espião de ${a} foi preso perto da biblioteca real.`, { trust: -5, respect: 2 }],
  ['espiao_nosso_preso', '🔒', 'any', (a) => `Um de seus emissários foi detido em ${a} e liberado após um pedido de desculpas.`, { respect: -2 }],
  ['ajuda_catastrofe', '🆘', 'amigo', (a) => `${a} enviou ajuda depois de uma tempestade na sua costa.`, { trust: 4, gold: 70, stability: 0.5 }],
  ['socorro_pedido', '📨', 'aliado', (a) => `${a}, seu aliado, pediu socorro após um incêndio e agradeceu a ajuda simbólica.`, { trust: 3, gold: -50, respect: 2 }],
  ['exercicios_conjuntos', '🎯', 'aliado', (a) => `Seu exército e o de ${a} fizeram exercícios conjuntos.`, { trust: 2, respect: 2, fear: 1 }],
  ['acordo_tarifas', '📉', 'comercio', (a) => `${a} baixou tarifas por um mês, num gesto comercial.`, { trust: 1, gold: 60 }],
  ['disputa_pesca', '🎣', 'paz', (a) => `Pescadores de ${a} e seus brigaram por águas de pesca.`, { trust: -2, happiness: -0.3 }],
  ['monumento_homenagem', '🗿', 'amigo', (a) => `${a} ergueu um monumento em homenagem à amizade entre os reinos.`, { trust: 3, influence: 1 }],
  ['embaixador_insulta', '😠', 'hostil', (a) => `O embaixador de ${a} ofendeu o conselho num jantar.`, { trust: -4, respect: -2 }],
  ['trégua_natal', '🕊️', 'guerra', (a) => `Uma trégua informal de um dia foi respeitada pelos soldados de ${a} e seus.`, { respect: 2 }],
  ['prisioneiros_trocados', '⛓️', 'guerra', (a) => `Houve troca de prisioneiros com ${a} sob bandeira branca.`, { respect: 3, stability: 0.3 }],
  ['rumor_golpe', '🗡️', 'paz', (a) => `Corre o boato de um golpe na corte de ${a}.`, { fear: -2 }],
  ['festival_cultural', '🎪', 'embaixada', (a) => `${a} convidou seus artistas para um festival cultural.`, { trust: 2, influence: 1, happiness: 0.5 }],
  ['dívida_cobrada', '📜', 'comercio', (a) => `Um banqueiro de ${a} cobrou uma dívida antiga de comerciantes seus.`, { trust: -2, gold: -60 }],
  ['maré_de_piratas', '🏴‍☠️', 'comercio', (a) => `Piratas atacaram um navio de ${a} em suas águas; pediram providências.`, { trust: -2, respect: -1, gold: -30 }],
  ['sabio_visita', '🧙', 'embaixada', (a) => `Um sábio de ${a} visitou a corte e deixou livros.`, { trust: 2, influence: 1 }],
  ['intriga_corte', '🐍', 'any', (a) => `Intrigas da corte de ${a} chegaram aos seus ouvidos.`, { trust: -1 }],
  ['oferta_aliança', '🤝', 'amigo', (a) => `${a} sinalizou, em conversa privada, que gostaria de laços mais fortes.`, { trust: 3, influence: 1 }],
].map(([key, icon, cond, text, fx]) => ({ key, icon, cond, text, fx }));
function ctxFor(kid, ai) {
  const rel = db.prepare('SELECT * FROM diplomacy_relations WHERE kingdom_id = ? AND ai_kingdom_id = ?').get(kid, ai.id);
  const treats = db.prepare("SELECT type FROM treaties WHERE kingdom_id = ? AND ai_kingdom_id = ? AND status = 'ativo'").all(kid, ai.id).map((t) => t.type);
  return { war: !!(rel && rel.at_war), trust: rel ? rel.trust : 50, embassy: !!(rel && rel.embassy_level > 0), ally: treats.includes('alianca'), trade: treats.includes('comercial') || treats.includes('livre_comercio'), known: !!rel };
}
function extraEvent(kid, day, notifications) {
  const force = envOf('KOT_DIP_EVENTO') === 'sempre'; if (!force && rnd() >= 0.05) return;
  const ai = pick(ais()); if (!ai) return; const ctx = ctxFor(kid, ai);
  const pool = EV.filter((e) => C[e.cond](ctx)); if (!pool.length) return; const ev = pick(pool);
  const rel = {}; for (const k of ['trust', 'respect', 'fear']) if (ev.fx[k]) rel[k] = ev.fx[k];
  if (Object.keys(rel).length) { db.prepare('INSERT OR IGNORE INTO diplomacy_relations (kingdom_id, ai_kingdom_id) VALUES (?, ?)').run(kid, ai.id); Dip().adjustRelation(kid, ai.id, rel); }
  const eff = {}; for (const k of ['gold', 'stability', 'happiness']) if (ev.fx[k]) eff[k] = ev.fx[k]; if (Object.keys(eff).length) E().applyEffectToKingdom(kid, eff);
  if (ev.fx.influence) db.prepare('UPDATE diplomacy_state SET influence = influence + ? WHERE kingdom_id = ?').run(ev.fx.influence, kid);
  const fx = Object.entries(ev.fx).map(([k, v]) => `${{ trust: 'confiança', respect: 'respeito', fear: 'medo', gold: '💰', stability: 'estabilidade', happiness: 'felicidade', influence: 'influência' }[k]} ${v > 0 ? '+' : ''}${v}`).join(', ');
  const text = `${ev.text(ai.name)} (${fx})`; hist(kid, day, ev.icon, text); notifications.push({ icon: ev.icon, category: Object.values(ev.fx).some((v) => v < 0) ? 'warning' : 'info', message: text });
}

// ------------------------------------------------------------------
// 3. LINHAS DIPLOMÁTICAS NO MAPA
// ------------------------------------------------------------------
const KIND = { guerra: { color: '#c0392b', label: 'Guerra', dashed: true, rank: 0 }, vassalagem: { color: '#6b4fa3', label: 'Vassalagem', dashed: false, rank: 1 }, alianca: { color: '#2e9e4f', label: 'Aliança', dashed: false, rank: 2 }, defesa: { color: '#3f8fd9', label: 'Pacto de defesa', dashed: false, rank: 3 }, comercio: { color: '#d9a441', label: 'Comércio', dashed: false, rank: 4 }, cultura: { color: '#c79be0', label: 'Ciência e cultura', dashed: true, rank: 5 }, paz: { color: '#9a9a9a', label: 'Paz / não agressão', dashed: true, rank: 6 } };
const TREATY_KIND = { alianca: 'alianca', vassalagem: 'vassalagem', defesa: 'defesa', comercial: 'comercio', livre_comercio: 'comercio', cientifico: 'cultura', cultural: 'cultura', pesquisa: 'cultura', magico: 'cultura', paz: 'paz', nao_agressao: 'paz', cessar_fogo: 'paz', passagem: 'paz', fronteira: 'paz', extradicao: 'paz' };
function line(a, b) { // Bresenham entre (row,col)
  const out = []; let [r, c] = a; const dr = Math.abs(b[0] - r), dc = Math.abs(b[1] - c); const sr = r < b[0] ? 1 : -1, sc = c < b[1] ? 1 : -1; let err = dc - dr;
  for (let i = 0; i < 400; i++) { out.push([r, c]); if (r === b[0] && c === b[1]) break; const e2 = 2 * err; if (e2 > -dr) { err -= dr; c += sc; } if (e2 < dc) { err += dc; r += sr; } }
  return out;
}
function diploLines(kid) {
  const cap = db.prepare('SELECT t.row, t.col FROM kingdoms k JOIN territories t ON t.id = k.territory_id WHERE k.id = ?').get(kid); if (!cap) return [];
  const idAt = new Map(db.prepare('SELECT id, row, col FROM territories').all().map((t) => [`${t.row},${t.col}`, t.id]));
  const out = [];
  for (const ai of ais()) {
    const rel = db.prepare('SELECT * FROM diplomacy_relations WHERE kingdom_id = ? AND ai_kingdom_id = ?').get(kid, ai.id); if (!rel) continue;
    const treats = db.prepare("SELECT type FROM treaties WHERE kingdom_id = ? AND ai_kingdom_id = ? AND status = 'ativo'").all(kid, ai.id).map((t) => TREATY_KIND[t.type]).filter(Boolean);
    let kind = rel.at_war ? 'guerra' : treats.sort((x, y) => KIND[x].rank - KIND[y].rank)[0]; if (!kind) continue;
    const tiles = db.prepare('SELECT row, col FROM territories WHERE owner_ai_kingdom_id = ?').all(ai.id); if (!tiles.length) continue;
    const mr = tiles.reduce((s, t) => s + t.row, 0) / tiles.length, mc = tiles.reduce((s, t) => s + t.col, 0) / tiles.length;
    const target = tiles.reduce((best, t) => (Math.hypot(t.row - mr, t.col - mc) < Math.hypot(best.row - mr, best.col - mc) ? t : best), tiles[0]);
    const ids = line([cap.row, cap.col], [target.row, target.col]).map(([r, c]) => idAt.get(`${r},${c}`)).filter(Boolean);
    out.push({ aiId: ai.id, name: ai.name, kind, label: KIND[kind].label, color: KIND[kind].color, dashed: KIND[kind].dashed, embassy: rel.embassy_level > 0, treaties: treats.length, tiles: ids, toTile: ids[ids.length - 1] });
  }
  return out;
}
function advanceDay(kid, day, notifications) { membershipTick(kid, day); extraEvent(kid, day, notifications); }
module.exports = { ensureAiMembers, votingAis, orgsView, membershipTick, advanceDay, extraEvent, diploLines, EV, KIND };
