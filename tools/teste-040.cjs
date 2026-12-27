// Prova 0.4.0: painel de preco completo pelo caminho real do app
// (parser src/item.mjs + handler IPC 'preco:item' do electron/main.cjs).
// Casos: Farpa do Apocalipse com o TEXTO REAL copiado do jogo (formato
// avancado, capturado em 27/12), Fome Matanca reconstruida no mesmo
// formato com os valores reais dela, Astramentis e Orbe Real.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

const PROJ = path.join(__dirname, '..');
const SAIDA = path.join(__dirname, 'logs', 'prova-040.txt');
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
    requestSingleInstanceLock: () => true,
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

const FARPA_REAL = [
  'Classe do Item: Espadas de Duas Mãos',
  'Raridade: Raro',
  'Farpa do Apocalipse',
  'Espada Longa Voraz',
  '--------',
  'Dano Físico: 90-151 (augmented)',
  'Dano de Frio: 10-16 (cold)',
  'Chance de Golpe Crítico: 5.00%',
  'Ataques por Segundo: 1.25',
  '--------',
  'Requer: Nível 67, 66 (augmented) For, 47 (augmented) Des',
  '--------',
  'Nível do Item: 68',
  '--------',
  '{ Modificador Implícito — Vida, Físico, Ataque }',
  '12.97(10-15)% do dano de ataques físicos é roubado como vida',
  '--------',
  '{ Modificador de Prefixo "do Mercenário"(Nível: 5) — Dano, Físico, Ataque }',
  'Dano físico aumentado em 41(35-44)%',
  '+82(73-97) de precisão',
  '{ Modificador de Prefixo "Gelada"(Nível: 8) — Dano, Elemental, Frio, Ataque }',
  'Adiciona de 10(9-13) a 16(14-22) de dano de frio',
  '{ Modificador de Sufixo "da Restauração"(Nível: 3) — Vida, Ataque }',
  'Concede 3 de vida por inimigo atingido',
  '{ Modificador de Sufixo "do Digno"(Nível: 5) }',
  'Requisitos de atributo reduzidos em 15%'
].join('\n');

const FOME_AVANCADA = [
  'Classe do Item: Espadas de Duas Mãos',
  'Raridade: Raro',
  'Fome Matança',
  'Espada Longa Pavorosa',
  '--------',
  'Dano Físico: 84-156 (augmented)',
  'Dano de Fogo: 41-70 (fire)',
  'Dano Elétrico: 3-51 (lightning)',
  'Chance de Golpe Crítico: 5.00%',
  'Ataques por Segundo: 1.40',
  'Alcance da Arma: 1.3 m',
  '--------',
  'Requer: Nível 67, 104 For',
  '--------',
  'Nível do Item: 67',
  '--------',
  '{ Modificador Implícito }',
  'Intimida inimigos em sua presença ao matar',
  '--------',
  '{ Modificador de Prefixo (Nível: 1) — Dano, Elemental, Fogo, Ataque }',
  'Adiciona de 41(35-48) a 70(60-80) de dano de fogo',
  '{ Modificador de Prefixo (Nível: 1) — Dano, Elemental, Raio, Ataque }',
  'Adiciona de 3(1-5) a 51(40-60) de dano elétrico',
  '{ Modificador de Prefixo (Nível: 1) — Dano, Físico, Ataque }',
  'Dano físico aumentado em 76(70-80)%',
  '{ Modificador de Sufixo (Nível: 1) — Crítico }',
  'Chance de golpe crítico aumentada em 32(28-35)%',
  '{ Modificador de Sufixo (Nível: 1) — Atributo }',
  '+29(25-30) à Força'
].join('\n');

const ASTRAMENTIS = [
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
].join('\n');

const ORBE_REAL = [
  'Classe do Item: Moedas Empilháveis',
  'Raridade: Moeda',
  'Orbe Real',
  '--------',
  'Tamanho da Pilha: 3/10',
  '--------',
  'Melhora um item Mágico para Raro, adicionando 1 modificador'
].join('\n');

const TEXTOS = {
  'A Farpa do Apocalipse (TEXTO REAL do jogo)': FARPA_REAL,
  'B Fome Matanca (formato avancado, valores reais)': FOME_AVANCADA,
  'C Astramentis': ASTRAMENTIS,
  'D Orbe Real': ORBE_REAL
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
    log('parser ->', { nome: item.nome, base: item.base, ilvl: item.ilvl, modificadores: item.modificadores });
    const dados = { nome: item.nome, base: item.base, classe: item.classe, raridade: item.raridade, ilvl: item.ilvl, modificadores: item.modificadores };
    const r = await handlers['preco:item'](null, dados);
    if (r && r.ok) {
      log('preco:item -> ok | mediana ' + r.grupo.mediana + ' ' + r.grupo.moeda + ' (n=' + r.grupo.n + ', faixa ' + r.grupo.menor + '-' + r.grupo.maior + ') | total ' + r.totalEncontrados + ' | parcial=' + r.parcial + ' | mods ' + r.modsCasados + '/' + r.modsTotal);
      log('mods casados:', JSON.stringify(r.mods));
      log('anuncios recebidos: ' + (r.anuncios || []).length);
      for (const a of (r.anuncios || []).slice(0, 5)) {
        log('  anuncio: ' + a.preco.amount + ' ' + a.preco.currency + ' | ' + (a.nome || a.base) + ' | ilvl ' + a.ilvl + ' | ' + a.indexado + ' | parecidos ' + a.parecidos + '/' + (r.mods || []).length);
      }
    } else {
      log('preco:item ->', r);
    }
    log(r && r.ok ? 'RESULTADO: OK' : 'RESULTADO: FALHOU');
  }
  fs.writeFileSync(SAIDA, linhas.join('\n'), 'utf8');
  console.log('saida gravada em ' + SAIDA);
})().catch((e) => {
  linhas.push('ERRO FATAL: ' + (e && e.stack || e));
  try { fs.writeFileSync(SAIDA, linhas.join('\n'), 'utf8'); } catch (_) {}
  console.error(e);
});
