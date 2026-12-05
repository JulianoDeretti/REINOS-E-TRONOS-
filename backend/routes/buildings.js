// routes/buildings.js
const express = require('express');
const router = express.Router();
const {
  getCatalog, listBuildings, startConstruction, upgradeBuilding, cancelConstruction, assignWorkers,
  reallocateWorkers, quoteBatch, startConstructionBatch, quoteUpgradeBatch, upgradeBatch, slotsStatus, slotsRent,
} = require('../controllers/buildingsController');
const { requireAuth } = require('../middleware/auth');

router.get('/catalog', requireAuth, getCatalog); // publico p/ qualquer usuario logado, nao exige reino

router.use(requireAuth);
router.get('/slots', slotsStatus);
router.post('/slots/rent', slotsRent);
router.get('/', listBuildings);
router.post('/', startConstruction);
router.put('/:id/upgrade', upgradeBuilding);
router.delete('/:id', cancelConstruction);
router.put('/:id/workers', assignWorkers);
router.post('/reallocate-workers', reallocateWorkers);
router.get('/batch-quote', quoteBatch);
router.post('/batch', startConstructionBatch);
router.get('/upgrade-batch-quote', quoteUpgradeBatch);
router.post('/upgrade-batch', upgradeBatch);

module.exports = router;
