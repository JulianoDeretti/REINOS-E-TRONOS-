// game/book.js — Etapa 49: LIVRO DO REINADO. A crônica do reinado até hoje (ou até o fim): quem governou, que obras ergueu, que marcos cumpriu, que crises superou e os momentos marcantes.
const db = require('../database/db'); const C = require('./campaignCatalog'); const Cal = require('./calendar');
const MARK = /\b(era|vit[oó]ria|derrota|coroa|rei\b|rainha|herdeir|guerra|paz|capital|obra|maravilha|conquist|cumprido|cen[aá]rio|tratado|aliança|revolta|peste|fome|festa|torneio|sucess)/i;
function book(kid) {
  const Camp = require('./campaignEngine'); const v = Camp.getView(kid); const k = db.prepare('SELECT name, current_day day FROM kingdoms WHERE id = ?').get(kid); const date = Cal.fields(k.day);
  const wonders = v.projects.filter((p) => p.built).map((p) => ({ name: p.name, icon: p.icon, desc: p.desc, day: p.builtDay, year: Cal.yearOf(p.builtDay || 1) })).sort((a, b) => a.day - b.day);
  const milestones = (v.milestones || []).filter((m) => m.done || (m.target && m.value >= m.target)).map((m) => ({ label: m.label, era: m.era }));
  const crises = db.prepare("SELECT kind, sev, status, start_day FROM campaign_crises WHERE kingdom_id = ? AND status IN ('encerrada','ativa') ORDER BY start_day").all(kid).map((c) => ({ name: (C.CRISES[c.kind] || {}).name || c.kind, icon: (C.CRISES[c.kind] || {}).icon || '⚠️', day: c.start_day, year: Cal.yearOf(c.start_day), status: c.status === 'ativa' ? 'em curso' : 'superada' }));
  const family = db.prepare('SELECT name, role, age, status FROM dynasty_members WHERE kingdom_id = ? ORDER BY id LIMIT 14').all(kid);
  const all = db.prepare('SELECT year, icon, title FROM history_events WHERE kingdom_id = ? ORDER BY id').all(kid); const marks = all.filter((e, i) => i < 3 || i >= all.length - 3 || MARK.test(e.title)); const seen = new Set(); const highlights = marks.filter((e) => { const key = e.year + e.title; if (seen.has(key)) return false; seen.add(key); return true; }).slice(0, 16);
  const sc = require('./scenarios').view(kid).current; const m = v.metrics || {};
  return { title: `O Livro do Reinado de ${k.name}`, kingdom: k.name, day: k.day, year: date.year, dateText: `${date.dayOfMonth} de ${date.monthName}, ${date.seasonLabel || date.season}, Ano ${date.year}`, era: v.era ? { name: v.era.name, icon: v.era.icon, desc: v.era.desc } : null, status: v.status || 'ativa', difficulty: v.difficulty, ironman: !!(v.ironman && v.ironman.on), end: v.end || null,
    stats: { population: Math.round(m.pop || 0), peakPopulation: v.peakPop || null, prestige: v.prestige || 0, score: v.score ? (v.score.total !== undefined ? v.score.total : v.score) : null, wonders: wonders.length, milestones: milestones.length, crisesSurvived: crises.filter((c) => c.status === 'superada').length },
    scenario: sc, wonders, milestones, crises, family, highlights, chronicleCount: all.length, recent: all.slice(-12).reverse() };
}
module.exports = { book };
