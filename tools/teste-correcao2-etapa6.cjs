// ============================================================
// Atlas do Exilado — correcao da Auditoria 2, ETAPA 6
// B31: tetos ANTES das conversoes na importacao de builds.
// B43: conjuntos de itens/habilidades preservados separados;
// a variante usa os ATIVOS do PoB, sem misturar fases.
// B53/B64/B65/B66: guardas de regressao no renderizador.
// XML do PoB 100% ficticio, montado neste arquivo.
// Uso: node tools\teste-correcao2-etapa6.cjs
// ============================================================
'use strict';
const fsReal = require('node:fs');
const pathReal = require('node:path');
const os = require('node:os');
const vm = require('node:vm');
const zlib = require('node:zlib');
const { EventEmitter } = require('node:events');

const MAIN = pathReal.join(__dirname, '..', 'electron', 'main.cjs');
const SRC = fsReal.readFileSync(MAIN, 'utf8') +
  '\n;module.exports.__t = { handlers, decodificarPob, parsePobXml, parseBuildFile };';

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

const XML = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<PathOfBuilding>',
  '<Build level="90" className="Mercenary" ascendClassName="Tactician"></Build>',
  '<Items activeItemSet="2">',
  '<Item id="1">Rarity: RARE\nEspada Um\nLong Sword</Item>',
  '<Item id="2">Rarity: RARE\nEspada Dois\nLong Sword</Item>',
  '<ItemSet id="1" title="Leveling"><Slot name="Weapon" itemId="1"/></ItemSet>',
  '<ItemSet id="2" title="Endgame"><Slot name="Weapon" itemId="2"/></ItemSet>',
  '</Items>',
  '<Skills activeSkillSet="2">',
  '<SkillSet id="1" title="Ato 1"><Skill slot="Weapon"><Gem nameSpec="Explosive Grenade" skillId="ExplosiveGrenade" gemId="GemExplosive" level="5" quality="0"/><Gem nameSpec="Added Fire" skillId="SupportAddedFire" gemId="SupportGemAddedFire" level="3" quality="0"/></Skill></SkillSet>',
  '<SkillSet id="2" title="Endgame"><Skill slot="Weapon"><Gem nameSpec="Permafrost Bolts" skillId="PermafrostBolts" gemId="GemPermafrost" level="20" quality="0"/></Skill></SkillSet>',
  '</Skills>',
  '<Tree><Spec title="Unica" nodes="123,456"><Socket itemId="1"/></Spec></Tree>',
  '</PathOfBuilding>'
].join('\n');

(async () => {
  const raiz = fsReal.mkdtempSync(pathReal.join(os.tmpdir(), 'atlas-teste-etapa6-'));
  const t = carregar(raiz);

  console.log('== B31: tetos antes das conversoes ==');
  ok(t.decodificarPob('A'.repeat(23000000)) === null, 'B31 base64 gigante rejeitado ANTES de decodificar');
  // Preenchimento com marcacao de verdade (espaco seria cortado
  // pelo trim e nao representa um XML gigante real).
  ok(t.decodificarPob('<PathOfBuilding>' + '<!--x-->'.repeat(4800000)) === null, 'B31 XML cru gigante rejeitado');
  ok(t.decodificarPob('<PathOfBuilding>' + '<!--x-->'.repeat(4000000)) !== null, 'B31 XML abaixo do teto (32M < 32 MiB) continua aceito');
  ok(t.parseBuildFile(' '.repeat(5000000)) === null, 'B31 .build gigante rejeitado antes do JSON.parse');
  const codigo = zlib.deflateSync(Buffer.from(XML, 'utf8')).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const xmlVolta = t.decodificarPob(codigo);
  ok(typeof xmlVolta === 'string' && xmlVolta.includes('<PathOfBuilding'), 'B31 codigo PoB normal continua decodificando');
  ok(t.decodificarPob(XML) === XML, 'B31 XML cru normal continua aceito');

  console.log('== B43: conjuntos separados, variante usa os ativos ==');
  const dados = t.parsePobXml(XML);
  ok(!!dados, 'B43 XML ficticio importado');
  ok(dados.conjuntosItens.length === 2, 'B43 os DOIS conjuntos de itens foram preservados');
  ok(dados.conjuntosHabilidades.length === 2, 'B43 os DOIS conjuntos de habilidades foram preservados');
  const v = dados.variantes[0];
  ok(v.itens.length === 1 && v.itens[0].nome === 'Espada Dois', 'B43 variante usa o conjunto de itens ATIVO (Endgame), sem o item do Leveling');
  ok(v.habilidades.length === 1 && v.habilidades[0].nome === 'Permafrost Bolts', 'B43 variante usa o conjunto de habilidades ATIVO, sem a gema do Ato 1');
  ok(!v.gemas.includes('Explosive Grenade'), 'B43 gemas da variante nao misturam o outro conjunto');
  ok(v.conjuntoItens === 'Endgame' && v.conjuntoHabilidades === 'Endgame', 'B43 variante rotula os conjuntos de origem');
  ok(dados.conjuntosItens[0].itens[0].nome === 'Espada Um', 'B43 conjunto nao ativo continua guardado e separado');
  ok(v.joias.length === 1 && v.joias[0] === 'Espada Um', 'B43 joia do encaixe continua resolvida pela tabela de itens');

  console.log('== Guardas de regressao (renderizador) ==');
  const principal = fsReal.readFileSync(pathReal.join(__dirname, '..', 'src', 'main.mjs'), 'utf8');
  ok(/atlasArvoreProg2:/.test(principal) && /chaveProgressoArvore/.test(principal), 'B65 chave nova por id + impressao do caminho');
  ok(!/Number\(localStorage\.getItem\('atlasArvoreProg:'/.test(principal), 'B64 o padrao Number(null) saiu do caminho do progresso');
  ok(/prog\.valor === null \? ordem\.length/.test(principal), 'B64 ausencia de salvo = caminho previsto inteiro');
  ok(/a\.pontos > 0/.test(principal), 'B66 sugestao com preferencia exige criterio atendido');
  ok(/resumoVariante/.test(principal) && !/soma das variantes/.test(principal), 'B43 comparacao por recorte escolhido, sem somar variantes');
  ok(!/Abrir no Mobalytics/.test(principal) && !/Fonte: Mobalytics/.test(principal), 'B53 nenhum rotulo fixo de Mobalytics para qualquer fonte');
  const main = fsReal.readFileSync(MAIN, 'utf8');
  ok(/resposta sem leitura limitada/.test(main), 'B31 resposta sem leitor limitado e rejeitada');

  console.log('');
  console.log('ETAPA 6: ' + resultados + ' verificacoes, ' + falhas + ' falha(s)');
  console.log(falhas ? 'HOUVE FALHAS' : 'TUDO OK');
  process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
