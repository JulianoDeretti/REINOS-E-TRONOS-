// utils/notifyFilter.js — anti-spam de notificacoes (Etapa 34)
// 1) mensagens iguais no mesmo avanco viram uma so, com contador (×N)
// 2) avisos/alertas/infos repetidos ficam em silencio por uma janela de dias (o problema continua na tela de resumo)
const seen = new Map();
const WINDOW = { warning: 30, alert: 20, info: 20 };
const EXEMPT = /conclu[ií]d|NOVA ERA|VIT[ÓO]RIA|DERROTA|Marco|superada|assumiu|faleceu|nasceu|casou|PERIGO|ESC[ÂA]NDALO|CRISE|ATINGIU/i;
const normalize = (n) => `${n.icon || ''}${String(n.message).replace(/\d+([.,]\d+)?/g, '#').replace(/\s+/g, ' ').slice(0, 90)}`;

// resumos: muitas mensagens parecidas viram uma so por avanco de tempo
function digest(list) {
  const crimes = [], builds = {}, rest = [];
  for (const n of list) {
    const msg = String(n.message);
    if (/(Furto|Roubo|Assalto|Vandalismo|Contrabando|Fraude|Extors[ãa]o|Sequestro|Homic[ií]dio|Corrup[çc][ãa]o) registrad[oa]|ficou inconclusivo/i.test(msg)) { crimes.push(n); continue; }
    const m = /^(.+?) foi conclu[ií]da no n[ií]vel/i.exec(msg); if (m && n.category === 'success') { builds[m[1]] = (builds[m[1]] || 0) + 1; continue; }
    rest.push(n);
  }
  if (crimes.length > 1) rest.push({ icon: '🚨', category: 'warning', message: `${crimes.length} ocorrências criminais registradas (furtos, roubos, assaltos...). Veja a aba Segurança.` }); else rest.push(...crimes);
  const names = Object.entries(builds); if (names.length) rest.push({ icon: '🏗️', category: 'success', message: `Obras concluídas: ${names.map(([k, v]) => `${k}${v > 1 ? ' ×' + v : ''}`).join(', ')}.` });
  return rest;
}
function filter(kingdomId, day, list) {
  list = digest(list);
  let mem = seen.get(kingdomId); if (!mem) { mem = new Map(); seen.set(kingdomId, mem); }
  const out = []; const idx = new Map();
  for (const n of list) {
    const key = normalize(n);
    if (idx.has(key)) { idx.get(key).count++; continue; }
    const w = WINDOW[n.category];
    if (w && !EXEMPT.test(n.message)) { const last = mem.get(key); if (last !== undefined && day - last < w) continue; mem.set(key, day); }
    const o = { ...n, count: 1 }; idx.set(key, o); out.push(o);
  }
  for (const o of out) { if (o.count > 1) o.message += ` (×${o.count})`; delete o.count; }
  // limite de avisos menores por avanco de tempo: alertas, avisos e conquistas sempre passam; 'info' fica em no maximo MAX_INFO
  const MAX_INFO = 4; let infos = 0, dropped = 0; const kept = [];
  for (const o of out) { if (o.category === 'info') { if (infos >= MAX_INFO) { dropped++; continue; } infos++; } kept.push(o); }
  if (dropped) kept.push({ icon: '📋', category: 'info', message: `…e mais ${dropped} aviso(s) menor(es) neste período.` });
  out.length = 0; out.push(...kept);
  if (mem.size > 600) for (const [k, d] of mem) if (day - d > 120) mem.delete(k);
  return out;
}
module.exports = { filter };
