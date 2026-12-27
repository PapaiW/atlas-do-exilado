// Teste sintetico da 0.44.1 — duas frentes:
// A) Motor de leitura (electron/leitura-bau.cjs): a aba de moedas
//    e aceita (fracao de moldura baixa) e grades uniformes (abas
//    comuns do bau) sao recusadas pelo freio da moldura.
// B) Semantica da revisao ACUMULADA (funcoes puras extraidas de
//    src/main.mjs): duas leituras parciais em sequencia sobre a
//    mesma revisao aberta resultam no acumulado das duas, e o
//    confirmar nao zera o que nenhuma das duas cobriu.
const fs = require('fs');
const path = require('path');
const L = require(path.join(__dirname, '..', 'electron', 'leitura-bau.cjs'));

let falhas = 0;
function ok(cond, nome) {
  console.log((cond ? 'ok   ' : 'FALHA') + ' | ' + nome);
  if (!cond) falhas++;
}

// ---------- A) motor ----------
function novoBmp(W, H, r, g, b) {
  const bmp = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) { bmp[i * 4] = b; bmp[i * 4 + 1] = g; bmp[i * 4 + 2] = r; bmp[i * 4 + 3] = 255; }
  return bmp;
}
function encheCelula(bmp, W, x0, y0, w, h) {
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
    const i = (y * W + x) * 4; bmp[i] = 30; bmp[i + 1] = 5; bmp[i + 2] = 5; bmp[i + 3] = 255;
  }
}
function bmpMoedas(W, H, escala) {
  const bmp = novoBmp(W, H, 30, 30, 30);
  for (const s of L.SLOTS) encheCelula(bmp, W, Math.round(s.cx * escala), Math.round(s.cy * escala), Math.round(L.CELL * escala), Math.round(L.CELL * escala));
  return bmp;
}
function bmpGrade(W, H, ox, oy, passo, interior) {
  const bmp = novoBmp(W, H, 30, 30, 30);
  for (let r = 0; r < 12; r++) for (let c = 0; c < 12; c++) encheCelula(bmp, W, ox + c * passo, oy + r * passo, interior, interior);
  return bmp;
}
function molduraDe(bmp, W, H) {
  const det = L.detectPanel(bmp, W, H);
  if (!det.detected) return { det, mold: null };
  return { det, mold: L.fracaoAzulMoldura(bmp, W, H, L.slotTransform(det)) };
}
{
  const a = molduraDe(bmpMoedas(1920, 1080, 1), 1920, 1080);
  ok(a.det.detected && a.mold <= 0.40, 'A1 aba de moedas 1920x1080 aceita (moldura ' + (a.mold || 0).toFixed(3) + ')');
  const a2 = molduraDe(bmpMoedas(2560, 1440, 4 / 3), 2560, 1440);
  ok(a2.det.detected && a2.mold <= 0.40, 'A2 aba de moedas 2560x1440 aceita (moldura ' + (a2.mold || 0).toFixed(3) + ')');
  const b = molduraDe(bmpGrade(1920, 1080, 30, 140, 56, 52), 1920, 1080);
  ok(b.mold > 0.40, 'A3 grade uniforme passo 56 recusada (moldura ' + (b.mold || 0).toFixed(3) + ')');
  const c = molduraDe(bmpGrade(1920, 1080, 37, 154, 53, 49), 1920, 1080);
  ok(c.mold > 0.40, 'A4 grade uniforme passo 53 recusada (moldura ' + (c.mold || 0).toFixed(3) + ')');
  const d = molduraDe(bmpGrade(1920, 1080, 25, 130, 63, 58), 1920, 1080);
  ok(d.mold > 0.40, 'A5 grade uniforme passo 63 recusada (moldura ' + (d.mold || 0).toFixed(3) + ')');
  const e = L.detectPanel(novoBmp(1920, 1080, 12, 12, 12), 1920, 1080);
  ok(!e.detected, 'A6 tela escura sem grade: nao detecta');
}

// ---------- B) semantica acumulada ----------
const fonte = fs.readFileSync(path.join(__dirname, '..', 'src', 'main.mjs'), 'utf8');
const i0 = fonte.indexOf('// >>> FUNCOES PURAS DA REVISAO DO BAU');
const i1 = fonte.indexOf('// <<< FUNCOES PURAS DA REVISAO DO BAU <<<');
ok(i0 >= 0 && i1 > i0, 'B0 marcadores das funcoes puras encontrados em src/main.mjs');
const trecho = fonte.slice(i0, fonte.indexOf('\n', i1));
const F = new Function(trecho + '\nreturn { fundirLeituraBau, entradaAposDigitar, aplicarRevisaoNaMesa, contarEstadosBau, digitadoBauValido };')();

const ent = (estado, valor) => ({ valor: valor == null ? null : valor, estado, texto: '', melhorNota: 0, notas: [] });
const leitura1 = { quando: 't1', deteccao: { nota: 0.9 }, valores: {
  'Chaos Orb': ent('lida', 20), 'Exalted Orb': ent('vazia'), 'Regal Orb': ent('nao-lida'), 'Divine Orb': ent('nao-lida'), 'Vaal Orb': ent('nao-lida') } };
const leitura2 = { quando: 't2', deteccao: { nota: 0.9 }, valores: {
  'Chaos Orb': ent('nao-lida'), 'Exalted Orb': ent('lida', 3), 'Regal Orb': ent('lida', 8), 'Divine Orb': ent('nao-lida'), 'Vaal Orb': ent('vazia') } };

// B1: primeira leitura cria a revisao
let rev = F.fundirLeituraBau(null, leitura1);
ok(rev.leituras === 1 && rev.valores['Chaos Orb'].valor === 20 && rev.valores['Chaos Orb'].desta === true, 'B1 leitura 1: Chaos 20 coberto');
ok(rev.valores['Exalted Orb'].estado === 'vazia' && rev.valores['Exalted Orb'].desta === true, 'B1 leitura 1: Exalted vazia coberta');

// B2: ele digita Regal = 9 na revisao aberta (colheita)
rev.valores['Regal Orb'] = F.entradaAposDigitar(rev.valores['Regal Orb'], '9');
ok(rev.valores['Regal Orb'].estado === 'manual' && rev.valores['Regal Orb'].valor === 9, 'B2 digitacao vira entrada manual (Regal 9)');
// B2b: digitar o mesmo numero de uma entrada lida nao muda a procedencia
const mesma = F.entradaAposDigitar(rev.valores['Chaos Orb'], '20');
ok(mesma === rev.valores['Chaos Orb'], 'B2b mesmo numero preserva a entrada lida');
// B2c: limpar o campo de uma entrada lida = sem valor para aplicar
const limpa = F.entradaAposDigitar(rev.valores['Chaos Orb'], '');
ok(limpa.estado === 'nao-lida' && limpa.valor === null, 'B2c campo limpo vira nao-lida (mantem a mesa)');

// B3: segunda leitura FUNDE na mesma revisao
// MUDANCA DE COMPORTAMENTO (auditoria 2, missao de correcao —
// B59): ate a 0.44.1 a leitura nova SOBRESCREVIA a correcao
// manual dele (aqui, Regal digitado 9 virava 8). A regra nova,
// definida pela missao: correcao manual NUNCA e sobrescrita por
// leitura; a leitura divergente fica em leituraNova para ele
// decidir. As assercoes B3/B4 abaixo refletem a regra nova.
rev = F.fundirLeituraBau(rev, leitura2);
ok(rev.leituras === 2, 'B3 revisao soma 2 leituras');
ok(rev.valores['Chaos Orb'].valor === 20 && rev.valores['Chaos Orb'].desta === false, 'B3 Chaos mantem 20 da leitura 1, fora desta leitura');
ok(rev.valores['Exalted Orb'].valor === 3 && rev.valores['Exalted Orb'].desta === true, 'B3 Exalted atualizado para 3 pela leitura 2');
ok(rev.valores['Regal Orb'].valor === 9 && rev.valores['Regal Orb'].estado === 'manual'
  && rev.valores['Regal Orb'].leituraNova && rev.valores['Regal Orb'].leituraNova.valor === 8,
  'B3 (regra nova) Regal digitado 9 PRESERVADO; leitura 2 (8) fica em leituraNova');
ok(rev.valores['Vaal Orb'].estado === 'vazia' && rev.valores['Vaal Orb'].desta === true, 'B3 Vaal vazia vista pela leitura 2');
ok(rev.valores['Divine Orb'].estado === 'nao-lida', 'B3 Divine nunca coberta segue nao-lida');
// B3b (regra nova): leitura que CONCORDA com o digitado assume a
// procedencia da leitura (manual 20 + leitura 20 = entrada lida)
{
  const r2 = F.fundirLeituraBau(null, leitura1);
  r2.valores['Chaos Orb'] = F.entradaAposDigitar(ent('nao-lida'), '20');
  const r3 = F.fundirLeituraBau(r2, leitura1);
  ok(r3.valores['Chaos Orb'].estado === 'lida' && r3.valores['Chaos Orb'].valor === 20 && !r3.valores['Chaos Orb'].leituraNova,
    'B3b leitura concordante assume a procedencia (manual vira lida)');
}
// B3c (B67): quantidade invalida NAO vira zero — a entrada fica
{
  const antes = ent('lida', 20);
  ok(F.entradaAposDigitar(antes, '-1') === antes, 'B3c negativo nao vira zero (mantem a entrada)');
  ok(F.entradaAposDigitar(antes, '2.5') === antes, 'B3c fracao nao e truncada (mantem a entrada)');
  ok(F.entradaAposDigitar(antes, 'abc') === antes, 'B3c texto nao vira zero (mantem a entrada)');
  ok(F.digitadoBauValido('') === true && F.digitadoBauValido('0') === true && F.digitadoBauValido('123') === true
    && F.digitadoBauValido('-1') === false && F.digitadoBauValido('1.5') === false && F.digitadoBauValido('x') === false,
    'B3c digitadoBauValido aceita vazio/inteiro e recusa o resto');
}

// B4: confirmar o acumulado nao zera o que nenhuma leitura cobriu
const mesa = { 'Chaos Orb': 10, 'Exalted Orb': 5, 'Regal Orb': 7, 'Divine Orb': 2, 'Vaal Orb': 4 };
const finais = {};
for (const en of Object.keys(rev.valores)) {
  const e = rev.valores[en];
  finais[en] = e.estado === 'nao-lida' ? null : e.estado === 'vazia' ? 0 : e.valor;
}
const r = F.aplicarRevisaoNaMesa(mesa, finais);
ok(mesa['Chaos Orb'] === 20 && mesa['Exalted Orb'] === 3 && mesa['Regal Orb'] === 9, 'B4 acumulado aplicado (20/3/9 — Regal e o digitado dele, regra nova do B3)');
ok(mesa['Vaal Orb'] === 0, 'B4 Vaal zerada: slot positivamente visto vazio');
ok(mesa['Divine Orb'] === 2, 'B4 Divine MANTEM 2: nenhuma leitura cobriu, nao zera');
ok(r.aplicadas === 4 && r.mantidas === 1, 'B4 contagem: 4 aplicadas, 1 mantida');

// B5: leitura unica — nao-lida em branco tambem nao zera
const mesa2 = { 'Chaos Orb': 10, 'Exalted Orb': 5, 'Regal Orb': 7 };
const rev1 = F.fundirLeituraBau(null, leitura1);
const fin1 = {};
for (const en of Object.keys(rev1.valores)) {
  const e = rev1.valores[en];
  fin1[en] = e.estado === 'nao-lida' ? null : e.estado === 'vazia' ? 0 : e.valor;
}
F.aplicarRevisaoNaMesa(mesa2, fin1);
ok(mesa2['Chaos Orb'] === 20 && mesa2['Exalted Orb'] === 0 && mesa2['Regal Orb'] === 7, 'B5 leitura unica: lida grava, vazia zera, nao-lida mantem');

console.log(falhas ? 'RESULTADO: ' + falhas + ' FALHA(S)' : 'RESULTADO: TUDO OK');
process.exit(falhas ? 1 : 0);
