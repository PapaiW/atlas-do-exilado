// Prova da 0.3.2 (fila + ritmo + cache do preco rapido): carrega o
// electron/main.cjs de verdade (stub minimo de 'electron') e dispara
// pelo handler IPC 'preco:item' — o caminho real do app — SEIS
// consultas de itens diferentes EM SEQUENCIA RAPIDA (todas de uma
// vez, sem esperar uma pela outra), como o Weslley clicando em
// varios itens seguidos no jogo. Depois repete o Regal Orb para
// provar o cache. Saida: tools\logs\prova-fila.txt
// Rodar com: node tools\teste-fila.cjs
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

const PROJ = path.join(__dirname, '..');
const SAIDA = path.join(__dirname, 'logs', 'prova-fila.txt');
const linhas = [];
const t0 = Date.now();
function log(...args) {
  const s = '[+' + ((Date.now() - t0) / 1000).toFixed(1) + 's] ' + args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ');
  linhas.push(s);
  console.log(s);
}

const handlers = {};
const electronStub = {
  app: {
    getPath: () => 'C:\\Users\\wesll\\AppData\\Roaming\\atlas-do-exilado',
    whenReady: () => new Promise(() => {}),
    on: () => {},
    quit: () => {},
    requestSingleInstanceLock: () => true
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
function textoMoeda(nome, descricao) {
  return [
    'Classe do Item: Moedas Empilháveis',
    'Raridade: Moeda',
    nome,
    '--------',
    'Tamanho da Pilha: 3/10',
    '--------',
    descricao
  ].join('\n');
}
function textoAstramentis(cabecalhoPt) {
  return cabecalhoPt ? [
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
  ].join('\n') : [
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
  ].join('\n');
}

const CONSULTAS = [
  ['1 besta rara PT', textoBesta('Núcleo da Prole', 'Besta Gravada', '+38 à Destreza')],
  ['2 besta rara EN', textoBesta('Brood Core', 'Engraved Crossbow', '38 à Destreza')],
  ['3 Regal Orb EN', textoMoeda('Regal Orb', 'Melhora um item Mágico para Raro, adicionando 1 modificador')],
  ['4 Orbe Real PT', textoMoeda('Orbe Real', 'Melhora um item Mágico para Raro, adicionando 1 modificador')],
  ['5 Astramentis PT', textoAstramentis(true)],
  ['6 Astramentis EN', textoAstramentis(false)]
];

(async () => {
  const { analisarItem } = await import(pathToFileURL(path.join(PROJ, 'src', 'item.mjs')).href);
  const eventoFalso = { sender: { isDestroyed: () => false, send: (canal, d) => log('  status p/ painel [' + canal + ']:', d) } };
  const disparos = CONSULTAS.map(([rotulo, texto]) => {
    const item = analisarItem(texto);
    const dados = { nome: item.nome, base: item.base, classe: item.classe, raridade: item.raridade, ilvl: item.ilvl, modificadores: item.modificadores };
    const inicio = Date.now();
    log('DISPARO (sem esperar): ' + rotulo + ' -> ' + item.nome);
    return handlers['preco:item'](eventoFalso, dados).then((r) => {
      const seg = ((Date.now() - inicio) / 1000).toFixed(1);
      if (r && r.ok) log('OK [' + seg + 's] ' + rotulo + ': mediana ' + r.grupo.mediana + ' ' + r.grupo.moeda + ' (grupo ' + r.grupo.n + '; total ' + r.totalEncontrados + '; parcial=' + (r.parcial || 'nao') + ')');
      else log('FALHOU [' + seg + 's] ' + rotulo + ': ' + JSON.stringify(r));
      return r;
    });
  });
  const resultados = await Promise.all(disparos);
  // Cache: repetir o Regal Orb (item 3) deve voltar na hora, sem busca.
  const itemCache = analisarItem(CONSULTAS[2][1]);
  const dadosCache = { nome: itemCache.nome, base: itemCache.base, classe: itemCache.classe, raridade: itemCache.raridade, ilvl: itemCache.ilvl, modificadores: itemCache.modificadores };
  const iniCache = Date.now();
  const rCache = await handlers['preco:item'](eventoFalso, dadosCache);
  log('CACHE: Regal Orb repetido em ' + (Date.now() - iniCache) + 'ms -> ' + (rCache && rCache.ok ? 'mediana ' + rCache.grupo.mediana + ' ' + rCache.grupo.moeda : JSON.stringify(rCache)));
  const oks = resultados.filter((r) => r && r.ok).length;
  log('RESUMO: ' + oks + '/' + resultados.length + ' consultas concluiram com preco; tempo total ' + ((Date.now() - t0) / 1000).toFixed(1) + 's');
  fs.mkdirSync(path.dirname(SAIDA), { recursive: true });
  fs.writeFileSync(SAIDA, linhas.join('\n'), 'utf8');
  console.log('saida gravada em ' + SAIDA);
  process.exit(0);
})().catch((e) => {
  linhas.push('ERRO FATAL: ' + (e && e.stack || e));
  try { fs.mkdirSync(path.dirname(SAIDA), { recursive: true }); fs.writeFileSync(SAIDA, linhas.join('\n'), 'utf8'); } catch {}
  console.error(e);
  process.exit(1);
});
