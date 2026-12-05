require('../database/dev');
// controllers/charactersController.js
const db = require('../database/db');
const { ATTRIBUTE_LABELS } = require('../game/charactersCatalog');
const { getKingdomIdForUser } = require('./buildingsController');
const Life = require('../game/lifeEngine');

function serializeSummary(row) {
  return {
    id: row.id, name: row.name, role: row.role, icon: row.icon,
    age: row.age, sex: row.sex, personality: row.personality,
    loyalty: row.loyalty, reputation: row.reputation, status: row.status,
  };
}

function serializeFull(row, history) {
  let attributes = {};
  try { attributes = JSON.parse(row.attributes_json || '{}'); } catch (_e) { __kotDev(_e); /* noop */ }
  const attributesLabeled = Object.entries(attributes).map(([key, value]) => ({
    key, label: ATTRIBUTE_LABELS[key] || key, value,
  })).sort((a, b) => b.value - a.value);

  return {
    id: row.id, name: row.name, role: row.role, icon: row.icon,
    age: row.age, sex: row.sex, personality: row.personality,
    loyalty: row.loyalty, reputation: row.reputation, wealth: row.wealth,
    influence: row.influence, status: row.status, birthplace: row.birthplace,
    bio: row.bio, attributes: attributesLabeled,
    history: history.map(h => ({ id: h.id, day: h.day, icon: h.icon, title: h.title })),
  };
}

function listCharacters(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const characters = Life.listEnriched(kingdomId);
  const activeCount = characters.filter(c => c.status === 'ativo').length;
  return res.json({ characters, conspiracies: require('../game/lifeExtra').conspiracyView(kingdomId), spyNetworks: require('../game/lifeExtra').networkView(kingdomId), vacancies: require('../game/lifeExtra').vacancies(kingdomId), extras: Life.listExtras(kingdomId), total: characters.length, activeCount });
}

function getCharacter(req, res) {
  try { return res.json(Life.getProfile(getKingdomIdForUser(req.userId), Number(req.params.id))); }
  catch (err) { return res.status(404).json({ error: err.message }); }
}

function actOnCharacter(req, res) {
  try { return res.json(Life.act(getKingdomIdForUser(req.userId), Number(req.params.id), req.body.kind, req.body.amount)); }
  catch (err) { return res.status(400).json({ error: err.message }); }
}

function conspiracyAction(req, res) {
  try { return res.json(require('../game/lifeExtra').conspiracyAct(getKingdomIdForUser(req.userId), Number(req.params.id), (req.body || {}).kind, (req.body || {}).goal)); }
  catch (err) { return res.status(400).json({ error: err.message }); }
}

function networkAction(req, res) {
  try { const b = req.body || {}; return res.json(require('../game/lifeExtra').networkAct(getKingdomIdForUser(req.userId), Number(req.params.id), b.kind, b.agentId)); }
  catch (err) { return res.status(400).json({ error: err.message }); }
}

module.exports = { listCharacters, getCharacter, actOnCharacter, conspiracyAction, networkAction };
