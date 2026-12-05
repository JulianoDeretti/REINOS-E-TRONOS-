// routes/territories.js
const express = require('express');
const router = express.Router();
const { listTerritories, getTerritoryDetail, claimTerritory, negotiateTerritory } = require('../controllers/territoriesController');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);
router.get('/', listTerritories);
router.get('/:id', getTerritoryDetail);
router.post('/:id/claim', claimTerritory);
router.post('/:id/negotiate', negotiateTerritory);

module.exports = router;
