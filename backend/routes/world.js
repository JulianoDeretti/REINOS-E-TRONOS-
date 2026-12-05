// routes/world.js — Etapa 37: /api/world/* e /api/tactical/*
const express = require('express');
const { requireAuth } = require('../middleware/auth');
const C = require('../controllers/worldController');
const world = express.Router(); const tactical = express.Router();
world.use(requireAuth); tactical.use(requireAuth);
world.get('/attention', C.attention); world.get('/search', C.search); world.get('/animations', C.animations);
world.get('/chains', C.chains); world.get('/market', C.market); world.post('/market/crises/:id/:option', C.marketCrisis);
world.get('/rivals', (req, res) => { try { return res.json(require('../game/rivals').view(require('../controllers/buildingsController').getKingdomIdForUser(req.userId))); } catch (e) { return res.status(400).json({ error: e.message }); } });
world.get('/ai', C.ai);
world.get('/pressure', C.pressure); world.post('/pressure/threat/:id/respond', C.pressureRespond); world.post('/pressure/rival', C.pressureOp); // Etapa 118
world.get('/mind', (req, res) => { try { return res.json({ kingdoms: require('../game/aiMind').view(require('../controllers/buildingsController').getKingdomIdForUser(req.userId)) }); } catch (err) { return res.status(400).json({ error: err.message }); } });
world.get('/vassals', (req, res) => { try { return res.json({ vassals: require('../game/aiVassals').view(require('../controllers/buildingsController').getKingdomIdForUser(req.userId)) }); } catch (err) { return res.status(400).json({ error: err.message }); } });
world.post('/vassals/:aiId/levy', (req, res) => { try { return res.json(require('../game/aiVassals').levy(require('../controllers/buildingsController').getKingdomIdForUser(req.userId), Number(req.params.aiId), (req.body || {}).percent)); } catch (err) { return res.status(400).json({ error: err.message }); } });
world.post('/vassals/:aiId/autonomy', (req, res) => { try { return res.json(require('../game/aiVassals').setAutonomy(require('../controllers/buildingsController').getKingdomIdForUser(req.userId), Number(req.params.aiId), (req.body || {}).value)); } catch (err) { return res.status(400).json({ error: err.message }); } });
world.post('/vassals/:aiId/request', (req, res) => { try { return res.json(require('../game/aiVassals').respond(require('../controllers/buildingsController').getKingdomIdForUser(req.userId), Number(req.params.aiId), (req.body || {}).answer)); } catch (err) { return res.status(400).json({ error: err.message }); } });
world.get('/chronicle', (req, res) => { try { return res.json({ chronicle: require('../game/aiMind').chronicle(require('../controllers/buildingsController').getKingdomIdForUser(req.userId), Number(req.query.limit) || 50) }); } catch (err) { return res.status(400).json({ error: err.message }); } }); world.post('/ai/people/:id/:action', C.aiAct);
world.get('/landmarks', C.landmarks); world.post('/landmarks', C.buildLandmark);
world.get('/capital', C.capital); world.post('/capital/:key', C.decide);
tactical.get('/', C.tacOverview); tactical.post('/mode', C.tacMode); tactical.post('/offense', C.tacOffense); tactical.post('/:id/classic', C.tacClassic); tactical.post('/:id/cancel', C.tacCancel); tactical.post('/start', C.tacStart);
tactical.get('/:id', C.tacGet); tactical.post('/:id/formation', C.tacFormation); tactical.post('/:id/round', C.tacRound); tactical.post('/:id/auto', C.tacAuto);
module.exports = { world, tactical };
