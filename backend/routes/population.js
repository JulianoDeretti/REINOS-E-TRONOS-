// routes/population.js
const express = require('express');
const router = express.Router();
const { getPopulation } = require('../controllers/populationController');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);
router.get('/', getPopulation);

// Etapa 137: moradores com rosto, pulso da população e atalhos personalizados
const { getKingdomIdForUser } = require('../controllers/buildingsController');
const Citizens = require('../game/citizens');
router.get('/citizens', (req, res) => { const kid = getKingdomIdForUser(req.userId); return res.json({ citizens: Citizens.citizens(kid, req.query.n) }); });
router.get('/pulse', (req, res) => { const kid = getKingdomIdForUser(req.userId); return res.json(Citizens.pulse(kid)); });


module.exports = router;
