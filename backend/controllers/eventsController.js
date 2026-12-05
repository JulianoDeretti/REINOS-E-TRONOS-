// controllers/eventsController.js
const db = require('../database/db');
const { getEventDef } = require('../game/eventsCatalog');
const Engine = require('../game/gameEngine');
const Content = require('../game/contentEngine');
const { getKingdomIdForUser } = require('./buildingsController');

function serialize(row) {
  const def = getEventDef(row.event_key); const nar = def ? Content.narrate(row.kingdom_id, def, row.id, row.day) : { title: '', text: '' };
  return {
    category: def?.category, theme: def?.theme || null, arc: def?.arc || null, dice: row.dice || null, applied: row.applied || null, tier: row.tier || null,
    id: row.id,
    key: row.event_key,
    day: row.day,
    status: row.status,
    icon: def?.icon || '📜',
    title: nar.title || def?.title || row.event_key,
    text: nar.text || def?.text || '',
    options: row.status === 'pending' ? (def?.options || []).map(o => ({ key: o.key, label: o.label, minigame: o.minigame ? o.minigame.game : null, preview: { effect: o.minigame ? o.minigame.tiers.bom.effect : Engine.scaleEffect(o.effect || {}, Engine.eventScaleFor(row.kingdom_id, def, o)), chance: typeof o.successChance === 'number' ? Math.round(Math.min(0.95, Math.max(0.05, o.successChance + Engine.luckBonus(row.kingdom_id))) * 100) : null, baseChance: typeof o.successChance === 'number' ? Math.round(o.successChance * 100) : null, luck: Math.round(Engine.luckBonus(row.kingdom_id) * 100), failure: o.failureEffect ? Engine.scaleEffect(o.failureEffect, Engine.eventScaleFor(row.kingdom_id, def, o)) : null, tiers: o.minigame ? { mestre: o.minigame.tiers.mestre.effect, fraco: o.minigame.tiers.fraco.effect } : null } })) : [], festival: def?.festivalKey || null,
    chosenOption: row.chosen_option,
    outcomeText: row.outcome_text,
    deadlineDay: row.deadline_day,
  };
}

function listEvents(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const pending = db.prepare("SELECT * FROM kingdom_events WHERE kingdom_id = ? AND status = 'pending' ORDER BY id DESC")
    .all(kingdomId).map(serialize);
  const resolved = db.prepare("SELECT * FROM kingdom_events WHERE kingdom_id = ? AND status IN ('resolved','expired') ORDER BY id DESC LIMIT 15")
    .all(kingdomId).map(serialize);
  const kingdom = db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kingdomId);
  // Códice: quantas das situações do catálogo (compostas + arcos + curadas de decisão) este reino já viveu
  const seenRows = db.prepare("SELECT DISTINCT event_key k FROM kingdom_events WHERE kingdom_id = ?").all(kingdomId); const { EVENTS } = require('../game/eventsCatalog');
  const lived = seenRows.filter(r => { const d = getEventDef(r.k); return d && !/^gen_/.test(r.k); }).length; const catalogN = EVENTS.filter(e => !/^gen_/.test(e.key)).length;
  return res.json({ pending, resolved, currentDay: kingdom ? kingdom.current_day : 1, codex: { lived, total: catalogN, composed: EVENTS.filter(e => e.composed).length } });
}

function resolveChoice(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const { optionKey } = req.body || {};
  if (!optionKey) return res.status(400).json({ error: 'Escolha uma opção.' });
  try {
    const updated = Engine.resolveEvent(kingdomId, Number(req.params.id), optionKey);
    return res.json(serialize(updated));
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
}

module.exports = { listEvents, resolveChoice };
