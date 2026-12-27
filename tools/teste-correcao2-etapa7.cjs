// ============================================================
// Atlas do Exilado — correcao da Auditoria 2, ETAPA 7 (B54)
// Confere as declaracoes de desempenhoPerfil/DESEMPENHO_PASSOS,
// avalia a tabela REAL extraida de src/main.mjs e roda a MESMA
// logica de filtro da pagina para AMD, NVIDIA, generico e sem
// hardware (info null) — os perfis e a lista precisam funcionar
// em todos os casos. Tambem confere a ordem de montagem: o
// painel de perfis entra antes da consulta de hardware.
// Uso: node tools\teste-correcao2-etapa7.cjs
// ============================================================
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

let resultados = 0, falhas = 0;
function ok(cond, nome) {
  resultados++;
  if (cond) console.log('  ok  ' + nome);
  else { falhas++; console.log('  FALHOU  ' + nome); }
}

const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'main.mjs'), 'utf8');

console.log('== B54: declaracoes e tabela ==');
ok(/let desempenhoPerfil = 'equilibrado';/.test(src), 'B54 desempenhoPerfil declarado com perfil inicial');
const ini = src.indexOf('const DESEMPENHO_PASSOS = [');
ok(ini >= 0, 'B54 DESEMPENHO_PASSOS declarado');
const fim = src.indexOf('];', ini);
const ctx = {};
vm.createContext(ctx);
vm.runInContext(src.slice(ini, fim + 2) + '\n;this.PASSOS = DESEMPENHO_PASSOS;', ctx);
const PASSOS = ctx.PASSOS;
ok(Array.isArray(PASSOS) && PASSOS.length >= 8, 'B54 tabela com pelo menos 8 passos reais (' + (PASSOS && PASSOS.length) + ')');
ok(PASSOS.every((p) => p.id && p.grupo && p.titulo && p.como), 'B54 todo passo tem id, grupo, titulo e como fazer');
ok(new Set(PASSOS.map((p) => p.id)).size === PASSOS.length, 'B54 ids unicos (progresso salvo nao colide)');
ok(PASSOS.some((p) => p.soAmd) && PASSOS.some((p) => p.soNv) && PASSOS.some((p) => p.soGenerico), 'B54 ha passo so AMD, so NVIDIA e so generico');

console.log('== B54: filtro por hardware (a mesma logica da pagina) ==');
function filtrar(info) {
  const gpuTxt = ((info && info.gpu) || '').toLowerCase();
  const ehAmd = /radeon|amd|\brx\b/.test(gpuTxt);
  const ehNv = /nvidia|geforce|rtx|gtx/.test(gpuTxt);
  return PASSOS.filter((p) => {
    if (p.soAmd) return ehAmd;
    if (p.soNv) return ehNv;
    if (p.soGenerico) return !ehAmd && !ehNv;
    return true;
  });
}
const amd = filtrar({ gpu: 'AMD Radeon RX 9070' });
const nv = filtrar({ gpu: 'NVIDIA GeForce RTX 4070' });
const gen = filtrar({ gpu: 'Intel UHD Graphics' });
const sem = filtrar(null);
ok(amd.some((p) => p.id === 'upscale-amd') && !amd.some((p) => p.soNv), 'B54 AMD ve o passo de FSR e nao ve o de DLSS');
ok(nv.some((p) => p.id === 'upscale-nv') && !nv.some((p) => p.soAmd), 'B54 NVIDIA ve o passo de DLSS e nao ve o de FSR');
ok(gen.some((p) => p.soGenerico) && sem.length === gen.length, 'B54 sem hardware detectado cai no generico, com a lista completa');
ok(amd.length >= 8 && nv.length >= 8 && sem.length >= 8, 'B54 toda configuracao mostra uma lista util');

console.log('== B54: perfis e ordem de montagem ==');
const iPerfis = src.indexOf('textosPerfil');
const iHw = src.indexOf('window.atlas.sistemaInfo()');
ok(iPerfis > 0 && iHw > 0 && iPerfis < iHw, 'B54 painel de perfis monta ANTES da consulta de hardware');
for (const id of ['qualidade', 'equilibrado', 'desempenho']) {
  ok(new RegExp(id + ': ' + "'").test(src.slice(iPerfis, iPerfis + 1200)) || src.slice(iPerfis, iPerfis + 1200).includes(id + ':'), 'B54 texto do perfil ' + id + ' presente');
}

console.log('');
console.log('ETAPA 7: ' + resultados + ' verificacoes, ' + falhas + ' falha(s)');
console.log(falhas ? 'HOUVE FALHAS' : 'TUDO OK');
process.exit(falhas ? 1 : 0);
