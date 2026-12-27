// ============================================================
// Atlas do Exilado — correcao da Auditoria 2, ETAPA 5
// B38 (aljava != escudo; compatibilidade por familia da arma),
// B21 (liga diferente e joia sem encaixe fora da soma) e
// B50 (so a linha marcada "(rune)" e efeito de runa).
// Extrai as funcoes puras REAIS de src/main.mjs (por nome, com
// balanceamento de chaves) e usa o analisarItem REAL de
// src/item.mjs. Itens 100% ficticios, textos no formato do jogo.
// Uso: node tools\teste-correcao2-etapa5.cjs
// ============================================================
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');

let resultados = 0, falhas = 0;
function ok(cond, nome) {
  resultados++;
  if (cond) console.log('  ok  ' + nome);
  else { falhas++; console.log('  FALHOU  ' + nome); }
}

// Extrator com mini-lexer: ignora chaves dentro de strings,
// templates, comentarios e regex (a contagem ingenua quebrava
// em padroes como s.startsWith('{') e regex com chaves).
function extrairFuncao(src, nome) {
  const ini = src.indexOf('function ' + nome + '(');
  if (ini < 0) throw new Error('funcao nao encontrada: ' + nome);
  const abre = src.indexOf('{', ini);
  let prof = 0, i = abre;
  let estado = 'codigo';
  const tplPilha = [];
  let prev = '', palavra = '';
  const PALAVRAS_REGEX = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'case', 'delete', 'void', 'new']);
  while (i < src.length) {
    const ch = src[i], nx = src[i + 1];
    if (estado === 'lc') { if (ch === '\n') estado = 'codigo'; i++; continue; }
    if (estado === 'bc') { if (ch === '*' && nx === '/') { estado = 'codigo'; i += 2; } else i++; continue; }
    if (estado === 'sq') { if (ch === '\\') i += 2; else { if (ch === "'") estado = 'codigo'; i++; } continue; }
    if (estado === 'dq') { if (ch === '\\') i += 2; else { if (ch === '"') estado = 'codigo'; i++; } continue; }
    if (estado === 'regexClasse') { if (ch === '\\') i += 2; else { if (ch === ']') estado = 'regex'; i++; } continue; }
    if (estado === 'regex') { if (ch === '\\') i += 2; else if (ch === '[') { estado = 'regexClasse'; i++; } else if (ch === '/') { estado = 'codigo'; i++; } else i++; continue; }
    if (estado === 'tpl') {
      if (ch === '\\') { i += 2; continue; }
      if (ch === '`') { estado = 'codigo'; i++; continue; }
      if (ch === '$' && nx === '{') { tplPilha.push(prof); prof++; estado = 'codigo'; i += 2; continue; }
      i++; continue;
    }
    if (ch === '/' && nx === '/') { estado = 'lc'; i += 2; continue; }
    if (ch === '/' && nx === '*') { estado = 'bc'; i += 2; continue; }
    if (ch === "'") { estado = 'sq'; i++; prev = ch; continue; }
    if (ch === '"') { estado = 'dq'; i++; prev = ch; continue; }
    if (ch === '`') { estado = 'tpl'; i++; prev = ch; continue; }
    if (ch === '/' && (/[(,=!:&|?;{[\]]/.test(prev) || PALAVRAS_REGEX.has(palavra))) { estado = 'regex'; i++; continue; }
    if (ch === '{') { prof++; i++; prev = '{'; palavra = ''; continue; }
    if (ch === '}') {
      prof--; i++;
      if (prof === 0) return src.slice(ini, i);
      if (tplPilha.length && prof === tplPilha[tplPilha.length - 1]) { tplPilha.pop(); estado = 'tpl'; }
      prev = '}'; palavra = ''; continue;
    }
    if (/[A-Za-z_$]/.test(ch)) { palavra += ch; prev = ch; i++; continue; }
    if (!/\s/.test(ch)) { prev = ch; if (!/[0-9]/.test(ch)) palavra = ''; }
    i++;
  }
  throw new Error('fim inesperado extraindo ' + nome);
}

(async () => {
  const itemMod = await import(pathToFileURL(path.join(__dirname, '..', 'src', 'item.mjs')).href);
  const srcMain = fs.readFileSync(path.join(__dirname, '..', 'src', 'main.mjs'), 'utf8');
  const nomes = ['normIcone', 'slotDaPeca', 'totaisDaPeca', 'baseEfetiva', 'familiaOffhand', 'ehArco', 'armaSemOffhand', 'offhandAtiva', 'pecasAtivas', 'somarTotais', 'runasDaPeca', 'ehDuasMaos'];
  const codigo = nomes.map((n) => extrairFuncao(srcMain, n)).join('\n');
  const ctx = {
    analisarItem: itemMod.analisarItem,
    derivarBaseMagica: itemMod.derivarBaseMagica,
    config: { liga: 'Liga A' },
    console
  };
  vm.createContext(ctx);
  vm.runInContext(codigo + '\n;this.__t = { slotDaPeca, familiaOffhand, offhandAtiva, pecasAtivas, somarTotais, runasDaPeca };', ctx);
  const t = ctx.__t;

  const texto = (classe, nome, base, mods) => ['Classe do Item: ' + classe, 'Raridade: Raro', nome, base, '--------', 'Nivel do Item: 70', '--------', ...(mods || [])].join('\r\n');
  const RES_FOGO_30 = '+30% à resistência a dano de fogo';
  const arco = { nome: 'Arco Teste', classe: 'Arcos', texto: texto('Arcos', 'Arco Teste', 'Arco Curto', []) };
  const besta = { nome: 'Besta Teste', classe: 'Bestas', texto: texto('Bestas', 'Besta Teste', 'Besta Gravada', []) };
  const espada = { nome: 'Espada Teste', classe: 'Espadas de Uma Mao', texto: texto('Espadas de Uma Mao', 'Espada Teste', 'Lammina Simples', []) };
  const aljava = { nome: 'Aljava Teste', classe: 'Aljavas', texto: texto('Aljavas', 'Aljava Teste', 'Aljava Leve', [RES_FOGO_30]) };
  const escudo = { nome: 'Escudo Teste', classe: 'Escudos', texto: texto('Escudos', 'Escudo Teste', 'Escudo de Madeira', [RES_FOGO_30]) };
  const joia = { nome: 'Joia Teste', classe: 'Joias', texto: texto('Joias', 'Joia Teste', 'Safira', [RES_FOGO_30]) };
  const elmoA = { nome: 'Elmo Liga A', classe: 'Elmos', liga: 'Liga A', texto: texto('Elmos', 'Elmo Liga A', 'Elmo de Ferro', [RES_FOGO_30]) };
  const elmoB = { nome: 'Elmo Liga B', classe: 'Elmos', liga: 'Liga B', texto: texto('Elmos', 'Elmo Liga B', 'Elmo de Ferro', [RES_FOGO_30]) };
  const elmoSem = { nome: 'Elmo Antigo', classe: 'Elmos', texto: texto('Elmos', 'Elmo Antigo', 'Elmo de Ferro', [RES_FOGO_30]) };

  console.log('== B38: aljava separada do escudo, compatibilidade por arma ==');
  ok(t.familiaOffhand(aljava) === 'aljava' && t.familiaOffhand(escudo) === 'escudo', 'B38 familia distingue aljava de escudo');
  ok(t.somarTotais([arco, aljava]).fogo === 30, 'B38 arco + aljava: a aljava SOMA (nao e descartada como escudo)');
  ok(t.somarTotais([arco, escudo]).fogo === 0, 'B38 arco + escudo: escudo nao equipa com arco, fora da soma');
  ok(t.somarTotais([besta, escudo]).fogo === 0, 'B38 besta + escudo: besta nao aceita mao secundaria, fora da soma');
  ok(t.somarTotais([besta, aljava]).fogo === 0, 'B38 besta + aljava: fora da soma');
  ok(t.somarTotais([espada, escudo]).fogo === 30, 'B38 espada de uma mao + escudo: soma');
  ok(t.somarTotais([espada, aljava]).fogo === 0, 'B38 espada + aljava: aljava so funciona com arco, fora da soma');
  ok(t.somarTotais([escudo]).fogo === 30, 'B38 sem arma capturada ainda, a mao secundaria conta (captura um a um)');

  console.log('== B21: liga e joia fora da soma ==');
  ok(t.somarTotais([elmoA]).fogo === 30, 'B21 peca da liga atual soma');
  ok(t.somarTotais([elmoB]).fogo === 0, 'B21 peca de OUTRA liga nao soma');
  ok(t.somarTotais([elmoSem]).fogo === 30, 'B21 peca antiga sem liga registrada continua somando');
  ok(t.somarTotais([joia]).fogo === 0, 'B21 joia da lista NAO soma (sem encaixe conhecido)');
  ok(t.somarTotais([elmoA, joia, elmoB]).fogo === 30, 'B21 combinacao: so a peca ativa da liga atual entra');

  console.log('== B50: runa so na linha marcada (rune) ==');
  const nomeRuna = { nome: 'Pesadelo da Runa', texto: texto('Bestas', 'Pesadelo da Runa', 'Besta Gravada', ['Dano fisico aumentado em 10%']) };
  ok(t.runasDaPeca(nomeRuna).length === 0, 'B50 nome terminado em "da Runa" NAO vira efeito de runa');
  const comRuna = { nome: 'Besta Teste', texto: ['Classe do Item: Bestas', 'Raridade: Raro', 'Besta Teste', 'Besta Gravada', '--------', 'Encaixes: S S ', '--------', 'Nivel do Item: 70', '--------', 'Dano fisico aumentado em 36% (rune)', '--------', '{ Modificador Implicito }', 'Carrega 1 seta adicional'].join('\r\n') };
  const rr = t.runasDaPeca(comRuna);
  ok(rr.length === 1 && rr[0] === 'Dano fisico aumentado em 36%', 'B50 linha marcada (rune) conta, sem o marcador no texto exibido');
  const nomeRunaComRuna = { nome: 'Pesadelo da Runa', texto: comRuna.texto.replace('Besta Teste', 'Pesadelo da Runa') };
  ok(t.runasDaPeca(nomeRunaComRuna).length === 1, 'B50 nome com Runa + runa de verdade: so a de verdade conta');

  console.log('');
  console.log('ETAPA 5: ' + resultados + ' verificacoes, ' + falhas + ' falha(s)');
  console.log(falhas ? 'HOUVE FALHAS' : 'TUDO OK');
  process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
