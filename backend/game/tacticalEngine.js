require('../database/dev');
// game/tacticalEngine.js — BATALHAS TÁTICAS com terreno, formação e ordens por ala.
// Etapa 37: defesa de incursões, escaramuça e treino.  Etapa 40: CAMPANHAS OFENSIVAS (terra) e BATALHAS NAVAIS (mar),
// com o resultado entrando no mesmo `resolveBattle` do jogo (baixas reais, general, conquista, prisioneiros, relatório).

const db = require('../database/db');
const Units = require('./militaryUnitsCatalog');
const W = require('./warCatalog');
const Mil = () => require('./militaryEngine');
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const rnd = Math.random; const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1)); const pick = (l) => l[ri(0, l.length - 1)];
const kDay = (kid) => db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kid).current_day;
const q1 = (sql, ...a) => { try { return db.prepare(sql).get(...a); } catch (_e) { __kotDev(_e); return null; } };
const qa = (sql, ...a) => { try { return db.prepare(sql).all(...a); } catch (_e) { __kotDev(_e); return []; } };
const jget = (s, d) => { try { const v = JSON.parse(s); return v === null || v === undefined ? d : v; } catch (_e) { __kotDev(_e); return d; } };
const DEF_KINDS = ['defesa', 'escaramuca', 'treino']; const OFF_KINDS = ['ofensiva', 'naval']; const OFF_DEADLINE = 10;

// ---------------------------------------------------------------- TERRA
const TERR_LABEL = { montanha: ['⛰️', 'Montanha'], colina: ['⛰️', 'Colina'], floresta: ['🌲', 'Floresta'], pantano: ['🪵', 'Pântano'], vulcanica: ['🌋', 'Terra vulcânica'], congelada: ['🧊', 'Terra congelada'], selva: ['🌴', 'Selva'], tundra: ['❄️', 'Tundra'], ruinas: ['🏚️', 'Ruínas'], antigas: ['🏛️', 'Ruínas antigas'], planicie: ['🌾', 'Planície'], vale: ['🏞️', 'Vale'], deserto: ['🏜️', 'Deserto'], costa: ['🏖️', 'Costa'], magico: ['🔮', 'Terra mágica'], oceano: ['🌊', 'Mar'], rio: ['🌊', 'Rio'] };
const CAV = { planicie: 1.15, vale: 1.1, deserto: 1.05, costa: 1, ruinas: .85, tundra: .95, congelada: .8, colina: .9, floresta: .7, selva: .6, pantano: .6, montanha: .55, vulcanica: .75, magico: .95, antigas: .85, rio: .8 };
const ARC = { colina: 1.15, montanha: 1.2, floresta: 1.1, ruinas: 1.1, antigas: 1.1, pantano: .9 };
const LAND_TERRAIN = { planicie: { cav: 1.15, arc: 1, att: 1, def: 1 }, floresta: { cav: .7, arc: 1.1, att: .95, def: 1.15 }, colina: { cav: .9, arc: 1.15, att: 1, def: 1.2 }, pantano: { cav: .6, arc: .9, att: .9, def: 1 }, rio: { cav: .8, arc: 1, att: .85, def: 1.1 } };
for (const [k, label] of Object.entries(TERR_LABEL)) { const base = LAND_TERRAIN[k] || { cav: CAV[k] ?? 1, arc: ARC[k] ?? 1, att: 1 - ((W.TERRAIN_ATTACK_PENALTY || {})[k] || 0), def: 1 + ((W.TERRAIN_DEFENSE || {})[k] || 0) }; LAND_TERRAIN[k] = { name: label[1], icon: label[0], ...base }; }
const LAND_FORMATIONS = {
  linha: { name: 'Linha de batalha', icon: '▬', shares: [0.33, 0.34, 0.33], att: [1, 1, 1], def: [1, 1, 1], desc: 'Equilibrada e segura.' },
  cunha: { name: 'Cunha', icon: '🔺', shares: [0.25, 0.5, 0.25], att: [0.9, 1.25, 0.9], def: [0.95, 0.95, 0.95], desc: 'Rompe o centro inimigo, expõe os flancos.' },
  falange: { name: 'Falange', icon: '🛡️', shares: [0.25, 0.5, 0.25], att: [0.95, 0.95, 0.95], def: [1.1, 1.25, 1.1], desc: 'Muralha de escudos; forte contra cavalaria.' },
  flancos: { name: 'Flancos reforçados', icon: '↔️', shares: [0.4, 0.2, 0.4], att: [1.2, 0.85, 1.2], def: [1, 0.9, 1], desc: 'Envolve o inimigo; o centro é fraco.' },
};
const LAND_MATCH = { cunha: { linha: 1.1, falange: 0.88 }, falange: { cunha: 1.12, flancos: 0.9 }, flancos: { falange: 1.1, linha: 0.92 }, linha: { flancos: 1.08, cunha: 0.92 } };
const LAND_TACTICS = { chuva_flechas: { name: 'Chuva de flechas', icon: '🏹', needs: 'arqueiros', text: 'Arqueiros causam +35% de dano nesta rodada.' }, carga: { name: 'Carga de cavalaria', icon: '🐎', needs: 'cavalaria', text: '+40% de ataque nos flancos, mas a cavalaria sofre mais.' }, reforcar: { name: 'Reforçar o moral', icon: '📣', needs: null, text: 'Defesa +20% e moral +6.' }, cerco_magico: { name: 'Barragem arcana', icon: '🔮', needs: 'magica', text: 'Magos aumentam o ataque em +30%.' } };

// ---------------------------------------------------------------- MAR
const SEA = {
  mar_aberto: { name: 'Mar aberto', icon: '🌊', att: 1, def: 1, size: { small: 1, medium: 1, large: 1 } },
  costa: { name: 'Águas costeiras', icon: '🏖️', att: 1, def: 1.1, size: { small: 1.15, medium: 1, large: 0.9 } },
  recife: { name: 'Recifes', icon: '🪸', att: 0.95, def: 1.05, size: { small: 1.1, medium: 0.85, large: 0.65 } },
  tempestade: { name: 'Tempestade', icon: '⛈️', att: 0.88, def: 1, size: { small: 0.9, medium: 1, large: 1.05 } },
  nevoeiro: { name: 'Nevoeiro', icon: '🌫️', att: 0.92, def: 1, size: { small: 1.1, medium: 1, large: 0.95 } },
};
const SIZE = { barco_guerra: 'small', galeao_guerra: 'medium', navio_linha: 'large' };
const NAVAL_FORMATIONS = {
  linha: { name: 'Linha de batalha', icon: '⚓', shares: [0.33, 0.34, 0.33], att: [1, 1.1, 1], def: [1, 1.1, 1], desc: 'Fogo concentrado em bordadas; equilibrada.' },
  abordagem: { name: 'Abordagem em massa', icon: '🪝', shares: [0.33, 0.34, 0.33], att: [1.2, 1.2, 1.2], def: [0.9, 0.9, 0.9], desc: 'Ataque forte de perto, mas expõe os cascos.' },
  cunha: { name: 'Cunha de galeões', icon: '🔺', shares: [0.2, 0.6, 0.2], att: [0.9, 1.25, 0.9], def: [0.95, 0.95, 0.95], desc: 'Rompe o centro inimigo; flancos fracos.' },
  lobos: { name: 'Matilha de flanco', icon: '🐺', shares: [0.4, 0.2, 0.4], att: [1.2, 0.85, 1.2], def: [1, 0.9, 1], desc: 'Barcos ágeis envolvem pelos lados.' },
};
const NAVAL_MATCH = { cunha: { linha: 1.1, lobos: 0.9 }, linha: { lobos: 1.1, abordagem: 0.92 }, lobos: { cunha: 1.12, linha: 0.9 }, abordagem: { linha: 1.08, cunha: 0.92 } };
const NAVAL_TACTICS = { salva: { name: 'Salva de canhões', icon: '💥', needs: 'naval', text: '+30% de ataque em todas as alas nesta rodada.' }, abordar: { name: 'Abordagem!', icon: '🪝', needs: 'naval', text: '+25% de ataque, mas as baixas dos dois lados sobem 20%.' }, brulote: { name: 'Brulote', icon: '🔥', needs: 'naval', text: 'Um barco incendiado destrói 28% da ala inimiga mais forte (você perde o barco).' }, reforcar: { name: 'Disciplina de bordo', icon: '📣', needs: null, text: 'Defesa +20% e moral +6.' } };

const ORDERS = { avancar: { name: 'Avançar', icon: '⬆️', att: 1.25, def: 0.85 }, manter: { name: 'Manter a linha', icon: '⏹️', att: 0.9, def: 1.25 }, flanquear: { name: 'Flanquear', icon: '↩️', att: 1.1, def: 0.9 }, recuar: { name: 'Recuar', icon: '⬇️', att: 0.4, def: 1.1 } };
const NAVAL_ORDER_LABEL = { avancar: ['⬆️', 'Aproximar e disparar'], manter: ['⏹️', 'Manter a linha de fogo'], flanquear: ['↩️', 'Ganhar o vento'], recuar: ['⬇️', 'Romper contato'] };
const MAGE_TACTIC = { apoio_mago: { name: 'Apoio do mago', icon: '🧙', needs: null, text: 'O mago do exército lança sua magia: ataque maior nesta rodada.' } };
const VARIANTS = {
  terra: { TERRAIN: LAND_TERRAIN, FORMATIONS: LAND_FORMATIONS, MATCH: LAND_MATCH, TACTICS: LAND_TACTICS, WING: ['Esquerda', 'Centro', 'Direita'], side: { you: '🛡️ Você', enemy: '👹 Inimigo' } },
  naval: { TERRAIN: SEA, FORMATIONS: NAVAL_FORMATIONS, MATCH: NAVAL_MATCH, TACTICS: NAVAL_TACTICS, WING: ['Barlavento', 'Centro', 'Sotavento'], side: { you: '⚓ Sua frota', enemy: '🏴‍☠️ Frota inimiga' } },
};
const MAX_ROUNDS = 6;

// ---------------------------------------------------------------- tropas
function owned(kid) {
  const o = {}; for (const r of qa('SELECT unit_key k, SUM(quantity) q FROM army_units WHERE kingdom_id = ? GROUP BY unit_key', kid)) o[r.k] = r.q;
  for (const a of qa("SELECT composition_json c FROM armies WHERE kingdom_id = ? AND COALESCE(is_home,0) = 0 AND status NOT IN ('dissolvido')", kid)) for (const [k, n] of Object.entries(jget(a.c, {}))) o[k] = Math.max(0, (o[k] || 0) - n);
  for (const k of Object.keys(o)) if (!(o[k] > 0) || !Units.getUnit(k) || Units.getUnit(k).category === 'naval') delete o[k]; return o;
}
const cat = (k) => (Units.getUnit(k) || {}).category;
const count = (w) => Object.values(w).reduce((a, b) => a + b, 0);
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
function splitWings(comp, formation, variant) {
  const f = VARIANTS[variant].FORMATIONS[formation]; const wings = [{}, {}, {}];
  for (const [k, n] of Object.entries(comp)) {
    const c = cat(k); let sh = f.shares.slice();
    if (variant === 'terra') { if (c === 'cavalaria') sh = formation === 'flancos' ? [0.5, 0, 0.5] : [0.4, 0.2, 0.4]; if (c === 'magica' || c === 'apoio') sh = [0.15, 0.7, 0.15]; }
    else { if (SIZE[k] === 'small') sh = [0.4, 0.2, 0.4]; if (SIZE[k] === 'large') sh = [0.15, 0.7, 0.15]; }
    let left = n; sh.forEach((s, i) => { const q = i === 2 ? left : Math.round(n * s); wings[i][k] = Math.min(left, q); left -= wings[i][k]; });
  }
  return wings.map(w => Object.fromEntries(Object.entries(w).filter(([, n]) => n > 0)));
}
function tacticAtt(variant, tactic, k, i, st) {
  const c = cat(k);
  if (variant === 'terra') { if (tactic === 'chuva_flechas' && c === 'arqueiros') return 1.35; if (tactic === 'carga' && c === 'cavalaria' && i !== 1) return 1.4; if (tactic === 'cerco_magico' && c === 'magica') return 1.3; }
  else { if (tactic === 'salva') return 1.3; if (tactic === 'abordar') return 1.25; }
  if (tactic === 'apoio_mago' && st && st.magePower) return 1 + st.magePower; return 1;
}
function power(w, terr, variant, formation, i, order, isDefender, tactic, st) {
  const V = VARIANTS[variant]; const T = V.TERRAIN[terr]; const F = V.FORMATIONS[formation]; const O = ORDERS[order]; let att = 0, def = 0;
  for (const [k, n] of Object.entries(w)) {
    const u = Units.getUnit(k); if (!u || n <= 0) continue; let a = u.attack * n, d = u.defense * n;
    if (variant === 'terra') { if (u.category === 'cavalaria') { a *= T.cav; d *= T.cav; } if (u.category === 'arqueiros') a *= T.arc; } else { const m = (T.size || {})[SIZE[k]] || 1; a *= m; d *= m; }
    att += a * tacticAtt(variant, tactic, k, i, st); def += d;
  }
  att *= F.att[i] * O.att * (isDefender ? 1 : T.att); def *= F.def[i] * O.def * (isDefender ? T.def : 1) * (tactic === 'reforcar' ? 1.2 : 1); return { att, def };
}
function enemyOrders(st) {
  const base = { militarista: ['avancar', 'avancar', 'flanquear'], expansionista: ['flanquear', 'avancar', 'flanquear'], mercantil: ['manter', 'avancar', 'manter'], diplomatico: ['manter', 'manter', 'manter'], isolacionista: ['manter', 'manter', 'manter'] }[st.personality] || ['avancar', 'manter', 'avancar'];
  return base.map((o, i) => { if (count(st.e[i]) === 0) return 'manter'; if (rnd() < 0.25) return pick(['avancar', 'manter', 'flanquear']); if (count(st.p[i]) === 0) return 'avancar'; return o; });
}
function applyLoss(w, frac, mult = 1) { const lost = {}; for (const [k, n] of Object.entries(w)) { const l = Math.min(n, Math.round(n * frac * mult + (rnd() < (n * frac * mult) % 1 ? 1 : 0))); if (l > 0) { w[k] = n - l; lost[k] = l; } if (w[k] <= 0) delete w[k]; } return lost; }
const tacName = (st, t) => ({ ...VARIANTS[st.variant].TACTICS, ...MAGE_TACTIC }[t] || { name: t, icon: '✨' });
const orderLabel = (st, o) => st.variant === 'naval' ? NAVAL_ORDER_LABEL[o] : [ORDERS[o].icon, ORDERS[o].name];

function playRound(st, orders, tactic) {
  const V = VARIANTS[st.variant]; const eo = enemyOrders(st); st.round++; const lines = [`— Rodada ${st.round} —`];
  const pDef = DEF_KINDS.includes(st.kind), eDef = OFF_KINDS.includes(st.kind); const pm = st.pmods || { att: 1, def: 1 };
  const tacP = tactic, tacE = st.round === 3 && rnd() < 0.5 ? pick(st.variant === 'naval' ? ['reforcar', 'salva'] : ['reforcar', 'carga']) : null; if (tactic) st.used[tactic] = true;
  if (tactic) { const t = tacName(st, tactic); lines.push(`${t.icon} Você ordena: ${t.name}.`); } if (tacE) { const t = tacName(st, tacE); lines.push(`${t.icon} O inimigo usa: ${t.name}.`); }
  let lossP = 0, lossE = 0; const brute = []; const abord = tacP === 'abordar' || tacE === 'abordar';
  if (tacP === 'brulote') { let bi = 0, bn = -1; for (let i = 0; i < 3; i++) if (count(st.e[i]) > bn) { bn = count(st.e[i]); bi = i; } const le = applyLoss(st.e[bi], 0.28); const ce = count(le); lossE += ce; for (const [k, n] of Object.entries(le)) st.lost.e[k] = (st.lost.e[k] || 0) + n; let own = null; for (let i = 0; i < 3 && !own; i++) { const k = Object.keys(st.p[i]).sort((a, b) => ({ small: 0, medium: 1, large: 2 }[SIZE[a]] - { small: 0, medium: 1, large: 2 }[SIZE[b]]))[0]; if (k) { st.p[i][k]--; if (st.p[i][k] <= 0) delete st.p[i][k]; st.lost.p[k] = (st.lost.p[k] || 0) + 1; lossP += 1; own = k; } } lines.push(`🔥 O brulote${own ? ` (${Units.getUnit(own).name} sacrificado)` : ''} devora ${ce} navios da ala ${V.WING[bi]} inimiga.`); void brute; }
  for (let i = 0; i < 3; i++) {
    const wp = st.p[i], we = st.e[i]; const terr = st.terrain[i];
    const pp = power(wp, terr, st.variant, st.formation.p, i, orders[i], pDef, tacP, st), pe = power(we, terr, st.variant, st.formation.e, i, eo[i], eDef, tacE, st);
    pp.att *= pm.att; pp.def *= pm.def;
    let flankP = 1, flankE = 1; if (orders[i] === 'flanquear') flankP = eo[i] === 'manter' ? 1.2 : eo[i] === 'avancar' ? 0.92 : 1; if (eo[i] === 'flanquear') flankE = orders[i] === 'manter' ? 1.2 : orders[i] === 'avancar' ? 0.92 : 1;
    const mP = (V.MATCH[st.formation.p] || {})[st.formation.e] || 1, mE = (V.MATCH[st.formation.e] || {})[st.formation.p] || 1; const rP = 0.85 + rnd() * 0.3, rE = 0.85 + rnd() * 0.3;
    const atkP = pp.att * flankP * mP * rP, atkE = pe.att * flankE * mE * rE; const fracToE = count(we) ? clamp(atkP / (atkP + pe.def * 1.1 + 1) * 0.4, 0, 0.55) : 0; const fracToP = count(wp) ? clamp(atkE / (atkE + pp.def * 1.1 + 1) * 0.4, 0, 0.55) : 0;
    const nP = count(wp), nE = count(we); const boost = abord ? 1.2 : 1; const lE = applyLoss(we, fracToE, boost), lP = applyLoss(wp, fracToP, (orders[i] === 'recuar' ? 0.5 : (tacP === 'carga' ? 1.1 : 1)) * boost); const cP = count(lP), cE = count(lE); lossP += cP; lossE += cE;
    for (const [k, n] of Object.entries(lP)) st.lost.p[k] = (st.lost.p[k] || 0) + n; for (const [k, n] of Object.entries(lE)) st.lost.e[k] = (st.lost.e[k] || 0) + n;
    const [oi, on] = orderLabel(st, orders[i]), [ei, en] = orderLabel(st, eo[i]); lines.push(`${V.WING[i]} (${V.TERRAIN[terr].icon} ${V.TERRAIN[terr].name}): você ${oi} ${on} × inimigo ${ei} ${en} → você perdeu ${cP}/${nP}, eles ${cE}/${nE}.`);
  }
  const tp = Math.max(1, count(st.initial.p)), te = Math.max(1, count(st.initial.e)); st.morale.p = clamp(st.morale.p - lossP / tp * 70 + (lossE / te * 25) * 0.4 + (tactic === 'reforcar' ? 6 : 0) - (orders.filter(o => o === 'recuar').length * 3), -20, 100); st.morale.e = clamp(st.morale.e - lossE / te * 70 + (lossP / tp * 25) * 0.4 + (tacE === 'reforcar' ? 6 : 0), -20, 100);
  lines.push(`Moral: você ${Math.round(st.morale.p)} · inimigo ${Math.round(st.morale.e)}.`); st.log.push(...lines);
  const allP = st.p.every(w => count(w) === 0), allE = st.e.every(w => count(w) === 0);
  if (allE || st.morale.e <= 0) st.status = 'vitoria'; else if (allP || st.morale.p <= 0) st.status = 'derrota'; else if (st.round >= MAX_ROUNDS) st.status = st.morale.p >= st.morale.e + 8 ? 'vitoria' : st.morale.e >= st.morale.p + 8 ? 'derrota' : 'empate';
  return st;
}
const proxyEnemy = (power, naval) => { const pw = Math.max(20, Math.round(power)); return naval ? { barco_guerra: Math.round(pw * 0.5), galeao_guerra: Math.round(pw * 0.35), navio_linha: Math.max(1, Math.round(pw * 0.15)) } : { soldado: Math.round(pw * 0.5), arqueiro: Math.round(pw * 0.3), cavaleiro: Math.round(pw * 0.2) }; };
const setupEnemy = (power) => proxyEnemy(power, false);
function baseState(kind, variant, ai, playerComp, enemyComp, formationP, terrain, extra = {}) {
  const V = VARIANTS[variant]; const eForm = pick(Object.keys(V.FORMATIONS));
  const st = { kind, variant, aiId: ai ? ai.id : null, aiName: ai ? ai.name : 'Bandoleiros', personality: ai ? ai.personality : 'militarista', round: 0, formation: { p: V.FORMATIONS[formationP] ? formationP : 'linha', e: eForm }, terrain, morale: { p: 100, e: 100 }, status: 'em_curso', used: {}, log: [], lost: { p: {}, e: {} }, pmods: { att: 1, def: 1 }, ...extra };
  st.p = splitWings(playerComp, st.formation.p, variant); st.e = splitWings(enemyComp, eForm, variant); st.initial = { p: { ...playerComp }, e: { ...enemyComp } };
  st.log.push(`${variant === 'naval' ? 'Mar' : 'Terreno'}: ${terrain.map((t, i) => `${V.WING[i]} ${V.TERRAIN[t].icon} ${V.TERRAIN[t].name}`).join(' · ')}. Formação inimiga: ${V.FORMATIONS[eForm].icon} ${V.FORMATIONS[eForm].name}.`); return st;
}
function newState(kid, kind, ai, enemyComp, formation) {
  const comp = owned(kid); if (count(comp) <= 0) throw new Error('Você não tem tropas em casa para comandar uma batalha.');
  return baseState(kind, 'terra', ai, comp, enemyComp, formation || 'linha', [pick(Object.keys(LAND_TERRAIN).slice(0, 5)), pick(Object.keys(LAND_TERRAIN).slice(0, 5)), pick(Object.keys(LAND_TERRAIN).slice(0, 5))]);
}
function save(id, st, extra = {}) { db.prepare('UPDATE tac_battles SET state_json = ?, status = ?, result_json = COALESCE(?, result_json), deadline_day = COALESCE(?, deadline_day) WHERE id = ?').run(JSON.stringify(st), st.status === 'em_curso' ? (extra.pending ? 'pendente' : 'em_curso') : 'concluida', extra.result ? JSON.stringify(extra.result) : null, extra.deadline ?? null, id); }

// ---------------------------------------------------------------- configurações
function mode(kid) { const r = q1('SELECT mode m FROM tac_settings WHERE kingdom_id = ?', kid); return r ? r.m : 'auto'; }
function offenseMode(kid) { const r = q1('SELECT offense o FROM tac_settings WHERE kingdom_id = ?', kid); return r ? r.o : 'auto'; }
function setMode(kid, m) { if (!['auto', 'comandar'].includes(m)) throw new Error('Modo inválido.'); db.prepare('INSERT INTO tac_settings (kingdom_id, mode) VALUES (?, ?) ON CONFLICT(kingdom_id) DO UPDATE SET mode = excluded.mode').run(kid, m); return { message: m === 'comandar' ? '🛡️ As defesas contra incursões esperarão o seu comando (5 dias; depois são automáticas).' : '⚙️ As defesas serão resolvidas automaticamente.' }; }
function setOffense(kid, m) { if (!['auto', 'comandar'].includes(m)) throw new Error('Modo inválido.'); db.prepare("INSERT INTO tac_settings (kingdom_id, mode, offense) VALUES (?, 'auto', ?) ON CONFLICT(kingdom_id) DO UPDATE SET offense = excluded.offense").run(kid, m); return { message: m === 'comandar' ? '🎮 Seus ataques e batalhas navais serão COMANDADOS por você (rodada a rodada).' : '⚙️ Seus ataques e batalhas navais serão resolvidos automaticamente (sorteio clássico).' }; }
const busy = (kid) => q1("SELECT 1 x FROM tac_battles WHERE kingdom_id = ? AND status IN ('pendente','em_curso')", kid);
function shouldCommand(kid) { return mode(kid) === 'comandar' && !busy(kid) && count(owned(kid)) > 0; }

// ---------------------------------------------------------------- criação
function createDefense(kid, ai, day, atkComp) { const st = newState(kid, 'defesa', ai, atkComp, 'linha'); const r = db.prepare("INSERT INTO tac_battles (kingdom_id, kind, ai_id, status, state_json, day, deadline_day) VALUES (?, 'defesa', ?, 'pendente', ?, ?, ?)").run(kid, ai.id, JSON.stringify(st), day, day + 5); return { id: r.lastInsertRowid, message: `🛡️ ${ai.name} invade a fronteira! Há uma batalha esperando o seu comando (5 dias) — aba Guerra.` }; }
function start(kid, kind, formation) {
  if (!['treino', 'escaramuca'].includes(kind)) throw new Error('Tipo inválido.'); if (busy(kid)) throw new Error('Conclua a batalha em andamento antes.');
  const total = count(owned(kid)); const enemy = setupEnemy(Math.max(15, total * (kind === 'treino' ? 0.9 : 1.05))); const st = newState(kid, kind, null, enemy, formation && LAND_FORMATIONS[formation] ? formation : 'linha'); const day = kDay(kid);
  const r = db.prepare("INSERT INTO tac_battles (kingdom_id, kind, ai_id, status, state_json, day, deadline_day) VALUES (?, ?, NULL, 'em_curso', ?, ?, 0)").run(kid, kind, JSON.stringify(st), day); return { id: r.lastInsertRowid, message: kind === 'treino' ? '🎯 Treino de campo iniciado (sem baixas reais).' : '⚔️ Escaramuça contra bandoleiros iniciada (baixas e recompensas reais).' };
}
function lanesFor(territory, naval) {
  if (naval) { const t = territory.terrain; const table = t === 'costa' ? [['costa', 45], ['recife', 25], ['mar_aberto', 20], ['nevoeiro', 10]] : [['mar_aberto', 50], ['nevoeiro', 20], ['tempestade', 15], ['recife', 15]]; const roll = () => { let r = rnd() * 100; for (const [k, w] of table) { if ((r -= w) <= 0) return k; } return 'mar_aberto'; }; return [roll(), roll(), roll()]; }
  const mapKey = (t) => (LAND_TERRAIN[t] && t !== 'oceano' ? t : 'planicie'); const center = mapKey(territory.terrain);
  const near = qa('SELECT terrain FROM territories WHERE ABS(row - ?) <= 1 AND ABS(col - ?) <= 1 AND NOT (row = ? AND col = ?) AND terrain NOT IN (\'oceano\')', territory.row, territory.col, territory.row, territory.col).map(x => mapKey(x.terrain));
  const side = () => (near.length && rnd() < 0.5 ? pick(near) : center); return [side(), center, side()];
}
function createOffensive(kid, ctx) {
  if (busy(kid)) throw new Error('Conclua a batalha pendente antes de iniciar outra (aba Guerra → Comando de campo).');
  const M = Mil(); const army = q1('SELECT * FROM armies WHERE id = ? AND kingdom_id = ?', ctx.armyId, kid); const ai = q1('SELECT * FROM ai_kingdoms WHERE id = ?', ctx.aiId); const territory = q1('SELECT * FROM territories WHERE id = ?', ctx.territoryId); const day = kDay(kid);
  const variant = ctx.naval ? 'naval' : 'terra'; const kind = ctx.naval ? 'naval' : 'ofensiva'; const enemyPower = ctx.defenseOverride !== undefined ? ctx.defenseOverride : M.aiDefensePower(ai, day); const enemy = proxyEnemy(enemyPower, ctx.naval); const comp = { ...ctx.comp };
  const stance = (W.BATTLE_STANCES || {})[ctx.stanceKey] || null; const mage = army.mage_id ? q1('SELECT * FROM mages WHERE id = ?', army.mage_id) : null;
  const st = baseState(kind, variant, ai, comp, enemy, ctx.stanceKey === 'defensiva' ? 'falange' : ctx.stanceKey === 'flanqueamento' ? (ctx.naval ? 'lobos' : 'flancos') : ctx.stanceKey === 'ofensiva' ? 'cunha' : 'linha', lanesFor(territory, ctx.naval), { ctx: { armyId: army.id, armyName: army.name, territoryId: territory.id, row: territory.row, col: territory.col, terrain: territory.terrain, aiId: ai.id, stanceKey: ctx.stanceKey || null, naval: !!ctx.naval, comp, siegeId: ctx.siegeId || null, defenseOverride: ctx.defenseOverride, useOverride: true } });
  const general = 1 + M.generalBonus(army.general_id, 'attack'); const sup = clamp(army.supplies, 40, 100) / 100;
  st.pmods = { att: M.techMult(kid) * general * sup * (stance ? stance.atkMult : 1), def: stance ? stance.defMult : 1 };
  st.morale.p = clamp(army.morale, 30, 100); if (mage) { const sch = require('./magicCatalog').SCHOOLS[mage.school]; st.magePower = ((sch && sch.effect && sch.effect.combatPower) || 0.04) + mage.power / 400; st.ctx.mage = mage.name; }
  st.log.push(`${ctx.naval ? '⚓ Sua frota' : '⚔️ Seu exército'} "${army.name}" ataca ${ai.name} em (${territory.row + 1},${territory.col + 1}). ${st.pmods.att !== 1 ? `Modificadores de comando: ataque ×${st.pmods.att.toFixed(2)} (tecnologia, general, suprimentos${stance ? ', postura' : ''}).` : ''} Moral inicial: ${Math.round(st.morale.p)}.`);
  const r = db.prepare("INSERT INTO tac_battles (kingdom_id, kind, ai_id, status, state_json, day, deadline_day) VALUES (?, ?, ?, 'pendente', ?, ?, ?)").run(kid, kind, ai.id, JSON.stringify(st), day, day + OFF_DEADLINE);
  db.prepare("UPDATE armies SET status = 'em_campanha' WHERE id = ?").run(army.id);
  return { id: r.lastInsertRowid, battleId: r.lastInsertRowid, pending: true, message: `🎮 ${ctx.naval ? 'Batalha naval' : 'Batalha'} contra ${ai.name} pronta: comande a frota/o exército (${OFF_DEADLINE} dias para decidir; depois é resolvida pelo sorteio clássico).` };
}

// ---------------------------------------------------------------- jogo
function get(kid, id) { const b = q1('SELECT * FROM tac_battles WHERE id = ? AND kingdom_id = ?', id, kid); if (!b) throw new Error('Batalha não encontrada.'); return { b, st: jget(b.state_json, null) }; }
function setFormation(kid, id, formation) { const { b, st } = get(kid, id); if (b.status === 'concluida') throw new Error('Batalha encerrada.'); if (st.round > 0) throw new Error('A formação só pode ser mudada antes da primeira rodada.'); const V = VARIANTS[st.variant]; if (!V.FORMATIONS[formation]) throw new Error('Formação inválida.'); st.formation.p = formation; st.p = splitWings(st.initial.p, formation, st.variant); st.log.push(`Você adotou a formação ${V.FORMATIONS[formation].icon} ${V.FORMATIONS[formation].name}.`); save(id, st, { pending: b.status === 'pendente' }); return { message: `Formação: ${V.FORMATIONS[formation].name}.` }; }
function outcomeOf(st) {
  const lossP = sum(st.lost.p) / Math.max(1, count(st.initial.p)); let tier, ratio;
  if (st.status === 'vitoria') { const dec = (st.morale.e <= 0 || st.e.every(w => count(w) === 0)) && lossP < 0.30; tier = dec ? 'vitoria_decisiva' : 'vitoria'; ratio = dec ? 72 : 60 + clamp((st.morale.p - st.morale.e) / 10, 0, 6); }
  else if (st.status === 'derrota') { const dec = lossP >= 0.55 || (st.morale.p <= 0 && lossP >= 0.4); tier = dec ? 'derrota_decisiva' : 'derrota'; ratio = dec ? 20 : 36; } else { tier = 'empate'; ratio = 50; }
  return { tier, ratio: clamp(Math.round(ratio), 2, 98) };
}
function finalizeOffensive(kid, id, st) {
  const M = Mil(); const c = st.ctx; const army = q1('SELECT * FROM armies WHERE id = ?', c.armyId); const ai = q1('SELECT * FROM ai_kingdoms WHERE id = ?', c.aiId); const territory = q1('SELECT * FROM territories WHERE id = ?', c.territoryId); const day = kDay(kid);
  const o = outcomeOf(st); const V = VARIANTS[st.variant]; const events = [{ icon: '🎮', text: `Batalha comandada em ${st.round} rodada(s): ${V.FORMATIONS[st.formation.p].name} contra ${V.FORMATIONS[st.formation.e].name}.` }];
  for (const u of Object.keys(st.used)) { const t = tacName(st, u); events.push({ icon: t.icon, text: `Tática usada: ${t.name}.` }); } events.push({ icon: st.variant === 'naval' ? '⛈️' : '🗺️', text: `Campo: ${st.terrain.map(t => V.TERRAIN[t].name).join(' / ')}.` });
  const res = M.resolveBattle(kid, army, ai, territory, day, c.stanceKey, c.comp, !!c.naval, c.defenseOverride, { tier: o.tier, ratio: o.ratio, lost: st.lost.p, events });
  if (c.siegeId) db.prepare("UPDATE sieges SET status = 'concluido' WHERE id = ?").run(c.siegeId);
  for (const k of Object.keys(st.initial.p)) db.prepare('UPDATE army_units SET experience = experience + ? WHERE kingdom_id = ? AND unit_key = ?').run(st.status === 'vitoria' ? 4 : 2, kid, k);
  const result = { status: st.status, tier: o.tier, rounds: st.round, lost: st.lost.p, killed: st.lost.e, text: res.message, report: res.report };
  save(id, st, { result }); return result;
}
function finalize(kid, id, st) {
  if (OFF_KINDS.includes(st.kind)) return finalizeOffensive(kid, id, st);
  const day = kDay(kid); const E = require('./gameEngine'); const result = { status: st.status, rounds: st.round, lost: st.lost.p, killed: st.lost.e, text: '' };
  if (st.kind !== 'treino') { for (const [k, n] of Object.entries(st.lost.p)) { const row = q1('SELECT id, quantity FROM army_units WHERE kingdom_id = ? AND unit_key = ? ORDER BY quantity DESC LIMIT 1', kid, k); if (row) db.prepare('UPDATE army_units SET quantity = MAX(0, quantity - ?) WHERE id = ?').run(Math.min(n, row.quantity), row.id); } }
  const gainXp = st.status === 'vitoria' ? 4 : 2; for (const k of Object.keys(st.initial.p)) db.prepare('UPDATE army_units SET experience = experience + ? WHERE kingdom_id = ? AND unit_key = ?').run(gainXp, kid, k);
  if (st.kind === 'defesa') { if (st.status === 'vitoria') { const loot = ri(60, 160); E.applyEffectToKingdom(kid, { stability: 2, gold: loot }); result.text = `Vitória na defesa contra ${st.aiName}: estabilidade +2, 💰 ${loot} em despojos.`; } else if (st.status === 'derrota') { const s = ri(3, 7), g = ri(40, 120); E.applyEffectToKingdom(kid, { stability: -s, gold: -g }); result.text = `Derrota: ${s} de estabilidade e 💰 ${g} em saques.`; } else result.text = 'Combate indeciso: os invasores recuaram sem saquear.'; }
  else if (st.kind === 'escaramuca') { if (st.status === 'vitoria') { const loot = ri(150, 400); E.applyEffectToKingdom(kid, { gold: loot, stability: 1 }); db.prepare('UPDATE campaign_state SET prestige = prestige + 8 WHERE kingdom_id = ?').run(kid); result.text = `Bandoleiros dispersos: 💰 ${loot} e +8 de prestígio.`; } else result.text = st.status === 'derrota' ? 'Os bandoleiros venceram e fugiram com o butim.' : 'Ninguém levou a melhor.'; }
  else result.text = 'Treino concluído: nenhuma baixa real; as tropas ganharam experiência.';
  const lostN = sum(st.lost.p); result.text += ` Baixas suas: ${st.kind === 'treino' ? '0 (simuladas: ' + lostN + ')' : lostN}.`; try { db.prepare('INSERT INTO gov_history (kingdom_id, day, icon, title) VALUES (?,?,?,?)').run(kid, day, st.status === 'vitoria' ? '🏆' : '⚔️', `Batalha tática (${st.kind}): ${st.status}. ${result.text}`); } catch (_e) { __kotDev(_e); /* noop */ }
  save(id, st, { result }); return result;
}
function round(kid, id, orders, tactic) {
  const { b, st } = get(kid, id); if (b.status === 'concluida') throw new Error('Batalha encerrada.'); if (!Array.isArray(orders) || orders.length !== 3 || orders.some(o => !ORDERS[o])) throw new Error('Dê uma ordem válida para cada ala.');
  if (tactic) { const T = { ...VARIANTS[st.variant].TACTICS, ...(st.magePower ? MAGE_TACTIC : {}) }[tactic]; if (!T) throw new Error('Tática inválida.'); if (st.used[tactic]) throw new Error('Esta tática já foi usada nesta batalha.'); if (T.needs && !st.p.some(w => Object.keys(w).some(k => cat(k) === T.needs && w[k] > 0))) throw new Error(`Você não tem ${T.needs === 'naval' ? 'navios' : T.needs} para esta tática.`); }
  playRound(st, orders, tactic || null); let result = null; if (st.status !== 'em_curso') result = finalize(kid, id, st); else save(id, st, { pending: b.status === 'pendente' });
  return { status: st.status, view: view(kid, id), result };
}
function auto(kid, id) { const { b, st } = get(kid, id); if (b.status === 'concluida') throw new Error('Batalha encerrada.'); let guard = 0; while (st.status === 'em_curso' && guard++ < 8) { const orders = [0, 1, 2].map(i => (count(st.p[i]) > count(st.e[i]) * 1.2 ? 'avancar' : 'manter')); playRound(st, orders, !st.used.reforcar && st.round === 2 ? 'reforcar' : null); } const result = finalize(kid, id, st); return { status: st.status, view: view(kid, id), result }; }
// resolve uma ofensiva pelo SORTEIO CLÁSSICO (o mesmo de antes da batalha tática): botão "sorteio clássico" e prazo esgotado
function classic(kid, id) {
  const { b, st } = get(kid, id); if (b.status === 'concluida') throw new Error('Batalha encerrada.'); if (!OFF_KINDS.includes(st.kind)) throw new Error('Só ataques e batalhas navais têm o modo clássico.');
  const M = Mil(); const c = st.ctx; const army = q1('SELECT * FROM armies WHERE id = ?', c.armyId); const ai = q1('SELECT * FROM ai_kingdoms WHERE id = ?', c.aiId); const territory = q1('SELECT * FROM territories WHERE id = ?', c.territoryId);
  const res = M.resolveBattle(kid, army, ai, territory, kDay(kid), c.stanceKey, c.comp, !!c.naval, c.defenseOverride); if (c.siegeId) db.prepare("UPDATE sieges SET status = 'concluido' WHERE id = ?").run(c.siegeId);
  st.status = res.report.tier.startsWith('vitoria') ? 'vitoria' : res.report.tier === 'empate' ? 'empate' : 'derrota'; const result = { status: st.status, tier: res.report.tier, rounds: 0, classic: true, text: res.message, report: res.report }; save(id, st, { result }); return { status: st.status, view: view(kid, id), result };
}
function cancel(kid, id) {
  const { b, st } = get(kid, id); if (b.status === 'concluida') throw new Error('Batalha encerrada.'); if (!OFF_KINDS.includes(st.kind)) throw new Error('Só um ataque pode ser cancelado.'); if (st.round > 0) throw new Error('A batalha já começou: não dá mais para recuar sem lutar (use "Recuar" nas alas).');
  if (!st.ctx.siegeId) db.prepare("UPDATE armies SET status = 'em_casa' WHERE id = ?").run(st.ctx.armyId); st.status = 'cancelada'; db.prepare("UPDATE tac_battles SET status = 'concluida', state_json = ?, result_json = ? WHERE id = ?").run(JSON.stringify(st), JSON.stringify({ status: 'cancelada', text: 'Ataque cancelado antes do combate: o exército recuou sem baixas.' }), id); return { message: st.ctx.siegeId ? '↩️ Assalto cancelado: o cerco continua.' : '↩️ Ataque cancelado: o exército voltou para casa sem baixas.' };
}
function tick(kid, day, notifications) {
  for (const b of qa("SELECT * FROM tac_battles WHERE kingdom_id = ? AND status = 'pendente' AND deadline_day <= ?", kid, day)) {
    try { const st = jget(b.state_json, {}); const r = OFF_KINDS.includes(st.kind) ? classic(kid, b.id) : auto(kid, b.id); notifications.push({ icon: OFF_KINDS.includes(st.kind) ? '⚔️' : '🛡️', category: r.status === 'vitoria' ? 'success' : 'warning', message: `${OFF_KINDS.includes(st.kind) ? '⚔️ Batalha não comandada' : '🛡️ Batalha não comandada'} resolvida automaticamente: ${r.status}. ${r.result.text}` }); }
    catch (_e) { __kotDev(_e); db.prepare("UPDATE tac_battles SET status = 'concluida' WHERE id = ?").run(b.id); }
  }
}
function view(kid, id) {
  const { b, st } = get(kid, id); const V = VARIANTS[st.variant]; const wingView = (w) => ({ units: Object.entries(w).map(([k, n]) => ({ key: k, name: (Units.getUnit(k) || {}).name || k, icon: (Units.getUnit(k) || {}).icon || '•', n })), total: count(w) });
  const tactics = Object.entries({ ...V.TACTICS, ...(st.magePower ? MAGE_TACTIC : {}) }).map(([k, t]) => ({ key: k, ...t, used: !!st.used[k], available: !st.used[k] && (!t.needs || st.p.some(w => Object.keys(w).some(u => cat(u) === t.needs && w[u] > 0))) }));
  const c = st.ctx; const off = OFF_KINDS.includes(st.kind);
  return { id: b.id, kind: st.kind, variant: st.variant, aiName: st.aiName, status: st.status, pending: b.status === 'pendente', deadlineDay: b.deadline_day, round: st.round, maxRounds: MAX_ROUNDS, morale: { p: Math.round(st.morale.p), e: Math.round(st.morale.e) }, formation: { p: st.formation.p, e: st.formation.e, pName: V.FORMATIONS[st.formation.p].name, eName: V.FORMATIONS[st.formation.e].name }, side: V.side,
    wings: [0, 1, 2].map(i => ({ name: V.WING[i], terrain: { key: st.terrain[i], ...V.TERRAIN[st.terrain[i]] }, p: wingView(st.p[i]), e: wingView(st.e[i]) })), tactics, log: st.log.slice(-40), result: jget(b.result_json, null), canChangeFormation: st.round === 0 && b.status !== 'concluida',
    orders: Object.keys(ORDERS).map(k => { const [icon, name] = orderLabel(st, k); return { key: k, name, icon }; }), formations: Object.entries(V.FORMATIONS).map(([k, f]) => ({ key: k, name: f.name, icon: f.icon, desc: f.desc })),
    offensive: off, canCancel: off && st.round === 0 && b.status !== 'concluida', canClassic: off && b.status !== 'concluida',
    title: off ? `${c.naval ? '⚓ Batalha naval' : '⚔️ Campanha'}: ${c.armyName} → ${st.aiName} em (${c.row + 1},${c.col + 1})` : null,
    stakes: off ? (c.siegeId ? 'Vitória: o cerco é rompido e o território CAI.' : 'Vitória com sobreviventes: o território é CONQUISTADO. Derrota: baixas pesadas e o general pode cair.') : null, mage: c && c.mage ? c.mage : null };
}
function overview(kid) { const comp = owned(kid); return { mode: mode(kid), offense: offenseMode(kid), available: Object.entries(comp).map(([k, n]) => ({ key: k, name: Units.getUnit(k).name, icon: Units.getUnit(k).icon, n })), total: count(comp), battles: qa('SELECT id, kind, status, day, deadline_day FROM tac_battles WHERE kingdom_id = ? ORDER BY id DESC LIMIT 8', kid).map(b => ({ ...b, result: null })), recent: qa("SELECT id, kind, result_json FROM tac_battles WHERE kingdom_id = ? AND status = 'concluida' ORDER BY id DESC LIMIT 5", kid).map(b => ({ id: b.id, kind: b.kind, result: jget(b.result_json, null) })), formations: Object.entries(LAND_FORMATIONS).map(([k, f]) => ({ key: k, name: f.name, icon: f.icon, desc: f.desc })) }; }
module.exports = { FORMATIONS: LAND_FORMATIONS, TERRAIN: LAND_TERRAIN, ORDERS, TACTICS: LAND_TACTICS, SEA, NAVAL_FORMATIONS, NAVAL_TACTICS, mode, setMode, offenseMode, setOffense, shouldCommand, createDefense, createOffensive, start, setFormation, round, auto, classic, cancel, tick, view, overview, owned, outcomeOf };
