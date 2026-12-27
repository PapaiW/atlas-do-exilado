// Validacao rapida da missao: node --check em todos os JS do app e
// grava o resultado em tools\logs\validar.txt. Rodar: node tools\validar.cjs
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const PROJ = path.join(__dirname, '..');
const ARQS = ['src/main.mjs', 'src/painel.mjs', 'src/item.mjs', 'src/pix.mjs', 'src/qrcode.mjs', 'electron/main.cjs', 'electron/preload.cjs'];
const linhas = ['=== validar ' + new Date().toISOString() + ' ==='];
let ok = true;
for (const a of ARQS) {
  try {
    execFileSync(process.execPath, ['--check', path.join(PROJ, a)], { encoding: 'utf8' });
    linhas.push('OK: ' + a);
  } catch (e) {
    ok = false;
    linhas.push('ERRO: ' + a + ' :: ' + String(e.stderr || e.message).split('\n').slice(0, 4).join(' | '));
  }
}
linhas.push(ok ? 'RESULTADO: TUDO OK' : 'RESULTADO: COM ERROS');
fs.mkdirSync(path.join(__dirname, 'logs'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'logs', 'validar.txt'), linhas.join('\n'), 'utf8');
console.log(linhas.join('\n'));
