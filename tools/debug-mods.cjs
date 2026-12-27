// Debug do casamento de modificadores: copias fieis das funcoes de
// electron/main.cjs (normTxt, padraoParaRegex, montarIndices,
// casarModificador) rodando contra o cache de catalogos do app.
const fs = require('node:fs');
const path = require('node:path');
const SAIDA = path.join(__dirname, 'logs', 'debug-mods.log');
const linhas = [];
function log(...a) { const s = a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '); linhas.push(s); console.log(s); }
function salvar() { try { fs.mkdirSync(path.dirname(SAIDA), { recursive: true }); fs.writeFileSync(SAIDA, linhas.join('\n'), 'utf8'); } catch {} }

function normTxt(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
function padraoParaRegex(texto) {
  let variante = null;
  let t = String(texto || '');
  const mVar = t.match(/\((local|global)\)\s*$/i);
  if (mVar) { variante = mVar[1].toLowerCase(); t = t.replace(/\((local|global)\)\s*$/i, ''); }
  const norm = normTxt(t).replace(/^\+/, '');
  const partes = norm.split('#');
  let fonte = '^';
  partes.forEach((p, i) => {
    fonte += p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (i < partes.length - 1) fonte += '([0-9]+(?:[.,][0-9]+)?)';
  });
  fonte += '$';
  return { regex: new RegExp(fonte), variante };
}
function montarIndices(bruto) {
  const bases = new Map();
  const adicionar = (chave, valor) => { if (!chave) return; if (!bases.has(chave)) bases.set(chave, []); bases.get(chave).push(valor); };
  for (const dominio of ['br', 'en']) {
    const items = dominio === 'br' ? bruto.itemsBr : bruto.itemsEn;
    for (const grupo of (items.result || [])) {
      for (const e of (grupo.entries || [])) {
        if (!e.type) continue;
        if (e.name) { adicionar(normTxt(e.name), { tipo: e.type, nome: e.name, dominio, unico: true }); adicionar(normTxt(e.type), { tipo: e.type, nome: null, dominio, unico: false }); }
        else adicionar(normTxt(e.type), { tipo: e.type, nome: null, dominio, unico: false });
      }
    }
  }
  const GRUPOS_STATS = ['explicit', 'implicit', 'crafted', 'enchant', 'rune', 'desecrated', 'fractured'];
  const padroes = [];
  for (const dominio of ['br', 'en']) {
    const stats = dominio === 'br' ? bruto.statsBr : bruto.statsEn;
    for (const gid of GRUPOS_STATS) {
      const grupo = (stats.result || []).find((g) => g.id === gid);
      if (!grupo) continue;
      for (const e of (grupo.entries || [])) {
        if (!e.id || !e.text || !e.text.includes('#')) continue;
        const p = padraoParaRegex(e.text);
        padroes.push({ id: e.id, grupo: gid, regex: p.regex, variante: p.variante });
      }
    }
  }
  return { bases, padroes };
}
let catalogos = null;
function casarModificador(linha, prefereLocal) {
  let l = String(linha || '').trim().replace(/\s*\([^)]*\)\s*$/, '').replace(/^\+/, '').trim();
  if (!l || !/[0-9]/.test(l)) return null;
  const norm = normTxt(l).replace(/ em todos os /g, ' a todos os ');
  let melhor = null;
  let melhorRank = 99;
  for (const p of catalogos.padroes) {
    const m = p.regex.exec(norm);
    if (!m) continue;
    let rank;
    if (p.variante === 'local') rank = prefereLocal ? 0 : 2;
    else if (p.variante === 'global') rank = prefereLocal ? 2 : 0;
    else rank = 1;
    if (rank < melhorRank) {
      const vals = m.slice(1).map((v) => parseFloat(String(v).replace(',', '.')));
      const valor = vals.length > 1 ? vals.reduce((a, b) => a + b, 0) / vals.length : vals[0];
      melhor = { id: p.id, grupo: p.grupo, variante: p.variante, valor, linha: String(linha) };
      melhorRank = rank;
      if (rank === 0) break;
    }
  }
  return melhor;
}

try {
  const bruto = JSON.parse(fs.readFileSync('C:\\Users\\wesll\\AppData\\Roaming\\atlas-do-exilado\\atlas-catalogos.json', 'utf8'));
  catalogos = montarIndices(bruto);
  log('padroes:', catalogos.padroes.length, 'bases:', catalogos.bases.size);
  const CASOS = [
    'Intimida inimigos em sua presença ao matar',
    'Adiciona de 3 a 51 de dano elétrico',
    'Adiciona de 41 a 70 de dano de fogo',
    'Dano físico aumentado em 76%',
    'Chance de golpe crítico aumentada em 32%',
    '+29 à Força',
    'Dano Físico: 84 a 156',
    'Dano de Fogo: 41 a 70',
    'Dano Elétrico: 3 a 51',
    'Chance de Golpe Crítico: 5,00%',
    'Ataques por Segundo: 1,40',
    'Alcance da Arma: 1,3 m',
    'Você não pode usar este item. Seus efeitos serão ignorados',
    'Adiciona de 31 a 58 de Dano Físico',
    'Dano Físico aumentado em 94%',
    'Velocidade de Ataque aumentada em 11%',
    '+38 à Destreza'
  ];
  for (const linha of CASOS) {
    const r = casarModificador(linha, true);
    log(JSON.stringify(linha), '=>', r ? (r.id + ' valor=' + r.valor + ' grupo=' + r.grupo + ' var=' + r.variante) : 'SEM MATCH');
  }
} catch (e) {
  log('ERRO FATAL', e && e.stack || e);
}
salvar();
