// routes/magic.js
const express = require('express');
const router = express.Router();
const c = require('../controllers/magicController');
const { requireAuth } = require('../middleware/auth');
router.use(requireAuth);
router.get('/', c.getMagic);
router.post('/mages', c.hireMage);
router.post('/cast', c.castSpell);
router.post('/ritual', c.discoverArtifact);
router.post('/summon', c.summonCreature);
router.post('/portal', c.openPortal);
router.post('/guild', c.foundGuild);
router.post('/dimensions/explore', c.exploreDimension);
module.exports = router;
