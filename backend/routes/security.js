// routes/security.js
const express = require('express');
const router = express.Router();
const c = require('../controllers/securityController');
const { requireAuth } = require('../middleware/auth');
router.use(requireAuth);
router.get('/', c.getSecurity);
router.post('/personnel', c.hirePersonnel);
router.post('/cases/:id/assign', c.assignDetective);
router.post('/operations', c.launchOperation);
router.post('/cases/:id/interrogate', c.interrogate);
router.post('/rehab', c.enrollRehab);
router.post('/protection', c.setProtection);
router.post('/stolen-goods/recover', c.recoverStolen);
router.post('/stolen-goods/ignore', c.ignoreStolen);
router.post('/extradite', c.requestExtradition);
module.exports = router;
