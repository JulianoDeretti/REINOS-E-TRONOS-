// database/dataDir.js — Etapa 143: ONDE O PROGRESSO FICA SALVO.
// Antes o banco ficava dentro da pasta do jogo (backend/data). Cada versão nova do jogo é uma pasta nova (um zip novo) — e,
// no Windows, rodar o jogo direto de dentro do zip extrai tudo numa pasta temporária a cada vez. Resultado: o jogador
// voltava e encontrava o reino do zero. Agora o progresso fica numa pasta FIXA do usuário no computador, igual em todas
// as versões do jogo:
//   Windows: %APPDATA%\KingsOrThrones      macOS: ~/Library/Application Support/KingsOrThrones      Linux: ~/.local/share/kings-or-thrones
// Na primeira vez, o progresso que estiver na pasta antiga (backend/data) é COPIADO para lá (nunca apagado).
// KOT_DATA_DIR continua mandando (servidor hospedado e testes).
const fs = require('fs'); const path = require('path'); const os = require('os');
const LEGADO = process.env.KOT_LEGACY_DIR || path.join(__dirname, '..', 'data'); // (KOT_LEGACY_DIR só para testes)
const ARQ = 'kings-or-thrones.sqlite';

function pastaFixa() {
  const home = os.homedir();
  if (process.platform === 'win32') return path.join(process.env.APPDATA || path.join(home, 'AppData', 'Roaming'), 'KingsOrThrones');
  if (process.platform === 'darwin') return path.join(home, 'Library', 'Application Support', 'KingsOrThrones');
  return path.join(process.env.XDG_DATA_HOME || path.join(home, '.local', 'share'), 'kings-or-thrones');
}
const mtime = (f) => { try { return fs.statSync(f).mtimeMs; } catch { return 0; } };
const tamanho = (f) => { try { return fs.statSync(f).size; } catch { return 0; } };
// o banco "vale" o arquivo principal + o WAL (as últimas mudanças podem estar só no WAL)
const recente = (dir) => Math.max(mtime(path.join(dir, ARQ)), mtime(path.join(dir, ARQ + '-wal')));

function copiarSave(de, para, motivo) {
  fs.mkdirSync(para, { recursive: true });
  for (const n of [ARQ, ARQ + '-wal', ARQ + '-shm', '.jwt_secret', 'ADMIN-LOGIN.txt']) { const f = path.join(de, n); if (fs.existsSync(f)) fs.copyFileSync(f, path.join(para, n)); }
  try { fs.writeFileSync(path.join(para, 'LEIA-ME.txt'), `Kings or Thrones — aqui fica o PROGRESSO dos jogadores (contas, reinos, tudo).\nNão apague esta pasta. Cópias automáticas ficam em "backups".\nÚltima importação: ${new Date().toISOString()} (${motivo}) de ${de}\n`); } catch { /* só informativo */ }
}

function resolver() {
  if (process.env.KOT_DATA_DIR) return { dir: process.env.KOT_DATA_DIR, origem: 'KOT_DATA_DIR' };
  let fixa = pastaFixa();
  try { fs.mkdirSync(fixa, { recursive: true }); fs.accessSync(fixa, fs.constants.W_OK); } catch { return { dir: LEGADO, origem: 'pasta do jogo (a pasta do usuário não pôde ser usada)' }; }
  const temLegado = tamanho(path.join(LEGADO, ARQ)) > 0, temFixa = tamanho(path.join(fixa, ARQ)) > 0;
  if (temLegado && !temFixa) { copiarSave(LEGADO, fixa, 'primeira vez nesta versão'); return { dir: fixa, origem: 'importado da pasta do jogo', importado: true }; }
  if (temLegado && temFixa && recente(LEGADO) > recente(fixa) + 1000) {
    // uma versão ANTIGA do jogo foi jogada depois: o mais recente vence, e o outro vira cópia de segurança
    const bk = path.join(fixa, 'backups', 'antes-de-importar-' + new Date().toISOString().replace(/[:.]/g, '-')); copiarSave(fixa, bk, 'cópia de segurança');
    copiarSave(LEGADO, fixa, 'a pasta do jogo tinha progresso mais novo'); return { dir: fixa, origem: 'atualizado com o progresso mais novo da pasta do jogo', importado: true };
  }
  return { dir: fixa, origem: 'pasta fixa do usuário' };
}
const INFO = resolver();
const DATA_DIR = INFO.dir;
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
module.exports = { DATA_DIR, INFO, ARQ, pastaFixa, LEGADO };
