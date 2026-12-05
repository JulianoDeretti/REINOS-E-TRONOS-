// game/secrets.js — Etapa 46: PRÊMIOS DOS EASTER EGGS. A interface detecta o segredo; o servidor concede o prêmio UMA vez por reino e por segredo.
const db = require('../database/db');
const RES = { gold: ['ouro', '💰'], food: ['de comida', '🌾'], wood: ['de madeira', '🌳'], stone: ['de pedra', '🧱'], iron: ['de ferro', '⛏️'], crystals: ['de cristais', '💎'], mana: ['de mana', '🔮'] };
const SECRETS = {
  konami: { name: 'O Dragão Adormecido', reward: { crystals: 40 } }, excalibur: { name: 'A Espada na Pedra', reward: { iron: 120 } }, bobo: { name: 'O Bobo da Corte', reward: { gold: 150 } }, coroa: { name: 'A Coroa Pesa', reward: { gold: 200 } },
  ouro: { name: 'Chuva de Ouro', reward: { gold: 250 } }, coruja: { name: 'A Coruja Vigia', reward: { mana: 40 } }, castelo: { name: 'Fogos do Castelo', reward: { gold: 200 } }, anonovo: { name: 'Ano Novo Real', reward: { food: 300 } },
  sol: { name: 'O Sol Sorri', reward: { gold: 120 } }, carroca: { name: 'O Carroceiro Agradecido', reward: { food: 200 } }, fada: { name: 'A Fada Travessa', reward: { mana: 60 } }, gato: { name: 'O Gato do Castelo', reward: { food: 150 } },
  mar: { name: 'O Monstro Tímido do Mar', reward: { food: 250 } }, tempo: { name: 'O Tempo Voa', reward: { gold: 100 } }, feitico: { name: 'O Feitiço do Mago', reward: { mana: 80 } }, estalagem: { name: 'Uma Rodada por Conta da Casa', reward: { food: 300 } }, wyvern: { name: 'A Wyvern Amistosa', reward: { crystals: 50 } },
};
/* Etapa 121: segredos do cassino (detectados no servidor) e da cidade 2D (detectados na tela) */
Object.assign(SECRETS, {
  cassino_primeira: { name: 'Primeira Rodada', reward: { gold: 60 } }, cassino_21: { name: 'Vinte e Um de Primeira', reward: { gold: 150 } }, cassino_zero: { name: 'O Zero Verde', reward: { gold: 400 } }, cassino_zap: { name: 'Zap!', reward: { gold: 200 } }, cassino_doze: { name: 'Doze na Mesa', reward: { gold: 300 } }, cassino_royal: { name: 'Sorte de Rei', reward: { gold: 400, crystals: 40 } },
  gatotelhado: { name: 'O Gato do Telhado', reward: { food: 120 } }, dragaoceu: { name: 'O Dragão Passageiro', reward: { crystals: 40 } }, bauflor: { name: 'O Baú da Floresta', reward: { gold: 220 } }, fantasma: { name: 'O Fantasma da Capela', reward: { mana: 70 } },
  ovni: { name: 'Visitantes de Longe', reward: { crystals: 50, mana: 40 } }, brasao7: { name: 'Orgulho Heráldico', reward: { gold: 180 } }, poco: { name: 'O Poço dos Desejos', reward: { gold: 90, mana: 40 } }, espantalho: { name: 'O Espantalho Conversador', reward: { food: 180 } },
});
/* Etapa 139: segredos da recepção (achados antes de entrar; o prêmio chega ao reino no primeiro acesso) */
Object.assign(SECRETS, {
  dragao_recepcao: { name: 'O Dragão da Recepção', reward: { crystals: 60 } }, runa_vela: { name: 'A Runa da Vela', reward: { mana: 60 } }, coruja_enigma: { name: 'O Enigma da Coruja', reward: { gold: 250 } },
  bau_torre: { name: 'O Baú da Torre', reward: { gold: 300 } }, alaude: { name: 'A Canção do Alaúde', reward: { food: 250 } }, gato_vaso: { name: 'O Gato e o Vaso', reward: { stone: 150 } },
  estrela_cadente: { name: 'A Estrela Cadente', reward: { crystals: 40, mana: 40 } }, tochas_apagadas: { name: 'As Tochas Apagadas', reward: { wood: 200 } }, tres_bandeiras: { name: 'As Três Bandeiras', reward: { gold: 180 } },
  lua_cheia: { name: 'O Segredo da Lua', reward: { mana: 80 } }, alquimista: { name: 'A Poção do Alquimista', reward: { crystals: 40, gold: 120 } }, rosto_janela: { name: 'Quem Está na Janela?', reward: { iron: 150 } },
});
const MASTER = { name: 'Mestre dos Segredos', reward: { gold: 2000, crystals: 100, mana: 100 } };
const label = (r) => Object.entries(r).filter(([k, v]) => RES[k] && v).map(([k, v]) => `+${v} ${RES[k][0]} ${RES[k][1]}`).join(' ');
const give = (kid, r) => { const only = {}; for (const [k, v] of Object.entries(r)) if (RES[k] && v > 0) only[k] = v; return require('./gameEngine').grantResources(kid, only); }; // Etapa 129: respeita o teto do depósito
function claim(kid, id) {
  const def = SECRETS[id]; if (!def) throw new Error('Segredo desconhecido.'); if (db.prepare('SELECT 1 x FROM secrets_claimed WHERE kingdom_id = ? AND secret_id = ?').get(kid, id)) return { already: true, id };
  const E = require('./gameEngine'); const day = db.prepare('SELECT current_day d FROM kingdoms WHERE id = ?').get(kid).d; let master = null;
  db.transaction(() => { db.prepare('INSERT INTO secrets_claimed (kingdom_id, secret_id, day) VALUES (?, ?, ?)').run(kid, id, day); give(kid, def.reward); E.addNotification(kid, day, '🎁', 'success', `Segredo descoberto: ${def.name}! ${label(def.reward)}.`);
    const n = db.prepare('SELECT COUNT(*) c FROM secrets_claimed WHERE kingdom_id = ?').get(kid).c; if (n >= Object.keys(SECRETS).length && !db.prepare("SELECT 1 x FROM secrets_claimed WHERE kingdom_id = ? AND secret_id = 'mestre'").get(kid)) { db.prepare("INSERT INTO secrets_claimed (kingdom_id, secret_id, day) VALUES (?, 'mestre', ?)").run(kid, day); give(kid, MASTER.reward); master = { name: MASTER.name, reward: MASTER.reward, label: label(MASTER.reward) }; E.addNotification(kid, day, '👑', 'success', `Todos os segredos! ${MASTER.name}: ${label(MASTER.reward)}.`); } })();
  return { ok: true, id, name: def.name, reward: def.reward, label: label(def.reward), master };
}
const list = (kid) => { const got = new Set(db.prepare('SELECT secret_id s FROM secrets_claimed WHERE kingdom_id = ?').all(kid).map((r) => r.s)); return { total: Object.keys(SECRETS).length, found: Object.keys(SECRETS).filter((k) => got.has(k)).length, secrets: Object.entries(SECRETS).map(([id, d]) => ({ id, claimed: got.has(id), name: got.has(id) ? d.name : '???', label: got.has(id) ? label(d.reward) : '' })), master: got.has('mestre') }; };
module.exports = { SECRETS, MASTER, claim, list, label };
