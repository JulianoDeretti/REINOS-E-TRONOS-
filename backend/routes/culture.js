// routes/culture.js
const express = require('express');
const router = express.Router();
const c = require('../controllers/cultureController');
const { requireAuth } = require('../middleware/auth');
router.use(requireAuth);
router.get('/', c.getCulture);
router.post('/religion', c.foundReligion);
router.post('/tolerance', c.setTolerance);
router.post('/priests', c.hirePriest);
router.post('/artists', c.hireArtist);
router.post('/artworks', c.commissionArtwork);
router.post('/relics', c.enshrineRelic);
router.post('/festivals', c.holdFestival);
router.post('/monuments', c.dedicateMonument);
router.post('/missionaries', c.sendMissionary);
router.post('/pilgrimage', c.sendPilgrimage);
router.post('/spy', c.culturalSpy);
module.exports = router;
