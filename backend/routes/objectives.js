// routes/objectives.js
const express = require('express');
const router = express.Router();
const { listObjectives, claimObjective, claimAllObjectives } = require('../controllers/objectivesController');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);
router.get('/', listObjectives);
router.post('/claim-all', claimAllObjectives);
router.post('/:key/claim', claimObjective);

module.exports = router;
