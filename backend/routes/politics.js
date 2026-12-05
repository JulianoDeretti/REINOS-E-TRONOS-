// routes/politics.js
const express = require('express');
const router = express.Router();
const c = require('../controllers/politicsController');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);
router.get('/', c.getPolitics);
router.post('/laws', c.enactLaw);
router.post('/demands/:id/resolve', c.resolveDemand);
router.post('/reforms', c.startReform);
router.post('/investigate', c.investigate);

module.exports = router;
