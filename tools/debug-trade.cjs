// Debug: busca anuncios de uma base no trade oficial e imprime os textos
// de modificadores como a API os devolve (mesma renderizacao do jogo).
const fs = require('node:fs');
const path = require('node:path');
const SAIDA = path.join(__dirname, 'logs', 'debug-trade.log');
const linhas = [];
function log(...a) { const s = a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x, null, 1))).join(' '); linhas.push(s); console.log(s); }
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const LIGA = 'Conquerors of Wraeclast';
const DOM = 'https://br.pathofexile.com';
const UA = { 'User-Agent': 'AtlasDoExilado/debug' };
(async () => {
  const corpo = { query: { type: 'Espada Longa Pavorosa', status: { option: 'online' }, filters: { type_filters: { filters: { rarity: { option: 'rare' } } } } }, sort: { price: 'asc' } };
  const resp = await fetch(DOM + '/api/trade2/search/poe2/' + encodeURIComponent(LIGA), { method: 'POST', headers: { ...UA, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
  log('search status', resp.status, 'rate', resp.headers.get('x-rate-limit-ip-state'));
  const busca = await resp.json();
  log('total', busca.total, 'query', busca.id);
  const ids = (busca.result || []).slice(0, 6);
  await dormir(1200);
  const r2 = await fetch(DOM + '/api/trade2/fetch/' + ids.join(',') + '?query=' + encodeURIComponent(busca.id), { headers: UA });
  log('fetch status', r2.status);
  const dados = await r2.json();
  for (const e of (dados.result || [])) {
    const it = e.item || {};
    const p = (e.listing && e.listing.price) || {};
    log('---', it.name, '|', it.typeLine, '| ilvl', it.ilvl, '| preco', p.amount, p.currency, '| indexado', e.listing && e.listing.indexed);
    log('  implicitMods:', it.implicitMods || []);
    log('  explicitMods:', it.explicitMods || []);
    log('  extended.mods:', it.extended && it.extended.mods);
    const props = (it.properties || []).map((x) => x.name + '=' + (x.values || []).map((v) => v[0]).join('/'));
    log('  properties:', props);
  }
  fs.mkdirSync(path.dirname(SAIDA), { recursive: true });
  fs.writeFileSync(SAIDA, linhas.join('\n'), 'utf8');
})().catch((e) => { log('ERRO', e && e.stack || e); try { fs.writeFileSync(SAIDA, linhas.join('\n'), 'utf8'); } catch {} });
