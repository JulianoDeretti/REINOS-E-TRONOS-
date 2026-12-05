// controllers/timeController.js
const db = require('../database/db');
const Engine = require('../game/gameEngine');
const { advanceAiKingdoms } = require('../game/aiKingdoms');
const { filter: filterNotifications } = require('../utils/notifyFilter');
const { getKingdomIdForUser } = require('./buildingsController');

const MAX_DAYS_PER_REQUEST = 30;

function getTime(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const kingdom = db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kingdomId);
  const day = kingdom.current_day;
  return res.json({
    day,
    season: Engine.getSeason(day),
    seasonLabel: Engine.SEASON_LABELS[Engine.getSeason(day)],
    year: Engine.getYear(day), seasonNotes: Engine.SEASON_NOTES[Engine.getSeason(day)], winterRamp: Engine.winterRamp(Engine.getYear(day)), ironman: !!require('../game/campaignEngine').ensureState(kingdomId).ironman, ...require('../game/calendar').fields(day),
  });
}

function advanceTime(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const days = Math.max(1, Math.min(MAX_DAYS_PER_REQUEST, Math.round(Number(req.body?.days) || 1)));

  const allNotifications = [];
  let last = null;
  for (let i = 0; i < days; i++) {
    last = Engine.advanceDay(kingdomId);
    allNotifications.push(...last.notifications);
  }

  // as cidades do jogador (alem da capital) tambem avancam, com sua
  // propria economia e populacao
  const settlementNotifications = Engine.advanceSettlementsForKingdom(kingdomId, days);
  allNotifications.push(...settlementNotifications);

  // o "relogio do mundo" acompanha quem estiver jogando: os reinos vizinhos
  // tambem expandem seu territorio pela mesma quantidade de dias
  const aiResult = advanceAiKingdoms(days);
  if (aiResult.claims > 0) {
    const plural = aiResult.claims === 1;
    allNotifications.push({
      icon: '🗺️', category: 'info',
      message: `Reinos vizinhos expandiram suas fronteiras (${aiResult.claims} ${plural ? 'nova região reivindicada' : 'novas regiões reivindicadas'}).`,
    });
  }

  try { require('../game/unlocks').announce(kingdomId); } catch (_e) { /* aviso de objetivo nunca derruba o avanço */ }
  return res.json({
    day: last.day,
    season: last.season,
    seasonLabel: last.seasonLabel, ...require('../game/calendar').fields(last.day), seasonNotes: Engine.SEASON_NOTES[last.season],
    year: last.year,
    daysAdvanced: days,
    notifications: filterNotifications(kingdomId, last.day, allNotifications),
  });
}


// Etapa 45: "avançar até acontecer algo" — roda dia a dia e PARA assim que algo pede o jogador: nova decisão, alerta, obra concluída, pesquisa concluída.
const MAX_UNTIL_DAYS = 60;
const LABEL = { decisao: ['📜', 'chegou uma nova decisão'], alerta: ['⚠️', 'um alerta pede atenção'], obra: ['🏗️', 'uma obra foi concluída'], pesquisa: ['🔬', 'uma pesquisa foi concluída'], estacao: ['🍂', 'a estação mudou'], limite: ['⏱️', 'nada de especial aconteceu no período'] };
function advanceUntil(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const m = Number(req.body?.maxDays); const maxDays = Number.isFinite(m) && req.body?.maxDays !== null && req.body?.maxDays !== '' ? Math.max(1, Math.min(MAX_UNTIL_DAYS, Math.round(m))) : 30; // ausente/inválido = 30; 0 ou negativo = 1
  const stopOn = new Set(Array.isArray(req.body?.stopOn) && req.body.stopOn.length ? req.body.stopOn : ['decisao', 'alerta', 'obra', 'pesquisa']);
  const one = (sql, ...a) => db.prepare(sql).get(...a);
  const maxEvent = one('SELECT COALESCE(MAX(id), 0) m FROM kingdom_events WHERE kingdom_id = ?', kingdomId).m;
  const building0 = one("SELECT COUNT(*) c FROM buildings WHERE kingdom_id = ? AND status <> 'active'", kingdomId).c;
  const research0 = one("SELECT COUNT(*) c FROM tech_research WHERE kingdom_id = ? AND status = 'active'", kingdomId).c;
  const season0 = Engine.getSeason(one('SELECT current_day d FROM kingdoms WHERE id = ?', kingdomId).d);
  const all = []; let last = null; let days = 0; let stop = null;
  for (let i = 0; i < maxDays && !stop; i++) {
    last = Engine.advanceDay(kingdomId); days++; all.push(...last.notifications);
    const fresh = filterNotifications(kingdomId, last.day, last.notifications.slice());
    const newEvents = db.prepare("SELECT id, event_key FROM kingdom_events WHERE kingdom_id = ? AND status = 'pending' AND id > ? ORDER BY id").all(kingdomId, maxEvent);
    if (stopOn.has('decisao') && newEvents.length) { const { getEventDef } = require('../game/eventsCatalog'); const titles = newEvents.map((e) => (getEventDef(e.event_key) || {}).title).filter(Boolean); stop = { reason: 'decisao', detail: titles.slice(0, 2).join(' · ') + (titles.length > 2 ? ` e mais ${titles.length - 2}` : '') }; }
    else if (stopOn.has('alerta') && fresh.some((n) => n.category === 'alert')) { stop = { reason: 'alerta', detail: String(fresh.find((n) => n.category === 'alert').message).slice(0, 140) }; }
    else if (stopOn.has('obra') && one("SELECT COUNT(*) c FROM buildings WHERE kingdom_id = ? AND status <> 'active'", kingdomId).c < building0) stop = { reason: 'obra', detail: (last.notifications.find((n) => /conclu|evoluiu/i.test(n.message)) || {}).message || '' };
    else if (stopOn.has('pesquisa') && one("SELECT COUNT(*) c FROM tech_research WHERE kingdom_id = ? AND status = 'active'", kingdomId).c < research0) stop = { reason: 'pesquisa', detail: (last.notifications.find((n) => /pesquisa|tecnologia/i.test(n.message)) || {}).message || '' };
    else if (stopOn.has('estacao') && Engine.getSeason(last.day) !== season0) stop = { reason: 'estacao', detail: last.seasonLabel };
  }
  if (!stop) stop = { reason: 'limite', detail: '' };
  const settlementNotifications = Engine.advanceSettlementsForKingdom(kingdomId, days); all.push(...settlementNotifications);
  const aiResult = advanceAiKingdoms(days); if (aiResult.claims > 0) all.push({ icon: '🗺️', category: 'info', message: `Reinos vizinhos expandiram suas fronteiras (${aiResult.claims} ${aiResult.claims === 1 ? 'nova região reivindicada' : 'novas regiões reivindicadas'}).` });
  try { require('../game/unlocks').announce(kingdomId); } catch (_e) { /* idem */ }
  const [icon, text] = LABEL[stop.reason];
  return res.json({ day: last.day, season: last.season, seasonLabel: last.seasonLabel, year: last.year, ...require('../game/calendar').fields(last.day), daysAdvanced: days, requested: maxDays, stoppedBy: { ...stop, icon, text }, notifications: filterNotifications(kingdomId, last.day, all) });
}

module.exports = {
  advanceUntil, getTime, advanceTime };
