import { analisarItem, derivarBaseMagica, traduzirNome } from './item.mjs';
import { montarPayloadPix } from './pix.mjs';
import { gerarMatrizQr } from './qrcode.mjs';

// Secoes do menu (0.27.0): 7 destinos nas abas do topo, no estilo
// da tela de Opcoes do jogo. Farm/Craft/Campanha/Desempenho viraram
// abas internas de Guias; Visao Geral foi absorvida pela Inicio.
const SECOES = [
  { id: 'inicio', nome: 'Início' },
  { id: 'equipamento', nome: 'Meu Equipamento' },
  { id: 'bau', nome: 'Baú' },
  { id: 'builds', nome: 'Builds' },
  { id: 'guias', nome: 'Guias' },
  { id: 'filtros', nome: 'Filtros' },
  { id: 'configuracoes', nome: 'Configurações' }
];
// Ids antigos (favoritos/aba inicial salvos de versoes anteriores)
// caem no destino novo equivalente.
const SECOES_LEGADO = { farm: 'guias', craft: 'guias', campanha: 'guias', desempenho: 'guias', 'visao-geral': 'inicio', atalhos: 'configuracoes', temas: 'configuracoes' };
const GUIA_DE_LEGADO = { farm: 'farm', craft: 'craft', campanha: 'campanha', desempenho: 'desempenho' };
function normalizarSecao(id) {
  if (GUIA_DE_LEGADO[id]) guiaAba = GUIA_DE_LEGADO[id];
  return SECOES_LEGADO[id] || id;
}

const ACOES = [
  { id: 'preco', nome: 'Preço rápido' },
  { id: 'dps', nome: 'DPS da arma' },
  { id: 'equipamento', nome: 'Meu Equipamento' },
  { id: 'bau', nome: 'Captura do Baú' },
  { id: 'bauLeitura', nome: 'Leitura em massa do Baú' }
];

// ===== Listas oficiais do jogo (0.43.0) =====
// Classes e ascendencias do Path of Exile 2 (versao 1.0): nomes em
// portugues como aparecem no jogo (poe2db.tw/pt, que espelha a
// localizacao oficial), conferidos um a um contra o export oficial
// da arvore da GGG (grindinggear/poe2-skilltree-export), que traz
// os nomes em ingles — por isso cada entrada guarda PT e EN: as
// builds salvas guardam a classe em ingles (ex.: "Mercenary ·
// Tactician", vinda do Path of Building) e a comparacao aceita os
// dois. Classes sem nenhuma ascendencia lancada (Marauder e
// Templar, que aparecem no export como reserva, sem ascendencia)
// NAO entram: nao da para jogar com elas na 1.0.
const CLASSES_ASC = [
  { pt: 'Guerreiro', en: 'Warrior', asc: [{ pt: 'Titã', en: 'Titan' }, { pt: 'Arauto da Guerra', en: 'Warbringer' }, { pt: 'Ferreiro de Kitava', en: 'Smith of Kitava' }] },
  { pt: 'Patrulheira', en: 'Ranger', asc: [{ pt: 'Atiradora', en: 'Deadeye' }, { pt: 'Desbravadora', en: 'Pathfinder' }] },
  { pt: 'Caçadora', en: 'Huntress', asc: [{ pt: 'Amazona', en: 'Amazon' }, { pt: 'Andarilha Espiritual', en: 'Spirit Walker' }, { pt: 'Ritualista', en: 'Ritualist' }] },
  { pt: 'Sombra', en: 'Shadow', asc: [{ pt: 'Assassino', en: 'Assassin' }, { pt: 'Infiltrador', en: 'Infiltrator' }] },
  { pt: 'Monge', en: 'Monk', asc: [{ pt: 'Artista Marcial', en: 'Martial Artist' }, { pt: 'Invocador', en: 'Invoker' }, { pt: 'Acólito de Chayula', en: 'Acolyte of Chayula' }] },
  { pt: 'Bruxa', en: 'Witch', asc: [{ pt: 'Infernalista', en: 'Infernalist' }, { pt: 'Maga Sangrenta', en: 'Blood Mage' }, { pt: 'Necromante', en: 'Lich' }, { pt: 'Lich Abissal', en: 'Abyssal Lich' }] },
  { pt: 'Feiticeira', en: 'Sorceress', asc: [{ pt: 'Tempesta', en: 'Stormweaver' }, { pt: 'Cronomante', en: 'Chronomancer' }, { pt: 'Discípula de Varashta', en: 'Disciple of Varashta' }] },
  { pt: 'Mercenário', en: 'Mercenary', asc: [{ pt: 'Estrategista', en: 'Tactician' }, { pt: 'Caçador de Bruxas', en: 'Witchhunter' }, { pt: 'Legionário Gemante', en: 'Gemling Legionnaire' }] },
  { pt: 'Duelista', en: 'Duelist', asc: [{ pt: 'Mestre de Armas', en: 'Master at Arms' }, { pt: 'Cavaleiro', en: 'Knight' }] },
  { pt: 'Druida', en: 'Druid', asc: [{ pt: 'Oráculo', en: 'Oracle' }, { pt: 'Xamã', en: 'Shaman' }] }
];
// Tipos de arma do jogo: as classes de item de arma do catalogo
// oficial do trade (br.pathofexile.com/api/trade2/data/filters),
// nos nomes em portugues que o proprio Atlas ja usa para as
// classes de item (CLASSES_PT_EN). Agregados do catalogo
// ("qualquer arma" e afins) nao entram — a lista e de tipos
// concretos de arma.
const ARMAS_JOGO = ['Bestas', 'Arcos', 'Varinhas', 'Cetros', 'Bordões', 'Lanças', 'Cajados', 'Adagas', 'Maças de Uma Mão', 'Espadas de Uma Mão', 'Maças de Duas Mãos', 'Espadas de Duas Mãos', 'Machados de Uma Mão', 'Machados de Duas Mãos', 'Garras', 'Manguais', 'Talismãs'];

function normTxt(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}
function entradaClasse(valor) {
  const n = normTxt(valor);
  if (!n) return null;
  return CLASSES_ASC.find((c) => normTxt(c.pt) === n || normTxt(c.en) === n) || null;
}
function textoVarianteBuild(v) {
  const partes = [(v && v.nome) || ''];
  for (const it of ((v && v.itens) || [])) {
    if (typeof it === 'string') partes.push(it);
    else if (it) partes.push([it.nome, it.base, it.classe].filter(Boolean).join(' '));
  }
  for (const g of ((v && v.gemas) || [])) {
    if (typeof g === 'string') partes.push(g);
    else if (g) partes.push(g.nome || '');
  }
  return partes.join(' ');
}
const ARMAS_EXTRAS = { 'Cajados': [' staff'] };
function candidatosArma(armaPt) {
  const en = CLASSES_PT_EN[armaPt] || '';
  const base = [armaPt, en, armaPt.replace(/s$/, ''), en.replace(/s$/, '')].map(normTxt).filter(Boolean);
  return base.concat(ARMAS_EXTRAS[armaPt] || []);
}
function buildUsaArma(b, armaPt) {
  if (!armaPt) return false;
  const cands = candidatosArma(armaPt);
  for (const v of ((b && b.variantes) || [])) {
    const t = normTxt(textoVarianteBuild(v));
    if (cands.some((c) => t.includes(c))) return true;
  }
  return false;
}
function armaDaBuild(b) {
  for (const arma of ARMAS_JOGO) if (buildUsaArma(b, arma)) return arma;
  return '';
}
function nomeFonteBuild(b) {
  const url = (b && (b.origem || b.url)) || '';
  if (!url) return (b && b.fonte) || 'código/texto colado';
  let host = '';
  try { host = new URL(url).hostname.replace(/^www\./, ''); } catch {}
  const mapa = { 'mobalytics.gg': 'Mobalytics', 'maxroll.gg': 'Maxroll', 'poe.ninja': 'poe.ninja', 'poe2.ninja': 'poe.ninja', 'poe2db.tw': 'poe2db', 'pobb.in': 'pobb.in', 'pob.codes': 'pob.codes' };
  return mapa[host] || (b.fonte || host || 'link');
}

let config = {
  tema: 'poe2',
  animacoes: true,
  fonte: 100,
  opacidade: 100,
  liga: 'Conquerors of Wraeclast',
  atalhos: { preco: 'Alt+E', dps: 'Alt+Q', equipamento: 'Alt+W', bau: 'F8', bauLeitura: 'F7' },
  apoio: { pixChave: 'b5bace04-0b89-4458-ad9e-80ad38e14cd3', nome: 'wesley adriano silva sena', cidade: 'Guarulhos' },
  equipamentos: []
};
// 0.18.1: nenhuma imagem quebrada em tela nenhuma — se um icone falhar
// ao carregar (URL morta), a imagem some e fica so o nome/slot limpo.
window.addEventListener('error', (e) => {
  const t = e.target;
  if (t && t.tagName === 'IMG') t.style.display = 'none';
}, true);

let secaoAtual = 'inicio';
let capturando = null;

const menuEl = document.getElementById('menu');
const conteudoEl = document.getElementById('conteudo');
const avisoEl = document.getElementById('aviso');
const ligaEl = document.getElementById('liga');

// Ligas do PoE2 (0.27.1): a lista COMPLETA vem do processo principal,
// que le o endpoint oficial de ligas da API de trade (com cache). A
// lista embutida e so a reserva inicial, com todas as ligas vigentes.
let LIGAS = ['Conquerors of Wraeclast', 'HC Conquerors of Wraeclast', 'Standard', 'Hardcore'];
function opcoesLiga(sel, atual) {
  if (!sel) return;
  const valor = atual || sel.value || config.liga;
  sel.innerHTML = '';
  const todas = LIGAS.includes(valor) ? LIGAS : [valor, ...LIGAS];
  for (const l of todas) {
    const op = document.createElement('option');
    op.value = l; op.textContent = l;
    if (l === valor) op.selected = true;
    sel.appendChild(op);
  }
}
async function carregarLigas() {
  if (window.atlas && window.atlas.lerLigas) {
    try {
      const ligas = await window.atlas.lerLigas();
      if (Array.isArray(ligas) && ligas.length) LIGAS = ligas;
    } catch {}
  }
  opcoesLiga(ligaEl, config.liga);
}

// Captura de tecla (0.27.1): avisa o processo principal para suspender
// os atalhos globais enquanto uma tecla esta sendo definida — nenhum
// painel abre durante a configuracao.
function capturaTecla(ativa) {
  if (window.atlas && window.atlas.capturaTecla) { try { window.atlas.capturaTecla(ativa); } catch {} }
}
// B15 (auditoria 2): atalho so esta 'valendo' com confirmacao
// POSITIVA do processo principal (estado === true). Excecao,
// estado vazio ou 'nao falso' NAO contam como prova — a regra
// antiga comecava otimista e anunciava sucesso sem prova.
async function confirmarRegistroAtalho(acao) {
  try { const est = await window.atlas.estadoAtalhos(); return !!(est && est[acao] === true); } catch { return false; }
}
const btnConfigEl = document.getElementById('btn-config');
if (btnConfigEl) btnConfigEl.addEventListener('click', () => irPara('configuracoes'));

let configRemota = null; // ultimo estado confirmado no processo principal
function diferencaConfig() {
  const diff = {};
  const base = configRemota || {};
  for (const k of Object.keys(config)) {
    if (['equipamentos', 'bau', 'builds', 'janela', 'apoio', 'modoEfetivo', 'xinputAtivo'].includes(k)) continue;
    if (JSON.stringify(config[k]) !== JSON.stringify(base[k])) diff[k] = config[k];
  }
  return diff;
}
// B39 (auditoria 2): devolve true SOMENTE quando o processo
// principal confirmou a gravacao (ou quando nao havia nada para
// salvar). Quem anuncia sucesso, limpa rascunho ou troca a
// selecao efetiva PRECISA conferir este retorno — antes, a
// rejeicao era engolida aqui e o chamador confirmava em seguida
// ('Liga salva' depois do aviso de falha).
async function salvarConfig() {
  if (window.atlas) {
    const diff = diferencaConfig();
    if (Object.keys(diff).length) {
      try {
        config = await window.atlas.salvarConfig(diff);
        configRemota = JSON.parse(JSON.stringify(config));
      } catch {
        mostrarAviso('Não consegui salvar suas configurações agora; tento de novo na próxima mudança.');
        aplicarConfig();
        return false;
      }
    }
    aplicarConfig();
  }
  return true;
}

function aplicarConfig() {
  document.documentElement.dataset.theme = config.tema || 'poe2';
  document.documentElement.classList.toggle('sem-animacoes', config.animacoes === false);
  document.documentElement.style.setProperty('--escala-fonte', (config.fonte || 100) + '%');
  document.documentElement.style.setProperty('--opacidade-painel', (config.opacidade || 100) + '%');
  document.documentElement.classList.toggle('densidade-compacta', config.densidade === 'compacta');
  if (config.destaque) {
    document.documentElement.style.setProperty('--destaque', config.destaque);
    document.documentElement.style.setProperty('--destaque-forte', config.destaque);
  } else {
    document.documentElement.style.removeProperty('--destaque');
    document.documentElement.style.removeProperty('--destaque-forte');
  }
  if (ligaEl && config.liga) ligaEl.value = config.liga;
}

function mostrarAviso(texto) {
  avisoEl.textContent = texto;
  avisoEl.hidden = false;
  clearTimeout(mostrarAviso._t);
  mostrarAviso._t = setTimeout(() => { avisoEl.hidden = true; }, 3200);
}

function nomeTecla(id) {
  return (config.atalhos && config.atalhos[id]) ? config.atalhos[id] : 'não definida';
}

const NOMES_MOEDA = {
  exalted: 'Exalted Orb', divine: 'Divine Orb', chaos: 'Chaos Orb', regal: 'Regal Orb',
  alchemy: 'Orb of Alchemy', vaal: 'Vaal Orb', chance: 'Orb of Chance', annul: 'Orb of Annulment',
  transmute: 'Orb of Transmutation', augment: 'Orb of Augmentation', mirror: 'Mirror of Kalandra'
};
function nomeMoeda(id) {
  return NOMES_MOEDA[String(id || '').toLowerCase()] || String(id || '');
}
function fmtN(n) {
  return Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
}

function montarMenu() {
  menuEl.innerHTML = '';
  for (const s of SECOES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = s.nome;
    if (s.id === secaoAtual) b.classList.add('ativo');
    b.addEventListener('click', () => irPara(s.id));
    menuEl.appendChild(b);
  }
}

function irPara(id) {
  secaoAtual = normalizarSecao(id);
  if (secaoAtual !== 'builds' && acArvoreAtual) { acArvoreAtual.abort(); acArvoreAtual = null; }
  if (capturando) capturaTecla(false);
  capturando = null;
  montarMenu();
  renderizar();
  const main = document.getElementById('conteudo');
  if (main) main.scrollTop = 0;
}

function paginaEmConstrucao(titulo) {
  conteudoEl.innerHTML = '';
  const div = document.createElement('div');
  div.className = 'painel';
  const h = document.createElement('h1');
  h.textContent = titulo;
  const p = document.createElement('p');
  p.className = 'texto-fraco';
  p.textContent = 'Em construção — esta parte entra nas próximas versões.';
  div.appendChild(h);
  div.appendChild(p);
  conteudoEl.appendChild(div);
}

// ===== Noticias oficiais na Inicio (0.22.0) =====
// Feed do RSS oficial em portugues: manchetes com data, clique abre a
// noticia no navegador. Se uma manchete anunciar data futura de liga
// nova, vira contagem regressiva; senao, nada aparece (sem chute).
const MESES_PT = { janeiro: 0, fevereiro: 1, 'março': 2, marco: 2, abril: 3, maio: 4, junho: 5, julho: 6, agosto: 7, setembro: 8, outubro: 9, novembro: 10, dezembro: 11 };
function dataFuturaDaManchete(titulo) {
  const t = String(titulo || '');
  if (!/liga|expans|lan[çc]amento|come[çc]a|in[íi]cio/i.test(t)) return null;
  let m = t.match(/(?:dia\s+)?(\d{1,2})\s+de\s+(janeiro|fevereiro|março|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)/i);
  let dia, mes;
  if (m) { dia = Number(m[1]); mes = MESES_PT[m[2].toLowerCase()]; }
  else {
    m = t.match(/(\d{1,2})\/(\d{1,2})/);
    if (!m) return null;
    dia = Number(m[1]); mes = Number(m[2]) - 1;
  }
  if (mes == null || !(dia >= 1 && dia <= 31)) return null;
  const agora = new Date();
  let data = new Date(agora.getFullYear(), mes, dia, 12, 0, 0);
  if (data.getTime() < agora.getTime() - 86400000) data = new Date(agora.getFullYear() + 1, mes, dia, 12, 0, 0);
  return data.getTime() > agora.getTime() ? data : null;
}
function painelNoticias() {
  const painel = document.createElement('div');
  painel.className = 'painel';
  const h = document.createElement('h2');
  h.textContent = 'Notícias oficiais do Path of Exile 2';
  painel.appendChild(h);
  const caixa = document.createElement('div');
  caixa.className = 'noticias-caixa';
  const espera = document.createElement('p');
  espera.className = 'texto-fraco';
  espera.textContent = 'Carregando as notícias oficiais...';
  caixa.appendChild(espera);
  painel.appendChild(caixa);
  (async () => {
    let r = null;
    try { r = await window.atlas.lerNoticias(); } catch {}
    if (secaoAtual !== 'inicio' || !caixa.isConnected) return;
    caixa.innerHTML = '';
    if (!r || !r.ok || !r.itens.length) {
      const p = document.createElement('p');
      p.className = 'texto-fraco';
      p.textContent = 'Não consegui carregar as notícias agora. Confira sua conexão e reabra a tela Início.';
      caixa.appendChild(p);
      return;
    }
    // Patch mais recente visto (para o aviso de filtro desatualizado)
    for (const it of r.itens) {
      const mp = String(it.titulo || '').match(/\b(\d+)\.(\d+)\.(\d+)\b/);
      if (mp) {
        const v = mp[1] + '.' + mp[2] + '.' + mp[3];
        if (config.ultimoPatchVisto !== v) { config.ultimoPatchVisto = v; salvarConfig(); }
        break;
      }
    }
    // Contagem regressiva: so com data explicita numa manchete
    for (const it of r.itens) {
      const data = dataFuturaDaManchete(it.titulo);
      if (data) {
        const dias = Math.ceil((data.getTime() - Date.now()) / 86400000);
        const banner = document.createElement('div');
        banner.className = 'contagem-liga';
        banner.textContent = it.titulo + ' — faltam ' + dias + (dias === 1 ? ' dia' : ' dias') + ' (' + data.toLocaleDateString('pt-BR') + '). Na virada de liga, o Guia da Campanha é seu melhor amigo.';
        painel.insertBefore(banner, caixa);
        break;
      }
    }
    for (const it of r.itens) {
      const linha = document.createElement('div');
      linha.className = 'noticia-linha';
      linha.setAttribute('role', 'button');
      linha.title = 'Abrir a notícia no navegador';
      const dt = it.data ? new Date(it.data) : null;
      const data = document.createElement('span');
      data.className = 'noticia-data';
      data.textContent = dt && !isNaN(dt) ? dt.toLocaleDateString('pt-BR') : '';
      const tit = document.createElement('span');
      tit.textContent = it.titulo;
      linha.appendChild(data);
      linha.appendChild(tit);
      linha.addEventListener('click', () => window.atlas.abrirUrl(it.link));
      caixa.appendChild(linha);
    }
    if (r.cache) {
      const p = document.createElement('p');
      p.className = 'texto-fraco';
      p.textContent = 'Sem conexão agora — mostrando a última cópia salva (' + new Date(r.quando).toLocaleString('pt-BR') + ').';
      painel.appendChild(p);
    }
  })();
  return painel;
}

function paginaInicio() {
  conteudoEl.innerHTML = '';
  const hero = document.createElement('div');
  hero.className = 'hero';
  hero.innerHTML =
    '<h1><img class="orbe-placa" src="./assets/icone.png" alt="" aria-hidden="true" />Atlas do Exilado</h1>' +
    '<p>Companheiro para Path of Exile 2</p>';
  conteudoEl.appendChild(hero);

  const grade = document.createElement('div');
  grade.className = 'grade';

  const painelAtalhos = document.createElement('section');
  painelAtalhos.className = 'painel';
  const hA = document.createElement('h2');
  hA.textContent = 'Seus atalhos';
  painelAtalhos.appendChild(hA);
  for (const acao of ACOES) {
    const linha = document.createElement('div');
    linha.className = 'atalho-linha';
    const nome = document.createElement('span');
    nome.textContent = acao.nome;
    const tecla = document.createElement('span');
    tecla.className = 'tecla';
    tecla.textContent = nomeTecla(acao.id);
    linha.appendChild(nome);
    linha.appendChild(tecla);
    painelAtalhos.appendChild(linha);
  }
  const dica = document.createElement('p');
  dica.className = 'texto-fraco';
  dica.textContent = 'Os atalhos são globais: funcionam com o jogo aberto. Configure em Configurações.';
  painelAtalhos.appendChild(dica);
  grade.appendChild(painelAtalhos);

  const painelNovidades = document.createElement('section');
  painelNovidades.className = 'painel novidades';
  const hN = document.createElement('h2');
  hN.textContent = 'Novidades desta versão';
  painelNovidades.appendChild(hN);
  const ul = document.createElement('ul');
  for (const texto of [
    '0.45.0 — Rodada de confiabilidade, com os seus dados mais protegidos. Baú: a leitura em massa das moedas ficou mais criteriosa — número sem certeza não entra como certo (vai para a revisão), slot vazio só é marcado vazio com prova, e quatro moedas que podiam aparecer trocadas na leitura voltaram ao lugar certo; o que você digita na revisão não é apagado por uma leitura nova, cada revisão pertence à liga em que foi feita e quantidade inválida não vira mais zero. Salvamento: se uma gravação falhar, o Atlas avisa em vez de confirmar o que não salvou; a importação de configurações confere os dados antes de aplicar; e trocar de liga com o salvamento falhando volta para a liga anterior. Equipamento: os totais contam só as peças da liga atual e ativas de verdade — o arco voltou a somar com a aljava, joias soltas não entram na soma e efeito de runa só conta quando é runa encaixada. Builds: importar do Path of Building mantém os conjuntos de itens e de habilidades separados, a comparação compara a variante escolhida (sem somar variantes) e o progresso marcado na árvore não se mistura mais entre builds com o mesmo nome. Filtros: desfazer um ajuste em lote volta o arquivo inteiro ao estado anterior ao lote (com opção de refazer), restaurar backup escolhe sempre o mais recente e o volume zero de uma categoria é respeitado também na gravação. Desempenho: a seção voltou a abrir inteira, com os perfis Qualidade, Equilibrado e Desempenho funcionando mesmo sem identificar o seu hardware. Atalhos: o Atlas só diz que uma tecla nova já está valendo quando o Windows confirma; se a tecla for recusada, ele volta para a anterior e confere de novo. Preços: trocar de liga não mistura mais mercados diferentes no histórico nem no resumo da sessão, e, quando a consulta de um item do Baú falha, o valor antigo sai da soma.',
    '0.44.1 — Baú: as leituras em massa agora se somam. Com a revisão de uma leitura aberta, apertar a tecla de leitura de novo (em outra aba do baú, por exemplo) acrescenta os novos números à mesma revisão, sem apagar o que a leitura anterior já tinha colocado nem o que você digitou — confirmar grava o acumulado, e o que nenhuma leitura cobriu mantém o valor que já estava na tabela. Se a tecla for apertada fora da aba de moedas, o Atlas avisa que não encontrou a aba, em vez de inventar números. Os ícones das moedas Maior e Perfeita voltaram: como no jogo, elas usam a mesma arte da moeda base, com o nível em algarismo romano no cantinho do ícone (II para Maior, III para Perfeita). E o tamanho dos ícones das moedas agora acompanha a tela de quem usa o Atlas: em telas maiores eles crescem na proporção; em telas menores, ficam proporcionais — sem quebrar o layout.',
    '0.44.0 — O Baú ganhou a leitura em massa das moedas: com a aba de moedas aberta no jogo, uma tecla fotografa a tela e lê as quantidades de todas as moedas de uma vez. A leitura abre para revisão antes de valer: as quantidades podem ser corrigidas, o que ficou incerto aparece marcado para conferir e o que não deu para ler fica como pendência para digitar manualmente — nada entra na tabela sem confirmação. A tecla padrão é F7 e pode ser trocada em Configurações → Atalhos; a captura pilha por pilha e a edição manual de quantidades continuam disponíveis.',
    '0.43.1 — A tecla padrão da captura do Baú mudou de Alt+B para F8: o Alt+B abria a busca dentro do jogo e a leitura do baú não acontecia. Quem já trocou essa tecla em Configurações → Atalhos continua com a sua.',
    '0.43.0 — Construtor iniciante de Builds sem digitação: classe, ascendência e arma agora são listas oficiais do jogo (a ascendência acompanha a classe escolhida), cada build sugerida mostra a fonte e abre nela ou dentro do Atlas, e, quando nenhuma build salva combina, há atalhos para procurar builds no Mobalytics, no Maxroll e no poe.ninja. O Baú ganhou atalho próprio de captura (padrão Alt+B, trocável em Configurações → Atalhos) para capturar pilhas e itens com o jogo na frente. Na árvore de passivas, selecionar uma build acende o caminho dela sem linhas atravessando o mapa, e a barra de pontos preenche o caminho em ordem. No Guia da Campanha: novo filtro "Só opcionais" e o botão "Já concluí a campanha", que marca todas as recompensas como coletadas; o aviso de campanha agora só aparece dentro de área de campanha com recompensa pendente, e não mais ao abrir o aplicativo. Em Configurações, "Seu personagem" usa as mesmas listas oficiais e pode ser preenchido a partir de uma build salva; a densidade da tela agora se chama Espaçosa ou Enxuta; as opções das Configurações ficaram mais juntinhas; e os favoritos saíram da tela Início.',
    '0.42.0 — Correções de salvamento e de contas: se uma gravação no disco falhar, o Atlas avisa na tela e desfaz a alteração em vez de confirmar algo que se perderia ao reabrir. No Baú, consultar o preço do mesmo item várias vezes não soma o valor repetido nos totais — vale uma vez por item. Na consulta de preço de itens com runas encaixadas, os efeitos das runas não entram mais na comparação: a busca compara os modificadores da própria peça. O volume do som de uma categoria de filtro agora pode ser zerado de verdade, e o aviso de campanha passa a encontrar o jogo mesmo quando ele é aberto depois do Atlas.',
    '0.41.0 — Melhorias visuais: no tema Claro, os menus de escolha das Configurações (Tema, Como você joga, Densidade da tela) voltaram a ser legíveis, e as abas e botões ganharam contorno visível em todos os temas, sem precisar clicar para enxergar. A cor de destaque agora acompanha o tema escolhido. Nas Dicas de Farm, o selo "Bom começo para seu objetivo" não transborda mais do cartão. No Guia da Campanha, abrir um ato fecha o anterior automaticamente — um ato aberto por vez.',
    '0.40.1 — Correções: o botão "Mover para a liga atual" (Configurações → Seus dados) agora remarca os itens para a liga atual e a remarcação fica salva ao fechar e reabrir o Atlas. A aba Builds passa a abrir exibindo apenas a seção Árvore; a seção Habilidades e Equipamentos aparece ao selecionar a aba correspondente.',
    '0.40.0 — Ao trocar de aba, a tela volta sempre ao topo — antes, a posição de rolagem da aba anterior podia ser mantida. Arquivos de build excessivamente grandes passaram a ser recusados na importação com um aviso, em vez de travar o aplicativo.',
    '0.39.0 — Ao fechar a janela principal, o Atlas é encerrado por completo; ao abri-lo novamente, a janela é restaurada ou recriada. Atalhos novos só entram em vigor depois que o Windows confirma o registro da tecla: se ela já estiver em uso por outro programa, o Atlas avisa e mantém a tecla anterior, e a mesma tecla não pode ser atribuída a duas ações. A rolagem das janelinhas de preço e DPS não é mais duplicada quando o painel está em foco.',
    '0.38.0 — Meu Equipamento: os totais de resistências e atributos somam apenas as peças equipadas nos slots do personagem (e as joias); peças capturadas fora dos slots não entram mais na conta. Penalidades das peças — valores negativos, como −10% de resistência — passaram a ser subtraídas corretamente dos totais.',
    '0.37.0 — Preços sempre na liga certa: cada consulta fica vinculada à liga selecionada no momento do pedido, e trocar de liga não mistura mais resultados entre ligas; o histórico de preços também compara apenas itens da mesma liga. Itens raros sem base identificada não recebem mais estimativa a partir de itens sem relação; quando a estimativa considera apenas a categoria do item, o painel indica isso de forma explícita. O botão "Abrir no trade" foi corrigido. No Baú, a troca de liga atualiza a lista na hora, e o conversor de moedas mantém o par correto durante a consulta.',
    '0.36.0 — Captura de itens mais segura: antes de precificar ou salvar uma peça, o Atlas confirma que o item foi copiado depois do acionamento do atalho — se nenhum item estiver sob o cursor, nada é capturado a partir de uma cópia anterior. A área de transferência não é mais apagada nem restaurada pelo Atlas durante a captura. A substituição de uma peça por outra no mesmo slot passou a ser feita em uma única operação, sem risco de perder a peça antiga se algo falhar no meio do caminho.',
    '0.35.0 — Filtros: ao aplicar ajustes em várias categorias de uma vez, um único backup guarda o filtro exatamente como estava antes da aplicação, e os backups não se sobrescrevem mais. Se o arquivo do filtro for alterado no meio da aplicação, nada é aplicado e o aviso explica o motivo.',
    '0.34.0 — Proteção dos dados: se o arquivo de configurações estiver danificado, ele é preservado — com uma cópia guardada — em vez de apagado, e nenhuma configuração é perdida. Salvar uma preferência não desfaz mais capturas feitas ao mesmo tempo. A importação de configurações aplica todas as opções na hora, incluindo os atalhos. A chave Pix do Apoiar é fixa do aplicativo: não acompanha exportações nem pode ser alterada por importações.',
    '0.33.0 — Meu Equipamento corrigido de verdade: (1) a arte das peças voltou aos slots — o mapa de ícones tinha os nomes em português apontando para arquivos que não existem na wiki (a wiki guarda os arquivos com o nome em inglês); 807 ícones foram reapontados para o arquivo certo e a base dos itens mágicos agora é derivada dos afixos escritos na peça. (2) Arma de duas mãos: bestas, arcos, cajados e bordões são sempre de duas mãos, então a mão secundária não conta mais como falta com eles. (3) Resistências: o jogo escreve hoje "+N% à resistência a dano de fogo/frio/elétrico/caos" e os padrões antigos não casavam com nada — a soma agora lê o formato atual e também a resistência inerente dos patuás; com as suas peças atuais a conta dá Fogo 118, Gelo 115, Elétrico 149, Caos 0 (no jogo, 75/75/75/0 com o teto). (4) As runas encaixadas aparecem no slot (◆ por runa, efeitos no passar do mouse) e no cartão da peça, uma por linha — o texto copiado traz os efeitos das runas, não os nomes. Joias capturadas ganharam uma fileira própria. (5) Controle sem depender de foco: um ajudante mínimo lê o controle por XInput direto no Windows (fora de qualquer janela), então o L3 abre a sessão de captura e o analógico direito/direcional rolam as janelinhas de preço e DPS com o jogo na frente — sem clicar na janelinha e sem roubar o foco do jogo (a janelinha não pega mais o foco ao abrir).',
    '0.32.0 — "Como você joga" agora separa as três entradas do jogo, igual ao Path of Exile 2: Automático (padrão), Controle, Teclado (WASD) e Só mouse (clique para mover). Nos modos travados de Teclado e de Só mouse, a camada do controle desliga do mesmo jeito; o que muda entre eles é a linguagem das janelinhas — no Só mouse, os rodapés ensinam a rodinha do mouse primeiro; no Teclado, as teclas. No Automático, o Atlas segue o último input que ele viu: controle, teclado ou mouse.',
    '0.31.0 — Correção importante: a janelinha lateral da captura de equipamento podia se multiplicar a cada captura, empilhando várias na tela. Agora é uma só, criada uma única vez e reutilizada, com trava dura no código: nunca existe mais de uma. Novo em Configurações: "Como você joga". No Automático (padrão), o Atlas percebe o que você usou por último — controle ou teclado e mouse — e liga a camada certa, trocando também os textos das janelinhas; dá para travar em Controle ou em Teclado e mouse (neste, a camada do controle desliga de vez: sem L3, sem rolagem no analógico, sem ouvinte). Um ouvinte oculto fica de olho no controle para o clique do analógico esquerdo (L3) abrir a sessão de captura mesmo com o jogo na frente. Os nomes dos botões seguem a família do seu controle — Xbox (A, B, X, Y · LB/RB · LT/RT), PlayStation (△ ○ ✕ □ · L1/R1 · L2/R2) ou Nintendo — porque a mesma letra muda de lugar conforme a marca; a leitura é sempre pela posição. E na seção de controle das Configurações aparece o desenho do controle da sua família, para você se reconhecer de olho.',
    '0.30.0 — Captura de equipamento em sessão, como você pediu: o primeiro toque no atalho (Alt+W no teclado ou o clique do analógico esquerdo, o L3, no controle) abre a janelinha lateral com o paper-doll e ela fica aberta, sem roubar o foco do jogo; cada toque seguinte sobre uma peça captura e preenche o slot com o ✓; completou o boneco, ela fecha sozinha; tocar apontando para o nada fecha antes da hora. O Meu Equipamento mostra o progresso (ex.: 12 de 14) e os slots que faltam. Sons: agora são dois só — um toque suave de sucesso (preço encontrado, resultado do DPS, captura de equipamento) e um som baixo de erro — e a captura e o DPS ganharam os deles. E a janelinha de preço/DPS continua assumindo o foco sozinha ao abrir, para a rolagem no controle funcionar sem clique.',
    '0.29.1 — A janelinha pega o foco sozinha ao abrir: a rolagem pelo controle (e pelo teclado) funciona na hora, sem precisar clicar na janelinha com o mouse antes. A captura do item continua acontecendo com o jogo em foco, como sempre; ao fechar a janelinha, o foco volta para o jogo.',
    '0.29.0 — Janelinha de preço no controle de verdade: com a janelinha aberta, o direcional e o analógico direito do controle rolam a lista de anúncios — sem teclado e sem precisar de botão sobrando no controle (M1 e M2 continuam só com preço e DPS). O rodapé da janelinha agora ensina o controle primeiro; a rolagem por teclado continua funcionando como extra para quem joga no teclado.',
    '0.28.1 — Correção urgente: a janelinha de preço/DPS podia piscar sem parar. Os atalhos configurados são teclas comuns (PageUp, NumLock) e o atalho global disparava até com a janela do Atlas em primeiro plano — segurar PageUp para rolar uma lista virava abrir e fechar a janelinha dezenas de vezes, recapturando o item a cada vez. Agora o atalho global só vale com outro programa em foco (o jogo); com o Atlas na frente, PageUp rola e NumLock digita normalmente. E ativações repetidas em menos de 0,7s (tecla segurada) são ignoradas.',
    '0.28.0 — Alerta da campanha agora enxerga o jogo: o Atlas lê o Client.txt (o registro local do próprio jogo, o mesmo método do programa de referência) e sabe em que área e ato você está — o aviso de recompensa permanente esquecida reaparece quando você avança para o ato da pendência ou além, sem depender só da marcação manual. Ele acha a instalação da Steam sozinho; em Configurações → Aplicativo dá para conferir o caminho monitorado, a última área vista e ajustar a Pasta do jogo se precisar. Só a área e o nível da área são lidos, e nada sai do seu computador.',
    '0.27.4 — Slots vazios do paper-doll mais visíveis (fundo oliva suave, sem apagar a grade).',
    '0.27.3 — Ajustes finos: a grade de Habilidades ficou em 5 colunas como no desenho de referência, e o paper-doll do Meu Equipamento agora aparece mesmo antes da primeira peça capturada, com os slots vazios no desenho do inventário.',
    '0.27.2 — Builds refeita no desenho do jogo: em Habilidades e Equipamentos, os equipamentos da build agora aparecem num paper-doll idêntico ao inventário do jogo — slots nas mesmas posições e proporções, só com a arte original de cada item (sem nome nem lista de modificadores dentro do slot), fundo dourado translúcido, seletor de ARMAS I/II acima e a fileira de frascos e patuás embaixo. As Joias da Árvore viraram slots só com a arte, e as Habilidades mostram a gema principal com nível, qualidade e onde ela está encaixada, com os suportes listados embaixo. O paper-doll do Meu Equipamento ganhou o mesmo desenho medido do inventário (arma e peitoral grandes, anéis pequenos, fileira de frascos centrada). Builds importadas de novo pelo código do Path of Building trazem nível e qualidade das gemas; as já salvas mostram o que já tinham.',
    '0.27.1 — Correções: a lista de ligas agora é a completa e atual do jogo (Conquerors of Wraeclast, HC Conquerors of Wraeclast, Standard e Hardcore), lida do catálogo oficial do trade e renovada sozinha — vale no tour de primeiro uso e na barra do topo. E ao definir uma tecla (no tour ou em Configurações → Atalhos), os atalhos globais ficam suspensos enquanto você escolhe: nenhum painel abre por cima da configuração, e os atalhos voltam já com a tecla nova quando você grava.',
    '0.27.0 — Menu novo: as seções viraram 7 abas no topo da janela, no estilo da tela de Opções do jogo (Início, Meu Equipamento, Baú, Builds, Guias, Filtros, Configurações) — o conteúdo usa a largura inteira da tela. Dicas de Farm, Craft, Guia da Campanha e Desempenho viraram abas dentro de Guias, e a Visão Geral foi absorvida pela Início (Resumo do seu Atlas). Dá para trocar de aba com o mouse, com Alt+1 a Alt+7, com as setas quando o menu está focado e com LB/RB do controle.',
    '0.26.0 — Pacotes novos: primeiro uso guiado em 3 passos (liga, tecla de preço, teste) na primeira abertura, rever quando quiser em Configurações → Sobre; busca universal com Ctrl+K (seções, mecânicas, recompensas, builds e categorias de filtro); favoritos fixados na Início; resumo da sessão na Início (quantos itens você precificou e a soma por moeda); alertas de preço no Baú (avisa quando a mediana cruza o valor que você marcar); conversor de moedas com o preço do trade; histórico de preços no Baú; perfil do seu personagem nas Configurações (o montador de builds e o ajuste de filtro já abrem pensando nele); sons suaves do app com opção de desligar; e o botão Sugerir melhoria e a versão no Sobre.',
    '0.25.0 — Filtros 2.0 no desenho do FilterBlade: hub com Personalizar, Rigor, Temas e globais, Simular e Exportar. Prévia de etiqueta no estilo do jogo em tudo; categorias agrupadas com ícone, contador de alterações e botão Redefinir; controle de fundo e de ícone do minimapa por categoria; rigor em um slider de 7 níveis com travas por categoria; ajuste automático para a build; temas globais (estilos que se repetem) e modificações globais (transparência, som posicional, minimapa em tudo); simulador que diz qual regra um item pega; exportar em 3 passos com teste de filtro verificado; importar filtro de arquivo ou de link; revisar e desfazer as alterações da sessão; e aviso quando sai patch novo e o filtro fica desatualizado.',
    '0.24.0 — Janelinha de preço no comportamento do programa de referência: abre já com o preço visível, rola com Shift+Page Up/Down (e com Page Up/Down e setas quando você clica nela), dá para travar um anúncio para comparar, tem o botão Abrir no trade (abre a mesma busca no site oficial) e mostra quanto o item estava na última vez que você precificou. Sons suaves ao achar o preço e ao dar erro. No simulador de Craft entraram as essências (com o modificador garantido para escolher) e os presságios (exaltação maior, entalhe, sinistral e dextral).',
    '0.23.0 — Dicas de Farm no modelo completo: o selo "Bom começo para seu objetivo" muda com o objetivo escolhido, cada mecânica ganhou ficha fixa (onde fica, chefão, primeiro passo, como repetir e o que confirmar no jogo), a seção "Árvore do Atlas: por onde começar" e o botão Fontes e referências. O Guia da Campanha ganhou o alerta proativo: recompensa permanente esquecida aparece no canto da tela (clicável, abre o guia) e uma vez por dia na notificação do Windows — dá para testar e desligar nas Configurações. Meu Equipamento agora mostra as runas de cada peça, marca o slot ocupado pela arma de duas mãos e diz "o que corrigir primeiro" pelas suas resistências e slots vazios.',
    '0.22.0 — Baú virou contabilidade de moedas: catálogo fixo e completo (com Orbe Real e as variantes Maior e Perfeito, nomes oficiais do jogo), tabela quantidade atual × leitura anterior × variação, leituras salvas por liga com o total de itens contados, desfazer leitura e histórico manual de movimentações com exportar CSV. A tela Início ganhou o Lucro do baú — total e lucro de hoje, da semana e do mês em Exaltado, Caos e Divino, na própria moeda, com cartão de lucro para copiar — e o feed de notícias oficiais do jogo, com contagem regressiva quando uma manchete anuncia a data da liga nova. A precificação de itens com veredito continua no Baú, como função separada.',
    '0.21.0 — Desempenho completo: o Atlas detecta sua placa de vídeo, seu monitor e a taxa de atualização dele, e as dicas se adaptam ao seu hardware (FSR para AMD, DLSS para NVIDIA). Checklist de desempenho com progresso salvo e perfis Qualidade/Equilibrado/Desempenho. Configurações ganharam: cor de destaque, densidade da tela, tela inicial do app, tamanho das janelinhas, abrir com o Windows, exportar/importar configurações num arquivo só e mover dados entre ligas. E o texto corrido do app agora usa a Fontin, a fonte do jogo, como você tinha pedido.',
    '0.20.0 — Baú completo: tabela de moedas com leituras — capture as pilhas, registre a leitura e veja quanto cada moeda variou desde a leitura anterior (dá para desfazer a última leitura). Busca e ordenação na lista de itens, filtro por liga e ícones nas linhas.',
    '0.19.1 — Guia da Campanha compacto: cada ato virou um bloco recolhível com o progresso (quantos de quantos você já pegou) no título; com busca ou filtro ativos, os atos abrem sozinhos. As marcações continuam salvas.',
    '0.19.0 — Meu Equipamento virou paper-doll: as peças capturadas entram nos slots do personagem, no formato do inventário do jogo (arma, elmo, peitoral, anéis, luvas, cinto, botas, frascos e patuás), com os ícones originais. Embaixo, os totais somados do texto das suas peças (Vida, Mana, Espírito, Armadura, Evasão e Escudo de Energia) e as barras de resistência a Fogo, Gelo, Raio e Caos, mostrando quanto falta para o teto de 75% e quanto passou dele. A lista de peças com a comparação no trade continua logo abaixo.',
    '0.18.1 — Importação de builds refeita pelo caminho que funciona: código do Path of Building e links diretos (pobb.in, Maxroll, poe.ninja, poe2db, pob.codes) importam de verdade, com variantes da árvore, itens por slot, habilidades com os suportes e joias; link de guia (Mobalytics e outros) mostra o passo a passo para copiar o código do guia, em vez de travar e dar erro; arquivo .build colado também importa. Ícones das bases do Craft corrigidos um a um contra a wiki do jogo (359 endereços trocados) e, se algum ícone falhar, ele some em vez de mostrar imagem quebrada. Árvore de passivas refeita: ícones e molduras oficiais em qualquer zoom, caixa de tamanho contido com botões de zoom, centralizar na build, árvore inteira e tela cheia sob demanda; com uma build escolhida, o caminho acende, o resto fica discreto, a barra de pontos mostra a árvore preenchendo e o bloco "Seu próximo passo" marca o próximo ponto notável. Builds ganhou abas internas (Árvore | Habilidades e Equipamentos) e as caixas das telas foram proporcionadas.',
    '0.18.0 — Craft igual ao jogo: agora você ARRASTA a moeda até o item para aplicar (ou clica na moeda e depois no item). Builds com os ícones de verdade de cada item e gema — e o mapa de ícones foi conferido nome por nome contra a wiki do jogo, para nunca mostrar o ícone de outro item. Dicas de Farm completas: cada mecânica com o ícone dela, como farmar, o passo a passo e os prêmios que valem, no próprio cartão.',
    '0.17.0 — Craft só com o simulador (o guia virou aba própria: "Como funciona"); bases numa GRADE de ícones grandes com o nome embaixo; ícones grandes em todas as telas; bases internas [DNT] escondidas; menu padrão do programa (File/Edit/View) removido; telas com mais respiro.',
    '0.16.0 — Ícones do jogo em tudo: bases do simulador de Craft (lista com ícone e nome), moedas, e mapa de ícones para Equipamento, Baú e Dicas. Telas mais limpas e compactas: detalhes recolhidos em "ver mais", textos curtos, menos blocos na cara.',
    '0.15.0 — Craft virou simulador de verdade: escolha uma base real do jogo, aplique Transmutação, Aumento, Alquimia, Real, Exaltado, Caos, Anulação e Vaal (com os ícones oficiais das moedas), desfaça e veja as tabelas de prefixos/sufixos com tier e chance estimada. A árvore de passivas ganhou os ícones e molduras oficiais dos nós (aproxime para ver).',
    '0.14.0 — Builds completa: árvore de passivas oficial do jogo para explorar (arrastar, zoom, busca e clique mostra o efeito), destaque da alocação quando a build importada trouxer os nós, construtor iniciante que sugere entre as suas builds salvas e comparação de builds lado a lado.',
    '0.13.0 — Dicas de Farm com objetivos que reordenam as recomendações na hora, e Guia da Campanha interativo: você marca o que já pegou em cada ato e fica salvo. (O menu continua como estava; o enxugamento dos menus ficou para o fim da fila, a pedido.)',
    '0.12.0 — Animações com botão de desligar nas Configurações (valem nos três temas e nas janelinhas de preço e DPS, com engrenagens girando durante a busca), tema "Limpo" agora se chama Claro e virou uma caixinha de seleção, tela inicial sem botões repetidos, novidades em caixa com rolagem, a janela lembra o tamanho e a posição, orbe grande no topo do menu e o ícone dentro da placa dourada do título.',
    '0.11.2 — Tema PoE 2 mais fiel ao jogo: botões do menu com texto centralizado, barras de arrastar em forma de joia, caixa de descrição ao passar o mouse nas opções, degradê nos painéis e arte nova na tela inicial. Nova tela de Configurações reunindo Temas e Atalhos; a chave Pix do Apoiar agora é fixa do app.',
    '0.11.1 — Ícone com fundo transparente.',
    '0.11.0 — Ícone oficial novo e tema PoE 2 mais fiel à interface do jogo.',
    '0.10.0 — Apoiar no app — Pix direto, QR e copiar chave.',
    '0.9.0 — Visão Geral, Baú (vender ou desencantar, com preço do lote) e Desempenho honesto — todas as seções do Atlas no ar.',
    '0.8.0 — Dicas de Farm, Craft e Guia de Campanha: conteúdo próprio do Atlas, ato a ato, com os desvios de recompensa primeiro.',
    '0.7.0 — Filtros de loot: edite seu filtro por tipo de item (mostrar/esconder, cores, tamanho e som), com backup automático.',
    '0.6.0 — Builds: importe sua build do Mobalytics pelo link e ela fica salva no Atlas.',
    '0.5.0 — Meu Equipamento compara cada peça com o mercado: preço parecido e ganho/perda por modificador.',
    '0.4.0 — Painel de preço completo: modificadores corrigidos (formato avançado do jogo), lista de anúncios e checkboxes que refiltram sem nova consulta.',
    '0.3.2 — Consultas ao trade em fila, sem pausa forçada.',
    '0.3.1 — Preço só pelo trade oficial, pelo método comprovado.',
    '0.3.0 — Preço de itens raros por comparação no trade oficial.',
    '0.2.1 — Correção da consulta de preços do poe.ninja.',
    '0.2.0 — Atalhos globais funcionando, preço rápido e DPS da arma no jogo.',
    '0.1.1 — Visual refeito fiel ao PoE 2, novo ícone de orbe e tema Escuro.',
    '0.1.0 — Nasce o Atlas do Exilado: tela inicial, menu e temas.'
  ]) {
    const li = document.createElement('li');
    li.textContent = texto;
    ul.appendChild(li);
  }
  painelNovidades.appendChild(ul);
  grade.appendChild(painelNovidades);

  conteudoEl.appendChild(grade);
  conteudoEl.appendChild(painelResumoAtlas());
  conteudoEl.appendChild(painelResumoSessao());
  conteudoEl.appendChild(painelLucro());
  conteudoEl.appendChild(painelNoticias());
}

// ===== Paper-doll do Meu Equipamento (0.19.0) =====
// Slots no formato do inventario do jogo (o mesmo desenho do
// Mobalytics, com os icones originais do jogo): a peca capturada entra
// no slot da classe dela. Totais e resistencias sao SOMADOS do texto
// real das pecas (formatos oficiais PT/EN do catalogo do trade) — o
// que nao estiver escrito na peca nao entra na conta, sem chute.
// Disposicao medida ao vivo no jogo/Central (mapa de funcoes, secoes
// 4.1 e 5): grade de 8 colunas x 7 linhas — arma 2x3, elmo 2x2,
// amuleto 1x1, mao secundaria 2x3, aneis 1x1 na linha 3, peitoral
// 2x3, luvas e botas 2x2, cinto 2x1; frascos e patuas numa fileira
// propria centrada embaixo (Frasco 1, Patua 1-3, Frasco 2).
const SLOTS_DOLL = [
  { id: 'arma', rotulo: 'Arma', area: '1 / 1 / 4 / 3' },
  { id: 'elmo', rotulo: 'Elmo', area: '1 / 4 / 3 / 6' },
  { id: 'amuleto', rotulo: 'Amuleto', area: '1 / 6 / 2 / 7' },
  { id: 'escudo', rotulo: 'Mão secundária', area: '1 / 7 / 4 / 9' },
  { id: 'anel1', rotulo: 'Anel', area: '3 / 3 / 4 / 4' },
  { id: 'peito', rotulo: 'Peitoral', area: '3 / 4 / 6 / 6' },
  { id: 'anel2', rotulo: 'Anel', area: '3 / 6 / 4 / 7' },
  { id: 'luvas', rotulo: 'Luvas', area: '4 / 1 / 6 / 3' },
  { id: 'botas', rotulo: 'Botas', area: '4 / 7 / 6 / 9' },
  { id: 'cinto', rotulo: 'Cinto', area: '6 / 4 / 7 / 6' },
  { id: 'frasco1', rotulo: 'Frasco 1', fileira: true },
  { id: 'patua1', rotulo: 'Patuá 1', fileira: true },
  { id: 'patua2', rotulo: 'Patuá 2', fileira: true },
  { id: 'patua3', rotulo: 'Patuá 3', fileira: true },
  { id: 'frasco2', rotulo: 'Frasco 2', fileira: true }
];
function slotDaPeca(classe) {
  const c = normIcone(classe || '');
  if (/shield|buckler|quiver|foci|escudo|broque|aljava|foco/.test(c)) return 'escudo';
  if (/crossbow|bows?|wand|sceptre|quarterstave|spear|staves|dagger|mace|sword|axe|claw|flail|talisman|trap|besta|arco|varinha|cetro|bord|lanca|cajado|adaga|maca|espada|machado|garra|mangual|mangua|talism|armadilha/.test(c)) return 'arma';
  if (/helmet|elmo|capuz/.test(c)) return 'elmo';
  if (/body armour|armadura|peitora/.test(c)) return 'peito';
  if (/glove|luva/.test(c)) return 'luvas';
  if (/boot|bota/.test(c)) return 'botas';
  if (/ring|aneis|anel/.test(c)) return 'anel';
  if (/amulet|amuleto/.test(c)) return 'amuleto';
  if (/belt|cinto/.test(c)) return 'cinto';
  if (/flask|frasco/.test(c)) return 'frasco';
  if (/charm|patua/.test(c)) return 'patua';
  if (/jewel|joia/.test(c)) return 'joia';
  return '';
}
function totaisDaPeca(item) {
  const t = { vida: 0, mana: 0, espirito: 0, armadura: 0, evasao: 0, es: 0, fogo: 0, frio: 0, raio: 0, caos: 0 };
  const texto = String((item && item.texto) || '');
  for (const l of texto.split(/\r?\n/)) {
    const s = l.trim();
    let m;
    if ((m = s.match(/^(?:Armadura|Armour):\s*(\d+)/))) t.armadura += Number(m[1]);
    else if ((m = s.match(/^(?:Classificação de Evasão|Evasão|Evasion Rating):\s*(\d+)/))) t.evasao += Number(m[1]);
    else if ((m = s.match(/^(?:Escudo de Energia|Energy Shield):\s*(\d+)/))) t.es += Number(m[1]);
  }
  const dados = analisarItem(texto);
  // A22: o sinal entra no numero — penalidade escrita na peca
  // ("-10% de resistencia") SUBTRAI, nao some da conta.
  const R = '([+\\-−]?\\d+)(?:\\([^)]*\\))?\\s*';
  const num = (v) => { const n = Number(String(v).replace(/−/g, '-')); return Number.isFinite(n) ? n : 0; };
  const linhasMods = (dados && dados.modificadores) || [];
  for (const l of linhasMods) {
    const bate = (re, campo) => { const m = l.match(re); if (m) t[campo] += num(m[1]); };
    bate(new RegExp(R + '(?:total\\s+)?de Vida [Mm]áxima'), 'vida');
    bate(new RegExp(R + 'to maximum Life', 'i'), 'vida');
    bate(new RegExp(R + '(?:total\\s+)?de Mana [Mm]áxima'), 'mana');
    bate(new RegExp(R + 'to maximum Mana', 'i'), 'mana');
    bate(new RegExp(R + 'de Espírito'), 'espirito');
    bate(new RegExp(R + 'to Spirit', 'i'), 'espirito');
  }
  // Resistencias (0.33.0): dois buracos tapados. (1) O formato PT
  // atual do jogo e "+N% à resistencia a dano de fogo/frio/eletrico/
  // caos" — os padroes antigos ("de Resistencia a Raio" etc.) nao
  // casavam com NENHUMA linha atual, e a tela mostrava so os 10% do
  // implicito do anel. (2) A resistencia inerente dos patuas vem na
  // secao de propriedades do texto, que o analisarItem nao devolve
  // em modificadores: as resistencias leem a UNIAO dos modificadores
  // com as linhas cruas do texto que falam de resistencia (sem
  // repetir linha e sem as linhas de metadados "{...}"). As linhas
  // de runa sao secoes proprias e ja entravam; continuam entrando.
  const vistasRes = new Set(linhasMods);
  const linhasRes = [...linhasMods];
  for (const bruta of texto.split(/\r?\n/)) {
    const s = bruta.trim();
    if (!s || s.startsWith('{') || vistasRes.has(s)) continue;
    if (/resist/i.test(s)) { linhasRes.push(s); vistasRes.add(s); }
  }
  for (const l of linhasRes) {
    const bate = (re, campo) => { const m = l.match(re); if (m) t[campo] += num(m[1]); };
    bate(new RegExp(R + '%\\s*(?:total\\s+)?de Resist[êe]ncia a Fogo', 'i'), 'fogo');
    bate(new RegExp(R + '%\\s*to Fire Resistance', 'i'), 'fogo');
    bate(new RegExp(R + '%\\s*à resist[êe]ncia a dano de fogo', 'i'), 'fogo');
    bate(new RegExp(R + '%\\s*(?:total\\s+)?de Resist[êe]ncia a Gelo', 'i'), 'frio');
    bate(new RegExp(R + '%\\s*to Cold Resistance', 'i'), 'frio');
    bate(new RegExp(R + '%\\s*à resist[êe]ncia a dano de (?:frio|gelo)', 'i'), 'frio');
    bate(new RegExp(R + '%\\s*(?:total\\s+)?de Resist[êe]ncia a Raio', 'i'), 'raio');
    bate(new RegExp(R + '%\\s*to Lightning Resistance', 'i'), 'raio');
    bate(new RegExp(R + '%\\s*à resist[êe]ncia a dano el[ée]trico', 'i'), 'raio');
    bate(new RegExp(R + '%\\s*(?:total\\s+)?de Resist[êe]ncia de Caos', 'i'), 'caos');
    bate(new RegExp(R + '%\\s*to Chaos Resistance', 'i'), 'caos');
    bate(new RegExp(R + '%\\s*à resist[êe]ncia a dano de caos', 'i'), 'caos');
    const todas = l.match(new RegExp(R + '%\\s*(?:total\\s+)?de Todas as Resist[êe]ncias Elementais', 'i'))
      || l.match(new RegExp(R + '%\\s*a todas as resist[êe]ncias elementais', 'i'))
      || l.match(new RegExp(R + '%\\s*to all Elemental Resistances', 'i'));
    if (todas) { t.fogo += num(todas[1]); t.frio += num(todas[1]); t.raio += num(todas[1]); }
  }
  return t;
}
// Base efetiva para o icone (0.33.0): pecas ja salvas de itens
// magicos ficaram com base '' (a captura antiga nao derivava);
// deriva agora do texto guardado, sem tocar nos dados salvos.
function baseEfetiva(item) {
  if (!item) return '';
  if (item.base) return item.base;
  return derivarBaseMagica(item.texto, item.nome) || '';
}
// Familia da mao secundaria (B38, auditoria 2): aljava NAO e
// escudo. A aljava so funciona com arco; escudo e foco pedem
// arma de uma mao; besta, cajado e bordao nao aceitam mao
// secundaria nenhuma. A grade mostra a peca capturada de
// qualquer jeito; quem decide se ela SOMA e offhandAtiva.
function familiaOffhand(item) {
  const c = normIcone((item && item.classe) || '');
  if (/quiver|aljava/.test(c)) return 'aljava';
  if (/shield|buckler|escudo|broque/.test(c)) return 'escudo';
  if (/foci|foco/.test(c)) return 'foco';
  return '';
}
function ehArco(item) {
  return /^(arcos|bows)$/.test(normIcone((item && item.classe) || ''));
}
// A arma impede QUALQUER mao secundaria? (besta, cajado, bordao
// e armas de duas maos pelo texto). Arco e duas maos no texto
// do jogo, mas aceita aljava — por isso fica fora daqui.
function armaSemOffhand(item) {
  return !!item && ehDuasMaos(item) && !ehArco(item);
}
function offhandAtiva(armaItem, offItem) {
  if (!offItem) return false;
  if (!armaItem) return true; // captura um a um: sem a arma capturada ainda, nao exclui
  const fam = familiaOffhand(offItem);
  if (ehArco(armaItem)) return fam === 'aljava';
  if (armaSemOffhand(armaItem)) return false;
  return fam !== 'aljava'; // arma de uma mao: escudo/foco sim, aljava nao
}
// Pecas ATIVAS (A21): as que ocupam slot no paper-doll, com a
// MESMA regra de ocupacao dele (grupos anel/frasco/patua, a
// primeira que chega fica com o slot). Peca reserva alem do
// slot NAO soma. B21 (auditoria 2): peca de OUTRA LIGA nao
// soma (a lista pode guardar pecas de ligas diferentes; sem
// liga registrada, a peca fica — nao da para provar que e de
// outra) e JOIA da lista nao soma: joia so vale encaixada na
// arvore, e o Atlas nao sabe o encaixe das joias capturadas
// na lista — elas continuam VISIVEIS na fileira propria.
// B38: a mao secundaria soma so quando e compativel com a
// arma (offhandAtiva) — arco nao perde mais a aljava, e besta
// nao ganha escudo que o jogo nao deixa equipar.
function pecasAtivas(itens) {
  const grupos = { anel: ['anel1', 'anel2'], frasco: ['frasco1', 'frasco2'], patua: ['patua1', 'patua2', 'patua3'] };
  const ocupados = {};
  (itens || []).forEach((item, i) => {
    if (item && item.liga && typeof config !== 'undefined' && config && config.liga && item.liga !== config.liga) return;
    const base = slotDaPeca(item.classe);
    if (!base || base === 'joia') return;
    const destinos = grupos[base] || [base];
    for (const d of destinos) { if (!ocupados[d]) { ocupados[d] = { item, i }; break; } }
  });
  const armaOc = ocupados.arma;
  const offOc = ocupados.escudo;
  const ativas = [];
  for (const slot of Object.keys(ocupados)) {
    if (slot === 'escudo' && !offhandAtiva(armaOc ? armaOc.item : null, offOc ? offOc.item : null)) continue;
    ativas.push(ocupados[slot]);
  }
  return ativas;
}
function somarTotais(itens) {
  const tot = { vida: 0, mana: 0, espirito: 0, armadura: 0, evasao: 0, es: 0, fogo: 0, frio: 0, raio: 0, caos: 0 };
  for (const { item } of pecasAtivas(itens)) {
    const t = totaisDaPeca(item);
    for (const k of Object.keys(tot)) tot[k] += t[k] || 0;
  }
  return tot;
}
function montarPaperDoll(itens) {
  const caixa = document.createElement('div');
  const h2 = document.createElement('h2');
  h2.textContent = 'Seu personagem';
  caixa.appendChild(h2);
  const grupos = { anel: ['anel1', 'anel2'], frasco: ['frasco1', 'frasco2'], patua: ['patua1', 'patua2', 'patua3'] };
  const ocupados = {};
  itens.forEach((item, i) => {
    const base = slotDaPeca(item.classe);
    if (!base) return;
    const destinos = grupos[base] || [base];
    for (const d of destinos) { if (!ocupados[d]) { ocupados[d] = { item, i }; break; } }
  });
  const doll = document.createElement('div');
  doll.className = 'doll';
  const fileira = document.createElement('div');
  fileira.className = 'doll-fileira';
  const armaOc = ocupados.arma;
  // B38: o rotulo DUAS MAOS e a falta no progresso valem so
  // para arma que nao aceita mao secundaria — arco aceita
  // aljava, entao o slot dele nao e 'duas maos'.
  const armaDuasMaos = !!(armaOc && armaSemOffhand(armaOc.item));
  for (const s of SLOTS_DOLL) {
    const cel = document.createElement('div');
    cel.className = 'slot-doll';
    cel.style.gridArea = s.area;
    const oc = ocupados[s.id];
    if (!oc && s.id === 'escudo' && armaDuasMaos) {
      cel.classList.add('vazio');
      const r = document.createElement('div');
      r.className = 'slot-rotulo';
      r.textContent = 'DUAS MÃOS';
      cel.appendChild(r);
      (s.fileira ? fileira : doll).appendChild(cel);
      continue;
    }
    if (oc) {
      const url = iconesMapa ? (iconesMapa[normIcone(oc.item.nome)] || iconesMapa[normIcone(baseEfetiva(oc.item))] || '') : '';
      if (url) {
        const img = document.createElement('img');
        img.src = url; img.alt = ''; img.loading = 'lazy';
        cel.appendChild(img);
      }
      cel.title = (s.rotulo ? s.rotulo + ': ' : '') + (oc.item.nome || '');
      // B38: mao secundaria incompativel com a arma (ex.: escudo
      // com besta, escudo com arco) aparece apagada e marcada —
      // esta capturada, mas nao esta equipada no jogo e nao soma.
      if (s.id === 'escudo' && !offhandAtiva(armaOc ? armaOc.item : null, oc.item)) {
        cel.classList.add('inativa');
        cel.title += ' — não está ativa com esta arma (não entra na soma)';
      }
      // Runas da peca no slot (0.33.0): uma marquinha por runa
      // encaixada, com os efeitos no titulo. O texto copiado do jogo
      // traz os EFEITOS das runas (linhas marcadas "(rune)"), nao os
      // nomes delas — mostramos o que a peca realmente diz.
      const runasCel = runasDaPeca(oc.item);
      if (runasCel.length) {
        cel.title += ' — Runas: ' + runasCel.join(' · ');
        const faixaRunas = document.createElement('div');
        faixaRunas.className = 'slot-runas';
        faixaRunas.textContent = '◆'.repeat(Math.min(runasCel.length, 6));
        cel.appendChild(faixaRunas);
      }
      const x = document.createElement('button');
      x.type = 'button';
      x.className = 'slot-x';
      x.textContent = '×';
      x.title = 'Remover esta peça';
      x.setAttribute('aria-label', 'Remover ' + (oc.item.nome || 'peça'));
      x.addEventListener('click', async () => {
        try { config.equipamentos = await window.atlas.removerEquipamento(oc.i); }
        catch { mostrarAviso('Não consegui salvar essa mudança agora — ela foi desfeita.'); return; }
        if (secaoAtual === 'equipamento') paginaEquipamento();
      });
      cel.appendChild(x);
    } else {
      cel.classList.add('vazio');
      cel.title = s.rotulo;
    }
    (s.fileira ? fileira : doll).appendChild(cel);
  }
  const envoltorio = document.createElement('div');
  envoltorio.className = 'doll-coluna';
  envoltorio.appendChild(doll);
  envoltorio.appendChild(fileira);
  caixa.appendChild(envoltorio);
  // Joias capturadas (0.33.0): joia nao tem slot no boneco (ela vai
  // na arvore de passivas), mas se ele capturou uma, ela aparece
  // numa fileira propria embaixo — antes ela nao aparecia em lugar
  // nenhum do Meu Equipamento.
  const joiasCapt = itens.map((itemJ, iJ) => ({ item: itemJ, i: iJ })).filter(({ item }) => slotDaPeca(item.classe) === 'joia');
  if (joiasCapt.length) {
    const linhaJoias = document.createElement('div');
    linhaJoias.className = 'joias-linha';
    linhaJoias.style.justifyContent = 'center';
    linhaJoias.style.marginTop = '3px';
    for (const { item, i } of joiasCapt) {
      const celJ = document.createElement('div');
      celJ.className = 'slot-doll';
      const urlJ = iconesMapa ? (iconesMapa[normIcone(item.nome)] || iconesMapa[normIcone(baseEfetiva(item))] || '') : '';
      if (urlJ) { const imgJ = document.createElement('img'); imgJ.src = urlJ; imgJ.alt = ''; imgJ.loading = 'lazy'; celJ.appendChild(imgJ); }
      celJ.title = 'Joia: ' + (item.nome || '');
      const xJ = document.createElement('button');
      xJ.type = 'button';
      xJ.className = 'slot-x';
      xJ.textContent = '×';
      xJ.title = 'Remover esta peça';
      xJ.addEventListener('click', async () => {
        try { config.equipamentos = await window.atlas.removerEquipamento(i); }
      catch { mostrarAviso('Não consegui salvar essa mudança agora — ela foi desfeita.'); return; }
        if (secaoAtual === 'equipamento') paginaEquipamento();
      });
      celJ.appendChild(xJ);
      linhaJoias.appendChild(celJ);
    }
    caixa.appendChild(linhaJoias);
  }
  // Progresso da captura (0.30.0): quantas pecas ja foram capturadas
  // e QUAIS slots ainda faltam — o fluxo do Weslley e item por item
  // ("capturou, proximo item, ai o que falta"). A mao secundaria nao
  // conta como falta quando a arma e de duas maos.
  const aplicaveisProg = SLOTS_DOLL.filter((s) => !(s.id === 'escudo' && armaDuasMaos));
  const faltamProg = aplicaveisProg.filter((s) => !ocupados[s.id]);
  const progEl = document.createElement('p');
  progEl.className = 'doll-progresso';
  progEl.textContent = 'Capturadas ' + (aplicaveisProg.length - faltamProg.length) + ' de ' + aplicaveisProg.length + ' peças'
    + (faltamProg.length ? ' — faltam: ' + faltamProg.map((s) => s.rotulo).join(', ') + '.' : ' — tudo capturado ✓');
  caixa.appendChild(progEl);
  const tot = somarTotais(itens); // A21: so as pecas ativas nos slots
  const chips = document.createElement('div');
  chips.className = 'totais-chips';
  const mkChip = (rotulo, valor) => {
    if (!valor) return;
    const c = document.createElement('span');
    c.className = 'total-chip';
    c.textContent = rotulo + ': ' + fmtN(valor);
    chips.appendChild(c);
  };
  mkChip('Vida', tot.vida);
  mkChip('Mana', tot.mana);
  mkChip('Espírito', tot.espirito);
  mkChip('Armadura', tot.armadura);
  mkChip('Evasão', tot.evasao);
  mkChip('Escudo de Energia', tot.es);
  if (chips.childNodes.length) caixa.appendChild(chips);
  const res = document.createElement('div');
  res.className = 'resist-bloco';
  const mkRes = (rotulo, valor, cor) => {
    const linha = document.createElement('div');
    linha.className = 'resist-linha';
    const nome = document.createElement('span');
    nome.textContent = 'Resistência a ' + rotulo;
    linha.appendChild(nome);
    const barra = document.createElement('div');
    barra.className = 'resist-barra';
    const fill = document.createElement('div');
    fill.className = 'resist-fill';
    fill.style.width = Math.max(0, Math.min(100, (valor / 75) * 100)) + '%';
    fill.style.background = cor;
    barra.appendChild(fill);
    linha.appendChild(barra);
    const txt = document.createElement('span');
    txt.textContent = valor + '% de 75%' + (valor > 75 ? ' (+' + (valor - 75) + ' acima do teto)' : (valor >= 75 ? ' — no teto' : ''));
    linha.appendChild(txt);
    res.appendChild(linha);
  };
  mkRes('Fogo', tot.fogo, '#e0653a');
  mkRes('Gelo', tot.frio, '#5ab0e0');
  mkRes('Raio', tot.raio, '#d8b93a');
  mkRes('Caos', tot.caos, '#a86ee0');
  caixa.appendChild(res);
  const nota = document.createElement('p');
  nota.className = 'texto-fraco';
  nota.textContent = 'Totais somados só das peças ativas nos slots do boneco, na liga atual: peça reserva, peça de outra liga e mão secundária incompatível com a arma não entram na conta. Joias da lista também não somam — joia só vale encaixada na árvore de passivas, e o Atlas não sabe o encaixe das joias capturadas. O que não estiver escrito na peça não entra na conta.';
  caixa.appendChild(nota);
  return caixa;
}

// Runas encaixadas na peca, lidas do texto dela (0.23.0): as linhas
// de runa do texto copiado entram na conta da peca, como no programa
// de referencia (resistencias e runas item por item).
function runasDaPeca(item) {
  const runas = [];
  for (const l of String((item && item.texto) || '').split(/\r?\n/)) {
    const s = l.trim();
    // B50 (auditoria 2): efeito de runa e SO a linha que o jogo
    // marca com "(rune)" no fim — ela vem na secao propria da
    // peca, depois do Nivel do Item. A regra antiga procurava a
    // PALAVRA runa em qualquer linha: o nome da peca (um raro
    // chamado "... da Runa") virava efeito de runa inventado e
    // inflava a contagem exibida.
    if (!/\(rune\)\s*$/i.test(s)) continue;
    runas.push(s.replace(/\s*\(rune\)\s*$/i, '').trim());
  }
  return [...new Set(runas)];
}
function ehDuasMaos(item) {
  // Classes que sao SEMPRE de duas maos no PoE 2 (0.33.0): bestas,
  // arcos, cajados e bordoes nao tem versao de uma mao — a besta do
  // Weslley ("Bestas") nao traz "duas maos" escrito em lugar nenhum
  // do texto, e a regra antiga so procurava o texto, marcando a mao
  // secundaria como falta indevida. Lanças, varinhas, cetros, adagas
  // e demais armas de uma mao NAO entram aqui.
  const classeNorm = normIcone((item && item.classe) || '');
  if (/^(bestas|arcos|cajados|bordoes|crossbows|bows|staves|quarterstaves)$/.test(classeNorm)) return true;
  return /two hand|duas mãos|duas maos/i.test(String((item && item.classe) || '') + ' ' + String((item && item.base) || '') + ' ' + String((item && item.nome) || ''));
}
// "O que corrigir primeiro" (0.23.0): a maior brecha das resistencias
// e os slots vazios, na ordem do que mais protege. So usa os totais
// somados das pecas capturadas — sem chute.
function painelCorrigirPrimeiro(itens, tot) {
  const painel = document.createElement('div');
  painel.className = 'painel';
  const h = document.createElement('h2');
  h.textContent = 'O que corrigir primeiro';
  painel.appendChild(h);
  const sugestoes = [];
  const res = [['Fogo', tot.fogo], ['Gelo', tot.frio], ['Raio', tot.raio], ['Caos', tot.caos]]
    .filter(([, v]) => v < 75)
    .sort((a, b) => a[1] - b[1]);
  for (const [nome, v] of res.slice(0, 2)) {
    sugestoes.push('Resistência a ' + nome + ' está em ' + v + '% — faltam ' + (75 - v) + ' pontos para o teto de 75%. É a maior brecha agora: procure a próxima peça com essa resistência, sem perder Vida nem as outras resistências.');
  }
  const grupos = { anel: ['anel1', 'anel2'], frasco: ['frasco1', 'frasco2'], patua: ['patua1', 'patua2', 'patua3'] };
  const ocupados = new Set();
  for (const item of itens) {
    const base = slotDaPeca(item.classe);
    if (!base) continue;
    const destinos = grupos[base] || [base];
    for (const d of destinos) if (!ocupados.has(d)) { ocupados.add(d); break; }
  }
  const nomesSlot = { elmo: 'Elmo', peito: 'Peitoral', luvas: 'Luvas', botas: 'Botas', cinto: 'Cinto', amuleto: 'Amuleto' };
  const vazios = Object.keys(nomesSlot).filter((s) => !ocupados.has(s)).map((s) => nomesSlot[s]);
  if (vazios.length) sugestoes.push('Sem peça capturada em: ' + vazios.join(', ') + '. Capture essas peças com o atalho de equipamento para a conta ficar completa.');
  if (!sugestoes.length) sugestoes.push('Suas resistências estão no teto e os slots principais estão ocupados. Próximo passo: subir a Vida total e o dano da arma.');
  const ul = document.createElement('ul');
  ul.className = 'lista-simples';
  for (const s of sugestoes.slice(0, 4)) {
    const li = document.createElement('li');
    li.textContent = s;
    ul.appendChild(li);
  }
  painel.appendChild(ul);
  return painel;
}

function paginaEquipamento() {
  conteudoEl.innerHTML = '';
  const painel = document.createElement('div');
  painel.className = 'painel';
  const h = document.createElement('h1');
  h.textContent = 'Meu Equipamento';
  painel.appendChild(h);
  const intro = document.createElement('p');
  intro.className = 'texto-fraco';
  intro.textContent = 'Capture as peças que você está usando: passe o mouse sobre a peça no jogo e clique em Capturar peça (ou use o atalho ' + nomeTecla('equipamento') + '). As peças ficam salvas aqui.';
  painel.appendChild(intro);
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn';
  btn.textContent = 'Capturar peça';
  btn.addEventListener('click', async () => {
    mostrarAviso('Capturando a peça sob o mouse...');
    let texto = '';
    try { texto = await window.atlas.capturarItem(); } catch {}
    const item = analisarItem(texto);
    if (!item || !item.nome) {
      mostrarAviso('Nenhum item detectado — passe o mouse sobre a peça no jogo e tente de novo.');
      return;
    }
    try {
      config.equipamentos = await window.atlas.adicionarEquipamento({
        nome: item.nome, base: item.base, raridade: item.raridade, classe: item.classe, texto: item.texto
      });
    } catch { mostrarAviso('Não consegui salvar a peça agora — ela não foi guardada.'); return; }
    mostrarAviso('Peça salva: ' + item.nome);
    if (secaoAtual === 'equipamento') paginaEquipamento();
  });
  painel.appendChild(btn);

  const grade = document.createElement('div');
  grade.className = 'equip-grade';
  const itens = config.equipamentos || [];
  painel.appendChild(montarPaperDoll(itens));
  if (itens.length) {
    painel.appendChild(painelCorrigirPrimeiro(itens, somarTotais(itens)));
  }
  if (!itens.length) {
    const p = document.createElement('p');
    p.className = 'texto-fraco';
    p.textContent = 'Nenhuma peça capturada ainda.';
    grade.appendChild(p);
  }
  itens.forEach((item, i) => {
    const cartao = document.createElement('div');
    cartao.className = 'equip-cartao';
    const nome = document.createElement('div');
    nome.className = 'nome sim-titulo';
    const urlEq = iconesMapa ? (iconesMapa[normIcone(item.nome)] || iconesMapa[normIcone(baseEfetiva(item))] || '') : '';
    if (urlEq) {
      const imgEq = document.createElement('img');
      imgEq.className = 'icone-item';
      imgEq.src = urlEq;
      imgEq.alt = '';
      imgEq.loading = 'lazy';
      nome.appendChild(imgEq);
    }
    const spEq = document.createElement('span');
    spEq.textContent = item.nome || '(sem nome)';
    nome.appendChild(spEq);
    cartao.appendChild(nome);
    const meta = document.createElement('div');
    meta.className = 'meta';
    const partes = [item.raridade, item.classe].filter(Boolean);
    if (item.quando) partes.push(new Date(item.quando).toLocaleString('pt-BR'));
    meta.textContent = partes.join(' · ');
    cartao.appendChild(meta);
    const runasP = runasDaPeca(item);
    if (runasP.length) {
      // Runas uma por linha (0.33.0): o texto copiado traz os efeitos
      // das runas encaixadas, nao os nomes delas — a lista mostra os
      // efeitos, que e o que a peca realmente diz.
      const pr = document.createElement('div');
      pr.className = 'meta';
      const cabR = document.createElement('div');
      cabR.textContent = 'Runas encaixadas (' + runasP.length + ') — efeitos escritos na peça:';
      pr.appendChild(cabR);
      for (const r of runasP) {
        const lr = document.createElement('div');
        lr.textContent = '◆ ' + r;
        pr.appendChild(lr);
      }
      cartao.appendChild(pr);
    }
    if (item.texto) {
      const det = document.createElement('details');
      const sum = document.createElement('summary');
      sum.textContent = 'Ver texto completo da peça';
      const pre = document.createElement('pre');
      pre.textContent = item.texto;
      det.appendChild(sum);
      det.appendChild(pre);
      cartao.appendChild(det);
    }
    const acoes = document.createElement('div');
    acoes.className = 'acoes';
    const resultadoCmp = document.createElement('div');
    resultadoCmp.className = 'cmp-resultado';
    const cmp = document.createElement('button');
    cmp.type = 'button';
    cmp.className = 'btn';
    cmp.textContent = 'Comparar no trade';
    cmp.addEventListener('click', async () => {
      resultadoCmp.textContent = 'Consultando o trade oficial...';
      const dadosItem = analisarItem(item.texto || '');
      if (!dadosItem) { resultadoCmp.textContent = 'Não consegui ler o texto desta peça.'; return; }
      let r = null;
      try {
        r = await window.atlas.precificar({
          nome: dadosItem.nome, base: dadosItem.base, classe: dadosItem.classe,
          raridade: dadosItem.raridade, ilvl: dadosItem.ilvl || null,
          modificadores: dadosItem.modificadores || [],
          liga: item.liga || config.liga
        });
      } catch {}
      resultadoCmp.innerHTML = '';
      if (!r || !r.ok) {
        resultadoCmp.textContent = 'Sem anúncios parecidos agora — tente de novo em alguns segundos.';
        return;
      }
      const titulo = document.createElement('p');
      titulo.className = 'cmp-titulo';
      titulo.textContent = 'Mercado parecido: ≈ ' + fmtN(r.grupo.mediana) + ' ' + nomeMoeda(r.grupo.moeda) + ' (mediana de ' + r.grupo.n + ' anúncios)';
      resultadoCmp.appendChild(titulo);
      for (const c of (r.comparacao || [])) {
        const linha = document.createElement('div');
        linha.className = 'cmp-linha';
        const nome = document.createElement('span');
        nome.textContent = c.linha;
        const valores = document.createElement('span');
        valores.className = 'cmp-valores';
        if (c.medianaMercado == null) {
          valores.textContent = 'seu ' + fmtN(c.seuValor) + ' · mercado —';
        } else {
          const dif = c.medianaMercado ? ((c.seuValor - c.medianaMercado) / c.medianaMercado) * 100 : 0;
          valores.textContent = 'seu ' + fmtN(c.seuValor) + ' · mediana ' + fmtN(c.medianaMercado) + ' (' + (dif > 0 ? '+' : '') + dif.toFixed(0) + '%)';
          if (dif > 0) valores.classList.add('cmp-acima');
          else if (dif < 0) valores.classList.add('cmp-abaixo');
        }
        linha.appendChild(nome);
        linha.appendChild(valores);
        resultadoCmp.appendChild(linha);
      }
      const nota = document.createElement('p');
      nota.className = 'texto-fraco';
      nota.textContent = 'Comparação simples com a mediana dos anúncios parecidos: nem todo atributo maior é melhor em toda build — confira o conjunto antes de trocar.';
      resultadoCmp.appendChild(nota);
    });
    acoes.appendChild(cmp);
    const rem = document.createElement('button');
    rem.type = 'button';
    rem.className = 'btn';
    rem.textContent = 'Remover';
    rem.addEventListener('click', async () => {
      try { config.equipamentos = await window.atlas.removerEquipamento(i); }
      catch { mostrarAviso('Não consegui salvar essa mudança agora — ela foi desfeita.'); return; }
      if (secaoAtual === 'equipamento') paginaEquipamento();
    });
    acoes.appendChild(rem);
    cartao.appendChild(acoes);
    cartao.appendChild(resultadoCmp);
    grade.appendChild(cartao);
  });
  if (itens.length) {
    const hTodas = document.createElement('h2');
    hTodas.textContent = 'Todas as peças capturadas';
    hTodas.style.marginTop = '22px';
    painel.appendChild(hTodas);
  }
  painel.appendChild(grade);
  conteudoEl.appendChild(painel);
  if (!iconesMapa) carregarIcones().then(() => { if (secaoAtual === 'equipamento') paginaEquipamento(); });
}

function paginaBuilds() {
  conteudoEl.innerHTML = '';
  const painel = document.createElement('div');
  painel.className = 'painel';
  const h = document.createElement('h1');
  h.textContent = 'Builds';
  painel.appendChild(h);
  const intro = document.createElement('p');
  intro.className = 'texto-fraco';
  intro.textContent = 'Cole o código do Path of Building ou um link: pobb.in, Maxroll (pob), poe.ninja (pob), poe2db e pob.codes importam direto; link de guia (Mobalytics, Maxroll, poe.ninja) mostra o passo a passo para copiar o código do próprio guia. Vale também colar o conteúdo de um arquivo .build. O Atlas guarda os dados da build (variantes da árvore, itens, habilidades e suportes) — os textos do guia ficam no site.';
  painel.appendChild(intro);

  const linha = document.createElement('div');
  linha.className = 'linha-form';
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'campo-texto';
  input.placeholder = 'Cole o código do Path of Building ou um link de build...';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn';
  btn.textContent = 'Importar';
  const status = document.createElement('p');
  status.className = 'texto-fraco';
  const guiaCx = document.createElement('div');
  guiaCx.className = 'guia-passos';
  function mostrarGuia(guia) {
    guiaCx.innerHTML = '';
    if (!guia) return;
    const titulo = document.createElement('p');
    const forte = document.createElement('strong');
    forte.textContent = 'Link de guia do ' + guia.rotulo + ' — esse link não é lido direto. É assim que a build entra:';
    titulo.appendChild(forte);
    guiaCx.appendChild(titulo);
    const ol = document.createElement('ol');
    for (const passo of guia.passos || []) {
      const li = document.createElement('li');
      li.textContent = passo;
      ol.appendChild(li);
    }
    guiaCx.appendChild(ol);
    const abrir = document.createElement('button');
    abrir.type = 'button';
    abrir.className = 'btn';
    abrir.textContent = 'Abrir o guia';
    abrir.addEventListener('click', () => window.atlas.abrirUrl(guia.url));
    guiaCx.appendChild(abrir);
  }
  async function importarDe(texto) {
    if (!texto || !texto.trim()) { status.textContent = 'Cole o código da build ou um link primeiro.'; return; }
    status.textContent = 'Importando (buscando e lendo os dados da build)...';
    mostrarGuia(null);
    btn.disabled = true;
    let r = null;
    try { r = await window.atlas.importarBuild(texto); } catch {}
    btn.disabled = false;
    if (r && r.ok) {
      config.builds = r.builds;
      status.textContent = 'Build importada e salva.';
      paginaBuilds();
    } else if (r && r.guia) {
      status.textContent = '';
      mostrarGuia(r.guia);
    } else {
      status.textContent = (r && r.erro) ? r.erro : 'Não consegui importar agora.';
    }
  }
  btn.addEventListener('click', () => importarDe(input.value));
  linha.appendChild(input);
  linha.appendChild(btn);
  painel.appendChild(linha);
  painel.appendChild(status);
  painel.appendChild(guiaCx);

  const det = document.createElement('details');
  const sum = document.createElement('summary');
  sum.textContent = 'Ou salve uma build colando o texto dela (código/link/.build aqui também importa)';
  det.appendChild(sum);
  const nomeIn = document.createElement('input');
  nomeIn.type = 'text';
  nomeIn.className = 'campo-texto';
  nomeIn.placeholder = 'Nome da build';
  nomeIn.style.marginTop = '8px';
  const textoIn = document.createElement('textarea');
  textoIn.className = 'campo-texto';
  textoIn.rows = 5;
  textoIn.placeholder = 'Cole aqui o código do Path of Building, um link, o conteúdo de um arquivo .build — ou um texto livre da build (gemas, itens, anotações...)';
  textoIn.style.marginTop = '8px';
  const btnTexto = document.createElement('button');
  btnTexto.type = 'button';
  btnTexto.className = 'btn';
  btnTexto.textContent = 'Salvar build colada';
  btnTexto.style.marginTop = '8px';
  btnTexto.addEventListener('click', async () => {
    const t = textoIn.value.trim();
    const pareceFonte = t.startsWith('<') || t.startsWith('{') || t.includes('://') || t.length > 300;
    if (pareceFonte) {
      mostrarAviso('Importando o que foi colado...');
      let r = null;
      try { r = await window.atlas.importarBuild(t); } catch {}
      if (r && r.ok) { config.builds = r.builds; paginaBuilds(); }
      else if (r && r.guia) mostrarAviso('Isso é um link de guia do ' + r.guia.rotulo + ': use o campo Importar no topo da aba, que mostra o passo a passo.');
      else mostrarAviso((r && r.erro) || 'Não consegui importar.');
      return;
    }
    let r = null;
    try { r = await window.atlas.adicionarBuildTexto({ nome: nomeIn.value, texto: textoIn.value }); } catch {}
    if (r && r.ok) { config.builds = r.builds; paginaBuilds(); }
    else mostrarAviso((r && r.erro) || 'Não consegui salvar.');
  });
  det.appendChild(nomeIn);
  det.appendChild(textoIn);
  det.appendChild(btnTexto);
  painel.appendChild(det);
  conteudoEl.appendChild(painel);

  const lista = document.createElement('div');
  const builds = config.builds || [];
  if (!builds.length) {
    const p = document.createElement('p');
    p.className = 'texto-fraco';
    p.textContent = 'Nenhuma build salva ainda.';
    lista.appendChild(p);
  }
  builds.forEach((b, i) => {
    const cartao = document.createElement('div');
    cartao.className = 'cartao';
    cartao.id = 'build-cartao-' + i;
    const nome = document.createElement('div');
    nome.className = 'nome';
    nome.textContent = b.nome || '(sem nome)';
    cartao.appendChild(nome);
    const meta = document.createElement('div');
    meta.className = 'meta';
    const partes = [];
    if (b.classe) partes.push(b.classe);
    if (b.importadoEm) partes.push('salva em ' + new Date(b.importadoEm).toLocaleString('pt-BR'));
    meta.textContent = partes.join(' · ');
    cartao.appendChild(meta);
    (b.variantes || []).forEach((v, vi) => {
      const bloco = document.createElement('details');
      bloco.className = 'detalhes-bloco build-variante';
      if (vi === 0) bloco.open = true;
      // Sanfona (0.43.0, mesmo comportamento do Guia da Campanha):
      // abrir uma secao de ato fecha as outras da mesma build.
      bloco.addEventListener('toggle', () => {
        if (!bloco.open) return;
        for (const outro of cartao.querySelectorAll('details.build-variante[open]')) {
          if (outro !== bloco) outro.open = false;
        }
      });
      const sum = document.createElement('summary');
      sum.textContent = v.nome;
      bloco.appendChild(sum);
      if (v.passivas) {
        const pp = document.createElement('p');
        pp.className = 'texto-fraco';
        pp.textContent = 'Passivas: ' + v.passivas;
        bloco.appendChild(pp);
      }
      // B43: rotulo dos conjuntos de origem (ativos no PoB) —
      // sem misturar com os conjuntos de outras fases, que ficam
      // guardados na build.
      if (v.conjuntoItens || v.conjuntoHabilidades) {
        const pc = document.createElement('p');
        pc.className = 'texto-fraco';
        const partesC = [];
        if (v.conjuntoItens) partesC.push('itens do conjunto "' + v.conjuntoItens + '"');
        if (v.conjuntoHabilidades) partesC.push('habilidades do conjunto "' + v.conjuntoHabilidades + '"');
        pc.textContent = 'Origem no Path of Building: ' + partesC.join(' · ') + ' (os conjuntos ativos lá).';
        bloco.appendChild(pc);
      }
      bloco.appendChild(painelEquipBuild(v));
      cartao.appendChild(bloco);
    });
    if (b.texto) {
      const detTexto = document.createElement('details');
      detTexto.className = 'detalhes-bloco';
      const sumTexto = document.createElement('summary');
      sumTexto.textContent = 'Texto da build';
      detTexto.appendChild(sumTexto);
      const pre = document.createElement('pre');
      pre.style.whiteSpace = 'pre-wrap';
      pre.style.fontSize = '0.85rem';
      pre.textContent = b.texto;
      detTexto.appendChild(pre);
      cartao.appendChild(detTexto);
    }
    const acoes = document.createElement('div');
    acoes.className = 'acoes';
    if (b.url) {
      const abrir = document.createElement('button');
      abrir.type = 'button';
      abrir.className = 'btn';
      // B53: o botao usa a fonte REAL da build (nomeFonteBuild),
      // nao 'Mobalytics' para qualquer URL.
      abrir.textContent = 'Abrir na fonte (' + nomeFonteBuild(b) + ')';
      abrir.addEventListener('click', () => window.atlas.abrirUrl(b.url));
      acoes.appendChild(abrir);
    }
    const rem = document.createElement('button');
    rem.type = 'button';
    rem.className = 'btn';
    rem.textContent = 'Remover';
    rem.addEventListener('click', async () => {
      try { config.builds = await window.atlas.removerBuild(i); }
      catch { mostrarAviso('Não consegui salvar essa mudança agora — ela foi desfeita.'); return; }
      paginaBuilds();
    });
    acoes.appendChild(rem);
    cartao.appendChild(acoes);
    lista.appendChild(cartao);
  });
  // 0.18.1: abas internas da Builds — Árvore | Habilidades e Equipamentos
  const abas = document.createElement('div');
  abas.className = 'builds-abas';
  const abaArvore = document.createElement('button');
  abaArvore.type = 'button';
  abaArvore.className = 'btn builds-aba ativa';
  abaArvore.textContent = 'Árvore';
  const abaHab = document.createElement('button');
  abaHab.type = 'button';
  abaHab.className = 'btn builds-aba';
  abaHab.textContent = 'Habilidades e Equipamentos';
  abas.appendChild(abaArvore);
  abas.appendChild(abaHab);
  conteudoEl.appendChild(abas);
  const secaoArvore = document.createElement('div');
  const secaoHab = document.createElement('div');
  conteudoEl.appendChild(secaoArvore);
  conteudoEl.appendChild(secaoHab);
  function mostrarAba(qual) {
    const arv = qual === 'arvore';
    secaoArvore.style.display = arv ? '' : 'none';
    secaoHab.style.display = arv ? 'none' : '';
    abaArvore.classList.toggle('ativa', arv);
    abaHab.classList.toggle('ativa', !arv);
    if (arv) window.dispatchEvent(new Event('resize'));
  }
  abaArvore.addEventListener('click', () => mostrarAba('arvore'));
  abaHab.addEventListener('click', () => mostrarAba('hab'));
  mostrarAba('arvore');
  secaoHab.appendChild(lista);
  const notaHab = document.createElement('p');
  notaHab.className = 'texto-fraco';
  notaHab.textContent = 'Itens, habilidades com os suportes ligados, joias da árvore e os slots de equipamento vêm do código do Path of Building (ou do link direto) importado na aba Árvore. Builds salvas só como texto ou por guias antigos podem mostrar menos detalhes — importe pelo código para ver tudo.';
  secaoHab.appendChild(notaHab);
  painelConstrutor(secaoArvore);
  painelArvore(secaoArvore);
  painelCompararExterno(secaoArvore);
  const detComp = document.createElement('details');
  detComp.className = 'detalhes-bloco';
  const sumComp = document.createElement('summary');
  sumComp.textContent = 'Comparar builds salvas lado a lado';
  detComp.appendChild(sumComp);
  secaoArvore.appendChild(detComp);
  painelComparar(detComp);
  if (!iconesMapa) carregarIcones().then(() => { if (secaoAtual === 'builds') paginaBuilds(); });
}

/* ================= Craft 0.15.0: simulador =================
   Dados: bases e modificadores reais do jogo (conjunto publico
   RePoE/PoE2, gerado dos arquivos do jogo), resumidos em
   assets/craft.json. As chances sao ESTIMATIVAS pelos pesos dos
   modificadores — o jogo tem regras extras (niveis de area, grupos
   especiais) que a estimativa nao cobre. */
let craftDados = null;
let craftCarregando = null;
async function carregarCraft() {
  if (craftDados) return craftDados;
  if (!craftCarregando) {
    craftCarregando = (async () => {
      try { craftDados = await window.atlas.lerCraft(); } catch {}
      return craftDados;
    })();
  }
  return craftCarregando;
}
let iconesMapa = null;
async function carregarIcones() {
  if (iconesMapa) return iconesMapa;
  try { iconesMapa = await window.atlas.iconesItens(); } catch {}
  if (!iconesMapa) iconesMapa = {};
  return iconesMapa;
}
function normIcone(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
}

// Grade de icones grandes com o nome embaixo (0.18.0): usada nas Builds
// (itens e gemas da variante) e nos premios das mecanicas do Farm. Sem
// icone no mapa, a celula mostra so o nome — nunca um icone errado.
function gradeIconesNomes(rotulo, nomes) {
  const caixa = document.createElement('div');
  caixa.className = 'icones-bloco';
  if (rotulo) {
    const h4 = document.createElement('h4');
    h4.className = 'icones-rotulo';
    h4.textContent = rotulo;
    caixa.appendChild(h4);
  }
  const grade = document.createElement('div');
  grade.className = 'icones-grade';
  for (const bruto of nomes) {
    const nome = typeof bruto === 'string' ? bruto : (bruto && (bruto.nome || bruto.name) ? String(bruto.nome || bruto.name) : '');
    if (!nome) continue;
    grade.appendChild(celulaIcone(nome));
  }
  caixa.appendChild(grade);
  return caixa;
}

// Celula de icone grande com o nome embaixo. Sem icone no mapa, a
// celula mostra so o nome — e se a imagem falhar, ela some (regra
// global da 0.18.1): nunca um icone quebrado nem de outro item.
function celulaIcone(nome) {
  const cel = document.createElement('div');
  cel.className = 'icone-celula';
  cel.title = nome;
  const url = iconesMapa ? (iconesMapa[normIcone(nome)] || '') : '';
  if (url) {
    const img = document.createElement('img');
    img.className = 'icone-item';
    img.src = url;
    img.alt = '';
    img.loading = 'lazy';
    cel.appendChild(img);
  }
  const sp = document.createElement('span');
  sp.className = 'icone-nome';
  sp.textContent = nome;
  cel.appendChild(sp);
  return cel;
}

// Habilidades com a fileira de suportes de cada uma (0.18.1, dados
// do codigo do PoB: habilidade -> suportes ligados nela).
function blocoHabilidades(habs) {
  const caixa = document.createElement('div');
  caixa.className = 'icones-bloco';
  const h4 = document.createElement('h4');
  h4.className = 'icones-rotulo';
  h4.textContent = 'Habilidades e suportes';
  caixa.appendChild(h4);
  for (const hab of habs) {
    if (!hab || !hab.nome) continue;
    const linha = document.createElement('div');
    linha.className = 'habilidade';
    linha.appendChild(celulaIcone(hab.nome));
    if (hab.suportes && hab.suportes.length) {
      const rot = document.createElement('span');
      rot.className = 'texto-fraco';
      rot.textContent = 'suportes:';
      linha.appendChild(rot);
      const sup = document.createElement('div');
      sup.className = 'hab-suportes';
      for (const s of hab.suportes) sup.appendChild(celulaIcone(s));
      linha.appendChild(sup);
    }
    caixa.appendChild(linha);
  }
  return caixa;
}

// Equipamentos por slot (do codigo do PoB: slot -> peca equipada).
function listaSlots(itens) {
  const caixa = document.createElement('div');
  caixa.className = 'icones-bloco';
  const h4 = document.createElement('h4');
  h4.className = 'icones-rotulo';
  h4.textContent = 'Equipamentos por slot';
  caixa.appendChild(h4);
  const ul = document.createElement('ul');
  ul.className = 'slot-lista';
  for (const it of itens) {
    if (!it || typeof it !== 'object' || !it.slot || !it.nome) continue;
    const li = document.createElement('li');
    const forte = document.createElement('strong');
    forte.textContent = it.slot;
    li.appendChild(forte);
    li.appendChild(document.createTextNode(' — ' + it.nome + (it.base ? ' (' + it.base + ')' : '')));
    ul.appendChild(li);
  }
  caixa.appendChild(ul);
  return caixa;
}

// ===== Habilidades e Equipamentos da build (0.27.2) =====
// Paper-doll identico ao inventario do jogo, medido ao vivo no
// Central (mapa de funcoes, secoes 4.1 e 5): grade de 8 colunas x 7
// linhas, slots SO com a arte original (sem nome, sem modificadores,
// sem texto dentro do slot), fundo translucido dourado/oliva, seletor
// ARMAS I/II centralizado acima e a fileira Frasco 1 - Patua 1..3 -
// Frasco 2 centrada abaixo. Joias da Arvore em slots 1x1 so com a
// arte. Habilidades: gema principal com nome, Nv, Q% e a etiqueta de
// onde esta encaixada; suportes em linhas embaixo, sem caixas.
const DOLL_BUILD_SLOTS = [
  { id: 'arma1', area: '1 / 1 / 4 / 3' },
  { id: 'elmo', area: '1 / 4 / 3 / 6' },
  { id: 'amuleto', area: '1 / 6 / 2 / 7' },
  { id: 'arma2', area: '1 / 7 / 4 / 9' },
  { id: 'anel1', area: '3 / 3 / 4 / 4' },
  { id: 'peito', area: '3 / 4 / 6 / 6' },
  { id: 'anel2', area: '3 / 6 / 4 / 7' },
  { id: 'luvas', area: '4 / 1 / 6 / 3' },
  { id: 'botas', area: '4 / 7 / 6 / 9' },
  { id: 'cinto', area: '6 / 4 / 7 / 6' }
];
const DOLL_BUILD_FILEIRA = ['frasco1', 'patua1', 'patua2', 'patua3', 'frasco2'];

function chaveSlotBuild(bruto) {
  const s = normIcone(bruto || '').replace(/[^a-z0-9]/g, '');
  if (!s) return null;
  const reserva = s.indexOf('swap') >= 0;
  const t = s.replace('swap', '');
  let chave = '';
  if (t === 'weapon1' || t === 'mainhand') chave = 'arma1';
  else if (t === 'weapon2' || t === 'offhand' || t === 'offhand1') chave = 'arma2';
  else if (t === 'helmet' || t === 'helm') chave = 'elmo';
  else if (t === 'bodyarmour' || t === 'body' || t === 'armour') chave = 'peito';
  else if (t === 'gloves') chave = 'luvas';
  else if (t === 'boots') chave = 'botas';
  else if (t === 'belt') chave = 'cinto';
  else if (t === 'amulet') chave = 'amuleto';
  else if (t === 'ring1') chave = 'anel1';
  else if (t === 'ring2') chave = 'anel2';
  else if (t === 'ring') chave = 'anel';
  else if (t === 'flask1') chave = 'frasco1';
  else if (t === 'flask2') chave = 'frasco2';
  else if (t === 'flask') chave = 'frasco';
  else if (/^charm[123]$/.test(t)) chave = 'patua' + t.slice(5);
  else if (t === 'charm') chave = 'patua';
  if (!chave) return null;
  return { chave, reserva };
}

function rotuloLocalGema(slot) {
  const k = chaveSlotBuild(slot);
  if (!k) return '';
  const mapa = { arma1: 'Arma 1', arma2: 'Arma 2', peito: 'Armadura de Corpo', cinto: 'Cinto', elmo: 'Elmo', luvas: 'Luvas', botas: 'Botas', amuleto: 'Amuleto', anel1: 'Anel 1', anel2: 'Anel 2', anel: 'Anel' };
  let r = mapa[k.chave] || '';
  if (r && k.reserva) r += ' (reserva)';
  return r;
}

function celulaDollBuild(item, area) {
  const cel = document.createElement('div');
  cel.className = 'slot-doll';
  if (area) cel.style.gridArea = area;
  if (item) {
    cel.title = item.nome + (item.base && item.base !== item.nome ? ' (' + item.base + ')' : '');
    const url = iconesMapa ? (iconesMapa[normIcone(item.nome)] || iconesMapa[normIcone(item.base)] || '') : '';
    if (url) {
      const img = document.createElement('img');
      img.src = url; img.alt = ''; img.loading = 'lazy';
      cel.appendChild(img);
    }
  } else {
    cel.classList.add('vazio');
  }
  return cel;
}

function montarDollBuild(itens, conjunto) {
  const porChave = {};
  const grupos = { anel: ['anel1', 'anel2'], frasco: ['frasco1', 'frasco2'], patua: ['patua1', 'patua2', 'patua3'] };
  for (const it of itens) {
    if (!it || typeof it !== 'object' || !it.nome) continue;
    const k = chaveSlotBuild(it.slot);
    if (!k) continue;
    let chave = k.chave;
    if (k.reserva) { if (chave === 'arma1' || chave === 'arma2') chave += 'R'; else continue; }
    const destinos = grupos[chave] || [chave];
    for (const d of destinos) { if (!porChave[d]) { porChave[d] = it; break; } }
  }
  const coluna = document.createElement('div');
  coluna.className = 'doll-coluna';
  const doll = document.createElement('div');
  doll.className = 'doll doll-build';
  for (const s of DOLL_BUILD_SLOTS) {
    let item = porChave[s.id];
    if (conjunto === 2 && s.id === 'arma1') item = porChave.arma1R;
    if (conjunto === 2 && s.id === 'arma2') item = porChave.arma2R;
    doll.appendChild(celulaDollBuild(item, s.area));
  }
  coluna.appendChild(doll);
  const fileira = document.createElement('div');
  fileira.className = 'doll-fileira doll-build';
  for (const id of DOLL_BUILD_FILEIRA) fileira.appendChild(celulaDollBuild(porChave[id]));
  coluna.appendChild(fileira);
  return coluna;
}

function iconeGema(nome, classe, marcador) {
  const url = iconesMapa ? (iconesMapa[normIcone(nome)] || '') : '';
  if (url) {
    const img = document.createElement('img');
    img.className = classe; img.src = url; img.alt = ''; img.loading = 'lazy';
    return img;
  }
  const sp = document.createElement('span');
  sp.className = classe + ' hab-sem-icone';
  sp.textContent = marcador || '';
  return sp;
}

function blocoHabilidadesNovo(habs) {
  const caixa = document.createElement('div');
  caixa.className = 'icones-bloco';
  const h4 = document.createElement('h4');
  h4.className = 'icones-rotulo';
  h4.textContent = 'Habilidades';
  caixa.appendChild(h4);
  const grade = document.createElement('div');
  grade.className = 'hab-grade';
  for (const hab of habs) {
    if (!hab || !hab.nome) continue;
    const g = document.createElement('div');
    g.className = 'hab-grupo';
    const p = document.createElement('div');
    p.className = 'hab-principal';
    p.appendChild(iconeGema(hab.nome, 'hab-icone', ''));
    const nm = document.createElement('span');
    nm.className = 'hab-nome';
    nm.textContent = hab.nome;
    p.appendChild(nm);
    const meta = [];
    if (hab.nivel) meta.push('Nv ' + hab.nivel);
    if (hab.qualidade) meta.push('Q ' + hab.qualidade + '%');
    const local = rotuloLocalGema(hab.slot);
    if (local) meta.push(local);
    if (meta.length) {
      const mt = document.createElement('span');
      mt.className = 'hab-meta';
      mt.textContent = meta.join(' · ');
      p.appendChild(mt);
    }
    g.appendChild(p);
    for (const sup of (hab.suportes || [])) {
      const nomeSup = typeof sup === 'string' ? sup : (sup && sup.nome) || '';
      if (!nomeSup) continue;
      const l = document.createElement('div');
      l.className = 'hab-sup';
      l.appendChild(iconeGema(nomeSup, 'hab-icone-sup', '○'));
      const sn = document.createElement('span');
      sn.textContent = nomeSup + (typeof sup === 'object' && sup.nivel ? ' · Nv ' + sup.nivel : '');
      l.appendChild(sn);
      g.appendChild(l);
    }
    grade.appendChild(g);
  }
  caixa.appendChild(grade);
  return caixa;
}

function painelEquipBuild(v) {
  const frag = document.createDocumentFragment();
  const itens = (v.itens || []).filter((i) => i && typeof i === 'object' && i.nome);
  if (itens.length) {
    const caixa = document.createElement('div');
    caixa.className = 'icones-bloco';
    const h4 = document.createElement('h4');
    h4.className = 'icones-rotulo';
    h4.textContent = 'Equipamentos';
    caixa.appendChild(h4);
    const sel = document.createElement('div');
    sel.className = 'armas-seletor';
    const rot = document.createElement('span');
    rot.className = 'armas-rotulo';
    rot.textContent = 'ARMAS';
    sel.appendChild(rot);
    const area = document.createElement('div');
    const botoes = [];
    for (const n of [1, 2]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn armas-btn' + (n === 1 ? ' ativa' : '');
      b.textContent = n === 1 ? 'I' : 'II';
      b.addEventListener('click', () => {
        botoes.forEach((x, xi) => x.classList.toggle('ativa', xi === n - 1));
        area.replaceChildren(montarDollBuild(itens, n));
      });
      botoes.push(b);
      sel.appendChild(b);
    }
    caixa.appendChild(sel);
    area.appendChild(montarDollBuild(itens, 1));
    caixa.appendChild(area);
    frag.appendChild(caixa);
  }
  if (v.joias && v.joias.length) {
    const caixa = document.createElement('div');
    caixa.className = 'icones-bloco';
    const h4 = document.createElement('h4');
    h4.className = 'icones-rotulo';
    h4.textContent = 'Joias da Árvore';
    caixa.appendChild(h4);
    const coluna = document.createElement('div');
    coluna.className = 'doll-coluna';
    const linha = document.createElement('div');
    linha.className = 'joias-linha';
    for (const j of v.joias) {
      const nomeJ = typeof j === 'string' ? j : (j && j.nome) || '';
      if (!nomeJ) continue;
      linha.appendChild(celulaDollBuild({ nome: nomeJ, base: '' }));
    }
    coluna.appendChild(linha);
    caixa.appendChild(coluna);
    frag.appendChild(caixa);
  }
  const habs = (v.habilidades && v.habilidades.length)
    ? v.habilidades
    : (v.gemas || []).map((g) => ({ nome: typeof g === 'string' ? g : (g && g.nome) || '', suportes: [] }));
  if (habs.length) frag.appendChild(blocoHabilidadesNovo(habs));
  return frag;
}

const MOEDAS_SIM = [
  { id: 'transmutacao', nome: 'Transmutação', en: 'Orb of Transmutation' },
  { id: 'aumento', nome: 'Aumento', en: 'Orb of Augmentation' },
  { id: 'alquimia', nome: 'Alquimia', en: 'Orb of Alchemy' },
  { id: 'regal', nome: 'Real (Regal)', en: 'Regal Orb' },
  { id: 'exaltado', nome: 'Exaltado', en: 'Exalted Orb' },
  { id: 'caos', nome: 'Caos', en: 'Chaos Orb' },
  { id: 'anulacao', nome: 'Anulação', en: 'Orb of Annulment' },
  { id: 'vaal', nome: 'Vaal', en: 'Vaal Orb' },
  { id: 'essencia-menor', nome: 'Essência Menor', en: 'Lesser Essence of the Body' },
  { id: 'essencia-maior', nome: 'Essência Maior', en: 'Greater Essence of the Body' },
  { id: 'essencia-perfeita', nome: 'Essência Perfeita', en: 'Perfect Essence of the Body' }
];
// Pressagios do simulador (0.24.0): ficam armados e o proximo uso da
// moeda certa consome — os mesmos efeitos dos pressagios do jogo.
const PRESSAGIOS_SIM = [
  { id: 'exaltacao-maior', nome: 'Exaltação Maior', desc: 'O próximo Exaltado adiciona 2 modificadores.' },
  { id: 'entalhe', nome: 'Entalhe', desc: 'O próximo Caos remove o modificador mais fraco (maior número de tier) em vez de um aleatório.' },
  { id: 'sinistral', nome: 'Sinistral', desc: 'O próximo Exaltado só adiciona prefixo.' },
  { id: 'dextral', nome: 'Dextral', desc: 'O próximo Exaltado só adiciona sufixo.' }
];

let sim = null;

function pesoDoMod(mod, base) {
  let peso = 0;
  for (const t of base.tags) if (mod.pesos[t]) peso = Math.max(peso, mod.pesos[t]);
  if (!peso && mod.pesos['default']) peso = mod.pesos['default'];
  return peso;
}
function modsElegiveis(base, ilvl, gens, gruposUsados) {
  // Nos dados crus, a mesma familia de modificador aparece em varias
  // entradas gemeas (uma por tipo de item). Para ESTA base, vale a de
  // maior peso; as gemeas com o mesmo texto sao fundidas numa so, e o
  // tier e recalculado dentro da familia ja fundida (T1 = maior nivel).
  const porTexto = new Map();
  for (const id of Object.keys(craftDados.mods)) {
    const m = craftDados.mods[id];
    if (m.req > ilvl) continue;
    if (!gens.includes(m.gen)) continue;
    if (gruposUsados && gruposUsados.has(m.grupo)) continue;
    const peso = pesoDoMod(m, base);
    if (peso <= 0) continue;
    const chave = m.grupo + '|' + m.texto;
    const atual = porTexto.get(chave);
    if (!atual || peso > atual.peso) porTexto.set(chave, { id, m, peso });
  }
  const saida = [...porTexto.values()];
  const familias = new Map();
  for (const x of saida) {
    if (!familias.has(x.m.grupo)) familias.set(x.m.grupo, []);
    familias.get(x.m.grupo).push(x);
  }
  for (const fam of familias.values()) {
    fam.sort((a, b) => b.m.req - a.m.req);
    fam.forEach((x, i) => { x.tierLocal = i + 1; });
  }
  return saida;
}
function sortearMod(pool) {
  const total = pool.reduce((s, x) => s + x.peso, 0);
  let r = Math.random() * total;
  for (const x of pool) { r -= x.peso; if (r <= 0) return x; }
  return pool[pool.length - 1];
}
function rolarTexto(texto) {
  return texto.replace(/\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)/g, (_m, a, b) => {
    const va = parseFloat(a);
    const vb = parseFloat(b);
    if (Number.isInteger(va) && Number.isInteger(vb)) return String(Math.floor(va + Math.random() * (vb - va + 1)));
    return (va + Math.random() * (vb - va)).toFixed(1);
  });
}
function limitesSim(raridade) {
  if (raridade === 'magico') return { pre: 1, suf: 1 };
  if (raridade === 'raro') return { pre: 3, suf: 3 };
  return { pre: 0, suf: 0 };
}
function gensLivresSim() {
  const lim = limitesSim(sim.raridade);
  const pre = sim.mods.filter((x) => x.gen === 0).length;
  const suf = sim.mods.filter((x) => x.gen === 1).length;
  const gens = [];
  if (pre < lim.pre) gens.push(0);
  if (suf < lim.suf) gens.push(1);
  return gens;
}
function adicionarModSim(gensForcadas) {
  const base = craftDados.bases[sim.baseId];
  const grupos = new Set(sim.mods.map((x) => x.grupo));
  const pool = modsElegiveis(base, sim.ilvl, gensForcadas || gensLivresSim(), grupos);
  if (!pool.length) return null;
  const esc = sortearMod(pool);
  const item = { id: esc.id, gen: esc.m.gen, grupo: esc.m.grupo, tier: esc.tierLocal || esc.m.tier, nome: esc.m.nome, texto: rolarTexto(esc.m.texto) };
  sim.mods.push(item);
  return item;
}
function snapshotSim() {
  sim.historico.push(JSON.stringify({ raridade: sim.raridade, mods: sim.mods, corrompido: sim.corrompido }));
  if (sim.historico.length > 60) sim.historico.shift();
}
function logSim(msg) {
  sim.log.unshift(msg);
  sim.log = sim.log.slice(0, 8);
}
function aplicarMoedaSim(id) {
  if (!sim) return;
  if (sim.corrompido) { mostrarAviso('Item corrompido: nenhuma moeda funciona mais nele.'); return; }
  const erro = (m) => mostrarAviso(m);
  if (id === 'transmutacao') {
    if (sim.raridade !== 'normal') return erro('Transmutação só funciona em item normal (branco).');
    snapshotSim();
    sim.raridade = 'magico';
    const m = adicionarModSim();
    logSim('Transmutação: virou mágico' + (m ? ' com "' + m.texto + '"' : '') + '.');
  } else if (id === 'aumento') {
    if (sim.raridade !== 'magico') return erro('Aumento só funciona em item mágico.');
    if (sim.mods.length >= 2) return erro('Item mágico já tem os 2 modificadores (1 prefixo + 1 sufixo).');
    snapshotSim();
    const m = adicionarModSim();
    if (!m) { sim.historico.pop(); return erro('Nenhum modificador elegível para esta base/nível.'); }
    logSim('Aumento: adicionou "' + m.texto + '" (Tier ' + m.tier + ').');
  } else if (id === 'alquimia') {
    if (sim.raridade !== 'normal') return erro('Alquimia só funciona em item normal (branco).');
    snapshotSim();
    sim.raridade = 'raro';
    let n = 0;
    for (let i = 0; i < 4; i++) if (adicionarModSim()) n++;
    logSim('Alquimia: virou raro com ' + n + ' modificadores.');
  } else if (id === 'regal') {
    if (sim.raridade !== 'magico') return erro('Orbe Real só funciona em item mágico (vira raro).');
    snapshotSim();
    sim.raridade = 'raro';
    const m = adicionarModSim();
    logSim('Orbe Real: virou raro' + (m ? ' e adicionou "' + m.texto + '" (Tier ' + m.tier + ')' : '') + '.');
  } else if (id === 'exaltado') {
    if (sim.raridade !== 'raro') return erro('Exaltado só funciona em item raro.');
    if (sim.mods.length >= 6) return erro('Item raro já tem os 6 modificadores (3 prefixos + 3 sufixos).');
    snapshotSim();
    let gensP = null;
    if (sim.pressagio === 'sinistral') gensP = [0];
    if (sim.pressagio === 'dextral') gensP = [1];
    const m = adicionarModSim(gensP);
    if (!m) { sim.historico.pop(); return erro('Nenhum modificador elegível para esta base/nível.'); }
    let extraP = '';
    if (sim.pressagio === 'exaltacao-maior') {
      const m2 = adicionarModSim(gensP);
      if (m2) extraP = ' Presságio da Exaltação Maior: entrou também "' + m2.texto + '" (Tier ' + m2.tier + ').';
    }
    if (sim.pressagio) sim.pressagio = null;
    logSim('Exaltado: adicionou "' + m.texto + '" (Tier ' + m.tier + ').' + extraP);
  } else if (id === 'caos') {
    if (sim.raridade !== 'raro') return erro('Caos só funciona em item raro.');
    if (!sim.mods.length) return erro('Item sem modificadores para o Caos trocar.');
    snapshotSim();
    let fora;
    if (sim.pressagio === 'entalhe') {
      let idx = 0;
      sim.mods.forEach((x, i) => { if ((x.tier || 0) >= (sim.mods[idx].tier || 0)) idx = i; });
      fora = sim.mods.splice(idx, 1)[0];
      sim.pressagio = null;
      logSim('Presságio do Entalhe: o Caos tirou o modificador mais fraco.');
    } else {
      fora = sim.mods.splice(Math.floor(Math.random() * sim.mods.length), 1)[0];
    }
    const m = adicionarModSim();
    logSim('Caos: saiu "' + fora.texto + '"' + (m ? ' e entrou "' + m.texto + '" (Tier ' + m.tier + ')' : '') + '.');
  } else if (id === 'essencia-menor' || id === 'essencia-maior' || id === 'essencia-perfeita') {
    sim.essenciaPendente = id.replace('essencia-', '');
    renderSim();
    return;
  } else if (id === 'anulacao') {
    if (!sim.mods.length) return erro('Item sem modificadores para anular.');
    snapshotSim();
    const fora = sim.mods.splice(Math.floor(Math.random() * sim.mods.length), 1)[0];
    logSim('Anulação: removeu "' + fora.texto + '".');
  } else if (id === 'vaal') {
    snapshotSim();
    sim.corrompido = true;
    logSim('Orbe Vaal: item CORROMPIDO. Nenhuma moeda funciona mais nele (nesta simulação, sem efeito extra).');
  }
  renderSim();
}

// Essencias do simulador (0.24.0): a essencia garante UMA familia de
// modificador e NAO apaga o que ja esta no item (comportamento da
// beta.9 do programa de referencia). As familias vem do proprio pool
// de dados desta base — nada inventado. Menor: qualquer tier da
// familia; Maior: ate T3; Perfeita: ate T2 (recorte da simulacao).
function familiasEssencia() {
  const base = craftDados.bases[sim.baseId];
  const grupos = new Set(sim.mods.map((x) => x.grupo));
  const pool = modsElegiveis(base, sim.ilvl, [0, 1], grupos);
  const fams = new Map();
  for (const x of pool) if (!fams.has(x.m.grupo)) fams.set(x.m.grupo, x);
  return [...fams.values()].map((x) => ({ grupo: x.m.grupo, exemplo: x.m.texto, gen: x.m.gen }));
}
function aplicarEssencia(tierEss, grupo) {
  if (!sim || sim.corrompido) { mostrarAviso('Item corrompido: nenhuma moeda funciona mais nele.'); return; }
  const base = craftDados.bases[sim.baseId];
  const grupos = new Set(sim.mods.map((x) => x.grupo));
  let pool = modsElegiveis(base, sim.ilvl, [0, 1], grupos).filter((x) => x.m.grupo === grupo);
  if (tierEss === 'maior') pool = pool.filter((x) => (x.tierLocal || 99) <= 3);
  if (tierEss === 'perfeita') pool = pool.filter((x) => (x.tierLocal || 99) <= 2);
  if (!pool.length) { mostrarAviso('Essa família não tem modificador garantido elegível neste nível/base.'); return; }
  const esc = sortearMod(pool);
  const lim = limitesSim('raro');
  const noGen = sim.mods.filter((x) => x.gen === esc.m.gen).length;
  if (sim.raridade !== 'normal' && noGen >= (esc.m.gen === 0 ? lim.pre : lim.suf)) {
    mostrarAviso('Sem espaço para mais ' + (esc.m.gen === 0 ? 'prefixos' : 'sufixos') + ' neste item.');
    return;
  }
  if (sim.mods.length >= 6) { mostrarAviso('Item já tem os 6 modificadores.'); return; }
  snapshotSim();
  const garantido = { id: esc.id, gen: esc.m.gen, grupo: esc.m.grupo, tier: esc.tierLocal || esc.m.tier, nome: esc.m.nome, texto: rolarTexto(esc.m.texto) };
  if (sim.raridade === 'normal') {
    sim.raridade = 'magico';
    sim.mods.push(garantido);
    adicionarModSim();
    logSim('Essência: virou mágico com o garantido "' + garantido.texto + '" (Tier ' + garantido.tier + ').');
  } else if (sim.raridade === 'magico') {
    sim.raridade = 'raro';
    sim.mods.push(garantido);
    let faltam = 4 - sim.mods.length;
    while (faltam-- > 0) if (!adicionarModSim()) break;
    logSim('Essência: virou raro SEM apagar o que já estava, com o garantido "' + garantido.texto + '" (Tier ' + garantido.tier + ').');
  } else {
    sim.mods.push(garantido);
    logSim('Essência perfeita: adicionou o garantido "' + garantido.texto + '" (Tier ' + garantido.tier + ') sem apagar nada.');
  }
  renderSim();
}

let simRefs = null;
function renderSim() {
  if (!simRefs || !sim) return;
  const base = craftDados.bases[sim.baseId];
  const { divItem, divLog, divTabelas } = simRefs;
  divItem.innerHTML = '';
  const titulo = document.createElement('div');
  titulo.className = 'nome sim-titulo';
  const urlBase = iconesMapa ? iconesMapa[normIcone(base.nome)] : '';
  if (urlBase) {
    const img = document.createElement('img');
    img.className = 'icone-item';
    img.src = urlBase;
    img.alt = '';
    titulo.appendChild(img);
  }
  const spT = document.createElement('span');
  spT.textContent = base.nome + (sim.corrompido ? ' (corrompido)' : '');
  titulo.appendChild(spT);
  divItem.appendChild(titulo);
  const meta = document.createElement('div');
  meta.className = 'meta';
  meta.textContent = base.classe + ' · nível do item ' + sim.ilvl + ' · ' + ({ normal: 'Normal', magico: 'Mágico', raro: 'Raro' }[sim.raridade]) + ' · ' + sim.mods.length + ' modificador(es)';
  divItem.appendChild(meta);
  const linhaP = document.createElement('div');
  linhaP.className = 'chips';
  const rotP = document.createElement('span');
  rotP.textContent = 'Presságio armado:';
  linhaP.appendChild(rotP);
  for (const p of PRESSAGIOS_SIM) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip' + (sim.pressagio === p.id ? ' ativo' : '');
    b.textContent = p.nome;
    b.title = p.desc;
    b.addEventListener('click', () => { sim.pressagio = sim.pressagio === p.id ? null : p.id; renderSim(); });
    linhaP.appendChild(b);
  }
  if (!sim.pressagio) {
    const nenhum = document.createElement('span');
    nenhum.className = 'texto-fraco';
    nenhum.textContent = 'nenhum (clique para armar)';
    linhaP.appendChild(nenhum);
  }
  divItem.appendChild(linhaP);
  if (sim.essenciaPendente) {
    const fams = familiasEssencia();
    const caixaE = document.createElement('div');
    caixaE.className = 'essencia-escolha';
    const tituloE = document.createElement('p');
    tituloE.className = 'cmp-titulo';
    tituloE.textContent = 'Essência ' + sim.essenciaPendente + ': escolha o modificador garantido — ela NÃO apaga o que já está no item';
    caixaE.appendChild(tituloE);
    if (!fams.length) {
      const p = document.createElement('p');
      p.className = 'texto-fraco';
      p.textContent = 'Nenhuma família elegível para esta base/nível.';
      caixaE.appendChild(p);
    }
    for (const f of fams) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn';
      b.textContent = (f.gen === 0 ? 'Prefixo' : 'Sufixo') + ': ' + f.exemplo;
      b.title = 'Família ' + f.grupo;
      b.addEventListener('click', () => { const t = sim.essenciaPendente; sim.essenciaPendente = null; aplicarEssencia(t, f.grupo); });
      caixaE.appendChild(b);
    }
    const canc = document.createElement('button');
    canc.type = 'button';
    canc.className = 'btn';
    canc.textContent = 'Cancelar';
    canc.addEventListener('click', () => { sim.essenciaPendente = null; renderSim(); });
    caixaE.appendChild(canc);
    divItem.appendChild(caixaE);
  }
  if (!sim.mods.length) {
    const p = document.createElement('p');
    p.className = 'texto-fraco';
    p.textContent = 'Item limpo, sem modificadores. Use uma moeda da grade para começar.';
    divItem.appendChild(p);
  }
  for (const gen of [0, 1]) {
    for (const m of sim.mods.filter((x) => x.gen === gen)) {
      const linha = document.createElement('div');
      linha.className = 'sim-mod';
      linha.textContent = (gen === 0 ? 'Prefixo' : 'Sufixo') + ' · ' + m.texto + (m.nome ? '  —  "' + m.nome + '"' : '') + ' · Tier ' + m.tier;
      divItem.appendChild(linha);
    }
  }
  divLog.innerHTML = '';
  for (const l of sim.log.slice(0, 4)) {
    const p = document.createElement('p');
    p.className = 'sim-log-linha';
    p.textContent = l;
    divLog.appendChild(p);
  }
  divTabelas.innerHTML = '';
  for (const gen of [0, 1]) {
    const pool = modsElegiveis(base, sim.ilvl, [gen], null);
    const total = pool.reduce((s, x) => s + x.peso, 0) || 1;
    pool.sort((a, b) => (a.m.grupo < b.m.grupo ? -1 : a.m.grupo > b.m.grupo ? 1 : (a.tierLocal || a.m.tier) - (b.tierLocal || b.m.tier)));
    const caixa = document.createElement('div');
    caixa.className = 'sim-tabela-caixa';
    const h = document.createElement('h3');
    h.textContent = (gen === 0 ? 'Prefixos' : 'Sufixos') + ' possíveis nesta base (nível ' + sim.ilvl + ')';
    caixa.appendChild(h);
    const tab = document.createElement('table');
    tab.className = 'tabela-compare';
    const cab = document.createElement('tr');
    for (const c of ['Modificador', 'Afixo', 'Tier', 'Nível', 'Chance est.']) {
      const th = document.createElement('th');
      th.textContent = c;
      cab.appendChild(th);
    }
    tab.appendChild(cab);
    for (const x of pool) {
      const tr = document.createElement('tr');
      const vals = [x.m.texto, x.m.nome || '—', 'T' + (x.tierLocal || x.m.tier), String(x.m.req), ((x.peso / total) * 100).toFixed(1).replace('.', ',') + '%'];
      for (const v of vals) {
        const td = document.createElement('td');
        td.textContent = v;
        tr.appendChild(td);
      }
      tab.appendChild(tr);
    }
    caixa.appendChild(tab);
    divTabelas.appendChild(caixa);
  }
}

function painelSimulador(pai) {
  const painel = document.createElement('div');
  painel.className = 'painel';
  const h = document.createElement('h1');
  h.textContent = 'Craft — Simulador';
  painel.appendChild(h);
  const intro = document.createElement('p');
  intro.className = 'texto-fraco';
  intro.textContent = 'Escolha a base pelo ícone e arraste a moeda até o item para aplicar — igual ao jogo. Também vale clicar na moeda e depois no item. Chances: estimativa pelos pesos dos dados do jogo.';
  painel.appendChild(intro);
  const corpo = document.createElement('div');
  corpo.textContent = 'Carregando os dados de craft...';
  painel.appendChild(corpo);
  pai.appendChild(painel);

  carregarCraft().then((dados) => {
    corpo.innerHTML = '';
    if (!dados) { corpo.textContent = 'Não consegui carregar os dados de craft (assets/craft.json).'; return; }
    const linha = document.createElement('div');
    linha.className = 'linha-form';
    const busca = document.createElement('input');
    busca.type = 'text';
    busca.className = 'campo-texto';
    busca.placeholder = 'Buscar base (ex.: crossbow, bota, anel)...';
    const ilvlIn = document.createElement('input');
    ilvlIn.type = 'number';
    ilvlIn.className = 'campo-texto';
    ilvlIn.value = '82';
    ilvlIn.min = '1';
    ilvlIn.max = '100';
    ilvlIn.title = 'Nível do item';
    linha.appendChild(busca);
    linha.appendChild(ilvlIn);
    corpo.appendChild(linha);

    const listaBases = document.createElement('div');
    listaBases.className = 'sim-bases';
    corpo.appendChild(listaBases);
    const idsBases = Object.keys(dados.bases).filter((id) => !dados.bases[id].nome.includes('[DNT]'));
    let baseSel = idsBases[0];
    function encherLista() {
      const q = normIcone(busca.value);
      listaBases.innerHTML = '';
      let n = 0;
      for (const id of idsBases) {
        const b = dados.bases[id];
        if (q && !normIcone(b.nome + ' ' + b.classe).includes(q)) continue;
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'sim-base-celula' + (id === baseSel ? ' ativo' : '');
        row.title = b.nome + ' — ' + b.classe + ', nível ' + b.nivel;
        const url = iconesMapa ? iconesMapa[normIcone(b.nome)] : '';
        if (url) {
          const img = document.createElement('img');
          img.className = 'icone-item';
          img.src = url;
          img.alt = '';
          img.loading = 'lazy';
          row.appendChild(img);
        }
        const nome = document.createElement('span');
        nome.className = 'sim-base-nome';
        nome.textContent = b.nome;
        row.appendChild(nome);
        row.addEventListener('click', () => { baseSel = id; novoItemSim(); encherLista(); });
        listaBases.appendChild(row);
        if (++n >= 120) break;
      }
      if (!listaBases.children.length) {
        const p = document.createElement('p');
        p.className = 'texto-fraco';
        p.textContent = 'Nenhuma base encontrada.';
        listaBases.appendChild(p);
      }
    }
    busca.addEventListener('input', encherLista);
    carregarIcones().then(() => encherLista());
    encherLista();

    const itemCaixa = document.createElement('div');
    itemCaixa.className = 'cartao sim-item';
    corpo.appendChild(itemCaixa);
    const grade = document.createElement('div');
    grade.className = 'sim-grade-moedas';
    corpo.appendChild(grade);
    // Interacao do simulador (0.18.0): arrastar a orbe ate o item, como no
    // jogo. Segura a moeda com o mouse e solta em cima do item: aplica.
    // Um clique simples "pega" a moeda (o icone segue o cursor) e o
    // clique seguinte no item aplica; Esc ou clicar fora devolve a moeda.
    // O Desfazer continua valendo para qualquer aplicacao.
    let arrasto = null;
    function limparArrasto() {
      if (!arrasto) return;
      if (arrasto.fantasma) arrasto.fantasma.remove();
      itemCaixa.classList.remove('alvo');
      grade.querySelectorAll('.moeda-btn').forEach((b) => b.classList.remove('segurando'));
      window.removeEventListener('pointermove', moverArrasto);
      window.removeEventListener('pointerup', soltarArrasto);
      window.removeEventListener('pointerdown', soltarSegurando, true);
      window.removeEventListener('keydown', teclaArrasto);
      arrasto = null;
    }
    function sobreItem(x, y) {
      const r = itemCaixa.getBoundingClientRect();
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    }
    function moverArrasto(e) {
      if (!arrasto) return;
      if (Math.abs(e.clientX - arrasto.x0) + Math.abs(e.clientY - arrasto.y0) > 6) arrasto.moveu = true;
      if (arrasto.fantasma) { arrasto.fantasma.style.left = e.clientX + 'px'; arrasto.fantasma.style.top = e.clientY + 'px'; }
      itemCaixa.classList.toggle('alvo', sobreItem(e.clientX, e.clientY));
    }
    function soltarArrasto(e) {
      if (!arrasto) return;
      const id = arrasto.id;
      const moveu = arrasto.moveu;
      if (sobreItem(e.clientX, e.clientY)) { limparArrasto(); aplicarMoedaSim(id); return; }
      if (!moveu) {
        // Clique simples: a moeda fica "na mao", seguindo o cursor.
        arrasto.modo = 'segurando';
        window.removeEventListener('pointerup', soltarArrasto);
        window.addEventListener('pointerdown', soltarSegurando, true);
        mostrarAviso('Moeda na mão: clique no item para aplicar (Esc devolve).');
        return;
      }
      limparArrasto();
    }
    function soltarSegurando(e) {
      if (!arrasto) return;
      const id = arrasto.id;
      const noItem = sobreItem(e.clientX, e.clientY);
      limparArrasto();
      if (noItem) { e.preventDefault(); e.stopPropagation(); aplicarMoedaSim(id); }
    }
    function teclaArrasto(e) { if (e.key === 'Escape') limparArrasto(); }
    function pegarMoeda(e, moeda, botao) {
      e.preventDefault();
      limparArrasto();
      const fantasma = document.createElement('img');
      fantasma.className = 'orbe-fantasma';
      fantasma.alt = '';
      if (botao.dataset.icone) fantasma.src = botao.dataset.icone;
      fantasma.style.left = e.clientX + 'px';
      fantasma.style.top = e.clientY + 'px';
      document.body.appendChild(fantasma);
      arrasto = { id: moeda.id, fantasma, x0: e.clientX, y0: e.clientY, moveu: false, modo: 'arrastando' };
      botao.classList.add('segurando');
      window.addEventListener('pointermove', moverArrasto);
      window.addEventListener('pointerup', soltarArrasto);
      window.addEventListener('keydown', teclaArrasto);
    }
    for (const moeda of MOEDAS_SIM) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn moeda-btn';
      btn.title = 'Arraste até o item — ou clique e depois clique no item';
      const img = document.createElement('img');
      img.className = 'moeda-icone';
      img.alt = '';
      img.draggable = false;
      img.style.display = 'none';
      btn.appendChild(img);
      const span = document.createElement('span');
      span.textContent = moeda.nome;
      btn.appendChild(span);
      btn.addEventListener('pointerdown', (e) => { if (e.button === 0) pegarMoeda(e, moeda, btn); });
      grade.appendChild(btn);
      carregarIcones().then((mapa) => {
        const url = mapa[normIcone(moeda.en)];
        if (url) { btn.dataset.icone = url; img.src = url; img.style.display = ''; }
      });
    }
    const acoes = document.createElement('div');
    acoes.className = 'linha-form';
    const btnDesfazer = document.createElement('button');
    btnDesfazer.type = 'button';
    btnDesfazer.className = 'btn';
    btnDesfazer.textContent = 'Desfazer';
    btnDesfazer.addEventListener('click', () => {
      if (!sim || !sim.historico.length) { mostrarAviso('Nada para desfazer.'); return; }
      const ant = JSON.parse(sim.historico.pop());
      sim.raridade = ant.raridade;
      sim.mods = ant.mods;
      sim.corrompido = ant.corrompido;
      logSim('Desfeito.');
      renderSim();
    });
    const btnNovo = document.createElement('button');
    btnNovo.type = 'button';
    btnNovo.className = 'btn';
    btnNovo.textContent = 'Item novo';
    btnNovo.addEventListener('click', () => novoItemSim());
    acoes.appendChild(btnDesfazer);
    acoes.appendChild(btnNovo);
    corpo.appendChild(acoes);
    const detLog = document.createElement('details');
    detLog.className = 'detalhes-bloco';
    const sumLog = document.createElement('summary');
    sumLog.textContent = 'Histórico de ações';
    detLog.appendChild(sumLog);
    const divLog = document.createElement('div');
    divLog.className = 'sim-log';
    detLog.appendChild(divLog);
    corpo.appendChild(detLog);
    const det = document.createElement('details');
    det.className = 'detalhes-bloco';
    const sum = document.createElement('summary');
    sum.textContent = 'Modificadores possíveis nesta base (prefixos e sufixos, com tier e chance)';
    det.appendChild(sum);
    const divTabelas = document.createElement('div');
    det.appendChild(divTabelas);
    corpo.appendChild(det);
    simRefs = { divItem: itemCaixa, divLog, divTabelas };
    function novoItemSim() {
      sim = { baseId: baseSel, ilvl: Math.min(100, Math.max(1, Number(ilvlIn.value) || 82)), raridade: 'normal', mods: [], corrompido: false, historico: [], log: [] };
      renderSim();
    }
    ilvlIn.addEventListener('change', novoItemSim);
    novoItemSim();
  });
}

function paginaCraftPagina(alvo) {
  const destino = alvo || conteudoEl;
  if (!alvo) conteudoEl.innerHTML = '';
  const abas = document.createElement('div');
  abas.className = 'abas';
  const bSim = document.createElement('button');
  bSim.type = 'button';
  bSim.className = 'aba ativa';
  bSim.textContent = 'Simulador';
  const bGuia = document.createElement('button');
  bGuia.type = 'button';
  bGuia.className = 'aba';
  bGuia.textContent = 'Como funciona (guia)';
  abas.appendChild(bSim);
  abas.appendChild(bGuia);
  destino.appendChild(abas);
  const divSim = document.createElement('div');
  const divGuia = document.createElement('div');
  divGuia.style.display = 'none';
  destino.appendChild(divSim);
  destino.appendChild(divGuia);
  painelSimulador(divSim);
  let guiaPronto = false;
  function mostrar(qual) {
    const sim = qual === 'sim';
    divSim.style.display = sim ? '' : 'none';
    divGuia.style.display = sim ? 'none' : '';
    bSim.classList.toggle('ativa', sim);
    bGuia.classList.toggle('ativa', !sim);
    if (!sim && !guiaPronto) { guiaPronto = true; paginaCraft(divGuia); }
  }
  bSim.addEventListener('click', () => mostrar('sim'));
  bGuia.addEventListener('click', () => mostrar('guia'));
}

/* ================= Builds 0.14.0: árvore oficial, construtor, comparar ================= */
let arvoreDados = null;
let arvoreCarregando = null;

async function carregarArvore() {
  if (arvoreDados) return arvoreDados;
  if (!arvoreCarregando) {
    arvoreCarregando = (async () => {
      try { arvoreDados = await window.atlas.lerArvore(); } catch {}
      return arvoreDados;
    })();
  }
  return arvoreCarregando;
}

let acArvoreAtual = null;
function painelArvore(pai) {
  // A23: os ouvintes globais desta montagem vivem num
  // AbortController proprio — remontar a arvore desliga TODOS os
  // da montagem anterior de uma vez (antes eles acumulavam).
  if (acArvoreAtual) acArvoreAtual.abort();
  acArvoreAtual = new AbortController();
  const sinalArvore = acArvoreAtual.signal;
  const ouvirGlobal = (alvo, tipo, fn) => alvo.addEventListener(tipo, fn, { signal: sinalArvore });
  const painel = document.createElement('div');
  painel.className = 'painel';
  const h = document.createElement('h2');
  h.textContent = 'Árvore de passivas (oficial)';
  painel.appendChild(h);
  const intro = document.createElement('p');
  intro.className = 'texto-fraco';
  intro.textContent = 'Os nós usam os ícones e molduras oficiais do jogo (exportação da GGG) em qualquer zoom. Arraste para mover, use a rodinha ou os botões + e −. Com uma alocação escolhida, o caminho da build acende e o resto fica discreto; a barra de pontos mostra a árvore preenchendo, e clicar num ponto da build marca ele como pego.';
  painel.appendChild(intro);

  const controles = document.createElement('div');
  controles.className = 'linha-form';
  const busca = document.createElement('input');
  busca.type = 'text';
  busca.className = 'campo-texto';
  busca.placeholder = 'Buscar nó pelo nome (ex.: dano de frio)...';
  const selAloc = document.createElement('select');
  selAloc.className = 'campo-texto';
  const opNenhuma = document.createElement('option');
  opNenhuma.value = '';
  opNenhuma.textContent = 'Sem alocação destacada';
  selAloc.appendChild(opNenhuma);
  (config.builds || []).forEach((b, bi) => {
    (b.variantes || []).forEach((v, vi) => {
      const op = document.createElement('option');
      op.value = bi + ':' + vi;
      op.textContent = (b.nome || 'Build') + ' — ' + v.nome;
      selAloc.appendChild(op);
    });
  });
  controles.appendChild(busca);
  controles.appendChild(selAloc);
  painel.appendChild(controles);

  const resultados = document.createElement('div');
  resultados.className = 'chips';
  painel.appendChild(resultados);

  // Cabecalho de estatisticas (so numeros dos dados reais)
  const stats = document.createElement('div');
  stats.className = 'arvore-stats';
  const statEls = {};
  for (const [chave, rotulo] of [['principais', 'Pontos principais'], ['asc', 'Ascendência'], ['notaveis', 'Notáveis'], ['chave', 'Nós-chave']]) {
    const card = document.createElement('div');
    card.className = 'arvore-stat';
    const r = document.createElement('span');
    r.className = 'arvore-stat-rot';
    r.textContent = rotulo;
    const v = document.createElement('strong');
    v.className = 'arvore-stat-val';
    v.textContent = '—';
    card.appendChild(r);
    card.appendChild(v);
    stats.appendChild(card);
    statEls[chave] = v;
  }
  painel.appendChild(stats);

  // Bloco "Seu proximo passo"
  const proximo = document.createElement('div');
  proximo.className = 'arvore-proximo';
  proximo.style.display = 'none';
  painel.appendChild(proximo);

  // Caixa contida da arvore (zoom/pan dentro dela; tela cheia sob demanda)
  const caixa = document.createElement('div');
  caixa.className = 'arvore-caixa';
  const tela = document.createElement('canvas');
  tela.className = 'arvore-tela';
  tela.width = 1040;
  tela.height = 440;
  caixa.appendChild(tela);
  const zoomCx = document.createElement('div');
  zoomCx.className = 'arvore-zoom';
  function btnZoom(rotulo, titulo) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn';
    b.textContent = rotulo;
    b.title = titulo;
    zoomCx.appendChild(b);
    return b;
  }
  const btnMais = btnZoom('+', 'Aproximar');
  const btnMenos = btnZoom('−', 'Afastar');
  const btnBuild = btnZoom('Centralizar na build', 'Enquadra só os pontos alocados da build');
  const btnInteira = btnZoom('Árvore inteira', 'Enquadra a árvore toda');
  const btnCheia = btnZoom('Tela cheia', 'Abre a árvore grande (Esc sai)');
  caixa.appendChild(zoomCx);
  painel.appendChild(caixa);

  // Barra de pontos: preenche a arvore progressivamente
  const nivelCx = document.createElement('div');
  nivelCx.className = 'arvore-nivel';
  nivelCx.style.display = 'none';
  const nivelRot = document.createElement('span');
  nivelRot.textContent = 'Pontos:';
  const nivel = document.createElement('input');
  nivel.type = 'range';
  nivel.min = '0';
  nivel.step = '1';
  const nivelVal = document.createElement('span');
  nivelVal.className = 'texto-fraco';
  nivelCx.appendChild(nivelRot);
  nivelCx.appendChild(nivel);
  nivelCx.appendChild(nivelVal);
  painel.appendChild(nivelCx);

  const info = document.createElement('div');
  info.className = 'arvore-info';
  info.textContent = 'Carregando a árvore...';
  painel.appendChild(info);

  // Referencias da build aplicada (recolhivel)
  const detRefs = document.createElement('details');
  detRefs.className = 'detalhes-bloco';
  const sumRefs = document.createElement('summary');
  sumRefs.textContent = 'Builds de referência usadas';
  detRefs.appendChild(sumRefs);
  const refsCorpo = document.createElement('div');
  refsCorpo.className = 'texto-fraco';
  refsCorpo.textContent = 'Nenhuma alocação selecionada. Escolha uma build no seletor acima para acender o caminho dela aqui.';
  detRefs.appendChild(refsCorpo);
  painel.appendChild(detRefs);
  pai.appendChild(painel);

  const ctx = tela.getContext('2d');
  // Arte oficial da arvore (export da GGG): folha de icones dos nos e
  // folha de molduras — os assets originais do jogo, em qualquer zoom.
  const imgSkills = new Image();
  const imgFrame = new Image();
  let spritesProntos = false;
  const aoSprite = () => { if (imgSkills.complete && imgFrame.complete) { spritesProntos = true; desenhar(); } };
  imgSkills.onload = aoSprite;
  imgFrame.onload = aoSprite;
  imgSkills.src = './assets/arvore/skills.webp';
  imgFrame.src = './assets/arvore/frame.webp';
  const vis = { k: 0.16, tx: 0, ty: 0, sel: null, destaques: new Set(), alocados: new Set() };
  let dados = null;
  // Ligacoes desenhaveis: o export oficial liga o inicio de cada
  // ascendencia ao inicio da classe por "portais" — 40 arestas com
  // mais de 2500 unidades, contra no maximo ~1400 das 6.592 ligacoes
  // normais. No jogo, a arvore de ascendencia e uma ilha separada;
  // desenhar o portal vira uma linha reta cruzando o mapa inteiro.
  function arestasVisiveis() {
    if (!dados) return [];
    if (!dados.arestasVis) {
      dados.arestasVis = dados.arestas.filter((par) => {
        const na = dados.nos[par[0]];
        const nb = dados.nos[par[1]];
        if (!na || !nb) return false;
        const dx = na[0] - nb[0];
        const dy = na[1] - nb[1];
        return dx * dx + dy * dy <= 2500 * 2500;
      });
    }
    return dados.arestasVis;
  }
  let ordem = [];       // ordem de alocacao da variante (ids que existem na arvore)
  let pegos = 0;        // quantos pontos da ordem estao marcados como pegos
  let alocSel = null;   // { b, v } da alocacao escolhida

  const paraTela = (x, y) => [x * vis.k + vis.tx, y * vis.k + vis.ty];
  function ajustar() {
    if (!dados) return;
    const kw = tela.width / (dados.maxX - dados.minX);
    const kh = tela.height / (dados.maxY - dados.minY);
    vis.k = Math.min(kw, kh) * 0.96;
    vis.tx = tela.width / 2 - ((dados.minX + dados.maxX) / 2) * vis.k;
    vis.ty = tela.height / 2 - ((dados.minY + dados.maxY) / 2) * vis.k;
  }
  function vistaInicial() {
    if (!dados) return;
    vis.k = 0.16;
    vis.tx = tela.width / 2 - ((dados.minX + dados.maxX) / 2) * vis.k;
    vis.ty = tela.height / 2 - ((dados.minY + dados.maxY) / 2) * vis.k;
  }
  function enquadrarBuild() {
    if (!dados || !vis.alocados.size) { ajustar(); desenhar(); return; }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const id of vis.alocados) {
      const n = dados.nos[id];
      if (!n) continue;
      x0 = Math.min(x0, n[0]); y0 = Math.min(y0, n[1]);
      x1 = Math.max(x1, n[0]); y1 = Math.max(y1, n[1]);
    }
    if (!isFinite(x0)) { ajustar(); desenhar(); return; }
    const larg = Math.max(600, x1 - x0);
    const alt = Math.max(600, y1 - y0);
    vis.k = Math.min(0.6, Math.min(tela.width / larg, tela.height / alt) * 0.92);
    vis.tx = tela.width / 2 - ((x0 + x1) / 2) * vis.k;
    vis.ty = tela.height / 2 - ((y0 + y1) / 2) * vis.k;
    desenhar();
  }
  function dimensionar() {
    const r = caixa.getBoundingClientRect();
    if (r.width < 60 || r.height < 60) return;
    let cx = null, cy = null;
    if (dados) { cx = (tela.width / 2 - vis.tx) / vis.k; cy = (tela.height / 2 - vis.ty) / vis.k; }
    tela.width = Math.round(r.width);
    tela.height = Math.round(r.height);
    if (cx !== null) { vis.tx = tela.width / 2 - cx * vis.k; vis.ty = tela.height / 2 - cy * vis.k; }
    desenhar();
  }
  function proximoNotavel() {
    if (!dados) return null;
    for (let i = pegos; i < ordem.length; i++) {
      const n = dados.nos[ordem[i]];
      if (n && (n[2] === 1 || n[2] === 2)) return { id: ordem[i], idx: i, no: n };
    }
    return null;
  }
  function desenhar() {
    if (!dados) return;
    ctx.clearRect(0, 0, tela.width, tela.height);
    ctx.fillStyle = '#0a0c10';
    ctx.fillRect(0, 0, tela.width, tela.height);
    const nos = dados.nos;
    const temAloc = ordem.length > 0;
    const fora = (a, b) => (a[0] < -60 && b[0] < -60) || (a[0] > tela.width + 60 && b[0] > tela.width + 60) || (a[1] < -60 && b[1] < -60) || (a[1] > tela.height + 60 && b[1] > tela.height + 60);
    // Fundo discreto quando ha alocacao; normal sem alocacao
    const arestasVis = arestasVisiveis();
    ctx.strokeStyle = temAloc ? 'rgba(150,130,90,0.16)' : 'rgba(150,130,90,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const par of arestasVis) {
      const na = nos[par[0]];
      const nb = nos[par[1]];
      if (!na || !nb) continue;
      const a = paraTela(na[0], na[1]);
      const b = paraTela(nb[0], nb[1]);
      if (fora(a, b)) continue;
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
    }
    ctx.stroke();
    // Caminho alocado aceso por cima
    if (temAloc && vis.alocados.size) {
      ctx.strokeStyle = 'rgba(216,178,90,0.85)';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      for (const par of arestasVis) {
        if (!vis.alocados.has(String(par[0])) || !vis.alocados.has(String(par[1]))) continue;
        const na = nos[par[0]];
        const nb = nos[par[1]];
        if (!na || !nb) continue;
        const a = paraTela(na[0], na[1]);
        const b = paraTela(nb[0], nb[1]);
        if (fora(a, b)) continue;
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
      }
      ctx.stroke();
    }
    const prox = proximoNotavel();
    const fator = Math.min(2.2, Math.max(0.5, vis.k * 30));
    const usarSprites = spritesProntos && dados.icones && dados.molduras;
    for (const id of Object.keys(nos)) {
      const n = nos[id];
      const p = paraTela(n[0], n[1]);
      if (p[0] < -30 || p[0] > tela.width + 30 || p[1] < -30 || p[1] > tela.height + 30) continue;
      const alocado = vis.alocados.has(id);
      const achado = vis.destaques.has(id);
      if (temAloc && !alocado) ctx.globalAlpha = 0.38;
      let desenhou = false;
      if (usarSprites) {
        const tamIcone = (n[2] === 2 ? 175 : n[2] === 1 ? 135 : 98) * vis.k;
        if (tamIcone >= 6) {
          desenhou = true;
          const mold = dados.molduras[n[7] + (alocado ? 'a' : '')] || dados.molduras[n[7]];
          const ic = n[6] >= 0 ? dados.icones[n[6]] : null;
          if (mold) {
            const prop = ic ? Math.min(2.5, Math.max(1.15, mold[2] / ic[2])) : 1.3;
            const tamMold = tamIcone * prop;
            ctx.drawImage(imgFrame, mold[0], mold[1], mold[2], mold[3], p[0] - tamMold / 2, p[1] - tamMold / 2, tamMold, tamMold);
          }
          if (ic) ctx.drawImage(imgSkills, ic[0], ic[1], ic[2], ic[3], p[0] - tamIcone / 2, p[1] - tamIcone / 2, tamIcone, tamIcone);
          else {
            ctx.fillStyle = alocado ? '#69d169' : '#77683f';
            ctx.beginPath();
            ctx.arc(p[0], p[1], Math.max(1.4, tamIcone * 0.22), 0, 6.2832);
            ctx.fill();
          }
          if (alocado || achado || vis.sel === id) {
            ctx.strokeStyle = alocado ? '#69d169' : achado ? '#ffe066' : '#ffffff';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(p[0], p[1], tamIcone * 0.72, 0, 6.2832);
            ctx.stroke();
          }
          if (prox && prox.id === id) {
            ctx.strokeStyle = '#d97b29';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(p[0], p[1], tamIcone * 0.85, 0, 6.2832);
            ctx.stroke();
          }
        }
      }
      if (!desenhou) {
        const base = n[2] === 2 ? 7 : n[2] === 1 ? 4.6 : 2.4;
        // 0.43.0: ponto alocado nunca some no zoom afastado — tem
        // tamanho minimo de tela, para o caminho aceso continuar
        // visivel com a build enquadrada inteira na caixa.
        const r = alocado ? Math.max(2.6, base * fator) : Math.max(1.1, base * fator);
        let cor = n[3] ? '#7d8fd4' : n[2] === 2 ? '#e8a33d' : n[2] === 1 ? '#c9a227' : '#77683f';
        if (alocado) cor = '#69d169';
        if (achado) cor = '#ffe066';
        ctx.fillStyle = cor;
        ctx.beginPath();
        ctx.arc(p[0], p[1], r, 0, 6.2832);
        ctx.fill();
        if (alocado) {
          ctx.strokeStyle = '#69d169';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(p[0], p[1], r + 1.6, 0, 6.2832);
          ctx.stroke();
        }
        if (vis.sel === id) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(p[0], p[1], r + 3, 0, 6.2832);
          ctx.stroke();
        }
        if (prox && prox.id === id) {
          ctx.strokeStyle = '#d97b29';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(p[0], p[1], r + 6, 0, 6.2832);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    }
  }
  function atualizarStats() {
    if (!dados) return;
    const nos = dados.nos;
    if (!ordem.length) {
      let not = 0, chave = 0, asc = 0;
      for (const id of Object.keys(nos)) {
        const n = nos[id];
        if (n[3]) asc++;
        else if (n[2] === 1) not++;
        else if (n[2] === 2) chave++;
      }
      statEls.principais.textContent = Object.keys(nos).length.toLocaleString('pt-BR') + ' nós';
      statEls.asc.textContent = asc.toLocaleString('pt-BR');
      statEls.notaveis.textContent = not.toLocaleString('pt-BR');
      statEls.chave.textContent = chave.toLocaleString('pt-BR');
      return;
    }
    let pMain = 0, tMain = 0, pAsc = 0, tAsc = 0, pNot = 0, tNot = 0, pCh = 0, tCh = 0;
    ordem.forEach((id, i) => {
      const n = nos[id];
      if (!n) return;
      const pego = i < pegos;
      if (n[3]) { tAsc++; if (pego) pAsc++; }
      else { tMain++; if (pego) pMain++; }
      if (n[2] === 1) { tNot++; if (pego) pNot++; }
      if (n[2] === 2) { tCh++; if (pego) pCh++; }
    });
    statEls.principais.textContent = pMain + ' / ' + tMain;
    statEls.asc.textContent = pAsc + ' / ' + tAsc;
    statEls.notaveis.textContent = pNot + ' / ' + tNot;
    statEls.chave.textContent = pCh + ' / ' + tCh;
  }
  // B65 (auditoria 2): a chave do progresso usa o ID da build,
  // o indice da variante e uma impressao do caminho (quantidade
  // + soma ponderada dos nos). A chave antiga era so nome|nome:
  // duas importacoes com os mesmos nomes DIVIDIAM a contagem,
  // mesmo com nos diferentes.
  function chaveProgressoArvore(b, v, bi, vi) {
    const nos = Array.isArray(v && v.nos) ? v.nos : [];
    let h = 0;
    for (const n of nos) h = (h * 31 + (Number(n) || 0)) >>> 0;
    return 'atlasArvoreProg2:' + (b && b.id ? String(b.id) : 'idx' + bi) + ':' + vi + ':' + nos.length + ':' + h.toString(36);
  }
  function lerProgressoArvore(b, v, bi, vi) {
    const chaveNova = chaveProgressoArvore(b, v, bi, vi);
    let bruto = null;
    try { bruto = localStorage.getItem(chaveNova); } catch {}
    if (bruto === null) {
      // Migracao da chave antiga (nome|nome): so com
      // correspondencia INEQUIVOCA — exatamente UMA build com
      // esse nome e UMA variante com esse nome no total.
      const nomeB = (b && b.nome) || '';
      const nomeV = (v && v.nome) || '';
      let candidatos = 0;
      for (const bb of (config.builds || [])) {
        if (((bb && bb.nome) || '') !== nomeB) continue;
        for (const vv of (bb.variantes || [])) if (((vv && vv.nome) || '') === nomeV) candidatos++;
      }
      if (candidatos === 1) {
        try { bruto = localStorage.getItem('atlasArvoreProg:' + nomeB + '|' + nomeV); } catch {}
        if (bruto !== null) { try { localStorage.setItem(chaveNova, bruto); } catch {} }
      }
    }
    if (bruto === null || bruto === '') return { chave: chaveNova, valor: null };
    const n = Number(bruto);
    return { chave: chaveNova, valor: Number.isFinite(n) && n >= 0 ? n : null };
  }
  function salvarProgresso() {
    if (!alocSel || !alocSel.chave) return;
    try { localStorage.setItem(alocSel.chave, String(pegos)); } catch {}
  }
  function atualizarProximo() {
    proximo.innerHTML = '';
    if (!ordem.length || !dados) { proximo.style.display = 'none'; return; }
    const prox = proximoNotavel();
    proximo.style.display = '';
    const titulo = document.createElement('strong');
    titulo.textContent = 'Seu próximo passo';
    proximo.appendChild(titulo);
    proximo.appendChild(document.createTextNode(' — '));
    if (!prox) {
      proximo.appendChild(document.createTextNode('você já pegou todos os pontos desta build. Arraste a barra de pontos para rever o caminho.'));
      return;
    }
    const nomeBtn = document.createElement('button');
    nomeBtn.type = 'button';
    nomeBtn.className = 'btn';
    nomeBtn.textContent = prox.no[4] || '(nó sem nome)';
    nomeBtn.title = 'Marcar como pego e avançar';
    nomeBtn.addEventListener('click', () => {
      pegos = prox.idx + 1;
      salvarProgresso();
      aplicarProgresso();
      desenhar();
    });
    proximo.appendChild(nomeBtn);
    const faltam = prox.idx - pegos + 1;
    proximo.appendChild(document.createTextNode(' faltam ' + faltam + ' ponto(s) até esse ponto notável. '));
    const ver = document.createElement('button');
    ver.type = 'button';
    ver.className = 'btn';
    ver.textContent = 'Ver na árvore';
    ver.addEventListener('click', () => centrarNo(prox.id));
    proximo.appendChild(ver);
    const dica = document.createElement('div');
    dica.className = 'texto-fraco';
    dica.textContent = 'Clicar no nome marca o ponto como pego e avança para o próximo.';
    proximo.appendChild(dica);
  }
  function aplicarProgresso() {
    vis.alocados = new Set(ordem.slice(0, pegos));
    nivel.max = String(ordem.length);
    nivel.value = String(pegos);
    nivelVal.textContent = pegos + ' de ' + ordem.length + ' pontos — arraste para ver a árvore preencher';
    atualizarStats();
    atualizarProximo();
  }
  function mostrarNo(id) {
    const n = dados && dados.nos[id];
    if (!n) return;
    const tipo = n[3] ? 'Ascendência' : n[2] === 2 ? 'Nó-chave (keystone)' : n[2] === 1 ? 'Notável' : 'Pequeno';
    const efeitos = n[5] ? n[5].split(' ;; ').join(' · ') : 'Sem efeito listado nos dados.';
    info.textContent = (n[4] || '(nó sem nome)') + ' — ' + tipo + '. ' + efeitos;
  }
  function centrarNo(id) {
    const n = dados && dados.nos[id];
    if (!n) return;
    if (vis.k < 0.12) vis.k = 0.12;
    vis.tx = tela.width / 2 - n[0] * vis.k;
    vis.ty = tela.height / 2 - n[1] * vis.k;
    vis.sel = id;
    desenhar();
    mostrarNo(id);
  }
  function coordsEvento(e) {
    const r = tela.getBoundingClientRect();
    return [(e.clientX - r.left) * (tela.width / r.width), (e.clientY - r.top) * (tela.height / r.height)];
  }
  function zoomCentro(f) {
    if (!dados) return;
    const mx = tela.width / 2;
    const my = tela.height / 2;
    const wx = (mx - vis.tx) / vis.k;
    const wy = (my - vis.ty) / vis.k;
    vis.k = Math.min(1.4, Math.max(0.008, vis.k * f));
    vis.tx = mx - wx * vis.k;
    vis.ty = my - wy * vis.k;
    desenhar();
  }
  btnMais.addEventListener('click', () => zoomCentro(1.3));
  btnMenos.addEventListener('click', () => zoomCentro(1 / 1.3));
  btnBuild.addEventListener('click', () => { if (dados) enquadrarBuild(); });
  btnInteira.addEventListener('click', () => { if (dados) { ajustar(); desenhar(); } });
  btnCheia.addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (caixa.requestFullscreen) caixa.requestFullscreen();
  });
  ouvirGlobal(document, 'fullscreenchange', () => setTimeout(() => { if (!sinalArvore.aborted) dimensionar(); }, 60));
  ouvirGlobal(window, 'resize', () => dimensionar());
  nivel.addEventListener('input', () => {
    pegos = Number(nivel.value) || 0;
    salvarProgresso();
    aplicarProgresso();
    desenhar();
  });

  let arrasto = null;
  tela.addEventListener('mousedown', (e) => { arrasto = { x: e.clientX, y: e.clientY, tx: vis.tx, ty: vis.ty, moveu: false }; });
  ouvirGlobal(window, 'mousemove', (e) => {
    if (!arrasto) return;
    const dx = e.clientX - arrasto.x;
    const dy = e.clientY - arrasto.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) arrasto.moveu = true;
    if (arrasto.moveu) {
      const r = tela.getBoundingClientRect();
      vis.tx = arrasto.tx + dx * (tela.width / r.width);
      vis.ty = arrasto.ty + dy * (tela.height / r.height);
      desenhar();
    }
  });
  ouvirGlobal(window, 'mouseup', (e) => {
    if (!arrasto) return;
    const foiClique = !arrasto.moveu;
    arrasto = null;
    if (!foiClique || !dados) return;
    if (!caixa.contains(e.target) && e.target !== tela) return;
    const [mx, my] = coordsEvento(e);
    let melhor = null;
    let melhorD = 16;
    for (const id of Object.keys(dados.nos)) {
      const n = dados.nos[id];
      const p = paraTela(n[0], n[1]);
      const d = Math.hypot(p[0] - mx, p[1] - my);
      if (d < melhorD) { melhorD = d; melhor = id; }
    }
    if (melhor) {
      vis.sel = melhor;
      const idx = ordem.indexOf(melhor);
      if (idx >= pegos) {
        pegos = idx + 1;
        salvarProgresso();
        aplicarProgresso();
      }
      desenhar();
      mostrarNo(melhor);
    }
  });
  tela.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (!dados) return;
    const [mx, my] = coordsEvento(e);
    const wx = (mx - vis.tx) / vis.k;
    const wy = (my - vis.ty) / vis.k;
    const f = e.deltaY < 0 ? 1.13 : 1 / 1.13;
    vis.k = Math.min(1.4, Math.max(0.008, vis.k * f));
    vis.tx = mx - wx * vis.k;
    vis.ty = my - wy * vis.k;
    desenhar();
  }, { passive: false });

  busca.addEventListener('input', () => {
    resultados.innerHTML = '';
    vis.destaques = new Set();
    const q = busca.value.trim().toLowerCase();
    if (!dados || q.length < 3) { desenhar(); return; }
    const achados = [];
    for (const id of Object.keys(dados.nos)) {
      const n = dados.nos[id];
      if (n[4] && n[4].toLowerCase().includes(q)) achados.push(id);
    }
    for (const id of achados.slice(0, 400)) vis.destaques.add(id);
    const conta = document.createElement('span');
    conta.className = 'texto-fraco';
    conta.textContent = achados.length + ' nó(s) encontrado(s).';
    resultados.appendChild(conta);
    for (const id of achados.slice(0, 24)) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip';
      chip.textContent = dados.nos[id][4];
      chip.addEventListener('click', () => centrarNo(id));
      resultados.appendChild(chip);
    }
    desenhar();
  });

  function aplicarAlocacao() {
    ordem = [];
    pegos = 0;
    alocSel = null;
    vis.alocados = new Set();
    nivelCx.style.display = 'none';
    if (!selAloc.value || !dados) { atualizarStats(); atualizarProximo(); desenhar(); return; }
    const partes = selAloc.value.split(':');
    const b = (config.builds || [])[Number(partes[0])];
    const v = b && (b.variantes || [])[Number(partes[1])];
    if (!v) { atualizarStats(); desenhar(); return; }
    alocSel = { b, v, bi: Number(partes[0]), vi: Number(partes[1]), chave: null };
    refsCorpo.innerHTML = '';
    const l1 = document.createElement('div');
    l1.textContent = 'Build: ' + (b.nome || '(sem nome)') + ' — variante ' + v.nome + '.';
    refsCorpo.appendChild(l1);
    const l2 = document.createElement('div');
    // B53: a fonte exibida e a salva/reconhecida da build
    // (nomeFonteBuild) — URL de outra origem nao vira Mobalytics.
    l2.textContent = b.url ? ('Fonte: ' + nomeFonteBuild(b) + ' (' + b.url + ')') : 'Fonte: build salva no Atlas (texto colado).';
    refsCorpo.appendChild(l2);
    const nos = Array.isArray(v.nos) ? v.nos : [];
    if (!nos.length) {
      info.textContent = 'Esta variante não trouxe os IDs dos nós na importação (só a contagem de passivas). Sem os IDs, a alocação não tem como ser desenhada sem inventar. As próximas importações já tentam capturar os IDs quando a fonte os expõe.';
      atualizarStats();
      atualizarProximo();
      desenhar();
      return;
    }
    for (const id of nos) {
      const chave = String(id);
      if (dados.nos[chave]) ordem.push(chave);
    }
    // 0.43.0: a ordem dos IDs que vem da importacao e arbitraria —
    // arrastar a barra de pontos acendia pontos espalhados pelo
    // mapa, fora do caminho. A ordem passa a ser uma caminhada
    // pela propria arvore a partir do no inicial da classe (BFS
    // pelas ligacoes visiveis): a barra preenche o caminho de
    // forma continua, como a alocacao acontece no jogo.
    if (ordem.length > 1) {
      const conjunto = new Set(ordem);
      const vizinhos = new Map();
      for (const par of arestasVisiveis()) {
        const a = String(par[0]);
        const b = String(par[1]);
        if (!conjunto.has(a) || !conjunto.has(b)) continue;
        if (!vizinhos.has(a)) vizinhos.set(a, []);
        if (!vizinhos.has(b)) vizinhos.set(b, []);
        vizinhos.get(a).push(b);
        vizinhos.get(b).push(a);
      }
      const raiz = ordem.find((id) => {
        const n = dados.nos[id];
        return n && !n[3] && !n[5] && CLASSES_ASC.some((c) => normTxt(c.en) === normTxt(n[4]));
      }) || ordem[0];
      // BFS por componente: a arvore principal cresce a partir do
      // no inicial da classe; a ilha da ascendencia (ligada so
      // pelo portal, fora do desenho) cresce em seguida, a partir
      // do seu proprio inicio — dentro de cada parte, cada ponto
      // novo encosta nos que ja acenderam.
      const ordemBfs = [];
      const vistosBfs = new Set();
      const bfsDe = (inicio) => {
        if (vistosBfs.has(inicio)) return;
        vistosBfs.add(inicio);
        const filaBfs = [inicio];
        while (filaBfs.length) {
          const atual = filaBfs.shift();
          ordemBfs.push(atual);
          for (const v of (vizinhos.get(atual) || [])) {
            if (!vistosBfs.has(v)) { vistosBfs.add(v); filaBfs.push(v); }
          }
        }
      };
      bfsDe(raiz);
      for (const id of ordem) bfsDe(id);
      ordem = ordemBfs;
    }
    // B64 (auditoria 2): ausencia de progresso salvo NAO e
    // zero. A regra antiga fazia Number(null) === 0, o teste de
    // numero finito aceitava, e a arvore nova comecava com
    // slice(0,0) — nada aceso — enquanto a mensagem dizia
    // 'caminho aceso'. Sem salvo, vale o caminho PREVISTO
    // inteiro (pegos = ordem.length); zero so quando o jogador
    // salvou zero de proposito.
    const prog = lerProgressoArvore(b, v, Number(partes[0]), Number(partes[1]));
    alocSel.chave = prog.chave;
    pegos = prog.valor === null ? ordem.length : Math.min(prog.valor, ordem.length);
    nivelCx.style.display = '';
    aplicarProgresso();
    info.textContent = 'Alocação de "' + v.nome + '": ' + ordem.length + ' de ' + nos.length + ' nós encontrados na árvore oficial (caminho previsto aceso' + (prog.valor === null ? '; nenhum progresso marcado ainda' : '; você marcou ' + pegos + ' de ' + ordem.length + ' pontos como pegos') + ').';
    enquadrarBuild();
  }
  selAloc.addEventListener('change', aplicarAlocacao);

  carregarArvore().then((d) => {
    dados = d;
    if (!d) { info.textContent = 'Não consegui carregar os dados da árvore (arquivo assets/arvore.json).'; return; }
    dimensionar();
    vistaInicial();
    desenhar();
    atualizarStats();
    info.textContent = 'Árvore carregada: ' + Object.keys(d.nos).length.toLocaleString('pt-BR') + ' nós, com os ícones e molduras oficiais. Clique num ponto para ver o nome e o efeito.';
    if (selAloc.value) aplicarAlocacao();
  });
  requestAnimationFrame(() => dimensionar());
}

function painelCompararExterno(pai) {
  const painel = document.createElement('div');
  painel.className = 'painel';
  const h = document.createElement('h2');
  h.textContent = 'Comparar com outra build';
  painel.appendChild(h);
  const intro = document.createElement('p');
  intro.className = 'texto-fraco';
  intro.textContent = 'Cole o código ou o link de outra build (pobb.in, Maxroll ou poe.ninja) para ver o que muda na árvore.';
  painel.appendChild(intro);
  const txt = document.createElement('textarea');
  txt.className = 'campo-texto';
  txt.rows = 3;
  txt.placeholder = 'Cole aqui o código ou o link da outra build...';
  painel.appendChild(txt);
  const linha = document.createElement('div');
  linha.className = 'linha-form';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn';
  btn.textContent = 'Comparar';
  const res = document.createElement('p');
  res.className = 'texto-fraco';
  btn.addEventListener('click', () => {
    const v = txt.value.trim();
    if (!v) { res.textContent = 'Cole o código ou o link primeiro.'; return; }
    let fonte = 'texto colado';
    if (v.includes('pobb.in')) fonte = 'pobb.in';
    else if (v.includes('maxroll')) fonte = 'Maxroll';
    else if (v.includes('poe.ninja')) fonte = 'poe.ninja';
    else if (v.includes('mobalytics')) fonte = 'Mobalytics';
    else if (v.length > 200) fonte = 'código de build (PoB)';
    if (fonte === 'Mobalytics') {
      res.textContent = 'Fonte detectada: Mobalytics. Builds de lá entram pelo campo Importar no topo desta aba — depois é só escolher a alocação no seletor da árvore.';
      return;
    }
    res.textContent = 'Fonte detectada: ' + fonte + '. A leitura desse formato e a comparação na árvore chegam com o importador de builds multi-fonte, que está na fila do Atlas. Nada foi comparado ainda — sem inventar resultado.';
  });
  linha.appendChild(btn);
  painel.appendChild(linha);
  painel.appendChild(res);
  pai.appendChild(painel);
}

function painelConstrutor(pai) {
  const painel = document.createElement('div');
  painel.className = 'painel';
  const h = document.createElement('h2');
  h.textContent = 'Construtor iniciante';
  painel.appendChild(h);
  const intro = document.createElement('p');
  intro.className = 'texto-fraco';
  intro.textContent = 'Conte o que você quer jogar e o Atlas aponta, entre as suas builds salvas, a que mais combina — sem inventar build de fora. Importe ou salve builds acima para alimentar o construtor.';
  painel.appendChild(intro);

  const linha = document.createElement('div');
  linha.className = 'linha-form';
  const mkOpcao = (valor, rotulo) => {
    const op = document.createElement('option');
    op.value = valor;
    op.textContent = rotulo;
    return op;
  };
  // 0.43.0 (pedido do Weslley): NADA de texto livre — classe,
  // ascendencia e arma sao as listas oficiais do jogo (CLASSES_ASC
  // e ARMAS_JOGO), com a ascendencia filtrada pela classe. Digitar
  // errado impedia o construtor de sugerir a build certa.
  const selClasse = document.createElement('select');
  selClasse.className = 'campo-texto';
  selClasse.appendChild(mkOpcao('', 'Qualquer classe'));
  for (const c of CLASSES_ASC) selClasse.appendChild(mkOpcao(c.pt, c.pt));
  const selAsc = document.createElement('select');
  selAsc.className = 'campo-texto';
  const encherAsc = () => {
    const atual = selAsc.value;
    selAsc.innerHTML = '';
    selAsc.appendChild(mkOpcao('', 'Qualquer ascendência'));
    const ent = CLASSES_ASC.find((c) => c.pt === selClasse.value);
    if (ent) for (const a of ent.asc) selAsc.appendChild(mkOpcao(a.pt, a.pt));
    if (atual && [...selAsc.options].some((o) => o.value === atual)) selAsc.value = atual;
  };
  selClasse.addEventListener('change', encherAsc);
  encherAsc();
  const selArma = document.createElement('select');
  selArma.className = 'campo-texto';
  selArma.appendChild(mkOpcao('', 'Qualquer arma'));
  for (const a of ARMAS_JOGO) selArma.appendChild(mkOpcao(a, a));
  const inNivel = document.createElement('input');
  inNivel.type = 'number';
  inNivel.className = 'campo-texto';
  inNivel.placeholder = 'Seu nível';
  inNivel.min = '1';
  inNivel.max = '100';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn';
  btn.textContent = 'Sugerir';
  linha.appendChild(selClasse);
  linha.appendChild(selAsc);
  linha.appendChild(selArma);
  linha.appendChild(inNivel);
  linha.appendChild(btn);
  painel.appendChild(linha);
  const saida = document.createElement('div');
  painel.appendChild(saida);
  pai.appendChild(painel);

  // Rotas PROVADAS ao vivo nesta versao (paginas de builds dos
  // tres sites, abertas e conferidas em 2026-12-27). Site sem
  // rota provada nao entra nesta lista.
  const SITES_BUILDS = [
    ['Mobalytics', 'https://mobalytics.gg/poe-2/builds'],
    ['Maxroll', 'https://maxroll.gg/poe2/build-guides'],
    ['poe.ninja', 'https://poe.ninja/poe2/builds']
  ];
  function oferecerSites() {
    const p = document.createElement('p');
    p.className = 'texto-fraco';
    p.textContent = 'Procurar builds em:';
    saida.appendChild(p);
    const linhaS = document.createElement('div');
    linhaS.className = 'acoes';
    for (const [rotulo, url] of SITES_BUILDS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn';
      b.textContent = rotulo;
      b.addEventListener('click', () => window.atlas.abrirUrl(url));
      linhaS.appendChild(b);
    }
    saida.appendChild(linhaS);
  }

  btn.addEventListener('click', () => {
    saida.innerHTML = '';
    const builds = config.builds || [];
    if (!builds.length) {
      const p = document.createElement('p');
      p.className = 'texto-fraco';
      p.textContent = 'Nenhuma build salva ainda — importe uma build ou salve uma colando o texto, e o construtor passa a sugerir a partir delas.';
      saida.appendChild(p);
      oferecerSites();
      return;
    }
    const entClasse = CLASSES_ASC.find((c) => c.pt === selClasse.value) || null;
    const entAsc = entClasse ? (entClasse.asc.find((a) => a.pt === selAsc.value) || null) : null;
    const armaSel = selArma.value || '';
    const nivel = Number(inNivel.value) || 0;
    const avaliadas = builds.map((b, bi) => {
      let pontos = 0;
      const motivos = [];
      // As builds salvas guardam a classe em ingles (ex.:
      // "Mercenary · Tactician"); a comparacao aceita PT e EN.
      const classeNorm = normTxt(b.classe || '');
      if (entClasse) {
        if (classeNorm.includes(normTxt(entClasse.pt)) || classeNorm.includes(normTxt(entClasse.en))) { pontos += 2; motivos.push('classe confere'); }
        else return null;
      }
      if (entAsc) {
        if (classeNorm.includes(normTxt(entAsc.pt)) || classeNorm.includes(normTxt(entAsc.en))) { pontos += 2; motivos.push('ascendência confere'); }
      }
      if (armaSel && buildUsaArma(b, armaSel)) { pontos += 2; motivos.push('a arma aparece nos itens da build'); }
      if (nivel > 0) {
        for (const v of (b.variantes || [])) {
          const nome = (v.nome || '').toLowerCase();
          if ((nivel <= 30 && /ato|act|leveling|campanha/.test(nome)) || (nivel > 30 && nivel <= 65 && /campanha|mapas|maps/.test(nome)) || (nivel > 65 && /endgame|mapas|maps/.test(nome))) {
            pontos += 1;
            motivos.push('tem variante para a sua fase: "' + v.nome + '"');
            break;
          }
        }
      }
      return { b, bi, pontos, motivos };
    }).filter(Boolean)
      // B66 (auditoria 2): com QUALQUER preferencia marcada
      // (classe, ascendencia, arma ou nivel), sugerir exige
      // atender pelo menos um criterio — a regra antiga mantinha
      // objetos com zero pontos e mostrava tres 'sugestoes' sem
      // nenhuma correspondencia. Sem preferencia nenhuma, a
      // listagem livre continua como estava.
      .filter((a) => !(entClasse || entAsc || armaSel || nivel > 0) || a.pontos > 0)
      .sort((x, y) => y.pontos - x.pontos);
    if (!avaliadas.length) {
      const p = document.createElement('p');
      p.className = 'texto-fraco';
      p.textContent = 'Nenhuma build salva combina com esses filtros. Tente "Qualquer classe" ou importe a build que você quer seguir.';
      saida.appendChild(p);
      oferecerSites();
      return;
    }
    for (const a of avaliadas.slice(0, 3)) {
      const cartao = document.createElement('div');
      cartao.className = 'cartao';
      const nome = document.createElement('div');
      nome.className = 'nome';
      nome.textContent = a.b.nome || '(sem nome)';
      cartao.appendChild(nome);
      const meta = document.createElement('div');
      meta.className = 'meta';
      meta.textContent = (a.b.classe || 'classe não informada') + ' · ' + (a.b.variantes || []).length + ' variante(s)';
      cartao.appendChild(meta);
      const fonte = document.createElement('div');
      fonte.className = 'meta';
      fonte.textContent = 'Fonte: ' + nomeFonteBuild(a.b);
      cartao.appendChild(fonte);
      const pm = document.createElement('p');
      pm.textContent = a.motivos.length ? 'Por quê: ' + a.motivos.join('; ') + '.' : 'É a build salva mais próxima do que você pediu.';
      cartao.appendChild(pm);
      const acoes = document.createElement('div');
      acoes.className = 'acoes';
      const btnAbrir = document.createElement('button');
      btnAbrir.type = 'button';
      btnAbrir.className = 'btn';
      const urlB = a.b.origem || a.b.url || '';
      if (urlB) {
        btnAbrir.textContent = 'Abrir na fonte';
        btnAbrir.addEventListener('click', () => window.atlas.abrirUrl(urlB));
      } else {
        btnAbrir.textContent = 'Abrir no Atlas';
        btnAbrir.addEventListener('click', () => {
          const aba = [...document.querySelectorAll('.builds-aba')].find((x) => x.textContent.includes('Habilidades'));
          if (aba) aba.click();
          setTimeout(() => {
            const alvo = document.getElementById('build-cartao-' + a.bi);
            if (alvo) {
              alvo.scrollIntoView({ behavior: 'smooth', block: 'start' });
              alvo.classList.add('cartao-destaque');
              setTimeout(() => alvo.classList.remove('cartao-destaque'), 2600);
            }
          }, 80);
        });
      }
      acoes.appendChild(btnAbrir);
      cartao.appendChild(acoes);
      saida.appendChild(cartao);
    }
  });
}

// B43 (auditoria 2): a comparacao NAO soma mais as variantes —
// soma de fases diferentes nao descreve fase nenhuma. O resumo
// e de UM recorte: a variante escolhida da build.
function resumoVariante(b, v) {
  const vv = v || {};
  let passivas = 0;
  if (Array.isArray(vv.nos) && vv.nos.length) passivas = vv.nos.length;
  else if (vv.passivas) { const m = String(vv.passivas).match(/\d+/); if (m) passivas = Number(m[0]); }
  return {
    nome: (b && b.nome) || '(sem nome)', classe: (b && b.classe) || '—',
    variante: vv.nome || '(sem variante)',
    itens: (vv.itens || []).length, gemas: (vv.gemas || []).length,
    habilidades: (vv.habilidades || []).length, passivas
  };
}

function painelComparar(pai) {
  const painel = document.createElement('div');
  painel.className = 'painel';
  const h = document.createElement('h2');
  h.textContent = 'Comparar builds';
  painel.appendChild(h);
  const builds = config.builds || [];
  if (builds.length < 2) {
    const p = document.createElement('p');
    p.className = 'texto-fraco';
    p.textContent = 'Salve pelo menos duas builds para comparar lado a lado.';
    painel.appendChild(p);
    pai.appendChild(painel);
    return;
  }
  const linha = document.createElement('div');
  linha.className = 'linha-form';
  const selA = document.createElement('select');
  selA.className = 'campo-texto';
  const selB = document.createElement('select');
  selB.className = 'campo-texto';
  builds.forEach((b, i) => {
    const o1 = document.createElement('option');
    o1.value = String(i);
    o1.textContent = b.nome || ('Build ' + (i + 1));
    selA.appendChild(o1);
    const o2 = document.createElement('option');
    o2.value = String(i);
    o2.textContent = b.nome || ('Build ' + (i + 1));
    selB.appendChild(o2);
  });
  selB.value = '1';
  // B43: cada lado escolhe tambem a VARIANTE (o recorte) — a
  // comparacao e entre dois recortes escolhidos, nao entre
  // somas de todas as fases.
  const selVA = document.createElement('select');
  selVA.className = 'campo-texto';
  const selVB = document.createElement('select');
  selVB.className = 'campo-texto';
  const encherVariantes = (selBuild, selVar) => {
    const bb = builds[Number(selBuild.value)];
    selVar.innerHTML = '';
    ((bb && bb.variantes) || []).forEach((v, vi) => {
      const o = document.createElement('option');
      o.value = String(vi);
      o.textContent = v.nome || ('Variante ' + (vi + 1));
      selVar.appendChild(o);
    });
    if (!selVar.options.length) {
      const o = document.createElement('option');
      o.value = '0';
      o.textContent = '(sem variantes)';
      selVar.appendChild(o);
    }
  };
  selA.addEventListener('change', () => encherVariantes(selA, selVA));
  selB.addEventListener('change', () => encherVariantes(selB, selVB));
  encherVariantes(selA, selVA);
  encherVariantes(selB, selVB);
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn';
  btn.textContent = 'Comparar';
  linha.appendChild(selA);
  linha.appendChild(selVA);
  linha.appendChild(selB);
  linha.appendChild(selVB);
  linha.appendChild(btn);
  painel.appendChild(linha);
  const saida = document.createElement('div');
  painel.appendChild(saida);
  pai.appendChild(painel);

  btn.addEventListener('click', () => {
    saida.innerHTML = '';
    const bA = builds[Number(selA.value)];
    const bB = builds[Number(selB.value)];
    const a = resumoVariante(bA, (bA.variantes || [])[Number(selVA.value)]);
    const b = resumoVariante(bB, (bB.variantes || [])[Number(selVB.value)]);
    const tabela = document.createElement('table');
    tabela.className = 'tabela-compare';
    const linhas = [
      ['Nome', a.nome, b.nome],
      ['Classe', a.classe, b.classe],
      ['Variante comparada', a.variante, b.variante],
      ['Itens listados (na variante)', String(a.itens), String(b.itens)],
      ['Gemas listadas (na variante)', String(a.gemas), String(b.gemas)],
      ['Habilidades (na variante)', String(a.habilidades), String(b.habilidades)],
      ['Nós de passiva (na variante)', String(a.passivas), String(b.passivas)]
    ];
    for (const [rotulo, va, vb] of linhas) {
      const tr = document.createElement('tr');
      const th = document.createElement('th');
      th.textContent = rotulo;
      const tda = document.createElement('td');
      tda.textContent = va;
      const tdb = document.createElement('td');
      tdb.textContent = vb;
      tr.appendChild(th);
      tr.appendChild(tda);
      tr.appendChild(tdb);
      tabela.appendChild(tr);
    }
    saida.appendChild(tabela);
  });
}

// ===== Filtros 2.0 (0.25.0, desenho-alvo FilterBlade) =====
// Hub de cartoes (Personalizar, Rigor, Temas e globais, Simular,
// Exportar), previa de etiqueta no estilo do jogo em toda edicao,
// rigor em slider com travas por categoria, temas globais por
// assinatura de estilo, modificacoes globais mecanicas, simulador
// que diz qual regra um item pega, exportar verificado em 3 passos e
// revisar alteracoes da sessao. Tudo edita o filtro REAL da pasta do
// jogo, sempre com backup automatico antes de gravar.
let filtroEstado = { nome: '', analise: null, versao: null, aba: 'personalizar', alteracoes: [], travadas: new Set(), rigor: 2 };
let filtroLoteRodando = false; // A05: durante um lote, o seletor de arquivo nao troca

function rgbParaHex(rgb) {
  if (!Array.isArray(rgb) || rgb.length < 3) return '#ffffff';
  return '#' + rgb.slice(0, 3).map((v) => Math.max(0, Math.min(255, Number(v) || 0)).toString(16).padStart(2, '0')).join('');
}
function etiquetaEl(texto, estilo, escondido) {
  const d = document.createElement('div');
  d.className = 'etiqueta' + (escondido ? ' escondida' : '');
  const cor = (arr, padrao) => Array.isArray(arr) && arr.length >= 3 ? 'rgb(' + arr[0] + ',' + arr[1] + ',' + arr[2] + ')' : padrao;
  d.style.color = cor(estilo && estilo.corTexto, '#c8c8c8');
  d.style.borderColor = cor(estilo && estilo.corBorda, 'rgba(120,120,120,0.6)');
  if (estilo && Array.isArray(estilo.corFundo) && estilo.corFundo.length >= 3) {
    const a = estilo.corFundo.length >= 4 ? estilo.corFundo[3] / 255 : 1;
    d.style.background = 'rgba(' + estilo.corFundo[0] + ',' + estilo.corFundo[1] + ',' + estilo.corFundo[2] + ',' + a + ')';
  }
  if (estilo && estilo.fonte) d.style.fontSize = Math.max(11, Math.round(estilo.fonte * 0.52)) + 'px';
  d.textContent = texto;
  return d;
}
async function registrarAlteracaoFiltro(texto, backup, categoria) {
  filtroEstado.alteracoes.unshift({ texto, backup: backup || '', categoria: categoria || '', quando: Date.now() });
  if (config.ultimoPatchVisto) { config.patchFiltro = config.ultimoPatchVisto; try { await salvarConfig(); } catch {} }
}
async function recarregarAnaliseFiltro() {
  let analise = null;
  try { analise = await window.atlas.analisarFiltro(filtroEstado.nome); } catch {}
  if (analise && analise.ok) { filtroEstado.analise = analise; filtroEstado.versao = analise.versao || null; }
}

const GRUPOS_FILTRO = [
  ['Moedas e Recompensas', ['moedas', 'waystones', 'frascos', 'gemas']],
  ['Endgame (65+)', ['unicos', 'joias', 'bestas', 'armas', 'armaduras']],
  ['Campanha (1–64)', ['gerais']],
  ['Diversos', ['outros']]
];
const RIGOR_NIVEIS = [
  { nome: 'Suave', desc: 'Não muda nada — só registra o nível escolhido.' },
  { nome: 'Regular', desc: 'Também não esconde nada: o filtro fica exatamente como está.' },
  { nome: 'Semi-rigoroso', desc: 'Outros com a fonte mínima (18) e Gemas com fonte 22: menos destaque para o que vale pouco.' },
  { nome: 'Rigoroso', desc: 'Esconde a categoria Outros e deixa as Regras gerais com fonte 22.' },
  { nome: 'Muito rigoroso', desc: 'Outros e Regras gerais escondidos; Frascos e patuás com fonte 22.' },
  { nome: 'Uber', desc: 'Além do Muito rigoroso: Armaduras e escudos e Outras armas com fonte 22.' },
  { nome: 'Uber+1', desc: 'Além do Uber: Joalheria com fonte 22. Só o essencial chama atenção.' }
];
function rigorAcoes(nivel) {
  if (nivel === 2) return { outros: { fonte: 18 }, gemas: { fonte: 22 } };
  if (nivel === 3) return { outros: { visivel: 'hide' }, gerais: { fonte: 22 } };
  if (nivel === 4) return { outros: { visivel: 'hide' }, gerais: { visivel: 'hide' }, frascos: { fonte: 22 } };
  if (nivel === 5) return { outros: { visivel: 'hide' }, gerais: { visivel: 'hide' }, frascos: { fonte: 22 }, armaduras: { fonte: 22 }, armas: { fonte: 22 } };
  if (nivel === 6) return { outros: { visivel: 'hide' }, gerais: { visivel: 'hide' }, frascos: { fonte: 22 }, armaduras: { fonte: 22 }, armas: { fonte: 22 }, joalheria: { fonte: 22 } };
  return {};
}

function secaoPersonalizar(pai) {
  const analise = filtroEstado.analise;
  // Auto-ajuste para a build (F6)
  const painelAuto = document.createElement('div');
  painelAuto.className = 'painel';
  const hA = document.createElement('h2');
  hA.textContent = 'Ajuste automático para a build';
  painelAuto.appendChild(hA);
  const pA = document.createElement('p');
  pA.className = 'texto-fraco';
  // B49 (auditoria 2): a FASE muda o ajuste de verdade — e o
  // texto diz exatamente o que cada fase faz. Na Campanha voce
  // ainda monta o personagem e pega mais coisas: destaque 34 e
  // demais categorias em 28. No Endgame so o essencial chama
  // atencao: destaque 38 e demais em 26.
  pA.textContent = 'Um pacote rápido: a categoria da sua arma e da sua defesa ganha destaque e as outras categorias de equipamento ficam discretas. Na fase Campanha: destaque com fonte 34 e as demais com 28. Na fase Endgame: destaque com fonte 38 e as demais com 26. Ajuste fino continua nas categorias abaixo — e tudo grava backup.';
  painelAuto.appendChild(pA);
  const linhaAuto = document.createElement('div');
  linhaAuto.className = 'linha-form';
  const selFase = document.createElement('select');
  selFase.className = 'campo-texto';
  for (const [v, t] of [['endgame', 'Fase: Endgame'], ['campanha', 'Fase: Campanha']]) {
    const op = document.createElement('option'); op.value = v; op.textContent = t; selFase.appendChild(op);
  }
  linhaAuto.appendChild(selFase);
  const selArma = document.createElement('select');
  selArma.className = 'campo-texto';
  for (const [v, t] of [['bestas', 'Arma: Bestas'], ['armas', 'Arma: outras armas'], ['joalheria', 'Arma: foco em joalheria']]) {
    const op = document.createElement('option'); op.value = v; op.textContent = t;
    if ((config.perfil && config.perfil.arma === 'Bestas' && v === 'bestas')) op.selected = true;
    selArma.appendChild(op);
  }
  linhaAuto.appendChild(selArma);
  const btnAuto = document.createElement('button');
  btnAuto.type = 'button';
  btnAuto.className = 'btn';
  btnAuto.textContent = 'Aplicar ajuste';
  btnAuto.addEventListener('click', async () => {
    const destaque = selArma.value;
    const faseTxt = selFase.options[selFase.selectedIndex].text;
    // B49: a fase escolhida define os numeros (Campanha 34/28,
    // Endgame 38/26) — antes ela so entrava no rotulo do
    // historico e o arquivo saia identico nas duas fases.
    const fonteDestaque = selFase.value === 'campanha' ? 34 : 38;
    const fonteOutras = selFase.value === 'campanha' ? 28 : 26;
    const edicoes = [];
    for (const cat of ['bestas', 'armas', 'armaduras', 'joalheria']) {
      if (!analise.categorias.some((c) => c.id === cat)) continue;
      edicoes.push({ categoria: cat, edicao: { fonte: cat === destaque ? fonteDestaque : fonteOutras } });
    }
    if (!edicoes.length) { mostrarAviso('Nada para ajustar nestas categorias.'); return; }
    btnAuto.disabled = true;
    filtroLoteRodando = true;
    let r = null;
    try { r = await window.atlas.aplicarLoteFiltro({ nome: filtroEstado.nome, versao: filtroEstado.versao, edicoes }); } catch {}
    filtroLoteRodando = false;
    btnAuto.disabled = false;
    if (r && r.ok) {
      // B37: UM lote = UMA entrada no historico, com o detalhe
      // por categoria no texto. Antes era uma entrada por
      // categoria para o MESMO backup — desfazer uma restaurava
      // o arquivo inteiro e desfazia as outras em silencio.
      const rotuloCat = (id) => { const c = analise.categorias.find((x) => x.id === id); return c ? c.rotulo : id; };
      const detalhe = r.detalhes.map((d) => rotuloCat(d.categoria) + ' com fonte ' + (d.categoria === destaque ? fonteDestaque : fonteOutras)).join('; ');
      await registrarAlteracaoFiltro('Ajuste para a build (' + faseTxt + ') — lote de ' + r.detalhes.length + ' categorias: ' + detalhe + '. Desfazer volta o arquivo inteiro ao estado anterior ao lote.', r.backup, '');
      mostrarAviso('Ajuste aplicado em ' + r.detalhes.length + ' categorias, com um único backup. Recarregue o filtro no jogo.');
    } else mostrarAviso((r && r.erro) || 'Não consegui aplicar o ajuste — nada foi alterado.');
    await recarregarAnaliseFiltro();
    paginaFiltros();
  });
  linhaAuto.appendChild(btnAuto);
  painelAuto.appendChild(linhaAuto);
  pai.appendChild(painelAuto);

  for (const [grupo, ids] of GRUPOS_FILTRO) {
    const cats = analise.categorias.filter((c) => ids.includes(c.id));
    if (!cats.length) continue;
    const hG = document.createElement('h2');
    hG.className = 'filtro-grupo-titulo';
    hG.textContent = grupo;
    pai.appendChild(hG);
    const lista = document.createElement('div');
    for (const cat of cats) lista.appendChild(cartaoCategoriaFiltro(cat));
    pai.appendChild(lista);
  }
}

function cartaoCategoriaFiltro(cat) {
  const cartao = document.createElement('div');
  cartao.className = 'cartao filtro-cat';
  cartao.id = 'fcat-' + cat.id;
  const cab = document.createElement('div');
  cab.className = 'mecanica-cab';
  const urlC = iconesMapa && cat.exemplos && cat.exemplos[0] ? (iconesMapa[normIcone(cat.exemplos[0])] || '') : '';
  if (urlC) {
    const img = document.createElement('img');
    img.className = 'icone-item';
    img.src = urlC; img.alt = ''; img.loading = 'lazy';
    cab.appendChild(img);
  }
  const nome = document.createElement('div');
  nome.className = 'nome';
  nome.textContent = cat.rotulo;
  cab.appendChild(nome);
  const nAlt = filtroEstado.alteracoes.filter((a) => a.categoria === cat.id).length;
  if (nAlt) {
    const selo = document.createElement('span');
    selo.className = 'selo';
    selo.textContent = nAlt + (nAlt === 1 ? ' alteração' : ' alterações');
    cab.appendChild(selo);
  }
  const btnRedef = document.createElement('button');
  btnRedef.type = 'button';
  btnRedef.className = 'btn';
  btnRedef.textContent = 'Redefinir';
  btnRedef.title = 'Volta esta categoria ao que estava quando você abriu o Atlas nesta sessão';
  btnRedef.addEventListener('click', async () => {
    if (!confirm('Redefinir "' + cat.rotulo + '" ao estado do começo desta sessão? Um backup do estado atual é gravado antes.')) return;
    let r = null;
    try { r = await window.atlas.redefinirFiltro({ nome: filtroEstado.nome, categoria: cat.id }); } catch {}
    if (r && r.ok) {
      mostrarAviso('Categoria redefinida em ' + r.blocos + ' blocos. Recarregue o filtro no jogo.');
      await registrarAlteracaoFiltro(cat.rotulo + ': redefinida', r.backup, cat.id);
      await recarregarAnaliseFiltro();
      paginaFiltros();
    } else mostrarAviso((r && r.erro) || 'Não consegui redefinir.');
  });
  cab.appendChild(btnRedef);
  cartao.appendChild(cab);
  const meta = document.createElement('div');
  meta.className = 'meta';
  meta.textContent = cat.blocos + ' blocos · ' + cat.visiveis + ' visíveis · fonte mais comum: ' + (cat.fonte || '—') + ' · som mais comum: ' + (cat.som || '—');
  cartao.appendChild(meta);
  cartao.appendChild(etiquetaEl(cat.exemplos && cat.exemplos[0] ? cat.exemplos[0] : cat.rotulo, cat, false));
  const controles = document.createElement('div');
  controles.className = 'controles';
  const selVis = document.createElement('select');
  for (const [v, t] of [['', 'Visibilidade: manter'], ['show', 'Mostrar tudo'], ['hide', 'Esconder tudo']]) {
    const op = document.createElement('option');
    op.value = v; op.textContent = t;
    selVis.appendChild(op);
  }
  controles.appendChild(selVis);
  const mkCor = (rotulo, atual) => {
    const lab = document.createElement('label');
    const chk = document.createElement('input');
    chk.type = 'checkbox';
    const cor = document.createElement('input');
    cor.type = 'color';
    cor.value = rgbParaHex(atual);
    lab.appendChild(chk);
    lab.appendChild(document.createTextNode(' ' + rotulo + ' '));
    lab.appendChild(cor);
    return { lab, chk, cor };
  };
  const corT = mkCor('Texto', cat.corTexto);
  const corB = mkCor('Borda', cat.corBorda);
  const corF = mkCor('Fundo', cat.corFundo);
  controles.appendChild(corT.lab);
  controles.appendChild(corB.lab);
  controles.appendChild(corF.lab);
  const labFonte = document.createElement('label');
  const chkFonte = document.createElement('input');
  chkFonte.type = 'checkbox';
  const inFonte = document.createElement('input');
  inFonte.type = 'number';
  inFonte.min = '18'; inFonte.max = '45';
  inFonte.value = String(cat.fonte || 32);
  labFonte.appendChild(chkFonte);
  labFonte.appendChild(document.createTextNode(' Tamanho do rótulo '));
  labFonte.appendChild(inFonte);
  controles.appendChild(labFonte);
  const selSom = document.createElement('select');
  const opManter = document.createElement('option');
  opManter.value = ''; opManter.textContent = 'Som: manter';
  selSom.appendChild(opManter);
  for (let i = 1; i <= 16; i++) {
    const op = document.createElement('option');
    op.value = String(i); op.textContent = 'Som ' + i;
    selSom.appendChild(op);
  }
  const opCustom = document.createElement('option');
  opCustom.value = 'custom'; opCustom.textContent = 'Som personalizado (arquivo)';
  selSom.appendChild(opCustom);
  controles.appendChild(selSom);
  const inVol = document.createElement('input');
  inVol.type = 'number';
  inVol.min = '0'; inVol.max = '300';
  inVol.value = '300';
  inVol.title = 'Volume do som (0–300)';
  inVol.style.maxWidth = '70px';
  controles.appendChild(inVol);
  const inSomCustom = document.createElement('input');
  inSomCustom.type = 'text';
  inSomCustom.className = 'campo-texto';
  inSomCustom.placeholder = 'nome-do-som.mp3 (na pasta do filtro)';
  inSomCustom.style.display = 'none';
  inSomCustom.style.maxWidth = '260px';
  selSom.addEventListener('change', () => { inSomCustom.style.display = selSom.value === 'custom' ? '' : 'none'; });
  controles.appendChild(inSomCustom);
  const selMm = document.createElement('select');
  for (const [v, t] of [['', 'Ícone do minimapa: manter'], ['grande', 'Minimapa: grande (círculo vermelho)'], ['medio', 'Minimapa: médio (losango amarelo)'], ['off', 'Minimapa: desligar']]) {
    const op = document.createElement('option');
    op.value = v; op.textContent = t;
    selMm.appendChild(op);
  }
  controles.appendChild(selMm);
  const btnAplicar = document.createElement('button');
  btnAplicar.type = 'button';
  btnAplicar.className = 'btn';
  btnAplicar.textContent = 'Aplicar nesta categoria';
  btnAplicar.addEventListener('click', async () => {
    const edicao = {};
    if (selVis.value) edicao.visivel = selVis.value;
    if (corT.chk.checked) edicao.corTexto = corT.cor.value;
    if (corB.chk.checked) edicao.corBorda = corB.cor.value;
    if (corF.chk.checked) edicao.corFundo = corF.cor.value;
    if (chkFonte.checked) edicao.fonte = Number(inFonte.value);
    if (selSom.value === 'custom') { if (inSomCustom.value.trim()) edicao.somCustom = inSomCustom.value.trim(); }
    else if (selSom.value) { edicao.somId = Number(selSom.value); const vVol = Number(inVol.value); edicao.somVolume = (inVol.value === '' || Number.isNaN(vVol)) ? 300 : Math.min(300, Math.max(0, vVol)); }
    if (selMm.value === 'grande') edicao.minimapa = { tamanho: 0, cor: 'Red', forma: 'Circle' };
    if (selMm.value === 'medio') edicao.minimapa = { tamanho: 1, cor: 'Yellow', forma: 'Diamond' };
    if (selMm.value === 'off') edicao.minimapa = 'off';
    if (!Object.keys(edicao).length) { mostrarAviso('Marque o que você quer mudar nesta categoria.'); return; }
    btnAplicar.disabled = true;
    let r = null;
    try { r = await window.atlas.aplicarFiltro({ nome: filtroEstado.nome, categoria: cat.id, edicao }); } catch {}
    btnAplicar.disabled = false;
    if (r && r.ok) {
      mostrarAviso('Aplicado em ' + r.blocos + ' blocos. Backup: ' + r.backup + '. Recarregue o filtro no jogo.');
      await registrarAlteracaoFiltro(cat.rotulo + ': estilo aplicado', r.backup, cat.id);
      await recarregarAnaliseFiltro();
      paginaFiltros();
    } else mostrarAviso((r && r.erro) || 'Não consegui aplicar.');
  });
  controles.appendChild(btnAplicar);
  cartao.appendChild(controles);
  return cartao;
}

function secaoRigor(pai) {
  const analise = filtroEstado.analise;
  const painel = document.createElement('div');
  painel.className = 'painel';
  const h = document.createElement('h2');
  h.textContent = 'Rigor do filtro';
  painel.appendChild(h);
  const p = document.createElement('p');
  p.className = 'texto-fraco';
  p.textContent = 'Um slider só, sete níveis. O rigor mexe em visibilidade e tamanho de fonte das categorias de menor valor — nunca nas suas moedas, únicos e itens da build. Categoria travada não é tocada pelo rigor.';
  painel.appendChild(p);
  const nivel = filtroEstado.rigor;
  const slider = document.createElement('input');
  slider.type = 'range';
  slider.min = '0'; slider.max = '6'; slider.step = '1';
  slider.value = String(nivel);
  slider.className = 'rigor-slider';
  slider.addEventListener('input', () => { filtroEstado.rigor = Number(slider.value); paginaFiltros(); });
  painel.appendChild(slider);
  const rotNivel = document.createElement('p');
  rotNivel.className = 'cmp-titulo';
  rotNivel.textContent = RIGOR_NIVEIS[nivel].nome + ' — ' + RIGOR_NIVEIS[nivel].desc;
  painel.appendChild(rotNivel);
  const acoes = rigorAcoes(nivel);
  const previa = document.createElement('div');
  for (const cat of analise.categorias) {
    const linha = document.createElement('div');
    linha.className = 'rigor-linha';
    const acao = acoes[cat.id];
    const travada = filtroEstado.travadas.has(cat.id);
    const txt = document.createElement('span');
    txt.textContent = cat.rotulo + ': ' + (travada ? 'travada (o rigor não mexe)' : acao ? (acao.visivel === 'hide' ? 'ESCONDER' : 'fonte ' + acao.fonte) : 'manter');
    linha.appendChild(txt);
    const chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.checked = travada;
    chk.title = 'Travar esta categoria contra o rigor';
    chk.addEventListener('change', () => { if (chk.checked) filtroEstado.travadas.add(cat.id); else filtroEstado.travadas.delete(cat.id); paginaFiltros(); });
    linha.appendChild(chk);
    linha.appendChild(document.createTextNode(' travar'));
    previa.appendChild(linha);
    previa.appendChild(etiquetaEl(cat.exemplos && cat.exemplos[0] ? cat.exemplos[0] : cat.rotulo, cat, !!(acao && acao.visivel === 'hide' && !travada)));
  }
  painel.appendChild(previa);
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn';
  btn.textContent = 'Aplicar o rigor "' + RIGOR_NIVEIS[nivel].nome + '"';
  btn.disabled = !Object.keys(acoes).length;
  btn.addEventListener('click', async () => {
    const nivelFixado = nivel;
    const travadasFixadas = new Set(filtroEstado.travadas);
    const edicoes = [];
    for (const [catId, edicao] of Object.entries(acoes)) {
      if (travadasFixadas.has(catId)) continue;
      if (!analise.categorias.some((c) => c.id === catId)) continue;
      edicoes.push({ categoria: catId, edicao });
    }
    if (!edicoes.length) { mostrarAviso('Nada para aplicar (nível sem mudanças ou tudo travado).'); return; }
    btn.disabled = true;
    filtroLoteRodando = true;
    let r = null;
    try { r = await window.atlas.aplicarLoteFiltro({ nome: filtroEstado.nome, versao: filtroEstado.versao, edicoes }); } catch {}
    filtroLoteRodando = false;
    btn.disabled = false;
    if (r && r.ok) {
      // B37: um lote = uma entrada no historico (mesma correcao
      // do ajuste automatico), com as categorias no texto.
      const rotuloCat = (id) => { const c = analise.categorias.find((x) => x.id === id); return c ? c.rotulo : id; };
      await registrarAlteracaoFiltro('Rigor ' + RIGOR_NIVEIS[nivelFixado].nome + ' — lote de ' + r.detalhes.length + ' categorias: ' + r.detalhes.map((d) => rotuloCat(d.categoria)).join('; ') + '. Desfazer volta o arquivo inteiro ao estado anterior ao lote.', r.backup, '');
      mostrarAviso('Rigor aplicado em ' + r.detalhes.length + ' categorias, com um único backup. Recarregue o filtro no jogo.');
    } else mostrarAviso((r && r.erro) || 'Não consegui aplicar o rigor — nada foi alterado.');
    await recarregarAnaliseFiltro();
    paginaFiltros();
  });
  painel.appendChild(btn);
  pai.appendChild(painel);
}

function secaoTemas(pai) {
  const analise = filtroEstado.analise;
  const painel = document.createElement('div');
  painel.className = 'painel';
  const h = document.createElement('h2');
  h.textContent = 'Temas globais — estilos que se repetem no filtro';
  painel.appendChild(h);
  const p = document.createElement('p');
  p.className = 'texto-fraco';
  p.textContent = 'Blocos com exatamente o mesmo estilo (texto, fundo, borda, fonte e som), agrupados. Mudar aqui muda todas as regras que usam aquele estilo de uma vez.';
  painel.appendChild(p);
  for (const est of (analise.estilos || [])) {
    const linha = document.createElement('div');
    linha.className = 'cartao';
    linha.appendChild(etiquetaEl(est.exemplo || 'Exemplo', est, false));
    const meta = document.createElement('div');
    meta.className = 'meta';
    meta.textContent = 'Usado em ' + est.usos + ' blocos · fonte ' + (est.fonte || '—') + ' · som ' + (est.som || '—');
    linha.appendChild(meta);
    const controles = document.createElement('div');
    controles.className = 'controles';
    const mkCor = (rotulo, atual) => {
      const lab = document.createElement('label');
      const chk = document.createElement('input');
      chk.type = 'checkbox';
      const cor = document.createElement('input');
      cor.type = 'color';
      cor.value = rgbParaHex(atual);
      lab.appendChild(chk);
      lab.appendChild(document.createTextNode(' ' + rotulo + ' '));
      lab.appendChild(cor);
      return { lab, chk, cor };
    };
    const cT = mkCor('Texto', est.corTexto);
    const cB = mkCor('Borda', est.corBorda);
    const cF = mkCor('Fundo', est.corFundo);
    controles.appendChild(cT.lab);
    controles.appendChild(cB.lab);
    controles.appendChild(cF.lab);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn';
    btn.textContent = 'Aplicar neste estilo';
    btn.addEventListener('click', async () => {
      const edicao = {};
      if (cT.chk.checked) edicao.corTexto = cT.cor.value;
      if (cB.chk.checked) edicao.corBorda = cB.cor.value;
      if (cF.chk.checked) edicao.corFundo = cF.cor.value;
      if (!Object.keys(edicao).length) { mostrarAviso('Marque a cor que quer mudar.'); return; }
      let r = null;
      try { r = await window.atlas.aplicarEstiloFiltro({ nome: filtroEstado.nome, assinatura: est.assinatura, edicao }); } catch {}
      if (r && r.ok) {
        mostrarAviso('Estilo aplicado em ' + r.blocos + ' blocos. Recarregue o filtro no jogo.');
        await registrarAlteracaoFiltro('Tema global (' + est.usos + ' blocos)', r.backup, '');
        await recarregarAnaliseFiltro();
        paginaFiltros();
      } else mostrarAviso((r && r.erro) || 'Não consegui aplicar.');
    });
    controles.appendChild(btn);
    linha.appendChild(controles);
    painel.appendChild(linha);
  }
  if (!(analise.estilos || []).length) {
    const v = document.createElement('p');
    v.className = 'texto-fraco';
    v.textContent = 'Nenhum estilo se repete 3 vezes ou mais neste filtro.';
    painel.appendChild(v);
  }
  pai.appendChild(painel);

  const painelG = document.createElement('div');
  painelG.className = 'painel';
  const hG = document.createElement('h2');
  hG.textContent = 'Modificações globais';
  painelG.appendChild(hG);
  const aplicarGlobal = async (op, params, rotulo) => {
    if (!confirm(rotulo + '\n\nIsso mexe no filtro inteiro. Um backup automático é gravado antes. Continuar?')) return;
    let r = null;
    try { r = await window.atlas.globalFiltro({ nome: filtroEstado.nome, op, params }); } catch {}
    if (r && r.ok) {
      mostrarAviso('Feito: ' + r.blocos + ' blocos/linhas mexidos. Recarregue o filtro no jogo.');
      await registrarAlteracaoFiltro('Global: ' + rotulo, r.backup, '');
      await recarregarAnaliseFiltro();
      paginaFiltros();
    } else mostrarAviso((r && r.erro) || 'Não consegui aplicar.');
  };
  const linhaAlpha = document.createElement('div');
  linhaAlpha.className = 'linha-form';
  const inAlpha = document.createElement('input');
  inAlpha.type = 'range';
  inAlpha.min = '0'; inAlpha.max = '255'; inAlpha.value = '200';
  const btnAlpha = document.createElement('button');
  btnAlpha.type = 'button';
  btnAlpha.className = 'btn';
  btnAlpha.textContent = 'Aplicar transparência dos fundos';
  btnAlpha.addEventListener('click', () => aplicarGlobal('fundo-alpha', { alpha: Number(inAlpha.value) }, 'Transparência dos fundos em ' + inAlpha.value + '/255 (menor = mais transparente).'));
  linhaAlpha.appendChild(inAlpha);
  linhaAlpha.appendChild(btnAlpha);
  painelG.appendChild(linhaAlpha);
  const botoes = [
    ['Adicionar "sem som de queda" em todas as regras', () => aplicarGlobal('sem-som-drop-add', {}, 'Adicionar DisableDropSound em todas as regras (o jogo para de tocar o som padrão de queda; os sons do filtro continuam).')],
    ['Remover "sem som de queda" de tudo', () => aplicarGlobal('sem-som-drop-remover', {}, 'Remover DisableDropSound de todas as regras.')],
    ['Ligar som posicional', () => aplicarGlobal('som-posicional', {}, 'Trocar os sons de alerta por som posicional (o volume muda com a distância do item).')],
    ['Voltar ao som normal', () => aplicarGlobal('som-normal', {}, 'Voltar os sons posicionais para o som de alerta normal.')],
    ['Ícone de minimapa em toda regra que não tem', () => aplicarGlobal('minimapa-todos', { tamanho: 0, cor: 'Red', forma: 'Circle' }, 'Adicionar ícone de minimapa grande, vermelho, em círculo, nas regras que não têm nenhum.')],
    ['Maximizar os ícones de minimapa que já existem', () => aplicarGlobal('minimapa-max', {}, 'Deixar todos os ícones de minimapa no tamanho grande.')],
    ['Fonte 18 em tudo que está escondido', () => aplicarGlobal('fonte-escondidos', { fonte: 18 }, 'Deixar a fonte de tudo que está escondido no mínimo (18).')]
  ];
  for (const [rotulo, fn] of botoes) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn';
    b.textContent = rotulo;
    b.addEventListener('click', fn);
    painelG.appendChild(b);
  }
  pai.appendChild(painelG);
}

const CLASSES_PT_EN = { 'Bestas': 'Crossbows', 'Arcos': 'Bows', 'Varinhas': 'Wands', 'Cetros': 'Sceptres', 'Bordões': 'Quarterstaves', 'Lanças': 'Spears', 'Cajados': 'Staves', 'Adagas': 'Daggers', 'Maças de Uma Mão': 'One Hand Maces', 'Espadas de Uma Mão': 'One Hand Swords', 'Maças de Duas Mãos': 'Two Hand Maces', 'Espadas de Duas Mãos': 'Two Hand Swords', 'Machados de Uma Mão': 'One Hand Axes', 'Machados de Duas Mãos': 'Two Hand Axes', 'Garras': 'Claws', 'Manguais': 'Flails', 'Talismãs': 'Talismans', 'Armadilhas': 'Traps', 'Escudos': 'Shields', 'Broquéis': 'Bucklers', 'Aljavas': 'Quivers', 'Focos': 'Foci', 'Elmos': 'Helmets', 'Armaduras': 'Body Armours', 'Luvas': 'Gloves', 'Botas': 'Boots', 'Anéis': 'Rings', 'Amuletos': 'Amulets', 'Cintos': 'Belts', 'Joias': 'Jewels', 'Frascos de Vida': 'Life Flasks', 'Frascos de Mana': 'Mana Flasks', 'Patuás': 'Charms', 'Moedas Empilháveis': 'Stackable Currency', 'Gemas de Habilidade': 'Skill Gems', 'Gemas de Suporte': 'Support Gems', 'Pedras-guia': 'Waystones', 'Waystones': 'Waystones' };
const RARIDADE_PT_EN = { 'Normal': 'Normal', 'Mágico': 'Magic', 'Magico': 'Magic', 'Raro': 'Rare', 'Único': 'Unique', 'Unico': 'Unique' };
const EXEMPLOS_SIM_FILTRO = [
  { rotulo: 'Exemplo: besta rara', texto: 'Classe do Item: Bestas\nRaridade: Raro\nFarpa do Apocalipse\nBesta de Cerco\n--------\nDano Físico: 40-120\n--------\nRequer: Nível 62\n--------\n+35% de Dano Físico' },
  { rotulo: 'Exemplo: Orbe Divino', texto: 'Classe do Item: Moedas Empilháveis\nRaridade: Moeda\nDivine Orb\n--------\nTamanho da Pilha: 3/10' },
  { rotulo: 'Exemplo: amuleto único', texto: 'Classe do Item: Amuletos\nRaridade: Único\nAstramentis\nAmuleto de Ônix\n--------\nNível do Item: 70' }
];
function avaliarItemNoFiltro(item, blocos) {
  const ordem = { Normal: 0, Magic: 1, Rare: 2, Unique: 3 };
  const classeEN = CLASSES_PT_EN[item.classe] || item.classe || '';
  const rarEN = RARIDADE_PT_EN[item.raridade] || item.raridade || '';
  for (const b of blocos) {
    if (b.classes && b.classes.length && classeEN && !b.classes.includes(classeEN)) continue;
    if (b.bases && b.bases.length && item.base && !b.bases.includes(item.base)) continue;
    if (b.raridade) {
      const m = String(b.raridade).match(/Rarity\s*(==|>=|<=|>|<)?\s*(\w+)/);
      if (m && ordem[rarEN] != null) {
        const alvo = ordem[m[2]];
        if (alvo != null) {
          const v = ordem[rarEN];
          const op = m[1] || '==';
          const passa = op === '==' ? v === alvo : op === '>=' ? v >= alvo : op === '<=' ? v <= alvo : op === '>' ? v > alvo : v < alvo;
          if (!passa) continue;
        }
      }
    }
    return b;
  }
  return null;
}
function secaoSimular(pai) {
  const analise = filtroEstado.analise;
  const painel = document.createElement('div');
  painel.className = 'painel';
  const h = document.createElement('h2');
  h.textContent = 'Simular — qual regra um item pega';
  painel.appendChild(h);
  const p = document.createElement('p');
  p.className = 'texto-fraco';
  p.textContent = 'Cole o texto de um item do jogo (passe o mouse sobre ele e copie) ou use um exemplo. O Atlas percorre as regras do filtro na ordem do arquivo e mostra a primeira que o item pega, com a etiqueta do jeito que ela aparece no jogo.';
  painel.appendChild(p);
  const ta = document.createElement('textarea');
  ta.className = 'campo-texto sim-texto';
  ta.rows = 8;
  ta.placeholder = 'Cole aqui o texto do item...';
  painel.appendChild(ta);
  const linha = document.createElement('div');
  linha.className = 'acoes';
  for (const ex of EXEMPLOS_SIM_FILTRO) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn';
    b.textContent = ex.rotulo;
    b.addEventListener('click', () => { ta.value = ex.texto; });
    linha.appendChild(b);
  }
  const resultado = document.createElement('div');
  const btnAvaliar = document.createElement('button');
  btnAvaliar.type = 'button';
  btnAvaliar.className = 'btn';
  btnAvaliar.textContent = 'Avaliar item';
  btnAvaliar.addEventListener('click', () => {
    resultado.innerHTML = '';
    const item = analisarItem(ta.value);
    if (!item || !item.nome) { resultado.appendChild(elTexto('Não consegui ler esse texto de item.')); return; }
    const bloco = avaliarItemNoFiltro(item, analise.blocosResumo || []);
    if (!bloco) { resultado.appendChild(elTexto('Nenhuma regra deste filtro pega esse item (ele cai no comportamento padrão do jogo).')); return; }
    const cat = analise.categorias.find((c) => c.id === bloco.categoria);
    resultado.appendChild(etiquetaEl(item.nome, bloco, !bloco.visivel));
    const info = document.createElement('p');
    info.textContent = (bloco.visivel ? 'O item APARECE' : 'O item fica ESCONDIDO') + ' pela regra nº ' + (bloco.i + 1) + ' (' + (cat ? cat.rotulo : bloco.categoria) + ').';
    resultado.appendChild(info);
    const btnIr = document.createElement('button');
    btnIr.type = 'button';
    btnIr.className = 'btn';
    btnIr.textContent = 'Editar esta categoria';
    btnIr.addEventListener('click', () => {
      filtroEstado.aba = 'personalizar';
      paginaFiltros();
      setTimeout(() => { const alvo = document.getElementById('fcat-' + bloco.categoria); if (alvo) alvo.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 60);
    });
    resultado.appendChild(btnIr);
  });
  linha.appendChild(btnAvaliar);
  painel.appendChild(linha);
  painel.appendChild(resultado);
  pai.appendChild(painel);
  function elTexto(t) { const p = document.createElement('p'); p.className = 'texto-fraco'; p.textContent = t; return p; }
}

function secaoExportar(pai) {
  const analise = filtroEstado.analise;
  const painel = document.createElement('div');
  painel.className = 'painel';
  const h = document.createElement('h2');
  h.textContent = 'Exportar e revisar';
  painel.appendChild(h);
  const passo1 = document.createElement('p');
  passo1.innerHTML = '';
  passo1.textContent = 'Passo 1 — Nome do filtro novo (a cópia vai para a mesma pasta do jogo):';
  painel.appendChild(passo1);
  const inNome = document.createElement('input');
  inNome.type = 'text';
  inNome.className = 'campo-texto';
  inNome.value = 'Atlas-' + filtroEstado.nome.replace(/\.filter$/i, '');
  painel.appendChild(inNome);
  const passo2 = document.createElement('p');
  passo2.textContent = 'Passo 2 — Testar o filtro atual antes de concluir:';
  painel.appendChild(passo2);
  const resTeste = document.createElement('p');
  resTeste.className = 'texto-fraco';
  const btnTestar = document.createElement('button');
  btnTestar.type = 'button';
  btnTestar.className = 'btn';
  btnTestar.textContent = 'Testar filtro local';
  btnTestar.addEventListener('click', async () => {
    let r = null;
    try { r = await window.atlas.testarFiltro(filtroEstado.nome); } catch {}
    if (r && r.ok && r.verificado) resTeste.textContent = 'Filtro verificado: ' + r.blocos + ' blocos, nenhum erro encontrado.';
    else if (r && r.ok) resTeste.textContent = 'Problemas encontrados: ' + (r.erros || []).join(' · ');
    else resTeste.textContent = (r && r.erro) || 'Não consegui testar.';
  });
  painel.appendChild(btnTestar);
  painel.appendChild(resTeste);
  const passo3 = document.createElement('p');
  passo3.textContent = 'Passo 3 — Salvar na pasta do jogo e concluir:';
  painel.appendChild(passo3);
  const btnSalvar = document.createElement('button');
  btnSalvar.type = 'button';
  btnSalvar.className = 'btn';
  btnSalvar.textContent = 'Salvar cópia na pasta do jogo';
  btnSalvar.addEventListener('click', async () => {
    let r = null;
    try { r = await window.atlas.copiarFiltro({ nome: filtroEstado.nome, novoNome: inNome.value.trim() }); } catch {}
    if (r && r.ok) {
      mostrarAviso('Filtro salvo: ' + r.nome + '. No jogo: Opções → filtro de itens → escolha ele (ou recarregue).');
      if (config.ultimoPatchVisto) { config.patchFiltro = config.ultimoPatchVisto; try { await salvarConfig(); } catch {} }
      filtroEstado.nome = r.nome;
      filtroEstado.analise = null;
      paginaFiltros();
    } else mostrarAviso((r && r.erro) || 'Não consegui salvar.');
  });
  painel.appendChild(btnSalvar);
  const hImp = document.createElement('h3');
  hImp.textContent = 'Importar um filtro';
  painel.appendChild(hImp);
  const linhaImp = document.createElement('div');
  linhaImp.className = 'linha-form';
  const inUrl = document.createElement('input');
  inUrl.type = 'text';
  inUrl.className = 'campo-texto';
  inUrl.placeholder = 'Link direto de um arquivo .filter (https://...)';
  linhaImp.appendChild(inUrl);
  const btnArq = document.createElement('button');
  btnArq.type = 'button';
  btnArq.className = 'btn';
  btnArq.textContent = 'Importar de arquivo';
  btnArq.addEventListener('click', async () => {
    let r = null;
    try { r = await window.atlas.importarFiltro({ origem: 'arquivo' }); } catch {}
    if (r && r.ok) { mostrarAviso('Filtro importado: ' + r.nome + ' (' + r.blocos + ' blocos).'); filtroEstado.nome = r.nome; filtroEstado.analise = null; paginaFiltros(); }
    else if (!r || !r.cancelado) mostrarAviso((r && r.erro) || 'Não consegui importar.');
  });
  linhaImp.appendChild(btnArq);
  const btnLink = document.createElement('button');
  btnLink.type = 'button';
  btnLink.className = 'btn';
  btnLink.textContent = 'Importar do link';
  btnLink.addEventListener('click', async () => {
    if (!inUrl.value.trim()) { mostrarAviso('Cole o link do arquivo .filter primeiro.'); return; }
    let r = null;
    try { r = await window.atlas.importarFiltro({ origem: 'link', url: inUrl.value.trim() }); } catch {}
    if (r && r.ok) { mostrarAviso('Filtro importado: ' + r.nome + ' (' + r.blocos + ' blocos).'); filtroEstado.nome = r.nome; filtroEstado.analise = null; paginaFiltros(); }
    else mostrarAviso((r && r.erro) || 'Não consegui importar.');
  });
  linhaImp.appendChild(btnLink);
  painel.appendChild(linhaImp);
  const hRev = document.createElement('h3');
  hRev.textContent = 'Revisar alterações desta sessão';
  painel.appendChild(hRev);
  if (!filtroEstado.alteracoes.length) {
    const p = document.createElement('p');
    p.className = 'texto-fraco';
    p.textContent = 'Nenhuma alteração feita nesta sessão ainda.';
    painel.appendChild(p);
  }
  for (const alt of filtroEstado.alteracoes) {
    const linha = document.createElement('div');
    linha.className = 'rigor-linha';
    const sp = document.createElement('span');
    sp.textContent = new Date(alt.quando).toLocaleTimeString('pt-BR') + ' — ' + alt.texto;
    linha.appendChild(sp);
    if (alt.backup) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn';
      b.textContent = 'Desfazer (restaura o backup)';
      b.addEventListener('click', async () => {
        let r = null;
        try { r = await window.atlas.restaurarBackupFiltro({ nome: filtroEstado.nome, backup: alt.backup }); } catch {}
        if (r && r.ok) {
          // B37: o historico acompanha a realidade — restaurar um
          // backup volta o arquivo inteiro, entao as alteracoes
          // POSTERIORES a esta tambem foram desfeitas e saem da
          // lista; e o estado de antes do desfazer (salvo pelo
          // processo principal em backupAtual) entra como
          // entrada nova, para o desfazer tambem ser desfazivel.
          filtroEstado.alteracoes = filtroEstado.alteracoes.filter((a) => a.quando < alt.quando);
          if (r.backupAtual) {
            filtroEstado.alteracoes.unshift({ texto: 'Estado salvo antes do desfazer anterior — restaurar este backup REFAZ o que foi desfeito.', backup: r.backupAtual, categoria: '', quando: Date.now() });
          }
          mostrarAviso('Backup restaurado. Recarregue o filtro no jogo.');
          await recarregarAnaliseFiltro(); paginaFiltros();
        }
        else mostrarAviso((r && r.erro) || 'Não consegui desfazer.');
      });
      linha.appendChild(b);
    }
    painel.appendChild(linha);
  }
  const det = document.createElement('details');
  det.className = 'detalhes-bloco';
  const sum = document.createElement('summary');
  sum.textContent = 'Estrutura do filtro (' + analise.totalBlocos + ' blocos)';
  det.appendChild(sum);
  for (const cat of analise.categorias) {
    const p = document.createElement('p');
    p.textContent = cat.rotulo + ': ' + cat.blocos + ' blocos (' + cat.visiveis + ' visíveis)';
    det.appendChild(p);
  }
  painel.appendChild(det);
  pai.appendChild(painel);
}

async function paginaFiltros() {
  conteudoEl.innerHTML = '';
  const painel = document.createElement('div');
  painel.className = 'painel';
  const h = document.createElement('h1');
  h.textContent = 'Filtros de loot';
  painel.appendChild(h);
  const intro = document.createElement('p');
  intro.className = 'texto-fraco';
  intro.textContent = 'Edite o filtro que você já usa no jogo, com ícones e prévia de etiqueta em tudo. Cada aplicação grava um backup automático na pasta do filtro. Depois de aplicar, recarregue o filtro no jogo (Opções → filtro de itens → atualizar) ou troque para outro filtro e volte.';
  painel.appendChild(intro);
  const status = document.createElement('p');
  status.className = 'texto-fraco';
  let arquivos = [];
  try { arquivos = await window.atlas.listarFiltros(); } catch {}
  if (!arquivos.length) {
    status.textContent = 'Nenhum arquivo .filter encontrado na pasta do jogo (Documentos/My Games/Path of Exile 2).';
    painel.appendChild(status);
    conteudoEl.appendChild(painel);
    return;
  }
  if (!filtroEstado.nome || !arquivos.some((a) => a.nome === filtroEstado.nome)) {
    const atual = arquivos.find((a) => a.nome === 'Frostbreaker-Vorcaro.filter');
    filtroEstado.nome = (atual || arquivos[0]).nome;
  }
  const arqSel = arquivos.find((a) => a.nome === filtroEstado.nome);
  const linhaSel = document.createElement('div');
  linhaSel.className = 'linha-form';
  const sel = document.createElement('select');
  sel.className = 'campo-texto';
  for (const a of arquivos) {
    const op = document.createElement('option');
    op.value = a.nome;
    op.textContent = a.nome;
    if (a.nome === filtroEstado.nome) op.selected = true;
    sel.appendChild(op);
  }
  sel.addEventListener('change', () => {
    if (filtroLoteRodando) { sel.value = filtroEstado.nome; return; }
    filtroEstado.nome = sel.value; filtroEstado.analise = null; filtroEstado.versao = null; paginaFiltros();
  });
  linhaSel.appendChild(sel);
  const infoArq = document.createElement('span');
  infoArq.className = 'texto-fraco';
  infoArq.textContent = (arqSel ? 'modificado em ' + new Date(arqSel.modificado).toLocaleString('pt-BR') + ' · ' : '') + filtroEstado.alteracoes.length + (filtroEstado.alteracoes.length === 1 ? ' alteração' : ' alterações') + ' nesta sessão';
  linhaSel.appendChild(infoArq);
  const btnCopia = document.createElement('button');
  btnCopia.type = 'button';
  btnCopia.className = 'btn';
  btnCopia.textContent = 'Salvar cópia como novo filtro';
  btnCopia.addEventListener('click', async () => {
    const nomeNovo = 'Atlas-' + filtroEstado.nome;
    let r = null;
    try { r = await window.atlas.copiarFiltro({ nome: filtroEstado.nome, novoNome: nomeNovo }); } catch {}
    if (r && r.ok) { mostrarAviso('Cópia salva: ' + r.nome + ' — selecione ela no jogo para usar.'); filtroEstado.nome = r.nome; filtroEstado.analise = null; paginaFiltros(); }
    else mostrarAviso((r && r.erro) || 'Não consegui copiar.');
  });
  linhaSel.appendChild(btnCopia);
  const btnRest = document.createElement('button');
  btnRest.type = 'button';
  btnRest.className = 'btn';
  btnRest.textContent = 'Restaurar último backup';
  btnRest.addEventListener('click', async () => {
    let r = null;
    try { r = await window.atlas.restaurarFiltro(filtroEstado.nome); } catch {}
    if (r && r.ok) { mostrarAviso('Filtro restaurado do backup ' + r.backup + '. Recarregue o filtro no jogo.'); filtroEstado.analise = null; paginaFiltros(); }
    else mostrarAviso((r && r.erro) || 'Nenhum backup para restaurar.');
  });
  linhaSel.appendChild(btnRest);
  painel.appendChild(linhaSel);
  painel.appendChild(status);
  if (config.ultimoPatchVisto && config.patchFiltro && config.ultimoPatchVisto !== config.patchFiltro) {
    const avisoPatch = document.createElement('p');
    avisoPatch.className = 'aviso-patch';
    avisoPatch.textContent = 'Saiu patch novo do jogo (' + config.ultimoPatchVisto + ') desde a última vez que você mexeu neste filtro (era o ' + config.patchFiltro + '). Vale revisar as categorias — patch novo costuma mudar o valor dos itens.';
    painel.appendChild(avisoPatch);
  }
  conteudoEl.appendChild(painel);

  status.textContent = 'Analisando o filtro...';
  let analise = filtroEstado.analise;
  if (!analise) {
    try { analise = await window.atlas.analisarFiltro(filtroEstado.nome); } catch {}
    if (!analise || !analise.ok) {
      status.textContent = (analise && analise.erro) || 'Não consegui analisar este filtro.';
      return;
    }
    filtroEstado.analise = analise;
    filtroEstado.versao = analise.versao || null;
  }
  status.textContent = analise.totalBlocos + ' blocos de regras no arquivo. Escolha o que fazer:';
  const hub = document.createElement('div');
  hub.className = 'hub-filtros';
  for (const [id, rotulo, desc] of [
    ['personalizar', 'Personalizar', 'Categorias com ícone, prévia de etiqueta e ajuste para a build'],
    ['rigor', 'Rigor', 'Um slider de 7 níveis, com travas por categoria'],
    ['temas', 'Temas e globais', 'Estilos repetidos e modificações no filtro inteiro'],
    ['simular', 'Simular', 'Cole um item e veja qual regra ele pega'],
    ['exportar', 'Exportar e revisar', 'Teste, salve na pasta do jogo, importe e desfaça alterações']
  ]) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'hub-cartao' + (filtroEstado.aba === id ? ' ativo' : '');
    const forte = document.createElement('strong');
    forte.textContent = rotulo;
    card.appendChild(forte);
    card.appendChild(document.createTextNode(desc));
    card.addEventListener('click', () => { filtroEstado.aba = id; paginaFiltros(); });
    hub.appendChild(card);
  }
  conteudoEl.appendChild(hub);
  if (!iconesMapa) carregarIcones().then(() => { if (secaoAtual === 'filtros') paginaFiltros(); });
  if (filtroEstado.aba === 'personalizar') secaoPersonalizar(conteudoEl);
  else if (filtroEstado.aba === 'rigor') secaoRigor(conteudoEl);
  else if (filtroEstado.aba === 'temas') secaoTemas(conteudoEl);
  else if (filtroEstado.aba === 'simular') secaoSimular(conteudoEl);
  else secaoExportar(conteudoEl);
}

function paginaGuia(titulo, intro, blocos) {
  conteudoEl.innerHTML = '';
  const painel = document.createElement('div');
  painel.className = 'painel';
  const h = document.createElement('h1');
  h.textContent = titulo;
  painel.appendChild(h);
  const p = document.createElement('p');
  p.className = 'texto-fraco';
  p.textContent = intro;
  painel.appendChild(p);
  conteudoEl.appendChild(painel);
  for (const b of blocos) {
    const bloco = document.createElement('div');
    bloco.className = 'cartao guia-bloco';
    const h3 = document.createElement('h3');
    h3.textContent = b.titulo;
    bloco.appendChild(h3);
    for (const par of (b.paragrafos || [])) {
      const pp = document.createElement('p');
      pp.textContent = par;
      bloco.appendChild(pp);
    }
    if (b.itens && b.itens.length) {
      const ul = document.createElement('ul');
      ul.className = 'lista-simples';
      for (const item of b.itens) {
        const li = document.createElement('li');
        li.textContent = item;
        ul.appendChild(li);
      }
      bloco.appendChild(ul);
    }
    conteudoEl.appendChild(bloco);
  }
}

function renderGuia(alvo, titulo, intro, blocos) {
  alvo.innerHTML = '';
  const painel = document.createElement('div');
  painel.className = 'painel';
  const h = document.createElement('h1');
  h.textContent = titulo;
  painel.appendChild(h);
  const p = document.createElement('p');
  p.className = 'texto-fraco';
  p.textContent = intro;
  painel.appendChild(p);
  alvo.appendChild(painel);
  for (const b of blocos) {
    const bloco = document.createElement('div');
    bloco.className = 'cartao guia-bloco';
    const h3 = document.createElement('h3');
    h3.textContent = b.titulo;
    bloco.appendChild(h3);
    for (const par of (b.paragrafos || [])) {
      const pp = document.createElement('p');
      pp.textContent = par;
      bloco.appendChild(pp);
    }
    if (b.itens && b.itens.length) {
      const ul = document.createElement('ul');
      ul.className = 'lista-simples';
      for (const item of b.itens) {
        const li = document.createElement('li');
        li.textContent = item;
        ul.appendChild(li);
      }
      bloco.appendChild(ul);
    }
    alvo.appendChild(bloco);
  }
}

let guiaAba = 'farm';

function paginaGuias() {
  conteudoEl.innerHTML = '';
  const cab = document.createElement('div');
  cab.className = 'painel';
  const h = document.createElement('h1');
  h.textContent = 'Guias';
  cab.appendChild(h);
  const intro = document.createElement('p');
  intro.className = 'texto-fraco';
  intro.textContent = 'Farm, craft, campanha e desempenho num lugar só — escolha a aba.';
  cab.appendChild(intro);
  const abas = document.createElement('div');
  abas.className = 'abas';
  for (const [id, rotulo] of [['farm', 'Dicas de Farm'], ['craft', 'Craft'], ['campanha', 'Guia da Campanha'], ['desempenho', 'Desempenho']]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'aba' + (guiaAba === id ? ' ativo' : '');
    b.textContent = rotulo;
    b.addEventListener('click', () => { guiaAba = id; paginaGuias(); });
    abas.appendChild(b);
  }
  cab.appendChild(abas);
  conteudoEl.appendChild(cab);
  const corpo = document.createElement('div');
  conteudoEl.appendChild(corpo);
  if (guiaAba === 'craft') return paginaCraftPagina(corpo);
  if (guiaAba === 'campanha') return paginaCampanha(corpo);
  if (guiaAba === 'desempenho') return paginaDesempenho(corpo);
  return paginaFarm(corpo);
}

const FARM_MECANICAS = [
  {
    nome: 'Fenda', icone: 'breach tablet',
    desc: 'Uma mão gigante abre a fenda: mate rápido para mantê-la aberta e juntar Fragmentos.',
    como: 'Ao tocar a mão da Fenda, um círculo se expande por tempo limitado — cada monstro morto dentro dele devolve tempo. Os monstros da Fenda derrubam Fragmentos de Fenda e Catalisadores. Com 300 Fragmentos você monta uma Pedra de Fenda e abre o domínio do Xesht, o chefão da mecânica.',
    passos: [
      'Entre no círculo e mate sem parar de se mover: parar é perder tempo de fenda.',
      'Priorize os monstros raros da Fenda — são eles que derrubam Fragmentos e Catalisadores.',
      'Guarde as Pedras de Fenda até a build aguentar o Xesht com folga.',
      'Na árvore da Fenda, comece por chance de fendas extras e mãos especiais.'
    ],
    premios: ['Breachstone', 'Breach Splinter', 'Breach Ring', 'Flesh Catalyst', 'Adaptive Catalyst'],
    dica: 'Build lenta sofre na Fenda: se o círculo fecha toda hora, a prioridade é velocidade de limpeza, não dano bruto.',
    ranks: { moeda: 4, item: 1, xp: 1, chefao: 3 }
  },
  {
    nome: 'Abismo', icone: 'abyss tablet',
    desc: 'Fissuras verdes no chão: siga a rachadura, feche os poços e saqueie o que os mortos-vivos guardam.',
    como: 'A fissura avança pelo mapa e abre poços com ondas de monstros do Abismo. Fechar poços rende Ossos e peças com modificadores profanados; nas Profundezas, os comandantes Amanamu e Ulaman guardam os melhores prêmios, e o Convite de Kulemak abre a luta final da mecânica.',
    passos: [
      'Siga a fissura sem voltar atrás: cada poço fechado fortalece o próximo.',
      'Use os Ossos para profanar peças raras boas: revela um modificador extra, escolhido entre 3.',
      'Guarde o Convite de Kulemak para quando a build estiver fechada — a luta é longa.',
      'Na árvore do Abismo, busque mais fissuras por mapa e chance de Profundezas.'
    ],
    premios: ["Kulemak's Invitation", 'Essence of the Abyss', "Amanamu's Gaze", "Ulaman's Gaze"],
    dica: 'Nem toda fissura vale o desvio: se o mapa já rendeu bem, feche o mapa e abra outro — tempo também é moeda.',
    ranks: { moeda: 3, item: 2, xp: 3, chefao: 1 }
  },
  {
    nome: 'Delírio', icone: 'delirium tablet',
    desc: 'Atravesse o espelho e corra dentro da névoa: quanto mais fundo, mais camadas de recompensa.',
    como: 'O espelho de Delírio cobre o mapa com uma névoa que recua com o tempo. Matar dentro da névoa enche as camadas de recompensa, e as Emoções Líquidas que caem instilam Notáveis em amuletos. Com 300 Fragmentos de Simulacro, abre a arena do Simulacro, a luta de ondas da mecânica.',
    passos: [
      'Corra sempre para longe do espelho — a névoa acaba primeiro perto dele.',
      'Não volte para pegar o espólio no chão: pegue na volta, com a névoa já fechada.',
      'Emoção Líquida boa vale moeda mesmo sem usar: confira o preço antes de instilar.',
      'Na árvore de Delírio, priorize duração da névoa e camadas extras.'
    ],
    premios: ['Simulacrum Splinter', 'Liquid Paranoia', 'Liquid Envy', 'Diluted Liquid Guilt'],
    dica: 'Delírio pune build que para para matar: se você morre na névoa, farme mapas mais baixos e constantes até a build fechar.',
    ranks: { moeda: 5, item: 3, xp: 2, chefao: 4 }
  },
  {
    nome: 'Ritual', icone: 'ritual tablet',
    desc: 'Altares que ressuscitam os mortos do local: mate tudo de novo e gaste o Tributo na loja do altar.',
    como: 'Cada altar guarda os monstros mortos perto dele. Ao ativar, eles voltam fortalecidos; matar de novo gera Tributo, a moeda da loja do Ritual, onde você escolhe o que comprar — inclusive Presságios. A Audiência com o Rei abre a luta contra o Rei nas Brumas, o mesmo da campanha, valendo prêmios de verdade.',
    passos: [
      'Limpe o mapa ANTES de ativar os altares: monstro morto perto do altar entra na conta do Tributo.',
      'Na loja, priorize Presságios e raros bons; adiar (defer) guarda um item caro para o próximo Ritual.',
      'Não gaste todo o Tributo no primeiro altar: os últimos têm a loja melhor.',
      'Na árvore de Ritual, busque mais altares por mapa e desconto na loja.'
    ],
    premios: ['An Audience with the King', 'Omen of Chance', 'Omen of Whittling', 'Omen of Bartering'],
    dica: 'Item adiado reaparece nas próximas lojas de Ritual — adie o caro sem medo, ele não some.',
    ranks: { moeda: 2, item: 5, xp: 4, chefao: 2 }
  },
  {
    nome: 'Expedição', icone: 'expedition tablet',
    desc: 'Escavação com explosivos: você planta a cadeia de cargas, escolhe os restos e fica com o espólio.',
    como: 'Você posiciona explosivos ligando baús, restos de monstros e marcadores de recompensa; a detonação acorda os Rúnicos e abre o caminho. Os artefatos são a moeda dos quatro negociantes: Gwennen aposta em itens, Tujen pechincha, Dannig troca artefatos e Rog cria itens. O Diário de Expedição abre uma escavação gigante, o mapa especial da mecânica.',
    passos: [
      'Planeje a cadeia ANTES de plantar: marcadores de recompensa boa primeiro, restos perigosos por último.',
      'Baú e resto com caveira dourada valem o desvio — passe a cadeia por eles.',
      'Guarde cada artefato para o negociante certo: cada um aceita um tipo.',
      'Na árvore de Expedição, priorize mais explosivos e alcance maior das cargas.'
    ],
    premios: ['Expedition Logbook', 'Exotic Coinage', 'Broken Circle Artifact'],
    dica: 'No começo, Dannig é seu melhor amigo: ele converte o artefato comum no raro que falta para a compra boa.',
    ranks: { moeda: 1, item: 4, xp: 5, chefao: 5 }
  },
  {
    nome: 'Templo de Atziri (Vaal)', icone: 'temple tablet',
    desc: 'Energize faróis, monte o templo sala a sala e colha os Corações de Alma dos Vaal.',
    como: 'Os faróis Vaal geram energia para posicionar salas no Templo de Atziri: cada sala muda a próxima e guarda um tipo de prêmio (moeda, itens, Corações de Alma). A rodada completa do templo é uma rota de farm própria, e Atziri espera no coração dele.',
    passos: [
      'Pegue energia em todo farol que aparecer — sem energia, sem salas novas.',
      'Monte as salas pensando na seguinte: a ordem muda o que cada uma entrega.',
      'Coração de Alma tem uso e preço: confira no trade antes de encaixar qualquer um.',
      'Feche a rodada do templo antes de abrir mapas novos — templo pela metade é prêmio perdido.'
    ],
    premios: ['Temple Tablet', "Atziri's Soul Core of Vitality", "Atziri's Acuity"],
    dica: 'O templo recompensa constância: rodadas curtas e completas rendem mais que uma rodada gigante abandonada.',
    ranks: { moeda: 6, item: 6, xp: 6, chefao: 6 }
  },
  {
    nome: 'Conquistadores de Wraeclast', icone: 'wraeclast besieged',
    desc: 'A mecânica da liga atual: exércitos em guerra por castelos tomam conta dos mapas.',
    como: 'Nos mapas da liga, facções rivais disputam castelos: escolha onde lutar, derrote os comandantes e saqueie os cofres da guerra. Os prêmios giram com a temporada — o que é raro na liga costuma valer bem no trade enquanto ela está quente.',
    passos: [
      'Trate castelo disputado como objetivo do mapa: limpe a área dele antes de seguir.',
      'Item com nome da liga no chão? Confira o preço antes de vender ou desencantar.',
      'Acompanhe as notícias da liga no Início do Atlas: virada de temporada muda o que vale farmar.'
    ],
    premios: ['Wraeclast Besieged'],
    dica: 'Começo de liga é quando tudo da mecânica nova vale mais: farme a liga cedo, venda cedo.',
    ranks: { moeda: 7, item: 7, xp: 7, chefao: 7 }
  }
];
const FARM_OBJETIVOS = [
  ['moeda', 'Moeda'],
  ['item', 'Item específico'],
  ['xp', 'XP / nível'],
  ['chefao', 'Chefão']
];
const FARM_MOTIVOS = {
  moeda: {
    'Expedição': 'Grande Expedição é a recomendação de entrada mais citada no começo da liga: baús de moeda, mesmo sem Tábua no começo.',
    'Ritual': 'Presságios de criação são o prêmio clássico: você escolhe os Presságios na loja do altar e adia o caro.',
    'Abismo': 'Presságios e Ossos vendáveis; com Ulaman, baús de moeda e o raro final das Profundezas.',
    'Fenda': 'Dádivas do Ventre Pródigas viram moeda e Catalisadores na Árvore de Gênese, em volume.'
  },
  item: {
    'Fenda': 'Anel, amuleto ou cinto: você escolhe o tipo na Árvore de Gênese e direciona os modificadores.',
    'Abismo': 'Profanação adiciona um modificador escolhido (1 de 3) numa peça rara que você já tem.',
    'Delírio': 'Emoções Líquidas instilam um Notável no amuleto e criam modificadores em joias.',
    'Expedição': 'Vestígios deixam você escolher a recompensa; Verísio e runas melhoram a peça.'
  },
  xp: {
    'Fenda': 'Horda densa de monstros raros em pouco tempo. Para XP, some Altares e 1 Tábua Irradiada por mapa para subir o nível da área.',
    'Delírio': 'A névoa deixa o mapa inteiro mais denso e recompensador conforme você avança.',
    'Abismo': 'Muitas fissuras = muitos monstros raros por mapa, sem cronômetro te expulsando.'
  },
  chefao: {
    'Abismo': 'Convite de Kulemak cai garantido dos comandantes das Profundezas: chave direta.',
    'Ritual': 'Audiência com o Rei enche com o Tributo que sobra; depois o Rito abre o Bodach.',
    'Fenda': '300 Fragmentos da Fenda viram uma Pedra de Fenda, a Fortaleza dá o Saco do Lorde da Fenda e ele abre o Xesht.'
  }
};
let farmObjetivo = 'moeda';

// Ficha fixa de cada mecanica (0.23.0, camada do mapa de
// comportamento): onde fica, chefao, primeiro passo, como repetir,
// arvore da mecanica e o que confirmar no jogo. Textos proprios.
const FARM_FICHAS = {
  'Fenda': {
    onde: 'A mão da Fenda aparece nos mapas do endgame; a Pedra de Fenda abre o domínio dela.',
    chefao: 'Xesht, o Senhor da Fenda — com uma Pedra de Fenda (300 Fragmentos de Fenda).',
    primeiro: 'Toque a mão num mapa e mate dentro do círculo até o fim: os primeiros Fragmentos financiam o resto.',
    repetir: 'Tábuas da Fenda forçam a mecânica nos mapas; Fragmentos viram Pedra, Pedra vira Xesht.',
    arvore: 'Os pontos vêm dos chefões e objetivos da própria Fenda. Comece por chance de fendas adicionais e mãos especiais; depois, recompensas dos raros da Fenda.',
    confirmar: 'Os 300 Fragmentos por Pedra são o caminho confirmado; taxas de queda variam por patch.'
  },
  'Abismo': {
    onde: 'Fissuras verdes nos mapas; as Profundezas abrem a partir de fissuras raras.',
    chefao: 'Kulemak — o Convite de Kulemak cai dos comandantes das Profundezas (como Ulaman e Amanamu).',
    primeiro: 'Siga uma fissura até o fim e feche todos os poços: os Ossos já servem para profanar peças.',
    repetir: 'Tábuas do Abismo forçam fissuras; Ossos profanam itens vendáveis; Convites financiam a próxima rodada.',
    arvore: 'Pontos dos comandantes das Profundezas. Comece por mais fissuras por mapa e chance de Profundezas; depois, prêmios dos poços.',
    confirmar: 'O Convite vindo dos comandantes é o caminho confirmado para o chefão.'
  },
  'Delírio': {
    onde: 'Espelhos de Delírio nos mapas; a arena do Simulacro abre com Fragmentos de Simulacro.',
    chefao: 'O Simulacro, a arena de ondas — as ondas finais são o teste da build.',
    primeiro: 'Atravesse um espelho e corra para longe dele enchendo camadas: as primeiras Emoções Líquidas já valem moeda.',
    repetir: 'Espelhos + Tábuas de Delírio; Emoções boas vendem ou instilam amuletos; Fragmentos juntam para o Simulacro.',
    arvore: 'Pontos dos espelhos e do próprio Simulacro. Comece por duração da névoa e camadas extras; depois, recompensa por camada.',
    confirmar: 'São 300 Fragmentos de Simulacro para abrir a arena — caminho confirmado.'
  },
  'Ritual': {
    onde: 'Altares (círculos de ossos) nos mapas; a loja do altar abre ao limpar cada um.',
    chefao: 'O Rei nas Brumas — a Audiência com o Rei se compra na loja do Ritual com Tributo.',
    primeiro: 'Limpe o mapa ANTES de ativar o primeiro altar: tudo que morreu perto dele vira Tributo.',
    repetir: 'Tábuas de Ritual forçam altares; Tributo compra Presságios e a Audiência; adiar guarda o item caro para o próximo Ritual.',
    arvore: 'Pontos dos altares e do Rei. Comece por mais altares por mapa e desconto na loja; depois, Presságios mais frequentes.',
    confirmar: 'A Audiência aparece na loja com Tributo acumulado alto — o valor exato varia.'
  },
  'Expedição': {
    onde: 'Sítios de escavação nos mapas; os quatro negociantes (Gwennen, Tujen, Dannig e Rog) ficam no esconderijo.',
    chefao: 'Olroth, a Origem da Queda — via Diários de Expedição.',
    primeiro: 'Num sítio, planeje a cadeia de explosivos ligando baús e restos ANTES de detonar.',
    repetir: 'Diários abrem escavações gigantes; artefatos alimentam os negociantes; cada um aceita um tipo de artefato.',
    arvore: 'A árvore da mecânica tem 24 pontos: chefões da linha de missões rendem os primeiros, e a Aberração rende 6 por abate. Comece por mais explosivos e alcance das cargas.',
    confirmar: 'Os pontos da Aberração são os da temporada de referência; confira no jogo após patches.'
  },
  'Templo de Atziri (Vaal)': {
    onde: 'Faróis Vaal nos mapas geram a energia; o templo se monta na interface do Templo de Atziri.',
    chefao: 'Atziri, no coração do templo.',
    primeiro: 'Energize um farol e posicione a primeira sala: a rodada só paga se for até o fim.',
    repetir: 'Rodadas curtas e completas; Corações de Alma vendem ou encaixam em itens.',
    arvore: 'O templo tem progressão própria (salas e energia), separada da Árvore do Atlas.',
    confirmar: 'A ordem das salas muda os prêmios — teste em rodadas curtas antes de uma rodada gigante.'
  },
  'Conquistadores de Wraeclast': {
    onde: 'Castelos disputados nos mapas da liga atual.',
    chefao: 'Os comandantes das facções em guerra pelos castelos.',
    primeiro: 'Entre num castelo disputado e limpe a área do comandante.',
    repetir: 'Enquanto a liga está quente, os itens dela valem mais: farme e venda cedo.',
    arvore: 'Progressão da própria liga; acompanhe as notícias oficiais na tela Início do Atlas.',
    confirmar: 'Mecânica de temporada: os detalhes mudam a cada patch — confira as notas oficiais.'
  }
};
const FARM_FONTES_EN = { 'Fenda': 'Breach', 'Abismo': 'Abyss', 'Delírio': 'Delirium', 'Ritual': 'Ritual', 'Expedição': 'Expedition', 'Templo de Atziri (Vaal)': 'Temple of Atziri', 'Conquistadores de Wraeclast': 'Conquerors of Wraeclast' };
function blocoFontes(termoEn) {
  const caixa = document.createElement('div');
  caixa.className = 'fontes-bloco';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn';
  btn.textContent = 'Fontes e referências';
  const lista = document.createElement('div');
  lista.className = 'fontes-lista';
  lista.style.display = 'none';
  const links = [
    ['Wiki da comunidade (poe2wiki)', 'https://www.poe2wiki.net/index.php?search=' + encodeURIComponent(termoEn || 'Path of Exile 2')],
    ['Banco de dados (poe2db)', 'https://poe2db.tw/us/'],
    ['Notícias oficiais do jogo', 'https://br.pathofexile.com/news']
  ];
  for (const [rotulo, url] of links) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn';
    b.textContent = rotulo;
    b.addEventListener('click', () => window.atlas.abrirUrl(url));
    lista.appendChild(b);
  }
  btn.addEventListener('click', () => { lista.style.display = lista.style.display === 'none' ? '' : 'none'; });
  caixa.appendChild(btn);
  caixa.appendChild(lista);
  return caixa;
}

function paginaFarm(alvo) {
  alvo = alvo || conteudoEl;
  alvo.innerHTML = '';
  const painel = document.createElement('div');
  painel.className = 'painel';
  const h = document.createElement('h1');
  h.textContent = 'Dicas de Farm';
  painel.appendChild(h);
  const intro = document.createElement('p');
  intro.className = 'texto-fraco';
  intro.textContent = 'Os farms da liga atual explicados do primeiro passo ao chefão. Escolha seu objetivo e as recomendações se reordenam.';
  painel.appendChild(intro);
  const chips = document.createElement('div');
  chips.className = 'chips';
  const rot = document.createElement('span');
  rot.textContent = 'Quero farmar:';
  chips.appendChild(rot);
  for (const [id, rotulo] of FARM_OBJETIVOS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip' + (farmObjetivo === id ? ' ativo' : '');
    b.textContent = rotulo;
    b.addEventListener('click', () => { farmObjetivo = id; paginaFarm(alvo); });
    chips.appendChild(b);
  }
  painel.appendChild(chips);
  const ordenadas = [...FARM_MECANICAS].sort((a, b) => a.ranks[farmObjetivo] - b.ranks[farmObjetivo]);
  const rec = document.createElement('ul');
  rec.className = 'lista-simples';
  for (const m of ordenadas.slice(0, 4)) {
    const motivo = (FARM_MOTIVOS[farmObjetivo] || {})[m.nome];
    if (!motivo) continue;
    const li = document.createElement('li');
    const forte = document.createElement('strong');
    forte.textContent = m.nome;
    li.appendChild(forte);
    li.appendChild(document.createTextNode(' — ' + motivo));
    rec.appendChild(li);
  }
  painel.appendChild(rec);
  alvo.appendChild(painel);
  const grade = document.createElement('div');
  grade.className = 'grade-mecanicas';
  for (const m of ordenadas) {
    const c = document.createElement('div');
    c.className = 'cartao mecanica';
    const cab = document.createElement('div');
    cab.className = 'mecanica-cab';
    const urlMec = (iconesMapa && m.icone) ? (iconesMapa[normIcone(m.icone)] || '') : '';
    if (urlMec) {
      const img = document.createElement('img');
      img.className = 'icone-item mecanica-icone';
      img.src = urlMec;
      img.alt = '';
      img.loading = 'lazy';
      cab.appendChild(img);
    }
    const n = document.createElement('div');
    n.className = 'nome';
    n.textContent = m.nome;
    cab.appendChild(n);
    if (m.ranks[farmObjetivo] <= 3) {
      const selo = document.createElement('span');
      selo.className = 'selo';
      selo.textContent = 'Bom começo para seu objetivo';
      cab.appendChild(selo);
    }
    c.appendChild(cab);
    const d = document.createElement('p');
    d.className = 'texto-fraco';
    d.textContent = m.desc;
    c.appendChild(d);
    const det = document.createElement('details');
    det.className = 'mecanica-detalhe';
    const sum = document.createElement('summary');
    sum.textContent = 'Como farmar · o que cai';
    det.appendChild(sum);
    if (m.como) {
      const pc = document.createElement('p');
      pc.textContent = m.como;
      det.appendChild(pc);
    }
    const ficha = FARM_FICHAS[m.nome];
    if (ficha) {
      const fb = document.createElement('div');
      fb.className = 'ficha-mecanica';
      const linhaF = (rot, txt) => {
        if (!txt) return;
        const p = document.createElement('p');
        const s = document.createElement('strong');
        s.textContent = rot + ': ';
        p.appendChild(s);
        p.appendChild(document.createTextNode(txt));
        fb.appendChild(p);
      };
      linhaF('Onde fica', ficha.onde);
      linhaF('Chefão', ficha.chefao);
      linhaF('Primeiro passo', ficha.primeiro);
      linhaF('Como repetir', ficha.repetir);
      linhaF('Árvore do Atlas: por onde começar', ficha.arvore);
      linhaF('Confirmar no jogo', ficha.confirmar);
      det.appendChild(fb);
    }
    if (m.passos && m.passos.length) {
      const ul = document.createElement('ul');
      ul.className = 'lista-simples';
      for (const passo of m.passos) {
        const li = document.createElement('li');
        li.textContent = passo;
        ul.appendChild(li);
      }
      det.appendChild(ul);
    }
    if (m.premios && m.premios.length) det.appendChild(gradeIconesNomes('Prêmios que valem', m.premios));
    if (m.dica) {
      const pd = document.createElement('p');
      pd.className = 'mecanica-dica';
      pd.textContent = 'Dica: ' + m.dica;
      det.appendChild(pd);
    }
    det.appendChild(blocoFontes(FARM_FONTES_EN[m.nome]));
    c.appendChild(det);
    grade.appendChild(c);
  }
  alvo.appendChild(grade);
  if (!iconesMapa) carregarIcones().then(() => { if (document.contains(alvo)) paginaFarm(alvo); });
  const detF = document.createElement('details');
  detF.className = 'detalhes-bloco';
  const sumF = document.createElement('summary');
  sumF.textContent = 'Passo a passo do farm (guia rápido)';
  detF.appendChild(sumF);
  const blocos = document.createElement('div');
  detF.appendChild(blocos);
  alvo.appendChild(detF);
  renderGuia(blocos, 'Antes de farmar: o Atlas em 1 minuto', 'O passo a passo curto para o endgame render desde o primeiro mapa.', [
    {
      titulo: 'Os 7 passos',
      itens: [
        'Terminou o Ato VI? Vá ao Refúgio Zigurate, fale com Doryani, pegue a primeira Pedra-guia e abra o primeiro mapa no Dispositivo de Mapas.',
        'Complete a primeira Torre Precursora perto do Refúgio: a Fortaleza Precursora surge. Mapas com ícone dentro dela dão pontos da árvore principal do Atlas.',
        'Cada mecânica tem árvore própria, com pontos próprios: mapas perto do centro dela, Livros do Conhecimento da missão e o chefão final. Ponto de uma árvore não vai para outra.',
        'Para forçar uma mecânica num mapa, coloque a Tábua dela no Dispositivo junto da Pedra-guia. Pedra-guia com mais modificadores abre mais espaços de Tábua.',
        'Comece por UMA mecânica: uma árvore com 10 pontos rende mais que cinco árvores com 2.',
        'Atenção: ponto da árvore principal não tem redistribuição — a decisão é a ordem.',
        'A Torre Precursora não guarda mais Tábuas: hoje ela revela uma área do Atlas e dá uma Tábua.'
      ]
    },
    {
      titulo: 'Conteúdo que aparece sozinho no mapa',
      itens: [
        'Essência: monstro raro congelado num cristal. Veja quais essências ele guarda, liberte e mate o monstro fortalecido.',
        'Caixa-forte: baú trancado. Se quiser, aplique moeda nele para melhorar a recompensa e aumentar a dificuldade.',
        'Altar: pilar que fortalece os monstros ao redor. Mate os adoradores e interaja para pegar o benefício temporário.',
        'Exilados Renegados: exilado hostil que joga como personagem, com equipamento de verdade. Limpe o redor antes de lutar.',
        'Espíritos Azmeri: espírito em forma de chama que foge de você. Monstros tocados ficam influenciados; mate os influenciados antes e o hospedeiro por último.',
        'Círculo de Invocação: estrutura de pedra que invoca um chefão de mapa aleatório quando você interage com ela.'
      ]
    },
    {
      titulo: 'Regras de bolso',
      itens: [
        'Nunca venda item de valor sem conferir o preço (o atalho de preço rápido existe para isso).',
        'Sua regra de corte: abaixo de 1 Exalted, desencanta — sem exceção, para não perder tempo.',
        'Chaos é raro para você: guarde para o que realmente muda a build.'
      ]
    }
  ]);
  detF.appendChild(blocoFontes('Atlas passive skill tree'));
}

function paginaCraft(alvo) {
  renderGuia(alvo || conteudoEl, 'Craft básico', 'Como as moedas, essências e runas melhoram uma peça — e quando NÃO gastar. Conteúdo geral do Atlas.', [
    {
      titulo: 'As moedas, uma por uma',
      itens: [
        'Transmutação: item normal vira mágico (1 a 2 modificadores).',
        'Aumento: adiciona 1 modificador num item mágico.',
        'Alquimia: item normal vira raro com 4 modificadores.',
        'Real (Regal): item mágico vira raro, adicionando 1 modificador.',
        'Exaltado: adiciona 1 modificador aleatório num item raro que ainda tem espaço.',
        'Caos: troca 1 modificador aleatório de um item raro por outro.',
        'Anulação: remove 1 modificador aleatório de um item mágico ou raro — risco alto.',
        'Vaal: corrompe o item. Pode melhorar, mudar ou não fazer nada — e corrompido não aceita mais craft. Sem volta.'
      ]
    },
    {
      titulo: 'Essências',
      paragrafos: ['Essência é craft com rumo: ela garante UM modificador específico ao melhorar o item (as menores levam a mágico; as maiores, a raro). É o jeito mais controlado de começar uma peça: escolha a base certa e a essência do modificador que a build precisa (vida, dano, resistência...).']
    },
    {
      titulo: 'Runas e encaixes',
      itens: [
        'Armas e armaduras têm encaixes (sockets): runa encaixada dá bônus fixo (dano, vida, resistências, atributos).',
        'Orbe de Artífice adiciona um encaixe numa arma ou armadura que ainda não tem todos.',
        'Runa é compromisso: confira se a peça vai ficar antes de encaixar a runa boa.'
      ]
    },
    {
      titulo: 'Passo a passo: melhorar uma peça',
      itens: [
        '1. Base certa: a classe e a base que a build pede, com nível de item bom.',
        '2. Qualidade primeiro: pedra de amolar (arma) ou sucata de armeiro (armadura) até 20% — aumenta os valores base da peça.',
        '3. Começo: essência do modificador-chave ou Alquimia para virar raro.',
        '4. Exaltado SÓ se a peça já tiver 2 ou 3 modificadores bons — exaltar peça ruim é jogar moeda fora.',
        '5. Runas nos encaixes para fechar resistências e atributos.',
        '6. Caos e Anulação são loteria: use só em peça que você pode perder.'
      ]
    },
    {
      titulo: 'Antes de gastar, confira',
      paragrafos: ['Craftar é uma aposta; comprar pronto é preço fechado. Antes de gastar moeda numa peça, veja no trade quanto custa uma igual ou melhor já pronta (o preço rápido ajuda). E a regra de ouro: não gaste runa nem moeda rara numa peça que você vai trocar logo em seguida.']
    }
  ]);
}

const CAMPANHA_ATOS = [
  {
    ato: 'Ato 1 — Ogham',
    itens: [
      { t: '+10% Resistência a Frio — Clearfell · Beira da Matilha Podre', ob: true },
      { t: '+2 Pontos de Habilidade Passiva — Campos de Caça · O Sinorvo (Livro de Especialização: use com o botão direito)', ob: true },
      { t: '+30 Espírito — Freythorn · O Rei nas Brumas (use o Crânio Gema-flor que ele deixa cair)', ob: true },
      { t: '+2 Pontos de Habilidade Passiva — Glebas de Ogham · Alaúde de Una (ache o alaúde e devolva-o à Una)', ob: true },
      { t: '+20 Vida máxima — Mansão de Ogham (1º andar) · Candlemass, o Rito Vivo', ob: true },
      { t: 'Desbloqueia a Bancada de Reciclagem — Vilarejo de Ogham · Busca pela Forja (Renly). Uma vez por liga', ob: true },
      { t: 'Gema/espólio — Buraco de Lama · O Devorador (sem recompensa permanente)', ob: false },
      { t: 'Gema/espólio — Grelwood · O Sarça-espectral (só se estiver no caminho ou faltar XP)', ob: false },
      { t: 'Gema/espólio — O Emaranhado Cruel · O Druida Apodrecido (sem recompensa permanente)', ob: false },
      { t: 'Frascos + gema de reforço — Cabana da Bruxa · Explorar a cabana (vale uma passada rápida; não farme)', ob: false }
    ]
  },
  {
    ato: 'Ato 2 — Deserto Vastiri',
    itens: [
      { t: 'Provação das Sekhemas (1º par de ascendência) — Estreito da Traidora · Balbala, a Traidora (pegue a Barya de Balbala e faça a provação: 1 andar, chefão Jaulando)', ob: true },
      { t: '+2 Pontos de Habilidade Passiva — Keth (O Fosso Venenoso) · Kabala, Rainha Constritora', ob: true },
      { t: '+1 espaço de Patuá + escolha de bônus de Patuá — Vale dos Titãs · Votos Antigos / Altar de Relíquias (escolha trocável)', ob: true },
      { t: '+2 Pontos de Habilidade Passiva — Deshar · O Preço da Tradição — Carta de Despedida (pegue a carta na Dekhara Caída e entregue-a a Shambrin)', ob: true },
      { t: '+10% Resistência a Raio — As Torres de Deshar · Irmãs de Garukhan (santuário)', ob: true },
      { t: 'Espólio — Keth · O Nono Tesouro de Keth (sem recompensa permanente)', ob: false }
    ]
  },
  {
    ato: 'Ato 3 — Selvas de Utzaal',
    itens: [
      { t: 'Livro de Especialização — Ignagduk, a Bruxa do Pântano (Pântano Azak): mais pontos de conjunto de armas', ob: true },
      { t: 'Escolha permanente da Poção de Veneno — Criptas de Veneno (Venom Crypts): limiar de atordoamento, limiar de condições elementais ou regeneração de mana. Não dá para trocar', ob: true },
      { t: 'Corações de Alma (Soul Cores) das ruínas: são itens de uso, não recompensa permanente — pegue e use ou guarde conforme a build', ob: false }
    ]
  },
  {
    ato: 'Atos 4 a 6 — A segunda metade',
    itens: [
      { t: 'Mantenha o hábito: desvio de recompensa primeiro, história depois. Confira os ícones especiais no mapa antes de trocar de área', ob: true },
      { t: 'Chefe opcional muito acima do seu nível? Anote a zona e volte 2 ou 3 níveis depois — a recompensa continua lá', ob: false }
    ]
  }
];
let campanhaFiltro = 'tudo';
let campanhaBusca = '';
let campanhaAbertos = null; // atos abertos (0.19.1: blocos recolhiveis)

// ===== Alerta proativo da campanha (0.23.0) =====
// Se ficou recompensa permanente obrigatoria sem marcar, o Atlas
// avisa no canto da tela (clicavel: abre o Guia da Campanha) e, uma
// vez por dia, tambem pela notificacao do Windows. Da para desligar
// e para testar nas Configuracoes.
function pendentesCampanha() {
  const marcados = config.campanhaMarcados || {};
  let n = 0;
  const lista = [];
  CAMPANHA_ATOS.forEach((a, ai) => a.itens.forEach((it, ii) => {
    if (it.ob && !marcados[ai + '-' + ii]) { n++; if (lista.length < 3) lista.push(it.t); }
  }));
  return { n, lista };
}
// Primeiro bloco de ato (1 a 4) com recompensa obrigatoria pendente.
function primeiroBlocoPendente() {
  const marcados = config.campanhaMarcados || {};
  for (let ai = 0; ai < CAMPANHA_ATOS.length; ai++) {
    for (let ii = 0; ii < CAMPANHA_ATOS[ai].itens.length; ii++) {
      // Bloco de ato no mesmo mapa do Client.txt (atos 4 a 6 = bloco 4).
      if (CAMPANHA_ATOS[ai].itens[ii].ob && !marcados[ai + '-' + ii]) return ai < 3 ? ai + 1 : 4;
    }
  }
  return 0;
}
// ===== Primeiro uso guiado (0.26.0): 3 passos numa tela so =====
// Ilustracoes de controle por familia (0.31.0): desenhos proprios do Atlas,
// fieis a silhueta de cada familia, para a pessoa se identificar de olho.
let familiaPad = 'generico';
function detectarFamiliaPad(p) {
  if (!p) return 'generico';
  if (p.mapping && p.mapping !== 'standard') return 'generico';
  const id = String(p.id || '').toLowerCase();
  if (/xbox|xinput|microsoft|045e/.test(id)) return 'xbox';
  if (/playstation|dualshock|dualsense|sony|054c|wireless controller/.test(id)) return 'playstation';
  if (/nintendo|switch|057e|pro controller/.test(id)) return 'nintendo';
  return 'generico';
}
const ILUSTRACOES_CONTROLE = {
  xbox: {
    legenda: 'Familia Xbox — A, B, X, Y · ombros LB/RB · gatilhos LT/RT · clique do analogico esquerdo = L3 (captura de equipamento).',
    svg: `<svg viewBox="0 0 340 210" width="340" height="210" role="img" aria-label="Controle estilo Xbox">
<text x="84" y="12" font-size="11" fill="#cbb26a" text-anchor="middle">LT</text><text x="256" y="12" font-size="11" fill="#cbb26a" text-anchor="middle">RT</text>
<rect x="58" y="16" width="52" height="13" rx="6" fill="#2e3238"/><rect x="230" y="16" width="52" height="13" rx="6" fill="#2e3238"/>
<text x="84" y="26" font-size="9" fill="#d8d8d8" text-anchor="middle">LB</text><text x="256" y="26" font-size="9" fill="#d8d8d8" text-anchor="middle">RB</text>
<path d="M52 62 Q52 30 92 28 L248 28 Q288 30 288 62 L300 138 Q303 168 278 165 Q256 162 242 132 L232 112 L108 112 L98 132 Q84 162 62 165 Q37 168 40 138 Z" fill="#23262b" stroke="#8a6d2f" stroke-width="2"/>
<circle cx="112" cy="70" r="17" fill="#141519" stroke="#3a3e45" stroke-width="2"/><circle cx="112" cy="70" r="8" fill="#2e3238"/>
<circle cx="200" cy="110" r="17" fill="#141519" stroke="#3a3e45" stroke-width="2"/><circle cx="200" cy="110" r="8" fill="#2e3238"/>
<path d="M140 100 h16 v8 h8 v16 h-8 v8 h-16 v-8 h-8 v-16 h8 Z" fill="#3a3e45"/>
<circle cx="170" cy="50" r="9" fill="#d8d8d8"/><text x="170" y="51" font-size="11" font-weight="bold" fill="#3fa34d" text-anchor="middle" dominant-baseline="central">X</text>
<circle cx="246" cy="50" r="11" fill="#d4ac0d"/><text x="246" y="51" font-size="12" font-weight="bold" fill="#141519" text-anchor="middle" dominant-baseline="central">Y</text>
<circle cx="224" cy="72" r="11" fill="#2471a3"/><text x="224" y="73" font-size="12" font-weight="bold" fill="#ffffff" text-anchor="middle" dominant-baseline="central">X</text>
<circle cx="268" cy="72" r="11" fill="#c0392b"/><text x="268" y="73" font-size="12" font-weight="bold" fill="#ffffff" text-anchor="middle" dominant-baseline="central">B</text>
<circle cx="246" cy="94" r="11" fill="#3fa34d"/><text x="246" y="95" font-size="12" font-weight="bold" fill="#ffffff" text-anchor="middle" dominant-baseline="central">A</text>
<text x="112" y="182" font-size="11" fill="#cbb26a" text-anchor="middle">analogico esquerdo (clique = L3)</text>
<text x="246" y="130" font-size="11" fill="#cbb26a" text-anchor="middle">A B X Y</text>
</svg>`
  },
  playstation: {
    legenda: 'Familia PlayStation — triangulo, bolinha, xis, quadrado · ombros L1/R1 · gatilhos L2/R2 · clique do analogico esquerdo = L3 (captura de equipamento).',
    svg: `<svg viewBox="0 0 340 210" width="340" height="210" role="img" aria-label="Controle estilo PlayStation">
<text x="84" y="12" font-size="11" fill="#cbb26a" text-anchor="middle">L2</text><text x="256" y="12" font-size="11" fill="#cbb26a" text-anchor="middle">R2</text>
<rect x="58" y="16" width="52" height="13" rx="6" fill="#c9c9d1"/><rect x="230" y="16" width="52" height="13" rx="6" fill="#c9c9d1"/>
<text x="84" y="26" font-size="9" fill="#333" text-anchor="middle">L1</text><text x="256" y="26" font-size="9" fill="#333" text-anchor="middle">R1</text>
<path d="M50 60 Q50 28 94 26 L246 26 Q290 28 290 60 L306 132 Q312 166 286 168 Q260 170 244 138 L234 116 L106 116 L96 138 Q80 170 54 168 Q28 166 34 132 Z" fill="#e9e9ee" stroke="#9a9aa5" stroke-width="2"/>
<path d="M126 28 L214 28 L202 96 L138 96 Z" fill="#17181c"/>
<rect x="140" y="38" width="60" height="30" rx="4" fill="#23242a" stroke="#4a4a55"/>
<rect x="66" y="56" width="14" height="10" rx="3" fill="#cfcfd6" stroke="#9a9aa5"/><rect x="66" y="84" width="14" height="10" rx="3" fill="#cfcfd6" stroke="#9a9aa5"/><rect x="52" y="70" width="14" height="10" rx="3" fill="#cfcfd6" stroke="#9a9aa5"/><rect x="80" y="70" width="14" height="10" rx="3" fill="#cfcfd6" stroke="#9a9aa5"/>
<circle cx="106" cy="128" r="16" fill="#17181c"/><circle cx="106" cy="128" r="7" fill="#2e2f36"/>
<circle cx="234" cy="128" r="16" fill="#17181c"/><circle cx="234" cy="128" r="7" fill="#2e2f36"/>
<text x="248" y="52" font-size="21" fill="#2e9e5b" text-anchor="middle" dominant-baseline="central">△</text>
<text x="274" y="78" font-size="21" fill="#d43a2f" text-anchor="middle" dominant-baseline="central">○</text>
<text x="248" y="104" font-size="21" fill="#2f6fd0" text-anchor="middle" dominant-baseline="central">✕</text>
<text x="222" y="78" font-size="21" fill="#c05a9e" text-anchor="middle" dominant-baseline="central">□</text>
<circle cx="170" cy="110" r="8" fill="#17181c"/><text x="170" y="111" font-size="7" fill="#ffffff" text-anchor="middle" dominant-baseline="central">PS</text>
<text x="106" y="182" font-size="11" fill="#cbb26a" text-anchor="middle">analogicos simetricos (clique esquerdo = L3)</text>
<text x="248" y="140" font-size="11" fill="#cbb26a" text-anchor="middle">△ ○ ✕ □</text>
</svg>`
  },
  nintendo: {
    legenda: 'Familia Nintendo — A e B trocados em relacao ao Xbox · ombros L/R · gatilhos ZL/ZR · clique do analogico esquerdo = L3 (captura de equipamento).',
    svg: `<svg viewBox="0 0 340 210" width="340" height="210" role="img" aria-label="Controle estilo Nintendo Switch">
<text x="84" y="12" font-size="11" fill="#cbb26a" text-anchor="middle">ZL</text><text x="256" y="12" font-size="11" fill="#cbb26a" text-anchor="middle">ZR</text>
<rect x="58" y="16" width="52" height="13" rx="6" fill="#26262a"/><rect x="230" y="16" width="52" height="13" rx="6" fill="#26262a"/>
<text x="84" y="26" font-size="9" fill="#d8d8d8" text-anchor="middle">L</text><text x="256" y="26" font-size="9" fill="#d8d8d8" text-anchor="middle">R</text>
<path d="M52 62 Q52 30 92 28 L248 28 Q288 30 288 62 L300 138 Q303 168 278 165 Q256 162 242 132 L232 112 L108 112 L98 132 Q84 162 62 165 Q37 168 40 138 Z" fill="#1b1b1e" stroke="#6a6a72" stroke-width="2"/>
<circle cx="108" cy="66" r="17" fill="#101012" stroke="#3d3d44" stroke-width="2"/><circle cx="108" cy="66" r="8" fill="#26262a"/>
<circle cx="202" cy="110" r="17" fill="#101012" stroke="#3d3d44" stroke-width="2"/><circle cx="202" cy="110" r="8" fill="#26262a"/>
<path d="M138 100 h16 v8 h8 v16 h-8 v8 h-16 v-8 h-8 v-16 h8 Z" fill="#33333a"/>
<text x="146" y="52" font-size="13" fill="#d8d8d8" text-anchor="middle">−</text><text x="216" y="52" font-size="13" fill="#d8d8d8" text-anchor="middle">+</text>
<rect x="158" y="44" width="11" height="11" rx="2" fill="#26262a" stroke="#55555e"/>
<circle cx="192" cy="50" r="7" fill="#26262a" stroke="#55555e"/><text x="192" y="51" font-size="9" fill="#d8d8d8" text-anchor="middle" dominant-baseline="central">⌂</text>
<circle cx="244" cy="48" r="11" fill="#26262a" stroke="#55555e"/><text x="244" y="49" font-size="12" font-weight="bold" fill="#ffffff" text-anchor="middle" dominant-baseline="central">X</text>
<circle cx="266" cy="70" r="11" fill="#26262a" stroke="#55555e"/><text x="266" y="71" font-size="12" font-weight="bold" fill="#ffffff" text-anchor="middle" dominant-baseline="central">A</text>
<circle cx="244" cy="92" r="11" fill="#26262a" stroke="#55555e"/><text x="244" y="93" font-size="12" font-weight="bold" fill="#ffffff" text-anchor="middle" dominant-baseline="central">B</text>
<circle cx="222" cy="70" r="11" fill="#26262a" stroke="#55555e"/><text x="222" y="71" font-size="12" font-weight="bold" fill="#ffffff" text-anchor="middle" dominant-baseline="central">Y</text>
<text x="108" y="182" font-size="11" fill="#cbb26a" text-anchor="middle">analogico esquerdo (clique = L3)</text>
<text x="244" y="130" font-size="11" fill="#cbb26a" text-anchor="middle">X A B Y (posicao Nintendo)</text>
</svg>`
  }
};
function atualizarIlustracaoControle() {
  const alvo = document.getElementById('cfg-ilustra-controle');
  if (!alvo) return;
  alvo.innerHTML = '';
  const caixa = document.createElement('div');
  caixa.className = 'cartao';
  caixa.style.textAlign = 'center';
  if (config.modoJogo === 'teclado' || config.modoJogo === 'mouse') {
    const p = document.createElement('p');
    p.className = 'ajuda';
    p.textContent = 'A camada do controle esta desligada neste modo — nenhum desenho de controle em uso.';
    caixa.appendChild(p);
  } else {
    const arte = ILUSTRACOES_CONTROLE[familiaPad];
    if (arte) {
      caixa.innerHTML = arte.svg;
      const leg = document.createElement('p');
      leg.className = 'ajuda';
      leg.textContent = 'Seu controle parece com este? ' + arte.legenda;
      caixa.appendChild(leg);
    } else {
      const p = document.createElement('p');
      p.className = 'ajuda';
      p.textContent = 'Mexa em qualquer botao do controle com o Atlas aberto: ele reconhece a familia (Xbox, PlayStation ou Nintendo) e mostra aqui o desenho do seu controle.';
      caixa.appendChild(p);
    }
  }
  alvo.appendChild(caixa);
}
function mostrarPrimeiroUso() {
  let ouvirPU = null; // A26: referencia do ouvinte de captura, para cancelar ao fechar
  const antigo = document.getElementById('primeiro-uso');
  if (antigo) antigo.remove();
  const fundo = document.createElement('div');
  fundo.id = 'primeiro-uso';
  const caixa = document.createElement('div');
  caixa.className = 'pu-caixa';
  const h = document.createElement('h2');
  h.textContent = 'Bem-vindo ao Atlas do Exilado';
  caixa.appendChild(h);
  const intro = document.createElement('p');
  intro.className = 'texto-fraco';
  intro.textContent = 'Quatro passos rápidos e o Atlas já trabalha para você dentro do jogo. Dá para pular e rever depois em Configurações → Sobre.';
  caixa.appendChild(intro);
  const p1 = document.createElement('h3');
  p1.textContent = '1. Escolha a sua liga';
  caixa.appendChild(p1);
  const selLiga = document.createElement('select');
  selLiga.className = 'campo-texto';
  for (const l of (LIGAS.includes(config.liga) ? LIGAS : [config.liga, ...LIGAS])) {
    const op = document.createElement('option');
    op.value = l; op.textContent = l;
    if (config.liga === l) op.selected = true;
    selLiga.appendChild(op);
  }
  selLiga.addEventListener('change', async () => {
    config.liga = selLiga.value;
    const selTopo = document.getElementById('liga');
    if (selTopo) selTopo.value = selLiga.value;
    await salvarConfig();
  });
  caixa.appendChild(selLiga);
  const pJ = document.createElement('h3');
  pJ.textContent = '2. Como você joga?';
  caixa.appendChild(pJ);
  const txtJ = document.createElement('p');
  txtJ.className = 'texto-fraco';
  txtJ.textContent = 'No Automático, o Atlas percebe o que você usou por último — controle, teclado ou mouse — e ajusta a rolagem das janelinhas, o clique do analógico esquerdo (captura de equipamento) e os textos. Dá para travar num modo só em Configurações → Aparência.';
  caixa.appendChild(txtJ);
  const selModo = document.createElement('select');
  selModo.className = 'campo-texto';
  for (const [v, t] of [['automatico', 'Automático — detecta o último usado'], ['controle', 'Controle'], ['teclado', 'Teclado (WASD)'], ['mouse', 'Só mouse (clique para mover)']]) {
    const op = document.createElement('option');
    op.value = v; op.textContent = t;
    if ((config.modoJogo || 'automatico') === v) op.selected = true;
    selModo.appendChild(op);
  }
  selModo.addEventListener('change', async () => { config.modoJogo = selModo.value; await salvarConfig(); });
  caixa.appendChild(selModo);
  const p2 = document.createElement('h3');
  p2.textContent = '3. Defina a tecla do preço rápido';
  caixa.appendChild(p2);
  const txt2 = document.createElement('p');
  txt2.className = 'texto-fraco';
  txt2.textContent = 'É a tecla (ou a combinação) que você aperta com o mouse sobre um item no jogo para ver o preço dele. Hoje está: ' + ((config.atalhos && config.atalhos.preco) || 'PageDown') + '.';
  caixa.appendChild(txt2);
  const btnTecla = document.createElement('button');
  btnTecla.type = 'button';
  btnTecla.className = 'btn';
  btnTecla.textContent = 'Definir a tecla de preço';
  btnTecla.addEventListener('click', () => {
    btnTecla.textContent = 'Aperte a tecla agora... (Esc cancela)';
    capturaTecla(true);
    if (ouvirPU) { window.removeEventListener('keydown', ouvirPU, true); ouvirPU = null; }
    const ouvir = async (ev) => {
      ouvirPU = null;
      ev.preventDefault();
      ev.stopPropagation();
      if (ev.key === 'Escape') { capturaTecla(false); btnTecla.textContent = 'Definir a tecla de preço'; return; }
      const acc = montarAcelerador(ev);
      if (!acc) { capturaTecla(false); btnTecla.textContent = 'Definir a tecla de preço'; return; }
      // B15: o assistente tambem so anuncia sucesso com o
      // registro CONFIRMADO; sem prova, volta a tecla anterior
      // (revalidada) e explica — nada de 'pronto' sem prova.
      const anteriorPU = (config.atalhos && config.atalhos.preco) || null;
      config.atalhos = { ...(config.atalhos || {}), preco: acc };
      await salvarConfig();
      capturaTecla(false);
      if (await confirmarRegistroAtalho('preco')) {
        txt2.textContent = 'Pronto: a tecla de preço agora é ' + acc + ' e já está valendo. As outras teclas (DPS e equipamento) ficam em Configurações → Atalhos.';
      } else if (anteriorPU && anteriorPU !== acc) {
        config.atalhos = { ...config.atalhos, preco: anteriorPU };
        try { await salvarConfig(); } catch {}
        const voltouPU = await confirmarRegistroAtalho('preco');
        txt2.textContent = voltouPU
          ? 'O Windows não deixou registrar ' + acc + ' (outro programa pode estar usando essa tecla). A tecla de preço continua sendo ' + anteriorPU + '.'
          : 'O Windows não deixou registrar ' + acc + ' — e a tecla anterior também não voltou a valer. Defina a tecla em Configurações → Atalhos.';
      } else {
        txt2.textContent = 'O Windows não deixou registrar ' + acc + ' (outro programa pode estar usando essa tecla). Escolha outra tecla aqui ou em Configurações → Atalhos.';
      }
      btnTecla.textContent = 'Definir outra tecla';
    };
    ouvirPU = ouvir;
    window.addEventListener('keydown', ouvir, { once: true, capture: true });
  });
  caixa.appendChild(btnTecla);
  const p3 = document.createElement('h3');
  p3.textContent = '4. Teste no jogo';
  caixa.appendChild(p3);
  const txt3 = document.createElement('p');
  txt3.className = 'texto-fraco';
  txt3.textContent = 'Abra o jogo, passe o mouse sobre qualquer item e aperte a tecla de preço: a janelinha do Atlas abre com o preço do trade oficial. A tecla de DPS faz o mesmo com o dano da arma, e a de equipamento guarda a peça na aba Meu Equipamento.';
  caixa.appendChild(txt3);
  const linha = document.createElement('div');
  linha.className = 'acoes';
  const fechar = async (concluir) => {
    // A26: fechar o assistente CANCELA a captura pendente — sem
    // isso, a proxima tecla apertada viraria o atalho de preco
    // com o assistente ja fechado, sem ninguem ver.
    if (ouvirPU) { window.removeEventListener('keydown', ouvirPU, true); ouvirPU = null; }
    capturaTecla(false);
    if (concluir) { config.primeiroUsoFeito = true; try { await salvarConfig(); } catch {} }
    fundo.remove();
  };
  const btnOk = document.createElement('button');
  btnOk.type = 'button';
  btnOk.className = 'btn btn-destaque';
  btnOk.textContent = 'Concluir';
  btnOk.addEventListener('click', () => fechar(true));
  linha.appendChild(btnOk);
  const btnPular = document.createElement('button');
  btnPular.type = 'button';
  btnPular.className = 'btn';
  btnPular.textContent = 'Pular por agora';
  btnPular.addEventListener('click', () => fechar(true));
  linha.appendChild(btnPular);
  caixa.appendChild(linha);
  fundo.appendChild(caixa);
  document.body.appendChild(fundo);
}

// ===== Busca universal (0.26.0): Ctrl+K =====
function itensDaPaleta() {
  const itens = [];
  for (const s of SECOES) itens.push({ rotulo: s.nome, tipo: 'Seção', acao: () => irPara(s.id) });
  for (const [id, nome] of [['farm', 'Dicas de Farm'], ['craft', 'Craft (guia)'], ['campanha', 'Guia da Campanha'], ['desempenho', 'Desempenho']]) {
    itens.push({ rotulo: nome, tipo: 'Guias', acao: () => { guiaAba = id; irPara('guias'); } });
  }
  for (const m of FARM_MECANICAS) itens.push({ rotulo: m.nome, tipo: 'Mecânica de farm', acao: () => { guiaAba = 'farm'; irPara('guias'); } });
  for (const ato of CAMPANHA_ATOS) for (const it of ato.itens) itens.push({ rotulo: it.texto, tipo: 'Campanha — ' + ato.titulo, acao: () => { guiaAba = 'campanha'; irPara('guias'); } });
  for (const b of (config.builds || [])) itens.push({ rotulo: b.nome || 'Build sem nome', tipo: 'Build salva', acao: () => irPara('builds') });
  for (const rotulo of ['Regras gerais', 'Itens únicos', 'Moedas e fragmentos', 'Bestas', 'Joalheria', 'Armaduras e escudos', 'Outras armas', 'Joias', 'Gemas', 'Pedras-guia (waystones)', 'Frascos e patuás', 'Outros itens']) {
    itens.push({ rotulo: 'Filtro: ' + rotulo, tipo: 'Filtros', acao: () => { filtroEstado.aba = 'personalizar'; irPara('filtros'); } });
  }
  itens.push({ rotulo: 'Apoiar o Atlas do Exilado', tipo: 'Ação', acao: () => abrirApoiar() });
  itens.push({ rotulo: 'Exportar configurações', tipo: 'Ação', acao: () => irPara('configuracoes') });
  return itens;
}
function abrirPaleta() {
  const antiga = document.getElementById('paleta');
  if (antiga) { antiga.remove(); return; }
  const fundo = document.createElement('div');
  fundo.id = 'paleta';
  const caixa = document.createElement('div');
  caixa.className = 'paleta-caixa';
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'campo-texto';
  input.placeholder = 'Buscar seção, mecânica, recompensa, build...';
  caixa.appendChild(input);
  const lista = document.createElement('div');
  lista.className = 'paleta-lista';
  caixa.appendChild(lista);
  fundo.appendChild(caixa);
  document.body.appendChild(fundo);
  const todos = itensDaPaleta();
  let visiveis = todos.slice(0, 12);
  let sel = 0;
  const desenhar = () => {
    lista.innerHTML = '';
    visiveis.forEach((it, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'paleta-item' + (i === sel ? ' ativo' : '');
      const forte = document.createElement('strong');
      forte.textContent = it.rotulo;
      b.appendChild(forte);
      const tipo = document.createElement('span');
      tipo.className = 'texto-fraco';
      tipo.textContent = it.tipo;
      b.appendChild(tipo);
      b.addEventListener('click', () => { fundo.remove(); it.acao(); });
      lista.appendChild(b);
    });
    if (!visiveis.length) {
      const p = document.createElement('p');
      p.className = 'texto-fraco';
      p.textContent = 'Nada encontrado com esse texto.';
      lista.appendChild(p);
    }
  };
  input.addEventListener('input', () => {
    const q = normIcone(input.value);
    visiveis = q ? todos.filter((it) => normIcone(it.rotulo).includes(q) || normIcone(it.tipo).includes(q)).slice(0, 12) : todos.slice(0, 12);
    sel = 0;
    desenhar();
  });
  input.addEventListener('keydown', (ev) => {
    if (ev.key === 'ArrowDown') { ev.preventDefault(); sel = Math.min(sel + 1, visiveis.length - 1); desenhar(); }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); sel = Math.max(sel - 1, 0); desenhar(); }
    else if (ev.key === 'Enter' && visiveis[sel]) { const acao = visiveis[sel].acao; fundo.remove(); acao(); }
    else if (ev.key === 'Escape') fundo.remove();
  });
  fundo.addEventListener('click', (ev) => { if (ev.target === fundo) fundo.remove(); });
  desenhar();
  input.focus();
}

function mostrarAlertaCampanha(teste) {
  const { n, lista } = pendentesCampanha();
  if (!teste && (!n || config.alertaCampanha === false)) return;
  let el = document.getElementById('alerta-campanha');
  if (!el) {
    el = document.createElement('div');
    el.id = 'alerta-campanha';
    document.body.appendChild(el);
  }
  el.innerHTML = '';
  const forte = document.createElement('strong');
  forte.textContent = 'Recompensa permanente esperando';
  el.appendChild(forte);
  const txt = document.createElement('div');
  txt.textContent = teste && !n
    ? 'É assim que o aviso aparece quando fica recompensa obrigatória da campanha para trás.'
    : 'Faltam ' + n + ' recompensas obrigatórias sem marcar' + (lista.length ? ' — ex.: ' + lista.join('; ') : '') + '. Clique para abrir o Guia da Campanha.';
  el.appendChild(txt);
  const x = document.createElement('button');
  x.type = 'button';
  x.className = 'fechar-alerta';
  x.textContent = '×';
  x.title = 'Fechar por agora';
  x.addEventListener('click', (ev) => { ev.stopPropagation(); el.hidden = true; });
  el.appendChild(x);
  el.onclick = () => { el.hidden = true; irPara('campanha'); };
  el.hidden = false;
}
function verificarAlertaCampanha() {
  const { n } = pendentesCampanha();
  const el = document.getElementById('alerta-campanha');
  if (!n) { if (el) el.hidden = true; return; }
  if (config.alertaCampanha === false) return;
  mostrarAlertaCampanha(false);
  const hoje = new Date().toDateString();
  if (config.ultimoAlertaCampanha !== hoje) {
    config.ultimoAlertaCampanha = hoje;
    salvarConfig();
    try {
      window.atlas.notificar({
        titulo: 'Atlas do Exilado — campanha',
        texto: 'Faltam ' + n + ' recompensas permanentes obrigatórias sem marcar no Guia da Campanha.'
      });
    } catch {}
  }
}

function paginaCampanha(alvo) {
  alvo = alvo || conteudoEl;
  alvo.innerHTML = '';
  const marcados = config.campanhaMarcados || {};
  const painel = document.createElement('div');
  painel.className = 'painel';
  const h = document.createElement('h1');
  h.textContent = 'Guia da Campanha';
  painel.appendChild(h);
  const intro = document.createElement('p');
  intro.className = 'texto-fraco';
  intro.textContent = 'O que é obrigatório pegar em cada ato (recompensa permanente: pontos, Espírito, resistências, desbloqueios) e o que você pode deixar de fora. Marque o que já pegou — as marcações ficam salvas neste PC. Lembrete: quase toda recompensa chega como item no inventário e precisa ser usada com o botão direito; no mapa, o ícone com "+" indica recompensa permanente.';
  painel.appendChild(intro);
  const linha = document.createElement('div');
  linha.className = 'linha-form';
  for (const [id, rotulo] of [['tudo', 'Tudo'], ['obrigatorios', 'Só obrigatórios'], ['opcionais', 'Só opcionais']]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn' + (campanhaFiltro === id ? ' ativo' : '');
    b.textContent = rotulo;
    b.addEventListener('click', () => { campanhaFiltro = id; paginaCampanha(alvo); });
    linha.appendChild(b);
  }
  const busca = document.createElement('input');
  busca.type = 'text';
  busca.className = 'campo-texto';
  busca.placeholder = 'Buscar zona, missão ou recompensa...';
  busca.value = campanhaBusca;
  busca.addEventListener('input', () => { campanhaBusca = busca.value; paginaCampanha(alvo); const el = alvo.querySelector('.campanha-busca'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } });
  busca.classList.add('campanha-busca');
  linha.appendChild(busca);
  let totalOb = 0, feitosOb = 0, total = 0, feitos = 0;
  CAMPANHA_ATOS.forEach((a, ai) => a.itens.forEach((it, ii) => {
    total++;
    if (marcados[ai + '-' + ii]) feitos++;
    if (it.ob) { totalOb++; if (marcados[ai + '-' + ii]) feitosOb++; }
  }));
  const cont = document.createElement('span');
  cont.className = 'texto-fraco';
  cont.textContent = 'Obrigatórios: ' + feitosOb + '/' + totalOb + ' · Total: ' + feitos + '/' + total;
  linha.appendChild(cont);
  const limpar = document.createElement('button');
  limpar.type = 'button';
  limpar.className = 'btn';
  limpar.textContent = 'Limpar marcações';
  limpar.addEventListener('click', async () => { config.campanhaMarcados = {}; await salvarConfig(); paginaCampanha(alvo); });
  linha.appendChild(limpar);
  // 0.43.0 (pedido do Weslley): quem ja concluiu a campanha marca
  // tudo de uma vez — com um clique dele e confirmacao em dois
  // passos. Nada e marcado em silencio: uma recompensa esquecida
  // de verdade nao pode ser apagada sem ele saber.
  const concluir = document.createElement('button');
  concluir.type = 'button';
  concluir.className = 'btn';
  concluir.textContent = 'Já concluí a campanha — marcar tudo como coletado';
  concluir.addEventListener('click', async () => {
    if (concluir.dataset.confirmando !== '1') {
      concluir.dataset.confirmando = '1';
      concluir.textContent = 'Tem certeza? Isso marca TODAS as recompensas como coletadas. Clique de novo para confirmar';
      setTimeout(() => { if (concluir.isConnected) { concluir.dataset.confirmando = ''; concluir.textContent = 'Já concluí a campanha — marcar tudo como coletado'; } }, 5000);
      return;
    }
    const tudo = {};
    CAMPANHA_ATOS.forEach((a, ai) => a.itens.forEach((it, ii) => { tudo[ai + '-' + ii] = true; }));
    config.campanhaMarcados = tudo;
    await salvarConfig();
    paginaCampanha(alvo);
    verificarAlertaCampanha();
    mostrarAviso('Campanha marcada como concluída: todas as recompensas contam como coletadas. Se faltar alguma de verdade, desmarque ela no ato correspondente.');
  });
  linha.appendChild(concluir);
  painel.appendChild(linha);
  alvo.appendChild(painel);
  const termo = campanhaBusca.trim().toLowerCase();
  CAMPANHA_ATOS.forEach((a, ai) => {
    const itens = a.itens.map((it, ii) => ({ it, ii })).filter(({ it }) => {
      if (campanhaFiltro === 'obrigatorios' && !it.ob) return false;
      if (campanhaFiltro === 'opcionais' && it.ob) return false;
      if (termo && !it.t.toLowerCase().includes(termo)) return false;
      return true;
    });
    if (!itens.length) return;
    if (!campanhaAbertos) campanhaAbertos = new Set([0]);
    const bloco = document.createElement('details');
    bloco.className = 'cartao guia-bloco';
    bloco.open = campanhaAbertos.has(ai) || !!termo || campanhaFiltro !== 'tudo';
    bloco.addEventListener('toggle', () => {
      if (bloco.open) {
        campanhaAbertos.add(ai);
        // Sanfona (0.41.0): na navegacao normal (sem busca e sem filtro),
        // abrir um ato fecha os demais — um aberto por vez, sem rolagem infinita.
        if (!termo && campanhaFiltro === 'tudo') {
          for (const outro of alvo.querySelectorAll('details.guia-bloco[open]')) {
            if (outro !== bloco) outro.open = false;
          }
          campanhaAbertos = new Set([ai]);
        }
      } else campanhaAbertos.delete(ai);
    });
    const sum = document.createElement('summary');
    const feitosAto = a.itens.filter((it, ii) => marcados[ai + '-' + ii]).length;
    sum.textContent = a.ato + ' — ' + feitosAto + '/' + a.itens.length + ' pegos';
    bloco.appendChild(sum);
    for (const { it, ii } of itens) {
      const id = ai + '-' + ii;
      const lab = document.createElement('label');
      lab.className = 'check-linha';
      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.checked = !!marcados[id];
      chk.addEventListener('change', async () => {
        config.campanhaMarcados = { ...(config.campanhaMarcados || {}) };
        if (chk.checked) config.campanhaMarcados[id] = true; else delete config.campanhaMarcados[id];
        await salvarConfig();
        paginaCampanha(alvo);
        verificarAlertaCampanha();
      });
      const selo = document.createElement('span');
      selo.className = 'selo ' + (it.ob ? 'selo-ob' : 'selo-op');
      selo.textContent = it.ob ? 'OBRIGATÓRIO' : 'OPCIONAL';
      const txt = document.createElement('span');
      txt.textContent = it.t;
      lab.appendChild(chk);
      lab.appendChild(selo);
      lab.appendChild(txt);
      bloco.appendChild(lab);
    }
    alvo.appendChild(bloco);
  });
}

function paginaVisaoGeral() {
  conteudoEl.innerHTML = '';
  const painel = document.createElement('div');
  painel.className = 'painel';
  const h = document.createElement('h1');
  h.textContent = 'Visão Geral';
  painel.appendChild(h);
  const intro = document.createElement('p');
  intro.className = 'texto-fraco';
  intro.textContent = 'O resumo do seu Atlas agora: o que está configurado e o que você já guardou.';
  painel.appendChild(intro);
  const grade = document.createElement('div');
  grade.className = 'grade';
  const mkCartao = (titulo, linhas) => {
    const c = document.createElement('section');
    c.className = 'painel';
    const h2 = document.createElement('h2');
    h2.textContent = titulo;
    c.appendChild(h2);
    for (const l of linhas) {
      const p = document.createElement('p');
      p.textContent = l;
      c.appendChild(p);
    }
    return c;
  };
  grade.appendChild(mkCartao('Seu Atlas', [
    'Versão: ' + (window.atlas ? window.atlas.versao : '—'),
    'Liga: ' + config.liga,
    'Tema: ' + config.tema + ' · texto ' + config.fonte + '% · painéis ' + config.opacidade + '%'
  ]));
  grade.appendChild(mkCartao('Seus atalhos', ACOES.map((a) => a.nome + ': ' + nomeTecla(a.id))));
  grade.appendChild(mkCartao('Guardado aqui', [
    'Peças em Meu Equipamento: ' + (config.equipamentos || []).length,
    'Builds salvas: ' + (config.builds || []).length,
    'Itens no Baú para precificar: ' + (config.bau || []).length
  ]));
  grade.appendChild(mkCartao('Próximos passos', [
    'Preço rápido e DPS funcionam no jogo pelos atalhos.',
    'Capture suas peças em Meu Equipamento e compare com o mercado.',
    'Precifique o lote do Baú para vender o que vale e desencantar o resto.'
  ]));
  painel.appendChild(grade);
  conteudoEl.appendChild(painel);
}

// ===== Baú: contabilidade de moedas (0.22.0) =====
// Modelo do mapa de comportamento: o Bau e CONTABILIDADE de moedas.
// Catalogo fixo e completo (nomes oficiais EN/PT do catalogo do
// trade, incluindo Orbe Real e as variantes Maior/Perfeito), tabela
// quantidade atual x leitura anterior x variacao, leituras salvas por
// liga com total contado, desfazer leitura, historico manual de
// movimentacoes (personagem/liga) com exportar CSV. A leitura entra
// pela captura das pilhas (caminho provado do Atlas) ou digitando as
// quantidades na tabela. Desde a 0.44.0 a leitura principal e a
// em massa por foto da tela (tecla configuravel, revisao antes de
// salvar — ver painelRevisaoLeituraBau). A precificacao de itens
// com veredito vender/desencantar continua abaixo, como funcao
// separada.
function pilhaDoItem(item) {
  const m = String((item && item.texto) || '').match(/(?:Tamanho da Pilha|Stack Size):\s*(\d+)/);
  return m ? Number(m[1]) : 1;
}
function ehMoeda(item) {
  const r = normIcone((item && item.raridade) || '');
  const c = normIcone((item && item.classe) || '');
  return r === 'moeda' || r === 'currency' || c.includes('moeda') || c.includes('currency');
}
let catalogoMoedas = null;
async function carregarCatalogoMoedas() {
  // B61 (auditoria 2): falha ou lista vazia NAO ficam em cache —
  // cachear o vazio fazia a tela inteira operar sem catalogo e
  // permitia ate confirmar uma revisao vazia. So lista nao-vazia
  // e guardada; sem catalogo, quem precisa dele recusa com aviso.
  if (catalogoMoedas && catalogoMoedas.length) return catalogoMoedas;
  let lido = null;
  try { lido = await window.atlas.lerCatalogoMoedas(); } catch {}
  if (Array.isArray(lido) && lido.length) catalogoMoedas = lido;
  return catalogoMoedas || [];
}
function nomeMoedaCatalogo(en) {
  const c = (catalogoMoedas || []).find((m) => m.en === en);
  return c ? c.pt : en;
}
function mesaDaLiga() {
  if (!config.bauMesas || typeof config.bauMesas !== 'object') config.bauMesas = {};
  if (!config.bauMesas[config.liga]) config.bauMesas[config.liga] = {};
  return config.bauMesas[config.liga];
}
function leiturasDaLiga() {
  return (config.bauLeituras || [])
    .filter((l) => !l.liga || l.liga === config.liga)
    .slice()
    .sort((a, b) => a.quando - b.quando);
}
let bauBusca = '';
let bauOrdem = 'quantidade';
let bauTodasLigas = false;
let bauPainelAberto = '';
let bauEditando = false;
// B60 (auditoria 2): a revisao da leitura em massa e um
// RASCUNHO POR LIGA — ler na liga A, trocar para a liga B e
// confirmar nunca grava os numeros de A na mesa de B. A revisao
// que aparece e sempre a da liga atual, e confirmar aplica na
// mesa da mesma liga em que a leitura foi feita.
let bauRascunhos = {}; // { [liga]: revisao da leitura em massa }
function revisaoAtual() { return bauRascunhos[config.liga] || null; }
function definirRevisao(v) {
  if (v) bauRascunhos[config.liga] = v;
  else delete bauRascunhos[config.liga];
}

// Ingestao de uma captura do Bau (0.43.0): o MESMO caminho que o
// antigo botao em tela usava — moeda vai para a mesa da liga atual,
// item vai para a lista de itens do Bau. Quem chama e o atalho
// global do Bau (processo principal -> 'bau:captura-atalho'), com o
// jogo em foco. Retorna { ok, msg } para o som e o aviso.
async function ingerirCapturaBau(texto) {
  const item = analisarItem(texto);
  if (!item || !item.nome) return { ok: false, msg: 'Nenhum item detectado — passe o mouse sobre a pilha ou o item no jogo e aperte a tecla do Baú de novo.' };
  try { config.bau = await window.atlas.adicionarBau({ nome: item.nome, base: item.base, raridade: item.raridade, classe: item.classe, texto: item.texto }); }
  catch { return { ok: false, msg: 'Não consegui salvar o item do Baú agora — ele não foi guardado.' }; }
  if (ehMoeda(item)) {
    // B62 (auditoria 2): a chave da mesa sai do CATALOGO (nome PT
    // ou EN da moeda capturada), com o dicionario como reserva.
    // Sem correspondencia, NADA e gravado: usar o nome cru criava
    // chaves orfas em portugues que a tabela nunca mostra (29 das
    // 36 moedas do catalogo nao resolviam pelo dicionario).
    const cat = (catalogoMoedas && catalogoMoedas.length) ? catalogoMoedas : await carregarCatalogoMoedas();
    let en = null;
    if (cat.length) {
      const alvo = normTxt(item.nome);
      const achada = cat.find((m) => normTxt(m.pt) === alvo || normTxt(m.en) === alvo);
      if (achada) en = achada.en;
    }
    if (!en) en = traduzirNome(item.nome);
    if (!en) return { ok: false, msg: 'Moeda fora do catálogo do Atlas: ' + item.nome + ' — ela não entrou na tabela (para não criar uma linha que a tabela não mostra).' };
    mesaDaLiga()[en] = pilhaDoItem(item);
    const salvou = await salvarConfig();
    if (!salvou) return { ok: false, msg: 'Não consegui salvar a moeda na tabela agora — ela não foi guardada.' };
    return { ok: true, msg: 'Moeda na tabela: ' + item.nome + ' × ' + pilhaDoItem(item) };
  }
  return { ok: true, msg: 'Item capturado: ' + item.nome };
}

function painelComoLerBau() {
  const painel = document.createElement('div');
  painel.className = 'painel';
  const h = document.createElement('h2');
  h.textContent = 'Como ler o baú';
  painel.appendChild(h);
  const passos = [
    '1. Abra o baú no jogo, na aba de moedas, e deixe o jogo na frente.',
    '2. Aperte ' + nomeTecla('bauLeitura') + ' (a tecla da leitura em massa do Baú, trocável em Configurações → Atalhos): o Atlas fotografa a tela e lê as quantidades de todas as moedas de uma vez. A foto é descartada na hora — só os números são usados, e nada é salvo ainda.',
    '3. Confira a revisão que abre aqui na aba Baú: corrija qualquer quantidade, veja o que a leitura marcou como incerto e preencha as pendências — o que não deu para ler tem campo para você digitar manualmente o que não foi possível ler. Só quando você confirmar é que os números entram na tabela.',
    'Leituras se somam: com a revisão aberta, você pode voltar ao jogo, trocar de aba e apertar a tecla de leitura de novo — os novos números entram na mesma revisão, sem apagar o que a leitura anterior (ou você, digitando) já colocou. Cada leitura atualiza só o que ela leu; o resto da tabela fica como estava, e confirmar grava o acumulado de uma vez.',
    '4. Clique em "Registrar leitura": ela fica salva na hora, com data e hora, separada por liga. Da segunda leitura em diante, a tabela mostra a variação de cada moeda — e a tela Início calcula o seu lucro de hoje, da semana e do mês.',
    'Outros caminhos: a captura pilha por pilha (' + nomeTecla('bau') + ', com o mouse sobre a pilha no jogo) e o "Editar quantidades" continuam valendo.',
    'Errou uma leitura? "Desfazer última leitura" apaga a mais recente.'
  ];
  for (const t of passos) {
    const p = document.createElement('p');
    p.textContent = t;
    painel.appendChild(p);
  }
  return painel;
}

function painelLeiturasSalvas() {
  const painel = document.createElement('div');
  painel.className = 'painel';
  const h = document.createElement('h2');
  h.textContent = 'Leituras salvas — ' + config.liga;
  painel.appendChild(h);
  const leituras = leiturasDaLiga().slice().reverse();
  if (!leituras.length) {
    const p = document.createElement('p');
    p.className = 'texto-fraco';
    p.textContent = 'Nenhuma leitura salva nesta liga ainda.';
    painel.appendChild(p);
    return painel;
  }
  for (const l of leituras) {
    const total = Object.values(l.moedas || {}).reduce((s, v) => s + (Number(v) || 0), 0);
    const p = document.createElement('p');
    p.textContent = new Date(l.quando).toLocaleString('pt-BR') + ' · ' + (l.liga || config.liga) + ' · ' + fmtN(total) + ' itens contados';
    painel.appendChild(p);
  }
  const btnDesf = document.createElement('button');
  btnDesf.type = 'button';
  btnDesf.className = 'btn';
  btnDesf.textContent = 'Desfazer última leitura';
  btnDesf.addEventListener('click', async () => {
    const todas = (config.bauLeituras || []).slice().sort((a, b) => a.quando - b.quando);
    const daLiga = todas.filter((l) => !l.liga || l.liga === config.liga);
    const ultima = daLiga[daLiga.length - 1];
    if (ultima) config.bauLeituras = todas.filter((l) => l !== ultima);
    await salvarConfig();
    paginaBau();
  });
  painel.appendChild(btnDesf);
  return painel;
}

function painelHistoricoBau() {
  const painel = document.createElement('div');
  painel.className = 'painel';
  const h = document.createElement('h2');
  h.textContent = 'Histórico de moedas — ' + config.liga;
  painel.appendChild(h);
  const intro = document.createElement('p');
  intro.className = 'texto-fraco';
  intro.textContent = 'Registro manual de movimentações (comprou, vendeu, gastou), separado das leituras. Serve para você lembrar o que entrou e saiu, com personagem e liga.';
  painel.appendChild(intro);
  const form = document.createElement('div');
  form.className = 'linha-form';
  const selMoeda = document.createElement('select');
  selMoeda.className = 'campo-texto';
  for (const m of (catalogoMoedas || [])) {
    const op = document.createElement('option');
    op.value = m.en;
    op.textContent = m.pt;
    if (m.en === 'Chaos Orb') op.selected = true;
    selMoeda.appendChild(op);
  }
  form.appendChild(selMoeda);
  const inQtd = document.createElement('input');
  inQtd.type = 'number';
  inQtd.min = '1';
  inQtd.value = '1';
  inQtd.className = 'campo-texto';
  inQtd.style.maxWidth = '90px';
  form.appendChild(inQtd);
  const inPers = document.createElement('input');
  inPers.type = 'text';
  inPers.className = 'campo-texto';
  inPers.placeholder = 'Personagem';
  form.appendChild(inPers);
  const btnSalvar = document.createElement('button');
  btnSalvar.type = 'button';
  btnSalvar.className = 'btn';
  btnSalvar.textContent = 'Registrar item';
  btnSalvar.addEventListener('click', async () => {
    const qtd = Math.max(1, Number(inQtd.value) || 1);
    config.bauHistorico = [...(config.bauHistorico || []), {
      moeda: selMoeda.value, quantidade: qtd, quando: Date.now(),
      personagem: inPers.value.trim(), liga: config.liga
    }];
    await salvarConfig();
    mostrarAviso('Movimentação registrada.');
    paginaBau();
  });
  form.appendChild(btnSalvar);
  painel.appendChild(form);
  const termo = bauBusca.trim().toLowerCase();
  const regs = (config.bauHistorico || [])
    .filter((r) => r.liga === config.liga)
    .filter((r) => !termo || (nomeMoedaCatalogo(r.moeda) + ' ' + (r.personagem || '')).toLowerCase().includes(termo))
    .slice()
    .sort((a, b) => b.quando - a.quando);
  if (!regs.length) {
    const p = document.createElement('p');
    p.className = 'texto-fraco';
    p.textContent = 'Nenhuma movimentação registrada nesta liga.';
    painel.appendChild(p);
  } else {
    const tabela = document.createElement('table');
    tabela.className = 'tabela-moedas';
    const thead = document.createElement('thead');
    thead.innerHTML = '<tr><th>Moeda</th><th>Quantidade</th><th>Data / hora</th><th>Personagem</th><th>Liga</th></tr>';
    tabela.appendChild(thead);
    const tbody = document.createElement('tbody');
    for (const r of regs) {
      const tr = document.createElement('tr');
      for (const v of [nomeMoedaCatalogo(r.moeda), fmtN(r.quantidade), new Date(r.quando).toLocaleString('pt-BR'), r.personagem || '—', r.liga || '—']) {
        const td = document.createElement('td');
        td.textContent = v;
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
    tabela.appendChild(tbody);
    painel.appendChild(tabela);
  }
  const btnCsv = document.createElement('button');
  btnCsv.type = 'button';
  btnCsv.className = 'btn';
  btnCsv.textContent = 'Exportar CSV';
  btnCsv.disabled = !(config.bauHistorico || []).some((r) => r.liga === config.liga);
  btnCsv.addEventListener('click', async () => {
    const linhas = (config.bauHistorico || [])
      .filter((r) => r.liga === config.liga)
      .map((r) => ({ moeda: nomeMoedaCatalogo(r.moeda), quantidade: r.quantidade, dataHora: new Date(r.quando).toLocaleString('pt-BR'), personagem: r.personagem || '', liga: r.liga || '' }));
    let r = null;
    try { r = await window.atlas.exportarCsvBau(linhas); } catch {}
    if (r && r.ok) mostrarAviso('Histórico exportado para ' + r.caminho);
    else if (!r || !r.cancelado) mostrarAviso('Não consegui exportar agora.');
  });
  painel.appendChild(btnCsv);
  return painel;
}

// >>> FUNCOES PURAS DA REVISAO DO BAU (0.44.1) — extraidas pelo
// teste tools/teste-bau-0441.cjs; aqui dentro nao usar DOM nem
// estado global, so os argumentos. >>>
// Revisao ACUMULADA (pedido dele no teste ao vivo da 0.44.0, ele
// tem abas de bau especializadas): enquanto houver uma revisao
// aberta, cada nova leitura FUNDE os valores nela — slot coberto
// pela nova leitura substitui o da revisao; slot nao coberto
// mantem o que a revisao ja tinha (de leitura anterior ou
// digitado por ele). Confirmar grava o acumulado na mesa; o que
// nem a revisao acumulada cobriu e continua em branco mantem o
// valor da mesa (nunca zera por ausencia). Zero so entra de slot
// positivamente visto vazio (estado 'vazia', mostrado como 0).
function contarEstadosBau(valores) {
  const c = { lidas: 0, incertas: 0, vazias: 0, pendentes: 0 };
  for (const en of Object.keys(valores || {})) {
    const e = valores[en];
    if (!e) continue;
    if (e.estado === 'lida') c.lidas++;
    else if (e.estado === 'incerta') c.incertas++;
    else if (e.estado === 'vazia') c.vazias++;
    else if (e.estado === 'nao-lida') c.pendentes++;
  }
  return c;
}

// Funde a leitura nova na revisao acumulada (ou cria a revisao,
// quando acumulada e null). Cada entrada ganha 'desta': true se a
// leitura mais recente cobriu o slot com um valor (lida, incerta
// ou vazia); false se o valor vem de leitura anterior/digitacao.
function fundirLeituraBau(acumulada, nova) {
  const valores = {};
  const base = (acumulada && acumulada.valores) || {};
  for (const en of Object.keys(base)) valores[en] = { ...base[en], desta: false };
  for (const en of Object.keys((nova && nova.valores) || {})) {
    const e = nova.valores[en];
    if (!e) continue;
    if (e.estado === 'nao-lida') { if (!valores[en]) valores[en] = { ...e, desta: false }; continue; }
    const atual = valores[en];
    // B59 (auditoria 2): correcao MANUAL dele nunca e sobrescrita
    // por uma leitura nova — nem por 'incerta', nem por 'vazia'.
    // Se a leitura nova diverge do que ele digitou, ela fica
    // registrada em leituraNova e a revisao mostra os dois
    // valores com um botao para ele adotar a leitura, se quiser.
    // Se CONCORDA com o digitado, a entrada assume a procedencia
    // da leitura (o numero passa a ser o lido, nao so o digitado).
    if (atual && atual.estado === 'manual') {
      const visto = e.estado === 'vazia' ? 0 : e.valor;
      if (visto === atual.valor) valores[en] = { ...e, desta: true };
      else valores[en] = { ...atual, desta: false, leituraNova: { valor: visto, estado: e.estado } };
      continue;
    }
    valores[en] = { ...e, desta: true };
  }
  const c = contarEstadosBau(valores);
  return {
    quando: (acumulada && acumulada.quando) || (nova && nova.quando) || Date.now(),
    deteccao: (nova && nova.deteccao) || (acumulada && acumulada.deteccao) || null,
    valores,
    leituras: ((acumulada && acumulada.leituras) || 0) + 1,
    // B58: cada fusao (ou criacao) ganha uma geracao nova — os
    // campos renderizados carregam a geracao e a colheita ignora
    // campo de geracao velha (renderizacao anterior).
    geracao: ((acumulada && acumulada.geracao) || 0) + 1,
    lidas: c.lidas, incertas: c.incertas, vazias: c.vazias, pendentes: c.pendentes
  };
}

// O que ele digitou num campo da revisao vira a nova entrada
// daquele slot: campo em branco = "sem valor para aplicar" (na
// confirmacao, mantem a mesa); numero igual ao da entrada atual
// nao muda nada (preserva a procedencia); numero diferente vira
// entrada 'manual'.
function entradaAposDigitar(entrada, bruto) {
  const t = String(bruto == null ? '' : bruto).trim();
  if (t === '') {
    if (entrada && entrada.estado === 'nao-lida') return entrada;
    return { valor: null, estado: 'nao-lida', notas: [], melhorNota: 0, desta: entrada ? !!entrada.desta : false };
  }
  // B67 (auditoria 2): quantidade so e valida como inteiro
  // decimal nao-negativo. Negativo, fracao ou texto NAO viram
  // zero nem sao truncados: a entrada atual e mantida e quem
  // chamou marca o campo como invalido (a confirmacao recusa
  // enquanto houver campo invalido).
  if (!/^\d+$/.test(t)) return entrada;
  const n = Number(t);
  if (entrada && entrada.estado !== 'nao-lida') {
    const atual = entrada.estado === 'vazia' ? 0 : entrada.valor;
    if (atual === n) return entrada;
  }
  return { valor: n, estado: 'manual', notas: [], melhorNota: 0, desta: entrada ? !!entrada.desta : true };
}

// B67: o texto digitado e uma quantidade aceitavel? (vazio =
// 'sem valor para aplicar', valido; qualquer outra coisa precisa
// ser inteiro decimal nao-negativo).
function digitadoBauValido(bruto) {
  const t = String(bruto == null ? '' : bruto).trim();
  return t === '' || /^\d+$/.test(t);
}

// Aplica na mesa os valores finais da revisao: finais[en] e um
// numero (grava) ou null (mantem o valor que a mesa ja tem).
// Retorna quantas moedas foram aplicadas e quantas mantidas.
function aplicarRevisaoNaMesa(mesa, finais) {
  let aplicadas = 0, mantidas = 0;
  for (const en of Object.keys(finais || {})) {
    const v = finais[en];
    if (v === null || v === undefined) { mantidas++; continue; }
    mesa[en] = v;
    aplicadas++;
  }
  return { aplicadas, mantidas };
}
// <<< FUNCOES PURAS DA REVISAO DO BAU <<<

// Antes de qualquer re-renderizacao da aba Bau com a revisao
// aberta (nova leitura chegando, troca de painel), recolhe o que
// ele digitou nos campos da revisao para dentro do estado — sem
// isso, a digitacao se perderia na re-renderizacao.
function colherDigitadosRevisao() {
  const rev = revisaoAtual();
  if (!rev || rev.erro || !rev.valores) return;
  const inputs = conteudoEl.querySelectorAll('input[data-rev-moeda]');
  if (!inputs.length) return;
  for (const inp of inputs) {
    // B58: campo de uma geracao anterior (renderizacao velha de
    // uma revisao ja fundida/trocada) nao colhe nada — era assim
    // que uma digitacao antiga ressuscitava por cima da leitura
    // nova (o B58: campo 20 -> leitura 32 -> colheita trazia 20).
    if (inp.dataset.revGeracao && Number(inp.dataset.revGeracao) !== (rev.geracao || 0)) continue;
    const en = inp.dataset.revMoeda;
    const atual = rev.valores[en];
    const novaEntrada = entradaAposDigitar(atual, String(inp.value || ''));
    if (novaEntrada !== atual) rev.valores[en] = novaEntrada;
  }
}

// Icone de moeda do Bau e da revisao (0.44.1, diretriz 19): as
// variantes Maior/Perfeita destas familias NAO tem arte propria
// — a pagina delas na poe2wiki mostra o icone da moeda base e os
// dados do jogo (poe2db) apontam para o mesmo arquivo de arte da
// base; o que muda e o nivel, que o jogo marca com algarismo
// romano no canto inferior direito do icone (II = Maior, III =
// Perfeita). O mapa de icones dessas variantes aponta para a URL
// verificada da base (tools/reparar-moedas-0441.cjs) e aqui o
// selo romano entra por cima. As variantes do Joalheiro
// (Jeweller's) TEM arte propria verificada na wiki, por isso nao
// estao nesta lista. O mesmo principio vale para gemas e outros
// itens com nivel (I-XX): asset base + numeral romano do nivel
// no canto inferior direito.
const MOEDAS_SELO_NIVEL = {
  'Greater Orb of Transmutation': 'II', 'Perfect Orb of Transmutation': 'III',
  'Greater Orb of Augmentation': 'II', 'Perfect Orb of Augmentation': 'III',
  'Greater Regal Orb': 'II', 'Perfect Regal Orb': 'III',
  'Greater Exalted Orb': 'II', 'Perfect Exalted Orb': 'III',
  'Greater Chaos Orb': 'II', 'Perfect Chaos Orb': 'III'
};

function iconeMoedaEl(m) {
  const wrap = document.createElement('span');
  wrap.className = 'moeda-icone';
  const url = iconesMapa ? (iconesMapa[normIcone(m.en)] || iconesMapa[normIcone(m.pt)] || '') : '';
  if (url) {
    const img = document.createElement('img');
    img.className = 'icone-item icone-tabela';
    img.src = url;
    img.alt = '';
    img.loading = 'lazy';
    wrap.appendChild(img);
  }
  const selo = MOEDAS_SELO_NIVEL[m.en];
  if (selo) {
    const s = document.createElement('span');
    s.className = 'selo-nivel';
    s.textContent = selo;
    wrap.appendChild(s);
  }
  return wrap;
}

// Revisao da leitura em massa do Bau (0.44.0, diretriz 16): a
// leitura por foto da tela chega do processo principal e NADA
// entra na mesa da liga sem a confirmacao dele aqui. Moeda lida
// com confianca vem preenchida; incerta vem preenchida e marcada
// para conferir; slot vazio vem 0; moeda nao lida vira PENDENCIA
// com o campo vazio para ele digitar manualmente — pendencia
// deixada em branco mantem o valor que ja estava na mesa (nunca
// inventa numero nem zera o que ele tinha).
function painelRevisaoLeituraBau() {
  const painel = document.createElement('div');
  painel.className = 'painel revisao-bau';
  const h = document.createElement('h2');
  h.textContent = 'Revisão da leitura do baú — ' + config.liga;
  painel.appendChild(h);
  const rev0 = revisaoAtual();
  if (rev0 && rev0.erro) {
    const p = document.createElement('p');
    p.textContent = rev0.erro;
    painel.appendChild(p);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn';
    btn.textContent = 'Fechar';
    btn.addEventListener('click', () => { definirRevisao(null); paginaBau(); });
    painel.appendChild(btn);
    return painel;
  }
  const L = rev0;
  const mesaRev = mesaDaLiga();
  const intro = document.createElement('p');
  intro.className = 'texto-fraco';
  intro.textContent = 'Li ' + L.lidas + ' moeda(s) com confiança e ' + L.vazias + ' slot(s) vazio(s) (quantidade 0). '
    + (L.incertas ? L.incertas + ' leitura(s) ficaram incertas — confira as marcadas. ' : '')
    + (L.pendentes ? L.pendentes + ' não consegui ler: digite manualmente o que não foi possível ler, ou deixe em branco para manter o que já está na tabela. ' : '')
    + ((L.leituras || 1) > 1 ? 'Esta revisão soma ' + L.leituras + ' leituras: moeda marcada como "Fora desta leitura" mantém o valor mostrado quando você confirmar; "Vazia nesta leitura (0)" zera porque o slot foi visto vazio. ' : '')
    + 'Nada entra na tabela sem você confirmar.';
  painel.appendChild(intro);
  const tabela = document.createElement('table');
  tabela.className = 'tabela-moedas';
  const thead = document.createElement('thead');
  thead.innerHTML = '<tr><th>Moeda</th><th>Quantidade</th><th>Leitura</th></tr>';
  tabela.appendChild(thead);
  const tbody = document.createElement('tbody');
  for (const m of (catalogoMoedas || [])) {
    const r = (L.valores || {})[m.en] || { estado: 'nao-lida', valor: null };
    const tr = document.createElement('tr');
    if (r.estado === 'incerta') tr.className = 'linha-incerta';
    if (r.estado === 'nao-lida') tr.className = 'linha-pendente';
    const tdN = document.createElement('td');
    tdN.appendChild(iconeMoedaEl(m));
    tdN.appendChild(document.createTextNode(' ' + m.pt));
    tr.appendChild(tdN);
    const tdQ = document.createElement('td');
    const inp = document.createElement('input');
    inp.type = 'number';
    inp.min = '0';
    inp.className = 'campo-texto campo-qtd';
    inp.dataset.revMoeda = m.en;
    inp.dataset.revGeracao = String(L.geracao || 0);
    inp.value = r.estado === 'vazia' ? '0' : (r.valor == null ? '' : String(r.valor));
    if (r.estado === 'nao-lida') inp.placeholder = 'digite';
    // B58/B59/B67: digitar sincroniza o ESTADO na hora (a
    // digitacao vive na revisao, nao so no DOM — sair da secao e
    // voltar nao perde nada), e texto invalido marca o campo sem
    // virar zero (a confirmacao recusa enquanto houver invalido).
    inp.addEventListener('input', () => {
      const rev = revisaoAtual();
      if (!rev || rev.geracao !== (L.geracao || 0) || !rev.valores) return;
      const bruto = String(inp.value || '');
      if (!digitadoBauValido(bruto)) { inp.classList.add('campo-invalido'); return; }
      inp.classList.remove('campo-invalido');
      const atual = rev.valores[m.en];
      const novaEntrada = entradaAposDigitar(atual, bruto);
      if (novaEntrada !== atual) rev.valores[m.en] = novaEntrada;
    });
    tdQ.appendChild(inp);
    tr.appendChild(tdQ);
    const tdE = document.createElement('td');
    const est = document.createElement('span');
    est.className = 'rev-estado';
    est.textContent = r.estado === 'nao-lida'
      ? 'Não lida — digite (em branco, mantém ' + fmtN(Number(mesaRev[m.en]) || 0) + ')'
      : (!r.desta && (L.leituras || 1) > 1)
        ? 'Fora desta leitura — mantém ' + fmtN(r.estado === 'vazia' ? 0 : (r.valor || 0))
        : r.estado === 'lida' ? 'Lida' : r.estado === 'incerta' ? 'Incerta — confira' : r.estado === 'manual' ? 'Digitada por você' : 'Vazia nesta leitura (0)';
    tdE.appendChild(est);
    // B59: a leitura nova divergiu do que ele digitou — mostra os
    // dois e deixa ELE decidir, em vez de sobrescrever em silencio.
    if (r.leituraNova) {
      const div = document.createElement('div');
      div.className = 'rev-divergencia';
      const txt = document.createElement('span');
      txt.textContent = 'A leitura mais recente viu ' + fmtN(r.leituraNova.valor) + ' neste slot.';
      div.appendChild(txt);
      const btnUsar = document.createElement('button');
      btnUsar.type = 'button';
      btnUsar.className = 'btn btn-mini';
      btnUsar.textContent = 'Usar ' + fmtN(r.leituraNova.valor);
      btnUsar.addEventListener('click', () => {
        const rev = revisaoAtual();
        if (!rev || !rev.valores || !rev.valores[m.en]) return;
        const ln = rev.valores[m.en].leituraNova;
        if (!ln) return;
        rev.valores[m.en] = { valor: ln.estado === 'vazia' ? null : ln.valor, estado: ln.estado, notas: [], melhorNota: 0, desta: true };
        paginaBau();
      });
      div.appendChild(btnUsar);
      tdE.appendChild(div);
    }
    tr.appendChild(tdE);
    tbody.appendChild(tr);
  }
  tabela.appendChild(tbody);
  painel.appendChild(tabela);
  const acoes = document.createElement('div');
  acoes.className = 'acoes';
  const btnOk = document.createElement('button');
  btnOk.type = 'button';
  btnOk.className = 'btn';
  btnOk.textContent = 'Confirmar leitura na tabela';
  btnOk.addEventListener('click', async () => {
    // B39 (auditoria 2): confirmar so anuncia sucesso com o
    // salvamento CONFIRMADO pelo processo principal; com falha de
    // disco, a revisao continua aberta e nada e dado como
    // aplicado. O botao trava durante a gravacao — uma
    // confirmacao nunca e processada duas vezes.
    if (btnOk.disabled) return;
    if (!(catalogoMoedas || []).length) { mostrarAviso('O catálogo de moedas não carregou nesta sessão — a leitura não foi aplicada. Feche e abra o Atlas e tente de novo.'); tocarSomApp('erro'); return; }
    const rev = revisaoAtual();
    const finais = {};
    for (const inp of painel.querySelectorAll('input[data-rev-moeda]')) {
      const bruto = String(inp.value || '').trim();
      // B67: campo invalido recusa a confirmacao inteira, nomeando
      // a moeda — nada de converter para zero em silencio.
      if (!digitadoBauValido(bruto)) { mostrarAviso('Quantidade inválida em ' + nomeMoedaCatalogo(inp.dataset.revMoeda) + ': use um número inteiro, zero ou maior. Nada foi aplicado.'); tocarSomApp('erro'); return; }
      finais[inp.dataset.revMoeda] = bruto === '' ? null : Number(bruto);
    }
    btnOk.disabled = true;
    const mesa = mesaDaLiga();
    const { aplicadas, mantidas } = aplicarRevisaoNaMesa(mesa, finais);
    const salvou = await salvarConfig();
    btnOk.disabled = false;
    if (!salvou) { mostrarAviso('Não consegui salvar a leitura no disco — a revisão continua aberta e nada foi dado como aplicado.'); tocarSomApp('erro'); return; }
    if (revisaoAtual() === rev) definirRevisao(null);
    tocarSomApp('ok');
    mostrarAviso('Leitura aplicada na tabela: ' + aplicadas + ' moeda(s) atualizadas' + (mantidas ? ', ' + mantidas + ' mantiveram o valor que já estava' : '') + '. Clique em "Registrar leitura" para salvar no histórico.');
    paginaBau();
  });
  acoes.appendChild(btnOk);
  const btnNao = document.createElement('button');
  btnNao.type = 'button';
  btnNao.className = 'btn';
  btnNao.textContent = 'Descartar leitura';
  btnNao.addEventListener('click', () => { definirRevisao(null); mostrarAviso('Leitura descartada — nada foi alterado na tabela.'); paginaBau(); });
  acoes.appendChild(btnNao);
  painel.appendChild(acoes);
  return painel;
}

// B41/B42 (auditoria 2): colhe os campos de 'Editar quantidades'
// para a mesa da config ATUAL (mesaDaLiga() na hora do clique —
// nunca uma referencia guardada de um render antigo, que uma
// troca de config abandonava e fazia a gravacao sumir em
// silencio). Valida inteiro nao-negativo; com valor invalido,
// devolve o nome da moeda para o chamador recusar SEM perder a
// digitacao. Retorna null quando colheu tudo (ou nao ha edicao).
function colherEdicaoBau(raiz) {
  const inputs = raiz ? raiz.querySelectorAll('input[data-moeda]') : [];
  if (!inputs.length) return null;
  const mesaAtual = mesaDaLiga();
  for (const inp of inputs) {
    const bruto = String(inp.value == null ? '' : inp.value).trim();
    if (bruto === '') continue; // campo vazio na edicao = nao mexe
    const n = Number(bruto);
    if (!Number.isFinite(n) || !Number.isInteger(n) || n < 0) return inp.dataset.moeda;
    mesaAtual[inp.dataset.moeda] = n;
  }
  return null;
}

function paginaBau() {
  // Revisao aberta: recolhe o que ele digitou antes de redesenhar
  // (0.44.1) — a digitacao faz parte do acumulado da revisao.
  colherDigitadosRevisao();
  // Tamanho dos icones das moedas conforme a tela de quem usa
  // (0.44.1, diretriz 20): fator = largura fisica da tela / 1920,
  // com limites saos; em 2560x1440 da ~1,33 e em 1920x1080 da 1.
  const fatorTelaBau = Math.min(1.45, Math.max(0.9, ((window.screen.width || 1920) * (window.devicePixelRatio || 1)) / 1920));
  document.documentElement.style.setProperty('--tam-icone-moeda', (26 * fatorTelaBau).toFixed(1) + 'px');
  conteudoEl.innerHTML = ''; 
  const painel = document.createElement('div');
  painel.className = 'painel';
  const h = document.createElement('h1');
  h.textContent = 'Baú — suas moedas';
  painel.appendChild(h);
  const intro = document.createElement('p');
  intro.className = 'texto-fraco';
  intro.textContent = 'Contabilidade das moedas do baú nesta liga (' + config.liga + '): confira as quantidades, registre a leitura e acompanhe quanto cada moeda variou entre uma leitura e outra. Tudo fica salvo só neste computador.';
  painel.appendChild(intro);
  const linhaBusca = document.createElement('div');
  linhaBusca.className = 'linha-form';
  const busca = document.createElement('input');
  busca.type = 'text';
  busca.className = 'campo-texto bau-busca';
  busca.placeholder = 'Pesquisar moeda pelo nome...';
  busca.value = bauBusca;
  busca.addEventListener('input', () => {
    bauBusca = busca.value;
    paginaBau();
    const el = conteudoEl.querySelector('.bau-busca');
    if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
  });
  linhaBusca.appendChild(busca);
  const selOrdem = document.createElement('select');
  selOrdem.className = 'campo-texto';
  for (const [v, t] of [['quantidade', 'Ordenar: quantidade, maior → menor'], ['az', 'Ordenar: nome A–Z'], ['za', 'Ordenar: nome Z–A']]) {
    const op = document.createElement('option');
    op.value = v; op.textContent = t;
    if (bauOrdem === v) op.selected = true;
    selOrdem.appendChild(op);
  }
  selOrdem.addEventListener('change', () => { bauOrdem = selOrdem.value; paginaBau(); });
  linhaBusca.appendChild(selOrdem);
  painel.appendChild(linhaBusca);
  const barra = document.createElement('div');
  barra.className = 'acoes';
  for (const [id, rotulo] of [['como', 'Como ler o baú'], ['historico', 'Histórico'], ['leituras', 'Leituras salvas']]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn' + (bauPainelAberto === id ? ' ativo' : '');
    b.textContent = rotulo;
    b.addEventListener('click', () => { bauPainelAberto = bauPainelAberto === id ? '' : id; paginaBau(); });
    barra.appendChild(b);
  }
  painel.appendChild(barra);
  conteudoEl.appendChild(painel);
  if (bauPainelAberto === 'como') conteudoEl.appendChild(painelComoLerBau());
  if (bauPainelAberto === 'historico') conteudoEl.appendChild(painelHistoricoBau());
  if (bauPainelAberto === 'leituras') conteudoEl.appendChild(painelLeiturasSalvas());
  if (revisaoAtual()) conteudoEl.appendChild(painelRevisaoLeituraBau());

  // ----- Tabela principal de moedas -----
  const painelTab = document.createElement('div');
  painelTab.className = 'painel';
  const leituras = leiturasDaLiga();
  const ultima = leituras[leituras.length - 1] || null;
  const anterior = leituras[leituras.length - 2] || null;
  const mesa = mesaDaLiga();
  const mesaIgualUltima = !!ultima && (catalogoMoedas || []).every((m) => (Number(mesa[m.en]) || 0) === (Number((ultima.moedas || {})[m.en]) || 0));
  const refAnterior = mesaIgualUltima ? anterior : ultima;
  const acoesTab = document.createElement('div');
  acoesTab.className = 'acoes';
  const btnLer = document.createElement('button');
  btnLer.type = 'button';
  btnLer.className = 'btn';
  btnLer.textContent = 'Registrar leitura agora';
  btnLer.addEventListener('click', async () => {
    // B61: sem catalogo, registrar gravaria uma leitura toda
    // zerada no historico — recusa honesta em vez disso.
    if (!(catalogoMoedas || []).length) { mostrarAviso('O catálogo de moedas não carregou nesta sessão — a leitura não foi registrada.'); return; }
    // B42: com a edicao aberta, PRIMEIRO colhe e salva o que foi
    // digitado — registrar a leitura nunca descarta digitacao.
    if (bauEditando) {
      const invalida = colherEdicaoBau(painelTab);
      if (invalida) { mostrarAviso('Quantidade inválida em ' + nomeMoedaCatalogo(invalida) + ': use um número inteiro, zero ou maior. Nada foi registrado.'); return; }
      const salvouEd = await salvarConfig();
      if (!salvouEd) { mostrarAviso('Não consegui salvar as quantidades — a leitura não foi registrada e sua digitação continua na tela.'); return; }
      bauEditando = false;
    }
    const mesaAtual = mesaDaLiga(); // B41: mesa da config atual
    const moedas = {};
    for (const m of (catalogoMoedas || [])) moedas[m.en] = Number(mesaAtual[m.en]) || 0;
    config.bauLeituras = [...(config.bauLeituras || []), { quando: Date.now(), liga: config.liga, moedas }].slice(-60);
    const salvou = await salvarConfig();
    if (!salvou) { mostrarAviso('Não consegui salvar a leitura agora — ela não entrou no histórico.'); paginaBau(); return; }
    mostrarAviso('Leitura registrada com ' + Object.values(moedas).reduce((s, v) => s + v, 0) + ' itens contados.');
    paginaBau();
  });
  acoesTab.appendChild(btnLer);
  const btnEditar = document.createElement('button');
  btnEditar.type = 'button';
  btnEditar.className = 'btn';
  btnEditar.textContent = bauEditando ? 'Salvar quantidades' : 'Editar quantidades';
  btnEditar.addEventListener('click', async () => {
    if (bauEditando) {
      // B41/B67: colhe para a mesa ATUAL com validacao — valor
      // invalido ou falha de gravacao MANTEM a edicao aberta com
      // a digitacao na tela; nada de sucesso falso.
      const invalida = colherEdicaoBau(painelTab);
      if (invalida) { mostrarAviso('Quantidade inválida em ' + nomeMoedaCatalogo(invalida) + ': use um número inteiro, zero ou maior.'); return; }
      const salvou = await salvarConfig();
      if (!salvou) { mostrarAviso('Não consegui salvar as quantidades agora — a edição continua aberta com o que você digitou.'); return; }
      bauEditando = false;
      mostrarAviso('Quantidades salvas. Registre a leitura para entrar no histórico.');
    } else bauEditando = true;
    paginaBau();
  });
  acoesTab.appendChild(btnEditar);
  if (leituras.length) {
    const btnDesf = document.createElement('button');
    btnDesf.type = 'button';
    btnDesf.className = 'btn';
    btnDesf.textContent = 'Desfazer última leitura';
    btnDesf.addEventListener('click', async () => {
      const todas = (config.bauLeituras || []).slice().sort((a, b) => a.quando - b.quando);
      const daLiga = todas.filter((l) => !l.liga || l.liga === config.liga);
      const ult = daLiga[daLiga.length - 1];
      if (ult) config.bauLeituras = todas.filter((l) => l !== ult);
      await salvarConfig();
      paginaBau();
    });
    acoesTab.appendChild(btnDesf);
  }
  painelTab.appendChild(acoesTab);
  if (!ultima) {
    const p = document.createElement('p');
    p.className = 'texto-fraco';
    p.textContent = 'Ainda não há leitura nesta liga: confira as quantidades abaixo e clique em "Registrar leitura agora" — essa vira a leitura base.';
    painelTab.appendChild(p);
  } else if (!anterior && mesaIgualUltima) {
    const p = document.createElement('p');
    p.className = 'texto-fraco';
    p.textContent = 'Só a leitura base por enquanto: a variação aparece quando você registrar a próxima leitura.';
    painelTab.appendChild(p);
  }
  const termo = bauBusca.trim().toLowerCase();
  let linhas = (catalogoMoedas || []).map((m) => ({
    en: m.en, pt: m.pt,
    qtd: Number(mesa[m.en]) || 0,
    antes: refAnterior ? (Number((refAnterior.moedas || {})[m.en]) || 0) : null
  }));
  if (termo) linhas = linhas.filter((l) => l.pt.toLowerCase().includes(termo) || l.en.toLowerCase().includes(termo));
  if (bauOrdem === 'quantidade') linhas.sort((a, b) => b.qtd - a.qtd || a.pt.localeCompare(b.pt));
  if (bauOrdem === 'az') linhas.sort((a, b) => a.pt.localeCompare(b.pt));
  if (bauOrdem === 'za') linhas.sort((a, b) => b.pt.localeCompare(a.pt));
  const tabela = document.createElement('table');
  tabela.className = 'tabela-moedas';
  const thead = document.createElement('thead');
  thead.innerHTML = '<tr><th>Moeda</th><th>Quantidade atual</th><th>Leitura anterior</th><th>Variação</th></tr>';
  tabela.appendChild(thead);
  const tbody = document.createElement('tbody');
  for (const l of linhas) {
    const tr = document.createElement('tr');
    if (!l.qtd) tr.className = 'linha-zero';
    const tdN = document.createElement('td');
    tdN.appendChild(iconeMoedaEl(l));
    tdN.appendChild(document.createTextNode(' ' + l.pt));
    tr.appendChild(tdN);
    const tdQ = document.createElement('td');
    if (bauEditando) {
      const inp = document.createElement('input');
      inp.type = 'number';
      inp.min = '0';
      inp.value = String(l.qtd);
      inp.dataset.moeda = l.en;
      inp.className = 'campo-texto campo-qtd';
      tdQ.appendChild(inp);
    } else tdQ.textContent = fmtN(l.qtd);
    tr.appendChild(tdQ);
    const tdA = document.createElement('td');
    tdA.textContent = l.antes == null ? '—' : fmtN(l.antes);
    tr.appendChild(tdA);
    const tdV = document.createElement('td');
    if (l.antes == null) tdV.textContent = ultima ? 'base' : '—';
    else {
      const dif = l.qtd - l.antes;
      tdV.textContent = dif === 0 ? '0' : (dif > 0 ? '▲ +' : '▼ ') + fmtN(dif);
      tdV.className = dif > 0 ? 'var-sobe' : (dif < 0 ? 'var-desce' : '');
    }
    tr.appendChild(tdV);
    tbody.appendChild(tr);
  }
  tabela.appendChild(tbody);
  painelTab.appendChild(tabela);
  conteudoEl.appendChild(painelTab);

  // ----- Precificar itens do bau (funcao separada) -----
  const painelItens = document.createElement('div');
  painelItens.className = 'painel';
  const hI = document.createElement('h2');
  hI.textContent = 'Precificar itens do baú — vender ou desencantar';
  painelItens.appendChild(hI);
  const introI = document.createElement('p');
  introI.className = 'texto-fraco';
  introI.textContent = 'Capture itens do baú um por um e precifique sem sair do jogo: com o jogo na frente, passe o mouse sobre o item e aperte ' + nomeTecla('bau') + '. Pela sua regra: o que vale menos de 1 Exalted, desencanta. Se o item capturado for uma pilha de moeda, a quantidade entra na tabela de moedas acima.';
  painelItens.appendChild(introI);
  const totais = document.createElement('p');
  totais.className = 'cmp-titulo';
  // 0.43.0: o botao em tela "Capturar pilha ou item" foi REMOVIDO.
  // Clicar nele trazia o Atlas para a frente, o jogo perdia o foco
  // e o Ctrl+C da captura validada nao alcancava o jogo — o fluxo
  // nao funcionava. A captura do Bau agora e pelo atalho global
  // configuravel (acao "bau", padrao F8 desde a 0.43.1 — Alt+B abria
  // a busca dentro do jogo e a leitura nao acontecia), com o jogo em foco;
  // a ingestao e a mesma de antes (ingerirCapturaBau).
  const dicaCap = document.createElement('p');
  dicaCap.className = 'texto-fraco';
  dicaCap.textContent = 'Para capturar com o jogo aberto: passe o mouse sobre a pilha ou o item no jogo e aperte ' + nomeTecla('bau') + ' (atalho do Baú, trocável em Configurações → Atalhos). A moeda entra na tabela acima; o item aparece na lista abaixo.';
  painelItens.appendChild(dicaCap);
  const labLigas = document.createElement('label');
  labLigas.className = 'check-linha';
  const chkLigas = document.createElement('input');
  chkLigas.type = 'checkbox';
  chkLigas.checked = bauTodasLigas;
  chkLigas.addEventListener('change', () => { bauTodasLigas = chkLigas.checked; paginaBau(); });
  labLigas.appendChild(chkLigas);
  labLigas.appendChild(document.createTextNode(' Mostrar itens de todas as ligas'));
  painelItens.appendChild(labLigas);
  painelItens.appendChild(totais);
  conteudoEl.appendChild(painelItens);
  conteudoEl.appendChild(painelAlertasPreco());
  conteudoEl.appendChild(painelConversor());
  conteudoEl.appendChild(painelHistoricoPrecos());
  const lista = document.createElement('div');
  let itens = (config.bau || []).map((item, i) => ({ item, i }));
  if (!bauTodasLigas) itens = itens.filter(({ item }) => !item.liga || item.liga === config.liga);
  if (termo) itens = itens.filter(({ item }) => [item.nome, item.base, item.classe, item.raridade].join(' ').toLowerCase().includes(termo));
  if (bauOrdem === 'az') itens.sort((a, b) => String(a.item.nome || '').localeCompare(String(b.item.nome || '')));
  if (bauOrdem === 'za') itens.sort((a, b) => String(b.item.nome || '').localeCompare(String(a.item.nome || '')));
  if (!itens.length) {
    const p = document.createElement('p');
    p.className = 'texto-fraco';
    p.textContent = termo ? 'Nenhum item bate com a busca.' : 'Nenhum item capturado ainda.';
    lista.appendChild(p);
  }
  // 0.42.0: uma parcela por item (indice -> mediana). Clicar de novo
  // no MESMO item substitui a parcela anterior; antes cada clique
  // somava de novo e o total inflava como se fossem dois itens.
  // B63 (auditoria 2): a parcela guarda a LIGA da consulta e os
  // totais separam por liga e moeda; uma consulta que FALHA tira
  // a parcela anterior do item (o total nunca fica exibindo um
  // preco que a tela diz nao ter achado); e so a resposta mais
  // recente de cada cartao vale.
  const parcelas = new Map();
  const atualizarTotais = () => {
    const somas = new Map();
    for (const pc of parcelas.values()) {
      const chave = (pc.liga || 'sem liga registrada') + '|' + pc.moeda;
      somas.set(chave, (somas.get(chave) || 0) + pc.valor);
    }
    if (!somas.size) { totais.textContent = ''; return; }
    const partes = [];
    for (const [chave, soma] of somas) {
      const [liga, moeda] = chave.split('|');
      partes.push(fmtN(soma) + ' ' + nomeMoeda(moeda) + ' (' + liga + ')');
    }
    totais.textContent = 'Soma estimada dos itens precificados: ' + partes.join(' · ') + ' (soma das medianas, por liga e moeda, sem converter)';
  };
  itens.forEach(({ item, i }) => {
    const cartao = document.createElement('div');
    cartao.className = 'cartao';
    const nome = document.createElement('div');
    nome.className = 'nome';
    const urlB = iconesMapa ? (iconesMapa[normIcone(item.nome)] || iconesMapa[normIcone(item.base)] || '') : '';
    if (urlB) {
      const imgB = document.createElement('img');
      imgB.className = 'icone-item';
      imgB.src = urlB; imgB.alt = ''; imgB.loading = 'lazy';
      nome.appendChild(imgB);
    }
    nome.appendChild(document.createTextNode(' ' + (item.nome || '(sem nome)')));
    cartao.appendChild(nome);
    const meta = document.createElement('div');
    meta.className = 'meta';
    meta.textContent = [item.raridade, item.classe].filter(Boolean).join(' · ');
    cartao.appendChild(meta);
    const resultado = document.createElement('div');
    resultado.className = 'cmp-resultado';
    const acoes = document.createElement('div');
    acoes.className = 'acoes';
    const btnPreco = document.createElement('button');
    btnPreco.type = 'button';
    btnPreco.className = 'btn';
    btnPreco.textContent = 'Preço rápido';
    let consultaDoCartao = 0; // B63: so a resposta mais recente vale
    btnPreco.addEventListener('click', async () => {
      const minhaConsulta = ++consultaDoCartao;
      resultado.textContent = 'Consultando o trade oficial...';
      const d = analisarItem(item.texto || '');
      if (!d) { resultado.textContent = 'Não consegui ler o texto deste item.'; return; }
      let r = null;
      try {
        r = await window.atlas.precificar({ nome: d.nome, base: d.base, classe: d.classe, raridade: d.raridade, ilvl: d.ilvl || null, modificadores: d.modificadores || [], liga: item.liga || config.liga });
      } catch {}
      if (minhaConsulta !== consultaDoCartao) return; // chegou resposta velha depois de um clique novo
      if (!r || !r.ok) {
        // B63: falhou, a parcela anterior SAI da soma — a tela nao
        // pode dizer 'sem anuncios' e o total continuar contando
        // o preco antigo como se nada tivesse acontecido.
        const tinha = parcelas.delete(i);
        if (tinha) atualizarTotais();
        resultado.textContent = 'Sem anúncios parecidos agora — tente de novo em alguns segundos.' + (tinha ? ' A parcela anterior deste item saiu da soma.' : '');
        return;
      }
      const moeda = r.grupo.moeda;
      parcelas.set(i, { moeda, valor: Number(r.grupo.mediana || 0), liga: item.liga || config.liga, quando: Date.now() });
      atualizarTotais();
      let veredito = '';
      if (moeda === 'exalted') veredito = r.grupo.mediana >= 1 ? ' → VENDER (vale 1 Exalted ou mais)' : ' → DESENCANTAR (abaixo de 1 Exalted, sua regra)';
      resultado.textContent = '≈ ' + fmtN(r.grupo.mediana) + ' ' + nomeMoeda(moeda) + ' (mediana de ' + r.grupo.n + ' anúncios)' + veredito;
    });
    acoes.appendChild(btnPreco);
    const rem = document.createElement('button');
    rem.type = 'button';
    rem.className = 'btn';
    rem.textContent = 'Remover';
    rem.addEventListener('click', async () => {
      try { config.bau = await window.atlas.removerBau(i); }
      catch { mostrarAviso('Não consegui salvar essa mudança agora — ela foi desfeita.'); return; }
      paginaBau();
    });
    acoes.appendChild(rem);
    cartao.appendChild(acoes);
    cartao.appendChild(resultado);
    lista.appendChild(cartao);
  });
  conteudoEl.appendChild(lista);
  if (!iconesMapa) carregarIcones().then(() => { if (secaoAtual === 'bau') paginaBau(); });
  if (!catalogoMoedas) carregarCatalogoMoedas().then(() => { if (secaoAtual === 'bau') paginaBau(); });
}

// ===== Lucro do bau na Inicio (0.22.0, modelo do mapa) =====
// Lucro = o que entrou menos o que saiu entre as leituras salvas,
// NA PROPRIA moeda (sem converter). Com uma leitura so, ela e a base
// e o lucro fica em zero ate a proxima leitura.

// A antiga Visao Geral, absorvida pela Inicio (0.27.0): um resumo
// compacto do que esta configurado e guardado no Atlas.
function painelResumoAtlas() {
  const painel = document.createElement('div');
  painel.className = 'painel';
  const h = document.createElement('h2');
  h.textContent = 'Resumo do seu Atlas';
  painel.appendChild(h);
  const linhas = [
    'Versão ' + (window.atlas ? window.atlas.versao : '—') + ' · Liga: ' + config.liga + ' · Tema: ' + config.tema + ' · texto ' + config.fonte + '%',
    'Peças em Meu Equipamento: ' + (config.equipamentos || []).length + ' · Builds salvas: ' + (config.builds || []).length + ' · Itens no Baú: ' + (config.bau || []).length + ' · Leituras do baú: ' + leiturasDaLiga().length
  ];
  for (const l of linhas) {
    const p = document.createElement('p');
    p.className = 'texto-fraco';
    p.textContent = l;
    painel.appendChild(p);
  }
  return painel;
}

function painelResumoSessao() {
  const painel = document.createElement('div');
  painel.className = 'painel';
  const h = document.createElement('h2');
  h.textContent = 'Resumo da sessão';
  painel.appendChild(h);
  const corpo = document.createElement('p');
  corpo.className = 'texto-fraco';
  corpo.textContent = 'Contando o que você precificou desde que abriu o Atlas...';
  painel.appendChild(corpo);
  const btnZerar = document.createElement('button');
  btnZerar.type = 'button';
  btnZerar.className = 'btn';
  btnZerar.textContent = 'Zerar a sessão';
  btnZerar.addEventListener('click', async () => {
    config.sessaoZeradaEm = Date.now();
    await salvarConfig();
    paginaInicio();
  });
  painel.appendChild(btnZerar);
  (async () => {
    let hist = null;
    try { hist = await window.atlas.historicoPrecos(); } catch {}
    if (!hist || secaoAtual !== 'inicio') return;
    const desde = Math.max(hist.inicioSessao || 0, config.sessaoZeradaEm || 0);
    const entradas = (hist.entradas || []).filter((e) => e.quando >= desde);
    if (!entradas.length) { corpo.textContent = 'Nenhum item precificado nesta sessão ainda. Use a tecla de preço sobre um item no jogo.'; return; }
    // B45/B63: a soma separa por LIGA e moeda — precos de
    // mercados diferentes nunca se misturam num total so.
    // Registro antigo sem liga entra no grupo 'sem liga
    // registrada', identificado.
    const somas = new Map();
    for (const e of entradas) {
      const chave = (e.liga || 'sem liga registrada') + '|' + e.moeda;
      somas.set(chave, (somas.get(chave) || 0) + (Number(e.mediana) || 0));
    }
    const partes = [...somas.entries()].map(([chave, v]) => {
      const [liga, m] = chave.split('|');
      return '≈ ' + fmtN(Math.round(v * 10) / 10) + ' ' + nomeMoeda(m) + ' (' + liga + ')';
    });
    corpo.textContent = 'Nesta sessão você precificou ' + entradas.length + (entradas.length === 1 ? ' item' : ' itens') + ', somando ' + partes.join(' · ') + ' (soma das medianas, separada por liga, sem converter entre moedas).';
  })();
  return painel;
}

function painelLucro() {
  const painel = document.createElement('div');
  painel.className = 'painel';
  const h = document.createElement('h2');
  h.textContent = 'Lucro do baú (entrou − saiu entre leituras, na própria moeda)';
  painel.appendChild(h);
  const leituras = leiturasDaLiga();
  if (!leituras.length) {
    const p = document.createElement('p');
    p.className = 'texto-fraco';
    p.textContent = 'Nenhuma leitura do baú nesta liga ainda. Abra a aba Baú, confira as quantidades das moedas e clique em "Registrar leitura agora".';
    painel.appendChild(p);
    return painel;
  }
  const ultima = leituras[leituras.length - 1];
  const base = leituras[0];
  const deltaJanela = (en, inicioMs) => {
    let ref = base;
    for (const l of leituras) if (l.quando <= inicioMs) ref = l;
    return (Number((ultima.moedas || {})[en]) || 0) - (Number((ref.moedas || {})[en]) || 0);
  };
  const agora = new Date();
  const inicioHoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()).getTime();
  const grade = document.createElement('div');
  grade.className = 'grade lucro-grade';
  for (const en of ['Exalted Orb', 'Chaos Orb', 'Divine Orb']) {
    const c = document.createElement('section');
    c.className = 'painel lucro-cartao';
    const h3 = document.createElement('h3');
    const url = iconesMapa ? (iconesMapa[normIcone(en)] || '') : '';
    if (url) {
      const img = document.createElement('img');
      img.className = 'icone-item icone-tabela';
      img.src = url; img.alt = ''; img.loading = 'lazy';
      h3.appendChild(img);
    }
    h3.appendChild(document.createTextNode(' ' + nomeMoedaCatalogo(en)));
    c.appendChild(h3);
    const total = document.createElement('p');
    total.className = 'lucro-total';
    total.textContent = 'Total no baú: ' + fmtN(Number((ultima.moedas || {})[en]) || 0);
    c.appendChild(total);
    const fmtDelta = (rotulo, v) => {
      const p = document.createElement('p');
      p.textContent = rotulo + ': ' + (v > 0 ? '+' : '') + fmtN(v);
      if (v > 0) p.className = 'var-sobe';
      if (v < 0) p.className = 'var-desce';
      c.appendChild(p);
    };
    fmtDelta('Hoje', deltaJanela(en, inicioHoje));
    fmtDelta('Esta semana', deltaJanela(en, Date.now() - 7 * 86400000));
    fmtDelta('Este mês', deltaJanela(en, Date.now() - 30 * 86400000));
    grade.appendChild(c);
  }
  painel.appendChild(grade);
  if (leituras.length === 1) {
    const p = document.createElement('p');
    p.className = 'texto-fraco';
    p.textContent = 'Só a leitura base por enquanto: o lucro fica em zero até a próxima leitura gerar a primeira variação.';
    painel.appendChild(p);
  }
  const acoes = document.createElement('div');
  acoes.className = 'acoes';
  const btnRel = document.createElement('button');
  btnRel.type = 'button';
  btnRel.className = 'btn';
  btnRel.textContent = 'Relatório detalhado';
  btnRel.addEventListener('click', () => irPara('bau'));
  acoes.appendChild(btnRel);
  const btnCartao = document.createElement('button');
  btnCartao.type = 'button';
  btnCartao.className = 'btn';
  btnCartao.textContent = 'Copiar cartão de lucro';
  btnCartao.disabled = leituras.length < 2;
  btnCartao.title = leituras.length < 2 ? 'Leia o baú algumas vezes para gerar o cartão' : 'Copia um resumo do lucro para colar onde quiser';
  btnCartao.addEventListener('click', async () => {
    const linhasTxt = ['Lucro do baú — Atlas do Exilado · ' + config.liga];
    for (const en of ['Exalted Orb', 'Chaos Orb', 'Divine Orb']) {
      linhasTxt.push(nomeMoedaCatalogo(en) + ': total ' + fmtN(Number((ultima.moedas || {})[en]) || 0)
        + ' · hoje ' + (deltaJanela(en, inicioHoje) >= 0 ? '+' : '') + fmtN(deltaJanela(en, inicioHoje))
        + ' · semana ' + (deltaJanela(en, Date.now() - 7 * 86400000) >= 0 ? '+' : '') + fmtN(deltaJanela(en, Date.now() - 7 * 86400000))
        + ' · mês ' + (deltaJanela(en, Date.now() - 30 * 86400000) >= 0 ? '+' : '') + fmtN(deltaJanela(en, Date.now() - 30 * 86400000)));
    }
    linhasTxt.push('Última leitura: ' + new Date(ultima.quando).toLocaleString('pt-BR'));
    try { await navigator.clipboard.writeText(linhasTxt.join('\n')); mostrarAviso('Cartão de lucro copiado — é só colar onde quiser.'); }
    catch { mostrarAviso('Não consegui copiar agora.'); }
  });
  acoes.appendChild(btnCartao);
  painel.appendChild(acoes);
  const rodape = document.createElement('p');
  rodape.className = 'texto-fraco';
  rodape.textContent = 'Última leitura em ' + config.liga + ': ' + new Date(ultima.quando).toLocaleString('pt-BR');
  painel.appendChild(rodape);
  return painel;
}

// ===== Alertas de preco, conversor e historico (0.26.0) =====
async function verificarAlertasPreco() {
  const alertas = config.alertas || [];
  if (!alertas.length) return;
  for (const a of alertas) {
    let r = null;
    try {
      r = await window.atlas.precificar({ nome: a.nome, base: a.nome, raridade: 'Moeda', classe: 'Moedas Empilháveis', modificadores: [], liga: config.liga });
    } catch {}
    if (!r || !r.ok) continue;
    let mediana = null;
    if (r.grupo && r.grupo.moeda === a.moedaRef) mediana = r.grupo.mediana;
    else if (Array.isArray(r.grupos)) { const g = r.grupos.find((x) => x.moeda === a.moedaRef); if (g) mediana = g.mediana; }
    if (mediana == null) continue;
    const bateu = a.condicao === 'acima' ? mediana >= a.valor : mediana <= a.valor;
    if (bateu && Date.now() - (a.ultimoAviso || 0) > 6 * 3600000) {
      a.ultimoAviso = Date.now();
      const msg = 'Alerta de preço: ' + a.nome + ' está em ≈ ' + fmtN(mediana) + ' ' + nomeMoeda(a.moedaRef) + ' (' + (a.condicao === 'acima' ? 'acima de ' : 'abaixo de ') + fmtN(a.valor) + ').';
      mostrarAviso(msg);
      tocarSomApp('alerta');
      try { await window.atlas.notificar({ titulo: 'Atlas do Exilado — alerta de preço', texto: msg }); } catch {}
    }
  }
  try { await salvarConfig(); } catch {}
}

function painelAlertasPreco() {
  const painel = document.createElement('div');
  painel.className = 'painel';
  const h = document.createElement('h2');
  h.textContent = 'Alertas de preço';
  painel.appendChild(h);
  const intro = document.createElement('p');
  intro.className = 'texto-fraco';
  intro.textContent = 'Marque uma moeda e um valor: enquanto o Atlas estiver aberto, ele confere o preço no trade oficial (pela mesma fila do preço rápido) e avisa quando a mediana cruzar o valor. Aviso no máximo uma vez a cada 6 horas por alerta.';
  painel.appendChild(intro);
  const alertas = config.alertas || [];
  for (let i = 0; i < alertas.length; i++) {
    const a = alertas[i];
    const linha = document.createElement('div');
    linha.className = 'rigor-linha';
    const sp = document.createElement('span');
    sp.textContent = a.nome + ' — avisar quando ficar ' + (a.condicao === 'acima' ? 'acima de ' : 'abaixo de ') + fmtN(a.valor) + ' ' + nomeMoeda(a.moedaRef);
    linha.appendChild(sp);
    const btnX = document.createElement('button');
    btnX.type = 'button';
    btnX.className = 'btn';
    btnX.textContent = 'Remover';
    btnX.addEventListener('click', async () => { config.alertas.splice(i, 1); await salvarConfig(); paginaBau(); });
    linha.appendChild(btnX);
    painel.appendChild(linha);
  }
  const form = document.createElement('div');
  form.className = 'linha-form';
  const selMoeda = document.createElement('select');
  selMoeda.className = 'campo-texto';
  const listaAlerta = (typeof catalogoMoedas !== 'undefined' && catalogoMoedas && catalogoMoedas.length) ? catalogoMoedas : [
    { en: 'Divine Orb', pt: 'Orbe Divino' }, { en: 'Exalted Orb', pt: 'Orbe Exaltado' }, { en: 'Chaos Orb', pt: 'Orbe do Caos' }, { en: 'Regal Orb', pt: 'Orbe Real' }, { en: 'Orb of Alchemy', pt: 'Orbe de Alquimia' }
  ];
  for (const m of listaAlerta) {
    const op = document.createElement('option');
    op.value = m.en; op.textContent = m.pt;
    if (m.en === 'Divine Orb') op.selected = true;
    selMoeda.appendChild(op);
  }
  form.appendChild(selMoeda);
  const selCond = document.createElement('select');
  selCond.className = 'campo-texto';
  for (const [v, t] of [['acima', 'ficar acima de'], ['abaixo', 'ficar abaixo de']]) {
    const op = document.createElement('option'); op.value = v; op.textContent = t; selCond.appendChild(op);
  }
  form.appendChild(selCond);
  const inValor = document.createElement('input');
  inValor.type = 'number';
  inValor.className = 'campo-texto';
  inValor.placeholder = 'Valor';
  inValor.style.maxWidth = '110px';
  form.appendChild(inValor);
  const selRef = document.createElement('select');
  selRef.className = 'campo-texto';
  for (const [v, t] of [['exalted', 'Exalted'], ['chaos', 'Chaos'], ['divine', 'Divine']]) {
    const op = document.createElement('option'); op.value = v; op.textContent = t; selRef.appendChild(op);
  }
  form.appendChild(selRef);
  const btnAdd = document.createElement('button');
  btnAdd.type = 'button';
  btnAdd.className = 'btn';
  btnAdd.textContent = 'Criar alerta';
  btnAdd.addEventListener('click', async () => {
    const valor = Number(inValor.value);
    if (!valor || valor <= 0) { mostrarAviso('Digite um valor válido para o alerta.'); return; }
    config.alertas = config.alertas || [];
    config.alertas.push({ nome: selMoeda.value, condicao: selCond.value, valor, moedaRef: selRef.value, ultimoAviso: 0 });
    await salvarConfig();
    mostrarAviso('Alerta criado. Use "Verificar agora" ou deixe o Atlas aberto.');
    paginaBau();
  });
  form.appendChild(btnAdd);
  const btnVer = document.createElement('button');
  btnVer.type = 'button';
  btnVer.className = 'btn';
  btnVer.textContent = 'Verificar agora';
  btnVer.addEventListener('click', async () => { btnVer.disabled = true; await verificarAlertasPreco(); btnVer.disabled = false; mostrarAviso('Alertas verificados.'); });
  form.appendChild(btnVer);
  painel.appendChild(form);
  return painel;
}

function painelConversor() {
  const painel = document.createElement('div');
  painel.className = 'painel';
  const h = document.createElement('h2');
  h.textContent = 'Conversor de moedas (preço do trade de hoje)';
  painel.appendChild(h);
  const form = document.createElement('div');
  form.className = 'linha-form';
  const inQtd = document.createElement('input');
  inQtd.type = 'number';
  inQtd.className = 'campo-texto';
  inQtd.value = '1';
  inQtd.style.maxWidth = '90px';
  form.appendChild(inQtd);
  const mkSelMoeda = (padrao) => {
    const sel = document.createElement('select');
    sel.className = 'campo-texto';
    for (const [en, pt] of [['Divine Orb', 'Orbe Divino'], ['Exalted Orb', 'Orbe Exaltado'], ['Chaos Orb', 'Orbe do Caos'], ['Regal Orb', 'Orbe Real'], ['Orb of Alchemy', 'Orbe de Alquimia']]) {
      const op = document.createElement('option'); op.value = en; op.textContent = pt;
      if (en === padrao) op.selected = true;
      sel.appendChild(op);
    }
    return sel;
  };
  const selDe = mkSelMoeda('Divine Orb');
  const selPara = mkSelMoeda('Exalted Orb');
  form.appendChild(selDe);
  form.appendChild(document.createTextNode(' vale quanto em '));
  form.appendChild(selPara);
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn';
  btn.textContent = 'Converter';
  form.appendChild(btn);
  painel.appendChild(form);
  const res = document.createElement('p');
  res.className = 'texto-fraco';
  res.textContent = 'A conversão usa a mediana dos anúncios do trade oficial, sem taxa: é o preço de referência, não uma promessa de troca.';
  painel.appendChild(res);
  const MOEDA_DE_EN = { 'Divine Orb': 'divine', 'Exalted Orb': 'exalted', 'Chaos Orb': 'chaos', 'Regal Orb': 'regal', 'Orb of Alchemy': 'alchemy' };
  btn.addEventListener('click', async () => {
    // A27: par, quantidade e liga ficam PRESOS no clique e os
    // campos travam durante a consulta — a resposta nunca rotula
    // um par com o nome de outro.
    const deNome = selDe.value;
    const paraNome = selPara.value;
    const deRotulo = selDe.options[selDe.selectedIndex].text;
    const paraRotulo = selPara.options[selPara.selectedIndex].text;
    const ligaConv = config.liga;
    const qtd = Number(inQtd.value) || 0;
    if (qtd <= 0) { res.textContent = 'Digite uma quantidade maior que zero.'; return; }
    if (deNome === paraNome) { res.textContent = 'É a mesma moeda: ' + fmtN(qtd) + ' = ' + fmtN(qtd) + '.'; return; }
    btn.disabled = true;
    selDe.disabled = true;
    selPara.disabled = true;
    inQtd.disabled = true;
    res.textContent = 'Consultando o trade...';
    const alvo = MOEDA_DE_EN[paraNome];
    let taxa = null;
    try {
      const r1 = await window.atlas.precificar({ nome: deNome, base: deNome, raridade: 'Moeda', classe: 'Moedas Empilháveis', modificadores: [], liga: ligaConv });
      if (r1 && r1.ok) {
        if (r1.grupo && r1.grupo.moeda === alvo) taxa = r1.grupo.mediana;
        else if (Array.isArray(r1.grupos)) { const g = r1.grupos.find((x) => x.moeda === alvo); if (g) taxa = g.mediana; }
      }
      if (taxa == null) {
        const r2 = await window.atlas.precificar({ nome: paraNome, base: paraNome, raridade: 'Moeda', classe: 'Moedas Empilháveis', modificadores: [], liga: ligaConv });
        const alvoInv = MOEDA_DE_EN[deNome];
        if (r2 && r2.ok) {
          let inv = null;
          if (r2.grupo && r2.grupo.moeda === alvoInv) inv = r2.grupo.mediana;
          else if (Array.isArray(r2.grupos)) { const g = r2.grupos.find((x) => x.moeda === alvoInv); if (g) inv = g.mediana; }
          if (inv) taxa = 1 / inv;
        }
      }
    } catch {}
    btn.disabled = false;
    selDe.disabled = false;
    selPara.disabled = false;
    inQtd.disabled = false;
    if (taxa == null) { res.textContent = 'Não achei anúncios suficientes nessa combinação de moedas agora.'; return; }
    res.textContent = fmtN(qtd) + ' ' + deRotulo + ' ≈ ' + fmtN(Math.round(qtd * taxa * 100) / 100) + ' ' + paraRotulo + ' (1 = ' + fmtN(Math.round(taxa * 1000) / 1000) + ', mediana do trade oficial).';
  });
  return painel;
}

function painelHistoricoPrecos() {
  const painel = document.createElement('div');
  painel.className = 'painel';
  const h = document.createElement('h2');
  h.textContent = 'Histórico de preços (neste computador)';
  painel.appendChild(h);
  const corpo = document.createElement('div');
  corpo.innerHTML = '<p class="texto-fraco">Carregando...</p>';
  painel.appendChild(corpo);
  (async () => {
    let hist = null;
    try { hist = await window.atlas.historicoPrecos(); } catch {}
    if (secaoAtual !== 'bau') return;
    const entradas = ((hist && hist.entradas) || []).slice(-15).reverse();
    corpo.innerHTML = '';
    if (!entradas.length) {
      const p = document.createElement('p');
      p.className = 'texto-fraco';
      p.textContent = 'Nenhum preço consultado ainda. Cada preço rápido que você pede no jogo entra aqui com a mediana e a data.';
      corpo.appendChild(p);
      return;
    }
    for (const e of entradas) {
      const linha = document.createElement('div');
      linha.className = 'rigor-linha';
      // B45: a liga da consulta aparece em cada registro —
      // registros antigos, de antes de a liga ser gravada, sao
      // identificados como 'sem liga registrada' em vez de
      // parecerem da liga atual.
      linha.textContent = e.nome + ' — ≈ ' + fmtN(e.mediana) + ' ' + nomeMoeda(e.moeda) + ' · ' + (e.liga ? 'liga ' + e.liga : 'sem liga registrada') + ' · ' + new Date(e.quando).toLocaleString('pt-BR');
      corpo.appendChild(linha);
    }
  })();
  return painel;
}

// B54 (auditoria 2): desempenhoPerfil e DESEMPENHO_PASSOS eram
// USADOS por paginaDesempenho sem nunca terem sido declarados
// — a secao quebrava com ReferenceError antes de montar os
// perfis. A tabela original nao sobreviveu em nenhum backup
// nem no historico git (conferidos o backup da 0.33.0, o da
// 0.44.1 e o commit inicial): a tabela abaixo foi reconstruida
// completa, no contrato que o codigo espera (id, grupo, titulo,
// como, soAmd/soNv/soGenerico) e nas orientacoes que a propria
// secao ja documentava (perfis da 0.21.0, FSR/DLSS por marca).
let desempenhoPerfil = 'equilibrado';
const DESEMPENHO_PASSOS = [
  { id: 'upscale-amd', grupo: 'Upscale (placa AMD)', titulo: 'Ative o FSR no modo Qualidade', como: 'No jogo: Opções → Gráficos → Modo de Upscale: FSR, e Qualidade de Upscale: Qualidade. O FSR renderiza o jogo numa resolução menor e reconstrói a imagem — é o ganho de FPS mais barato em placa AMD. Se o FPS continuar baixo em mapa cheio, desça para Equilibrado.', soAmd: true },
  { id: 'upscale-nv', grupo: 'Upscale (placa NVIDIA)', titulo: 'Ative o DLSS no modo Qualidade', como: 'No jogo: Opções → Gráficos → Modo de Upscale: DLSS, e Qualidade de Upscale: Qualidade. O DLSS renderiza o jogo numa resolução menor e reconstrói a imagem com a placa — é o ganho de FPS mais barato em placa NVIDIA. Se o FPS continuar baixo em mapa cheio, desça para Equilibrado.', soNv: true },
  { id: 'upscale-generico', grupo: 'Upscale', titulo: 'Ative um upscale (FSR ou Resolução Dinâmica)', como: 'No jogo: Opções → Gráficos → Modo de Upscale. Sem placa AMD/NVIDIA detectada, use o FSR (funciona em qualquer placa) no modo Qualidade, ou a Resolução Dinâmica, que baixa a resolução sozinha quando o FPS cai.', soGenerico: true },
  { id: 'renderizador', grupo: 'Gráficos do jogo', titulo: 'Confira o modo de renderização (Vulkan costuma ser mais estável)', como: 'Na tela de login do jogo (antes de entrar no personagem): Opções → Gráficos → Renderizador. Vulkan costuma dar FPS mais estável no Path of Exile 2; se tiver travamentos com ele, volte para DirectX 12 e compare. A troca pede reiniciar o jogo.' },
  { id: 'sombras', grupo: 'Gráficos do jogo', titulo: 'Sombras no médio (ou baixo)', como: 'Opções → Gráficos → Qualidade das Sombras: Médio segura bem a imagem; Baixo ganha FPS em mapa cheio de efeitos. É um dos ajustes que mais pesam no endgame.' },
  { id: 'iluminacao', grupo: 'Gráficos do jogo', titulo: 'Iluminação global no baixo', como: 'Opções → Gráficos → Qualidade da Iluminação Global: Baixo. O ganho aparece nas áreas com muita luz e partículas, sem mudar o que importa para jogar.' },
  { id: 'reflexos-agua', grupo: 'Gráficos do jogo', titulo: 'Reflexos e água no mínimo', como: 'Opções → Gráficos → Qualidade dos Reflexos e Qualidade da Água: no mínimo. Quase não se percebe jogando e tira peso da placa em mapas com rio, chuva e lava.' },
  { id: 'texturas', grupo: 'Gráficos do jogo', titulo: 'Texturas conforme a memória da sua placa', como: 'Opções → Gráficos → Qualidade das Texturas. Placa com 8 GB ou mais de memória: Alto. Com menos, ou se tiver engasgos ao trocar de área: Médio — textura alta demais para a memória vira travada, não beleza.' },
  { id: 'travar-fps', grupo: 'Gráficos do jogo', titulo: 'Trave o FPS um pouco abaixo da taxa do monitor', como: 'Opções → Gráficos → Limite de FPS em primeiro plano: uns 3 quadros abaixo da taxa do seu monitor (ex.: monitor de 165 Hz → 162; de 60 Hz → 57). A trava evita a placa trabalhar no talo sem necessidade e deixa o tempo de quadro mais estável.' },
  { id: 'driver', grupo: 'Sistema', titulo: 'Mantenha o driver da placa de vídeo atualizado', como: 'Driver antigo é causa comum de FPS baixo e travamento no Path of Exile 2. Atualize pelo programa oficial da sua placa (AMD Software ou NVIDIA App) e reinicie o PC depois.' },
  { id: 'segundo-plano', grupo: 'Sistema', titulo: 'Feche o que pesa em segundo plano', como: 'Navegador com muitas abas, gravador de tela e outros jogos abertos dividem placa, processador e memória com o jogo. Feche o que não estiver usando antes de entrar num mapa — e confira o Gerenciador de Tarefas se o FPS cair do nada.' }
];

async function paginaDesempenho(alvo) {
  const destino = alvo || conteudoEl;
  destino.innerHTML = '';
  const painel = document.createElement('div');
  painel.className = 'painel';
  const h = document.createElement('h1');
  h.textContent = 'Desempenho';
  painel.appendChild(h);
  const p1 = document.createElement('p');
  p1.textContent = 'O jogo não mostra o FPS dele para outros programas — e o Atlas não inventa número. Para ver o FPS: contador do Steam ou Win+G (Barra de Jogo).';
  painel.appendChild(p1);
  destino.appendChild(painel);
  // B54: perfis e orientacoes basicas montam ANTES de consultar
  // o hardware — funcionam mesmo sem dados do sistema, e uma
  // falha/demora na leitura nao trava a secao inteira.
  // Perfis: orientacao honesta por perfil (nao mexe no jogo por voce)
  const painelPerfil = document.createElement('div');
  painelPerfil.className = 'painel';
  const hP = document.createElement('h2');
  hP.textContent = 'Perfil de uso';
  painelPerfil.appendChild(hP);
  const perfis = document.createElement('div');
  perfis.className = 'chips';
  const textosPerfil = {
    qualidade: 'Priorize nesta ordem: texturas altas, upscale em Qualidade, sombras no médio. Trave o FPS na taxa do monitor e aceite cair em mapa muito cheio.',
    equilibrado: 'O meio-termo: upscale em Qualidade, sombras e iluminação no médio, reflexos baixos. É o perfil que a maioria dos PCs atuais segura bem no endgame.',
    desempenho: 'Tudo pelo FPS: upscale em Desempenho, sombras e iluminação no baixo, reflexos e água no mínimo, texturas no médio. Trave o FPS uns 3 abaixo da taxa do monitor.'
  };
  for (const [id, rotulo] of [['qualidade', 'Qualidade'], ['equilibrado', 'Equilibrado'], ['desempenho', 'Desempenho']]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip' + (desempenhoPerfil === id ? ' ativo' : '');
    b.textContent = rotulo;
    b.addEventListener('click', () => { desempenhoPerfil = id; paginaDesempenho(alvo); });
    perfis.appendChild(b);
  }
  painelPerfil.appendChild(perfis);
  const tp = document.createElement('p');
  tp.className = 'texto-fraco';
  tp.textContent = textosPerfil[desempenhoPerfil];
  painelPerfil.appendChild(tp);
  destino.appendChild(painelPerfil);
  let info = null;
  try { info = await window.atlas.sistemaInfo(); } catch {}
  const hw = document.createElement('div');
  hw.className = 'grade';
  const mkCartaoHw = (titulo, linhas) => {
    const c = document.createElement('section');
    c.className = 'painel';
    const h2 = document.createElement('h2');
    h2.textContent = titulo;
    c.appendChild(h2);
    for (const l of linhas) {
      const p = document.createElement('p');
      p.textContent = l;
      c.appendChild(p);
    }
    hw.appendChild(c);
  };
  if (info) {
    mkCartaoHw('Seu hardware', [
      'Processador: ' + info.processador,
      'Placa de vídeo: ' + (info.gpu || 'não detectada') + (info.vramGB ? ' · ' + info.vramGB + ' GB de memória' : ''),
      'Monitor: ' + (info.monitor || 'não detectado') + (info.resolucao ? ' · ' + info.resolucao : '') + (info.monitorHz ? ' · ' + info.monitorHz + ' Hz' : ''),
      'Memória do PC: ' + info.memoriaTotalGB + ' GB no total · ' + info.memoriaLivreGB + ' GB livres agora'
    ]);
    mkCartaoHw('O Atlas neste PC', [
      'Memória usada pelo Atlas: ~' + info.memoriaAtlasMB + ' MB (leve: sem consultas em segundo plano, só trabalha quando você chama)',
      'Atlas aberto há: ~' + info.ligadoHaMin + ' min · versão ' + info.versao
    ]);
  } else {
    mkCartaoHw('Seu hardware', ['Não consegui ler as informações do sistema agora.']);
  }
  destino.appendChild(hw);
  // (O painel de perfis monta logo depois do cabecalho, antes
  // da consulta de hardware — ver o inicio da funcao.)
  // Checklist com progresso salvo
  const feitos = config.desempenhoFeitos || {};
  const gpuTxt = ((info && info.gpu) || '').toLowerCase();
  const ehAmd = /radeon|amd|\brx\b/.test(gpuTxt);
  const ehNv = /nvidia|geforce|rtx|gtx/.test(gpuTxt);
  const passos = DESEMPENHO_PASSOS.filter((p) => {
    if (p.soAmd) return ehAmd;
    if (p.soNv) return ehNv;
    if (p.soGenerico) return !ehAmd && !ehNv;
    return true;
  });
  const painelChk = document.createElement('div');
  painelChk.className = 'painel';
  const hC = document.createElement('h2');
  const nFeitos = passos.filter((p) => feitos[p.id]).length;
  hC.textContent = 'Passo a passo — ' + nFeitos + ' de ' + passos.length + ' feitos';
  painelChk.appendChild(hC);
  const grupos = [...new Set(passos.map((p) => p.grupo))];
  for (const g of grupos) {
    const h3 = document.createElement('h3');
    h3.textContent = g;
    painelChk.appendChild(h3);
    for (const p of passos.filter((x) => x.grupo === g)) {
      const lab = document.createElement('label');
      lab.className = 'check-linha';
      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.checked = !!feitos[p.id];
      chk.addEventListener('change', async () => {
        config.desempenhoFeitos = { ...(config.desempenhoFeitos || {}) };
        if (chk.checked) config.desempenhoFeitos[p.id] = true; else delete config.desempenhoFeitos[p.id];
        await salvarConfig();
        paginaDesempenho(alvo);
      });
      const txt = document.createElement('span');
      txt.textContent = p.titulo;
      lab.appendChild(chk);
      lab.appendChild(txt);
      painelChk.appendChild(lab);
      const det = document.createElement('details');
      det.className = 'passo-detalhe';
      const sum = document.createElement('summary');
      sum.textContent = 'Como fazer';
      det.appendChild(sum);
      const pc = document.createElement('p');
      pc.textContent = p.como;
      det.appendChild(pc);
      painelChk.appendChild(det);
    }
  }
  destino.appendChild(painelChk);
}

function blocoAtalhos() {
  const painel = document.createElement('div');
  painel.className = 'painel';
  const h = document.createElement('h2');
  h.textContent = 'Atalhos';
  painel.appendChild(h);
  const intro = document.createElement('p');
  intro.className = 'texto-fraco';
  intro.textContent = 'Escolha a tecla de cada ação, do seu jeito: vale tecla do teclado ou botão do controle que o seu programa do controle transforma em tecla. Os atalhos são GLOBAIS: funcionam com o jogo aberto, em qualquer janela. Apertar o mesmo atalho de novo fecha o painel, sem capturar outra vez.';
  painel.appendChild(intro);
  const descAcoes = {
    preco: 'Abre o painel de preço do item sob o mouse no jogo, consultando o trade oficial. Apertar a mesma tecla de novo fecha o painel, sem capturar outra vez.',
    dps: 'Calcula o DPS da arma sob o mouse e mostra o resultado no painel, sem sair do jogo.',
    equipamento: 'Captura a peça sob o mouse e salva em Meu Equipamento, para comparar com o mercado quando quiser.',
    bau: 'Captura a pilha ou o item do baú sob o mouse, com o jogo na frente: moeda entra na tabela do Baú e item entra na lista de itens do Baú.',
    bauLeitura: 'Fotografa a tela com a aba de moedas do baú aberta no jogo e lê as quantidades de todas as moedas de uma vez. A leitura abre para revisão na aba Baú e só entra na tabela quando você confirmar.'
  };
  for (const acao of ACOES) {
    const linha = document.createElement('div');
    linha.className = 'config-linha';
    if (descAcoes[acao.id]) linha.dataset.desc = descAcoes[acao.id];
    const nome = document.createElement('span');
    nome.textContent = acao.nome;
    const tecla = document.createElement('span');
    tecla.className = 'tecla';
    tecla.textContent = nomeTecla(acao.id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn';
    btn.textContent = capturando === acao.id ? 'Pressione uma tecla…' : 'Escolher tecla';
    btn.addEventListener('click', () => { capturando = acao.id; capturaTecla(true); paginaConfiguracoes(); });
    linha.appendChild(nome);
    linha.appendChild(tecla);
    linha.appendChild(btn);
    painel.appendChild(linha);
  }
  const nota = document.createElement('p');
  nota.className = 'texto-fraco';
  nota.textContent = 'Dica: prefira combinações com Alt (ex.: Alt+E) ou teclas de função (F9, F10) — uma tecla comum sozinha dispara enquanto você digita em qualquer programa. Padrão: Preço rápido Alt+E, DPS Alt+Q, Meu Equipamento Alt+W, Captura do Baú F8, Leitura em massa do Baú F7 (combina com o F9/F10 do controle via PowerToys).';
  painel.appendChild(nota);
  conteudoEl.appendChild(painel);
}

function criarControleFaixa(rotulo, min, max, valorInicial, sufixo, aoMudar, desc) {
  const linha = document.createElement('div');
  linha.className = 'config-linha';
  if (desc) linha.dataset.desc = desc;
  const nome = document.createElement('span');
  nome.textContent = rotulo;
  const input = document.createElement('input');
  input.type = 'range';
  input.min = String(min);
  input.max = String(max);
  input.step = '5';
  input.value = String(valorInicial);
  const valor = document.createElement('span');
  valor.className = 'valor';
  valor.textContent = valorInicial + sufixo;
  input.addEventListener('input', () => {
    const v = Number(input.value);
    valor.textContent = v + sufixo;
    aoMudar(v);
  });
  linha.appendChild(nome);
  linha.appendChild(input);
  linha.appendChild(valor);
  return linha;
}

function blocoTemas() {
  const painel = document.createElement('div');
  painel.className = 'painel';
  const h = document.createElement('h2');
  h.textContent = 'Aparência';
  painel.appendChild(h);
  const linhaTema = document.createElement('div');
  linhaTema.className = 'config-linha';
  const rotTema = document.createElement('span');
  rotTema.textContent = 'Tema';
  const selTema = document.createElement('select');
  selTema.className = 'select-tema';
  selTema.setAttribute('aria-label', 'Tema do Atlas');
  for (const [valor, rotulo] of [['poe2', 'PoE 2'], ['escuro', 'Escuro'], ['limpo', 'Claro']]) {
    const opt = document.createElement('option');
    opt.value = valor;
    opt.textContent = rotulo;
    if ((config.tema || 'poe2') === valor) opt.selected = true;
    selTema.appendChild(opt);
  }
  selTema.addEventListener('change', async () => {
    config.tema = selTema.value;
    aplicarConfig();
    await salvarConfig();
    paginaConfiguracoes();
  });
  linhaTema.dataset.desc = 'Muda o visual do Atlas. O tema PoE 2 imita as telas do jogo; Escuro e Claro são visuais alternativos, mais simples.';
  linhaTema.appendChild(rotTema);
  linhaTema.appendChild(selTema);
  painel.appendChild(linhaTema);
  const linhaAnim = document.createElement('div');
  linhaAnim.className = 'config-linha';
  const rotAnim = document.createElement('span');
  rotAnim.textContent = 'Desativar animações';
  const chkAnim = document.createElement('input');
  chkAnim.type = 'checkbox';
  chkAnim.className = 'interruptor-anim';
  chkAnim.checked = config.animacoes === false;
  chkAnim.setAttribute('aria-label', 'Desativar animações');
  chkAnim.addEventListener('change', async () => {
    config.animacoes = !chkAnim.checked;
    aplicarConfig();
    await salvarConfig();
    mostrarAviso(chkAnim.checked ? 'Animações desativadas.' : 'Animações ativadas.');
  });
  linhaAnim.dataset.desc = 'Desliga TODAS as animações do Atlas: transições de tela, brilho do botão Apoiar, engrenagem girando e a abertura animada das janelinhas de preço e DPS. Vale nos três temas.';
  linhaAnim.appendChild(rotAnim);
  linhaAnim.appendChild(chkAnim);
  painel.appendChild(linhaAnim);
  painel.appendChild(criarControleFaixa('Tamanho do texto', 90, 120, config.fonte, '%', (v) => {
    config.fonte = v;
    aplicarConfig();
    salvarConfig();
  }, 'Aumenta ou diminui o tamanho das letras em todo o Atlas: menus, painéis e textos. O padrão é 100%.'));
  painel.appendChild(criarControleFaixa('Transparência dos painéis', 60, 100, config.opacidade, '%', (v) => {
    config.opacidade = v;
    aplicarConfig();
    salvarConfig();
  }, 'Deixa os painéis do Atlas mais transparentes, para você enxergar o jogo por trás deles. Vale também para os painéis flutuantes de preço e DPS.'));
  painel.appendChild(criarControleFaixa('Tamanho das janelinhas', 80, 130, config.escalaPainel || 100, '%', (v) => {
    config.escalaPainel = v;
    salvarConfig();
  }, 'Aumenta ou diminui as janelinhas flutuantes de preço, DPS e equipamento. Vale na próxima vez que cada janelinha abrir.'));
  const linhaDestaque = document.createElement('div');
  linhaDestaque.className = 'config-linha';
  linhaDestaque.dataset.desc = 'Troca a cor de destaque do Atlas (botões ativos, títulos e detalhes dourados/azuis). Deixe no padrão do tema se não quiser mexer.';
  const rotDest = document.createElement('span');
  rotDest.textContent = 'Cor de destaque';
  const corDest = document.createElement('input');
  corDest.type = 'color';
  corDest.value = config.destaque || '#c9a45c';
  corDest.addEventListener('input', async () => {
    config.destaque = corDest.value;
    aplicarConfig();
    await salvarConfig();
  });
  const btnDestPadrao = document.createElement('button');
  btnDestPadrao.type = 'button';
  btnDestPadrao.className = 'btn';
  btnDestPadrao.textContent = 'Padrão do tema';
  btnDestPadrao.addEventListener('click', async () => {
    config.destaque = null;
    aplicarConfig();
    await salvarConfig();
    paginaConfiguracoes();
  });
  linhaDestaque.appendChild(rotDest);
  linhaDestaque.appendChild(corDest);
  linhaDestaque.appendChild(btnDestPadrao);
  painel.appendChild(linhaDestaque);
  const mkSelectCfg = (rotulo, opcoes, atual, aoMudar, desc) => {
    const linha = document.createElement('div');
    linha.className = 'config-linha';
    if (desc) linha.dataset.desc = desc;
    const nome = document.createElement('span');
    nome.textContent = rotulo;
    const sel = document.createElement('select');
    sel.className = 'select-tema';
    for (const [v, t] of opcoes) {
      const op = document.createElement('option');
      op.value = v; op.textContent = t;
      if (atual === v) op.selected = true;
      sel.appendChild(op);
    }
    sel.addEventListener('change', () => aoMudar(sel.value));
    linha.appendChild(nome);
    linha.appendChild(sel);
    return linha;
  };
  // Sons do app (0.26.0)
  const linhaSons = document.createElement('div');
  linhaSons.className = 'config-linha';
  const nomeSons = document.createElement('span');
  nomeSons.textContent = 'Sons do app';
  const chkSons = document.createElement('input');
  chkSons.type = 'checkbox';
  chkSons.checked = config.sons !== false;
  chkSons.title = 'Sons suaves e curtos: preço encontrado, erro e alerta. Baixinhos, para não incomodar.';
  chkSons.addEventListener('change', async () => { config.sons = chkSons.checked; await salvarConfig(); if (chkSons.checked) tocarSomApp('ok'); });
  linhaSons.appendChild(nomeSons);
  linhaSons.appendChild(chkSons);
  linhaSons.appendChild(document.createTextNode(' sons suaves (preço, erro, alerta)'));
  painel.appendChild(linhaSons);
  // Como voce joga (0.31.0; 'mouse' em 0.32.0): automatico detecta
  // o ultimo input (controle, teclado ou mouse) e ajusta rolagem,
  // L3 e os textos das janelinhas; travado em teclado ou em
  // mouse, a camada do controle desliga do mesmo jeito — o que
  // muda entre eles e a linguagem dos textos (mouse primeiro ou
  // teclado primeiro).
  painel.appendChild(mkSelectCfg('Como você joga', [['automatico', 'Automático (detecta o último usado)'], ['controle', 'Controle'], ['teclado', 'Teclado (WASD)'], ['mouse', 'Só mouse (clique para mover)']], config.modoJogo || 'automatico', async (v) => {
    config.modoJogo = v;
    await salvarConfig();
    atualizarIlustracaoControle();
    mostrarAviso(v === 'teclado' ? 'Modo teclado (WASD): a camada do controle desligou (sem L3 e sem rolagem no analógico).' : (v === 'mouse' ? 'Modo só mouse (clique para mover): a camada do controle desligou (sem L3 e sem rolagem no analógico) e os textos falam a linguagem do mouse.' : (v === 'controle' ? 'Modo controle travado: os textos das janelinhas falam a linguagem do controle.' : 'Automático: o Atlas segue o que você usou por último — controle, teclado ou mouse.')));
  }, 'Automático: o Atlas percebe o que você usou por último — controle, teclado ou mouse — e liga a camada certa (rolagem no analógico, L3 para capturar equipamento) trocando os textos das janelinhas. Travado em Teclado (WASD) ou em Só mouse (clique para mover), a camada do controle desliga de vez — entre eles muda só a linguagem dos textos; travado em Controle, ela fica sempre ligada.'));
  const divIlustra = document.createElement('div');
  divIlustra.id = 'cfg-ilustra-controle';
  painel.appendChild(divIlustra);
  atualizarIlustracaoControle();
  painel.appendChild(mkSelectCfg('Densidade da tela', [['confortavel', 'Espaçosa'], ['compacta', 'Enxuta']], config.densidade || 'confortavel', async (v) => {
    config.densidade = v;
    aplicarConfig();
    await salvarConfig();
  }, 'Enxuta deixa os painéis mais juntinhos, para caber mais coisa na tela. Espaçosa é o espaçamento padrão.'));
  painel.appendChild(mkSelectCfg('Tela inicial do app', SECOES.map((s) => [s.id, s.nome]), config.abaInicial || 'inicio', async (v) => {
    config.abaInicial = v;
    await salvarConfig();
    mostrarAviso('Na próxima abertura, o Atlas começa nessa tela.');
  }, 'A tela que o Atlas abre quando você inicia o app.'));
  const nota = document.createElement('p');
  nota.className = 'texto-fraco';
  nota.textContent = 'Suas escolhas ficam salvas e voltam quando você abrir o app de novo. A transparência também vale para os painéis flutuantes de preço e DPS.';
  painel.appendChild(nota);
  conteudoEl.appendChild(painel);
}

function blocoApp() {
  const painel = document.createElement('div');
  painel.className = 'painel';
  const h = document.createElement('h2');
  h.textContent = 'App';
  painel.appendChild(h);
  const linha = document.createElement('div');
  linha.className = 'config-linha';
  linha.dataset.desc = 'Abre o Atlas junto com o Windows, para ele já estar pronto quando você entrar no jogo.';
  const nome = document.createElement('span');
  nome.textContent = 'Abrir com o Windows';
  const chk = document.createElement('input');
  chk.type = 'checkbox';
  chk.checked = !!config.iniciarComWindows;
  chk.addEventListener('change', async () => {
    let r = null;
    try { r = await window.atlas.definirInicioWindows(chk.checked); } catch {}
    if (r && r.ok) {
      config.iniciarComWindows = r.valor;
      mostrarAviso(r.valor ? 'O Atlas vai abrir com o Windows.' : 'O Atlas não abre mais com o Windows.');
    } else {
      chk.checked = !chk.checked;
      mostrarAviso('Não consegui mudar essa opção agora.');
    }
  });
  linha.appendChild(nome);
  linha.appendChild(chk);
  painel.appendChild(linha);
  const linhaAlerta = document.createElement('div');
  linhaAlerta.className = 'config-linha';
  linhaAlerta.dataset.desc = 'Quando fica uma recompensa permanente obrigatória da campanha sem marcar, o Atlas avisa no canto da tela (o aviso é clicável e abre o guia) e uma vez por dia pela notificação do Windows.';
  const nomeAlerta = document.createElement('span');
  nomeAlerta.textContent = 'Alerta de recompensas da campanha';
  const chkAlerta = document.createElement('input');
  chkAlerta.type = 'checkbox';
  chkAlerta.checked = config.alertaCampanha !== false;
  chkAlerta.addEventListener('change', async () => {
    config.alertaCampanha = chkAlerta.checked;
    await salvarConfig();
    if (!chkAlerta.checked) { const el = document.getElementById('alerta-campanha'); if (el) el.hidden = true; }
    mostrarAviso(chkAlerta.checked ? 'Alerta da campanha ligado.' : 'Alerta da campanha desligado.');
  });
  const btnTeste = document.createElement('button');
  btnTeste.type = 'button';
  btnTeste.className = 'btn';
  btnTeste.textContent = 'Testar alerta';
  btnTeste.addEventListener('click', async () => {
    mostrarAlertaCampanha(true);
    try { await window.atlas.notificar({ titulo: 'Atlas do Exilado — teste de alerta', texto: 'É assim que o aviso de recompensa permanente esquecida aparece.' }); } catch {}
  });
  linhaAlerta.appendChild(nomeAlerta);
  linhaAlerta.appendChild(chkAlerta);
  linhaAlerta.appendChild(btnTeste);
  painel.appendChild(linhaAlerta);
  const linhaPasta = document.createElement('div');
  linhaPasta.className = 'config-linha';
  linhaPasta.dataset.desc = 'O Atlas lê o Client.txt (registro local do jogo) para saber em que área e ato você está e disparar o alerta da campanha na hora certa — só a área e o nível da área são lidos, e nada sai do computador. Ele acha a instalação da Steam sozinho; se não achar, cole aqui a pasta do jogo (a que contém a pasta logs).';
  const nomePasta = document.createElement('span');
  nomePasta.textContent = 'Pasta do jogo (Client.txt)';
  const inpPasta = document.createElement('input');
  inpPasta.type = 'text';
  inpPasta.className = 'campo-texto';
  inpPasta.placeholder = 'Ex.: C:\\SteamLibrary\\steamapps\\common\\Path of Exile 2';
  inpPasta.value = config.pastaJogo || '';
  inpPasta.style.minWidth = '300px';
  const btnPasta = document.createElement('button');
  btnPasta.type = 'button';
  btnPasta.className = 'btn';
  btnPasta.textContent = 'Usar este caminho';
  const estadoPasta = document.createElement('span');
  estadoPasta.className = 'texto-fraco';
  const atualizarEstadoPasta = async () => {
    try {
      const st = await window.atlas.estadoJogo();
      if (st && st.monitorando) estadoPasta.textContent = 'Monitorando: ' + st.monitorando + (st.area ? ' · última área vista: ' + st.area + (st.nivelArea ? ' (nível da área ' + st.nivelArea + ')' : '') : '');
      else estadoPasta.textContent = 'Client.txt não encontrado — confira a pasta do jogo.';
    } catch { estadoPasta.textContent = ''; }
  };
  btnPasta.addEventListener('click', async () => {
    config.pastaJogo = inpPasta.value.trim();
    await salvarConfig();
    atualizarEstadoPasta();
    mostrarAviso('Pasta do jogo salva. O Atlas já está procurando o Client.txt nela.');
  });
  linhaPasta.appendChild(nomePasta);
  linhaPasta.appendChild(inpPasta);
  linhaPasta.appendChild(btnPasta);
  linhaPasta.appendChild(estadoPasta);
  painel.appendChild(linhaPasta);
  atualizarEstadoPasta();
  conteudoEl.appendChild(painel);
}

function blocoDados() {
  const painel = document.createElement('div');
  painel.className = 'painel';
  const h = document.createElement('h2');
  h.textContent = 'Seus dados';
  painel.appendChild(h);
  const intro = document.createElement('p');
  intro.className = 'texto-fraco';
  intro.textContent = 'Suas configurações, peças, builds e leituras ficam salvas só neste computador. Exporte um arquivo para levar tudo a outro PC ou guardar de reserva; importe para trazer de volta.';
  painel.appendChild(intro);
  const acoes = document.createElement('div');
  acoes.className = 'acoes';
  const btnExp = document.createElement('button');
  btnExp.type = 'button';
  btnExp.className = 'btn';
  btnExp.textContent = 'Exportar configurações';
  btnExp.addEventListener('click', async () => {
    let r = null;
    try { r = await window.atlas.exportarConfig(); } catch {}
    if (r && r.ok) mostrarAviso('Configurações exportadas para ' + r.caminho);
    else if (!r || !r.cancelado) mostrarAviso('Não consegui exportar agora.');
  });
  acoes.appendChild(btnExp);
  const btnImp = document.createElement('button');
  btnImp.type = 'button';
  btnImp.className = 'btn';
  btnImp.textContent = 'Importar configurações';
  btnImp.addEventListener('click', async () => {
    let r = null;
    try { r = await window.atlas.importarConfig(); } catch {}
    if (r && r.ok) { mostrarAviso('Configurações importadas. Recarregando o Atlas...'); setTimeout(() => location.reload(), 600); }
    else if (r && r.erro) mostrarAviso(r.erro);
    else if (!r || !r.cancelado) mostrarAviso('Não consegui importar agora.');
  });
  acoes.appendChild(btnImp);
  painel.appendChild(acoes);
  // Mover dados entre ligas: itens capturados ganham a marca da liga
  // atual; este botao remarca os de outra liga para a liga atual.
  const ligasNosDados = new Set();
  for (const item of [...(config.bau || []), ...(config.equipamentos || [])]) if (item.liga && item.liga !== config.liga) ligasNosDados.add(item.liga);
  if (ligasNosDados.size) {
    const linhaMover = document.createElement('div');
    linhaMover.className = 'config-linha';
    const rot = document.createElement('span');
    rot.textContent = 'Itens marcados em outra liga: ' + [...ligasNosDados].join(', ');
    const btnMover = document.createElement('button');
    btnMover.type = 'button';
    btnMover.className = 'btn';
    btnMover.textContent = 'Mover para a liga atual (' + config.liga + ')';
    btnMover.addEventListener('click', async () => {
      // A remarcacao acontece no processo principal (operacao propria
      // dados:remarcar-liga): bau e equipamentos nao viajam no salvar
      // generico (A02), entao remarcar so aqui no renderer se perdia
      // no restart (regressao da 0.40.0, corrigida na 0.40.1).
      let r = null;
      try { r = await window.atlas.remarcarLigaItens(); } catch {}
      if (r && r.ok) {
        config.bau = r.bau;
        config.equipamentos = r.equipamentos;
        configRemota = JSON.parse(JSON.stringify(config));
        mostrarAviso('Itens remarcados para ' + config.liga + '.');
      } else {
        mostrarAviso('Não consegui remarcar os itens agora.');
      }
      paginaConfiguracoes();
    });
    linhaMover.appendChild(rot);
    linhaMover.appendChild(btnMover);
    painel.appendChild(linhaMover);
  }
  const btnLimpar = document.createElement('button');
  btnLimpar.type = 'button';
  btnLimpar.className = 'btn';
  btnLimpar.textContent = 'Limpar Baú, leituras e marcações da campanha';
  btnLimpar.addEventListener('click', async () => {
    if (!confirm('Apagar os itens do Baú, as leituras de moedas e as marcações do Guia da Campanha? Suas peças, builds e atalhos ficam.')) return;
    try {
      const nova = await window.atlas.limparDados();
      if (nova) { config = nova; configRemota = JSON.parse(JSON.stringify(nova)); }
    } catch { mostrarAviso('Não consegui limpar os dados agora — nada foi apagado.'); paginaConfiguracoes(); return; }
    mostrarAviso('Dados limpos.');
    paginaConfiguracoes();
  });
  painel.appendChild(btnLimpar);
  conteudoEl.appendChild(painel);
}

function paginaConfiguracoes() {
  conteudoEl.innerHTML = '';
  const cab = document.createElement('div');
  cab.className = 'painel';
  const h = document.createElement('h1');
  h.textContent = 'Configurações';
  cab.appendChild(h);
  const intro = document.createElement('p');
  intro.className = 'texto-fraco';
  intro.textContent = 'Tudo do Atlas num lugar só: a aparência do app, os atalhos das ações e as informações do projeto.';
  cab.appendChild(intro);
  conteudoEl.appendChild(cab);
  blocoTemas();
  blocoPerfil();
  blocoAtalhos();
  blocoApp();
  blocoDados();
  blocoSobre();
}

// Sons suaves do app (0.26.0): o mesmo espirito dos sons das
// janelinhas — curtos, baixinhos, desligaveis nas Configuracoes.
let ctxAudioApp = null;
function tocarSomApp(tipoSom) {
  if (config.sons === false) return;
  try {
    ctxAudioApp = ctxAudioApp || new (window.AudioContext || window.webkitAudioContext)();
    if (ctxAudioApp.state === 'suspended') ctxAudioApp.resume();
    const t0 = ctxAudioApp.currentTime;
    const notas = tipoSom === 'erro' ? [196] : tipoSom === 'alerta' ? [659.25, 523.25] : [523.25, 783.99];
    notas.forEach((f, i) => {
      const o = ctxAudioApp.createOscillator();
      const g = ctxAudioApp.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      const ini = t0 + i * 0.09;
      g.gain.setValueAtTime(0.0001, ini);
      g.gain.exponentialRampToValueAtTime(0.04, ini + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ini + 0.16);
      o.connect(g);
      g.connect(ctxAudioApp.destination);
      o.start(ini);
      o.stop(ini + 0.18);
    });
  } catch {}
}

function blocoPerfil() {
  const painel = document.createElement('div');
  painel.className = 'painel';
  const h = document.createElement('h2');
  h.textContent = 'Seu personagem';
  painel.appendChild(h);
  const intro = document.createElement('p');
  intro.className = 'texto-fraco';
  intro.textContent = 'Conte uma vez quem é seu personagem: o montador de Builds, o ajuste de filtro e as telas de guia já abrem pensando nele.';
  painel.appendChild(intro);
  const perfil = config.perfil || {};
  // 0.43.0 (pedido do Weslley): o perfil usa as MESMAS listas
  // oficiais do construtor iniciante (CLASSES_ASC e ARMAS_JOGO),
  // com a ascendencia filtrada pela classe — nada de texto livre.
  // Valor antigo que nao esta na lista (texto digitado em versao
  // anterior) continua visivel como opcao "(valor antigo)": nao
  // some em silencio nem trava a tela.
  const mkLinhaSel = (rotulo, opcoes, atual) => {
    const linha = document.createElement('div');
    linha.className = 'config-linha';
    const nome = document.createElement('span');
    nome.textContent = rotulo;
    const sel = document.createElement('select');
    sel.className = 'select-tema';
    for (const op of opcoes) {
      const o = document.createElement('option');
      o.value = op;
      o.textContent = op || '(não definido)';
      sel.appendChild(o);
    }
    if (atual && !opcoes.includes(atual)) {
      const o = document.createElement('option');
      o.value = atual;
      o.textContent = atual + ' (valor antigo)';
      sel.appendChild(o);
    }
    sel.value = atual || '';
    linha.appendChild(nome);
    linha.appendChild(sel);
    return { linha, sel };
  };
  const entPerfil = entradaClasse(perfil.classe);
  const classePerfil = entPerfil ? entPerfil.pt : (perfil.classe || '');
  const ascDaClasse = (pt) => {
    const e = CLASSES_ASC.find((c) => c.pt === pt);
    return e ? e.asc.map((a) => a.pt) : [];
  };
  const c1 = mkLinhaSel('Classe', ['', ...CLASSES_ASC.map((c) => c.pt)], classePerfil);
  painel.appendChild(c1.linha);
  const c2 = mkLinhaSel('Ascendência', ['', ...ascDaClasse(classePerfil)], perfil.ascendencia || '');
  painel.appendChild(c2.linha);
  const c3 = mkLinhaSel('Arma principal', ['', ...ARMAS_JOGO], perfil.arma || '');
  painel.appendChild(c3.linha);
  c1.sel.addEventListener('change', async () => {
    const nova = c1.sel.value;
    const manter = ascDaClasse(nova).includes(c2.sel.value) ? c2.sel.value : '';
    config.perfil = { ...(config.perfil || {}), classe: nova, ascendencia: manter };
    await salvarConfig();
    paginaConfiguracoes();
  });
  c2.sel.addEventListener('change', async () => {
    config.perfil = { ...(config.perfil || {}), ascendencia: c2.sel.value };
    await salvarConfig();
  });
  c3.sel.addEventListener('change', async () => {
    config.perfil = { ...(config.perfil || {}), arma: c3.sel.value };
    await salvarConfig();
  });
  // Preencher a partir de uma build salva (0.43.0): classe e
  // ascendencia vem do registro da build (guardado em ingles) e a
  // arma e identificada nos itens dela. O que nao der para
  // identificar e dito na tela — nada e inventado.
  if ((config.builds || []).length) {
    const linhaB = document.createElement('div');
    linhaB.className = 'config-linha';
    const nomeB = document.createElement('span');
    nomeB.textContent = 'Usar da minha build salva';
    const selB = document.createElement('select');
    selB.className = 'select-tema';
    (config.builds || []).forEach((b, bi) => {
      const o = document.createElement('option');
      o.value = String(bi);
      o.textContent = b.nome || '(sem nome)';
      selB.appendChild(o);
    });
    const btnB = document.createElement('button');
    btnB.type = 'button';
    btnB.className = 'btn';
    btnB.textContent = 'Preencher';
    btnB.addEventListener('click', async () => {
      const b = (config.builds || [])[Number(selB.value)];
      if (!b) return;
      const partes = String(b.classe || '').split('·').map((x) => x.trim());
      const entC = entradaClasse(partes[0]);
      const entA = (entC && partes[1]) ? (entC.asc.find((a) => normTxt(a.en) === normTxt(partes[1]) || normTxt(a.pt) === normTxt(partes[1])) || null) : null;
      const armaB = armaDaBuild(b);
      const novo = { ...(config.perfil || {}) };
      const preenchidos = [];
      const faltaram = [];
      if (entC) { novo.classe = entC.pt; preenchidos.push('classe'); } else if (partes[0]) faltaram.push('classe');
      if (entA) { novo.ascendencia = entA.pt; preenchidos.push('ascendência'); } else if (partes[1]) faltaram.push('ascendência');
      if (armaB) { novo.arma = armaB; preenchidos.push('arma'); } else faltaram.push('arma');
      config.perfil = novo;
      await salvarConfig();
      mostrarAviso('Perfil preenchido da build "' + (b.nome || '') + '": ' + (preenchidos.join(', ') || 'nada') + (faltaram.length ? ' — não deu para identificar: ' + faltaram.join(', ') + '.' : '.'));
      paginaConfiguracoes();
    });
    linhaB.appendChild(nomeB);
    linhaB.appendChild(selB);
    linhaB.appendChild(btnB);
    painel.appendChild(linhaB);
  }
  conteudoEl.appendChild(painel);
}

function blocoSobre() {
  const painel = document.createElement('div');
  painel.className = 'painel';
  const h = document.createElement('h2');
  h.textContent = 'Sobre';
  painel.appendChild(h);
  const p = document.createElement('p');
  p.className = 'texto-fraco';
  p.textContent = 'O Atlas do Exilado é um companheiro gratuito para Path of Exile 2, feito do zero. Ele não pede conta nem senha do jogo: os preços vêm do trade oficial e as suas configurações e peças ficam salvas só neste computador. Quem quiser ajudar a manter o projeto pode usar o botão Apoiar, no topo do app.';
  painel.appendChild(p);
  const pVer = document.createElement('p');
  pVer.className = 'texto-fraco';
  pVer.textContent = 'Versão instalada: ' + (window.atlas.versao || '—');
  painel.appendChild(pVer);
  const linha = document.createElement('div');
  linha.className = 'acoes';
  const btnSug = document.createElement('button');
  btnSug.type = 'button';
  btnSug.className = 'btn';
  btnSug.textContent = 'Sugerir melhoria ou relatar erro';
  btnSug.addEventListener('click', () => window.atlas.abrirUrl('https://github.com/PapaiW/atlas-do-exilado/issues'));
  linha.appendChild(btnSug);
  const btnAtu = document.createElement('button');
  btnAtu.type = 'button';
  btnAtu.className = 'btn';
  btnAtu.textContent = 'Verificar atualização';
  const resAtu = document.createElement('p');
  resAtu.className = 'texto-fraco';
  btnAtu.addEventListener('click', async () => {
    resAtu.textContent = 'Verificando...';
    let r = null;
    try { r = await window.atlas.verificarAtualizacao(); } catch {}
    if (r && r.ok && r.temNova) {
      resAtu.textContent = 'Tem versão nova: ' + r.versaoNova + ' (você está na ' + r.versaoAtual + ').';
      const btnRel = document.createElement('button');
      btnRel.type = 'button';
      btnRel.className = 'btn';
      btnRel.textContent = 'Abrir a página da versão nova';
      btnRel.addEventListener('click', () => window.atlas.abrirUrl(r.url));
      linha.appendChild(btnRel);
    } else if (r && r.ok) resAtu.textContent = 'Você já está na versão mais nova (' + r.versaoAtual + ').';
    else resAtu.textContent = (r && r.motivo) || 'Não consegui verificar agora.';
  });
  linha.appendChild(btnAtu);
  const btnUso = document.createElement('button');
  btnUso.type = 'button';
  btnUso.className = 'btn';
  btnUso.textContent = 'Rever o primeiro uso guiado';
  btnUso.addEventListener('click', () => mostrarPrimeiroUso());
  linha.appendChild(btnUso);
  painel.appendChild(linha);
  painel.appendChild(resAtu);
  conteudoEl.appendChild(painel);
}

function renderizar() {
  // 0.43.0: marca a tela de Configuracoes no body para o CSS
  // apertar o espacamento vertical so nela (pedido do Weslley).
  document.body.classList.toggle('secao-config', secaoAtual === 'configuracoes');
  if (secaoAtual === 'inicio') return paginaInicio();
  if (secaoAtual === 'equipamento') return paginaEquipamento();
  if (secaoAtual === 'builds') return paginaBuilds();
  if (secaoAtual === 'filtros') return paginaFiltros();
  if (secaoAtual === 'configuracoes') return paginaConfiguracoes();
  if (secaoAtual === 'bau') return paginaBau();
  if (secaoAtual === 'guias') return paginaGuias();
  const s = SECOES.find((x) => x.id === secaoAtual);
  paginaEmConstrucao(s ? s.nome : 'Atlas do Exilado');
}

function montarAcelerador(e) {
  if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) return null;
  const partes = [];
  if (e.ctrlKey) partes.push('Control');
  if (e.altKey) partes.push('Alt');
  if (e.shiftKey) partes.push('Shift');
  if (e.metaKey) partes.push('Super');
  let k = e.key;
  const mapa = {
    ' ': 'Space',
    ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right',
    Escape: 'Esc', Enter: 'Return', Delete: 'Delete', Backspace: 'Backspace', Tab: 'Tab'
  };
  if (mapa[k]) k = mapa[k];
  else if (k.length === 1) k = k.toUpperCase();
  else if (/^f\d{1,2}$/i.test(k)) k = k.toUpperCase();
  partes.push(k);
  return partes.join('+');
}

document.addEventListener('keydown', async (e) => {
  if (!capturando) return;
  e.preventDefault();
  if (e.key === 'Escape') { capturando = null; capturaTecla(false); paginaConfiguracoes(); return; }
  const acelerador = montarAcelerador(e);
  if (!acelerador) return;
  const acaoFeita = capturando;
  // A15: a mesma tecla em duas acoes nao vale — avisa e nao salva.
  const conflito = ACOES.find((a) => a.id !== acaoFeita && config.atalhos && config.atalhos[a.id] === acelerador);
  if (conflito) {
    capturando = null;
    capturaTecla(false);
    mostrarAviso('A tecla ' + acelerador + ' já é do atalho "' + conflito.nome + '". Escolha outra tecla.');
    paginaConfiguracoes();
    return;
  }
  const anterior = config.atalhos ? config.atalhos[acaoFeita] : null;
  config.atalhos = { ...(config.atalhos || {}), [acaoFeita]: acelerador };
  capturando = null;
  await salvarConfig();
  capturaTecla(false);
  // A15/B15: "ja valendo" so com o registro CONFIRMADO pelo
  // processo principal (confirmacao positiva); se o Windows
  // recusou a tecla, volta a anterior — e a volta tambem e
  // REVALIDADA antes de ser anunciada.
  const registrado = await confirmarRegistroAtalho(acaoFeita);
  if (registrado) {
    mostrarAviso('Atalho salvo e já valendo: ' + acelerador);
  } else if (anterior) {
    config.atalhos = { ...config.atalhos, [acaoFeita]: anterior };
    try { await salvarConfig(); } catch {}
    const voltou = await confirmarRegistroAtalho(acaoFeita);
    mostrarAviso(voltou
      ? 'O Windows não deixou registrar ' + acelerador + ' — outro programa pode estar usando essa tecla. Voltei para ' + anterior + ', que está valendo.'
      : 'O Windows não deixou registrar ' + acelerador + ' — e nem a tecla anterior (' + anterior + ') voltou a valer. Abra Configurações → Atalhos e defina a tecla de novo.');
  } else {
    mostrarAviso('O Windows não deixou registrar ' + acelerador + ' — outro programa pode estar usando essa tecla. Escolha outra tecla.');
  }
  paginaConfiguracoes();
});

function desenharQr(canvas, matriz) {
  const n = matriz.length;
  const margem = 4;
  const escala = Math.max(4, Math.floor(264 / (n + margem * 2)));
  const dim = (n + margem * 2) * escala;
  canvas.width = dim;
  canvas.height = dim;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, dim, dim);
  ctx.fillStyle = '#000000';
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (matriz[y][x]) ctx.fillRect((x + margem) * escala, (y + margem) * escala, escala, escala);
    }
  }
}

function abrirApoiar() {
  document.querySelectorAll('.modal-fundo').forEach((el) => el.remove());
  const apoio = config.apoio || {};
  const fundo = document.createElement('div');
  fundo.className = 'modal-fundo';
  const caixa = document.createElement('div');
  caixa.className = 'modal-caixa';
  const h = document.createElement('h2');
  h.textContent = 'Apoie o Atlas do Exilado';
  caixa.appendChild(h);
  const fechar = () => fundo.remove();
  fundo.addEventListener('click', (e) => { if (e.target === fundo) fechar(); });
  const payload = apoio.pixChave ? montarPayloadPix({ chave: apoio.pixChave, nome: apoio.nome, cidade: apoio.cidade }) : null;
  if (!payload) {
    const p = document.createElement('p');
    p.className = 'texto-fraco';
    p.textContent = 'Apoio em configuração: a chave Pix ainda não foi cadastrada. Quando estiver, o QR aparece aqui.';
    caixa.appendChild(p);
  } else {
    const p = document.createElement('p');
    p.textContent = 'O Atlas é gratuito e continua sendo. Se ele te ajuda em Wraeclast e você quiser retribuir, qualquer valor pelo Pix abaixo é bem-vindo — é ajuda de verdade, sem nada em troca dentro do jogo.';
    caixa.appendChild(p);
    const canvas = document.createElement('canvas');
    canvas.className = 'qr-canvas';
    try {
      desenharQr(canvas, gerarMatrizQr(payload));
      caixa.appendChild(canvas);
    } catch {
      const erro = document.createElement('p');
      erro.className = 'texto-fraco';
      erro.textContent = 'Não consegui desenhar o QR agora; use o botão de copiar o código Pix.';
      caixa.appendChild(erro);
    }
    if (apoio.nome) {
      const nome = document.createElement('p');
      nome.className = 'qr-nome';
      nome.textContent = apoio.nome;
      caixa.appendChild(nome);
    }
    const chave = document.createElement('p');
    chave.className = 'qr-chave';
    chave.textContent = 'Chave Pix: ' + apoio.pixChave;
    caixa.appendChild(chave);
    const btnCopiar = document.createElement('button');
    btnCopiar.type = 'button';
    btnCopiar.className = 'btn';
    btnCopiar.textContent = 'Copiar código Pix';
    btnCopiar.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(payload);
        mostrarAviso('Código Pix copiado. É só colar no seu banco.');
      } catch {
        mostrarAviso('Não consegui copiar automaticamente.');
      }
    });
    caixa.appendChild(btnCopiar);
  }
  const btnX = document.createElement('button');
  btnX.type = 'button';
  btnX.className = 'btn modal-fechar';
  btnX.textContent = 'Fechar';
  btnX.addEventListener('click', fechar);
  caixa.appendChild(btnX);
  fundo.appendChild(caixa);
  document.body.appendChild(fundo);
}

document.getElementById('btn-apoiar').addEventListener('click', abrirApoiar);

ligaEl.addEventListener('change', async () => {
  const ligaAnterior = (configRemota && configRemota.liga) || config.liga;
  config.liga = ligaEl.value;
  const salvou = await salvarConfig();
  if (!salvou) {
    // B39 (auditoria 2): sem confirmacao de gravacao, a selecao
    // EFETIVA volta para a liga anterior — nunca anunciar
    // 'Liga salva' depois de um salvamento recusado.
    config.liga = ligaAnterior;
    ligaEl.value = ligaAnterior;
    mostrarAviso('Não consegui salvar a troca de liga — continua valendo ' + ligaAnterior + '.');
    return;
  }
  mostrarAviso('Liga salva: ' + config.liga);
  if (secaoAtual === 'bau') paginaBau(); // A24: o Bau aberto nao fica na liga antiga
});

async function iniciar() {
  if (window.atlas) {
    let migracao = null;
    try {
      const antiga = localStorage.getItem('atlas-config');
      if (antiga) migracao = { config: JSON.parse(antiga) };
    } catch {}
    let migrouCompleta = false;
    try {
      if (migracao) {
        // B25: a origem legada so e descartada quando o processo
        // principal confirma migracao COMPLETA; migracao vazia ou
        // parcial preserva a origem para recuperacao.
        const rMig = await window.atlas.migrar(migracao);
        config = (rMig && rMig.config) || await window.atlas.obterConfig();
        migrouCompleta = !!(rMig && rMig.completa);
      } else {
        config = await window.atlas.obterConfig();
      }
    } catch {}
    if (migracao && migrouCompleta) { try { localStorage.removeItem('atlas-config'); } catch {} }
    configRemota = JSON.parse(JSON.stringify(config));
    carregarLigas();
    window.atlas.aoConfig((nova) => {
      const ligaAntes = config.liga;
      config = nova;
      configRemota = JSON.parse(JSON.stringify(nova));
      aplicarConfig();
      if (secaoAtual === 'equipamento') paginaEquipamento();
      if (secaoAtual === 'inicio') paginaInicio();
      if (secaoAtual === 'bau' && nova.liga !== ligaAntes) paginaBau();
    });
    window.atlas.aoNavegar((secao) => irPara(secao));
    // Sons dos paineis (0.30.0): quando a janelinha nao pode tocar
    // (contexto de audio suspenso, sem gesto nela), o processo
    // principal reenvia o evento para ca e a janela principal toca —
    // ela ja recebeu os gestos do Weslley usando o Atlas.
    if (window.atlas.aoSom) window.atlas.aoSom((t) => tocarSomApp(t === 'erro' ? 'erro' : 'ok'));
    // Captura do Bau pelo atalho global (0.43.0): o processo
    // principal captura com o jogo em foco e manda o texto para ca;
    // a ingestao e a mesma da tela do Bau (ingerirCapturaBau).
    if (window.atlas.aoCapturaBau) window.atlas.aoCapturaBau(async (d) => {
      const r = await ingerirCapturaBau(d && d.texto);
      tocarSomApp(r.ok ? 'ok' : 'erro');
      mostrarAviso(r.msg);
      if (secaoAtual === 'bau') paginaBau();
    });
    // Leitura em massa do Bau (0.44.0; revisao ACUMULADA na
    // 0.44.1): o processo principal fotografa a tela e le as
    // moedas; aqui a leitura entra na REVISAO da aba Bau — se ja
    // houver uma revisao aberta, a nova leitura se FUNDE nela
    // (o que ela leu substitui; o que nao cobriu mantem o que a
    // revisao ja tinha, inclusive o que ele digitou). Nada entra
    // na mesa sem a confirmacao dele. Erro de leitura NAO fecha
    // uma revisao aberta: so avisa.
    if (window.atlas.aoLeituraBau) window.atlas.aoLeituraBau((r) => {
      if (r && r.ok && r.leitura) {
        // B60: a leitura funde no rascunho DA LIGA ATUAL — um
        // rascunho aberto em outra liga nunca recebe estes numeros.
        const aberta = revisaoAtual();
        const jaAberta = !!(aberta && !aberta.erro && aberta.valores);
        if (jaAberta) colherDigitadosRevisao();
        definirRevisao(fundirLeituraBau(jaAberta ? aberta : null, r.leitura));
        tocarSomApp('ok');
        irPara('bau');
        mostrarAviso(jaAberta
          ? 'Nova leitura somada à revisão aberta: o que ela leu atualiza a revisão; o que ela não cobriu mantém o que já estava — e o que você digitou continua valendo. Confirme quando terminar.'
          : 'Leitura do baú pronta: confira as quantidades na revisão antes de confirmar.');
      } else {
        const erro = (r && r.erro) || 'Não consegui ler a tela do baú agora.';
        tocarSomApp('erro');
        const aberta = revisaoAtual();
        if (aberta && !aberta.erro && aberta.valores) {
          mostrarAviso(erro + ' A revisão que estava aberta foi mantida.');
          irPara('bau');
        } else {
          definirRevisao({ erro });
          irPara('bau');
        }
      }
    });
    // Atividade de mouse (0.32.0): clique ou rodinha na janela
    // principal avisam o processo principal (no maximo 1x a cada
    // 3s) — e assim que o modo Automatico sabe que o ultimo input
    // foi o mouse (quem joga so de mouse, clique para mover).
    let ultimoReporteMouse = 0;
    const relatarMouse = () => {
      if (Date.now() - ultimoReporteMouse < 3000) return;
      ultimoReporteMouse = Date.now();
      try { if (window.atlas.atividadeMouse) window.atlas.atividadeMouse(); } catch {}
    };
    window.addEventListener('mousedown', relatarMouse);
    window.addEventListener('wheel', relatarMouse, { passive: true });
    // L3 do controle (0.30.0): a janela principal tambem escuta o
    // clique do analogico esquerdo (botao 10) e o trata como o
    // atalho de equipamento. Com o jogo em foco, quem enxerga o
    // controle de forma confiavel e a sobreposicao da sessao; esta
    // escuta cobre o Atlas visivel. O processo principal decide.
    let l3Ant = false;
    setInterval(() => {
      if (config.modoJogo === 'teclado' || config.modoJogo === 'mouse') return;
      try {
        const pads = navigator.getGamepads ? navigator.getGamepads() : [];
        for (const p of pads) {
          if (!p || !p.connected) continue;
          const fam = detectarFamiliaPad(p);
          if (fam !== familiaPad) { familiaPad = fam; atualizarIlustracaoControle(); }
          const atual = !!(p.buttons && p.buttons[10] && p.buttons[10].pressed);
          if (atual && !l3Ant && window.atlas.acaoControle) window.atlas.acaoControle('l3');
          l3Ant = atual;
          break;
        }
      } catch {}
    }, 100);
  }
  if (config.abaInicial) secaoAtual = normalizarSecao(config.abaInicial);
  if (!SECOES.some((s) => s.id === secaoAtual)) secaoAtual = 'inicio';
  aplicarConfig();
  montarMenu();
  renderizar();
  // 0.43.0: sem alerta de campanha na abertura do Atlas. O aviso
  // so aparece quando o jogo entra numa area de campanha com
  // recompensa pendente (evento jogo:area, abaixo) — abrir o Atlas
  // com o personagem em mapas ou no refugio nao dispara mais nada.
  // Alerta da campanha guiado pelo Client.txt (0.28.0): quando o jogo
  // entra numa area do bloco de ato da pendencia (ou alem), o aviso
  // reaparece — mesmo comportamento do programa de referencia.
  if (window.atlas.aoMudarArea) {
    window.atlas.aoMudarArea((d) => {
      if (!d || !d.ato || config.alertaCampanha === false) return;
      const pend = primeiroBlocoPendente();
      if (pend && d.ato >= pend) verificarAlertaCampanha();
    });
  }
  // Busca universal (Ctrl+K) e botao no topo (0.26.0)
  window.addEventListener('keydown', (ev) => {
    if ((ev.ctrlKey || ev.metaKey) && (ev.key === 'k' || ev.key === 'K')) { ev.preventDefault(); abrirPaleta(); }
  });
  const topo = document.getElementById('topbar');
  if (topo && !document.getElementById('btn-busca')) {
    const btnBusca = document.createElement('button');
    btnBusca.id = 'btn-busca';
    btnBusca.type = 'button';
    btnBusca.className = 'btn';
    btnBusca.textContent = 'Buscar (Ctrl+K)';
    btnBusca.addEventListener('click', () => abrirPaleta());
    topo.insertBefore(btnBusca, topo.querySelector('.liga') || null);
  }
  // Navegacao pelas abas: Alt+1..7, setas quando o menu esta focado
  // e LB/RB do controle (0.27.0)
  window.addEventListener('keydown', (ev) => {
    if (ev.altKey && /^[1-7]$/.test(ev.key)) {
      const s = SECOES[Number(ev.key) - 1];
      if (s) { ev.preventDefault(); irPara(s.id); }
    }
    if ((ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') && document.activeElement && document.activeElement.parentElement === menuEl) {
      const botoes = [...menuEl.querySelectorAll('button')];
      const i = botoes.indexOf(document.activeElement);
      const prox = botoes[(i + (ev.key === 'ArrowRight' ? 1 : -1) + botoes.length) % botoes.length];
      if (prox) { prox.focus(); prox.click(); }
    }
  });
  let padLB = false;
  let padRB = false;
  setInterval(() => {
    if (!document.hasFocus() || config.modoJogo === 'teclado' || config.modoJogo === 'mouse') return;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads && [...pads].find((p) => p && p.connected);
    if (!pad) return;
    const lb = !!(pad.buttons[4] && pad.buttons[4].pressed);
    const rb = !!(pad.buttons[5] && pad.buttons[5].pressed);
    if ((lb && !padLB) || (rb && !padRB)) {
      const i = SECOES.findIndex((s) => s.id === secaoAtual);
      const prox = SECOES[(i + (rb ? 1 : -1) + SECOES.length) % SECOES.length];
      if (prox) irPara(prox.id);
    }
    padLB = lb;
    padRB = rb;
  }, 130);
  // Primeiro uso guiado: so na primeira abertura
  if (!config.primeiroUsoFeito) setTimeout(() => mostrarPrimeiroUso(), 600);
  // Verificacao automatica de atualizacao (discreta, uma vez por abertura)
  if (window.atlas && window.atlas.verificarAtualizacao) {
    setTimeout(async () => {
      let r = null;
      try { r = await window.atlas.verificarAtualizacao(); } catch {}
      if (r && r.ok && r.temNova) mostrarAviso('Tem versão nova do Atlas: ' + r.versaoNova + '. Veja em Configurações → Sobre.');
    }, 15000);
  }
  // Alertas de preco: uma conferencia depois da abertura
  if ((config.alertas || []).length) setTimeout(() => { verificarAlertasPreco(); }, 25000);
}

// Caixa de descrição das opções (tema PoE 2): ao passar o mouse sobre uma
// opção com data-desc, mostra ao lado para que ela serve, como no jogo.
const descCaixa = document.createElement('div');
descCaixa.id = 'desc-opcao';
document.body.appendChild(descCaixa);
document.addEventListener('mouseover', (e) => {
  if (document.documentElement.dataset.theme !== 'poe2') { descCaixa.classList.remove('visivel'); return; }
  const alvo = (e.target && e.target.closest) ? e.target.closest('[data-desc]') : null;
  if (!alvo) { descCaixa.classList.remove('visivel'); return; }
  descCaixa.textContent = alvo.getAttribute('data-desc');
  const r = alvo.getBoundingClientRect();
  descCaixa.style.width = Math.min(440, Math.max(240, r.width)) + 'px';
  descCaixa.style.left = r.left + 'px';
  descCaixa.classList.add('visivel');
  const altura = descCaixa.offsetHeight || 90;
  let top = r.bottom + 8;
  if (top + altura > window.innerHeight - 10) top = Math.max(10, r.top - altura - 8);
  descCaixa.style.top = top + 'px';
});
document.addEventListener('mouseleave', () => descCaixa.classList.remove('visivel'));

iniciar();
