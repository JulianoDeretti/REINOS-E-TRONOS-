// routes/campaign.js — Etapa 34
const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const C = require('../controllers/campaignController');

router.use(requireAuth);
router.get('/', C.getCampaign);
router.post('/difficulty', C.setDifficulty);
router.post('/ironman', C.enableIronman);
router.get('/book', (req, res) => { try { return res.json(require('../game/book').book(require('../controllers/buildingsController').getKingdomIdForUser(req.userId))); } catch (e) { return res.status(400).json({ error: e.message }); } });
router.post('/crises/:id/decision', C.crisisDecision);
router.post('/projects/:key/build', C.buildProject);
router.post('/continue', C.continueFree);

module.exports = router;
