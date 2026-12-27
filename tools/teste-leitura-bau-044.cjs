// Teste isolado do motor de leitura do Bau (0.44.0): monta uma
// tela sintetica 1920x1080 BGRA com o interior azul-marinho dos
// 37 slots e digitos brancos desenhados dos proprios glifos de
// referencia, roda detectPanel + readAllSlots e confere os
// valores. Rodar: node tools-teste (copia local).
const L = require('../electron/leitura-bau.cjs');

const W = 1920, H = 1080;
const bmp = new Uint8Array(W * H * 4);
// Fundo: cinza bem escuro (nao casa com o azul dos slots).
for (let i = 0; i < W * H; i++) { bmp[i * 4] = 30; bmp[i * 4 + 1] = 30; bmp[i * 4 + 2] = 30; bmp[i * 4 + 3] = 255; }
function px(x, y, r, g, b) { const i = (y * W + x) * 4; bmp[i] = b; bmp[i + 1] = g; bmp[i + 2] = r; bmp[i + 3] = 255; }
// Interior dos slots: RGB(5,5,30) -> BGRA (30,5,5).
for (const s of L.SLOTS) {
  for (let y = s.cy; y < s.cy + L.CELL; y++) for (let x = s.cx; x < s.cx + L.CELL; x++) px(x, y, 5, 5, 30);
}
// Desenha um numero na regiao da contagem do slot (origem da
// mascara = cx+COUNT_RECT.dx, cy+COUNT_RECT.dy; primeiro digito
// em x=4,y=3 da mascara, como a fonte do jogo imprime).
function desenharNumero(slot, texto) {
  const ox = slot.cx + L.COUNT_RECT.dx, oy = slot.cy + L.COUNT_RECT.dy;
  let cx = 4;
  for (const ch of texto) {
    const glifo = L.DIGIT_TEMPLATES[ch];
    for (let y = 0; y < glifo.length; y++) for (let x = 0; x < glifo[y].length; x++) {
      if (glifo[y][x] === '#') px(ox + cx + x, oy + 3 + y, 245, 245, 245);
    }
    cx += glifo[0].length + 2;
  }
}
const slot = (n) => L.SLOTS.find((s) => s.name === n);
desenharNumero(slot('Orb of Transmutation'), '365');
desenharNumero(slot('Exalted Orb'), '33');
desenharNumero(slot('Chaos Orb'), '7');
desenharNumero(slot('Divine Orb'), '2');
desenharNumero(slot('Scroll of Wisdom'), '1024');
desenharNumero(slot('Greater Regal Orb'), '58');
// Lixo no slot do Vaal: metade de cima de um '8' solta.
{
  const s = slot('Vaal Orb'); const g = L.DIGIT_TEMPLATES['8'];
  for (let y = 0; y < 4; y++) for (let x = 0; x < g[y].length; x++) if (g[y][x] === '#') px(s.cx + 6 + x, s.cy + 4 + y, 245, 245, 245);
}

const det = L.detectPanel(bmp, W, H);
console.log('deteccao:', JSON.stringify(det));
const tr = L.slotTransform(det);
const r = L.readAllSlots(bmp, W, H, tr);
const esperado = {
  'Orb of Transmutation': [365, 'lida'],
  'Exalted Orb': [33, 'lida'],
  'Chaos Orb': [7, 'lida'],
  'Divine Orb': [2, 'lida'],
  'Scroll of Wisdom': [1024, null],
  'Greater Regal Orb': [58, 'lida'],
  'Regal Orb': [null, 'vazia'],
  'Mirror of Kalandra': [null, 'vazia'],
};
let falhas = 0;
for (const [nome, [valor, estado]] of Object.entries(esperado)) {
  const got = r[nome];
  const okV = got && got.valor === valor;
  const okE = !estado || (got && got.estado === estado);
  if (!okV || !okE) { falhas++; console.log('FALHA', nome, 'esperado', valor, estado, 'veio', JSON.stringify(got)); }
  else console.log('OK   ', nome, '=', JSON.stringify(got));
}
console.log('Vaal Orb (lixo):', JSON.stringify(r['Vaal Orb']));
console.log(falhas ? 'RESULTADO: ' + falhas + ' FALHAS' : 'RESULTADO: TUDO OK');
process.exit(falhas ? 1 : 0);
