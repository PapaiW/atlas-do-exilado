'use strict';
// Mede as leituras ampliadas (veto B56b) no quadro sintetico do
// teste 044 (slot Exalted '33') e na amostra real de texto
// grande (Perfect Regal Orb, esperado 11).
const fs = require('node:fs');
const path = require('node:path');
const L = require(path.join(__dirname, '..', 'electron', 'leitura-bau.cjs'));

function medir(rotulo, bmp, w, h, nomeSlot) {
  const det = L.detectPanel(bmp, w, h);
  const tr = L.slotTransform(det);
  const slot = L.SLOTS.find((s) => s.name === nomeSlot);
  const mask = L.countMask(bmp, w, h, slot, tr);
  const padrao = L.classifyCount(mask, tr.scale);
  const g1 = L.classifyCount(mask, tr.scale, { templates: L.scaledTemplatesGrandes(tr.scale, 1.22) });
  const g2 = L.classifyCount(mask, tr.scale, { templates: L.scaledTemplatesGrandes(tr.scale, 1.45) });
  console.log(rotulo, nomeSlot);
  console.log('  padrao:', JSON.stringify(padrao));
  console.log('  x1.22 :', JSON.stringify(g1));
  console.log('  x1.45 :', JSON.stringify(g2));
}

// --- quadro sintetico (mesma receita do teste 044) ---
{
  const W = 1920, H = 1080;
  const bmp = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) { bmp[i * 4] = 30; bmp[i * 4 + 1] = 30; bmp[i * 4 + 2] = 30; bmp[i * 4 + 3] = 255; }
  const px = (x, y, r, g, b) => { const i = (y * W + x) * 4; bmp[i] = b; bmp[i + 1] = g; bmp[i + 2] = r; bmp[i + 3] = 255; };
  for (const s of L.SLOTS) for (let y = s.cy; y < s.cy + L.CELL; y++) for (let x = s.cx; x < s.cx + L.CELL; x++) px(x, y, 5, 5, 30);
  const slot = L.SLOTS.find((s) => s.name === 'Exalted Orb');
  const ox = slot.cx + L.COUNT_RECT.dx, oy = slot.cy + L.COUNT_RECT.dy;
  let cx = 4;
  for (const ch of '33') {
    const glifo = L.DIGIT_TEMPLATES[ch];
    for (let y = 0; y < glifo.length; y++) for (let x = 0; x < glifo[y].length; x++) if (glifo[y][x] === '#') px(ox + cx + x, oy + 3 + y, 245, 245, 245);
    cx += glifo[0].length + 2;
  }
  medir('SINTETICO', bmp, W, H, 'Exalted Orb');
}

// --- amostra real de texto grande ---
{
  const meta = JSON.parse(fs.readFileSync('D:\\DEV\\Artifacts\\amostras-bau\\1080-currency_text_large.meta.json', 'utf8'));
  const bmp = fs.readFileSync('D:\\DEV\\Artifacts\\amostras-bau\\1080-currency_text_large.bgra');
  medir('REAL-TEXTO-GRANDE', bmp, meta.width, meta.height, 'Perfect Regal Orb');
  medir('REAL-TEXTO-GRANDE', bmp, meta.width, meta.height, 'Orb of Transmutation');
}
console.log('DIAG5-FIM');
