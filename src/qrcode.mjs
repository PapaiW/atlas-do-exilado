// Gerador de QR Code (ISO/IEC 18004): modo byte, nivel de correcao
// M, versoes 1 a 10. Implementacao propria a partir da especificacao
// publica do padrao — sem bibliotecas externas, roda 100% local.
// Devolve a matriz de modulos (1 = escuro, 0 = claro), sem a zona
// de silencio (quem desenha adiciona a margem).

// [ecPorBloco, [[numBlocos, dadosPorBloco], ...]] — nivel M, v1..v10
const ECC_M = [
  [10, [[1, 16]]],
  [16, [[1, 28]]],
  [26, [[1, 44]]],
  [18, [[2, 32]]],
  [24, [[2, 43]]],
  [16, [[4, 27]]],
  [18, [[4, 31]]],
  [22, [[2, 38], [2, 39]]],
  [22, [[3, 36], [2, 37]]],
  [26, [[4, 43], [1, 44]]]
];
const CAPACIDADE_BYTES_M = [14, 26, 42, 62, 84, 106, 122, 152, 180, 213];
const ALINHAMENTO = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const RESTO_BITS = [0, 7, 7, 7, 7, 7, 0, 0, 0, 0];

// ---- Campo de Galois GF(256), polinomio 0x11D ----
const GF_EXP = new Array(512);
const GF_LOG = new Array(256);
(function () {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11D;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();
function gfMul(x, y) {
  return (x && y) ? GF_EXP[GF_LOG[x] + GF_LOG[y]] : 0;
}
function rsDivisor(grau) {
  const res = new Array(grau).fill(0);
  res[grau - 1] = 1;
  let raiz = 1;
  for (let i = 0; i < grau; i++) {
    for (let j = 0; j < res.length; j++) {
      res[j] = gfMul(res[j], raiz);
      if (j + 1 < res.length) res[j] ^= res[j + 1];
    }
    raiz = gfMul(raiz, 0x02);
  }
  return res;
}
function rsResto(dados, divisor) {
  const res = new Array(divisor.length).fill(0);
  for (const b of dados) {
    const fator = b ^ res.shift();
    res.push(0);
    divisor.forEach((coef, i) => { res[i] ^= gfMul(coef, fator); });
  }
  return res;
}

function totalDadosCodewords(versao) {
  return ECC_M[versao - 1][1].reduce((s, [n, dc]) => s + n * dc, 0);
}

function codificarDados(bytes, versao) {
  const capacidadeBits = totalDadosCodewords(versao) * 8;
  const bits = [];
  const push = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
  push(0x4, 4); // modo byte
  push(bytes.length, versao <= 9 ? 8 : 16);
  for (const b of bytes) push(b, 8);
  const terminador = Math.min(4, capacidadeBits - bits.length);
  for (let i = 0; i < terminador; i++) bits.push(0);
  while (bits.length % 8) bits.push(0);
  const pads = [0xEC, 0x11];
  for (let i = 0; bits.length < capacidadeBits; i++) push(pads[i % 2], 8);
  const out = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
    out.push(v);
  }
  return out;
}

function montarCodewords(dataBytes, versao) {
  const [ecLen, grupos] = ECC_M[versao - 1];
  const divisor = rsDivisor(ecLen);
  const blocos = [];
  let k = 0;
  for (const [num, dc] of grupos) {
    for (let i = 0; i < num; i++) {
      const bloco = dataBytes.slice(k, k + dc);
      k += dc;
      blocos.push({ dados: bloco, ecc: rsResto(bloco, divisor) });
    }
  }
  const out = [];
  const maxDc = Math.max(...blocos.map((b) => b.dados.length));
  for (let i = 0; i < maxDc; i++) for (const b of blocos) if (i < b.dados.length) out.push(b.dados[i]);
  for (let i = 0; i < ecLen; i++) for (const b of blocos) out.push(b.ecc[i]);
  return out;
}

function bitsFormato(mascara) {
  const dados = (0b00 << 3) | mascara; // nivel M = 00
  let rem = dados;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ (((rem >>> 9) & 1) * 0x537);
  return ((dados << 10) | rem) ^ 0x5412;
}
function bitsVersao(v) {
  // divisao polinomial de (v << 12) pelo gerador 0x1F25 (grau 12)
  let d = v << 12;
  for (let i = 17; i >= 12; i--) {
    if ((d >>> i) & 1) d ^= 0x1F25 << (i - 12);
  }
  return (v << 12) | d;
}
function bit(x, i) { return ((x >>> i) & 1) === 1; }

function mascaraVale(m, x, y) {
  switch (m) {
    case 0: return (y + x) % 2 === 0;
    case 1: return y % 2 === 0;
    case 2: return x % 3 === 0;
    case 3: return (y + x) % 3 === 0;
    case 4: return (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0;
    case 5: return (x * y) % 2 + (x * y) % 3 === 0;
    case 6: return ((x * y) % 2 + (x * y) % 3) % 2 === 0;
    case 7: return ((x + y) % 2 + (x * y) % 3) % 2 === 0;
  }
  return false;
}

function desenharMatriz(versao, bitsDados, mascara) {
  const size = versao * 4 + 17;
  const mod = Array.from({ length: size }, () => new Array(size).fill(false));
  const func = Array.from({ length: size }, () => new Array(size).fill(false));
  const setF = (x, y, escuro) => {
    if (x >= 0 && x < size && y >= 0 && y < size) { mod[y][x] = !!escuro; func[y][x] = true; }
  };
  // linhas de sincronia
  for (let i = 0; i < size; i++) {
    setF(6, i, i % 2 === 0);
    setF(i, 6, i % 2 === 0);
  }
  // localizadores (finders) + separadores
  const finder = (cx, cy) => {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        setF(cx + dx, cy + dy, dist !== 2 && dist !== 4);
      }
    }
  };
  finder(3, 3);
  finder(size - 4, 3);
  finder(3, size - 4);
  // alinhamento
  const pos = ALINHAMENTO[versao - 1];
  for (let i = 0; i < pos.length; i++) {
    for (let j = 0; j < pos.length; j++) {
      const canto = (i === 0 && j === 0) || (i === 0 && j === pos.length - 1) || (i === pos.length - 1 && j === 0);
      if (canto) continue;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          setF(pos[j] + dx, pos[i] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
        }
      }
    }
  }
  // formato
  const fb = bitsFormato(mascara);
  for (let i = 0; i <= 5; i++) setF(8, i, bit(fb, i));
  setF(8, 7, bit(fb, 6));
  setF(8, 8, bit(fb, 7));
  setF(7, 8, bit(fb, 8));
  for (let i = 9; i < 15; i++) setF(14 - i, 8, bit(fb, i));
  for (let i = 0; i < 8; i++) setF(size - 1 - i, 8, bit(fb, i));
  for (let i = 8; i < 15; i++) setF(8, size - 15 + i, bit(fb, i));
  setF(8, size - 8, true);
  // versao (>= 7)
  if (versao >= 7) {
    const vb = bitsVersao(versao);
    for (let i = 0; i < 18; i++) {
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setF(a, b, bit(vb, i));
      setF(b, a, bit(vb, i));
    }
  }
  // dados, de baixo para cima em zigue-zague, com a mascara aplicada
  let k = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const sobe = ((right + 1) & 2) === 0;
        const y = sobe ? size - 1 - vert : vert;
        if (!func[y][x]) {
          let escuro = k < bitsDados.length && bitsDados[k] === 1;
          k++;
          if (mascaraVale(mascara, x, y)) escuro = !escuro;
          mod[y][x] = escuro;
        }
      }
    }
  }
  return mod;
}

function penalidade(mod) {
  const size = mod.length;
  let pen = 0;
  const linhas = [];
  for (let y = 0; y < size; y++) linhas.push(mod[y]);
  for (let x = 0; x < size; x++) linhas.push(mod.map((l) => l[x]));
  // regra 1: sequencias >= 5
  for (const linha of linhas) {
    let cor = linha[0];
    let run = 1;
    for (let i = 1; i <= size; i++) {
      if (i < size && linha[i] === cor) { run++; continue; }
      if (run >= 5) pen += 3 + (run - 5);
      cor = linha[i];
      run = 1;
    }
  }
  // regra 2: blocos 2x2
  for (let y = 0; y < size - 1; y++) {
    for (let x = 0; x < size - 1; x++) {
      const c = mod[y][x];
      if (mod[y][x + 1] === c && mod[y + 1][x] === c && mod[y + 1][x + 1] === c) pen += 3;
    }
  }
  // regra 3: padrao 1011101 com 4 claros ao lado
  const padrao = [1, 0, 1, 1, 1, 0, 1];
  for (const linha of linhas) {
    for (let i = 0; i + 7 <= size; i++) {
      let igual = true;
      for (let j = 0; j < 7; j++) if ((linha[i + j] ? 1 : 0) !== padrao[j]) { igual = false; break; }
      if (!igual) continue;
      // fora da matriz conta como claro (regra da especificacao)
      let antes = 0;
      for (let a = i - 1; a >= i - 4; a--) { if (a < 0 || !linha[a]) antes++; else break; }
      let depois = 0;
      for (let d = i + 7; d <= i + 10; d++) { if (d >= size || !linha[d]) depois++; else break; }
      if (antes >= 4 || depois >= 4) pen += 40;
    }
  }
  // regra 4: proporcao de escuros
  let escuros = 0;
  for (const l of mod) for (const c of l) if (c) escuros++;
  const total = size * size;
  const k = Math.ceil(Math.abs(escuros * 20 - total * 10) / total) - 1;
  if (k > 0) pen += k * 10;
  return pen;
}

export function gerarMatrizQr(texto) {
  const bytes = Array.from(new TextEncoder().encode(texto));
  let versao = 0;
  for (let v = 1; v <= 10; v++) {
    if (bytes.length <= CAPACIDADE_BYTES_M[v - 1]) { versao = v; break; }
  }
  if (!versao) throw new Error('Texto longo demais para o QR (max. versao 10-M).');
  const dados = codificarDados(bytes, versao);
  const codewords = montarCodewords(dados, versao);
  const bits = [];
  for (const b of codewords) for (let i = 7; i >= 0; i--) bits.push((b >>> i) & 1);
  for (let i = 0; i < RESTO_BITS[versao - 1]; i++) bits.push(0);
  let melhor = null;
  for (let mascara = 0; mascara < 8; mascara++) {
    const m = desenharMatriz(versao, bits, mascara);
    const pen = penalidade(m);
    if (!melhor || pen < melhor.pen) melhor = { pen, matriz: m };
  }
  return melhor.matriz.map((linha) => linha.map((c) => (c ? 1 : 0)));
}
