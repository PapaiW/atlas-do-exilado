'use strict';
const fs = require('node:fs');
const path = require('node:path');
const motor = require(path.join(__dirname, '..', 'electron', 'leitura-bau.cjs'));
const meta = JSON.parse(fs.readFileSync('D:\\DEV\\Artifacts\\amostras-bau\\1080-currency.meta.json', 'utf8'));
const bmp = fs.readFileSync('D:\\DEV\\Artifacts\\amostras-bau\\1080-currency.bgra');
const det = motor.detectPanel(bmp, meta.width, meta.height);
const tr = motor.slotTransform(det);
for (const slot of motor.SLOTS.slice(0, 8)) {
  const mask = motor.countMask(bmp, meta.width, meta.height, slot, tr);
  const r = motor.classifyCount(mask, tr.scale);
  let topo = -1, base = -1;
  for (let y = 0; y < mask.h; y++) for (let x = 0; x < mask.w; x++) if (mask.values[y * mask.w + x] > 0.5) { if (topo < 0) topo = y; base = y; }
  const ink = topo < 0 ? 0 : base - topo + 1;
  const altMod = r.digits.length ? Math.max(...r.digits.map((d) => d.h || 0)) : 0;
  console.log(slot.name, 'valor=' + r.value, 'tinta=' + ink, 'modelo=' + altMod, 'razao=' + (altMod ? (ink / altMod).toFixed(2) : '-'), 'maskH=' + mask.h);
}
console.log('DIAG3-FIM');
