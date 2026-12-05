// controllers/populationController.js
const db = require('../database/db');
const Buildings = require('../game/buildingsCatalog');
const Engine = require('../game/gameEngine');
const { getKingdomIdForUser } = require('./buildingsController');

function getPopulation(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const population = db.prepare('SELECT * FROM population WHERE kingdom_id = ?').get(kingdomId);
  const kingdom = db.prepare('SELECT tax_rate, happiness FROM kingdoms WHERE id = ?').get(kingdomId);
  const buildings = Engine.getBuildingsRaw(kingdomId).filter(b => b.status === 'active');

  const jobs = buildings.map((row) => {
    const def = Buildings.getDef(row.building_key);
    const stats = Buildings.getStatsAtLevel(def, row.level);
    if (stats.workersRequired <= 0) return null;
    return {
      buildingId: row.id,
      buildingKey: row.building_key,
      buildingName: def.name,
      icon: def.icon,
      profession: def.profession || 'Trabalhador',
      category: def.category,
      level: row.level,
      workersRequired: stats.workersRequired,
      workersAssigned: row.workers_assigned,
      efficiency: Math.round((stats.workersRequired > 0 ? Math.min(1, row.workers_assigned / stats.workersRequired) : 1) * 100),
    };
  }).filter(Boolean);

  const totalAssigned = jobs.reduce((s, j) => s + j.workersAssigned, 0);

  // agrupamento por profissao para uma visao geral
  const byProfession = {};
  for (const j of jobs) {
    if (!byProfession[j.profession]) byProfession[j.profession] = { profession: j.profession, assigned: 0, required: 0, icon: j.icon };
    byProfession[j.profession].assigned += j.workersAssigned;
    byProfession[j.profession].required += j.workersRequired;
  }
  // agrupamento por categoria (Etapa 14: visao setorial pedida na Fase 14)
  const byCategory = {};
  for (const j of jobs) {
    if (!byCategory[j.category]) byCategory[j.category] = { category: j.category, label: Buildings.CATEGORY_LABELS[j.category] || j.category, assigned: 0, required: 0 };
    byCategory[j.category].assigned += j.workersAssigned;
    byCategory[j.category].required += j.workersRequired;
  }
  const understaffed = jobs.filter(j => j.workersAssigned < j.workersRequired);
  const housingOccupied = Math.min(population.total, population.housing_capacity);
  const homeless = Math.max(0, population.total - population.housing_capacity);

  return res.json({
    total: population.total,
    employed: totalAssigned,
    unemployed: population.unemployed,
    unemploymentRate: population.total > 0 ? Math.round((population.unemployed / population.total) * 1000) / 10 : 0,
    employmentRate: population.total > 0 ? Math.round((totalAssigned / population.total) * 1000) / 10 : 0,
    totalAssigned,
    housing: {
      capacity: population.housing_capacity,
      occupied: housingOccupied,
      occupancyPct: population.housing_capacity > 0 ? Math.round((housingOccupied / population.housing_capacity) * 1000) / 10 : 0,
      vacant: Math.max(0, population.housing_capacity - population.total),
      homeless,
    },
    housingCapacity: population.housing_capacity,
    jobs,
    byProfession: Object.values(byProfession),
    byCategory: Object.values(byCategory).sort((a, b) => (b.required - b.assigned) - (a.required - a.assigned)),
    understaffedCount: understaffed.length,
    vacanciesTotal: jobs.reduce((s, j) => s + Math.max(0, j.workersRequired - j.workersAssigned), 0),
    economicClasses: Engine.computeEconomicClasses(population, kingdom),
  });
}

module.exports = { getPopulation };
