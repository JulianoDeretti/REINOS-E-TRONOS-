// routes/tech.js
const express = require('express');
const router = express.Router();
const c = require('../controllers/techController');
const { requireAuth } = require('../middleware/auth');
router.use(requireAuth);
router.get('/', c.getTech);
router.get('/completions', c.getCompletions);
router.post('/completions/seen', c.seenCompletions);
router.post('/research', c.startResearch);
router.delete('/research/:key', c.cancelResearch);
router.post('/settings', c.setSettings);
router.post('/researchers', c.hireResearcher);
router.post('/inventions/:id', c.decideInvention);
router.post('/spy', c.spy);
module.exports = router;
