// ============================================================
// Atlas do Exilado — correcao da Auditoria 2, ETAPA 4
// B06: textoPareceItem sobre o main.cjs REAL (harness vm) —
// texto de item PT/EN passa; texto de outro aplicativo nao.
// B19/B45 (painel) e B63 (main.mjs): a logica vive no DOM das
// janelas; aqui ficam guardas de regressao que conferem os
// pontos de invalidacao/separacao no codigo (a validacao
// funcional delas e o teste de fumaca da Etapa 10 + o uso real).
// Nenhuma chamada real a API: tudo simulado/local.
// Uso: node tools\teste-correcao2-etapa4.cjs
// ============================================================
'use strict';
const fsReal = require('node:fs');
const pathReal = require('node:path');
const os = require('node:os');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');

const MAIN = pathReal.join(__dirname, '..', 'electron', 'main.cjs');
const SRC = fsReal.readFileSync(MAIN, 'utf8') +
  '\n;module.exports.__t = { handlers, textoPareceItem };';

let resultados = 0, falhas = 0;
function ok(cond, nome) {
  resultados++;
  if (cond) console.log('  ok  ' + nome);
  else { falhas++; console.log('  FALHOU  ' + nome); }
}

function carregar(raiz) {
  const handlers = {};
  const electronStub = {
    app: { getPath: () => raiz, whenReady: () => ({ then: () => {} }), on: () => {}, getLoginItemSettings: () => ({ openAtLogin: false }), setLoginItemSettings: () => {}, setAppUserModelId: () => {}, requestSingleInstanceLock: () => true, quit: () => {}, getVersion: () => '0.44.1-teste' },
    BrowserWindow: class { static getAllWindows() { return []; } },
    globalShortcut: { register: () => true, unregister: () => {}, unregisterAll: () => {}, isRegistered: () => false },
    ipcMain: { handle: (nome, fn) => { handlers[nome] = fn; }, on: () => {} },
    clipboard: { readText: () => '', writeText: () => {} },
    screen: { getPrimaryDisplay: () => ({ size: { width: 2560, height: 1440 }, workAreaSize: { width: 2560, height: 1400 }, scaleFactor: 1 }), getAllDisplays: () => [{ size: { width: 2560, height: 1440 }, workAreaSize: { width: 2560, height: 1400 }, scaleFactor: 1 }] },
    Menu: { setApplicationMenu: () => {}, buildFromTemplate: () => ({}) },
    shell: { openExternal: () => {} },
    dialog: { showOpenDialog: async () => ({ canceled: true, filePaths: [] }), showSaveDialog: async () => ({ canceled: true }) },
    Notification: class { show() {} },
    desktopCapturer: { getSources: async () => [] },
    nativeImage: { createFromBuffer: () => ({ isEmpty: () => true }) }
  };
  const procFalso = () => { const p = new EventEmitter(); p.stdin = { write: () => {}, end: () => {} }; p.stdout = new EventEmitter(); p.stderr = new EventEmitter(); p.kill = () => {}; p.pid = 99999; return p; };
  const cpStub = { exec: (cmd, cb) => { if (cb) cb(new Error('stub'), '', ''); return procFalso(); }, spawn: () => procFalso(), execFile: (a, b, cb) => { if (cb) cb(new Error('stub'), '', ''); return procFalso(); } };
  function fakeRequire(id) {
    if (id === 'electron') return electronStub;
    if (id === 'node:child_process') return cpStub;
    if (id === './leitura-bau.cjs') return { capturarLeituraBau: async () => ({ erro: 'stub de teste' }) };
    if (id.startsWith('node:')) return require(id);
    return require(pathReal.join(pathReal.dirname(MAIN), id));
  }
  const mod = { exports: {} };
  const fn = vm.compileFunction(SRC, ['module', 'exports', 'require', '__dirname', '__filename', 'process', 'console', 'Buffer', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'setImmediate', 'queueMicrotask', 'handlers'], { filename: MAIN });
  fn(mod, mod.exports, fakeRequire, pathReal.dirname(MAIN), MAIN, process, console, Buffer, () => 0, () => {}, setTimeout, clearTimeout, setImmediate, queueMicrotask, handlers);
  return mod.exports.__t;
}

(async () => {
  const raiz = fsReal.mkdtempSync(pathReal.join(os.tmpdir(), 'atlas-teste-etapa4-'));
  const t = carregar(raiz);

  console.log('== B06: formato do item antes de consumir a captura ==');
  const itemPT = 'Classe de Item: Bestas\r\nRaridade: Raro\r\nNome do Item\r\n--------\r\nDano Fisico: 10-20';
  const itemEN = 'Item Class: Crossbows\r\nRarity: Rare\r\nItem Name\r\n--------\r\nPhysical Damage: 10-20';
  const moedaPT = 'Classe de Item: Moedas Empilhaveis\r\nRaridade: Moeda\r\nOrbe Exaltado\r\n--------\r\nTamanho da Pilha: 12/20';
  ok(t.textoPareceItem(itemPT) === true, 'B06 item em portugues passa');
  ok(t.textoPareceItem(itemEN) === true, 'B06 item em ingles passa');
  ok(t.textoPareceItem(moedaPT) === true, 'B06 pilha de moeda passa');
  ok(t.textoPareceItem('Um paragrafo qualquer copiado de um documento de texto aberto no outro aplicativo.') === false, 'B06 texto de outro aplicativo NAO passa');
  ok(t.textoPareceItem('https://um-link-qualquer.example/pagina-com-texto-longo') === false, 'B06 link copiado NAO passa');
  ok(t.textoPareceItem('') === false && t.textoPareceItem(null) === false, 'B06 vazio/nulo NAO passa');

  console.log('== Guardas de regressao (pontos de invalidacao e separacao) ==');
  const painel = fsReal.readFileSync(pathReal.join(__dirname, '..', 'src', 'painel.mjs'), 'utf8');
  const principal = fsReal.readFileSync(pathReal.join(__dirname, '..', 'src', 'main.mjs'), 'utf8');
  const conta = (txt, re) => (txt.match(re) || []).length;
  ok(conta(painel, /geracaoPreco\+\+/g) >= 4, 'B19/B45 painel invalida a geracao em >= 4 pontos (criacao, captura vazia, status, fechar, troca de liga)');
  ok(/c\.liga !== config\.liga/.test(painel), 'B45 painel compara a liga ao receber config nova');
  ok(/sem liga registrada/.test(principal), 'B45/B63 renderizador rotula registros sem liga');
  ok(/parcelas\.delete\(i\)/.test(principal), 'B63 falha de cotacao retira a parcela da soma');
  ok(/consultaDoCartao/.test(principal), 'B63 so a resposta mais recente do cartao vale');
  ok(/pc\.liga/.test(principal), 'B63 parcela guarda a liga da consulta');
  const main = fsReal.readFileSync(MAIN, 'utf8');
  ok(/GetForegroundWindow/.test(main), 'B06 processo principal confere a janela em foco antes/depois');

  console.log('');
  console.log('ETAPA 4: ' + resultados + ' verificacoes, ' + falhas + ' falha(s)');
  console.log(falhas ? 'HOUVE FALHAS' : 'TUDO OK');
  process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
