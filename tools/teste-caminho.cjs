// Teste do CAMINHO REAL do app (0.3.1): carrega o electron/main.cjs de
// verdade (com stub minimo de 'electron') e executa o handler IPC
// 'preco:item' com os textos de item como o jogo do Weslley copia,
// passando antes pelo parser real src/item.mjs (com modificadores).
// Rodar com: node tools\teste-caminho.cjs
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

const PROJ = path.join(__dirname, '..');
const SAIDA = path.join(__dirname, 'teste-caminho2-saida.txt');
const linhas = [];
function log(...args) {
  const s = args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ');
  linhas.push(s);
  console.log(s);
}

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

const BESTA_MODS = [
  'Adiciona de 31 a 58 de Dano Físico',
  'Dano Físico aumentado em 94%',
  'Velocidade de Ataque aumentada em 11%'
];
function textoBesta(nome, base, linhaDes) {
  return [
    'Classe do Item: Bestas',
    'Raridade: Raro',
    nome,
    base,
    '--------',
    'Dano Físico: 87-172',
    'Dano de Gelo: 26-41',
    'Chance de Acerto Crítico: 5,00%',
    'Ataques por Segundo: 1,65',
    'Tempo de Recarga: 0,80',
    '--------',
    'Requisitos:',
    'Nível: 70',
    'Des: 69',
    'Int: 51',
    '--------',
    'Nível do Item: 70',
    '--------',
    ...BESTA_MODS,
    linhaDes,
    '--------',
    'Você não pode usar este item. Seus efeitos serão ignorados'
  ].join('\n');
}

const TEXTOS = {
  'A1 besta rara (nomes PT, mod com +)': textoBesta('Núcleo da Prole', 'Besta Gravada', '+38 à Destreza'),
  'A2 besta rara (nomes EN, mod sem +)': textoBesta('Brood Core', 'Engraved Crossbow', '38 à Destreza'),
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
  for (const [rotulo, texto] of Object.entries(TEXTOS)) {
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
  fs.writeFileSync(SAIDA, linhas.join('\n'), 'utf8');
  console.error(e);
});
