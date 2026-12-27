// Diagnostico da Regal Orb: estrutura do overview + simulacao do caminho do app
// (extracao do nome pelo parser + busca no mapa do exchange), nos dois idiomas.
import fs from 'node:fs';
const ov = JSON.parse(fs.readFileSync(new URL('./currency-overview.json', import.meta.url), 'utf8'));
console.log('chaves do overview:', Object.keys(ov).join(', '));
console.log('primeira linha:', JSON.stringify(ov.lines[0]).slice(0, 300));
console.log('items[0]:', JSON.stringify((ov.items || [])[0]));
const nomePorId = new Map();
for (const it of (ov.items || [])) if (it && it.id) nomePorId.set(it.id, it.name);
for (const it of ((ov.core || {}).items || [])) if (it && it.id) nomePorId.set(it.id, it.name);
const core = ov.core || {};
const fExalt = core.rates.exalted;
const mapa = new Map();
for (const linha of (ov.lines || [])) {
  const nome = linha.name || nomePorId.get(linha.id);
  if (!nome || linha.primaryValue == null) continue;
  mapa.set(String(nome).toLowerCase(), { nome, exalt: linha.primaryValue * fExalt });
}
console.log('total no mapa:', mapa.size);
console.log('mapa["regal orb"] =', JSON.stringify(mapa.get('regal orb')));

// Extracao de nome igual a do parser (item.mjs): linhas apos "Raridade:" ate o separador.
function extrairNome(texto) {
  const linhas = String(texto).split(/\r?\n/);
  const idx = linhas.findIndex((l) => /^(?:Raridade|Rarity):/.test(l));
  if (idx < 0) return '';
  const depois = [];
  for (let i = idx + 1; i < linhas.length; i++) {
    const l = linhas[i].trim();
    if (!l) continue;
    if (l.startsWith('--------')) break;
    depois.push(l);
  }
  return depois[0] || '';
}
const exemplos = {
  'PT rotulos + nome EN (opcao dele)': 'Classe do Item: Moedas Empilhaveis\nRaridade: Moeda\nRegal Orb\n--------\nTamanho da Pilha: 1/10',
  'PT rotulos + nome PT': 'Classe do Item: Moedas Empilhaveis\nRaridade: Moeda\nOrbe Real\n--------\nTamanho da Pilha: 1/10',
  'EN completo': 'Item Class: Stackable Currency\nRarity: Currency\nRegal Orb\n--------\nStack Size: 1/10'
};
for (const [rotulo, texto] of Object.entries(exemplos)) {
  const nome = extrairNome(texto);
  const hit = mapa.get(nome.toLowerCase());
  console.log(rotulo, '=> nome extraido:', JSON.stringify(nome), '| direto no mapa:', hit ? hit.exalt.toFixed(4) + ' Exalted' : 'NAO');
}
