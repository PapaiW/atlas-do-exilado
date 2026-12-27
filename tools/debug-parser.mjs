// Debug do parser: roda src/item.mjs (analisarItem) num texto fiel de
// item do PoE2 PT e imprime os modificadores extraidos.
import { analisarItem } from '../src/item.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const SAIDA = path.join(path.dirname(fileURLToPath(import.meta.url)), 'logs', 'debug-parser.log');
const linhas = [];
const log = (...a) => { const s = a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '); linhas.push(s); console.log(s); };

const FOME = [
  'Classe do Item: Espadas de Duas Mãos',
  'Raridade: Raro',
  'Fome Matança',
  'Espada Longa Pavorosa',
  '--------',
  'Dano Físico: 84 a 156',
  'Dano de Fogo: 41 a 70',
  'Dano Elétrico: 3 a 51',
  'Chance de Golpe Crítico: 5,00%',
  'Ataques por Segundo: 1,40',
  'Alcance da Arma: 1,3 m',
  '--------',
  'Requisitos:',
  'Nível: 67',
  'For: 104',
  '--------',
  'Nível do Item: 67',
  '--------',
  'Intimida inimigos em sua presença ao matar',
  '--------',
  'Adiciona de 3 a 51 de dano elétrico',
  'Adiciona de 41 a 70 de dano de fogo',
  'Dano físico aumentado em 76%',
  'Chance de golpe crítico aumentada em 32%',
  '+29 à Força',
  '--------',
  'Você não pode usar este item. Seus efeitos serão ignorados'
].join('\n');

try {
  const item = analisarItem(FOME);
  log('nome:', item.nome, '| base:', item.base, '| ilvl:', item.ilvl);
  log('modificadores (' + item.modificadores.length + '):');
  for (const m of item.modificadores) log('  -', JSON.stringify(m));
} catch (e) { log('ERRO', e && e.stack || e); }
fs.mkdirSync(path.dirname(SAIDA), { recursive: true });
fs.writeFileSync(SAIDA, linhas.join('\n'), 'utf8');
