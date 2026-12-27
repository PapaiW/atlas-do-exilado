// Prova final 0.3.1 (casos B e C): mesmo caminho real do app
// (parser src/item.mjs + handler IPC 'preco:item' do electron/main.cjs),
// com pausa entre os casos para respeitar o limite da API de trade.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

const PROJ = path.join(__dirname, '..');
const SAIDA = path.join(__dirname, 'logs', 'prova-precos.txt');
fs.mkdirSync(path.join(__dirname, 'logs'), { recursive: true });
const linhas = [];
function log(...args) {
  const s = args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ');
  linhas.push(s);
  console.log(s);
}
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

const handlers = {};
const electronStub = {
  app: {
    getPath: () => 'C:\\Users\\wesll\\AppData\\Roaming\\atlas-do-exilado',
    whenReady: () => new Promise(() => {}),
    on: () => {},
    quit: () => {}
  },
  BrowserWindow: class { static getAllWindows() { return []; } },
  globalShortcut: { register: () => true, unregisterAll: () => {} },
  ipcMain: { handle: (nome, fn) => { handlers[nome] = fn; }, on: () => {} },
  clipboard: { readText: () => '' },
  screen: {
    getCursorScreenPoint: () => ({ x: 0, y: 0 }),
    getDisplayNearestPoint: () => ({ workArea: { x: 0, y: 0, width: 1920, height: 1080 } })
  }
};
const electronPath = require.resolve('electron', { paths: [PROJ] });
require.cache[electronPath] = { id: electronPath, filename: electronPath, loaded: true, exports: electronStub };
require(path.join(PROJ, 'electron', 'main.cjs'));
log('handlers IPC registrados:', Object.keys(handlers).join(', '));

const TEXTOS = {
  'B1 Regal Orb (nome EN)': [
    'Classe do Item: Moedas Empilháveis',
    'Raridade: Moeda',
    'Regal Orb',
    '--------',
    'Tamanho da Pilha: 3/10',
    '--------',
    'Melhora um item Mágico para Raro, adicionando 1 modificador'
  ].join('\n'),
  'B2 Orbe Real (nome PT)': [
    'Classe do Item: Moedas Empilháveis',
    'Raridade: Moeda',
    'Orbe Real',
    '--------',
    'Tamanho da Pilha: 3/10',
    '--------',
    'Melhora um item Mágico para Raro, adicionando 1 modificador'
  ].join('\n'),
  'C1 Astramentis (cabecalho PT, nome EN, base PT)': [
    'Classe do Item: Amuletos',
    'Raridade: Único',
    'Astramentis',
    'Amuleto Estelar',
    '--------',
    'Requisitos:',
    'Nível: 25',
    '--------',
    'Nível do Item: 85',
    '--------',
    '+100 em todos os Atributos'
  ].join('\n'),
  'C2 Astramentis (tudo EN)': [
    'Item Class: Amulets',
    'Rarity: Unique',
    'Astramentis',
    'Stellar Amulet',
    '--------',
    'Requirements:',
    'Level: 25',
    '--------',
    'Item Level: 85',
    '--------',
    '+100 to all Attributes'
  ].join('\n')
};

(async () => {
  const { analisarItem } = await import(pathToFileURL(path.join(PROJ, 'src', 'item.mjs')).href);
  let primeiro = true;
  for (const [rotulo, texto] of Object.entries(TEXTOS)) {
    if (!primeiro) { log('... aguardando 6s (limite da API) ...'); await dormir(6000); }
    primeiro = false;
    log('\n===== ' + rotulo + ' =====');
    const item = analisarItem(texto);
    if (!item) { log('parser -> null'); continue; }
    log('parser ->', { nome: item.nome, base: item.base, classe: item.classe, raridade: item.raridade, ilvl: item.ilvl, modificadores: item.modificadores });
    const dados = { nome: item.nome, base: item.base, classe: item.classe, raridade: item.raridade, ilvl: item.ilvl, modificadores: item.modificadores };
    const r = await handlers['preco:item'](null, dados);
    log('preco:item ->', r);
    log(r && r.ok ? 'RESULTADO: preco via trade oficial' : 'RESULTADO: FALHOU');
  }
  fs.writeFileSync(SAIDA, linhas.join('\n'), 'utf8');
  console.log('saida gravada em ' + SAIDA);
})().catch((e) => {
  linhas.push('ERRO FATAL: ' + (e && e.stack || e));
  try { fs.writeFileSync(SAIDA, linhas.join('\n'), 'utf8'); } catch (_) {}
  console.error(e);
});
