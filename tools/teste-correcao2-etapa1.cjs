// ============================================================
// Atlas do Exilado — correcao da Auditoria 2, ETAPA 1 (P0 dados)
// Testes de falha simulados sobre o electron/main.cjs REAL,
// carregado com o Electron stubado: handlers IPC capturados e
// invocados de verdade, fs real apontado para diretorios
// temporarios proprios (dados 100% ficticios — a config real do
// usuario NUNCA e tocada), com injecao de falhas de copia/escrita.
// Uso: node tools\teste-correcao2-etapa1.cjs
// ============================================================
'use strict';
const fsReal = require('node:fs');
const pathReal = require('node:path');
const os = require('node:os');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');

const MAIN = pathReal.join(__dirname, '..', 'electron', 'main.cjs');
const SRC = fsReal.readFileSync(MAIN, 'utf8') +
  '\n;module.exports.__t = {' +
  ' handlers,' +
  ' get config(){ return config; }, set config(v){ config = v; },' +
  ' get estadoConfig(){ return estadoConfig; },' +
  ' salvarConfigAgora, erroValidacaoImportacao,' +
  ' get sessaoEquipId(){ return sessaoEquipId; },' +
  ' abrirSessaoTeste(){ sessaoEquipAberta = true; sessaoEquipId++; return sessaoEquipId; },' +
  ' fecharSessaoTeste(){ sessaoEquipAberta = false; sessaoEquipId++; }' +
  ' };';

let resultados = 0, falhas = 0;
function ok(cond, nome) {
  resultados++;
  if (cond) console.log('  ok  ' + nome);
  else { falhas++; console.log('  FALHOU  ' + nome); }
}

function carregar(userData, opcoes = {}) {
  const flags = { falharCopia: !!opcoes.falharCopia, falharEscrita: !!opcoes.falharEscrita };
  const fsWrap = Object.create(fsReal);
  fsWrap.copyFileSync = (...a) => { if (flags.falharCopia) throw new Error('copia bloqueada (teste)'); return fsReal.copyFileSync(...a); };
  fsWrap.writeFileSync = (...a) => { if (flags.falharEscrita) throw new Error('escrita bloqueada (teste)'); return fsReal.writeFileSync(...a); };
  const login = { valor: !!opcoes.loginInicial };
  const handlers = {};
  const electronStub = {
    app: {
      getPath: () => userData,
      whenReady: () => ({ then: () => {} }),
      on: () => {},
      getLoginItemSettings: () => ({ openAtLogin: login.valor }),
      setLoginItemSettings: (s) => { login.valor = !!s.openAtLogin; },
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
    if (id === 'node:fs') return fsWrap;
    if (id === './leitura-bau.cjs') return { capturarLeituraBau: async () => ({ erro: 'stub de teste' }) };
    if (id.startsWith('node:')) return require(id);
    return require(pathReal.join(pathReal.dirname(MAIN), id));
  }
  const mod = { exports: {} };
  const fn = vm.compileFunction(SRC, ['module', 'exports', 'require', '__dirname', '__filename', 'process', 'console', 'Buffer', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'setImmediate', 'queueMicrotask', 'handlers'], { filename: MAIN });
  fn(mod, mod.exports, fakeRequire, pathReal.dirname(MAIN), MAIN, process, console, Buffer, () => 0, () => {}, setTimeout, clearTimeout, setImmediate, queueMicrotask, handlers);
  return { t: mod.exports.__t, handlers, login, flags };
}

function dirTemp(rotulo) {
  return fsReal.mkdtempSync(pathReal.join(os.tmpdir(), 'atlas-teste-' + rotulo + '-'));
}

(async () => {
  console.log('== B01: config corrompida sem copia de resgate nao e sobrescrita ==');
  {
    const dir = dirTemp('b01');
    const arq = pathReal.join(dir, 'atlas-config.json');
    const truncado = '{"tema":"escuro","equipamentos":[{"nome":"Peca Ficticia"';
    fsReal.writeFileSync(arq, truncado, 'utf8');
    const { t } = carregar(dir, { falharCopia: true });
    ok(t.estadoConfig === 'corrompida', 'leitura marca config como corrompida');
    let lancou = false;
    try { t.salvarConfigAgora(); } catch { lancou = true; }
    ok(lancou, 'salvarConfigAgora RECUSA gravar sem copia de resgate');
    ok(fsReal.readFileSync(arq, 'utf8') === truncado, 'arquivo original permanece intacto');
    const dir2 = dirTemp('b01b');
    const arq2 = pathReal.join(dir2, 'atlas-config.json');
    fsReal.writeFileSync(arq2, truncado, 'utf8');
    const c2 = carregar(dir2, { falharCopia: true });
    c2.flags.falharCopia = false;
    let okSalvar = true;
    try { c2.t.salvarConfigAgora(); } catch { okSalvar = false; }
    ok(okSalvar, 'com a copia funcionando, a gravacao prossegue');
    ok(fsReal.readdirSync(dir2).some((n) => n.includes('.invalida-')), 'copia .invalida-* existe apos a gravacao');
  }

  console.log('== B47: validacao estrutural da importacao ==');
  {
    const { t } = carregar(dirTemp('b47'), {});
    const v = t.erroValidacaoImportacao;
    ok(v({}) === null, 'objeto vazio nao acusa erro');
    ok(/builds/.test(v({ builds: [null] }) || ''), 'build nula recusada nomeando builds');
    ok(/builds/.test(v({ builds: [{ nome: 7 }] }) || ''), 'build sem nome textual recusada');
    ok(/equipamentos/.test(v({ equipamentos: [null] }) || ''), 'equipamento nulo recusado nomeando equipamentos');
    ok(/bau/.test(v({ bau: ['texto'] }) || ''), 'entrada textual no bau recusada');
    ok(/opacidade/.test(v({ opacidade: 'abc' }) || ''), 'opacidade nao numerica recusada nomeando opacidade');
    ok(/fonte/.test(v({ fonte: {} }) || ''), 'fonte nao numerica recusada');
    ok(/atalhos/.test(v({ atalhos: { preco: 5 } }) || ''), 'atalho nao textual recusado');
    ok(/campanhaMarcados/.test(v({ campanhaMarcados: [] }) || ''), 'campanhaMarcados como lista recusado');
    ok(v({ builds: [{ nome: 'Build Ficticia' }], equipamentos: [], fonte: 90, opacidade: 80 }) === null, 'importacao valida passa');
  }

  console.log('== B25: migracao reporta completude ==');
  {
    const { handlers } = carregar(dirTemp('b25'), {});
    const migrar = handlers['config:migrar'];
    const r0 = migrar(null, { config: {} });
    ok(r0.completa === false && r0.migrados.length === 0, 'migracao vazia NAO e completa (origem preservada)');
    const r1 = migrar(null, { config: { tema: 'escuro', campoDesconhecido: 1 } });
    ok(r1.completa === false && r1.migrados.includes('tema'), 'migracao parcial NAO e completa (sobra campo)');
    const r2 = migrar(null, { config: { tema: 'escuro', fonte: 90 } });
    ok(r2.completa === true && r2.migrados.length === 2, 'migracao so com campos migraveis e completa');
  }

  console.log('== B69: iniciar com Windows reverte para o estado REAL anterior ==');
  {
    const c = carregar(dirTemp('b69'), { loginInicial: true, falharEscrita: true });
    const r = await c.handlers['app:iniciar-windows'](null, true);
    ok(r.ok === false, 'falha de gravacao reportada');
    ok(c.login.valor === true, 'registro do Windows restaurado para o estado real anterior (ligado)');
    const c2 = carregar(dirTemp('b69b'), { loginInicial: false });
    const r2 = await c2.handlers['app:iniciar-windows'](null, true);
    ok(r2.ok === true && c2.login.valor === true, 'caminho de sucesso liga e confirma');
  }

  console.log('== B13/B14: substituicao com sessao e identidade do ocupante ==');
  {
    const c = carregar(dirTemp('b13'), {});
    const t = c.t;
    t.config = { ...t.config, equipamentos: [
      { nome: 'Peca A', texto: 'texto A', quando: 111 },
      { nome: 'Peca B', texto: 'texto B', quando: 222 }
    ] };
    const subst = c.handlers['equipamento:substituir'];
    const sessao = t.abrirSessaoTeste();
    const rVelha = subst(null, { indice: -1, sessaoId: sessao + 99, item: { nome: 'Nova', texto: 'texto N' } });
    ok(rVelha.ok === false && t.config.equipamentos.length === 2, 'sessao encerrada/trocada: substituicao recusada');
    const rId = subst(null, { indice: 0, sessaoId: sessao, ocupanteQuando: 222, ocupanteTexto: 'texto B', item: { nome: 'Nova', texto: 'texto N' } });
    ok(rId.ok === true, 'substituicao por identidade aceita');
    const nomes = t.config.equipamentos.map((p) => p.nome);
    ok(nomes.includes('Peca A') && !nomes.includes('Peca B') && nomes.includes('Nova'), 'removeu a peca da identidade (B), nao a do indice (A)');
    const antes = t.config.equipamentos.length;
    const rSumiu = subst(null, { indice: 0, sessaoId: sessao, ocupanteQuando: 999, ocupanteTexto: 'sumiu', item: { nome: 'Outra', texto: 'texto O' } });
    ok(rSumiu.ok === false && t.config.equipamentos.length === antes, 'ocupante nao encontrado: recusa sem remover ninguem');
    const rLeg = subst(null, { indice: 0, item: { nome: 'Legado', texto: 'texto L' } });
    ok(rLeg.ok === true, 'chamada legada por indice continua funcionando');
    t.fecharSessaoTeste();
  }

  console.log('');
  console.log('ETAPA 1: ' + resultados + ' verificacoes, ' + falhas + ' falha(s)');
  if (falhas) { console.log('HOUVE FALHAS'); process.exit(1); }
  console.log('TUDO OK');
})().catch((e) => { console.error('ERRO NO TESTE:', e); process.exit(2); });
