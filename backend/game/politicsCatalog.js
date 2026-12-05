// game/politicsCatalog.js
// Dados estaticos da camada politica: grupos, leis (com opcoes e efeitos),
// demandas, reformas e a distribuicao de poder por tipo de governo.
// O ESTADO (satisfacao, leis em vigor, etc.) fica no banco; aqui so ha regras.

const clamp = (v, a = -30, b = 30) => Math.max(a, Math.min(b, v));

// ------------------------------------------------------------------
// GRUPOS POLITICOS — cada um mede sua satisfacao pela situacao do reino
// score(ctx) devolve o desvio (-30..+30) em relacao a 50.
// ------------------------------------------------------------------
const GROUPS = [
  { key: 'nobres', name: 'Nobres', icon: '🎩', ideology: 'Conservadores aristocráticos', power: 18, wants: 'impostos baixos, privilégios e estabilidade',
    score: c => clamp(-(c.taxRate - 10) * 0.9 + (c.stability - 50) * 0.3 - c.corruption * 0.0) },
  { key: 'comerciantes', name: 'Comerciantes', icon: '💰', ideology: 'Liberais de mercado', power: 14, wants: 'impostos baixos, estradas e mercados',
    score: c => clamp(-(c.taxRate - 10) * 0.7 + Math.min(16, c.b.comercio * 2 + c.roads * 2)) },
  { key: 'camponeses', name: 'Camponeses', icon: '🌾', ideology: 'Agraristas', power: 12, wants: 'comida farta e impostos justos',
    score: c => clamp((c.foodDeficit ? -22 : 6) - (c.taxRate - 10) * 0.5 + Math.min(8, c.b.agricultura)) },
  { key: 'trabalhadores', name: 'Trabalhadores', icon: '⚒️', ideology: 'Trabalhistas', power: 12, wants: 'empregos, salários e jornada justa',
    score: c => clamp(-c.unemployment * 55 + (c.happiness - 50) * 0.3 + 8) },
  { key: 'artesaos', name: 'Artesãos e Guildas', icon: '🔨', ideology: 'Corporativistas', power: 8, wants: 'oficinas, guildas e comércio',
    score: c => clamp(Math.min(14, c.b.industria * 2 + c.b.comercio) - (c.taxRate - 10) * 0.4) },
  { key: 'militares', name: 'Militares', icon: '⚔️', ideology: 'Militaristas', power: 12, wants: 'exército forte e orçamento militar',
    score: c => clamp(Math.min(18, c.armyRatio * 400) + c.b.militar * 2 - 4) },
  { key: 'religiosos', name: 'Religiosos', icon: '⛪', ideology: 'Tradicionalistas religiosos', power: 10, wants: 'templos e liberdade para a fé',
    score: c => clamp(Math.min(18, c.b.religiao * 3) - 4) },
  { key: 'intelectuais', name: 'Intelectuais', icon: '📚', ideology: 'Reformistas ilustrados', power: 6, wants: 'escolas, bibliotecas e liberdade',
    score: c => clamp(Math.min(18, (c.b.conhecimento + c.b.cultura) * 2.5) - 4) },
  { key: 'funcionarios', name: 'Funcionários Públicos', icon: '📋', ideology: 'Centralizadores', power: 5, wants: 'burocracia sólida e bons salários',
    score: c => clamp(Math.min(14, c.b.governo * 3) - c.corruption * 0.1) },
  { key: 'pacifistas', name: 'Pacifistas', icon: '🕊️', ideology: 'Pacifistas', power: 4, wants: 'exército pequeno e paz',
    score: c => clamp(8 - c.armyRatio * 350) },
  { key: 'reformistas', name: 'Reformistas', icon: '🗳️', ideology: 'Reformistas sociais', power: 5, wants: 'combate à corrupção e reformas',
    score: c => clamp(10 - c.corruption * 0.6 + c.reformsDone * 3) },
  { key: 'nacionalistas', name: 'Nacionalistas', icon: '🚩', ideology: 'Expansionistas', power: 4, wants: 'território e orgulho nacional',
    score: c => clamp((c.stability - 50) * 0.3 + Math.min(10, c.territories) - 4) },
];
const GROUP_BY_KEY = Object.fromEntries(GROUPS.map(g => [g.key, g]));

// ------------------------------------------------------------------
// LEIS — cada opcao tem efeitos GLOBAIS (constantes enquanto em vigor)
// e efeitos sobre a satisfacao-alvo de cada grupo. opts[1] e o padrao.
// effects: happiness, stability, goldPct, growth(%), corruption, popularity
// ------------------------------------------------------------------
function L(key, category, name, icon, desc, opts) {
  return { key, category, name, icon, desc, options: opts.map(o => ({ key: o[0], label: o[1], effects: o[2] || {}, groups: o[3] || {} })) };
}
const LAW_CATEGORIES = {
  economica: '💰 Econômicas', social: '🤝 Sociais', militar: '⚔️ Militares', religiosa: '⛪ Religiosas',
  criminal: '⚖️ Criminais', comercial: '🏪 Comerciais', politica: '🏛️ Políticas',
};
const LAWS = [
  // ECONOMICAS
  L('imposto_comercial', 'economica', 'Imposto Comercial', '🏪', 'Taxa sobre o comércio do reino.', [
    ['baixo', 'Baixo', { goldPct: -3, happiness: 1 }, { comerciantes: 10, artesaos: 5 }],
    ['normal', 'Normal'],
    ['alto', 'Alto', { goldPct: 5, happiness: -1 }, { comerciantes: -14, artesaos: -6 }]]),
  L('imposto_agricola', 'economica', 'Imposto Agrícola', '🌾', 'Taxa sobre a produção rural.', [
    ['baixo', 'Baixo', { goldPct: -2 }, { camponeses: 10, nobres: 3 }],
    ['normal', 'Normal'],
    ['alto', 'Alto', { goldPct: 4 }, { camponeses: -14, nobres: 4 }]]),
  L('imposto_industrial', 'economica', 'Imposto Industrial', '🏭', 'Taxa sobre oficinas e fábricas.', [
    ['baixo', 'Baixo', { goldPct: -2, growth: 0.2 }, { artesaos: 8, comerciantes: 4 }],
    ['normal', 'Normal'],
    ['alto', 'Alto', { goldPct: 4 }, { artesaos: -10, trabalhadores: -3 }]]),
  L('imposto_luxo', 'economica', 'Imposto sobre Luxo', '💎', 'Taxa sobre bens de luxo.', [
    ['isento', 'Isento', { goldPct: -1 }, { nobres: 8, comerciantes: 4 }],
    ['normal', 'Normal'],
    ['pesado', 'Pesado', { goldPct: 3 }, { nobres: -12, trabalhadores: 5, camponeses: 3 }]]),
  L('tarifas', 'economica', 'Tarifas de Comércio Externo', '🚢', 'Taxas sobre importações e exportações.', [
    ['livre', 'Livre comércio', { goldPct: 2 }, { comerciantes: 10, artesaos: -8 }],
    ['moderadas', 'Moderadas'],
    ['protecionista', 'Protecionista', { goldPct: -1, stability: 1 }, { artesaos: 10, comerciantes: -10, nacionalistas: 6 }]]),
  // SOCIAIS
  L('jornada', 'social', 'Jornada de Trabalho', '⏰', 'Horas diárias de trabalho.', [
    ['longa', '12 horas', { goldPct: 4, happiness: -3 }, { trabalhadores: -16, camponeses: -5, nobres: 4 }],
    ['normal', '10 horas'],
    ['curta', '8 horas', { goldPct: -3, happiness: 3 }, { trabalhadores: 14, artesaos: 4, nobres: -5 }]]),
  L('salario_minimo', 'social', 'Salário Mínimo', '🪙', 'Piso de pagamento dos trabalhadores.', [
    ['nenhum', 'Sem piso', { goldPct: 2, happiness: -2 }, { trabalhadores: -12, nobres: 4 }],
    ['normal', 'Moderado'],
    ['alto', 'Alto', { goldPct: -3, happiness: 2, growth: 0.2 }, { trabalhadores: 12, comerciantes: -5, nobres: -4 }]]),
  L('assistencia_social', 'social', 'Assistência Social', '🍲', 'Auxílio aos mais pobres.', [
    ['nenhuma', 'Nenhuma', { happiness: -1 }, { trabalhadores: -6, camponeses: -5, reformistas: -6 }],
    ['basica', 'Básica'],
    ['ampla', 'Ampla', { goldPct: -4, happiness: 3, stability: 1, popularity: 4 }, { trabalhadores: 8, camponeses: 8, nobres: -5, reformistas: 8 }]]),
  L('educacao_publica', 'social', 'Educação Pública', '🏫', 'Acesso do povo à escola.', [
    ['privada', 'Só para ricos', { growth: -0.1 }, { intelectuais: -12, nobres: 4, reformistas: -6 }],
    ['parcial', 'Parcial'],
    ['universal', 'Universal', { goldPct: -3, happiness: 1, growth: 0.2, stability: 1 }, { intelectuais: 14, reformistas: 8, nobres: -4 }]]),
  L('saude_publica', 'social', 'Saúde Pública', '⚕️', 'Atendimento médico para todos.', [
    ['privada', 'Privada', { happiness: -1 }, { trabalhadores: -5, camponeses: -4 }],
    ['parcial', 'Parcial'],
    ['universal', 'Universal', { goldPct: -3, happiness: 2, growth: 0.3, popularity: 3 }, { trabalhadores: 8, camponeses: 8 }]]),
  L('moradia_popular', 'social', 'Moradia Popular', '🏘️', 'Incentivo a moradias baratas.', [
    ['livre', 'Mercado livre', {}, { comerciantes: 4, trabalhadores: -4 }],
    ['incentivo', 'Incentivos'],
    ['publica', 'Habitação pública', { goldPct: -2, happiness: 2, growth: 0.2 }, { trabalhadores: 8, nobres: -4 }]]),
  // MILITARES
  L('recrutamento', 'militar', 'Recrutamento', '🪖', 'Como o exército recebe soldados.', [
    ['voluntario', 'Voluntário', { happiness: 1 }, { militares: -4, pacifistas: 6, trabalhadores: 3 }],
    ['misto', 'Misto'],
    ['obrigatorio', 'Serviço obrigatório', { happiness: -3, stability: 1 }, { militares: 10, nacionalistas: 8, pacifistas: -12, trabalhadores: -6 }]]),
  L('gastos_militares', 'militar', 'Orçamento Militar', '🛡️', 'Verba destinada às forças armadas.', [
    ['reduzido', 'Reduzido', { goldPct: 1 }, { militares: -14, pacifistas: 8 }],
    ['normal', 'Normal'],
    ['elevado', 'Elevado', { goldPct: -3, stability: 1 }, { militares: 14, pacifistas: -8, nacionalistas: 5 }]]),
  L('guarda_local', 'militar', 'Guarda Local', '👮', 'Patrulhas nas cidades.', [
    ['minima', 'Mínima', { stability: -1 }, { militares: -3, comerciantes: -3 }],
    ['normal', 'Normal'],
    ['reforcada', 'Reforçada', { goldPct: -1, stability: 2 }, { militares: 4, comerciantes: 4, reformistas: -3 }]]),
  L('lei_emergencia', 'militar', 'Lei de Emergência', '🚨', 'Poderes extraordinários em crises.', [
    ['proibida', 'Proibida', { stability: -1 }, { reformistas: 6, militares: -6 }],
    ['limitada', 'Limitada'],
    ['ampla', 'Ampla', { stability: 2, popularity: -3 }, { militares: 8, reformistas: -12, intelectuais: -8 }]]),
  // RELIGIOSAS
  L('liberdade_religiosa', 'religiosa', 'Liberdade Religiosa', '🕊️', 'Direito de professar qualquer fé.', [
    ['restrita', 'Restrita', { stability: 1, happiness: -1 }, { religiosos: 6, intelectuais: -10, reformistas: -6 }],
    ['tolerancia', 'Tolerância'],
    ['plena', 'Plena', { happiness: 1 }, { intelectuais: 8, reformistas: 6, religiosos: -6 }]]),
  L('religiao_oficial', 'religiosa', 'Religião Oficial', '⛪', 'Vínculo entre Estado e fé.', [
    ['laico', 'Estado laico', {}, { religiosos: -10, intelectuais: 6 }],
    ['neutro', 'Neutro'],
    ['oficial', 'Religião oficial', { stability: 2, goldPct: -1 }, { religiosos: 14, intelectuais: -8 }]]),
  L('financiamento_religioso', 'religiosa', 'Financiamento Religioso', '🕯️', 'Verba pública para templos.', [
    ['nenhum', 'Nenhum', { goldPct: 1 }, { religiosos: -8 }],
    ['modesto', 'Modesto'],
    ['generoso', 'Generoso', { goldPct: -2, happiness: 1 }, { religiosos: 12 }]]),
  // CRIMINAIS
  L('punicoes', 'criminal', 'Punições', '⚖️', 'Rigor das penas.', [
    ['brandas', 'Brandas', { happiness: 1, stability: -1 }, { reformistas: 6, militares: -4 }],
    ['padrao', 'Padrão'],
    ['severas', 'Severas', { stability: 2, happiness: -2, popularity: -2 }, { militares: 6, reformistas: -8, nobres: 4 }]]),
  L('policia', 'criminal', 'Policiamento', '🚔', 'Modelo de polícia.', [
    ['comunitaria', 'Comunitária', { happiness: 1 }, { trabalhadores: 4, reformistas: 4 }],
    ['padrao', 'Padrão'],
    ['vigilancia', 'Vigilância política', { stability: 3, happiness: -2, corruption: 1 }, { militares: 5, reformistas: -10, intelectuais: -8 }]]),
  L('tribunais', 'criminal', 'Tribunais', '🏛️', 'Independência da justiça.', [
    ['submissos', 'Submissos ao governante', { stability: 1, corruption: 3 }, { nobres: 4, reformistas: -10 }],
    ['padrao', 'Padrão'],
    ['independentes', 'Independentes', { corruption: -3 }, { reformistas: 10, funcionarios: 3, nobres: -4 }]]),
  // COMERCIAIS
  L('monopolios', 'comercial', 'Monopólios', '📜', 'Exclusividade de comércio.', [
    ['proibidos', 'Proibidos', { goldPct: -1 }, { artesaos: 6, comerciantes: -4, reformistas: 4 }],
    ['licenciados', 'Licenciados'],
    ['permitidos', 'Permitidos', { goldPct: 3, corruption: 2 }, { comerciantes: 8, nobres: 4, artesaos: -8, reformistas: -6 }]]),
  L('guildas', 'comercial', 'Guildas', '🤝', 'Poder das corporações de ofício.', [
    ['proibidas', 'Proibidas', { goldPct: 1 }, { artesaos: -14, comerciantes: 3 }],
    ['toleradas', 'Toleradas'],
    ['privilegiadas', 'Privilegiadas', { goldPct: 1, stability: 1 }, { artesaos: 12, trabalhadores: 3, comerciantes: -3 }]]),
  // POLITICAS
  L('direito_voto', 'politica', 'Direito ao Voto', '🗳️', 'Quem participa das decisões.', [
    ['restrito', 'Restrito à elite', { stability: 1 }, { nobres: 6, trabalhadores: -8, camponeses: -8, reformistas: -8 }],
    ['censitario', 'Censitário'],
    ['universal', 'Universal', { happiness: 1, popularity: 3 }, { trabalhadores: 8, camponeses: 8, reformistas: 8, nobres: -8 }]]),
  L('poder_governante', 'politica', 'Poder do Governante', '👑', 'Limites da autoridade do soberano.', [
    ['limitado', 'Limitado', { corruption: -2, popularity: 2 }, { reformistas: 8, nobres: 3, militares: -6 }],
    ['normal', 'Normal'],
    ['ampliado', 'Ampliado', { stability: 2, corruption: 3, popularity: -3 }, { militares: 6, reformistas: -10, intelectuais: -6 }]]),
  L('autonomia_cidades', 'politica', 'Autonomia das Cidades', '🏙️', 'Quanto as cidades decidem por si.', [
    ['direta', 'Administração direta', { stability: 1, goldPct: -1 }, { funcionarios: 6, nacionalistas: 6, comerciantes: -4 }],
    ['parcial', 'Autonomia parcial'],
    ['elevada', 'Autonomia elevada', { stability: -2, goldPct: 2, happiness: 1 }, { comerciantes: 6, funcionarios: -6, nacionalistas: -8 }]]),
];
const LAW_BY_KEY = Object.fromEntries(LAWS.map(l => [l.key, l]));
const defaultOption = (law) => law.options[1] ? law.options[1].key : law.options[0].key;

// ------------------------------------------------------------------
// REFORMAS — projetos longos, com custo, apoio e oposicao
// mods: efeitos permanentes ao concluir; groups: deslocamento permanente
// ------------------------------------------------------------------
const REFORMS = [
  { key: 'agraria', name: 'Reforma Agrária', icon: '🌾', cost: 800, days: 20, support: ['camponeses', 'trabalhadores'], opposition: ['nobres'],
    desc: 'Redistribui terras a quem as cultiva.', mods: { growth: 0.3, popularity: 4 }, groups: { camponeses: 14, nobres: -14 } },
  { key: 'tributaria', name: 'Reforma Tributária', icon: '🧾', cost: 700, days: 15, support: ['comerciantes', 'funcionarios'], opposition: ['nobres'],
    desc: 'Simplifica impostos e reduz a sonegação.', mods: { goldPct: 4, corruption: -4 }, groups: { comerciantes: 8, funcionarios: 6, nobres: -8 } },
  { key: 'militar', name: 'Reforma Militar', icon: '🛡️', cost: 900, days: 25, support: ['militares', 'nacionalistas'], opposition: ['pacifistas'],
    desc: 'Moderniza o treinamento e a logística das tropas.', mods: { stability: 2 }, groups: { militares: 12, pacifistas: -10 } },
  { key: 'administrativa', name: 'Reforma Administrativa', icon: '📋', cost: 750, days: 18, support: ['funcionarios', 'reformistas'], opposition: ['nobres'],
    desc: 'Profissionaliza o funcionalismo e reduz o desvio de verbas.', mods: { corruption: -8, goldPct: 2 }, groups: { funcionarios: 8, reformistas: 10 } },
  { key: 'educacional', name: 'Reforma Educacional', icon: '📚', cost: 850, days: 22, support: ['intelectuais', 'reformistas'], opposition: ['religiosos'],
    desc: 'Amplia escolas e universidades.', mods: { happiness: 2, growth: 0.2 }, groups: { intelectuais: 14, religiosos: -6 } },
  { key: 'religiosa', name: 'Reforma Religiosa', icon: '⛪', cost: 650, days: 20, support: ['intelectuais'], opposition: ['religiosos'],
    desc: 'Redefine o papel da fé no Estado.', mods: { stability: 1 }, groups: { religiosos: -14, intelectuais: 10 } },
  { key: 'trabalhista', name: 'Reforma Trabalhista', icon: '⚒️', cost: 700, days: 16, support: ['trabalhadores', 'artesaos'], opposition: ['comerciantes', 'nobres'],
    desc: 'Novas regras de trabalho, férias e segurança.', mods: { happiness: 2, popularity: 3 }, groups: { trabalhadores: 14, comerciantes: -8, nobres: -6 } },
  { key: 'judicial', name: 'Reforma Judicial', icon: '⚖️', cost: 750, days: 18, support: ['reformistas', 'intelectuais'], opposition: ['nobres', 'funcionarios'],
    desc: 'Torna a justiça mais rápida e independente.', mods: { corruption: -6, stability: 2 }, groups: { reformistas: 10, nobres: -6 } },
  { key: 'urbana', name: 'Reforma Urbana', icon: '🏙️', cost: 800, days: 20, support: ['comerciantes', 'trabalhadores'], opposition: ['nobres'],
    desc: 'Reorganiza ruas, saneamento e moradia.', mods: { happiness: 2, goldPct: 2 }, groups: { trabalhadores: 8, comerciantes: 6 } },
  { key: 'industrial', name: 'Reforma Industrial', icon: '🏭', cost: 900, days: 24, support: ['artesaos', 'comerciantes'], opposition: ['camponeses'],
    desc: 'Incentiva oficinas e fábricas.', mods: { goldPct: 5 }, groups: { artesaos: 12, camponeses: -8 } },
];
const REFORM_BY_KEY = Object.fromEntries(REFORMS.map(r => [r.key, r]));

// ------------------------------------------------------------------
// DEMANDAS — grupos pedem coisas ao jogador. when(ctx) diz se faz sentido.
// accept: efeitos ao ATENDER. law: muda uma lei. setTax: muda o imposto.
// kind 'protesto' tem uma rolagem de escalada se recusado.
// ------------------------------------------------------------------
const DEMANDS = [
  { key: 'reduzir_impostos_nobres', group: 'nobres', title: 'Nobres exigem impostos menores', text: 'A nobreza ameaça cortar o apoio se os impostos não caírem.',
    when: c => c.taxRate > 18, accept: { setTax: 12, groups: { nobres: 14 } } },
  { key: 'reduzir_impostos_comerciantes', group: 'comerciantes', title: 'Comerciantes pedem imposto comercial baixo', text: 'A guilda dos mercadores pede alívio nas taxas.',
    when: c => c.laws.imposto_comercial !== 'baixo', accept: { law: ['imposto_comercial', 'baixo'], groups: { comerciantes: 10 } } },
  { key: 'comida_camponeses', group: 'camponeses', title: 'Camponeses pedem comida', text: 'A fome ronda as aldeias; os camponeses pedem socorro.',
    when: c => c.foodDeficit || c.foodLow, accept: { gold: -100, food: 150, happiness: 1, groups: { camponeses: 16 } }, kind: 'protesto' },
  { key: 'salario_trabalhadores', group: 'trabalhadores', title: 'Trabalhadores exigem salário mínimo alto', text: 'Sindicatos de ofício pedem um piso digno.',
    when: c => c.laws.salario_minimo !== 'alto', accept: { law: ['salario_minimo', 'alto'], groups: { trabalhadores: 12 } } },
  { key: 'jornada_trabalhadores', group: 'trabalhadores', title: 'Trabalhadores pedem jornada de 8 horas', text: 'O cansaço nas minas e oficinas provoca reclamações.',
    when: c => c.laws.jornada !== 'curta', accept: { law: ['jornada', 'curta'], groups: { trabalhadores: 12 } }, kind: 'protesto' },
  { key: 'emprego_trabalhadores', group: 'trabalhadores', title: 'Desemprego causa protesto', text: 'Multidões sem trabalho tomam as praças.',
    when: c => c.unemployment > 0.35, accept: { gold: -150, happiness: 2, groups: { trabalhadores: 14 } }, kind: 'protesto' },
  { key: 'exercito_militares', group: 'militares', title: 'Generais pedem reforço do exército', text: 'Os comandantes querem mais verba para equipamento.',
    when: c => c.laws.gastos_militares !== 'elevado', accept: { gold: -200, stability: 1, groups: { militares: 14, pacifistas: -6 } } },
  { key: 'reduzir_exercito', group: 'pacifistas', title: 'Pacifistas pedem menos gastos militares', text: 'Grupos pacifistas acham a caserna cara demais.',
    when: c => c.laws.gastos_militares !== 'reduzido', accept: { law: ['gastos_militares', 'reduzido'], groups: { pacifistas: 12, militares: -10 } } },
  { key: 'templos_religiosos', group: 'religiosos', title: 'Clero pede novos templos', text: 'Os sacerdotes querem mais lugares de oração.',
    when: c => c.b.religiao < 3, accept: { gold: -150, happiness: 1, groups: { religiosos: 14 } } },
  { key: 'universidade_intelectuais', group: 'intelectuais', title: 'Intelectuais pedem educação universal', text: 'Estudiosos defendem escolas para todos.',
    when: c => c.laws.educacao_publica !== 'universal', accept: { law: ['educacao_publica', 'universal'], groups: { intelectuais: 14 } } },
  { key: 'corrupcao_reformistas', group: 'reformistas', title: 'Reformistas denunciam corrupção', text: 'Panfletos acusam funcionários de desviar verbas.',
    when: c => c.corruption > 30, accept: { gold: -150, corruption: -6, groups: { reformistas: 14, funcionarios: -6 } }, kind: 'protesto' },
  { key: 'salarios_funcionarios', group: 'funcionarios', title: 'Funcionários pedem aumento', text: 'A burocracia ameaça trabalhar em ritmo lento.',
    when: c => c.b.governo >= 1, accept: { gold: -120, groups: { funcionarios: 14 } } },
  { key: 'privilegios_nobres', group: 'nobres', title: 'Nobres pedem novos privilégios', text: 'Famílias tradicionais querem terras e títulos.',
    when: c => c.stability < 70, accept: { popularity: -3, corruption: 2, stability: 1, groups: { nobres: 16, camponeses: -6, trabalhadores: -4 } } },
  { key: 'estradas_comerciantes', group: 'comerciantes', title: 'Comerciantes pedem estradas', text: 'Caravanas reclamam do estado dos caminhos.',
    when: c => c.roads < 4, accept: { gold: -150, groups: { comerciantes: 12, artesaos: 4 } } },
  { key: 'guildas_artesaos', group: 'artesaos', title: 'Artesãos pedem privilégios às guildas', text: 'Mestres de ofício querem regras próprias.',
    when: c => c.laws.guildas !== 'privilegiadas', accept: { law: ['guildas', 'privilegiadas'], groups: { artesaos: 14 } } },
  { key: 'territorio_nacionalistas', group: 'nacionalistas', title: 'Nacionalistas pedem expansão', text: 'Discursos inflamados exigem mais terras para o reino.',
    when: c => c.territories < 6, accept: { gold: -250, stability: 1, groups: { nacionalistas: 16 } } },
  { key: 'saude_povo', group: 'camponeses', title: 'Povo pede hospitais', text: 'Doenças preocupam as vilas.',
    when: c => c.b.saude < 2, accept: { gold: -200, happiness: 2, groups: { camponeses: 8, trabalhadores: 8 } } },
  { key: 'assistencia_reformistas', group: 'reformistas', title: 'Pedido de assistência social ampla', text: 'Reformistas defendem amparo aos mais pobres.',
    when: c => c.laws.assistencia_social !== 'ampla', accept: { law: ['assistencia_social', 'ampla'], groups: { reformistas: 12, trabalhadores: 6 } } },
  { key: 'seguranca_comerciantes', group: 'comerciantes', title: 'Comerciantes pedem mais segurança', text: 'Assaltos nas estradas assustam as caravanas.',
    when: c => c.b.policia < 2, accept: { gold: -150, stability: 1, groups: { comerciantes: 10 } } },
  { key: 'liberdade_intelectuais', group: 'intelectuais', title: 'Intelectuais pedem liberdade religiosa e de opinião', text: 'Debates públicos pedem mais abertura.',
    when: c => c.laws.liberdade_religiosa !== 'plena', accept: { law: ['liberdade_religiosa', 'plena'], groups: { intelectuais: 12, religiosos: -6 } } },
  { key: 'autonomia_pedido', group: 'nacionalistas', title: 'Governadores pedem autonomia', text: 'Cidades distantes querem decidir por conta própria.',
    when: c => c.settlements > 1 && c.laws.autonomia_cidades === 'direta', accept: { law: ['autonomia_cidades', 'parcial'], groups: { comerciantes: 4, funcionarios: -4 } } },
];
const DEMAND_BY_KEY = Object.fromEntries(DEMANDS.map(d => [d.key, d]));

// ------------------------------------------------------------------
// PODER POLITICO por tipo de governo (base, soma 100 apos normalizar)
// ------------------------------------------------------------------
const POWER_LABELS = {
  governante: '👑 Governante', parlamento: '🏛️ Parlamento/Conselho', nobres: '🎩 Nobres', militares: '⚔️ Militares',
  comerciantes: '💰 Comerciantes', religiao: '⛪ Religião', populacao: '👥 População',
};
const GOV_POWER = {
  democracias: { governante: 15, parlamento: 25, populacao: 30, nobres: 5, militares: 10, comerciantes: 10, religiao: 5 },
  autocracias: { governante: 45, parlamento: 3, populacao: 3, nobres: 5, militares: 32, comerciantes: 7, religiao: 5 },
  monarquias: { governante: 35, parlamento: 5, populacao: 5, nobres: 25, militares: 15, comerciantes: 8, religiao: 7 },
  oligarquias: { governante: 20, parlamento: 8, populacao: 5, nobres: 25, militares: 10, comerciantes: 20, religiao: 12 },
  estruturas: { governante: 20, parlamento: 20, populacao: 20, nobres: 10, militares: 15, comerciantes: 10, religiao: 5 },
};
const GOV_POWER_OVERRIDES = {
  teocracia: { religiao: 25 }, plutocracia: { comerciantes: 22 }, anarquia: { governante: -15, populacao: 15 },
  monarquia_constitucional: { parlamento: 15, governante: -10 }, imperio: { militares: 8, governante: 8 },
  cleptocracia: { governante: 10, nobres: 8, populacao: -8 },
};
// governos com conselho/parlamento: leis passam por votacao
const COUNCIL_GOVS = new Set(['democracia_direta', 'democracia_representativa', 'parlamentarismo', 'semipresidencialismo', 'presidencialismo',
  'monarquia_constitucional', 'monarquia_eletiva', 'aristocracia', 'republica', 'federacao', 'plutocracia']);
const HEREDITARY_GOVS = new Set(['monarquia_absoluta', 'monarquia_constitucional', 'imperio', 'aristocracia', 'teocracia']);
const ELECTIVE_GOVS = new Set(['democracia_direta', 'democracia_representativa', 'presidencialismo', 'parlamentarismo', 'semipresidencialismo', 'republica', 'federacao', 'monarquia_eletiva']);
const COUNCIL_NAMES = { democracia_direta: 'Assembleia Popular', democracia_representativa: 'Parlamento', parlamentarismo: 'Parlamento', semipresidencialismo: 'Parlamento',
  presidencialismo: 'Congresso', monarquia_constitucional: 'Parlamento Real', monarquia_eletiva: 'Colégio Eleitoral', aristocracia: 'Conselho dos Nobres',
  republica: 'Senado', federacao: 'Conselho Federal', plutocracia: 'Conselho dos Magnatas' };

// nomes para personagens politicos
const MALE = ['Aldren', 'Corwin', 'Edmund', 'Godric', 'Hadrian', 'Lorcan', 'Osric', 'Roderic', 'Theron', 'Valdis', 'Bertrand', 'Cassian', 'Dorian', 'Eldric', 'Fenwick'];
const FEMALE = ['Adela', 'Brienne', 'Cecily', 'Elowen', 'Freya', 'Isolde', 'Lyra', 'Mirella', 'Rowena', 'Seraphine', 'Thalia', 'Ysolde', 'Elspeth', 'Maren', 'Odile'];
const SURNAMES = ['Voss', 'Marsh', 'Sterling', 'Blackwood', 'Ashford', 'Thorne', 'Hale', 'Greymont', 'Dunmore', 'Falkner', 'Ravenscar', 'Whitlock', 'Stormvale', 'Ironwood', 'Coldwater'];
const pick = a => a[Math.floor(Math.random() * a.length)];
const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
function randomPerson(sex) {
  sex = sex || (Math.random() < 0.5 ? 'M' : 'F');
  return { name: `${pick(sex === 'F' ? FEMALE : MALE)} ${pick(SURNAMES)}`, sex };
}

module.exports = {
  GROUPS, GROUP_BY_KEY, LAWS, LAW_BY_KEY, LAW_CATEGORIES, defaultOption, REFORMS, REFORM_BY_KEY, DEMANDS, DEMAND_BY_KEY,
  GOV_POWER, GOV_POWER_OVERRIDES, POWER_LABELS, COUNCIL_GOVS, HEREDITARY_GOVS, ELECTIVE_GOVS, COUNCIL_NAMES,
  randomPerson, pick, randInt,
};
