'use strict';
const fs = require('node:fs');
const path = require('node:path');
const motor = require(path.join(__dirname, '..', 'electron', 'leitura-bau.cjs'));
for (const nome of ['1080-currency', 'currency_art_near_count', 'currency_text_large']) {
  const meta = JSON.parse(fs.readFileSync('D:\\DEV\\Artifacts\\amostras-bau\\' + nome + '.meta.json', 'utf8'));
  const bmp = fs.readFileSync('D:\\DEV\\Artifacts\\amostras-bau\\' + nome + '.bgra');
  const det = motor.detectPanel(bmp, meta.width, meta.height);
  console.log(nome, JSON.stringify(det));
}
console.log('DIAG-FIM');
