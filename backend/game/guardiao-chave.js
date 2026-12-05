// game/guardiao-chave.js — deriva a chave do acervo a partir de fragmentos (nada de chave legível num só lugar).
const crypto = require('crypto');
const F = [[0x6b, 0x6f, 0x74], 'ᚱ', 'dracon', [0x2a, 0x13, 0x77], 'vigil', 'porta·leste', [0x51, 0x09], 'ignis'];
module.exports = (salt) => crypto.scryptSync(Buffer.concat(F.map((x, i) => (Array.isArray(x) ? Buffer.from(x.map((b) => b ^ (i * 17 & 0xff))) : Buffer.from(x.split('').reverse().join(''))))), salt, 32, { N: 1 << 14, r: 8, p: 1 });
