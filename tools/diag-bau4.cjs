'use strict';
const fs = require('node:fs');
const path = require('node:path');
const motor = require(path.join(__dirname, '..', 'electron', 'leitura-bau.cjs'));
function conf(mask, scale, fator) {
  const t = motor.scaledTemplates(scale).filter(() => true);
  return null;
}
function relata(rotulo, bmp, w, h, nomes) {
  const det = motor.detectPanel(bmp, w, h);
  const tr = motor.slotTransform(det);
  for (const slot of motor.SLOTS) {
    if (!nomes.includes(slot.name)) continue;
    const mask = motor.countMask(bmp, w, h, slot, tr);
    const base = motor.classifyCount(mask, tr.scale);
    const g1 = motor.classifyCount(mask, tr.scale, { templates: motor.scaledTemplatesBase(tr.scale) });
    console.log(rotulo, slot.name, 'padrao=' + JSON.stringify(base));
  }
}
console.log('DIAG4-FIM');
