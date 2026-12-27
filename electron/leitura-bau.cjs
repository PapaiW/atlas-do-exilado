// Leitura em massa da aba de moedas do bau (PoE 2) por foto da tela
// (0.44.0, decisao do Weslley — diretriz 16): uma tecla fotografa a
// tela do jogo e le as quantidades de todas as moedas de uma vez,
// no modelo da leitura F7 do programa de referencia.
//
// Metodo (o que ja e certo, nao reinventado): o nucleo de leitura e
// o mesmo que ja funciona no programa de referencia — captura da
// tela via desktopCapturer do Electron, deteccao automatica da
// grade da aba de moedas pelos pixels azul-marinho do interior dos
// slots (funciona em qualquer resolucao/escala de UI) e
// reconhecimento dos digitos da contagem por casamento de modelos
// (template matching) sobre os pixels, em JS puro. O OCR generico
// do Windows nao lia esses numeros pequenos de forma confiavel —
// foi por isso que o programa de referencia trocou para modelos.
//
// Privacidade: a captura vive SOMENTE em memoria. Nada e gravado
// em disco, nada sai da maquina; depois de extrair os numeros, o
// buffer da captura e descartado. Persistem apenas os numeros e o
// diagnostico em texto (nota por digito).
//
// Diferenca de fluxo para o Atlas: NADA e salvo direto. A leitura
// volta para a janela principal, que abre a REVISAO na aba Bau:
// quantidade lida e editavel, leitura incerta marcada para
// conferir, moeda nao lida vira PENDENCIA com campo para digitar
// manualmente. So a confirmacao do usuario grava na mesa da liga.
//
// Fora do Electron (testes em node puro), as funcoes de pixels sao
// importaveis: o electron so e requerido dentro da captura.
const path = require('path');
const fs = require('fs');

const REF_H = 1080;
// Celula (interior azul) de cada slot na referencia: 52x52 px.
const CELL = 52;
// Regiao da contagem dentro da celula (referencia): digitos brancos
// no canto superior esquerdo.
const COUNT_RECT = { dx: 2, dy: 1, w: 34, h: 19 };
// Aceitacao de um digito: nota alta aceita direto; nota um pouco
// menor so aceita se vencer o segundo colocado por margem clara.
// Empate apertado sem nota alta = ambiguo, slot "nao lido" em vez
// de chute — o app nunca inventa quantidade.
const DIGIT_MIN_SCORE = 0.5;
const DIGIT_MARGIN_SCORE = 0.43;
const DIGIT_MARGIN = 0.07;
const DIGIT_AMBIGUOUS_MARGIN = 0.012;
const DIGIT_AMBIGUOUS_CEILING = 0.6;
// Nota minima de TODOS os digitos para a leitura do slot ser
// considerada limpa ("lida"); abaixo disso, mesmo com valor, ela
// entra na revisao como "incerta — confira".
const NOTA_LIMPA = 0.6;
const TEMPLATE_SCALE_VARIANTS = [0.96, 1, 1.04];
// Freio contra leitura enganosa fora da aba de moedas (0.44.1):
// numa grade uniforme (aba comum do bau, com os slots encostados
// uns nos outros), a deteccao da grade ate casa — os interiores
// sao do mesmo azul. O que separa a aba de moedas e a MOLDURA:
// nela, as faixas logo fora de cada celula sao o acabamento do
// painel (nao o azul dos slots); na grade uniforme, essas faixas
// caem dentro das celulas vizinhas (azul). Medido em telas
// sinteticas: aba de moedas 0,00-0,01; grades uniformes de varios
// passos 0,73-0,82. Acima de MOLDURA_MAX, a leitura e recusada
// com o erro honesto de "aba nao encontrada".
const MOLDURA_MAX = 0.40;

// Glifos de referencia dos digitos da contagem (fonte do jogo em
// 1920x1080; '#' = traco branco). Tamanhos nativos variam por
// digito, como na fonte proporcional do jogo.
const DIGIT_TEMPLATES = {
  '0': ['...##..', '.#####.', '##...##', '##...##', '#.....#', '#.....#', '##....#', '##...##', '##...##', '.#####.'],
  '1': ['###', '.##', '.##', '.##', '.##', '.##', '.##', '.##', '.##'],
  '2': ['.##...', '#####.', '#..##.', '...##.', '...##.', '...#..', '..##..', '.##...', '##....', '######'],
  '3': ['.##..', '#####', '#..##', '...##', '..##.', '..###', '...##', '...##', '...##', '...##', '####.'],
  '4': ['....#..', '...##..', '..###..', '..###..', '.#.##..', '.#.##..', '#..##..', '#######', '######.', '...##..', '...##..'],
  '5': ['#####', '#....', '#....', '####.', '..###', '...##', '...##', '...##', '...##', '####.'],
  '6': ['...###.', '.###.##', '.##....', '##.....', '##.###.', '###.###', '##...##', '##...##', '##...##', '.##..#.', '.#####.'],
  '7': ['#####', '...##', '...##', '...#.', '..##.', '..#..', '.##..', '.#...', '##...', '##...'],
  '8': ['..###..', '.##.##.', '##...#.', '##..##.', '.####..', '..###..', '.#.###.', '##..###', '#....##', '##..##.', '.#####.'],
  '9': ['...#...', '.#####.', '##..##.', '##...##', '##...##', '##...##', '#######', '..##.##', '....##.', '....##.', '#####..', '.###...'],
};

// Mapa de slots da aba de moedas: cx,cy = canto superior esquerdo
// do interior (azul) da celula em 1920x1080. 37 slots dedicados; os
// coringa do rodape ficam de fora (identidade nao fixa). Medido em
// print real da tela do jogo (mascara dos pixels azuis) e conferido
// pelos icones e pelo catalogo publico de moedas do PoE 2.
// "Hinekora's Lock" tem slot na grade, mas NAO esta no catalogo de
// 36 moedas do Atlas: ele participa da deteccao da grade e nao
// entra no resultado.
const SLOTS = [
  // Bloco esquerdo: 5 familias x 3 tiers (base / Maior / Perfeito)
  { name: 'Orb of Transmutation', cx: 37, cy: 154 },
  { name: 'Greater Orb of Transmutation', cx: 98, cy: 154 },
  { name: 'Perfect Orb of Transmutation', cx: 160, cy: 154 },
  { name: 'Orb of Augmentation', cx: 37, cy: 221 },
  { name: 'Greater Orb of Augmentation', cx: 98, cy: 221 },
  { name: 'Perfect Orb of Augmentation', cx: 160, cy: 221 },
  { name: 'Regal Orb', cx: 37, cy: 289 },
  { name: 'Greater Regal Orb', cx: 98, cy: 289 },
  { name: 'Perfect Regal Orb', cx: 160, cy: 289 },
  { name: 'Exalted Orb', cx: 37, cy: 356 },
  { name: 'Greater Exalted Orb', cx: 98, cy: 356 },
  { name: 'Perfect Exalted Orb', cx: 160, cy: 356 },
  { name: 'Chaos Orb', cx: 37, cy: 424 },
  { name: 'Greater Chaos Orb', cx: 98, cy: 424 },
  { name: 'Perfect Chaos Orb', cx: 160, cy: 424 },
  // Bloco central (orbes raros). B55 (auditoria 2, 0.45.0): as
  // posicoes de Chance, Fracturing, Mirror e Hinekora estavam
  // trocadas entre si — a Chance real era lida como Fracturing.
  // Corrigido pelo mapa INDEPENDENTE de 1440 do LazyPoe2
  // (src/wealth/currency-layout.json), convertido para a
  // referencia 1080: Chance (270,90)->(240,221); Fracturing
  // (360,90)->(307,221); Mirror (315,180)->(273,289); Hinekora
  // (405,180)->(341,289). As outras 33 posicoes conferem com o
  // mesmo mapa (distancia <= 4px).
  { name: 'Orb of Alchemy', cx: 240, cy: 154 },
  { name: 'Vaal Orb', cx: 307, cy: 154 },
  { name: 'Orb of Annulment', cx: 375, cy: 154 },
  { name: 'Orb of Chance', cx: 240, cy: 221 },
  { name: 'Fracturing Orb', cx: 307, cy: 221 },
  { name: 'Divine Orb', cx: 375, cy: 221 },
  { name: 'Mirror of Kalandra', cx: 273, cy: 289 },
  { name: "Hinekora's Lock", cx: 341, cy: 289 },
  // Joalheiro (tiers) + Artifice
  { name: "Lesser Jeweller's Orb", cx: 456, cy: 154 },
  { name: "Greater Jeweller's Orb", cx: 516, cy: 154 },
  { name: "Perfect Jeweller's Orb", cx: 576, cy: 154 },
  { name: "Artificer's Orb", cx: 577, cy: 221 },
  // Qualidade / pergaminho
  { name: "Arcanist's Etcher", cx: 442, cy: 309 },
  { name: "Armourer's Scrap", cx: 510, cy: 309 },
  { name: "Blacksmith's Whetstone", cx: 577, cy: 309 },
  { name: "Glassblower's Bauble", cx: 510, cy: 377 },
  { name: "Gemcutter's Prism", cx: 577, cy: 377 },
  { name: 'Scroll of Wisdom', cx: 577, cy: 464 },
  // Lascas (linha inferior central)
  { name: 'Transmutation Shard', cx: 206, cy: 552 },
  { name: 'Regal Shard', cx: 273, cy: 552 },
  { name: 'Chance Shard', cx: 341, cy: 552 },
  { name: "Artificer's Shard", cx: 408, cy: 552 },
];

// Pixel do interior azul-marinho dos slots (bitmap BGRA): azul
// presente mas escuro, bem acima do vermelho/verde. Medido no
// print real: interior ~RGB(5,5,30); fundo do painel e arte nao
// casam.
function isSlotBlue(b, g, r) {
  return b >= 20 && b <= 45 && b - r >= 14 && b - g >= 12 && r <= 20 && g <= 20;
}

// Detecta escala + deslocamento da grade de referencia na captura.
// bmp: Buffer/Uint8Array BGRA de width x height. Busca grossa +
// refino maximizando a fracao media de pixels azuis dentro das 37
// celulas, usando imagem integral da mascara azul (so na regiao
// esquerda, onde a stash fica). Retorna { scale, ox, oy, score,
// detected }: um ponto da referencia (rx,ry) cai em
// (rx*scale+ox, ry*scale+oy) na captura. Sem deteccao confiavel
// (score < 0.10; no print real ~0.32), detected = false.
function detectPanel(bmp, width, height) {
  const base = height / REF_H;
  const fallback = { scale: base, ox: 0, oy: 0, score: 0, detected: false };
  if (!bmp || width < 320 || height < 320) return fallback;

  const regionW = Math.min(width, Math.ceil(760 * base * 1.35) + 280);
  const regionH = Math.min(height, Math.ceil(700 * base * 1.35) + 240);

  const stride = regionW + 1;
  const sat = new Int32Array(stride * (regionH + 1));
  for (let y = 0; y < regionH; y++) {
    let rowSum = 0;
    const srcBase = y * width * 4;
    const satBase = (y + 1) * stride;
    const satPrev = y * stride;
    for (let x = 0; x < regionW; x++) {
      const i = srcBase + x * 4;
      if (isSlotBlue(bmp[i], bmp[i + 1], bmp[i + 2])) rowSum++;
      sat[satBase + x + 1] = sat[satPrev + x + 1] + rowSum;
    }
  }
  const rectBlue = (x0, y0, x1, y1) => {
    x0 = Math.max(0, x0); y0 = Math.max(0, y0);
    x1 = Math.min(regionW, x1); y1 = Math.min(regionH, y1);
    if (x1 <= x0 || y1 <= y0) return 0;
    return sat[y1 * stride + x1] - sat[y0 * stride + x1]
      - sat[y1 * stride + x0] + sat[y0 * stride + x0];
  };
  const score = (scale, ox, oy) => {
    let total = 0;
    for (const slot of SLOTS) {
      const x0 = Math.round(slot.cx * scale + ox);
      const y0 = Math.round(slot.cy * scale + oy);
      const x1 = Math.round((slot.cx + CELL) * scale + ox);
      const y1 = Math.round((slot.cy + CELL) * scale + oy);
      const area = (x1 - x0) * (y1 - y0);
      if (area > 0) total += rectBlue(x0, y0, x1, y1) / area;
    }
    return total / SLOTS.length;
  };

  let best = { score: -1, scale: base, ox: 0, oy: 0 };
  // Busca grossa: escala de UI de 0.80x a 1.30x da escala pela
  // altura, deslocamento de janela de -30..160px (x) e -60..160px
  // (y) em pixels de referencia.
  for (let f = 0.80; f <= 1.301; f += 0.02) {
    const scale = base * f;
    for (let rx = -30; rx <= 160; rx += 10) {
      const ox = Math.round(rx * scale);
      for (let ry = -60; ry <= 160; ry += 10) {
        const oy = Math.round(ry * scale);
        const s = score(scale, ox, oy);
        if (s > best.score) best = { score: s, scale, ox, oy };
      }
    }
  }
  // Refino em duas passadas ao redor do melhor ponto.
  for (const [stepScale, stepOffset] of [[0.005, 3], [0.001, 1]]) {
    const center = { ...best };
    for (let ds = -2; ds <= 2; ds++) {
      const scale = center.scale + ds * stepScale * base;
      for (let dox = -2; dox <= 2; dox++) {
        for (let doy = -2; doy <= 2; doy++) {
          const ox = center.ox + dox * stepOffset;
          const oy = center.oy + doy * stepOffset;
          const s = score(scale, ox, oy);
          if (s > best.score) best = { score: s, scale, ox, oy };
        }
      }
    }
  }

  if (best.score < 0.10) return { ...fallback, score: best.score };
  // B57 (auditoria 2, 0.45.0): a nota media sozinha aceitava um
  // fundo com CINCO quadrados azuis isolados (nota 0,142) e a
  // leitura devolvia 37 slots 'vazios'. A grade de verdade tem
  // slots azuis DISTRIBUIDOS: exige fracao minima em cada regiao
  // da aba (esquerda/centro/direita/rodapé) e um minimo de slots
  // individualmente fortes. Sem isso, nao ha deteccao — a
  // captura e recusada com o erro honesto de aba nao encontrada.
  const fracoes = SLOTS.map((slot) => {
    const x0 = Math.round(slot.cx * best.scale + best.ox);
    const y0 = Math.round(slot.cy * best.scale + best.oy);
    const x1 = Math.round((slot.cx + CELL) * best.scale + best.ox);
    const y1 = Math.round((slot.cy + CELL) * best.scale + best.oy);
    const area = (x1 - x0) * (y1 - y0);
    return area > 0 ? rectBlue(x0, y0, x1, y1) / area : 0;
  });
  const regioes = { esquerda: [], centro: [], direita: [], rodape: [] };
  SLOTS.forEach((slot, i) => {
    if (slot.cy >= 500) regioes.rodape.push(fracoes[i]);
    else if (slot.cx < 200) regioes.esquerda.push(fracoes[i]);
    else if (slot.cx < 440) regioes.centro.push(fracoes[i]);
    else regioes.direita.push(fracoes[i]);
  });
  const media = (arr) => (arr.length ? arr.reduce((s, v) => s + v, 0) / arr.length : 0);
  const mediasRegioes = { esquerda: media(regioes.esquerda), centro: media(regioes.centro), direita: media(regioes.direita), rodape: media(regioes.rodape) };
  const slotsFortes = fracoes.filter((f) => f >= 0.45).length;
  // Calibracao medida nas amostras publicas (0.45.0): nas abas
  // reais as medias regionais ficam entre 0,19 e 0,40 (o icone
  // cobre boa parte da celula; quem casa com isSlotBlue e a
  // MOLDURA do slot). No controle negativo do auditor (cinco
  // quadrados isolados no bloco esquerdo), centro/direita/
  // rodape ficam em 0 — e a distribuicao que separa os casos.
  const distribuida = mediasRegioes.esquerda >= 0.10 && mediasRegioes.centro >= 0.10 && mediasRegioes.direita >= 0.10 && mediasRegioes.rodape >= 0.10;
  const fracoesRed = fracoes.map((f) => Math.round(f * 100) / 100);
  if (!distribuida) {
    return { ...fallback, score: best.score, detected: false, motivoRecusa: 'grade sem ancoras distribuidas', regioes: mediasRegioes, slotsFortes, fracoes: fracoesRed, melhor: { scale: best.scale, ox: best.ox, oy: best.oy } };
  }
  return { ...best, detected: true, regioes: mediasRegioes, slotsFortes, fracoes: fracoesRed };
}

// Transformacao final referencia -> captura (sem ajuste fino: o
// Atlas nao tem calibracao manual; vale so a deteccao automatica).
function slotTransform(detection) {
  return { scale: detection.scale, ox: detection.ox, oy: detection.oy };
}

// Fracao de pixels "azul de slot" nas faixas de MOLDURA logo fora
// das 37 celulas de referencia (4 faixas por celula, ~4px de
// referencia de largura), ja com a transformacao aplicada. Na aba
// de moedas essas faixas sao o acabamento entre os slots (fracao
// perto de 0); numa grade uniforme elas caem dentro das celulas
// vizinhas (fracao alta). Ver MOLDURA_MAX.
function fracaoAzulMoldura(bmp, width, height, transform) {
  let azul = 0;
  let total = 0;
  const conta = (x0, y0, x1, y1) => {
    x0 = Math.max(0, x0); y0 = Math.max(0, y0);
    x1 = Math.min(width, x1); y1 = Math.min(height, y1);
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = (y * width + x) * 4;
        total++;
        if (isSlotBlue(bmp[i], bmp[i + 1], bmp[i + 2])) azul++;
      }
    }
  };
  const m = Math.max(2, Math.round(4 * transform.scale));
  for (const slot of SLOTS) {
    const x0 = Math.round(slot.cx * transform.scale + transform.ox);
    const y0 = Math.round(slot.cy * transform.scale + transform.oy);
    const x1 = Math.round((slot.cx + CELL) * transform.scale + transform.ox);
    const y1 = Math.round((slot.cy + CELL) * transform.scale + transform.oy);
    conta(x0 - m, y0, x0, y1);
    conta(x1, y0, x1 + m, y1);
    conta(x0, y0 - m, x1, y0);
    conta(x0, y1, x1, y1 + m);
  }
  return total ? azul / total : 0;
}

// Fracao de pixels claros e dessaturados (os digitos brancos) num
// retangulo do bitmap BGRA.
function brightPixelRatio(bmp, width, rect) {
  let bright = 0;
  let total = 0;
  const x1 = Math.min(width, rect.x + rect.width);
  for (let y = Math.max(0, rect.y); y < rect.y + rect.height; y++) {
    for (let x = Math.max(0, rect.x); x < x1; x++) {
      const i = (y * width + x) * 4;
      const b = bmp[i], g = bmp[i + 1], r = bmp[i + 2];
      const max = Math.max(r, g, b);
      if (max > 150 && max - Math.min(r, g, b) <= 60) bright++;
      total++;
    }
  }
  return total ? bright / total : 0;
}

// --- Reconhecimento de digitos por casamento de modelos ---

// Reescala um glifo para a escala detectada com media de area e
// pre-calcula o anel ao redor do traco.
function scaleTemplate(rows, scale) {
  const srcH = rows.length;
  const srcW = rows[0].length;
  const w = Math.max(2, Math.round(srcW * scale));
  const h = Math.max(3, Math.round(srcH * scale));
  const ink = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const sy0 = (y * srcH) / h;
    const sy1 = ((y + 1) * srcH) / h;
    for (let x = 0; x < w; x++) {
      const sx0 = (x * srcW) / w;
      const sx1 = ((x + 1) * srcW) / w;
      let sum = 0;
      for (let yy = Math.floor(sy0); yy < Math.min(srcH, Math.ceil(sy1)); yy++) {
        for (let xx = Math.floor(sx0); xx < Math.min(srcW, Math.ceil(sx1)); xx++) {
          const ox = Math.min(sx1, xx + 1) - Math.max(sx0, xx);
          const oy = Math.min(sy1, yy + 1) - Math.max(sy0, yy);
          if (ox > 0 && oy > 0 && rows[yy][xx] === '#') sum += ox * oy;
        }
      }
      ink[y * w + x] = sum / ((sx1 - sx0) * (sy1 - sy0));
    }
  }
  // Borrao leve no modelo: a captura ao vivo espalha o traco por
  // ~1px; casar com o glifo levemente borrado tolera isso sem
  // afrouxar o limiar para a arte do icone.
  const blurred = new Float32Array(w * h);
  const blurCenter = scale >= 0.9 ? 0.82 : 1;
  const blurNeighbor = scale >= 0.9 ? 0.045 : 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = ink[y * w + x] * blurCenter;
      let weight = blurCenter;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < w && ny < h) {
          sum += ink[ny * w + nx] * blurNeighbor;
          weight += blurNeighbor;
        }
      }
      blurred[y * w + x] = sum / weight;
    }
  }
  ink.set(blurred);
  const ring = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (ink[y * w + x] > 0.3) continue;
      for (let dy = -1; dy <= 1 && !ring[y * w + x]; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < w && ny < h && ink[ny * w + nx] > 0.3) {
            ring[y * w + x] = 1;
            break;
          }
        }
      }
    }
  }
  return { w, h, ink, ring };
}

const templateCache = new Map();
function scaledTemplates(scale) {
  const key = Math.round(scale * 200);
  if (!templateCache.has(key)) {
    const all = [];
    for (const variant of TEMPLATE_SCALE_VARIANTS) {
      for (const [digit, rows] of Object.entries(DIGIT_TEMPLATES)) {
        all.push({ digit, ...scaleTemplate(rows, scale * variant) });
      }
    }
    templateCache.set(key, all);
  }
  return templateCache.get(key);
}

// B56 (auditoria 2, 0.45.0): segunda leitura de conferencia com
// um conjunto INDEPENDENTE de modelos — so a variante de escala
// exata (sem as variantes 0,96/1,04 da leitura principal). Se as
// duas leituras divergem, o slot nao pode ser 'lida'.
const templateBaseCache = new Map();
function scaledTemplatesBase(scale) {
  const key = Math.round(scale * 200);
  if (!templateBaseCache.has(key)) {
    const all = [];
    for (const [digit, rows] of Object.entries(DIGIT_TEMPLATES)) {
      all.push({ digit, ...scaleTemplate(rows, scale) });
    }
    templateBaseCache.set(key, all);
  }
  return templateBaseCache.get(key);
}

// B56b (0.45.0): modelos AMPLIADOS (x1,22 e x1,45) para o
// teste de hipotese de tamanho de texto em readAllSlots.
const templateGrandeCache = new Map();
function scaledTemplatesGrandes(scale, fator) {
  const key = Math.round(scale * 200) + 'x' + fator;
  if (!templateGrandeCache.has(key)) {
    const all = [];
    for (const [digit, rows] of Object.entries(DIGIT_TEMPLATES)) {
      all.push({ digit, ...scaleTemplate(rows, scale * fator) });
    }
    templateGrandeCache.set(key, all);
  }
  return templateGrandeCache.get(key);
}

// Mascara suave da regiao da contagem de um slot, direto do bitmap
// BGRA da captura: pixel claro e dessaturado (o branco do digito)
// tende a 1, o resto tende a 0.
function countMask(bmp, width, height, slot, transform) {
  const { scale, ox, oy } = transform;
  const x0 = Math.round((slot.cx + COUNT_RECT.dx) * scale + ox);
  const y0 = Math.round((slot.cy + COUNT_RECT.dy) * scale + oy);
  const w = Math.max(8, Math.round(COUNT_RECT.w * scale));
  const h = Math.max(6, Math.round(COUNT_RECT.h * scale));
  const values = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const sy = y0 + y;
    if (sy < 0 || sy >= height) continue;
    for (let x = 0; x < w; x++) {
      const sx = x0 + x;
      if (sx < 0 || sx >= width) continue;
      const i = (sy * width + sx) * 4;
      const b = bmp[i];
      const g = bmp[i + 1];
      const r = bmp[i + 2];
      const max = Math.max(r, g, b);
      const spread = max - Math.min(r, g, b);
      const saturationFactor = spread <= 50 ? 1 : Math.max(0, 1 - (spread - 50) / 90);
      values[y * w + x] = saturationFactor * Math.max(0, Math.min(1, (max - 80) / 110));
    }
  }
  // Normalizacao local de brilho: se o pixel mais claro da regiao
  // e um digito apagado, reescala a mascara para o traco voltar a
  // ~1. Teto de ganho e piso de pico evitam amplificar arte fraca
  // de slot vazio ate virar digito falso.
  let peak = 0;
  for (const v of values) if (v > peak) peak = v;
  if (peak >= 0.45 && peak < 0.98) {
    const gain = Math.min(1 / peak, 1.7);
    for (let i = 0; i < values.length; i++) values[i] = Math.min(1, values[i] * gain);
  }
  return { values, w, h };
}

// Pontua um modelo numa posicao da mascara: Dice entre a mascara
// e o glifo numa janela com margem, menos a claridade media do
// anel ao redor do traco (o digito do jogo tem contorno escuro).
function scoreDigit(mask, tpl, ox, oy, padX, padY) {
  let inter = 0;
  let sumMask = 0;
  let sumTpl = 0;
  let ringSum = 0;
  let ringCount = 0;
  for (let y = -padY; y < tpl.h + padY; y++) {
    for (let x = -padX; x < tpl.w + padX; x++) {
      const mx = ox + x;
      const my = oy + y;
      const a = mx >= 0 && my >= 0 && mx < mask.w && my < mask.h
        ? mask.values[my * mask.w + mx] : 0;
      const inside = x >= 0 && y >= 0 && x < tpl.w && y < tpl.h;
      const b = inside ? tpl.ink[y * tpl.w + x] : 0;
      inter += Math.min(a, b);
      sumMask += a;
      sumTpl += b;
      if (inside && tpl.ring[y * tpl.w + x]) {
        ringSum += a;
        ringCount++;
      }
    }
  }
  const dice = sumMask + sumTpl > 0 ? (2 * inter) / (sumMask + sumTpl) : 0;
  return dice - 0.4 * (ringCount ? ringSum / ringCount : 0);
}

// Le a contagem de um slot a partir da mascara: casa os digitos
// em sequencia, da esquerda para a direita, como a fonte do jogo
// imprime. Aceitacao por digito: nota >= DIGIT_MIN_SCORE, ou nota
// um pouco menor vencendo o segundo colocado por margem clara.
// Empate apertado sem nota alta = ambiguo. Guardas evitam valor
// errado (pior que "nao lido"): continuacao fraca nao vira digito
// extra, e sobra com cara de digito depois do ultimo aceito marca
// a leitura incompleta em vez de truncar o numero.
// Retorna { value, text, digits, bestScore, runnerUp, ambiguous,
// incomplete } com value null quando nao ha leitura confiavel.
function classifyCount(mask, scale, opcoes = {}) {
  const templates = opcoes.templates || scaledTemplates(scale);
  const padX = Math.max(1, Math.round(2 * scale));
  const padY = Math.max(1, Math.round(scale));
  const digits = [];
  let bestScore = 0;
  let runnerUp = null;
  // B56 (auditoria 2, 0.45.0): residuos da sequencia. A parada
  // comum por 'break' devolvia o numero TRUNCADO como leitura
  // valida (991 virava 99 com estado 'lida'). Agora o candidato
  // rejeitado logo apos o ultimo digito aceito fica registrado
  // e, havendo residuo com cara de digito nos dois extremos, a
  // leitura e marcada incompleta (valor nulo = pendencia), nunca
  // um numero cortado.
  let rejeitado = null;
  let primeiroX = null;
  let xLo = Math.round(2 * scale);
  let xHi = Math.round(7 * scale);
  const yLo = Math.max(0, Math.round(scale));
  const yHi = Math.round(8 * scale);
  const finish = (extra) => {
    const text = digits.map((d) => d.digit).join('');
    const value = text ? parseInt(text, 10) : null;
    return {
      value: value !== null && value <= 5000 ? value : null,
      text,
      digits,
      bestScore,
      runnerUp,
      ...extra,
    };
  };
  for (let pos = 0; pos < 4; pos++) {
    const perDigit = new Map();
    for (const tpl of templates) {
      let tplBest = -Infinity;
      let tplX = 0;
      for (let oy = yLo; oy <= yHi; oy++) {
        for (let ox = xLo; ox <= xHi; ox++) {
          const s = scoreDigit(mask, tpl, ox, oy, padX, padY);
          if (s > tplBest) { tplBest = s; tplX = ox; }
        }
      }
      const prev = perDigit.get(tpl.digit);
      if (!prev || tplBest > prev.score) {
        perDigit.set(tpl.digit, { digit: tpl.digit, score: tplBest, x: tplX, w: tpl.w });
      }
    }
    const ranked = [...perDigit.values()].sort((a, b) => b.score - a.score);
    const best = ranked[0];
    const second = ranked[1] || { digit: null, score: 0 };
    if (pos === 0) bestScore = best.score;
    const margin = best.score - second.score;
    // Quarto digito (>=1000) e raro e a arte a direita imita um
    // '1': exige nota e margem maiores para nao inventar digito.
    const minScore = pos === 3 ? 0.58 : DIGIT_MIN_SCORE;
    const accepted = best.score >= minScore
      || (pos < 2 && best.score >= DIGIT_MARGIN_SCORE && margin >= DIGIT_MARGIN);
    if (!accepted) {
      runnerUp = { digit: second.digit, score: Math.round(second.score * 100) / 100 };
      rejeitado = { digit: best.digit, score: best.score, margin };
      if (digits.length && digits.length < 3 && best.score >= 0.46 && margin >= 0.05) {
        return finish({ value: null, incomplete: true, nextBest: { digit: best.digit, score: Math.round(best.score * 100) / 100, x: best.x, margin: Math.round(margin * 100) / 100 } });
      }
      break;
    }
    if (margin < DIGIT_AMBIGUOUS_MARGIN && best.score < DIGIT_AMBIGUOUS_CEILING) {
      runnerUp = { digit: second.digit, score: Math.round(second.score * 100) / 100 };
      return finish({ value: null, ambiguous: true });
    }
    if (primeiroX === null) primeiroX = best.x;
    digits.push({ digit: best.digit, score: Math.round(best.score * 100) / 100, margin: Math.round(margin * 100) / 100 });
    xLo = best.x + best.w - Math.max(1, Math.round(scale));
    xHi = best.x + best.w + Math.round(3 * scale);
  }
  // B56: conferencia dos residuos antes de devolver um valor.
  if (digits.length && rejeitado && rejeitado.score >= 0.42) {
    return finish({ value: null, incomplete: true, nextBest: { digit: rejeitado.digit, score: Math.round(rejeitado.score * 100) / 100, margin: Math.round(rejeitado.margin * 100) / 100 } });
  }
  if (digits.length && primeiroX !== null && primeiroX > Math.round(2 * scale) + 1) {
    let tintaEsq = 0;
    for (let y = 0; y < mask.h; y++) {
      for (let x = 0; x < Math.min(primeiroX, mask.w); x++) {
        if (mask.values[y * mask.w + x] > 0.6) tintaEsq++;
      }
    }
    if (tintaEsq >= 6) return finish({ value: null, incomplete: true });
  }
  return finish({});
}

// Le todos os slots da captura e classifica cada um para a
// REVISAO do Atlas:
//  - 'lida': valor lido com todos os digitos em nota limpa;
//  - 'incerta': valor lido, mas algum digito ficou abaixo da nota
//    limpa — aparece pre-preenchido e marcado para conferir;
//  - 'vazia': nenhum digito e nenhuma tinta de numero na regiao
//    (nota melhor <= 0,25) — slot vazio de verdade, quantidade 0;
//  - 'nao-lida': havia numero, mas a leitura nao teve confianca —
//    vira PENDENCIA para digitar manualmente.
function readAllSlots(bmp, width, height, transform) {
  const porNome = {};
  const templatesBase = scaledTemplatesBase(transform.scale);
  const templatesGrandes = scaledTemplatesGrandes(transform.scale, 1.22);
  const templatesGrandes2 = scaledTemplatesGrandes(transform.scale, 1.45);
  for (const slot of SLOTS) {
    const mask = countMask(bmp, width, height, slot, transform);
    const result = classifyCount(mask, transform.scale);
    let estado;
    let conferencia = null;
    let tamanhoDivergente = false;
    if (result.value !== null) {
      const piorNota = Math.min(...result.digits.map((d) => d.score));
      const piorMargem = Math.min(...result.digits.map((d) => d.margin));
      // B56: 'lida' exige nota limpa E margem limpa em todos os
      // digitos E confirmacao da segunda leitura independente.
      // Qualquer divergencia rebaixa para 'incerta' (a revisao
      // mostra o valor para conferir) — nunca mantem um numero
      // duvidoso como confiavel.
      const conf = classifyCount(mask, transform.scale, { templates: templatesBase });
      conferencia = conf.value;
      // B56b: teste de hipotese de TAMANHO — os modelos
      // codificam o tamanho de texto padrao do jogo. Uma
      // terceira leitura, com modelos ampliados (x1,22), tenta
      // ler o mesmo slot como se o texto do jogo estivesse
      // ampliado: se ELA le um valor diferente, o tamanho e
      // ambiguo e a leitura principal nao pode ser 'lida'
      // (medido nas amostras publicas de texto grande: 272 lido
      // como 979 'lida' com os modelos padrao). Se ela nao le
      // nada ou confirma o mesmo valor, nada muda.
      // O veto so vale se a leitura ampliada for ELA MESMA
      // confiante E quase tao forte quanto a principal
      // (medido: no quadro sintetico perfeito a ampliada le
      // outro valor com nota 0,69 contra 0,96 da principal —
      // palpite fraco nao veta; no texto grande real, a
      // ampliada le o valor certo com 0,75 contra 0,78 da
      // principal errada — hipotese rival de verdade).
      const confiante = (c) => c.value === null || c.value === result.value
        || !(c.digits.length > 0 && c.digits.every((d) => d.score >= NOTA_LIMPA && d.margin >= 0.05)
          && c.bestScore >= result.bestScore - 0.12);
      const confG = classifyCount(mask, transform.scale, { templates: templatesGrandes });
      const confG2 = classifyCount(mask, transform.scale, { templates: templatesGrandes2 });
      const tamanhoOk = confiante(confG) && confiante(confG2);
      estado = (piorNota >= NOTA_LIMPA && piorMargem >= 0.05 && conf.value === result.value && tamanhoOk) ? 'lida' : 'incerta';
      if (!tamanhoOk) tamanhoDivergente = true;
    } else if (!result.digits.length && result.bestScore <= 0.25) {
      // B57: zero exige EVIDENCIA POSITIVA de vazio — ausencia de
      // digito nao basta. Medido nas amostras publicas (0.45.0):
      // o slot vazio de verdade e um encaixe ESCURO E UNIFORME
      // (media BGR ~14,18,19, sem arte), enquanto o slot ocupado
      // tem a arte do icone (brilho e textura pela celula toda).
      // Entao: sem tinta de digito na contagem E sem brilho de
      // arte na celula = vazia; com arte mas sem numero legivel =
      // 'nao-lida' (pendencia), nunca zero.
      let tinta = 0;
      for (const v of mask.values) if (v > 0.5) tinta++;
      const fracaoTinta = mask.values.length ? tinta / mask.values.length : 1;
      const brilhoCelula = brightPixelRatio(bmp, width, {
        x: Math.round(slot.cx * transform.scale + transform.ox),
        y: Math.round(slot.cy * transform.scale + transform.oy),
        width: Math.round(CELL * transform.scale),
        height: Math.round(CELL * transform.scale),
      });
      estado = (fracaoTinta < 0.02 && brilhoCelula < 0.02) ? 'vazia' : 'nao-lida';
    } else {
      estado = 'nao-lida';
    }
    porNome[slot.name] = {
      valor: result.value,
      estado,
      texto: result.text || '',
      melhorNota: Math.round(result.bestScore * 100) / 100,
      notas: result.digits.map((d) => d.score),
      ...(conferencia !== null && conferencia !== result.value ? { conferencia } : {}),
      ...(tamanhoDivergente ? { tamanhoDivergente: true } : {}),
      ...(result.ambiguous ? { ambiguo: true } : {}),
      ...(result.incomplete ? { incompleta: true } : {}),
    };
  }
  return porNome;
}

function isMostlyBlack(image) {
  const bmp = image.toBitmap();
  let dark = 0;
  let total = 0;
  for (let i = 0; i < bmp.length; i += 4 * 97) {
    total++;
    if (bmp[i] < 12 && bmp[i + 1] < 12 && bmp[i + 2] < 12) dark++;
  }
  return total > 0 && dark / total > 0.98;
}

let capturando = false;

// Fotografa a tela (monitor sob o cursor) e le a aba de moedas.
// Retorna { ok: true, leitura } ou { ok: false, erro } — erro
// honesto quando a aba de moedas nao esta visivel (grade nao
// detectada) ou a captura veio preta, em vez de numeros zerados.
async function capturarLeituraBau() {
  if (capturando) return { ok: false, erro: 'Já existe uma leitura em andamento — aguarde ela terminar.' };
  capturando = true;
  try {
    const { desktopCapturer, screen } = require('electron');
    const cursor = screen.getCursorScreenPoint();
    const display = screen.getDisplayNearestPoint(cursor);
    const { width, height } = display.size;
    const scaleFactor = display.scaleFactor || 1;
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      // thumbnailSize em pixels fisicos: com escala do Windows
      // >100%, display.size (DIP) capturaria menor que a tela real.
      thumbnailSize: {
        width: Math.round(width * scaleFactor),
        height: Math.round(height * scaleFactor),
      },
    });
    const source = sources.find((s) => String(s.display_id) === String(display.id)) || sources[0];
    if (!source || source.thumbnail.isEmpty()) {
      return { ok: false, erro: 'Não consegui capturar a tela. Se o jogo estiver em tela cheia exclusiva, troque para janela sem borda e tente de novo.' };
    }
    let frame = source.thumbnail;
    if (isMostlyBlack(frame)) {
      return { ok: false, erro: 'A captura da tela veio preta (tela cheia exclusiva costuma causar isso). Use janela sem borda no jogo e tente de novo.' };
    }
    const size = frame.getSize();
    const frameBitmap = frame.toBitmap();

    // 1) Onde a grade da aba de moedas esta nesta captura.
    const detection = detectPanel(frameBitmap, size.width, size.height);
    if (!detection.detected) {
      frame = null;
      return { ok: false, erro: 'Não encontrei a aba de moedas do baú nesta tela. Abra o baú no jogo, na aba de moedas, deixe o jogo na frente e aperte a tecla de novo.' };
    }
    const transform = slotTransform(detection);

    // 1b) Freio da moldura (0.44.1): se as faixas fora das celulas
    // sao azul de slot demais, isto e uma grade uniforme (outra
    // aba do bau), nao a aba de moedas — recusa limpa, sem numeros
    // inventados. A mensagem e a mesma de "grade nao detectada".
    const moldura = fracaoAzulMoldura(frameBitmap, size.width, size.height, transform);
    if (moldura > MOLDURA_MAX) {
      frame = null;
      return {
        ok: false,
        erro: 'Não encontrei a aba de moedas do baú nesta tela. Abra o baú no jogo, na aba de moedas, deixe o jogo na frente e aperte a tecla de novo.',
      };
    }

    // 2) Reconhecimento dos digitos de cada slot, so nos pixels
    // em memoria. Slot ilegivel fica "nao-lida", nunca chute.
    const porNome = readAllSlots(frameBitmap, size.width, size.height, transform);
    frame = null; // descarta a captura; ficam so os numeros e o diagnostico

    // 3) Resultado restrito ao catalogo do Atlas (36 moedas):
    // o slot de Hinekora's Lock participa da deteccao da grade,
    // mas nao esta no catalogo e nao entra no resultado.
    // B61 (auditoria 2, 0.45.0): catalogo ilegivel/incompleto NAO
    // pode virar 'sucesso' com zero linhas — a revisao abriria
    // vazia e a confirmacao descartaria a leitura em silencio.
    let catalogo = [];
    try { catalogo = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'assets', 'moedas-catalogo.json'), 'utf8')); } catch {}
    if (!Array.isArray(catalogo) || catalogo.length < 30 || catalogo.some((m) => !m || typeof m.en !== 'string')) {
      frame = null;
      return { ok: false, erro: 'Não consegui carregar o catálogo de moedas do Atlas — a leitura foi descartada para não gravar nada errado. Feche e abra o Atlas e tente de novo.' };
    }
    const valores = {};
    let lidas = 0, incertas = 0, pendentes = 0, vazias = 0;
    for (const m of catalogo) {
      const r = porNome[m.en];
      if (!r) { valores[m.en] = { valor: null, estado: 'nao-lida', melhorNota: 0, notas: [] }; pendentes++; continue; }
      valores[m.en] = r;
      if (r.estado === 'lida') lidas++;
      else if (r.estado === 'incerta') incertas++;
      else if (r.estado === 'vazia') vazias++;
      else pendentes++;
    }
    return {
      ok: true,
      leitura: {
        quando: Date.now(),
        deteccao: {
          detectada: true,
          nota: Math.round(detection.score * 1000) / 1000,
          escala: Math.round(detection.scale * 1000) / 1000,
          // 0.45.0: ox/oy e as ancoras por regiao entram no
          // diagnostico (a auditoria 2 cobrou: sem ox/oy nao da
          // para isolar deslocamento de grade depois).
          ox: detection.ox,
          oy: detection.oy,
          regioes: detection.regioes || null,
          slotsFortes: detection.slotsFortes ?? null,
          moldura: Math.round(moldura * 1000) / 1000,
        },
        valores,
        lidas, incertas, pendentes, vazias,
      },
    };
  } catch (e) {
    return { ok: false, erro: 'Erro na leitura da tela do baú: ' + ((e && e.message) || e) };
  } finally {
    capturando = false;
  }
}

module.exports = {
  capturarLeituraBau,
  // Exportados para os testes isolados do motor de leitura.
  SLOTS,
  CELL,
  COUNT_RECT,
  DIGIT_TEMPLATES,
  detectPanel,
  slotTransform,
  fracaoAzulMoldura,
  countMask,
  classifyCount,
  readAllSlots,
  isSlotBlue,
  scaledTemplatesBase,
  scaledTemplatesGrandes,
};
