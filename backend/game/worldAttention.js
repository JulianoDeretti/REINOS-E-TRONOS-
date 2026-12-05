require('../database/dev');
// game/worldAttention.js — Etapa 37: painel "Hoje" (o que exige sua atenção), busca global e dados das animações do mapa.

const db = require('../database/db');
const kDay = (kid) => db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kid).current_day;
const q1 = (sql, ...a) => { try { return db.prepare(sql).get(...a); } catch (_e) { __kotDev(_e); return null; } };
const qa = (sql, ...a) => { try { return db.prepare(sql).all(...a); } catch (_e) { __kotDev(_e); return []; } };
const LV = { urgente: 0, atencao: 1, oportunidade: 2 };

function attention(kid) {
  const day = kDay(kid); const items = []; let n = 0;
  const add = (level, icon, title, detail, panel, extra = {}) => items.push({ id: `a${++n}`, level, icon, title, detail, panel, ...extra });
  const dl = (d) => (d !== null && d !== undefined && d > 0 ? Math.max(0, d - day) : null);
  const lvlByDays = (left, urgentAt = 3) => (left !== null && left <= urgentAt ? 'urgente' : 'atencao');

  // eventos do reino que pedem decisão
  try { const E = require('./eventsCatalog'); for (const e of qa("SELECT * FROM kingdom_events WHERE kingdom_id = ? AND status = 'pending'", kid)) { let def = null; try { def = E.getEventDef(e.event_key); } catch (_e) { __kotDev(_e); /* noop */ } const left = dl(e.deadline_day); add(lvlByDays(left), '📯', `Evento: ${(def && require('./contentEngine').narrate(kid, def, e.id, e.day).title) || e.event_key}`, left !== null ? `Decida em ${left} dia(s) — ou a escolha padrão será aplicada.` : 'Aguardando a sua decisão.', 'eventos', { daysLeft: left, system: 'eventos' }); } } catch (_e) { __kotDev(_e); /* noop */ }
  // crises da campanha
  try { const cv = require('./campaignEngine').getView(kid); for (const c of (cv.crises || []).filter(x => x.status !== 'encerrada' && x.status !== 'resolvida')) add(c.phase === 'ativa' || c.status === 'ativa' ? 'urgente' : 'atencao', c.icon || '⚠️', `Crise: ${c.name}`, c.phase === 'aviso' ? 'Fase de AVISO: prepare-se (é mais barato agora).' : 'Crise ATIVA: responda para reduzir o dano.', 'campanha', { system: 'campanha' }); } catch (_e) { __kotDev(_e); /* noop */ }
  // governo: crises políticas, demandas de facções, gabinete, orçamento, dívida, campanha eleitoral
  for (const c of qa("SELECT * FROM gov_crises WHERE kingdom_id = ? AND status = 'pendente'", kid)) { let name = c.kind; try { name = require('./govDecrees').CRISES[c.kind].name; } catch (_e) { __kotDev(_e); /* noop */ } const left = Math.max(0, c.deadline_day - day); add(lvlByDays(left, 6), '🏛️', `Crise política: ${name}`, `Decida em ${left} dia(s) — aba Governo.`, 'governo', { daysLeft: left, system: 'governo' }); }
  for (const f of qa('SELECT faction_key, demand_json FROM gov_factions WHERE kingdom_id = ? AND demand_json IS NOT NULL', kid)) { let d = null; try { d = JSON.parse(f.demand_json); } catch (_e) { __kotDev(_e); /* noop */ } if (!d) continue; const left = Math.max(0, d.deadline - day); let nm = f.faction_key; try { nm = require('./govFactions').FACTIONS[f.faction_key].name; } catch (_e) { __kotDev(_e); /* noop */ } add(lvlByDays(left, 8), '🤝', `Demanda: ${nm}`, `${d.text} (${left} dia(s))`, 'governo', { daysLeft: left, system: 'governo' }); }
  try {
    const gv = q1('SELECT government g FROM kingdoms WHERE id = ?', kid).g; const B = require('./govBudget'); const cfg = B.cfgOf(gv); const vac = cfg.method === 'comissao' ? 0 : cfg.ministries.length - (q1('SELECT COUNT(*) c FROM gov_ministers WHERE kingdom_id = ?', kid) || { c: 0 }).c;
    if (vac > 0) add('oportunidade', '🗂️', `${vac} ministério(s) vago(s)`, 'Pasta vaga não rende nem recebe verba. Nomeie ministros.', 'governo', { system: 'governo' });
    const bud = q1('SELECT * FROM gov_budget WHERE kingdom_id = ?', kid); if (bud) { const yr = Math.floor((day - 1) / 80) + 1; if (bud.approved_year !== yr && day > 80) add('oportunidade', '📊', 'Orçamento do ciclo ainda não aprovado', 'Os ministérios seguem o orçamento anterior até você propor um novo.', 'governo', { system: 'governo' }); const ratio = bud.debt / Math.max(1, bud.income_ema * 80); if (ratio > 0.8) add(ratio > 1.2 ? 'urgente' : 'atencao', '🏦', `Dívida alta: ${Math.round(ratio * 100)}% da renda do ciclo`, 'Acima de 120% vem a crise da dívida. Amortize ou corte gastos.', 'governo', { system: 'governo' }); }
    const gs = q1('SELECT * FROM gov_state WHERE kingdom_id = ?', kid); if (gs) { if (gs.opposition) add('atencao', '🗳️', 'Você está na oposição', 'Aprovações −30 pontos. Negocie uma coalizão.', 'governo', { system: 'governo' }); const ci = require('./govPolitics').campaignInfo(kid); if (ci && ci.active) add('urgente', '🎤', `Campanha eleitoral aberta — eleição em ${ci.daysToElection} dias`, 'Comícios, debates e promessas só valem agora.', 'governo', { daysLeft: ci.daysToElection, system: 'governo' }); }
  } catch (_e) { __kotDev(_e); /* noop */ }
  // cidades, religião, dinastia
  for (const d of qa("SELECT d.*, s.name FROM city_decisions d JOIN settlements s ON s.id = d.settlement_id WHERE s.kingdom_id = ? AND d.status = 'pendente'", kid)) { const left = dl(d.deadline_day); add(lvlByDays(left), '🏘️', `Decisão em ${d.name}`, left !== null ? `Prazo: ${left} dia(s).` : 'Aguardando você.', 'cidades', { daysLeft: left, system: 'cidades' }); }
  for (const d of qa("SELECT * FROM religion_decisions WHERE kingdom_id = ? AND status = 'pendente'", kid)) { const left = dl(d.deadline_day); add(lvlByDays(left), '⛪', 'Decisão religiosa pendente', left !== null ? `Prazo: ${left} dia(s).` : '', 'religiao', { daysLeft: left, system: 'religiao' }); }
  for (const d of qa("SELECT * FROM dynasty_decisions WHERE kingdom_id = ? AND status = 'pendente'", kid)) { const left = dl(d.deadline_day); add(lvlByDays(left), '👑', 'Decisão dinástica pendente', left !== null ? `Prazo: ${left} dia(s).` : '', 'dinastia', { daysLeft: left, system: 'dinastia' }); }
  // economia e população
  const res = q1('SELECT * FROM resources WHERE kingdom_id = ?', kid); const pop = q1('SELECT * FROM population WHERE kingdom_id = ?', kid);
  // Etapa 72: PROJEÇÃO da comida. O reino novo tem 3.000 de comida e consome ~450 por dia sem fazendas (≈ 7 dias); o aviso antigo só aparecia com menos de 250 (ou seja, quase no zero).
  if (res && pop) { const net = pop.last_food_net !== null && pop.last_food_net !== undefined ? pop.last_food_net : -(pop.total * 0.45 * require('./gameEngine').foodGrace(day)); if (net < -0.5 && res.food > 0) { const left = Math.floor(res.food / -net); if (left <= 14) add(left <= 5 ? 'urgente' : 'atencao', '🌾', `Comida acaba em ~${left} dia(s)`, `O estoque cai ${Math.round(-net)} por dia. Construa fazendas ou compre no mercado antes que o povo passe fome.`, 'construcoes', { system: 'economia', foodNet: Math.round(net), farmsNeeded: Math.ceil(-(net - pop.total * 0.45 * (1 - require('./gameEngine').foodGrace(day))) / 24) /* Etapa 129: dimensiona pelo consumo CHEIO, para não faltar quando acabar a carência */ /* Fazenda de Trigo nível 1: 24 de comida por dia */ }); } }
  if (res) { if (res.food < 250) add(res.food < 80 ? 'urgente' : 'atencao', '🌾', `Comida baixa: ${Math.round(res.food)}`, 'Sem comida a população passa fome. Construa fazendas ou compre no mercado.', 'construcoes', { system: 'economia' }); if (res.gold < 60) add('atencao', '💰', `Ouro quase zerado: ${Math.round(res.gold)}`, 'Sem ouro não há construção, pesquisa nem decretos.', 'economia', { system: 'economia' }); }
  if (pop && pop.total > 400) { const un = pop.unemployed / pop.total; if (un > 0.5) add('atencao', '🧑‍🔧', `Desemprego de ${Math.round(un * 100)}%`, 'Construa oficinas e fazendas: pessoas sem emprego não produzem.', 'construcoes', { system: 'populacao' }); }
  if (pop && pop.housing_capacity > 0 && pop.total > pop.housing_capacity * 1.02) add('atencao', '🏠', 'Falta moradia', 'A população passou da capacidade de moradia.', 'construcoes', { system: 'populacao' });
  // oportunidades ociosas
  const ts = q1('SELECT knowledge FROM tech_state WHERE kingdom_id = ?', kid); const active = q1("SELECT COUNT(*) c FROM tech_research WHERE kingdom_id = ? AND status = 'ativa'", kid);
  if (ts && active && active.c === 0 && ts.knowledge > 5) add('oportunidade', '🔬', 'Nenhuma pesquisa em andamento', 'Escolha uma tecnologia para não desperdiçar conhecimento.', 'tecnologia', { system: 'tecnologia' });
  const busy = q1('SELECT COUNT(*) c FROM buildings WHERE kingdom_id = ? AND settlement_id IS NULL AND days_remaining > 0', kid); const cap = q1('SELECT builders_total b FROM population WHERE kingdom_id = ?', kid);
  if (busy && cap && cap.b > 0 && busy.c === 0 && res && res.gold > 500) add('oportunidade', '🏗️', 'Construtores ociosos', 'Há ouro e mão de obra, mas nada em obras.', 'construcoes', { system: 'construcoes' });
  // guerra
  const wars = qa('SELECT r.ai_kingdom_id a, k.name n FROM diplomacy_relations r JOIN ai_kingdoms k ON k.id = r.ai_kingdom_id WHERE r.kingdom_id = ? AND r.at_war = 1', kid); if (wars.length) add('atencao', '⚔️', `Em guerra com ${wars.map(w => w.n).join(', ')}`, 'Incursões drenam estabilidade. Negocie a paz ou fortaleça a defesa.', 'guerra', { system: 'guerra' });
  for (const b of qa("SELECT * FROM tac_battles WHERE kingdom_id = ? AND status = 'pendente'", kid)) { const left = dl(b.deadline_day); add('urgente', '🛡️', 'Batalha esperando o seu comando', left !== null ? `Comande em ${left} dia(s) ou ela será resolvida automaticamente.` : '', 'guerra', { daysLeft: left, system: 'guerra' }); }
  const pol = q1('SELECT ruler_age a FROM politics WHERE kingdom_id = ?', kid); if (pol && pol.a >= 58) add('atencao', '👑', `O governante tem ${pol.a} anos`, 'A sucessão se aproxima: prepare herdeiros e apoio.', 'dinastia', { system: 'dinastia' });
  // mundo: cadeias e crises de mercado
  for (const c of qa("SELECT * FROM market_crises WHERE kingdom_id = ? AND status = 'ativa'", kid)) add('atencao', '📉', `Crise econômica: ${c.kind.replace(/_/g, ' ')}`, c.resource ? `Preços de ${c.resource} sob choque (fase ${c.phase}).` : 'Afeta todo o comércio.', 'economia', { system: 'economia' });
  for (const p of qa("SELECT * FROM ai_pacts WHERE kingdom_id = ? AND status = 'ativo' AND target_player = 1", kid)) add('urgente', '🤝', `Coalizão estrangeira contra você (${JSON.parse(p.members_json).length} reinos)`, 'Eles estão mais agressivos. Busque aliados ou desarme a tensão.', 'diplomacia', { system: 'diplomacia' });
  try { const lm = qa("SELECT name, tier, history_json FROM landmarks WHERE kingdom_id = ?", kid); /* sem alertas: apenas lore */ void lm; } catch (_e) { __kotDev(_e); /* noop */ }
  items.sort((a, b) => (LV[a.level] - LV[b.level]) || ((a.daysLeft ?? 999) - (b.daysLeft ?? 999)));
  const count = (l) => items.filter(i => i.level === l).length;
  return { day, summary: { urgente: count('urgente'), atencao: count('atencao'), oportunidade: count('oportunidade'), total: items.length }, items };
}

// ---------------- busca global ----------------
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function search(kid, query, limit = 24) {
  const q = norm(query).trim(); if (q.length < 2) return [];
  const out = []; const push = (type, icon, title, sub, panel, score) => out.push({ type, icon, title, sub, panel, score });
  const match = (...fields) => { let best = 0; for (const f of fields) { const n = norm(f); if (!n) continue; if (n === q) best = Math.max(best, 100); else if (n.startsWith(q)) best = Math.max(best, 80); else if (n.split(/[\s\-–:()]+/).some(w => w.startsWith(q))) best = Math.max(best, 60); else if (n.includes(q)) best = Math.max(best, 40); } return best; };
  try { for (const b of require('./buildingsCatalog').BUILDINGS) { const s = match(b.name, b.key, b.profession); if (s) push('Construção', b.icon, b.name, `${b.category} · ${(b.description || '').slice(0, 70)}`, 'construcoes', s); } } catch (_e) { __kotDev(_e); /* noop */ }
  try { for (const t of require('./techCatalog').TECHS) { const s = match(t.name, t.key); if (s) push('Tecnologia', t.icon || '🔬', t.name, (t.description || t.cat || '').toString().slice(0, 70), 'tecnologia', s); } } catch (_e) { __kotDev(_e); /* noop */ }
  try { for (const l of require('./politicsCatalog').LAWS) { const s = match(l.name, l.key); if (s) push('Lei', l.icon || '⚖️', l.name, (l.description || '').slice(0, 70), 'politica', s); } } catch (_e) { __kotDev(_e); /* noop */ }
  try { for (const d of require('./govDecrees').DECREES) { if (d.hidden) continue; const s = match(d.name, d.key); if (s) push('Decreto', d.icon, d.name, d.desc.slice(0, 70), 'governo', s - 5); } } catch (_e) { __kotDev(_e); /* noop */ }
  try { for (const m of Object.values(require('./govBudget').MINISTRIES)) { const s = match(m.name); if (s) push('Ministério', m.icon, m.name, m.text, 'governo', s); } } catch (_e) { __kotDev(_e); /* noop */ }
  try { for (const f of Object.values(require('./govFactions').FACTIONS)) { const s = match(f.name); if (s) push('Facção', f.icon, f.name, `pilar: ${f.pillar}`, 'governo', s - 5); } } catch (_e) { __kotDev(_e); /* noop */ }
  try { for (const u of require('./militaryUnitsCatalog').UNITS) { const s = match(u.name, u.key); if (s) push('Unidade', u.icon, u.name, (u.description || '').slice(0, 70), 'exercito', s); } } catch (_e) { __kotDev(_e); /* noop */ }
  for (const c of qa('SELECT name, role, icon FROM characters WHERE kingdom_id = ? ORDER BY id LIMIT 400', kid)) { const s = match(c.name, c.role); if (s) push('Personagem', c.icon || '👤', c.name, c.role, 'personagens', s + 5); }
  for (const c of qa('SELECT name, is_capital FROM settlements WHERE kingdom_id = ?', kid)) { const s = match(c.name); if (s) push(c.is_capital ? 'Capital' : 'Cidade', '🏘️', c.name, c.is_capital ? 'sua capital' : 'assentamento', 'cidades', s + 10); }
  for (const a of qa('SELECT id, name, personality FROM ai_kingdoms')) { const s = match(a.name); if (s) push('Reino', '🏰', a.name, a.personality, 'diplomacia', s + 5); }
  for (const p of qa('SELECT p.name, p.role, a.name an FROM ai_people p JOIN ai_kingdoms a ON a.id = p.ai_id WHERE p.kingdom_id = ?', kid)) { const s = match(p.name, p.role); if (s) push('Estrangeiro', '🎭', p.name, `${p.role} de ${p.an}`, 'diplomacia', s); }
  for (const l of qa('SELECT name FROM landmarks WHERE kingdom_id = ?', kid)) { const s = match(l.name); if (s) push('Marco', '🏛️', l.name, 'marco da cidade', 'cidades', s + 5); }
  out.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title)); const seen = new Set(); return out.filter(o => { const k = o.type + o.title; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, limit);
}

// ---------------- animações do mapa ----------------
function lineTiles(a, b, max = 60) { // caminho em linha reta entre dois tiles (por linha/coluna), devolvendo ids
  const out = []; const steps = Math.max(Math.abs(b.row - a.row), Math.abs(b.col - a.col), 1); const n = Math.min(steps, max);
  for (let i = 0; i <= n; i++) { const r = Math.round(a.row + (b.row - a.row) * i / n), c = Math.round(a.col + (b.col - a.col) * i / n); const t = q1('SELECT id FROM territories WHERE row = ? AND col = ?', r, c); if (t) out.push(t.id); }
  return out;
}
function animations(kid) {
  const cap = q1('SELECT t.id, t.row, t.col FROM kingdoms k JOIN territories t ON t.id = k.territory_id WHERE k.id = ?', kid); const out = { caravans: [], armies: [], ships: [], routes: [] };
  if (!cap) return out;
  try { for (const r of require('./cityEngine').routesForMap(kid)) if (r.status === 'ativa' && r.tiles && r.tiles.length > 1) out.routes.push({ id: r.id, tiles: r.tiles, via: r.via || 'terrestre', label: `${r.from} → ${r.to}: ${r.resource}` }); } catch (_e) { __kotDev(_e); /* noop */ }
  for (const c of qa("SELECT c.*, k.name an FROM caravans c LEFT JOIN ai_kingdoms k ON k.id = c.ai_kingdom_id WHERE c.kingdom_id = ? AND c.status NOT IN ('concluida','perdida','cancelada','done') LIMIT 12", kid)) {
    const dest = q1('SELECT id, row, col FROM territories WHERE owner_ai_kingdom_id = ? ORDER BY ((row - ?) * (row - ?) + (col - ?) * (col - ?)) LIMIT 1', c.ai_kingdom_id, cap.row, cap.row, cap.col, cap.col); if (!dest) continue;
    const tiles = lineTiles(cap, dest); if (tiles.length < 2) continue; const prog = c.total_days ? Math.min(1, (c.elapsed || 0) / c.total_days) : 0.5;
    out.caravans.push({ id: c.id, label: `${c.name || 'Caravana'} → ${c.an || 'reino'}`, transport: c.transport, tiles, progress: prog });
  }
  for (const a of qa("SELECT * FROM armies WHERE kingdom_id = ? AND COALESCE(is_home,0) = 0 AND target_territory_id IS NOT NULL AND status NOT IN ('dissolvido','casa','parado')", kid)) {
    const dest = q1('SELECT id, row, col FROM territories WHERE id = ?', a.target_territory_id); if (!dest) continue; const tiles = lineTiles(cap, dest); if (tiles.length < 2) continue;
    out.armies.push({ id: a.id, label: `${a.name} (${a.status})`, tiles, morale: a.morale, progress: a.status === 'em_marcha' ? 0.5 : 0.9 });
  }
  for (const s of qa("SELECT * FROM ships WHERE kingdom_id = ? AND mission IS NOT NULL AND mission != '' AND COALESCE(status,'') NOT IN ('naufragado','vendido') LIMIT 8", kid)) {
    const sea = q1("SELECT id, row, col FROM territories WHERE terrain IN ('oceano','recife') ORDER BY ((row - ?) * (row - ?) + (col - ?) * (col - ?)) LIMIT 1 OFFSET ?", cap.row, cap.row, cap.col, cap.col, (s.id % 5)); if (!sea) continue;
    const tiles = lineTiles(cap, sea); if (tiles.length < 2) continue; out.ships.push({ id: s.id, label: `${s.name} (${s.mission})`, tiles, progress: 0.5 });
  }
  return out;
}
module.exports = { attention, search, animations };
