require('../database/dev');
// game/contentEngine.js — Etapa 38: o "Narrador". Varia o TEXTO (nunca os efeitos) dos eventos gerados por catálogo,
// com concordância de gênero em português, contexto do seu reino (nomes reais, estação, cidade, fatos passados)
// e memória anti-repetição no sorteio.

const db = require('../database/db');
const SEASONS = ['primavera', 'verão', 'outono', 'inverno'];

// ---------------------------------------------------------------- utilitários
const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const rng = (seed) => { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const pick = (r, a) => a[Math.floor(r() * a.length)];
const low = (s) => String(s).toLowerCase();
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const seasonOf = (day) => SEASONS[require('./calendar').seasonIndex(day)]; // estações de 100 dias (Etapa 46)
const SEASON_G = { primavera: ['da primavera', 'na primavera', 'a primavera'], 'verão': ['do verão', 'no verão', 'o verão'], outono: ['do outono', 'no outono', 'o outono'], inverno: ['do inverno', 'no inverno', 'o inverno'] };

// ---------------------------------------------------------------- gênero e número (português)
const MASC_A = new Set(['dia', 'mapa', 'sistema', 'tema', 'clima', 'poema', 'trauma', 'planeta', 'cometa', 'aroma', 'drama', 'programa', 'diploma', 'fantasma', 'idioma', 'enigma', 'problema', 'dilema', 'telefonema', 'guerrilha_'.slice(0, 0) || 'x_']);
const FEM_E = new Set(['ponte', 'torre', 'fonte', 'base', 'noite', 'lente', 'ordem', 'chave', 'ponte', 'gruta', 'catedral', 'cadeia', 'estalagem', 'arena', 'enfermaria', 'sede', 'hospedaria']);
const SKIP_WORDS = new Set(['o', 'a', 'os', 'as']);
function headNoun(name) { const w = String(name).trim().split(/\s+/).filter(x => !SKIP_WORDS.has(low(x))); return low(w[0] || ''); }
function genderOf(name) {
  const h = headNoun(name);
  if (MASC_A.has(h)) return 'm'; if (FEM_E.has(h)) return 'f';
  if (/(ção|são|dade|gem|ice|ez|ude|ã|ência|ância)$/.test(h) && !/(salão|portão|pavilhão|leilão|calção)$/.test(h)) return /são$/.test(h) && !/(mansão|extensão|expansão|televisão)$/.test(h) ? 'm' : 'f';
  if (/a$/.test(h)) return 'f'; return 'm';
}
function grammar(name) {
  const f = genderOf(name) === 'f';
  return { o: f ? 'a' : 'o', O: f ? 'A' : 'O', de: f ? 'da' : 'do', Em: f ? 'Na' : 'No', em: f ? 'na' : 'no', ao: f ? 'à' : 'ao', pelo: f ? 'pela' : 'pelo', um: f ? 'uma' : 'um', e: f ? 'a' : 'o', ad: (stem) => stem + (f ? 'a' : 'o') };
}
const PREPS = new Set(['de', 'da', 'do', 'das', 'dos', 'em', 'para', 'e', 'com', 'na', 'no', 'a']);
function pluralWord(w) {
  const l = low(w); let out;
  if (/s$/.test(l) && !/(ês|ás|ós)$/.test(l)) out = w; else if (/ão$/.test(l)) out = w.slice(0, -2) + 'ões'; else if (/al$/.test(l)) out = w.slice(0, -2) + 'ais'; else if (/el$/.test(l)) out = w.slice(0, -2) + 'éis'; else if (/ol$/.test(l)) out = w.slice(0, -2) + 'óis'; else if (/ul$/.test(l)) out = w.slice(0, -2) + 'uis'; else if (/il$/.test(l)) out = w.slice(0, -2) + 'is'; else if (/m$/.test(l)) out = w.slice(0, -1) + 'ns'; else if (/[rz]$/.test(l)) out = w + 'es'; else out = w + 's';
  return out;
}
function pluralName(name) { const ws = String(name).split(/\s+/); let stop = false; return ws.map((w, i) => { if (stop) return (i === ws.length - 1 && /(ad|id)[ao]$/i.test(w)) ? pluralWord(w) : w; if (PREPS.has(low(w))) { stop = true; return w; } return pluralWord(w); }).join(' '); }
const ordinalFirst = (name) => `${genderOf(name) === 'f' ? 'Primeira' : 'Primeiro'} ${name}`;
const countTitle = (n, name) => n === 1 ? ordinalFirst(name) : `${n} ${pluralName(name)}`;

// ---------------------------------------------------------------- contexto do reino
function ctxOf(kid, day, seed, building) {
  const r = rng(seed ^ 0x9e3779b1); const k = (() => { try { return db.prepare('SELECT capital_name c, ruler_name r FROM kingdoms WHERE id = ?').get(kid) || {}; } catch (_e) { __kotDev(_e); return {}; } })();
  let chars = []; try { chars = db.prepare("SELECT name, role FROM characters WHERE kingdom_id = ? AND status = 'ativo' ORDER BY id LIMIT 40").all(kid); } catch (_e) { __kotDev(_e); /* noop */ }
  const builders = chars.filter(c => /construt|arquitet|mestre|engenh|pedreir/i.test(c.role || '')); const foreman = (builders.length ? pick(r, builders) : chars.length ? pick(r, chars) : { name: 'Mestre Aldric' }).name; // sem personagens ainda: um nome proprio serve em qualquer posicao da frase
  let cities = []; try { cities = db.prepare('SELECT name FROM settlements WHERE kingdom_id = ?').all(kid).map(x => x.name); } catch (_e) { __kotDev(_e); /* noop */ }
  const se = seasonOf(day || 1); return { r, day: day || 1, season: se, daS: SEASON_G[se][0], naS: SEASON_G[se][1], aS: SEASON_G[se][2], city: cities.length ? pick(r, cities) : (k.c || 'sua capital'), ruler: k.r || 'o soberano', foreman, B: building || '', g: building ? grammar(building) : null };
}
function callback(kid, r) { // retorno a um fato passado real do reino
  try { const rows = db.prepare("SELECT title, year FROM history_events WHERE kingdom_id = ? AND title NOT LIKE 'Evento%' ORDER BY id DESC LIMIT 12").all(kid); if (!rows.length) return ''; const h = pick(r, rows); const t = String(h.title).replace(/\.$/, ''); if (t.length > 110) return ''; return pick(r, [`Os mais velhos lembram: no ano ${h.year}, ${low(t.charAt(0)) + t.slice(1)}.`, `Isso lembra o que se passou no ano ${h.year}: ${low(t.charAt(0)) + t.slice(1)}.`, `Ninguém esqueceu o ano ${h.year}, quando ${low(t.charAt(0)) + t.slice(1)}.`]); } catch (_e) { __kotDev(_e); return ''; }
}

// ---------------------------------------------------------------- bancos de variantes: construção
const BUILD = {
  atraso: { titles: [c => `Atraso na Obra: ${c.B}`, c => `Obra ${c.g.de} ${c.B} Fica para Depois`, c => `${c.B} Demora a Ficar Pronto${c.g.o === 'a' ? '' : ''}`.replace('Pronto', c.g.o === 'a' ? 'Pronta' : 'Pronto'), c => `Cronograma ${c.g.de} ${c.B} Estoura`, c => `${c.foreman} Pede Mais Tempo para ${c.g.o} ${c.B}`, c => `Canteiro ${c.g.de} ${c.B} Parado`, c => `Chuvas Castigam ${c.B}`, c => `${cap(c.season)} Complica a Obra ${c.g.de} ${c.B}`],
    texts: [c => `Chuvas atrasaram a construção ${c.g.de} ${c.B}.`, c => `Os temporais ${c.daS} alagaram o canteiro ${c.g.de} ${c.B}, e os operários esperam o tempo firmar.`, c => `${c.foreman} avisa que a obra ${c.g.de} ${c.B} vai levar mais alguns dias: o terreno virou lama.`, c => `Carroças atoladas e valas cheias: a construção ${c.g.de} ${c.B} anda a passo de caracol.`, c => `Em ${c.city}, o céu fechado travou os pedreiros e ${c.g.o} ${c.B} não avança.`, c => `A estrada de material ficou intransitável, e ${c.g.o} ${c.B} aguarda o próximo carregamento.`, c => `Ventos e chuva derrubaram andaimes; ${c.foreman} manda refazê-los antes de seguir com ${c.g.o} ${c.B}.`, c => `O cronograma ${c.g.de} ${c.B} foi para o brejo junto com a primeira enxurrada ${c.daS}.`] },
  acidente: { titles: [c => `Acidente Leve em ${c.B}`, c => `Susto no Canteiro ${c.g.de} ${c.B}`, c => `Operário Ferido em ${c.B}`, c => `Andaime Cede em ${c.B}`, c => `Tombo e Alvoroço em ${c.B}`, c => `Pequeno Desastre ${c.g.em} ${c.B}`, c => `${c.foreman} Socorre Feridos em ${c.B}`], texts: [c => `Um pequeno acidente ocorreu durante a obra ${c.g.de} ${c.B}.`, c => `Uma viga escorregou no canteiro ${c.g.de} ${c.B} e deixou dois operários machucados, nada grave.`, c => `${c.foreman} correu para acudir quando um andaime balançou ${c.g.em} ${c.B}.`, c => `Uma carga mal amarrada despencou ${c.g.em} ${c.B}; assustou, mas ninguém morreu.`, c => `Pedras soltas rolaram durante a ${c.season} e feriram levemente trabalhadores ${c.g.de} ${c.B}.`, c => `Em ${c.city}, a notícia do tombo ${c.g.em} ${c.B} correu rápido, e o povo se aglomerou para ver.`] },
  doacao: { titles: [c => `Doação de Material para ${c.B}`, c => `Mão Amiga para ${c.B}`, c => `Um Presente para a Obra ${c.g.de} ${c.B}`, c => `Vizinhos Ajudam ${c.g.o} ${c.B}`, c => `Carroça de Pedras Chega a ${c.B}`, c => `Generosidade ${c.g.em} ${c.B}`], texts: [c => `Um morador doou materiais extras para a obra ${c.g.de} ${c.B}.`, c => `Um mercador de ${c.city}, sem dar nome, deixou tábuas e pregos à porta ${c.g.de} ${c.B}.`, c => `Camponeses trouxeram, ${c.naS}, pedras e cal para ajudar ${c.g.o} ${c.B}.`, c => `${c.foreman} contou, comovido, que famílias inteiras doaram o que sobrou do inverno à obra ${c.g.de} ${c.B}.`, c => `Uma viúva cedeu as vigas de seu antigo celeiro para erguer ${c.g.o} ${c.B}.`, c => `Os vizinhos fizeram um mutirão e entregaram carroças de material ${c.g.ao} ${c.B}.`] },
  elogio: { titles: [c => `${c.B} Elogiad${c.g.o === 'a' ? 'a' : 'o'} pelo Povo`, c => `O Povo Aplaude ${c.g.o} ${c.B}`, c => `${c.B} Vira Orgulho Local`, c => `Elogios ${c.g.ao} Projeto ${c.g.de} ${c.B}`, c => `${c.B} Faz Sucesso em ${c.city}`, c => `Comentários Calorosos sobre ${c.g.o} ${c.B}`], texts: [c => `Os moradores elogiaram o design ${c.g.de} ${c.B}.`, c => `Em ${c.city}, ninguém fala de outra coisa: ${c.g.o} ${c.B} ficou bonit${c.g.o === 'a' ? 'a' : 'o'} demais.`, c => `Os mais exigentes admitiram que ${c.g.o} ${c.B} superou o que imaginavam.`, c => `${c.foreman} recebeu cumprimentos na praça pelo cuidado com ${c.g.o} ${c.B}.`, c => `Até os cronistas do reino anotaram: ${c.g.o} ${c.B} caiu no gosto da gente simples.`, c => `Crianças brincam ao redor ${c.g.de} ${c.B} e os velhos balançam a cabeça, satisfeitos.`] },
  inspecao: { titles: [c => `Inspeção em ${c.B}`, c => `Fiscais Visitam ${c.g.o} ${c.B}`, c => `Vistoria ${c.g.de} ${c.B}`, c => `Administradores Examinam ${c.g.o} ${c.B}`, c => `Olhos do Reino sobre ${c.g.o} ${c.B}`, c => `Relatório de Obra: ${c.B}`], texts: [c => `Administradores locais inspecionaram a obra ${c.g.de} ${c.B}.`, c => `Fiscais enviados de ${c.city} percorreram o canteiro ${c.g.de} ${c.B} com pranchetas e olhar severo.`, c => `${c.foreman} acompanhou a vistoria ${c.g.de} ${c.B}, mostrando cada fundação.`, c => `Escribas contaram as vigas e mediram as paredes ${c.g.de} ${c.B}, em silêncio.`, c => `O inspetor passou a tarde ${c.g.em} ${c.B}, anotando tudo no caderno de encargos.`, c => `A vistoria ${c.g.de} ${c.B} terminou ao entardecer, sem espanto.`] },
  descoberta: { titles: [c => `Descoberta Durante Escavação de ${c.B}`, c => `Achado Curioso ${c.g.em} ${c.B}`, c => `Pá Bate em Algo Estranho ${c.g.em} ${c.B}`, c => `O Que Havia Sob ${c.g.o} ${c.B}?`, c => `Tesouro nas Fundações ${c.g.de} ${c.B}`, c => `Operários Desenterram Algo em ${c.B}`], texts: [c => `Os construtores encontraram algo curioso ao escavar as fundações ${c.g.de} ${c.B}.`, c => `Uma picareta tilintou contra algo duro sob ${c.g.o} ${c.B}: um baú de moedas antigas, enferrujado.`, c => `${c.foreman} ergueu a mão e mandou parar: havia cacos de cerâmica antiga nas fundações ${c.g.de} ${c.B}.`, c => `Ao cavar, ${c.naS}, os pedreiros toparam com ossos de um animal enorme ${c.g.em} ${c.B}.`, c => `Escondida no barro, uma pequena estátua de bronze surgiu durante a obra ${c.g.de} ${c.B}.`, c => `Os operários trouxeram à luz utensílios de um povo esquecido sob ${c.g.o} ${c.B}.`] },
  critico: { titles: [c => `Atraso Crítico em ${c.B}`, c => `Obra ${c.g.de} ${c.B} Ameaça Parar`, c => `Falta Material ${c.g.em} ${c.B}`, c => `Alerta Vermelho ${c.g.em} ${c.B}`, c => `${c.foreman} Pede Socorro para ${c.B}`, c => `Estoque Zerado ${c.g.em} ${c.B}`], texts: [c => `A obra ${c.g.de} ${c.B} está seriamente atrasada por falta de materiais.`, c => `Os carregamentos não chegam e o canteiro ${c.g.de} ${c.B} tem ferramentas, mas nada para construir.`, c => `${c.foreman} avisa que, sem tábuas e pedra, ${c.g.o} ${c.B} vai parar de vez.`, c => `As carroças de ${c.city} não vieram e a obra ${c.g.de} ${c.B} está de braços cruzados.`, c => `O depósito esvaziou: ${c.g.o} ${c.B} depende de uma decisão sua.`, c => `Operários ociosos e prazos estourados: a obra ${c.g.de} ${c.B} precisa de materiais já.`] },
};
const BUILD_OUT = {
  'Os trabalhadores retomam assim que possível.': ['Os trabalhadores retomam assim que possível.', 'Assim que o tempo firma, o canteiro volta a ferver.', 'A obra segue, mais devagar do que se queria.', 'Os operários arregaçam as mangas e recuperam o tempo perdido.', 'Com paciência, a construção volta ao ritmo.'],
  'Os feridos recebem cuidados básicos.': ['Os feridos recebem cuidados básicos.', 'Um curandeiro limpa os machucados e todos voltam ao trabalho.', 'Ninguém se feriu seriamente; o susto passa rápido.', 'Os companheiros carregam os feridos até a enfermaria mais próxima.', 'Com ataduras e um caneco de vinho, o canteiro se recompõe.'],
  'O gesto acelera um pouco os trabalhos.': ['O gesto acelera um pouco os trabalhos.', 'A generosidade deixa a obra visivelmente mais rápida.', 'Com o material extra, os pedreiros ganham dias preciosos.', 'O exemplo contagia: outros prometem ajudar também.', 'O povo gosta de ver os vizinhos unidos.'],
  'Os construtores se orgulham do resultado.': ['Os construtores se orgulham do resultado.', 'Os pedreiros sorriem: é para isso que se constrói.', 'O elogio anima toda a equipe.', 'O mestre de obras leva o mérito, mas divide com os operários.', 'O orgulho do trabalho bem-feito corre pelos canteiros.'],
  'Tudo está dentro do esperado.': ['Tudo está dentro do esperado.', 'O relatório é favorável e a obra segue sem sobressaltos.', 'Os fiscais assinam e vão embora sem reparos.', 'Nenhuma irregularidade: tudo como manda a planta.', 'A vistoria termina em paz e sem multas.'],
  'O achado é vendido a um colecionador local.': ['O achado é vendido a um colecionador local.', 'Um antiquário da cidade paga um bom preço pela relíquia.', 'O tesouro é leiloado na praça, para alegria geral.', 'Um erudito compra os objetos e promete estudá-los.', 'O achado rende algumas moedas ao tesouro do reino.'],
  'A obra retoma o ritmo normal.': ['A obra retoma o ritmo normal.', 'Com o material novo, os operários voltam a trabalhar a pleno vapor.', 'As carroças chegam e o canteiro volta a rugir.', 'O estoque é reposto e o prazo, salvo.', 'O dinheiro bem gasto devolve a obra aos trilhos.'],
  'O povo reclama da demora.': ['O povo reclama da demora.', 'Nas tavernas, a demora da obra vira motivo de piada e de queixa.', 'Cresce a impaciência dos moradores com o canteiro parado.', 'Vozes críticas se levantam: "e a obra, quando fica pronta?"', 'A paciência dos vizinhos se esgota aos poucos.'],
};
const buildKind = (t) => /^Atraso na Obra:/.test(t) ? 'atraso' : /^Acidente Leve em/.test(t) ? 'acidente' : /^Doação de Material para/.test(t) ? 'doacao' : /Elogiada pelo Povo$/.test(t) ? 'elogio' : /^Inspeção em/.test(t) ? 'inspecao' : /^Descoberta Durante Escavação de/.test(t) ? 'descoberta' : /^Atraso Crítico em/.test(t) ? 'critico' : null;

// ---------------------------------------------------------------- exploração
const EXP_T = [c => `Exploradores Encontram ${c.X}`, c => `Batedores Relatam ${c.X}`, c => `Expedição Revela ${c.X}`, c => `Relatório de Campo: ${c.X}`, c => `${c.X} à Vista!`, c => `Notícias da Fronteira: ${c.X}`, c => `Descoberta em Terra ${c.terr}: ${c.X}`];
const EXP_X = [c => `Uma expedição a uma região de ${c.terr} encontrou ${low(c.X)}.`, c => `Nossos batedores, depois de dias na região de ${c.terr}, voltaram com notícias: ${low(c.X)}.`, c => `Sob o céu ${c.daS}, os exploradores avistaram ${low(c.X)} em plena região de ${c.terr}.`, c => `${c.foreman}, que acompanhou a marcha pela região de ${c.terr}, descreve ${low(c.X)} nos mínimos detalhes.`, c => `Os mapas ganham uma anotação nova: ${low(c.X)}, na região de ${c.terr}.`, c => `De volta a ${c.city}, os exploradores contaram, ainda ofegantes, sobre ${low(c.X)} na região de ${c.terr}.`];
const EXP_O = ['A descoberta em terreno de {t} é registrada nos arquivos do reino.', 'Os escribas copiam o relato do achado em {t} para os arquivos reais.', 'O mapa do reino é atualizado com o que foi visto em {t}.', 'O relato sobre {t} passa de taverna em taverna.', 'Cartógrafos acrescentam a descoberta em {t} aos mapas do reino.'];

// ---------------------------------------------------------------- caudas de ambiente (eventos gerados de outras categorias)
const TAILS = {
  populacao: ['Nas tavernas só se fala nisso por dias.', 'As crianças brincam de imitar o ocorrido.', 'Os mais velhos balançam a cabeça, lembrando de tempos piores.', 'Em cada esquina, uma versão diferente da história.', 'O assunto chega até a corte.'],
  economia: ['Os mercadores comentam, de olho nas moedas.', 'Os preços oscilam um pouco, sem pânico.', 'Os escribas do tesouro registram o fato com cuidado.', 'Nas feiras, o assunto rende conversa e barganha.'],
  personagens: ['A corte comenta em voz baixa.', 'Os cronistas anotam mais um capítulo da vida da casa real.', 'Criados espalham a notícia antes do almoço.', 'Alguns sorriem, outros fecham a cara.'],
  politica: ['Os conselheiros trocam olhares cautelosos.', 'Nas salas do conselho, o assunto vira pauta.', 'Os boatos políticos correm mais rápido que os mensageiros.', 'Cada facção tira a sua conclusão.'],
  militar: ['Os veteranos opinam, cada um a seu modo.', 'Nos quartéis, o caso serve de lição.', 'Os capitães anotam o ocorrido para a próxima instrução.', 'As sentinelas redobram a atenção por uns dias.'],
  cidade: ['Os moradores comentam na fila do poço.', 'O sino da praça marca o fim do assunto.', 'O governador local toma nota.', 'A rotina da cidade logo volta ao normal.'],
  magia: ['Alguns fazem o sinal da proteção, por precaução.', 'Os estudiosos do arcano discutem a causa até tarde.', 'O cheiro estranho no ar demora a passar.', 'As velhas lendas locais ganham um capítulo novo.'],
  crime: ['A guarda reforça as rondas por uns dias.', 'Os comerciantes trancam melhor as portas.', 'A vizinhança se mantém atenta.', 'O assunto vira alerta nas vilas próximas.'],
  ambiental: ['O clima dá o tom das conversas.', 'Os camponeses olham o céu antes de tudo.', 'As estações seguem seu curso, indiferentes.', 'O vento leva o assunto embora, devagar.'],
};

// ---------------------------------------------------------------- API
function skeletonOf(def) {
  if (!def) return ''; if (def.composed) return `x:${def.core}`; const t = String(def.title || '');
  if (/^gen_construcao/.test(def.key)) return 'c:' + (buildKind(t) || 'x'); if (/^gen_exploracao/.test(def.key)) return 'e:' + t.split(' ').slice(2).join(' ').toLowerCase().slice(0, 24);
  return (/^gen_/.test(def.key) ? 'g:' : 'k:') + def.key;
}
const nameCache = new Map(); let namesSorted = null;
function buildingOf(def) {
  if (nameCache.has(def.key)) return nameCache.get(def.key); if (!namesSorted) namesSorted = require('./buildingsCatalog').BUILDINGS.map(b => b.name).sort((a, b) => b.length - a.length);
  const found = namesSorted.find(n => String(def.title).includes(n) || String(def.text).includes(n)) || ''; nameCache.set(def.key, found); return found;
}
function terrainOf(def) { const m = /região de ([a-zà-ú ]+?)(?: encontrou|\.|$)/i.exec(def.text || ''); return m ? m[1].trim() : 'terra desconhecida'; }

// narra título e texto (pura; determinística por seed)
function narrate(kid, def, seed, day) {
  if (!def) return { title: '', text: '' }; const s = hash(`${kid}|${def.key}|${seed}`); const r = rng(s);
  try {
    if (/^gen_construcao/.test(def.key)) { const kind = buildKind(def.title); const b = buildingOf(def); if (kind && b) { const c = ctxOf(kid, day, s, b); const bank = BUILD[kind]; return { title: pick(r, bank.titles)(c), text: pick(r, bank.texts)(c) }; } }
    if (/^gen_exploracao/.test(def.key)) { const c = ctxOf(kid, day, s, ''); c.terr = terrainOf(def); c.X = def.title.replace(/^Exploradores Encontram /, ''); return { title: pick(r, EXP_T)(c), text: pick(r, EXP_X)(c) }; }
  } catch (e) { console.error('narrate', e.message); }
  let text = def.text || ''; if (/^gen_/.test(def.key)) { const tails = TAILS[def.category]; const c = ctxOf(kid, day, s, ''); const extra = []; if (tails && r() < 0.6) extra.push(pick(r, tails)); if (r() < 0.2) { const cb = callback(kid, r); if (cb) extra.push(cb); } if (r() < 0.25) extra.push(pick(r, [`É ${c.season} em ${c.city}.`, `O dia amanheceu típico de ${c.season} em ${c.city}.`, `Em ${c.city}, ${c.aS} dita o ritmo das conversas.`])); text = [text, ...extra].join(' '); }
  // Etapa 64: um arco que volta (depois de todos terem sido vistos) abre com uma frase que reconhece a repetição
  if (def.arc && def.step === 'a' && Number.isFinite(Number(seed))) { try { const prior = require('../database/db').prepare('SELECT COUNT(*) c FROM kingdom_events WHERE kingdom_id = ? AND event_key = ? AND id < ?').get(kid, def.key, Number(seed)).c; if (prior >= 1) text = `${REPRISE[(prior + kid) % REPRISE.length]} ${text}`; } catch (_e) { __kotDev(_e); /* sem prefixo */ } }
  return { title: def.title, text };
}
const REPRISE = ['Anos depois, uma história parecida volta a bater à porta do reino.', 'O tempo passou, mas certos casos parecem voltar com outros rostos.', 'Os mais velhos da corte comentam que já viram algo assim, há muito tempo.', 'Como nas crônicas antigas, a história se repete — com outros nomes e outras razões.', 'Os arquivos guardam um caso muito semelhante; desta vez, tudo parece um pouco diferente.'];
// narra o desfecho de uma opção
function outcome(kid, def, outcomeText, seed, day) {
  if (!def || !outcomeText) return outcomeText; const s = hash(`${kid}|${def.key}|o|${seed}`); const r = rng(s);
  if (/^gen_construcao/.test(def.key) && BUILD_OUT[outcomeText]) return pick(r, BUILD_OUT[outcomeText]);
  if (/^gen_exploracao/.test(def.key)) { const t = terrainOf(def); return pick(r, EXP_O).replace('{t}', t); }
  if (/^gen_/.test(def.key)) { const tails = TAILS[def.category]; if (tails && r() < 0.5) return `${outcomeText} ${pick(r, tails)}`; }
  return outcomeText;
}

// ---------------------------------------------------------------- memória anti-repetição no sorteio
const recent = new Map(); // kid -> [skeletons]
// contexto do reino para as condições dos eventos (estação, guerra/paz, era, religião de Estado), calculado uma vez por dia
const ctxCache = new Map(); const SEASON_KEY = { 'verão': 'verao', primavera: 'primavera', outono: 'outono', inverno: 'inverno' }; let ctxProvider = null; const setCtxProvider = (fn) => { ctxProvider = fn; }; // gancho para testes
function eventCtx(kid, dayOverride) {
  if (ctxProvider) return ctxProvider(kid); let day = 1; if (dayOverride) day = dayOverride; else { try { day = db.prepare('SELECT current_day d FROM kingdoms WHERE id = ?').get(kid).d; } catch (_e) { __kotDev(_e); /* noop */ } } // o evento é gravado no PRÓXIMO dia: a estação certa é a dele (virada de estação) const c = ctxCache.get(kid); if (c && c.day === day) return c;
  const q = (sql) => { try { return db.prepare(sql).get(kid).c > 0; } catch (_e) { __kotDev(_e); return false; } };
  const ctx = { day, season: SEASON_KEY[seasonOf(day)], war: q('SELECT COUNT(*) c FROM diplomacy_relations WHERE kingdom_id = ? AND at_war = 1'), religion: q('SELECT COUNT(*) c FROM religions WHERE kingdom_id = ? AND is_state = 1') }; ctxCache.set(kid, ctx); return ctx;
}
function conditionsMet(kid, def, ctxOverride, day) {
  const c = def.cond; if (!c) return true; const x = ctxOverride || eventCtx(kid, day);
  if (c.seasons && !c.seasons.includes(x.season)) return false; if (c.war === true && !x.war) return false; if (c.war === false && x.war) return false; if (c.minDay && x.day < c.minDay) return false; if (c.maxDay && x.day > c.maxDay) return false; if (c.religion && !x.religion) return false; return true;
}
// memória longa: cada reino lembra as últimas ~260 situações-núcleo vividas (recarregada do histórico após reiniciar)
function memoryOf(kid) {
  if (recent.has(kid)) return recent.get(kid); let list = [];
  try { const { getEventDef } = require('./eventsCatalog'); list = db.prepare('SELECT event_key k FROM kingdom_events WHERE kingdom_id = ? ORDER BY id DESC LIMIT 260').all(kid).reverse().map(r => getEventDef(r.k)).filter(Boolean).map(skeletonOf); } catch (_e) { __kotDev(_e); list = []; }
  recent.set(kid, list); return list;
}
function allowed(kid, def, day) {
  if (!def) return false; if (!conditionsMet(kid, def, null, day)) return false; const sk = skeletonOf(def); const list = memoryOf(kid); const fam = sk.slice(0, 2);
  if (fam === 'x:') return !list.slice(-220).includes(sk);
  if (fam === 'c:' || fam === 'e:') return !list.slice(-6).includes(sk) && list.slice(-3).filter(x => x.slice(0, 2) === fam).length < 2;
  return !list.slice(-25).includes(sk);
}
function remember(kid, def) { const l = memoryOf(kid); l.push(skeletonOf(def)); while (l.length > 260) l.shift(); }
// sorteia respeitando condições (estação, guerra, era…) e a memória de situações recentes; se nada servir em 14 tentativas, o dia passa sem esse evento
function pickAllowed(kid, pickFn, tries = 14, day) { for (let i = 0; i < tries; i++) { const d = pickFn(); if (!d) return null; if (allowed(kid, d, day)) { remember(kid, d); return d; } } return null; }

module.exports = { REPRISE, setCtxProvider, conditionsMet, eventCtx, genderOf, grammar, pluralName, pluralWord, ordinalFirst, countTitle, seasonOf, skeletonOf, narrate, outcome, allowed, remember, pickAllowed, hash, rng };
