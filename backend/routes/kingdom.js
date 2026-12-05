// routes/kingdom.js
const express = require('express');
const router = express.Router();
const { getKingdom, createKingdom, updateKingdom } = require('../controllers/kingdomController');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);

router.get('/territory-preview', (req, res) => { try { return res.json(require('../game/cityDepth').foundPreview(null, Number(req.query.territoryId))); } catch (err) { return res.status(400).json({ error: err.message }); } });
router.get('/origins', (req, res) => { const O = require('../game/originCatalog'); const T = require('../game/lifeCatalog').TRAITS; const pick = (o) => Object.entries(o).map(([key, v]) => ({ key, name: v.name, icon: v.icon, story: v.story || v.text, bonus: v.bonus || '', cost: v.cost || '' })); return res.json({ origins: pick(O.ORIGINS), pasts: pick(O.PASTS), traditions: pick(O.TRADITIONS).map((x) => ({ ...x, culture: (O.TRADITION_CULTURE[x.key] || {}).text || '' })), principles: Object.entries(O.PRINCIPLES).map(([key, v]) => ({ key, name: v.name, icon: v.icon })), traits: Object.entries(T).map(([key, v]) => ({ key, name: v.name || key, icon: v.icon || '' })) }); });
router.get('/', getKingdom);
router.post('/', createKingdom);
router.put('/', updateKingdom);

router.get('/automation', (req, res) => { try { return res.json({ automations: require('../game/automation').list(require('../controllers/buildingsController').getKingdomIdForUser(req.userId)) }); } catch (e) { return res.status(400).json({ error: e.message }); } });
router.put('/automation', (req, res) => { try { const b = req.body || {}; return res.json({ automations: require('../game/automation').set(require('../controllers/buildingsController').getKingdomIdForUser(req.userId), String(b.key || ''), !!b.on) }); } catch (e) { return res.status(400).json({ error: e.message }); } });
router.get('/programs', (req, res) => { try { return res.json(require('../game/programs').list(require('../controllers/buildingsController').getKingdomIdForUser(req.userId))); } catch (e) { return res.status(400).json({ error: e.message }); } });
router.put('/programs', (req, res) => { try { const b = req.body || {}; return res.json(require('../game/programs').set(require('../controllers/buildingsController').getKingdomIdForUser(req.userId), String(b.key || ''), b.pct)); } catch (e) { return res.status(400).json({ error: e.message }); } });
router.get('/breakdown', requireAuth, (req, res) => { try { const kid = require('../controllers/buildingsController').getKingdomIdForUser(req.userId); const b = require('../game/gameEngine').getBreakdown(kid); return res.json(b || { empty: true, message: 'A decomposição aparece depois do próximo dia.' }); } catch (e) { return res.status(400).json({ error: e.message }); } });

module.exports = router;
