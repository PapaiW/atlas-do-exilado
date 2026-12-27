// Reparar o mapa de icones (assets/icones.json) — 0.33.0.
//
// O defeito: as chaves em portugues do mapa apontavam para arquivos
// com nome traduzido na poe2wiki (ex.: Anel_Prismatico_inventory_
// icon.png), que NAO existem — a wiki guarda os arquivos com o nome
// em ingles do item. Resultado: todo item capturado em PT ficava
// sem arte no paper-doll (o <img> falhava e era escondido).
//
// O reparo reaponta cada chave PT para a URL da chave EN do MESMO
// item. O pareamento PT->EN sai dos catalogos oficiais do trade
// (atlas-catalogos.json, o cache que o proprio app baixa), com
// duas fontes, nesta ordem:
//  1. Grupos SEM delecoes entre BR e EN (moedas, frascos/patuas,
//     joias, mapas, santuario, wombgift): mesmo tamanho e mesma
//     sequencia de tipos de entrada — o pareamento posicional e
//     forcado, sem ambiguidade.
//  2. Tabela de pares verificados um a um (abaixo), conferidos no
//     metabot.gg (dados extraidos do cliente do jogo) e contra o
//     implicito escrito na propria peca.
// Os grupos COM delecoes (armas, armaduras, acessorios, gemas) NAO
// sao pareados por posicao: uma delecao desloca todos os pares
// seguintes do bloco e o icone sairia ERRADO (provado: o zip
// ingenuo pareava "Besta Gravada" com "Painted Crossbow"). Nesses
// grupos, so entra o que estiver na tabela verificada.
//
// Uso: node tools\reparar-icones.cjs   (faz backup antes de gravar)
const fs = require('node:fs');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..');
const CAMINHO_MAPA = path.join(RAIZ, 'assets', 'icones.json');
const CAMINHO_CATALOGOS = path.join(process.env.APPDATA || '', 'atlas-do-exilado', 'atlas-catalogos.json');

function norm(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
}

const VERIFICADOS = {
  'besta gravada': 'engraved crossbow',       // implicito "Carrega 1 seta adicional"; wiki: renomeado de Expert Varnished Crossbow (o arquivo continua Varnished_Crossbow)
  'armadura de sacana': 'dastard armour',     // 303/276, +(60-80) de vida; wiki: renomeado de Expert Rogue Armour (arquivo Rogue_Armour)
  'amuleto de heliotropio': 'bloodstone amulet', // implicito +(30-40) de vida
  'anel prismatico': 'prismatic ring',        // implicito +% a todas as resistencias elementais
  'cinto de couro cru': 'rawhide belt',
  'anel de topazio': 'topaz ring',            // implicito +% resistencia a dano eletrico
  'elmo grande elite': 'elite greathelm',
  'ataduras furtivas': 'furtive wraps'
};

function main() {
  const mapa = JSON.parse(fs.readFileSync(CAMINHO_MAPA, 'utf8'));
  const cat = JSON.parse(fs.readFileSync(CAMINHO_CATALOGOS, 'utf8'));
  const br = {}, en = {};
  for (const g of cat.itemsBr.result || []) br[g.id] = g;
  for (const g of cat.itemsEn.result || []) en[g.id] = g;
  const pares = {};
  for (const gid of Object.keys(br)) {
    const eb = (br[gid] && br[gid].entries) || [];
    const ee = (en[gid] && en[gid].entries) || [];
    const fb = eb.map((e) => (e.name ? 'U' : 'B')).join(',');
    const fe = ee.map((e) => (e.name ? 'U' : 'B')).join(',');
    if (eb.length !== ee.length || fb !== fe) continue; // grupo com delecoes: nao pareia
    eb.forEach((b, i) => {
      for (const campo of ['name', 'type']) {
        const pb = norm(b[campo]), pe = norm(ee[i][campo]);
        if (pb && pe && pb !== pe) pares[pb] = pe;
      }
    });
  }
  Object.assign(pares, VERIFICADOS);
  let mudou = 0, adicionou = 0;
  for (const [k, v] of Object.entries(pares)) {
    if (!(v in mapa)) continue;
    if (k in mapa && mapa[k] !== mapa[v]) { mapa[k] = mapa[v]; mudou++; }
    else if (!(k in mapa)) { mapa[k] = mapa[v]; adicionou++; }
  }
  const backup = CAMINHO_MAPA + '.bak-reparo';
  if (!fs.existsSync(backup)) fs.copyFileSync(CAMINHO_MAPA, backup);
  fs.writeFileSync(CAMINHO_MAPA, JSON.stringify(mapa));
  console.log('reparar-icones: ' + mudou + ' reapontadas, ' + adicionou + ' adicionadas, backup em ' + backup);
}
main();
