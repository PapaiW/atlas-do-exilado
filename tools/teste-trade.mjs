// Teste da 0.3.0 (rodar com: node tools\teste-trade.mjs)
// 1) Regal Orb no endpoint exchange (Currency) do poe.ninja.
// 2) Busca de besta rara parecida na API oficial de trade (trade2) + estimativa.
const LIGA = 'Conquerors of Wraeclast';
const UA = { 'User-Agent': 'AtlasDoExilado/0.3.0-teste' };

const ov = await (await fetch('https://poe.ninja/poe2/api/economy/exchange/current/overview?league=' + encodeURIComponent(LIGA) + '&type=Currency', { headers: UA })).json();
const nomePorId = new Map((ov.items || []).map((i) => [i.id, i.name]));
const achar = (nome) => (ov.lines || []).find((l) => (l.name || nomePorId.get(l.id)) === nome);
const regal = achar('Regal Orb');
const alc = achar('Orb of Alchemy');
const exaltPorDivine = ov.core.rates.exalted;
console.log('core.primary =', ov.core.primary, '| rates =', JSON.stringify(ov.core.rates));
console.log('Regal Orb primaryValue =', regal ? regal.primaryValue : 'NAO ENCONTRADO');
console.log('Regal Orb em Exalted =', regal ? (regal.primaryValue * exaltPorDivine).toFixed(4) : '-');
const taxas = {
  exalted: 1,
  divine: exaltPorDivine,
  chaos: exaltPorDivine / ov.core.rates.chaos,
  alchemy: alc ? alc.primaryValue * exaltPorDivine : null,
  regal: regal ? regal.primaryValue * exaltPorDivine : null
};
console.log('taxas (Exalted por unidade) =', JSON.stringify(taxas));

const dpsTotal = (87 + 172) / 2 * 1.65;
function corpo(dpsMin, apsMin) {
  const eq = {};
  if (dpsMin != null) eq.dps = { min: dpsMin };
  if (apsMin != null) eq.aps = { min: apsMin };
  const filtros = { type_filters: { filters: { rarity: { option: 'rare' }, category: { option: 'weapon.crossbow' } } } };
  if (Object.keys(eq).length) filtros.equipment_filters = { filters: eq };
  return { query: { status: { option: 'online' }, stats: [{ type: 'and', filters: [] }], filters: filtros }, sort: { price: 'asc' } };
}
async function buscar(rotulo, c) {
  const r = await fetch('https://www.pathofexile.com/api/trade2/search/poe2/' + encodeURIComponent(LIGA), { method: 'POST', headers: { ...UA, 'Content-Type': 'application/json' }, body: JSON.stringify(c) });
  console.log('busca', rotulo, '-> status', r.status);
  if (!r.ok) { console.log('  erro:', (await r.text()).slice(0, 300)); return null; }
  const j = await r.json();
  console.log('  total =', j.total, '| ids retornados =', (j.result || []).length);
  if (!j.result || !j.result.length) return null;
  const f = await fetch('https://www.pathofexile.com/api/trade2/fetch/' + j.result.slice(0, 10).join(',') + '?query=' + j.id, { headers: UA });
  console.log('  fetch -> status', f.status);
  if (!f.ok) return null;
  const fj = await f.json();
  const valores = [];
  for (const e of (fj.result || [])) {
    const p = e && e.listing && e.listing.price;
    if (!p) continue;
    const t = taxas[String(p.currency).toLowerCase()];
    if (t == null) { console.log('  moeda sem taxa:', p.currency, p.amount); continue; }
    valores.push(p.amount * t);
  }
  valores.sort((a, b) => a - b);
  if (!valores.length) { console.log('  sem precos convertiveis'); return null; }
  const meio = Math.floor(valores.length / 2);
  const mediana = valores.length % 2 ? valores[meio] : (valores[meio - 1] + valores[meio]) / 2;
  console.log('  precos (Exalted):', valores.map((v) => Math.round(v * 100) / 100).join(', '));
  console.log('  => n =', valores.length, '| menor =', valores[0].toFixed(2), '| mediana =', mediana.toFixed(2), 'Exalted');
  return mediana;
}
console.log('DPS do exemplo (87-172 @ 1.65) =', dpsTotal.toFixed(1));
let m = await buscar('nivel 1 (dps>=85%, aps>=1.49)', corpo(Math.round(dpsTotal * 0.85), 1.49));
if (m == null) { await new Promise((r) => setTimeout(r, 600)); m = await buscar('nivel 2 (dps>=70%)', corpo(Math.round(dpsTotal * 0.7), null)); }
if (m == null) { await new Promise((r) => setTimeout(r, 600)); m = await buscar('nivel 3 (so categoria)', corpo(null, null)); }
console.log(m == null ? 'RESULTADO: nenhum nivel retornou estimativa' : 'RESULTADO: estimativa ok');
