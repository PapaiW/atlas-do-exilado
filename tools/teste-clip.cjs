const fs = require('node:fs');
const { execSync } = require('node:child_process');
(async () => {
  const m = await import('../src/item.mjs');
  const doArquivo = fs.readFileSync('./tools/logs/clip-real.txt', 'utf8');
  const a = m.analisarItem(doArquivo);
  console.log('arquivo:', a ? a.nome + ' | ' + a.base + ' | mods=' + a.modificadores.length : 'NULL');
  let clip = '';
  try { clip = execSync('powershell -NoProfile -Command "Get-Clipboard -Raw"', { encoding: 'utf8' }); } catch (e) { console.log('clip erro', e.message); }
  console.log('clipboard len:', clip.length, 'inicio:', JSON.stringify(clip.slice(0, 40)));
  const b = m.analisarItem(clip);
  console.log('clip:', b ? b.nome + ' | mods=' + b.modificadores.length : 'NULL');
})();
