// Leitura do texto de item do Path of Exile 2 (português e inglês) e cálculo de DPS.
// Escrito do zero para o Atlas do Exilado.

function parseNum(s) {
  if (s == null) return null;
  const n = parseFloat(String(s).replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

function numSimples(s) {
  if (s == null) return null;
  const n = parseFloat(String(s).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

export function formatarNumero(n, casas = 2) {
  if (n == null || !Number.isFinite(n)) return '—';
  return n.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: casas });
}

const TRADUCOES = {
  'orbe divino': 'Divine Orb',
  'orbe exaltado': 'Exalted Orb',
  'orbe do caos': 'Chaos Orb',
  'orbe de alquimia': 'Orb of Alchemy',
  'orbe real': 'Regal Orb',
  'orbe régio': 'Regal Orb',
  'orbe vaal': 'Vaal Orb',
  'orbe de anulação': 'Orb of Annulment',
  'orbe de transmutação': 'Orb of Transmutation',
  'orbe de aumento': 'Orb of Augmentation',
  'orbe do acaso': 'Orb of Chance',
  'orbe de artífice': "Artificer's Orb",
  'orbe de joalheiro menor': "Lesser Jeweller's Orb",
  'orbe de joalheiro maior': "Greater Jeweller's Orb",
  'orbe de joalheiro perfeito': "Perfect Jeweller's Orb",
  'prisma de lapidário': "Gemcutter's Prism",
  'sucata de armeiro': "Armourer's Scrap",
  'pedra de amolar de ferreiro': "Blacksmith's Whetstone",
  'berloque de vidreiro': "Glassblower's Bauble",
  'espelho de kalandra': 'Mirror of Kalandra',
  'fragmento de espelho': 'Mirror Shard',
  'orbe de conflitos': 'Orb of Conflict',
  'gravador de arcanista': "Arcanist's Etcher",
  'pergaminho de sabedoria': 'Scroll of Wisdom'
};

export function traduzirNome(nome) {
  if (!nome) return null;
  return TRADUCOES[String(nome).toLowerCase().trim()] || null;
}

function faixa(linhas, rotulos) {
  for (const l of linhas) {
    const t = l.trim();
    for (const r of rotulos) {
      if (t.startsWith(r)) {
        const m = t.match(/(\d+(?:[.,]\d+)?)\s*(?:a|to|-)\s*(\d+(?:[.,]\d+)?)/);
        if (m) return { min: numSimples(m[1]), max: numSimples(m[2]) };
      }
    }
  }
  return null;
}

// Base de um item MAGICO (0.33.0): o texto copiado de item magico
// so traz UMA linha de nome ("Frasco de Vida Transcendental Caloroso
// do Aprendiz") — a base nao vem escrita separada como nos raros.
// Mas as descricoes avancadas nomeiam os afixos nas linhas de
// metadados ({ Modificador de Prefixo "Caloroso" ... } e
// { Modificador de Sufixo "do Aprendiz" ... }): nome - palavra do
// prefixo - frase do sufixo = base. Sem metadados, nao inventa:
// devolve ''. Em PT a ordem e Base + Prefixo + Sufixo; em EN,
// Prefixo + Base + Sufixo — por isso o sufixo sai do fim primeiro
// e a palavra do prefixo sai da ponta que sobrar (fim em PT,
// comeco em EN).
export function derivarBaseMagica(texto, nome) {
  let prefixo = '', sufixo = '';
  for (const l of String(texto || '').split(/\r?\n/)) {
    let m = l.match(/\{\s*(?:Modificador de Prefixo|Prefix Modifier)\s+"([^"]+)"/i);
    if (m) prefixo = m[1].trim();
    m = l.match(/\{\s*(?:Modificador de Sufixo|Suffix Modifier)\s+"([^"]+)"/i);
    if (m) sufixo = m[1].trim();
  }
  let r = String(nome || '').trim();
  if (!r || (!prefixo && !sufixo)) return '';
  if (sufixo) {
    const idx = r.toLowerCase().lastIndexOf(' ' + sufixo.toLowerCase());
    if (idx > 0) r = r.slice(0, idx).trim();
  }
  if (prefixo) {
    const palavra = prefixo.split(/\s+/)[0];
    const esc = palavra.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(' ' + esc + '$', 'i').test(r)) r = r.replace(new RegExp(' ' + esc + '$', 'i'), '').trim();
    else if (new RegExp('^' + esc + ' ', 'i').test(r)) r = r.replace(new RegExp('^' + esc + ' ', 'i'), '').trim();
  }
  return r && r !== String(nome || '').trim() ? r : '';
}

export function analisarItem(texto) {
  if (!texto || !String(texto).trim()) return null;
  const linhas = String(texto).split(/\r?\n/);
  let classe = '';
  let raridade = '';
  for (const l of linhas.slice(0, 8)) {
    let m = l.match(/^(?:Classe do Item|Item Class):\s*(.+)$/);
    if (m) classe = m[1].trim();
    m = l.match(/^(?:Raridade|Rarity):\s*(.+)$/);
    if (m) raridade = m[1].trim();
  }
  if (!classe && !raridade && !texto.includes('--------')) return null;

  let nome = '';
  let base = '';
  const idx = linhas.findIndex((l) => /^(?:Raridade|Rarity):/.test(l));
  if (idx >= 0) {
    const depois = [];
    for (let i = idx + 1; i < linhas.length; i++) {
      const l = linhas[i].trim();
      if (!l) continue;
      if (l.startsWith('--------')) break;
      depois.push(l);
    }
    nome = depois[0] || '';
    base = depois[1] || '';
  }
  // Item magico nao traz a linha da base: deriva dos metadados dos
  // afixos (0.33.0). So preenche quando a base veio vazia.
  if (!base && /mágico|magic/i.test(raridade)) {
    const derivada = derivarBaseMagica(texto, nome);
    if (derivada) base = derivada;
  }

  const fisico = faixa(linhas, ['Dano Físico:', 'Physical Damage:']);
  const fogo = faixa(linhas, ['Dano de Fogo:', 'Fire Damage:']);
  const frio = faixa(linhas, ['Dano de Gelo:', 'Dano de Frio:', 'Cold Damage:']);
  const raio = faixa(linhas, ['Dano de Raio:', 'Lightning Damage:']);
  const caos = faixa(linhas, ['Dano de Caos:', 'Chaos Damage:']);

  let aps = null;
  for (const l of linhas) {
    const m = l.match(/(?:Ataques por Segundo|Attacks per Second):\s*(\d+(?:[.,]\d+)?)/);
    if (m) { aps = numSimples(m[1]); break; }
  }

  const temDano = !!(fisico || fogo || frio || raio || caos);
  const ehArma = temDano && aps != null;

  // Nivel do item e linhas de modificadores: o texto copiado vem em secoes
  // separadas por -------- (cabecalho, propriedades, requisitos, nivel do
  // item, modificadores implicitos/explicitos, texto de sabor...). Guardamos
  // as linhas das secoes de modificadores para o preco por comparacao.
  let ilvl = null;
  const modificadores = [];
  // 0.42.0 (auditoria cruzada): as linhas de PROPRIEDADE de frasco/
  // patua nao tem a forma "Nome: valor" ("Recupera 1235 de Vida em
  // 3.50 Segundos", "Consome 10 de 75 Cargas ao Usar", "Atualmente
  // tem 0 Cargas") — quando a secao de propriedades so tinha linhas
  // assim (sem nenhum ':'), a regra antiga nao reconhecia a secao e
  // essas linhas vazavam para os modificadores, inflando a contagem
  // e podendo entrar na consulta de preco. Linha de propriedade de
  // frasco nunca e modificador, em nenhuma secao.
  const ehPropriedadeFrasco = (l) =>
    /^(?:Recupera|Recovers)\s+.+\s+(?:em|over)\s+[\d.,]+\s+(?:Segundos|Seconds)\b/i.test(l) ||
    /^(?:Consome|Uses)\s+\d+\s+(?:de|of)\s+\d+\s+(?:Cargas|Charges)\b/i.test(l) ||
    /^(?:Atualmente tem|Currently has)\s+\d+\s+(?:Cargas|Charges)\b/i.test(l);
  const secoes = String(texto).split(/^-{3,}\s*$/m)
    .map((s) => s.split(/\r?\n/).map((l) => l.trim()).filter(Boolean));
  secoes.forEach((sec, i) => {
    if (i === 0 || !sec.length) return; // cabecalho
    const primeira = sec[0] || '';
    if (sec.length === 1) {
      const mIlvl = primeira.match(/^(?:Nível do Item|Item Level):\s*(\d+)/);
      if (mIlvl) { ilvl = parseInt(mIlvl[1], 10); return; }
    }
    if (/^(?:Requisitos|Requer|Requirements|Requires):/.test(primeira)) return;
    if (/^(?:Encastes|Sockets):/.test(primeira)) return;
    if (i === 1 && (sec.some((l) => /:/.test(l)) || sec.some((l) => ehPropriedadeFrasco(l)))) return; // propriedades (dano, armadura, pilha, frasco...)
    for (const l of sec) {
      // Descricoes avancadas do jogo prefixam cada modificador com uma
      // linha de metadados "{ Modificador de Prefixo ... }": nao e
      // modificador de verdade. A linha de item inutilizavel tambem nao.
      if (l.startsWith('{')) continue;
      if (/não pode usar este item|can ?not use this item/i.test(l)) continue;
      if (ehPropriedadeFrasco(l)) continue;
      modificadores.push(l);
    }
  });

  return { nome, base, classe, raridade, fisico, fogo, frio, raio, caos, aps, ehArma, ilvl, modificadores, texto: String(texto) };
}

export function calcularDps(item) {
  if (!item || !item.ehArma) return null;
  const partes = [];
  const tipos = [
    ['Físico', item.fisico],
    ['Fogo', item.fogo],
    ['Gelo', item.frio],
    ['Raio', item.raio],
    ['Caos', item.caos]
  ];
  let total = 0;
  for (const [rotulo, f] of tipos) {
    if (!f) continue;
    const medio = (f.min + f.max) / 2;
    const dps = medio * item.aps;
    total += dps;
    partes.push({ rotulo, min: f.min, max: f.max, medio, dps });
  }
  return { partes, aps: item.aps, total };
}
