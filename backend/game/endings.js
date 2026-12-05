// game/endings.js — Etapa 132: OS FINAIS (26, incluindo "o jogo nunca termina") e o RELATÓRIO COMPLETO do reinado.
// Um final acontece quando as condições dele se cumprem; ele é registrado UMA vez com um relatório (o que o jogador fez, fase a fase, e por que chegou ali)
// e aparece como mensagem na tela. O jogador pode continuar jogando depois de qualquer final.
const db = require('../database/db'); const L = require('./ledger'); const Rep = require('./reputation');
db.exec(`CREATE TABLE IF NOT EXISTS kingdom_endings (id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, key TEXT NOT NULL, day INTEGER NOT NULL, kind TEXT NOT NULL, report_json TEXT NOT NULL, seen INTEGER NOT NULL DEFAULT 0, choice TEXT, UNIQUE (kingdom_id, key))`);
const jget = (s, d) => { try { return JSON.parse(s); } catch (_e) { return d; } };
const A = (c, t) => (c.all[t] || 0);
// kind: vitoria | derrota | marco (final alternativo de história) | infinito
const CAT = {
  // — ligados à campanha —
  imperador: { icon: '⚔️', name: 'O Imperador de Ferro', kind: 'vitoria', camp: 'conquista', text: 'Seus exércitos redesenharam o mapa. Ninguém ousa discordar da sua bandeira.' },
  era_dourada: { icon: '💰', name: 'A Era Dourada', kind: 'vitoria', camp: 'prosperidade', text: 'Um povo numeroso, feliz e rico: o seu reinado virou sinônimo de abundância.' },
  reino_fieis: { icon: '⛪', name: 'O Reino dos Fiéis', kind: 'vitoria', camp: 'fe', text: 'Uma só fé unificou o reino. Os templos viraram o coração de cada cidade.' },
  grande_biblioteca: { icon: '📚', name: 'A Grande Biblioteca', kind: 'vitoria', camp: 'conhecimento', text: 'O saber do reino iluminou o mundo; seus sábios são lidos em todas as cortes.' },
  legado_eterno: { icon: '🗿', name: 'O Legado Eterno', kind: 'vitoria', camp: 'legado', text: 'Gerações sobreviveram a crises e a eras: o seu nome está nas pedras.' },
  rede_metropoles: { icon: '🏙️', name: 'A Rede de Metrópoles', kind: 'vitoria', camp: 'metropoles', text: 'Três grandes cidades leais sustentam um reino que parece não ter fim.' },
  vitoria_regime: { icon: '🏛️', name: 'A Vitória do Regime', kind: 'vitoria', camp: 'regime', text: 'O seu modelo de governo provou ser o melhor: outros reinos o copiam.' },
  anarquia: { icon: '🔥', name: 'A Anarquia', kind: 'derrota', camp: 'colapso', text: 'Ninguém mais obedece. As ruas ardem e o trono virou um assento vazio.' },
  cinzas: { icon: '☠️', name: 'As Cinzas', kind: 'derrota', camp: 'extincao', text: 'O povo desapareceu. Restam ruínas e histórias contadas por forasteiros.' },
  capital_tomada: { icon: '🏴', name: 'A Capital Tomada', kind: 'derrota', camp: 'conquistado', text: 'Estandartes inimigos tremulam sobre o seu palácio.' },
  // — finais de história (dependem do que o jogador FEZ) —
  mercador_supremo: { icon: '🪙', name: 'O Mercador Supremo', kind: 'marco', text: 'O reino virou o maior entreposto do mundo. Reis pedem crédito a você.', when: (c) => A(c, 'comercio') >= 120 && c.m.gold >= 60000, why: (c) => [`${A(c, 'comercio')} ações de comércio`, `${Math.round(c.m.gold).toLocaleString('pt-BR')} de ouro no cofre`] },
  senhor_sombras: { icon: '🕶️', name: 'O Senhor das Sombras', kind: 'marco', text: 'Ninguém sabe onde acaba o seu reino e começa o submundo.', when: (c) => A(c, 'sombras') >= 40 && c.m.cities >= 3, why: (c) => [`${A(c, 'sombras')} ações no submundo e em segredos`] },
  rei_guerreiro: { icon: '🗡️', name: 'O Rei Guerreiro', kind: 'marco', text: 'Você viveu e governou na ponta da espada.', when: (c) => A(c, 'guerra') >= 100 && c.m.territories >= 20, why: (c) => [`${A(c, 'guerra')} ações de guerra`, `${c.m.territories} regiões sob seu domínio`] },
  pacificador: { icon: '🕊️', name: 'O Pacificador', kind: 'marco', text: 'Seu reinado foi longo e quase sem guerras: a diplomacia foi a sua arma.', when: (c) => A(c, 'diplomacia') >= 80 && A(c, 'guerra') <= 5 && c.day >= 900, why: (c) => [`${A(c, 'diplomacia')} ações diplomáticas`, `apenas ${A(c, 'guerra')} de guerra`] },
  cidade_eterna: { icon: '🏗️', name: 'A Cidade Eterna', kind: 'marco', text: 'As obras do seu reinado resistirão por mil anos.', when: (c) => A(c, 'construcao') >= 200 && c.m.buildings >= 120, why: (c) => [`${A(c, 'construcao')} ações de construção`, `${c.m.buildings} construções ativas`] },
  mestre_jogos: { icon: '🎲', name: 'O Rei dos Jogos', kind: 'marco', text: 'Dizem que você nunca perdeu uma aposta que importava (nem uma que não importava).', when: (c) => A(c, 'jogo') >= 100, why: (c) => [`${A(c, 'jogo')} partidas e festas`] },
  arquimago: { icon: '🔮', name: 'O Arquimago-Rei', kind: 'marco', text: 'A magia deixou de ser segredo e virou política de Estado.', when: (c) => A(c, 'magia') >= 50, why: (c) => [`${A(c, 'magia')} ações de magia`] },
  explorador: { icon: '🧭', name: 'O Explorador do Mundo', kind: 'marco', text: 'Não restou mapa em branco: o mundo conhece o seu nome por onde andou.', when: (c) => A(c, 'exploracao') >= 40, why: (c) => [`${A(c, 'exploracao')} expedições e descobertas`] },
  dinastia: { icon: '👑', name: 'A Dinastia Duradoura', kind: 'marco', text: 'Quatro gerações no trono: a sua casa virou instituição.', when: (c) => c.m.rulers >= 4, why: (c) => [`${c.m.rulers} governantes na mesma dinastia`] },
  povo_feliz: { icon: '😊', name: 'O Reino Feliz', kind: 'marco', text: 'Em nenhuma outra terra se ri tanto. O povo canta o seu nome.', when: (c) => c.m.happiness >= 90 && c.m.pop >= 4000, why: (c) => [`felicidade ${Math.round(c.m.happiness)}`, `${Math.round(c.m.pop).toLocaleString('pt-BR')} habitantes`] },
  tirano: { icon: '🕯️', name: 'O Tirano', kind: 'derrota', text: 'Você manteve o trono pelo medo. O povo espera, em silêncio, o dia da sua queda.', when: (c) => c.m.stability <= 25 && A(c, 'guerra') >= 30 && c.day >= 400, why: (c) => [`estabilidade ${Math.round(c.m.stability)}`, `${A(c, 'guerra')} ações de guerra`] },
  rei_ausente: { icon: '🌫️', name: 'O Rei Ausente', kind: 'derrota', text: 'O reino seguiu o seu curso sem você. A história o esqueceu antes de morrer.', when: (c) => c.day >= 1500 && c.total < 80, why: (c) => [`só ${c.total} ações em ${c.day} dias`] },
  reino_falido: { icon: '📉', name: 'O Reino Falido', kind: 'derrota', text: 'Os cofres secaram e os credores tomaram o palácio.', when: (c) => c.m.gold < 50 && c.day >= 600 && c.m.food < 100, why: (c) => [`${Math.round(c.m.gold)} de ouro e ${Math.round(c.m.food)} de comida`] },
  conselho_sabios: { icon: '🎓', name: 'O Conselho dos Sábios', kind: 'marco', text: 'Você governou por consenso e ciência; o reino virou escola do mundo.', when: (c) => A(c, 'saber') >= 90 && c.m.techs >= 40, why: (c) => [`${A(c, 'saber')} ações de pesquisa e cultura`, `${c.m.techs} tecnologias`] },
  legislador: { icon: '📜', name: 'O Grande Legislador', kind: 'marco', text: 'As suas leis e trilhas moldaram cada detalhe do reino.', when: (c) => A(c, 'leis') >= 25 && c.m.projectsBuilt >= 3, why: (c) => [`${A(c, 'leis')} ações de leis, trilhas e anexos`, `${c.m.projectsBuilt} Grandes Obras`] },
  // — o final que não é final —
  eterno: { icon: '♾️', name: 'O Reino Que Não Termina', kind: 'infinito', text: 'Você decidiu que a história não acaba. O reino segue, década após década, e cada novo capítulo é seu.', why: (c) => ['você escolheu jogar para sempre'] },
};
const KEYS = Object.keys(CAT);
const day = (kid) => db.prepare('SELECT current_day d FROM kingdoms WHERE id = ?').get(kid).d;
function ctxOf(kid) {
  const Camp = require('./campaignEngine'); const d = day(kid); const m = Camp.metrics(kid, d); const st = Camp.ensureState(kid); let war = { battles_won: 0, territories_conquered: 0 };
  try { war = db.prepare('SELECT battles_won, territories_conquered FROM war_state WHERE kingdom_id = ?').get(kid) || war; } catch (_e) { __kotDev(_e); }
  return { kid, day: d, m, st, war, all: L.counts(kid, 0), total: L.total(kid) };
}
const seen = (kid) => new Set(db.prepare('SELECT key FROM kingdom_endings WHERE kingdom_id = ?').all(kid).map((r) => r.key));
// divide o reinado em 4 fases e diz o que o jogador mais fez em cada uma
function phases(kid, d) {
  const out = []; const names = ['Fundação', 'Crescimento', 'Maturidade', 'Auge']; const step = Math.max(1, Math.ceil(d / 4));
  for (let i = 0; i < 4; i++) { const a = i * step + 1, b = i === 3 ? d + 1 : (i + 1) * step; if (a > d) break; const rows = db.prepare('SELECT tag, SUM(n) c FROM player_actions WHERE kingdom_id = ? AND day BETWEEN ? AND ? AND tag <> ? GROUP BY tag ORDER BY c DESC LIMIT 3').all(kid, a, b, 'outros'); const tot = db.prepare('SELECT COALESCE(SUM(n),0) c FROM player_actions WHERE kingdom_id = ? AND day BETWEEN ? AND ?').get(kid, a, b).c;
    out.push({ name: names[i], from: a, to: Math.min(b, d), actions: tot, focus: rows.map((r) => ({ tag: r.tag, icon: (L.TAGS[r.tag] || L.TAGS.outros).icon, label: (L.TAGS[r.tag] || L.TAGS.outros).label, count: r.c })) }); }
  return out;
}
function styleOf(all) { const e = Object.entries(all).filter(([t]) => t !== 'outros').sort((a, b) => b[1] - a[1]); if (!e.length) return 'um governante discreto'; const w = { guerra: 'conquistador', militar: 'militarista', diplomacia: 'diplomata', comercio: 'comerciante', construcao: 'construtor', fe: 'devoto', saber: 'estudioso', exploracao: 'explorador', jogo: 'jogador', sombras: 'conspirador', tributos: 'tesoureiro', leis: 'legislador', governo: 'administrador', decisoes: 'decisor', magia: 'mago' }; return `um governante ${w[e[0][0]] || 'versátil'}${e[1] ? ' com veia ' + (w[e[1][0]] || 'versátil') : ''}`; }
function buildReport(c, key) {
  const def = CAT[key]; const kg = db.prepare('SELECT name, ruler_name FROM kingdoms WHERE id = ?').get(c.kid); const total = Math.max(1, c.total);
  const top = Object.entries(c.all).filter(([t]) => t !== 'outros').sort((a, b) => b[1] - a[1]).slice(0, 6).map(([t, n]) => ({ tag: t, icon: (L.TAGS[t] || L.TAGS.outros).icon, label: (L.TAGS[t] || L.TAGS.outros).label, count: n, pct: Math.round((n / total) * 100) }));
  const fd = L.firstDays(c.kid); const pk = L.peaks(c.kid);
  const firsts = Object.entries(fd).sort((a, b) => a[1] - b[1]).slice(0, 8).map(([t, d]) => `Dia ${d}: primeira ação de ${(L.TAGS[t] || L.TAGS.outros).label.toLowerCase()}.`);
  const peaks = Object.entries(pk).sort((a, b) => b[1].c - a[1].c).slice(0, 4).map(([t, p]) => `${(L.TAGS[t] || L.TAGS.outros).icon} Seu auge em ${(L.TAGS[t] || L.TAGS.outros).label.toLowerCase()}: dias ${p.from}–${p.to} (${p.c} ações).`);
  let causes = []; try { causes = def.why ? def.why(c) : []; } catch (_e) { __kotDev(_e); }
  if (def.camp) causes = [`a campanha terminou em "${def.camp}" no dia ${c.st.end_day || c.day}`, ...causes];
  const log = db.prepare('SELECT day, icon, title FROM campaign_log WHERE kingdom_id = ? ORDER BY id DESC LIMIT 30').all(c.kid).reverse();
  let score = 0; try { score = require('./campaignEngine').scoreOf(c.kid, c.m, c.st, def.kind === 'vitoria'); } catch (_e) { __kotDev(_e); }
  const prof = Rep.profile(c.kid);
  return { ending: { key, icon: def.icon, name: def.name, kind: def.kind, text: def.text }, kingdom: { name: kg.name, ruler: kg.ruler_name, day: c.day, years: c.m.years }, score,
    stats: { pop: Math.round(c.m.pop), gold: Math.round(c.m.gold), cities: c.m.cities, territories: c.m.territories, landShare: c.m.landShare, buildings: c.m.buildings, techs: c.m.techs, battlesWon: c.war.battles_won, conquered: c.war.territories_conquered, crises: c.m.crisesSurvived, rulers: c.m.rulers, happiness: Math.round(c.m.happiness), stability: Math.round(c.m.stability) },
    how: { style: styleOf(c.all), totalActions: c.total, top, phases: phases(c.kid, c.day), firsts, peaks }, causes, timeline: log, fames: prof.fames.map((f) => ({ icon: f.icon, name: f.name, effect: f.effect })), ecos: prof.fames.map((f) => `${f.icon} ${f.echo}`) };
}
function record(kid, key, c) {
  if (db.prepare('SELECT 1 FROM kingdom_endings WHERE kingdom_id = ? AND key = ?').get(kid, key)) return null; const rep = buildReport(c, key);
  db.prepare('INSERT INTO kingdom_endings (kingdom_id, key, day, kind, report_json) VALUES (?,?,?,?,?)').run(kid, key, c.day, CAT[key].kind, JSON.stringify(rep));
  try { db.prepare('INSERT INTO notifications (kingdom_id, icon, category, message, day) VALUES (?,?,?,?,?)').run(kid, CAT[key].icon, CAT[key].kind === 'derrota' ? 'alert' : 'success', `${CAT[key].icon} FINAL: ${CAT[key].name}! Abra o relatório do seu reinado.`, c.day); } catch (_e) { __kotDev(_e); }
  return key;
}
// confere TODOS os finais ainda não vistos; no máximo um novo por chamada, para o jogador respirar entre as mensagens
function check(kid) {
  const c = ctxOf(kid); const got = seen(kid);
  if (c.st.status !== 'ativa') { const camp = KEYS.find((k) => CAT[k].camp && CAT[k].camp === c.st.end_type); if (camp && !got.has(camp)) return record(kid, camp, c); }
  for (const k of KEYS) { const e = CAT[k]; if (e.camp || !e.when || got.has(k)) continue; let ok = false; try { ok = e.when(c); } catch (_e) { __kotDev(_e); } if (ok) return record(kid, k, c); }
  if (c.day >= 3200 && !got.has('eterno')) return record(kid, 'eterno', c);
  return null;
}
function view(kid) {
  try { check(kid); } catch (_e) { __kotDev(_e); }
  const rows = db.prepare('SELECT * FROM kingdom_endings WHERE kingdom_id = ? ORDER BY day, id').all(kid); const by = Object.fromEntries(rows.map((r) => [r.key, r]));
  const pending = rows.filter((r) => !r.seen).map((r) => ({ id: r.id, key: r.key, day: r.day, report: jget(r.report_json, {}) }))[0] || null;
  return { pending, count: rows.length, total: KEYS.length, hasEternal: !!by.eterno,
    catalog: KEYS.map((k) => ({ key: k, icon: by[k] ? CAT[k].icon : '❔', name: by[k] ? CAT[k].name : '???', kind: CAT[k].kind, reached: !!by[k], day: by[k] ? by[k].day : null, hint: by[k] ? CAT[k].text : hintOf(k) })),
    history: rows.map((r) => ({ id: r.id, key: r.key, name: CAT[r.key].name, icon: CAT[r.key].icon, day: r.day, kind: r.kind })),
    why: `Existem ${KEYS.length} finais. Cada um depende do que você FAZ ao longo do reinado, não só dos números. Depois de qualquer final você pode continuar jogando; o relatório fica guardado aqui.` };
}
function hintOf(k) { const h = { imperador: 'Vença a campanha pela conquista.', era_dourada: 'Vença a campanha pela prosperidade.', reino_fieis: 'Vença a campanha pela fé.', grande_biblioteca: 'Vença a campanha pelo conhecimento.', legado_eterno: 'Vença a campanha pelo legado.', rede_metropoles: 'Vença com três metrópoles leais.', vitoria_regime: 'Vença pela vitória do seu regime.', anarquia: 'Deixe o reino colapsar.', cinzas: 'Deixe o povo desaparecer.', capital_tomada: 'Perca a capital.', mercador_supremo: 'Viva do comércio e acumule uma fortuna.', senhor_sombras: 'Mergulhe no submundo.', rei_guerreiro: 'Faça da guerra o seu caminho.', pacificador: 'Reine muito tempo sem guerras.', cidade_eterna: 'Construa sem parar.', mestre_jogos: 'Jogue e festeje muito.', arquimago: 'Domine a magia.', explorador: 'Explore o mundo todo.', dinastia: 'Mantenha a dinastia por quatro governantes.', povo_feliz: 'Deixe o povo muito feliz.', tirano: 'Governe pelo medo.', rei_ausente: 'Abandone o reino por muito tempo.', reino_falido: 'Deixe os cofres e celeiros secarem.', conselho_sabios: 'Dedique-se ao saber.', legislador: 'Governe por leis e trilhas.', eterno: 'Escolha "jogar para sempre" depois de um final.' }; return h[k] || ''; }
function ack(kid, id, choice) {
  const r = db.prepare('SELECT * FROM kingdom_endings WHERE id = ? AND kingdom_id = ?').get(id, kid); if (!r) throw new Error('Final não encontrado.');
  db.prepare('UPDATE kingdom_endings SET seen = 1, choice = ? WHERE id = ?').run(choice === 'sempre' ? 'sempre' : 'continuar', id);
  if (choice === 'sempre') { try { record(kid, 'eterno', ctxOf(kid)); } catch (_e) { __kotDev(_e); } }
  return view(kid);
}
const reportOf = (kid, id) => { const r = db.prepare('SELECT * FROM kingdom_endings WHERE id = ? AND kingdom_id = ?').get(id, kid); if (!r) throw new Error('Final não encontrado.'); return { id: r.id, key: r.key, day: r.day, report: jget(r.report_json, {}) }; };
module.exports = { check, view, ack, reportOf, CAT, KEYS };
