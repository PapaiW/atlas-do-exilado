// ============================================================
// Atlas do Exilado — correcao da Auditoria 2, ETAPA 8
// B15: durante a captura de tecla, o estado publicado nao
// apresenta registro velho como atual; fora da captura, o
// estado reflete o register real (harness com Electron stub).
// B40: disponibilidade do XInput comeca falsa e a fiacao de
// erro/pronto esta no codigo (guardas).
// B51/B15-renderizador: guardas dos textos e da confirmacao
// positiva. B33 fica PENDENTE de medicao fisica do Weslley
// (roteiro em D:\DEV\Artifacts\Atlas-roteiro-teste-B33.md).
// Uso: node tools\teste-correcao2-etapa8.cjs
// ============================================================
'use strict';
const fsReal = require('node:fs');
const pathReal = require('node:path');
const os = require('node:os');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');

const MAIN = pathReal.join(__dirname, '..', 'electron', 'main.cjs');
const SRC = fsReal.readFileSync(MAIN, 'utf8') +
  '\n;module.exports.__t = { handlers, registrarAtalhos, definirCapturaTecla, xinputDisponivel };';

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
    globalShortcut: { register: () => true, unregister: () => {}, unregisterAll: () => {}, isRegistered: () => true },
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
  const raiz = fsReal.mkdtempSync(pathReal.join(os.tmpdir(), 'atlas-teste-etapa8-'));
  const t = carregar(raiz);

  console.log('== B15: estado dos atalhos durante e fora da captura ==');
  const normal = t.registrarAtalhos();
  ok(normal.preco === true, 'B15 fora da captura, o estado reflete o register (stub aceita)');
  t.definirCapturaTecla(true);
  const durante = t.registrarAtalhos();
  ok(durante.captura === true && durante.preco === false && durante.dps === false, 'B15 durante a captura, o estado diz: nada registrado (sem reaproveitar o anterior)');
  const viaIpc = await t.handlers['atalhos:estado']();
  ok(viaIpc.preco === false, 'B15 atalhos:estado durante a captura devolve falso');
  t.definirCapturaTecla(false);
  const depois = await t.handlers['atalhos:estado']();
  ok(depois.preco === true, 'B15 ao sair da captura, os atalhos voltam registrados');

  console.log('== B40: disponibilidade do ajudante XInput ==');
  ok(t.xinputDisponivel() === false, 'B40 sem ajudante confirmado, disponibilidade e falsa');
  const main = fsReal.readFileSync(MAIN, 'utf8');
  ok(/xinputPronto = true;[\s\S]{0,200}difundirConfig\(\)/.test(main), 'B40 o evento pronto liga a disponibilidade e publica');
  ok(/procXInput = null; xinputPronto = false; difundirConfig\(\)/.test(main), 'B40 o erro da instancia atual derruba e publica');
  ok(!/xinputAtivo: !!procXInput/.test(main), 'B40 nenhuma publicacao usa mais o processo cru como prova');

  console.log('== Guardas do renderizador e do painel ==');
  const principal = fsReal.readFileSync(pathReal.join(__dirname, '..', 'src', 'main.mjs'), 'utf8');
  const painel = fsReal.readFileSync(pathReal.join(__dirname, '..', 'src', 'painel.mjs'), 'utf8');
  ok(/confirmarRegistroAtalho/.test(principal), 'B15 renderizador tem a confirmacao positiva');
  ok(!/let registrado = true;/.test(principal), 'B15 o otimismo inicial saiu do fluxo de Configuracoes');
  ok((principal.match(/confirmarRegistroAtalho\(/g) || []).length >= 3, 'B15 os dois fluxos (Configuracoes e assistente) confirmam e revalidam');
  ok(!/e aperte o atalho de novo\./.test(painel), 'B51 a instrucao errada saiu do painel (a frase antiga, com ponto final)');
  ok(/só fecha/.test(painel), 'B51 a mensagem explica que o segundo toque fecha');

  console.log('');
  console.log('ETAPA 8: ' + resultados + ' verificacoes, ' + falhas + ' falha(s)');
  console.log(falhas ? 'HOUVE FALHAS' : 'TUDO OK');
  process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
