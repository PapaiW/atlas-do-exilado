// Le a versao/commit do VS Code em cada pasta de commit da
// instalacao do usuario e grava em tools\logs\vscode-versao.log
const fs = require('node:fs');
const path = require('node:path');
const raiz = 'C:\\Users\\wesll\\AppData\\Local\\Programs\\Microsoft VS Code';
const saida = [];
saida.push('=== ' + new Date().toISOString() + ' ===');
saida.push('Code.exe na raiz: ' + (fs.existsSync(path.join(raiz, 'Code.exe')) ? 'SIM' : 'NAO'));
saida.push('new_Code.exe na raiz: ' + (fs.existsSync(path.join(raiz, 'new_Code.exe')) ? 'SIM' : 'NAO'));
for (const nome of fs.readdirSync(raiz)) {
  const pj = path.join(raiz, nome, 'resources', 'app', 'product.json');
  if (fs.existsSync(pj)) {
    try {
      const p = JSON.parse(fs.readFileSync(pj, 'utf8'));
      saida.push(nome + ' -> versao ' + p.version + ' | commit ' + p.commit + ' | data ' + (p.date || '-'));
    } catch (e) { saida.push(nome + ' -> erro lendo product.json: ' + e.message); }
  }
}
const logPath = path.join(__dirname, 'logs', 'vscode-versao.log');
fs.mkdirSync(path.dirname(logPath), { recursive: true });
fs.appendFileSync(logPath, saida.join('\n') + '\n', 'utf8');
console.log(saida.join('\n'));
