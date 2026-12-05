// routes/map.js
const express = require('express');
const router = express.Router();
const { getMap, getTerritory, getOverlays } = require('../controllers/mapController');
const { requireAuth } = require('../middleware/auth');

// O mapa do mundo e visivel apenas para jogadores autenticados nesta etapa.
router.use(requireAuth);

router.get('/overlays', getOverlays);
router.get('/', getMap);
router.get('/territory/:id', getTerritory);

module.exports = router;
