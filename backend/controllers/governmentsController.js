// controllers/governmentsController.js
const { GOVERNMENTS, CATEGORY_LABELS, getGovernment } = require('../game/governmentsCatalog');

function listGovernments(req, res) {
  return res.json({ categories: CATEGORY_LABELS, governments: GOVERNMENTS });
}

function getGovernmentByKey(req, res) {
  const gov = getGovernment(req.params.key);
  if (!gov) return res.status(404).json({ error: 'Forma de governo não encontrada.' });
  return res.json(gov);
}

module.exports = { listGovernments, getGovernmentByKey };
