// Reparo dos icones das moedas Maior/Perfeita do Bau (0.44.1).
// Regra (diretriz 19): variante sem arte propria verificavel na
// poe2wiki -> aponta para a URL verificada da moeda base (o jogo
// usa a mesma arte da base; o nivel aparece como selo romano no
// app). Passos por variante Greater/Perfect do catalogo de 36:
// 1) Se a URL atual da variante devolve PNG de verdade, mantem.
// 2) Senao, deriva a moeda base (tira o prefixo Greater/Perfect),
//    verifica a URL da base e aponta as chaves EN e PT da
//    variante para ela.
// Faz backup de assets/icones.json (.bak-0441) antes de gravar.
const fs = require('fs');
const path = require('path');
const https = require('https');

const raiz = path.join(__dirname, '..');
const arqIcones = path.join(raiz, 'assets', 'icones.json');
const arqCatalogo = path.join(raiz, 'assets', 'moedas-catalogo.json');

// Mesma normalizacao de src/main.mjs (normIcone).
function norm(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
}

function verificaPng(url) {
  return new Promise((resolve) => {
    const req = https.get(url, { headers: { 'User-Agent': 'AtlasDoExilado/0.44.1' } }, (res) => {
      const tipo = String(res.headers['content-type'] || '');
      res.resume();
      resolve(res.statusCode === 200 && /png|image/i.test(tipo) ? tipo : null);
    });
    req.on('error', () => resolve(null));
    req.setTimeout(15000, () => { req.destroy(); resolve(null); });
  });
}

(async () => {
  const mapa = JSON.parse(fs.readFileSync(arqIcones, 'utf8'));
  const catalogo = JSON.parse(fs.readFileSync(arqCatalogo, 'utf8'));
  const backup = arqIcones + '.bak-0441';
  if (!fs.existsSync(backup)) fs.copyFileSync(arqIcones, backup);
  const variantes = catalogo.filter((m) => /^(Greater|Perfect) /.test(m.en));
  console.log('variantes Maior/Perfeita no catalogo:', variantes.length);
  let mantidas = 0;
  let apontadas = 0;
  const falhas = [];
  for (const m of variantes) {
    const kEn = norm(m.en);
    const kPt = norm(m.pt);
    const atual = mapa[kEn] || mapa[kPt] || '';
    if (atual && (await verificaPng(atual))) {
      mantidas++;
      console.log('OK proprio :', m.en, '->', atual);
      continue;
    }
    const base = m.en.replace(/^(Greater|Perfect) /, '');
    const urlBase = mapa[norm(base)] || '';
    if (urlBase && (await verificaPng(urlBase))) {
      mapa[kEn] = urlBase;
      mapa[kPt] = urlBase;
      apontadas++;
      console.log('BASE       :', m.en, '->', urlBase);
    } else {
      falhas.push(m.en);
      console.log('SEM PAR    :', m.en);
    }
  }
  fs.writeFileSync(arqIcones, JSON.stringify(mapa));
  console.log('resumo: mantidas', mantidas, '| apontadas para a base', apontadas, '| falhas', falhas.length, falhas.join('; '));
})();
