require('../database/dev');
// game/buildingPerks.js — Etapa 45: o que ACONTECE quando uma construção sobe de nível (cada nível!) e as OPORTUNIDADES do diretor de ritmo.
// - A cada nível ≥ 2: recompensa narrada (recurso + bônus pequeno de felicidade/estabilidade conforme a categoria).
// - Nos marcos (5, 10, 15, 20…): um EVENTO DE DECISÃO próprio da construção (celebrar / reinvestir / seguir em frente).
// - Eventos dinâmicos (não ficam no catálogo; a chave carrega os dados): "lvl|<construção>|<nível>" e "op|<oportunidade>|<faixa de riqueza>".
const Buildings = require('./buildingsCatalog');
const r5 = (n) => Math.max(5, Math.round(n / 5) * 5); const r1 = (n) => Math.round(n * 10) / 10; const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const pick = (arr, ...seed) => arr[hash(seed.join('|')) % arr.length];
// categoria -> [recurso do bônus, bônus social]
const KIND = { agricultura: ['food', null], extracao: ['stone', null], industria: ['gold', null], comercio: ['gold', null], moradia: ['gold', ['happiness', 0.2]], militar: ['iron', ['stability', 0.25]], governo: ['gold', ['stability', 0.3]], conhecimento: ['gold', ['happiness', 0.25]], religiao: ['gold', ['happiness', 0.3]], saude: ['food', ['happiness', 0.25]], infraestrutura: ['stone', ['stability', 0.2]], cultura: ['gold', ['happiness', 0.35]], armazenamento: ['wood', null], magia: ['gold', ['stability', 0.2]], policia: ['gold', ['stability', 0.35]], turismo: ['gold', ['happiness', 0.3]], exploracao: ['food', ['stability', 0.15]] };
const TEXT = {
  agricultura: ['Uma safra recorde enche os cestos até a borda.', 'Os lavradores aprendem a poupar sementes e colhem mais.', 'Novas técnicas de plantio chegam ao campo.', 'O gado engorda e o leite sobra no mercado.'],
  extracao: ['Um veio mais rico é encontrado, e as equipes redobram o ritmo.', 'Escoramentos novos deixam a galeria mais segura e produtiva.', 'Os trabalhadores aprendem a ler a pedra e perdem menos tempo.', 'Carrinhos e trilhos aceleram o transporte.'],
  industria: ['Os mestres ensinam um truque novo aos aprendizes.', 'A oficina ganha ferramentas melhores e perde menos material.', 'Uma encomenda grande vem de longe e paga bem.', 'A fama da casa atrai clientes de outras cidades.'],
  comercio: ['Mais fregueses chegam em dias de feira.', 'Um comerciante estrangeiro fecha contrato duradouro.', 'A reputação da casa atrai mercadorias raras.', 'Os preços se firmam e o lucro cresce.'],
  moradia: ['As famílias reformam as casas e a vizinhança floresce.', 'Novas ruas e quintais deixam o bairro mais agradável.', 'Os vizinhos se organizam e cuidam do que é de todos.', 'Um mutirão conserta telhados antes das chuvas.'],
  militar: ['A tropa treina até tarde e a disciplina melhora.', 'Novas armas chegam ao paiol.', 'Veteranos instruem os recrutas com paciência.', 'O toque de alvorada passa a soar mais firme.'],
  governo: ['Os escrivães organizam os registros e a cobrança fica justa.', 'Uma reforma administrativa agiliza os pedidos do povo.', 'A confiança no governo cresce nas ruas.', 'Funcionários mais bem treinados resolvem filas antigas.'],
  conhecimento: ['Os estudantes fazem uma descoberta e os mestres ficam orgulhosos.', 'Mais livros chegam e a casa fica cheia.', 'Um debate público atrai curiosos de toda a cidade.', 'Uma nova turma se forma com louvor.'],
  religiao: ['A procissão do dia atrai fiéis de toda a região.', 'O coro ensaia uma peça nova que emociona o povo.', 'Os sinos soam mais forte e o povo se reúne.', 'Uma doação generosa permite novas obras de caridade.'],
  saude: ['Uma epidemia é evitada graças à vigilância dos curandeiros.', 'Novas ervas chegam à botica e salvam vidas.', 'Os doentes se recuperam depressa e voltam ao trabalho.', 'A casa de cura ensina higiene a toda a vizinhança.'],
  infraestrutura: ['As obras terminam antes do prazo.', 'A rede de caminhos fica mais fluida e segura.', 'Um defeito antigo é corrigido de uma vez por todas.', 'Os engenheiros inventam um jeito mais barato de manter tudo.'],
  cultura: ['Um espetáculo novo enche a casa por semanas.', 'Artistas de outras terras pedem para se apresentar.', 'O público aplaude de pé na noite de estreia.', 'Uma obra premiada passa a ser a marca da cidade.'],
  armazenamento: ['A organização do estoque reduz perdas e desperdícios.', 'Um novo sistema de prateleiras aproveita cada canto.', 'Os guardas do depósito afastam ratos e ladrões.', 'A contabilidade fica em dia e nada se perde.'],
  magia: ['Uma runa nova estabiliza o fluxo de mana.', 'Os aprendizes dominam um feitiço difícil.', 'Um cristal raro é encontrado e doado à casa.', 'O ar se enche de um brilho tranquilo.'],
  policia: ['A ronda prende uma quadrilha pequena e o bairro respira.', 'Os guardas ganham a confiança da vizinhança.', 'Uma nova escala deixa as ruas mais seguras à noite.', 'O delegado resolve um caso antigo e a cidade comemora.'],
  turismo: ['Uma caravana de visitantes enche as pousadas.', 'Um viajante famoso elogia o lugar e a fama se espalha.', 'Os guias aprendem novas histórias e os turistas adoram.', 'A temporada começa antes do esperado.'],
  exploracao: ['Os batedores voltam com um mapa novo e boas notícias.', 'Uma trilha mais segura é aberta.', 'Os guias descobrem uma fonte de água potável.', 'Uma expedição retorna sem baixas e com histórias incríveis.'],
};
const CAT_NAME = { agricultura: 'a lavoura', extracao: 'a mineração', industria: 'a indústria', comercio: 'o comércio', moradia: 'a moradia', militar: 'o exército', governo: 'o governo', conhecimento: 'o saber', religiao: 'a fé', saude: 'a saúde', infraestrutura: 'a infraestrutura', cultura: 'a cultura', armazenamento: 'o armazenamento', magia: 'a magia', policia: 'a segurança', turismo: 'o turismo', exploracao: 'a exploração' };

function levelReward(def, level) {
  const [res, soc] = KIND[def.category] || ['gold', null]; const t = def.tier || 1; const g = (def.baseCost && def.baseCost.gold) || 100; const base = r5(g * 0.1 * Math.pow(Math.max(1, level - 1), 0.7) * (1 + 0.1 * t));
  const effect = { [res]: res === 'gold' ? base : r5(base * 0.8) }; if (soc) effect[soc[0]] = r1(soc[1] * (1 + 0.15 * Math.min(level, 10)));
  const text = pick(TEXT[def.category] || TEXT.industria, def.key, level);
  return { effect, text };
}
// chamado pelo gameEngine quando uma construção da capital conclui a evolução para `level`
function onLevelUp({ def, level, day }) {
  if (!def || level < 2) return null; const r = levelReward(def, level); const parts = Object.entries(r.effect).map(([k, v]) => `${v > 0 ? '+' : ''}${v} ${({ gold: '💰', food: '🌾', wood: '🌳', stone: '🧱', iron: '⛏️', happiness: '😊', stability: '🛡️' })[k] || k}`).join(' ');
  const out = { effect: r.effect, message: `${def.name} chegou ao nível ${level}: ${r.text} (${parts})`, event: null };
  if (level >= 5 && level % 5 === 0) out.event = { key: `lvl|${def.key}|${level}`, deadlineDays: 12 };
  return out;
}
function milestoneEvent(buildingKey, level) {
  let def = null; try { def = Buildings.getDef(buildingKey); } catch (_e) { __kotDev(_e); return null; } if (!def) return null; const t = def.tier || 1; const C = r5(60 * level * (1 + 0.5 * t)); const [res] = KIND[def.category] || ['gold', null]; const soc = (KIND[def.category] || [])[1]; const hp = r1(0.8 + level * 0.12), st = r1(0.4 + level * 0.06);
  const texts = [`Com o nível ${level}, ${def.name} se tornou motivo de orgulho. O povo pede uma cerimônia para marcar o feito.`, `${def.name} alcançou o nível ${level}. Os responsáveis propõem reinvestir parte dos ganhos para ir ainda mais longe.`, `Obras concluídas: ${def.name} está no nível ${level}. Mestres e aprendizes esperam uma palavra do trono.`, `O nível ${level} de ${def.name} foi inaugurado. Visitantes vêm de longe para ver o resultado.`];
  const invest = { gold: res === 'gold' ? r5(C * 1.5) : -C, [res]: res === 'gold' ? undefined : r5(C * 1.5) }; const investEffect = res === 'gold' ? { gold: r5(C * 0.5) } : { gold: -C, [res]: r5(C * 1.6) };
  return { key: `lvl|${buildingKey}|${level}`, icon: def.icon, title: `${def.name}: nível ${level}`, text: pick(texts, buildingKey, level), category: 'obra', chainOnly: true, weight: 0, deadlineDays: 12, expireEffect: { happiness: -0.2 }, expireText: 'O momento passou sem cerimônia, e o povo seguiu em frente.',
    options: [{ key: 'celebrar', label: `🎉 Celebrar o feito (${C} 💰)`, effect: { gold: -C, happiness: hp, stability: st }, outcome: 'A cidade comemora o novo marco e o ânimo se renova.' }, { key: 'investir', label: res === 'gold' ? `🔧 Reinvestir nos lucros (+${investEffect.gold} 💰)` : `🔧 Reinvestir para produzir mais (${C} 💰)`, effect: investEffect, outcome: 'O dinheiro volta a trabalhar e rende mais do que custou.' }, { key: 'seguir', label: '➡️ Seguir em frente', effect: { gold: r5(C * 0.15) }, outcome: 'Sem cerimônia: o trabalho continua e uma pequena economia sobra.' }] };
}
// ---- oportunidades do diretor de ritmo: escoam ouro parado em benefício duradouro. Faixa de riqueza 1..4 define custo e ganho. ----
const WEALTH = [{ cost: 400, hap: 1.2, stab: 0.8 }, { cost: 1200, hap: 2.2, stab: 1.4 }, { cost: 3000, hap: 3.5, stab: 2.2 }, { cost: 7000, hap: 5, stab: 3.2 }];
const OPS = [
  ['mecenas', '🎨', 'Mecenas das Artes', 'Pintores, músicos e poetas procuram um protetor para suas obras. O reino pode ser esse protetor.', 'hap'],
  ['banquete', '🍽️', 'Grande Banquete Popular', 'Mesas postas nas praças para todos os súditos: um gesto que o povo lembrará por anos.', 'both'],
  ['escola', '🏫', 'Fundação de uma Escola', 'Um mestre respeitado oferece fundar uma escola gratuita, se o trono pagar a construção.', 'hap'],
  ['reforma', '🏰', 'Reforma da Capital', 'Muralhas, fontes e praças precisam de reparos. É hora de deixar a capital à altura do reino.', 'both'],
  ['torneio', '🏇', 'Torneio do Reino', 'Cavaleiros de todos os cantos propõem um torneio em honra do soberano.', 'both'],
  ['presentes', '🎁', 'Missão de Presentes', 'Uma embaixada com presentes valiosos fortalece a boa vontade dos reinos vizinhos.', 'stab'],
  ['templos', '⛪', 'Doação aos Templos', 'Os clérigos pedem ajuda para sustentar os templos e as obras de caridade.', 'both'],
  ['graos', '🌾', 'Estoque Estratégico de Grãos', 'Compre e armazene grãos antes que o preço suba: a fome nunca mais virá de surpresa.', 'food'],
  ['mestres', '🧑‍🏫', 'Mestres Estrangeiros', 'Artesãos de terras distantes aceitam ensinar seus ofícios, mediante bom pagamento.', 'hap'],
  ['inventores', '⚙️', 'Feira de Inventores', 'Inventores exibem engenhos novos. Alguns podem render fortuna; outros, só barulho.', 'gold'],
  ['ponte', '🌉', 'Ponte da Amizade', 'Uma obra conjunta com um reino vizinho une os povos e protege a fronteira.', 'stab'],
  ['fundo', '🛟', 'Fundo de Emergência', 'Reservar ouro para tempos difíceis acalma o povo e fortalece a ordem.', 'stab'],
  ['coroacao', '👑', 'Festa de Coroação', 'O aniversário do reinado merece uma celebração à altura.', 'hap'],
  ['feiticeiros', '🔮', 'Convite aos Feiticeiros', 'Magos viajantes oferecem proteger as terras do reino contra pragas e maldições.', 'stab'],
];
const wealthTier = (gold) => (gold >= 11000 ? 4 : gold >= 6000 ? 3 : gold >= 2500 ? 2 : 1);
function opportunityEvent(id, w) {
  const o = OPS.find((x) => x[0] === id); if (!o) return null; const W = WEALTH[Math.max(1, Math.min(4, w)) - 1]; const [, icon, title, text, kind] = o; const gain = (m) => { const e = {}; if (kind === 'hap' || kind === 'both') e.happiness = r1(W.hap * m); if (kind === 'stab' || kind === 'both') e.stability = r1(W.stab * m); if (kind === 'food') e.food = r5(W.cost * 2.2 * m); if (kind === 'gold') e.gold = r5(W.cost * 1.4 * m); return e; };
  const full = { gold: -W.cost, ...gain(1) }; const half = { gold: -r5(W.cost / 3), ...gain(0.4) }; if (kind === 'gold') { full.gold = -W.cost + r5(W.cost * 1.4); half.gold = -r5(W.cost / 3) + r5(W.cost * 0.56); }
  const opts = [{ key: 'investir', label: `💰 Investir de verdade (${W.cost} 💰)`, effect: full, outcome: 'O investimento é recebido com entusiasmo e o efeito será sentido por muito tempo.' }, { key: 'modesto', label: `🪙 Participar com modéstia (${r5(W.cost / 3)} 💰)`, effect: half, outcome: 'Uma contribuição menor, mas bem recebida.' }, { key: 'recusar', label: '🙅 Recusar educadamente', effect: {}, outcome: 'A oportunidade passa, e o ouro segue guardado no cofre.' }];
  if (kind === 'gold') { opts[0] = { key: 'investir', label: `🎲 Apostar nos inventores (${W.cost} 💰)`, effect: { gold: -W.cost }, successChance: 0.62, failureEffect: { gold: -W.cost }, outcome: 'Um engenho promissor rende muito mais do que custou.', failureOutcome: 'Os engenhos não funcionam como prometido, e o ouro se vai.' }; opts[0].effect = { gold: -W.cost + r5(W.cost * 2.0) }; opts[1] = { key: 'modesto', label: `🪙 Comprar um engenho barato (${r5(W.cost / 3)} 💰)`, effect: { gold: -r5(W.cost / 3) + r5(W.cost * 0.5) }, outcome: 'Um engenho simples rende um pequeno lucro.' }; }
  return { key: `op|${id}|${w}`, icon, title, text, category: 'oportunidade', chainOnly: true, weight: 0, deadlineDays: 10, expireEffect: {}, expireText: 'A oportunidade passou, e ninguém mais falou nela.', options: opts };
}
function dynamicEvent(key) { const p = String(key).split('|'); if (p[0] === 'lvl' && p.length === 3) return milestoneEvent(p[1], Number(p[2])); if (p[0] === 'op' && p.length === 3) return opportunityEvent(p[1], Number(p[2])); return null; }
module.exports = { onLevelUp, levelReward, milestoneEvent, opportunityEvent, dynamicEvent, wealthTier, OPS, WEALTH, KIND, TEXT };
