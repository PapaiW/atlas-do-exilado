// ============================================================
// Atlas do Exilado — correcao da Auditoria 2, ETAPA 3 (filtros)
// B36 (ordem numerica dos backups), B44 (volume 0), B48 (lote
// exige revisao consistente + gravacao atomica), B37 (restaurar
// salva o estado atual). Sobre o electron/main.cjs REAL com o
// Electron stubado e a pasta de filtros num diretorio temporario
// ficticio — nenhum arquivo real do usuario e tocado.
// Uso: node tools\teste-correcao2-etapa3.cjs
// ============================================================
'use strict';
const fsReal = require('node:fs');
const pathReal = require('node:path');
const os = require('node:os');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');

const MAIN = pathReal.join(__dirname, '..', 'electron', 'main.cjs');
const SRC = fsReal.readFileSync(MAIN, 'utf8') +
  '\n;module.exports.__t = { handlers, listarBackupsFiltro, backupFiltro, aplicarEdicaoEmBlocos };';

let resultados = 0, falhas = 0;
function ok(cond, nome) {
  resultados++;
  if (cond) console.log('  ok  ' + nome);
  else { falhas++; console.log('  FALHOU  ' + nome); }
}

function carregar(raiz) {
  const handlers = {};
  const electronStub = {
    app: {
      getPath: () => raiz,
      whenReady: () => ({ then: () => {} }),
      on: () => {},
      getLoginItemSettings: () => ({ openAtLogin: false }),
      setLoginItemSettings: () => {},
      setAppUserModelId: () => {},
      requestSingleInstanceLock: () => true,
      quit: () => {},
      getVersion: () => '0.44.1-teste'
    },
    BrowserWindow: class { static getAllWindows() { return []; } },
    globalShortcut: { register: () => true, unregister: () => {}, unregisterAll: () => {}, isRegistered: () => false },
    ipcMain: { handle: (nome, fn) => { handlers[nome] = fn; }, on: () => {} },
    clipboard: { readText: () => '', writeText: () => {} },
    screen: {
      getPrimaryDisplay: () => ({ size: { width: 2560, height: 1440 }, workAreaSize: { width: 2560, height: 1400 }, scaleFactor: 1 }),
      getAllDisplays: () => [{ size: { width: 2560, height: 1440 }, workAreaSize: { width: 2560, height: 1400 }, scaleFactor: 1 }]
    },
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
  return { t: mod.exports.__t, handlers };
}

(async () => {
  const raiz = fsReal.mkdtempSync(pathReal.join(os.tmpdir(), 'atlas-teste-etapa3-'));
  const pasta = pathReal.join(raiz, 'My Games', 'Path of Exile 2');
  fsReal.mkdirSync(pasta, { recursive: true });
  const { t, handlers } = carregar(raiz);

  console.log('== B36: ordem dos backups (carimbo + contador numerico) ==');
  const S1 = '2026-12-27T10-00-00-000';
  const S2 = '2026-12-27T11-00-00-000';
  const nomes = [
    'F.atlas-bak-' + S1 + '.filter',
    'F.atlas-bak-' + S1 + '-1.filter',
    'F.atlas-bak-' + S1 + '-2.filter',
    'F.atlas-bak-' + S1 + '-10.filter',
    'F.atlas-bak-' + S2 + '.filter'
  ];
  // cria em ordem embaralhada, como um readdir real devolveria
  for (const n of [nomes[2], nomes[4], nomes[0], nomes[3], nomes[1]]) fsReal.writeFileSync(pathReal.join(pasta, n), 'x');
  fsReal.writeFileSync(pathReal.join(pasta, 'F.filter'), 'Show\r\n    Class "Stackable Currency"\r\n    SetFontSize 30\r\n');
  const ordem = t.listarBackupsFiltro('F.filter');
  ok(ordem[0] === nomes[4], 'B36 carimbo mais novo primeiro');
  ok(ordem[1] === nomes[3], 'B36 no mesmo instante, -10 antes de -2 (numerico)');
  ok(ordem[2] === nomes[2] && ordem[3] === nomes[1], 'B36 depois -2 e -1');
  ok(ordem[4] === nomes[0], 'B36 o sem contador (primeiro) por ultimo no mesmo instante');

  console.log('== B44: volume do som — 0 e silencio, nao 300 ==');
  const textoFiltro = 'Show\r\n    Class "Stackable Currency"\r\n    PlayAlertSound 3 100\r\n';
  const ehMoedas = (b) => (b.classes || []).includes('Stackable Currency');
  const comVol = (v) => t.aplicarEdicaoEmBlocos(textoFiltro, ehMoedas, { somId: 3, somVolume: v }).texto;
  ok(/PlayAlertSound 3 0(\r|$)/.test(comVol(0)), 'B44 volume 0 grava 0');
  ok(/PlayAlertSound 3 1(\r|$)/.test(comVol(1)), 'B44 volume 1 grava 1');
  ok(/PlayAlertSound 3 300(\r|$)/.test(comVol(300)), 'B44 volume 300 grava 300');
  ok(/PlayAlertSound 3 300(\r|$)/.test(comVol('')), 'B44 campo vazio cai no padrao 300');
  ok(/PlayAlertSound 3 300(\r|$)/.test(comVol(undefined)), 'B44 ausente cai no padrao 300');
  ok(/PlayAlertSound 3 300(\r|$)/.test(comVol(999)), 'B44 acima do teto limita em 300');

  console.log('== B48: lote exige revisao e grava atomico ==');
  const lote = handlers['filtros:aplicar-lote'];
  const caminhoF = pathReal.join(pasta, 'F.filter');
  const original = fsReal.readFileSync(caminhoF, 'utf8');
  const edicoes = [{ categoria: 'moedas', edicao: { fonte: 40 } }];
  let r = lote(null, { nome: 'F.filter', edicoes });
  ok(r && r.ok === false, 'B48 lote SEM versao e recusado');
  ok(fsReal.readFileSync(caminhoF, 'utf8') === original, 'B48 arquivo intacto apos a recusa');
  r = lote(null, { nome: 'F.filter', versao: { mtimeMs: 1, tamanho: 1 }, edicoes });
  ok(r && r.ok === false, 'B48 lote com versao divergente e recusado');
  const analise = handlers['filtros:analisar'](null, 'F.filter');
  ok(analise && analise.ok && analise.versao, 'B48 analise devolve a versao');
  r = lote(null, { nome: 'F.filter', versao: analise.versao, edicoes });
  ok(r && r.ok === true && !!r.backup, 'B48 lote com versao consistente aplica e faz backup');
  ok(fsReal.readFileSync(caminhoF, 'utf8').includes('SetFontSize 40'), 'B48 edicao presente no arquivo');
  ok(!fsReal.readdirSync(pasta).some((n) => n.includes('.atlas-tmp-')), 'B48 nenhum temporario sobrou na pasta');

  console.log('== B37: restaurar backup salva o estado atual antes ==');
  const antes = fsReal.readFileSync(caminhoF, 'utf8');
  const rr = handlers['filtros:restaurar-backup'](null, { nome: 'F.filter', backup: r.backup });
  ok(rr && rr.ok === true && !!rr.backupAtual, 'B37 restaurar devolve backupAtual');
  ok(fsReal.readFileSync(pathReal.join(pasta, rr.backupAtual), 'utf8') === antes, 'B37 backupAtual guarda o estado de antes do desfazer');
  ok(fsReal.readFileSync(caminhoF, 'utf8') === original, 'B37 arquivo voltou ao conteudo do backup restaurado');

  console.log('');
  console.log('ETAPA 3: ' + resultados + ' verificacoes, ' + falhas + ' falha(s)');
  console.log(falhas ? 'HOUVE FALHAS' : 'TUDO OK');
  process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
