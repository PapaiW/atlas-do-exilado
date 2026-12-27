// ============================================================
// Atlas do Exilado — correcao da Auditoria 2, ETAPA 9
// B68 (SUSPEITA): a escala do icone do Bau deriva da largura
// FISICA do monitor (com teto) — a auditoria pediu medir se
// ha CORTE em 100%, 150% e 200% com janela estreita.
// Verificacao: (1) a formula REAL extraida do main.mjs rodada
// na matriz de paineis x escalas do Windows; (2) os fatos de
// layout que decidem se corte e possivel (largura minima da
// janela x largura maxima da tabela, layout automatico, sem
// overflow cortante nas celulas).
// Uso: node tools\teste-correcao2-etapa9.cjs
// ============================================================
'use strict';
const fs = require('node:fs');
const path = require('node:path');

let resultados = 0, falhas = 0;
function ok(cond, nome) {
  resultados++;
  if (cond) console.log('  ok  ' + nome);
  else { falhas++; console.log('  FALHOU  ' + nome); }
}

const principal = fs.readFileSync(path.join(__dirname, '..', 'src', 'main.mjs'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'styles.css'), 'utf8');
const main = fs.readFileSync(path.join(__dirname, '..', 'electron', 'main.cjs'), 'utf8');

console.log('== B68: a formula real, na matriz de paineis e escalas ==');
const m = principal.match(/const fatorTelaBau = ([^;]+);[\s\S]{0,200}?setProperty\('--tam-icone-moeda', \(26 \* fatorTelaBau\)\.toFixed\(1\) \+ 'px'\)/);
ok(!!m, 'B68 a formula do fator foi localizada no paginaBau');
const calcular = new Function('window', 'const fatorTelaBau = ' + m[1] + '; return (26 * fatorTelaBau).toFixed(1);');
// window.screen.width em Chromium = largura em px CSS (fisica / escala);
// devicePixelRatio = a escala. O produto devolve a largura fisica.
const paineis = [[1920, 1080], [2560, 1440], [3440, 1440], [3840, 2160]];
const escalas = [1, 1.25, 1.5, 1.75, 2];
let todosNaFaixa = true, invariante = true;
for (const [larg] of paineis) {
  let esperado = null;
  for (const esc of escalas) {
    const fakeWindow = { screen: { width: Math.round(larg / esc) }, devicePixelRatio: esc };
    const tam = parseFloat(calcular(fakeWindow));
    if (!(tam >= 23.4 && tam <= 37.7)) todosNaFaixa = false;
    if (esperado === null) esperado = tam;
    else if (tam !== esperado) invariante = false;
  }
}
ok(todosNaFaixa, 'B68 em 4 paineis x 5 escalas, o icone fica entre 23,4px e 37,7px CSS (teto sao)');
ok(invariante, 'B68 para o MESMO painel, o tamanho CSS nao muda com a escala do Windows (100% a 200%)');
ok(parseFloat(calcular({ screen: { width: 2560 }, devicePixelRatio: 1 })) === 34.7, 'B68 no monitor do Weslley (2560x1440 a 100%): 34,7px');
ok(parseFloat(calcular({ screen: { width: 3440 }, devicePixelRatio: 1 })) === 37.7 && parseFloat(calcular({ screen: { width: 3840 }, devicePixelRatio: 1 })) === 37.7, 'B68 ultralargo e 4K param no teto de 37,7px (o teto trabalhando, nao um corte)');

console.log('== B68: os fatos de layout que decidem o corte ==');
const regraTabela = (css.match(/\.tabela-moedas \{[^}]*\}/) || [''])[0];
ok(/max-width: 720px/.test(regraTabela) && !/table-layout:\s*fixed/.test(regraTabela), 'B68 tabela fluida (max 720px, layout automatico — a coluna cresce com o conteudo)');
const regraTd = (css.match(/\.tabela-moedas th, \.tabela-moedas td \{[^}]*\}/) || [''])[0];
ok(!/overflow:\s*hidden/.test(regraTd) && !/width:/.test(regraTd), 'B68 celulas sem largura fixa e sem overflow cortante');
ok(/minWidth: 960/.test(main), 'B68 a janela principal nao encolhe abaixo de 960px — a tabela (max 720px) nunca e espremida');
ok(/function paginaBau\(\) \{[\s\S]{0,600}?fatorTelaBau/.test(principal), 'B68 o fator e recalculado a cada abertura da aba Bau');

console.log('');
console.log('ETAPA 9: ' + resultados + ' verificacoes, ' + falhas + ' falha(s)');
console.log(falhas ? 'HOUVE FALHAS' : 'TUDO OK');
process.exit(falhas ? 1 : 0);
