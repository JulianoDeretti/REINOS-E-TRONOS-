// game/saves.js — Etapa 143: CÓPIAS AUTOMÁTICAS do progresso. Uma ao subir o servidor e outra a cada 30 minutos de jogo,
// guardando as 12 mais novas em <pasta do progresso>/backups. Se algo der errado no computador, dá para voltar.
const fs = require('fs'); const path = require('path'); const db = require('../database/db'); const { DATA_DIR, INFO } = require('../database/dataDir');
const PASTA = path.join(DATA_DIR, 'backups'); const MANTER = 12;
let ultima = null, emCurso = false;
async function copiar(motivo) {
  if (emCurso) return null; emCurso = true;
  try {
    fs.mkdirSync(PASTA, { recursive: true }); const nome = `auto-${new Date().toISOString().replace(/[:.]/g, '-')}.sqlite`; const f = path.join(PASTA, nome);
    await db.backup(f); ultima = { arquivo: f, quando: new Date().toISOString(), motivo };
    const velhas = fs.readdirSync(PASTA).filter((n) => /^auto-.*\.sqlite$/.test(n)).sort(); while (velhas.length > MANTER) { try { fs.unlinkSync(path.join(PASTA, velhas.shift())); } catch { break; } }
    return ultima;
  } finally { emCurso = false; }
}
function iniciar() {
  if (process.env.KOT_AUTO_BACKUP === '0') return;
  const t = setTimeout(() => copiar('ao abrir o jogo').catch(() => {}), 8000); if (t.unref) t.unref();
  const iv = setInterval(() => copiar('a cada 30 minutos').catch(() => {}), 30 * 60 * 1000); if (iv.unref) iv.unref();
}
function status() { let n = 0; try { n = fs.readdirSync(PASTA).filter((x) => /\.sqlite$/.test(x)).length; } catch { n = 0; } return { pasta: DATA_DIR, origem: INFO.origem, backups: n, ultima }; }
module.exports = { iniciar, copiar, status };
