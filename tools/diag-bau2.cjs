'use strict';
const fs = require('node:fs');
const bmp = fs.readFileSync('D:\\DEV\\Artifacts\\amostras-bau\\1080-currency.bgra');
const W = 1920;
function celula(nome, cx, cy) {
  let soma = [0, 0, 0], n = 0;
  const mapa = [];
  for (let gy = 0; gy < 13; gy++) {
    let linha = '';
    for (let gx = 0; gx < 13; gx++) {
      let b = 0, tot = 0;
      for (let y = cy + gy * 4; y < cy + gy * 4 + 4; y++) for (let x = cx + gx * 4; x < cx + gx * 4 + 4; x++) {
        const i = (y * W + x) * 4; tot++;
        soma[0] += bmp[i]; soma[1] += bmp[i + 1]; soma[2] += bmp[i + 2]; n++;
        if (bmp[i] >= 20 && bmp[i] <= 45 && bmp[i] - bmp[i + 2] >= 14 && bmp[i] - bmp[i + 1] >= 12 && bmp[i + 2] <= 20 && bmp[i + 1] <= 20) b++;
      }
      linha += b >= 12 ? '#' : (b >= 4 ? '+' : '.');
    }
    mapa.push(linha);
  }
  console.log(nome + ' media BGR=' + Math.round(soma[0] / n) + ',' + Math.round(soma[1] / n) + ',' + Math.round(soma[2] / n));
  for (const l of mapa) console.log('  ' + l);
}
celula('Transmutation (37,154)', 37, 154);
celula('Chance novo (240,221)', 240, 221);
celula('Fracturing novo (307,221)', 307, 221);
celula('Mirror novo (273,289)', 273, 289);
celula('Hinekora novo (341,289)', 341, 289);
celula('Scroll (577,464)', 577, 464);
console.log('DIAG2-FIM');
