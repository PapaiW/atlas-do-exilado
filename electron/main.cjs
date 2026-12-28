const { app, BrowserWindow, globalShortcut, ipcMain, clipboard, screen, Menu, shell, dialog, Notification } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { exec, spawn } = require('node:child_process');
const { StringDecoder } = require('node:string_decoder');
const { autoUpdater } = require('electron-updater');

const RAIZ = path.join(__dirname, '..');
const VERSAO = '1.0.0';
const VERSAO_ROTULO = '1.0 Beta';
const ICONE = path.join(RAIZ, 'assets', 'icone.ico');

const PADRAO = {
  tema: 'poe2',
  animacoes: true,
  atualizacaoAutomatica: true,
  fonte: 100,
  opacidade: 100,
  liga: 'Conquerors of Wraeclast',
  atalhos: { preco: 'Alt+E', dps: 'Alt+Q', equipamento: 'Alt+W' },
  apoio: { pixChave: 'b5bace04-0b89-4458-ad9e-80ad38e14cd3', nome: 'WESLEY ADRIANO', cidade: 'Guarulhos' },
  equipamentos: [],
  builds: [],
  janela: null,
  campanhaMarcados: {},
  metaCaos: 75
};

function caminhoConfig() {
  return path.join(app.getPath('userData'), 'atlas-config.json');
}

function mesclar(dados) {
  const base = JSON.parse(JSON.stringify(PADRAO));
  if (!dados || typeof dados !== 'object') return base;
  const saida = { ...base, ...dados };
  saida.atalhos = { ...base.atalhos, ...(dados.atalhos || {}) };
  saida.apoio = { ...base.apoio, ...(dados.apoio || {}) };
  saida.equipamentos = Array.isArray(dados.equipamentos) ? dados.equipamentos : [];
  saida.builds = Array.isArray(dados.builds) ? dados.builds : [];
  saida.janela = (dados.janela && Number.isFinite(dados.janela.width)) ? dados.janela : null;
  saida.campanhaMarcados = (dados.campanhaMarcados && typeof dados.campanhaMarcados === 'object') ? dados.campanhaMarcados : {};
  saida.modoJogo = ['automatico', 'controle', 'teclado', 'mouse'].includes(dados.modoJogo) ? dados.modoJogo : 'automatico';
  return saida;
}

let estadoConfig = 'nova'; // 'nova' | 'ok' | 'corrompida' (A01)
// 0.42.0 (auditoria cruzada): QUALQUER falha de leitura — nao so o
// JSON invalido — preserva uma copia .invalida-<instante> do arquivo
// real, para a config do usuario nunca sumir sem rede de seguranca.
let copiaResgateConfig = ''; // caminho da copia .invalida-* confirmada (B01)
function preservarConfigInvalida(motivo) {
  try {
    const copia = caminhoConfig() + '.invalida-' + new Date().toISOString().replace(/[:.]/g, '-');
    fs.copyFileSync(caminhoConfig(), copia);
    console.error('Atlas: configuracao preservada (' + motivo + '), copia em ' + copia);
    copiaResgateConfig = copia;
    return copia;
  } catch { return ''; }
}
function carregarConfig() {
  let bruto;
  try {
    bruto = fs.readFileSync(caminhoConfig(), 'utf8');
  } catch (e) {
    if (e && e.code === 'ENOENT') { estadoConfig = 'nova'; return mesclar(null); }
    estadoConfig = 'corrompida';
    preservarConfigInvalida('falha de leitura: ' + (e && e.message));
    try { console.error('Atlas: nao consegui ler a configuracao: ' + (e && e.message)); } catch {}
    return mesclar(null);
  }
  try {
    const dados = JSON.parse(bruto);
    if (!dados || typeof dados !== 'object' || Array.isArray(dados)) throw new Error('a configuracao nao e um objeto');
    const cfg = mesclar(dados);
    cfg.apoio = JSON.parse(JSON.stringify(PADRAO.apoio)); // A03: a chave do Apoiar e fixa no app
    estadoConfig = 'ok';
    return cfg;
  } catch (e) {
    estadoConfig = 'corrompida';
    preservarConfigInvalida('configuracao invalida: ' + e.message);
    return mesclar(null);
  }
}

let config = carregarConfig();

// 0.46.0: expurgo unico dos campos da antiga aba Bau, removida
// nesta versao. Configs anteriores guardavam bau, bauMesas,
// bauLeituras, bauHistorico e os atalhos bau/bauLeitura; como o
// mesclar preserva campos desconhecidos, sem este expurgo eles
// ficariam orfaos no arquivo para sempre. Apaga uma vez e regrava;
// nas proximas aberturas as chaves ja nao existem e nada acontece.
(function expurgarCamposDoBau() {
  if (estadoConfig !== 'ok') return;
  let mexeu = false;
  for (const campo of ['bau', 'bauMesas', 'bauLeituras', 'bauHistorico']) {
    if (campo in config) { delete config[campo]; mexeu = true; }
  }
  if (config.atalhos) {
    for (const acao of ['bau', 'bauLeitura']) {
      if (acao in config.atalhos) { delete config.atalhos[acao]; mexeu = true; }
    }
  }
  if (mexeu) { try { salvarConfigAgora(); } catch {} }
})();
let janelaPrincipal = null;
let encerrandoApp = false; // A12: politica de saida unica
const paineis = {};

// Gravacao atomica (A01): temporario na mesma pasta, .bak da ultima
// versao valida e substituicao no fim. salvarConfig() e a versao
// tolerante (uso interno); salvarConfigEstrito() lanca o erro para
// a interface saber que NAO salvou.
function salvarConfigAgora() {
  // B01 (auditoria 2): com a config marcada 'corrompida', NENHUMA
  // via de gravacao — nem a estrita — pode substituir o arquivo
  // real sem uma copia de resgate CONFIRMADA em disco. Se a copia
  // feita na leitura falhou, tenta de novo agora; se continuar
  // impossivel, a gravacao e recusada (o chamador recebe o erro)
  // em vez de apagar o ultimo perfil recuperavel em silencio.
  if (estadoConfig === 'corrompida') {
    if (!copiaResgateConfig || !fs.existsSync(copiaResgateConfig)) {
      if (!preservarConfigInvalida('resgate antes de regravar sobre config corrompida')) {
        throw new Error('A configuração atual não pôde ser lida e a cópia de segurança dela falhou — nada foi sobrescrito.');
      }
    }
  }
  const destino = caminhoConfig();
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  const texto = JSON.stringify(config, null, 2);
  JSON.parse(texto); // valida antes de gravar
  const tmp = destino + '.tmp';
  fs.writeFileSync(tmp, texto, 'utf8');
  try { if (fs.existsSync(destino) && estadoConfig !== 'corrompida') fs.copyFileSync(destino, destino + '.bak'); } catch {}
  fs.renameSync(tmp, destino);
  if (estadoConfig === 'corrompida') { estadoConfig = 'ok'; avisouSalvarCorrompida = false; }
}
let avisouSalvarCorrompida = false;
function salvarConfig() {
  // 0.42.0 (auditoria cruzada): com a config marcada 'corrompida', os
  // salvamentos AUTOMATICOS (bounds da janela, will-quit e afins) NAO
  // sobrescrevem o arquivo real — ele fica preservado (a copia
  // .invalida-* foi feita na leitura) ate um salvamento estrito, que
  // faz backup antes, conseguir gravar uma config valida de novo.
  if (estadoConfig === 'corrompida') {
    if (!avisouSalvarCorrompida) {
      avisouSalvarCorrompida = true;
      try { registrarPreco('config | salvamento automatico pulado: arquivo de configuracao invalido preservado'); } catch {}
    }
    return false;
  }
  try { salvarConfigAgora(); return true; }
  catch (e) { try { console.error('Atlas: FALHA ao salvar a configuracao: ' + (e && e.message)); } catch {} return false; }
}
function salvarConfigEstrito() { salvarConfigAgora(); }

// 0.42.0 (auditoria cruzada): as operacoes de dados (equipamentos,
// builds, limpeza, remarcacao, inicio com Windows) salvavam no
// modo tolerante e devolviam sucesso mesmo quando a gravacao falhava
// — a tela confirmava e o dado sumia no restart. Agora elas usam o
// salvamento estrito com foto/restauracao dos campos de dados: se
// gravar falhar, a alteracao e desfeita na memoria e o erro sobe
// para a interface avisar em vez de confirmar.
const CAMPOS_DADOS = ['equipamentos', 'builds', 'campanhaMarcados', 'iniciarComWindows'];
function fotoDados() {
  const f = {};
  for (const c of CAMPOS_DADOS) f[c] = config[c] === undefined ? undefined : JSON.parse(JSON.stringify(config[c]));
  return f;
}
function restaurarDados(f) {
  for (const c of CAMPOS_DADOS) {
    if (f[c] === undefined) delete config[c];
    else config[c] = f[c];
  }
}
function salvarDadosEstrito(foto) {
  try { salvarConfigEstrito(); return true; }
  catch (e) {
    restaurarDados(foto);
    try { registrarPreco('dados | FALHA ao salvar (' + (e && e.message) + ') — alteracao desfeita'); } catch {}
    return false;
  }
}
const ERRO_SALVAR_DADOS = 'Não consegui salvar essa alteração no disco agora — ela foi desfeita para não se perder no próximo início.';

function difundirConfig() {
  const envio = { ...config, modoEfetivo: modoEntradaEfetivo(), xinputAtivo: xinputDisponivel() };
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send('config:atualizada', envio);
  }
}

function difundirEquipamentos() {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send('equipamentos:atualizados', config.equipamentos);
  }
}

/* ================= Log de consultas de preco ================= */
function caminhoLog() {
  return path.join(app.getPath('userData'), 'atlas-precos.log');
}

function registrarPreco(msg) {
  try {
    fs.mkdirSync(path.dirname(caminhoLog()), { recursive: true });
    fs.appendFileSync(caminhoLog(), new Date().toISOString() + ' ' + msg + '\n', 'utf8');
  } catch {}
}

/* ================= Captura do item (Ctrl+C sobre o item no jogo) ================= */
// Captura validada (A06/A07): um unico processo PowerShell registra
// o numero de sequencia da area de transferencia do Windows, manda
// o Ctrl+C e espera a sequencia MUDAR (limite de 1,5s) antes de ler
// o texto. Se nada mudou, o jogo nao copiou nada (mouse fora de um
// item, outra janela em foco) e o resultado e '' — NUNCA o texto
// velho que ja estava na area. Nada e limpo nem restaurado por nos:
// a area de transferencia do usuario nao e tocada (A07). Todas as
// capturas passam por uma fila unica, para dois Ctrl+C nao se
// atropelarem.
let filaCaptura = Promise.resolve();
function capturarTextoValidado() {
  const tarefa = filaCaptura.then(() => capturarTextoValidadoAgora());
  filaCaptura = tarefa.then(() => {}, () => {});
  return tarefa;
}
function capturarTextoValidadoAgora() {
  return new Promise((resolve) => {
    const ps = [
      "$ErrorActionPreference='SilentlyContinue'",
      "Add-Type -Namespace WinAtlas -Name Cb -MemberDefinition '[DllImport(\"user32.dll\")] public static extern uint GetClipboardSequenceNumber(); [DllImport(\"user32.dll\")] public static extern System.IntPtr GetForegroundWindow();'",
      '[Console]::OutputEncoding=[System.Text.Encoding]::UTF8',
      '$antes=[WinAtlas.Cb]::GetClipboardSequenceNumber()',
      // B06 (auditoria 2): o SendKeys vai para a janela ATIVA —
      // registra QUAL janela estava em foco antes do Ctrl+C e so
      // entrega o texto se a MESMA janela continuar em foco no
      // fim. Se o foco trocou no meio (ele alt-tabou, outro app
      // respondeu ao Ctrl+C), o texto pode ser de outro programa
      // e a captura e descartada.
      '$janelaAntes=[WinAtlas.Cb]::GetForegroundWindow()',
      "(New-Object -ComObject WScript.Shell).SendKeys('^c')",
      '$limite=[DateTime]::UtcNow.AddMilliseconds(1500)',
      '$mudou=$false',
      'while([DateTime]::UtcNow -lt $limite){ if([WinAtlas.Cb]::GetClipboardSequenceNumber() -ne $antes){ $mudou=$true; break }; Start-Sleep -Milliseconds 50 }',
      'if($mudou){ Start-Sleep -Milliseconds 80; if([WinAtlas.Cb]::GetForegroundWindow() -eq $janelaAntes){ $t=Get-Clipboard -Raw -Format Text; if($t){ [Console]::Out.Write($t) } } }'
    ].join('; ');
    exec('powershell -NoProfile -Command "' + ps.replace(/"/g, '\\"') + '"', { windowsHide: true, timeout: 6000, maxBuffer: 1024 * 1024 }, (err, stdout) => {
      resolve(err ? '' : String(stdout || ''));
    });
  });
}
// B06: antes de CONSUMIR o texto capturado, ele precisa ter a
// cara de um item do jogo (cabecalho de classe/raridade do texto
// que o proprio jogo copia). Texto de outro aplicativo que por
// acaso respondeu ao Ctrl+C nao vira item, preco nem captura.
function textoPareceItem(texto) {
  const t = String(texto || '');
  if (t.length < 20) return false;
  return /(Item Class|Classe de Item|Rarity|Raridade)\s*:/.test(t);
}
function capturarItem() {
  return capturarTextoValidado().then((t) => (textoPareceItem(t) ? t : ''));
}

/* ============ Preco: metodo do trade oficial (trade2) ============ */
// Metodo implementado do zero a partir do estudo de como a precificacao
// por comparacao funciona: a fonte de preco de ITEM e a API publica do
// site oficial de trade do PoE 2 (trade2). Os catalogos publicos da
// propria API (data/items com as bases e data/stats com os modificadores
// e seus IDs) sao baixados nos dominios br (textos em portugues, iguais
// aos do jogo) e www (ingles). Ao precificar: identifica a base do item
// no catalogo, casa cada modificador do texto copiado com o ID do
// catalogo e busca anuncios parecidos: unico por nome+base; raro pela
// base + modificadores com minimo de 90% do valor rolado; se nada volta,
// relaxa para "pelo menos N-1 modificadores" (grupo count). A
// apresentacao e a mediana do grupo de moeda com mais anuncios, SEM
// converter moedas, com faixa min-max e quantidade. Sem poe.ninja.
const DOMINIOS = { br: 'https://br.pathofexile.com', en: 'https://www.pathofexile.com' };
const UA = { 'User-Agent': 'AtlasDoExilado/' + VERSAO };
let catalogos = null;
let catalogosPromessa = null;

function normTxt(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function caminhoCatalogos() {
  return path.join(app.getPath('userData'), 'atlas-catalogos.json');
}

function caminhoLigas() {
  return path.join(app.getPath('userData'), 'atlas-ligas.json');
}

// Lista COMPLETA e atual das ligas do PoE2 (0.27.1): vem do endpoint
// oficial de ligas da mesma API de trade que o app ja consulta para
// os catalogos (data/leagues), com cache de 24h em disco. Sem rede,
// vale o cache; sem cache, a lista embutida com todas as ligas
// vigentes (conferida no endpoint oficial em 2026-12-27).
const LIGAS_RESERVA = ['Conquerors of Wraeclast', 'HC Conquerors of Wraeclast', 'Standard', 'Hardcore'];
let ligasCache = null;
async function obterLigas() {
  if (ligasCache) return ligasCache;
  try {
    const salvo = JSON.parse(fs.readFileSync(caminhoLigas(), 'utf8'));
    if (salvo && salvo.quando && Date.now() - salvo.quando < 24 * 60 * 60 * 1000 && Array.isArray(salvo.ligas) && salvo.ligas.length) {
      ligasCache = salvo.ligas;
      return ligasCache;
    }
  } catch {}
  try {
    const dados = await baixarJson(DOMINIOS.br + '/api/trade2/data/leagues');
    const ligas = (dados.result || []).filter((l) => l && l.id).map((l) => l.id);
    if (ligas.length) {
      ligasCache = ligas;
      try {
        fs.mkdirSync(path.dirname(caminhoLigas()), { recursive: true });
        fs.writeFileSync(caminhoLigas(), JSON.stringify({ quando: Date.now(), ligas }), 'utf8');
      } catch {}
      return ligasCache;
    }
  } catch {}
  ligasCache = LIGAS_RESERVA.slice();
  return ligasCache;
}

async function baixarJson(url) {
  const resp = await fetch(url, { headers: UA });
  if (!resp.ok) throw new Error('catalogo HTTP ' + resp.status + ' em ' + url);
  return resp.json();
}

function padraoParaRegex(texto) {
  // O catalogo marca a variante no fim do texto: "(Local)" para o
  // modificador local de armas/armaduras e "(Global)" para o global.
  // A linha do item no jogo NAO traz essa marca — quem decide a variante
  // e a classe do item (metodo estudado: local p/ armas e armaduras,
  // global p/ acessorios). O sufixo sai do padrao e vira etiqueta.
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
  const bases = new Map(); // texto normalizado (tipo ou nome) -> [{tipo, nome, dominio, unico}]
  const adicionar = (chave, valor) => {
    if (!chave) return;
    if (!bases.has(chave)) bases.set(chave, []);
    bases.get(chave).push(valor);
  };
  for (const dominio of ['br', 'en']) {
    const items = dominio === 'br' ? bruto.itemsBr : bruto.itemsEn;
    for (const grupo of (items.result || [])) {
      for (const e of (grupo.entries || [])) {
        if (!e.type) continue;
        if (e.name) {
          adicionar(normTxt(e.name), { tipo: e.type, nome: e.name, dominio, unico: true });
          adicionar(normTxt(e.type), { tipo: e.type, nome: null, dominio, unico: false });
        } else {
          adicionar(normTxt(e.type), { tipo: e.type, nome: null, dominio, unico: false });
        }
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

async function obterCatalogos() {
  if (catalogos) return catalogos;
  if (catalogosPromessa) return catalogosPromessa;
  catalogosPromessa = (async () => {
    let bruto = null;
    try {
      const salvo = JSON.parse(fs.readFileSync(caminhoCatalogos(), 'utf8'));
      if (salvo && salvo.quando && Date.now() - salvo.quando < 24 * 60 * 60 * 1000 && salvo.itemsBr) bruto = salvo;
    } catch {}
    if (!bruto) {
      const [itemsBr, itemsEn, statsBr, statsEn] = await Promise.all([
        baixarJson(DOMINIOS.br + '/api/trade2/data/items'),
        baixarJson(DOMINIOS.en + '/api/trade2/data/items'),
        baixarJson(DOMINIOS.br + '/api/trade2/data/stats'),
        baixarJson(DOMINIOS.en + '/api/trade2/data/stats')
      ]);
      bruto = { quando: Date.now(), itemsBr, itemsEn, statsBr, statsEn };
      try {
        fs.mkdirSync(path.dirname(caminhoCatalogos()), { recursive: true });
        fs.writeFileSync(caminhoCatalogos(), JSON.stringify(bruto), 'utf8');
      } catch {}
      registrarPreco('catalogos baixados da API de trade');
    } else {
      registrarPreco('catalogos do cache em disco');
    }
    catalogos = montarIndices(bruto);
    registrarPreco('indices prontos: ' + catalogos.bases.size + ' bases/nomes, ' + catalogos.padroes.length + ' padroes de modificadores');
    return catalogos;
  })();
  try {
    return await catalogosPromessa;
  } finally {
    catalogosPromessa = null;
  }
}

function casarModificador(linha, prefereLocal) {
  // Formato avancado do jogo (descricoes avancadas ligadas): os valores
  // trazem a faixa do tier entre parenteses colada no numero —
  // "41(35-44)%", "+82(73-97)", "10(9-13) a 16(14-22)". Sem remover
  // essas faixas, NENHUM modificador casava com o catalogo (causa raiz
  // do "0 de 13 modificadores" da Fome Matanca nas versoes 0.3.x,
  // provada com o texto real copiado do jogo em 27/12). Remove as
  // faixas numericas e qualquer sufixo "(...)" no fim da linha.
  let l = String(linha || '').trim()
    .replace(/\(\d+(?:[.,]\d+)?-\d+(?:[.,]\d+)?\)/g, '')
    .replace(/\s*\([^)]*\)\s*$/, '').replace(/^\+/, '').trim();
  if (!l || !/[0-9]/.test(l)) return null;
  // O jogo escreve "+100 em todos os Atributos", mas o catalogo do trade
  // traz o mesmo modificador como "# a todos os atributos": normaliza a
  // linha do item para a forma do catalogo antes de casar.
  const norm = normTxt(l).replace(/ em todos os /g, ' a todos os ');
  // Quando o mesmo texto existe em variante local e global, a classe do
  // item desempata: arma/armadura -> local; acessorio e demais -> global
  // (a variante sem marcacao no catalogo conta como a padrao do seu tipo).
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

/* ============ Fila, ritmo e retomada das chamadas ao trade (0.3.2) ============ */
// A API do trade limita por IP (regra mais apertada vista nos
// cabecalhos: 5 buscas a cada 10s). Na 0.3.1 cada clique disparava as
// buscas dos niveis de relaxamento a ~300ms uma da outra, sem fila
// entre itens: 3 itens seguidos estouravam o limite e a API respondia
// 429 com penalidade crescente (60s, depois 600s) — log de 27/12
// 02:14 e 02:23. Agora TODA chamada ao trade passa por uma fila
// serial (uma por vez), com ritmo minimo entre chamadas calculado
// para ficar abaixo do limite, leitura dos cabecalhos
// X-Rate-Limit-Ip/X-Rate-Limit-Ip-State para respeitar a janela, e
// retomada automatica no 429: espera o Retry-After e repete a MESMA
// chamada, avisando o painel ('pausa') em vez de virar erro final.
const ESPERA_BUSCA_MS = 2600;  // entre buscas (POST): abaixo de 5 por 10s
const ESPERA_FETCH_MS = 800;   // entre fetches (GET): limite proprio, mais folgado
const MAX_TENTATIVAS_429 = 12; // retomadas automaticas antes de desistir
let cadeiaTrade = Promise.resolve();
let proximaBuscaEm = 0;
let proximoFetchEm = 0;
let pausaTradeAte = 0;
let regrasTradeIp = '';
let avisarStatusTrade = null;

function definirAvisoStatus(fn) { avisarStatusTrade = typeof fn === 'function' ? fn : null; }
function avisarTrade(estado, info) {
  try { if (avisarStatusTrade) avisarStatusTrade(estado, info || {}); } catch {}
}
function dormirMs(ms) { return new Promise((r) => setTimeout(r, ms)); }

function interpretarEstadoTrade(resp) {
  const regras = resp.headers.get('x-rate-limit-ip');
  const estado = resp.headers.get('x-rate-limit-ip-state');
  if (regras) regrasTradeIp = regras;
  if (!estado || !regrasTradeIp) return;
  // estado por regra: "contagem:janela:penalidade". Se a contagem
  // alcancou o limite da regra, novas chamadas esperam a penalidade
  // (ou a janela, se a penalidade vier zerada).
  const listaRegras = regrasTradeIp.split(',').map((s) => s.trim()).filter(Boolean)
    .map((s) => { const p = s.split(':').map(Number); return { lim: p[0], jan: p[1] }; });
  for (const parte of estado.split(',')) {
    const p = parte.trim().split(':').map(Number);
    if (p.length < 2) continue;
    const regra = listaRegras.find((r) => r.jan === p[1]);
    if (regra && p[0] >= regra.lim) {
      const esperaS = p[2] > 0 ? p[2] : Math.min(p[1], 10);
      const ate = Date.now() + esperaS * 1000;
      if (ate > pausaTradeAte) {
        pausaTradeAte = ate;
        registrarPreco('ritmo: janela de ' + p[1] + 's no limite (' + p[0] + '/' + regra.lim + '); segurando novas chamadas por ~' + esperaS + 's');
      }
    }
  }
}

async function aguardarRitmo(ehBusca) {
  for (;;) {
    const agora = Date.now();
    const alvoRitmo = ehBusca ? proximaBuscaEm : proximoFetchEm;
    const alvo = Math.max(alvoRitmo, pausaTradeAte);
    const falta = alvo - agora;
    if (falta <= 0) break;
    if (pausaTradeAte > agora + 1500) avisarTrade('pausa', { segundos: Math.ceil((pausaTradeAte - agora) / 1000) });
    await dormirMs(Math.min(falta, 1000));
  }
  const agora = Date.now();
  if (ehBusca) proximaBuscaEm = agora + ESPERA_BUSCA_MS;
  else proximoFetchEm = agora + ESPERA_FETCH_MS;
}

async function chamadaTradeInterna(url, opts) {
  const ehBusca = !!opts && String(opts.method || 'GET').toUpperCase() === 'POST';
  let tentativa = 0;
  for (;;) {
    tentativa++;
    await aguardarRitmo(ehBusca);
    const resp = await fetch(url, opts);
    registrarPreco('trade ' + ((opts && opts.method) || 'GET') + ' ' + url.replace(/^https:\/\/[^/]+/, '') + ' -> ' + resp.status +
      ' | limite-ip: ' + (resp.headers.get('x-rate-limit-ip') || '-') + ' | estado: ' + (resp.headers.get('x-rate-limit-ip-state') || '-'));
    interpretarEstadoTrade(resp);
    if (resp.status !== 429) return resp;
    const retryAfter = parseInt(resp.headers.get('retry-after') || '0', 10) || 0;
    if (tentativa >= MAX_TENTATIVAS_429) {
      // A11: mesmo desistindo, a pausa desta ultima resposta vale
      // para a proxima chamada — ela nao pode sair antes da hora.
      const esperaFinalS = retryAfter > 0 ? retryAfter + 1 : 5;
      pausaTradeAte = Math.max(pausaTradeAte, Date.now() + esperaFinalS * 1000);
      registrarPreco('trade 429: desistindo apos ' + tentativa + ' tentativas; pausa global de ' + esperaFinalS + 's registrada');
      return resp;
    }
    const esperaS = retryAfter > 0 ? retryAfter + 1 : 5;
    pausaTradeAte = Math.max(pausaTradeAte, Date.now() + esperaS * 1000);
    registrarPreco('trade 429: pausa de ' + esperaS + 's (Retry-After=' + retryAfter + 's); retomando sozinho (tentativa ' + tentativa + ')');
    avisarTrade('pausa', { segundos: esperaS });
  }
}

function tradeFetch(url, opts) {
  const exec = () => chamadaTradeInterna(url, opts);
  const resultado = cadeiaTrade.then(exec, exec);
  cadeiaTrade = resultado.then(() => {}, () => {});
  return resultado;
}

async function buscarTrade(dominio, liga, corpo) {
  const url = DOMINIOS[dominio] + '/api/trade2/search/poe2/' + encodeURIComponent(liga);
  const resp = await tradeFetch(url, { method: 'POST', headers: { ...UA, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
  if (!resp.ok) throw Object.assign(new Error('busca trade HTTP ' + resp.status), { status: resp.status });
  return resp.json();
}

async function fetchTrade(dominio, ids, queryId) {
  // A API do trade2 aceita no maximo 10 ids por chamada de fetch
  // (mais que isso ela responde HTTP 400). Busca em lotes de 10,
  // sempre pela fila de ritmo (tradeFetch), e junta os resultados.
  const resultados = [];
  for (let i = 0; i < ids.length; i += 10) {
    const lote = ids.slice(i, i + 10);
    const url = DOMINIOS[dominio] + '/api/trade2/fetch/' + lote.join(',') + '?query=' + encodeURIComponent(queryId);
    const resp = await tradeFetch(url, { headers: UA });
    if (!resp.ok) throw Object.assign(new Error('fetch trade HTTP ' + resp.status), { status: resp.status });
    const json = await resp.json();
    for (const r of (json.result || [])) resultados.push(r);
  }
  return { result: resultados };
}

function resumirAnuncios(listagem) {
  const grupos = new Map();
  for (const e of (listagem.result || [])) {
    const p = e && e.listing && e.listing.price;
    if (!p || p.amount == null) continue;
    const chave = String(p.currency || '?');
    if (!grupos.has(chave)) grupos.set(chave, []);
    grupos.get(chave).push(Number(p.amount));
  }
  let melhor = null;
  let totalAnuncios = 0;
  const todosGrupos = [];
  for (const [moeda, valores] of grupos) {
    valores.sort((a, b) => a - b);
    totalAnuncios += valores.length;
    const meio = Math.floor(valores.length / 2);
    const mediana = valores.length % 2 ? valores[meio] : (valores[meio - 1] + valores[meio]) / 2;
    const g = { moeda, n: valores.length, mediana, menor: valores[0], maior: valores[valores.length - 1] };
    todosGrupos.push(g);
    if (!melhor || g.n > melhor.n) melhor = g;
  }
  return { grupo: melhor, totalGrupos: grupos.size, totalAnuncios, todosGrupos };
}

async function executarBusca(dominio, liga, corpo, rotulo) {
  const busca = await buscarTrade(dominio, liga, corpo);
  // 0.4.0: busca uma amostra maior (30) para o painel listar os
  // anuncios individuais e refiltrar localmente pelos checkboxes de
  // modificadores, sem nova consulta. O fetch vai em lotes de 10
  // ids (limite da API), sempre pela fila de ritmo da 0.3.2.
  const ids = (busca.result || []).slice(0, 30);
  registrarPreco('busca [' + rotulo + '] total=' + (busca.total != null ? busca.total : '?') + ' ids=' + ids.length);
  if (!ids.length) return null;
  const listagem = await fetchTrade(dominio, ids, busca.id);
  const resumo = resumirAnuncios(listagem);
  if (!resumo.grupo) return null;
  const anuncios = (listagem.result || []).map((e) => {
    const li = (e && e.listing) || {};
    const it = (e && e.item) || {};
    if (!li.price || li.price.amount == null) return null;
    // Hashes dos modificadores do anuncio (forma curta "stat_...")
    // para o painel contar "X de Y modificadores parecidos" e
    // refiltrar pelos checkboxes sem nova consulta.
    const hashes = [];
    const valores = {};
    for (const g of [it.implicitMods, it.explicitMods, it.craftedMods, it.enchantMods, it.fractureMods, it.runeMods]) {
      for (const m of (g || [])) {
        if (m && typeof m === 'object' && m.hash) {
          const curto = String(m.hash).split('.').pop();
          hashes.push(curto);
          // Valor rolado do modificador neste anuncio: numeros do texto
          // da descricao (sem a marcacao [A|B] da API), na media — mesmo
          // criterio do casamento de modificadores. Serve para a tela
          // Meu Equipamento comparar a peca com a mediana do mercado.
          const desc = String(m.description || '').replace(/\[([^\]|]*)\|([^\]]*)\]/g, '$2').replace(/\[([^\]]*)\]/g, '$1');
          const nums = (desc.match(/\d+(?:[.,]\d+)?/g) || []).map((v) => parseFloat(v.replace(',', '.')));
          if (nums.length) valores[curto] = nums.reduce((a, b) => a + b, 0) / nums.length;
        }
      }
    }
    return {
      preco: { amount: Number(li.price.amount), currency: String(li.price.currency || '?') },
      nome: it.name || '', base: it.baseType || '', ilvl: it.ilvl || null,
      indexado: li.indexed || null, hashes, valores
    };
  }).filter(Boolean);
  return {
    ...resumo,
    anuncios,
    grupos: resumo.todosGrupos || [],
    urlBusca: DOMINIOS[dominio] + '/trade2/search/poe2/' + encodeURIComponent(liga) + '/' + busca.id,
    totalEncontrados: busca.total != null ? busca.total : resumo.totalAnuncios
  };
}

const CATEGORIAS_TRADE = {
  'bestas': 'weapon.crossbow', 'crossbows': 'weapon.crossbow',
  'arcos': 'weapon.bow', 'bows': 'weapon.bow',
  'varinhas': 'weapon.wand', 'wands': 'weapon.wand',
  'cetros': 'weapon.sceptre', 'sceptres': 'weapon.sceptre',
  'bordões': 'weapon.quarterstaff', 'bordoes': 'weapon.quarterstaff', 'quarterstaves': 'weapon.quarterstaff',
  'lanças': 'weapon.spear', 'lancas': 'weapon.spear', 'spears': 'weapon.spear'
};

async function precificarItem(dados, ligaPedida) {
  // A08: a liga e a do PEDIDO, presa na chegada da consulta — a
  // fila pode executar bem depois de uma troca de liga na tela.
  const liga = ligaPedida || config.liga;
  const nome = String(dados.nome || '');
  const base = String(dados.base || '');
  const raridade = String(dados.raridade || '');
  const classe = String(dados.classe || '');
  // 0.42.0 (auditoria cruzada): as linhas de efeito de RUNA do texto
  // ("... (rune)") NAO sao modificadores da peca — sao o efeito da
  // runa encaixada. Elas casavam com o grupo 'rune' do catalogo e
  // viravam filtro AND da busca de raros, estreitando o recorte sem
  // o usuario saber (a consulta caia para o nivel relaxado ou so
  // pela base). Fora da consulta e da contagem "X de Y"; a exibicao
  // das runas na peca (◆ e "Runas encaixadas") nao muda.
  const linhasMods = (Array.isArray(dados.modificadores) ? dados.modificadores : [])
    .filter((l) => !/\(rune\)\s*$/i.test(String(l || '').trim()));
  registrarPreco('consulta: nome="' + nome + '" base="' + base + '" raridade="' + raridade + '" classe="' + classe + '" ilvl=' + (dados.ilvl || '-') + ' mods=' + linhasMods.length + ' liga="' + liga + '"');
  await obterCatalogos();

  // normTxt tira os acentos: sem isso, /unico/i NAO casava com a
  // raridade 'Único' em PT e o item unico caia na busca generica.
  const rarNorm = normTxt(raridade);
  const ehUnico = /unico|unique/.test(rarNorm);
  const ehRaro = /raro|rare/.test(rarNorm);

  // Casa cada modificador do texto com o ID do catalogo de stats.
  // Armas e armaduras preferem a variante LOCAL do modificador;
  // acessorios e demais classes, a GLOBAL (metodo estudado).
  const prefereLocal = /besta|arco|varinha|cetro|bord|lan[çc]a|machado|ma[çc]a|espada|adaga|garra|mangual|talism|crossbow|bow|wand|sceptre|quarterstaff|spear|axe|mace|sword|dagger|claw|flail|armadura|elmo|luva|bota|escudo|aljava|body armour|helmet|gloves|boots|shield|quiver/i.test(classe);
  const modsCasados = [];
  const idsVistos = new Set();
  for (const linha of linhasMods) {
    const c = casarModificador(linha, prefereLocal);
    if (c && !idsVistos.has(c.id)) { idsVistos.add(c.id); modsCasados.push(c); }
  }
  registrarPreco('modificadores casados: ' + modsCasados.length + ' de ' + linhasMods.length +
    (modsCasados.length ? ' [' + modsCasados.map((m) => m.id + '=' + m.valor + (m.variante ? ' (' + m.variante + ')' : '')).join('; ') + ']' : ''));
  const filtrosMods = modsCasados.map((m) => ({ id: m.id, value: { min: Math.round(m.valor * 0.9 * 10) / 10 } }));

  const acharBase = (texto) => {
    const lista = catalogos.bases.get(normTxt(texto)) || [];
    return lista.find((x) => x.tipo === texto) || lista[0] || null;
  };

  let corpo = null;
  let dominio = 'br';
  let rotulo = '';
  let niveis = [];

  if (ehUnico) {
    const hit = acharBase(nome);
    if (hit) {
      dominio = hit.dominio;
      corpo = { query: { name: hit.nome || nome, type: hit.tipo, status: { option: 'online' }, filters: { type_filters: { filters: { rarity: { option: 'unique' } } } } }, sort: { price: 'asc' } };
      rotulo = 'unico nome+base (' + hit.dominio + ')';
    } else {
      corpo = { query: { name: nome, status: { option: 'online' }, filters: { type_filters: { filters: { rarity: { option: 'unique' } } } } }, sort: { price: 'asc' } };
      rotulo = 'unico so nome';
    }
    niveis = [{ corpo, rotulo }];
  } else if (ehRaro) {
    const hit = acharBase(base);
    const filtrosTipo = { rarity: { option: 'rare' } };
    let soCategoria = false;
    if (hit) {
      dominio = hit.dominio;
    } else {
      const cat = CATEGORIAS_TRADE[normTxt(classe)] || null;
      // A09: sem base nos catalogos E sem categoria conhecida nao
      // ha identidade minima — buscar so por raridade devolveria a
      // mediana de QUALQUER item raro como se fosse o preco deste.
      if (!cat) {
        registrarPreco('raro sem base nos catalogos e sem categoria conhecida: busca recusada (A09)');
        return { ok: false, semResultados: true, motivo: 'sem-identidade', modsCasados: modsCasados.length, modsTotal: linhasMods.length };
      }
      filtrosTipo.category = { option: cat };
      soCategoria = true;
      registrarPreco('base nao encontrada nos catalogos; estimativa so pela categoria ' + cat + ' (A09)');
    }
    const montar = (stats) => {
      const q = { status: { option: 'online' }, filters: { type_filters: { filters: filtrosTipo } } };
      if (hit) q.type = hit.tipo;
      if (stats) q.stats = stats;
      return { query: q, sort: { price: 'asc' } };
    };
    if (filtrosMods.length) {
      niveis.push({ corpo: montar([{ type: 'and', filters: filtrosMods }]), rotulo: 'raro base+mods 90% (and)', parcial: false });
      if (filtrosMods.length >= 2) {
        niveis.push({ corpo: montar([{ type: 'count', filters: filtrosMods, value: { min: filtrosMods.length - 1 } }]), rotulo: 'raro base+mods (count N-1)', parcial: 'count' });
      }
      niveis.push({ corpo: montar(null), rotulo: 'raro so base/categoria', parcial: 'base' });
    } else {
      niveis.push({ corpo: montar(null), rotulo: 'raro so base/categoria (sem mods casados)', parcial: 'base' });
    }
    // A09: sem base, TODOS os niveis sao estimativa por categoria.
    if (soCategoria) for (const n of niveis) n.parcial = 'categoria';
  } else {
    // Moeda e demais itens tabelados pelo proprio nome/base no trade.
    const hit = acharBase(nome) || acharBase(base);
    if (!hit) {
      registrarPreco('item nao encontrado nos catalogos (nome/base)');
      return { ok: false, semResultados: true, motivo: 'fora-dos-catalogos' };
    }
    dominio = hit.dominio;
    corpo = { query: { type: hit.tipo, status: { option: 'online' } }, sort: { price: 'asc' } };
    rotulo = 'item por tipo (' + hit.dominio + ')';
    niveis = [{ corpo, rotulo }];
  }

  let primeiroNivel = true;
  for (const nivel of niveis) {
    // Ritmo para nao estourar o limite da API (5 buscas/10s por IP):
    // respira entre um nivel de relaxamento e outro.
    if (!primeiroNivel) await new Promise((r) => setTimeout(r, 1300));
    primeiroNivel = false;
    const r = await executarBusca(dominio, liga, nivel.corpo, nivel.rotulo);
    if (r) {
      const saida = {
        ok: true,
        fonte: 'trade',
        dominio,
        liga,
        grupo: r.grupo,
        totalGrupos: r.totalGrupos,
        totalAnuncios: r.totalAnuncios,
        totalEncontrados: r.totalEncontrados,
        parcial: nivel.parcial || false,
        urlBusca: r.urlBusca || null,
        grupos: r.grupos || [],
        modsCasados: modsCasados.length,
        modsTotal: linhasMods.length,
        poucos: r.grupo.n < 4,
        // 0.4.0: anuncios individuais + modificadores casados, para o
        // painel listar, contar parecidos e refiltrar sem nova consulta.
        anuncios: (r.anuncios || []).map((a) => ({
          ...a,
          parecidos: modsCasados.reduce((n, m) => n + (a.hashes.includes(String(m.id).split('.').pop()) ? 1 : 0), 0)
        })),
        mods: modsCasados.map((m) => ({ id: m.id, linha: m.linha })),
        // 0.5.0: por modificador casado, a mediana do valor dele nos
        // anuncios parecidos — a tela Meu Equipamento mostra o
        // ganho/perda simples da peca contra o mercado.
        comparacao: modsCasados.map((m) => {
          const curto = String(m.id).split('.').pop();
          const vals = [];
          for (const a of (r.anuncios || [])) {
            const v = a.valores ? a.valores[curto] : null;
            if (v != null && Number.isFinite(v)) vals.push(v);
          }
          if (!vals.length) return { id: m.id, linha: m.linha, seuValor: m.valor, medianaMercado: null, n: 0 };
          vals.sort((x, y) => x - y);
          const meio = Math.floor(vals.length / 2);
          const med = vals.length % 2 ? vals[meio] : (vals[meio - 1] + vals[meio]) / 2;
          return { id: m.id, linha: m.linha, seuValor: m.valor, medianaMercado: Math.round(med * 10) / 10, n: vals.length };
        })
      };
      registrarPreco('resultado: mediana ' + r.grupo.mediana + ' ' + r.grupo.moeda + ' (grupo com ' + r.grupo.n + ' anuncios; faixa ' + r.grupo.menor + '-' + r.grupo.maior + '; total encontrados ' + r.totalEncontrados + '; parcial=' + (saida.parcial || 'nao') + ')');
      return saida;
    }
  }
  registrarPreco('resultado: nenhum anuncio encontrado em nenhum nivel');
  return { ok: false, semResultados: true, modsCasados: modsCasados.length, modsTotal: linhasMods.length };
}

/* ================= Painéis flutuantes (overlay) ================= */
function criarPainel(tipo) {
  // Trava dura (0.31.0): um tipo de painel = UMA janela so. Quem
  // chama de novo recebe a janela que ja existe. Era o furo da
  // sessao de equipamento: criarPainel nao registrava a janela em
  // paineis, e garantirOverlayEquipamento criava uma janelinha NOVA
  // a cada captura — elas empilhavam na tela (7-8 abertas).
  const existente = paineis[tipo];
  if (existente && !existente.isDestroyed()) return existente;
  const escP = Math.min(130, Math.max(80, Number(config.escalaPainel) || 100)) / 100;
  const win = new BrowserWindow({
    width: Math.round((tipo === 'dps' ? 400 : (tipo === 'preco' ? 460 : 344)) * escP),
    height: Math.round((tipo === 'dps' ? 360 : (tipo === 'preco' ? 620 : 470)) * escP),
    minWidth: 280,
    minHeight: 200,
    frame: false,
    resizable: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    backgroundColor: '#0b0e15',
    title: 'Atlas do Exilado',
    icon: ICONE,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  win.__tipo = tipo;
  paineis[tipo] = win;
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setOpacity(Math.min(100, Math.max(60, config.opacidade)) / 100);
  win.loadFile(path.join(RAIZ, 'src', 'painel.html'), { query: { tipo, anim: config.animacoes === false ? '0' : '1', tema: config.tema || 'poe2' } });
  win.on('closed', () => { if (paineis[tipo] === win) delete paineis[tipo]; });
  return win;
}

async function iniciarCaptura(tipo, win) {
  if (win.isDestroyed()) return;
  win.webContents.send('painel:status', { estado: 'capturando' });
  const texto = await capturarItem();
  if (win.isDestroyed()) return;
  win.webContents.send('painel:item', { tipo, texto });
}

// Mostrar o painel (0.29.1 tentou dar foco a ele para a Gamepad
// API enxergar o controle; 0.33.0 aposentou o foco — ver o
// comentario dentro de mostrarPainel e a secao do XInput).
function mostrarPainel(win, tipo) {
  // 0.33.0: a janelinha NAO pega mais o foco ao abrir. O focus() da
  // 0.29.1/0.30.0 nao se sustentava na pratica (regra de foco do
  // Windows: ele abria o preco pelo controle e o analogico nao
  // rolava ate clicar na janelinha com o mouse). A rolagem agora
  // vem do XInput no processo principal, que conhece o controle o
  // tempo todo e manda os passos de rolagem por IPC — sem foco,
  // sem clique e sem roubar o foco do jogo. A captura continua com
  // o jogo em foco (Ctrl+C), como sempre.
  win.showInactive();
  if (tipo === 'preco' || tipo === 'dps') {
    Promise.resolve(iniciarCaptura(tipo, win)).catch(() => {});
  }
}

const ultimoAlternar = {};
function alternarPainel(tipo) {
  if (capturaTeclaAtiva) return;
  registrarAtividadeTeclado();
  // 0.28.1 — correcao do painel piscando em loop: os atalhos dele sao
  // teclas comuns (PageUp, NumLock). Com a janela do Atlas em primeiro
  // plano, essas teclas pertencem a propria interface (rolar listas,
  // digitar) — se o atalho global disparar ai tambem, segurar PageUp
  // para rolar as Configuracoes vira abrir/fechar a janelinha sem
  // parar (a repeticao automatica da tecla chama o toggle dezenas de
  // vezes por segundo, recapturando o item a cada abertura). Regra:
  // atalho global so vale com OUTRO programa em foco (o jogo); com o
  // Atlas em foco, a tecla segue o comportamento normal do Windows.
  if (janelaPrincipal && !janelaPrincipal.isDestroyed() && janelaPrincipal.isFocused()) return;
  // E mesmo com o jogo em foco, ativacoes repetidas em menos de 700ms
  // (repeticao automatica de tecla segurada) sao ignoradas.
  const agora = Date.now();
  if (ultimoAlternar[tipo] && agora - ultimoAlternar[tipo] < 700) return;
  ultimoAlternar[tipo] = agora;
  const existente = paineis[tipo];
  if (existente && !existente.isDestroyed()) {
    if (existente.isVisible()) { existente.hide(); return; }
    mostrarPainel(existente, tipo);
    return;
  }
  const win = criarPainel(tipo);
  paineis[tipo] = win;
  try {
    const cursor = screen.getCursorScreenPoint();
    const disp = screen.getDisplayNearestPoint(cursor);
    const [w, h] = win.getSize();
    const x = Math.max(disp.workArea.x, Math.min(cursor.x + 24, disp.workArea.x + disp.workArea.width - w - 8));
    const y = Math.max(disp.workArea.y, Math.min(cursor.y + 16, disp.workArea.y + disp.workArea.height - h - 8));
    win.setPosition(x, y);
  } catch {}
  win.webContents.once('did-finish-load', () => {
    if (win.isDestroyed()) return;
    mostrarPainel(win, tipo);
  });
}

// ===== Captura de equipamento em SESSAO (0.30.0) =====
// Desenho final aprovado pelo Weslley: sessao por TOQUES, sem segurar
// tecla e sem janela na frente do jogo. O primeiro acionamento abre a
// sobreposicao lateral com o paper-doll (sem foco — showInactive) e
// ela FICA aberta; cada acionamento seguinte captura a peca sob o
// mouse e preenche o slot (✓); completou o boneco, a sobreposicao
// fecha sozinha (a renderer pede o fechamento); acionar apontando
// para o nada (o jogo nao copia nada) fecha a sessao antes da hora.
// Dois acionamentos com paridade: Alt+W (teclado/mouse) e o L3 do
// controle (clique do analogico esquerdo, botao 10), que chega pelo
// IPC 'painel:acao-controle' a partir das janelas que leem o controle
// pela Gamepad API.
// Antes (ate 0.29.1) o Alt+W abria a janelinha interativa e a captura
// dependia de clicar "Capturar peca" nela — com o mouse ja sobre a
// janelinha e o jogo sem foco/hover, a copia lia a area de
// transferencia velha e nada era capturado de verdade.
let capturaEquipEmAndamento = false;
let sessaoEquipAberta = false;
let sessaoEquipId = 0; // A13: cada abertura ganha um id; resposta de sessao velha e descartada

// A sessao usa a mesma captura validada do preco (A06/A07): sem
// limpar nem restaurar a area de transferencia de ninguem.

function garantirOverlayEquipamento() {
  let win = paineis['equipamento'];
  if (!win || win.isDestroyed()) win = criarPainel('equipamento');
  if (!win || win.isDestroyed()) return null;
  if (!win._atlasSessaoHook) {
    win._atlasSessaoHook = true;
    // Qualquer fechamento da sobreposicao (completou, clique, Alt+W
    // no nada) encerra a sessao: o proximo acionamento abre de novo.
    win.on('hide', () => {
      if (sessaoEquipAberta) { sessaoEquipAberta = false; sessaoEquipId++; registrarPreco('equipamento | sessao encerrada'); }
    });
    win.on('closed', () => { sessaoEquipAberta = false; });
  }
  // Posicao lateral: encostada na direita da tela do cursor,
  // centrada na vertical — longe do centro onde o jogo acontece.
  try {
    const cursor = screen.getCursorScreenPoint();
    const disp = screen.getDisplayNearestPoint(cursor);
    const [w, h] = win.getSize();
    win.setPosition(
      disp.workArea.x + disp.workArea.width - w - 10,
      disp.workArea.y + Math.max(0, Math.round((disp.workArea.height - h) / 2))
    );
  } catch {}
  return win;
}

function enviarAoOverlay(win, dados) {
  if (!win || win.isDestroyed()) return;
  const enviar = () => { if (!win.isDestroyed()) win.webContents.send('painel:item', dados); };
  if (win.webContents.isLoading()) win.webContents.once('did-finish-load', enviar);
  else enviar();
}

async function capturarEquipamento(origem) {
  if (capturaTeclaAtiva) return;
  // A30: a origem manda no registro de atividade — um clique
  // fisico no L3 nao pode virar "teclado" no modo Automatico.
  if (origem === 'controle') registrarAtividadeControle();
  else registrarAtividadeTeclado();
  // Mesmo guarda dos paineis (0.28.1): com a janela principal do Atlas
  // em foco, a tecla pertence a interface — captura so com o jogo em foco.
  if (janelaPrincipal && !janelaPrincipal.isDestroyed() && janelaPrincipal.isFocused()) return;
  if (capturaEquipEmAndamento) return;
  if (!sessaoEquipAberta) {
    // Primeiro acionamento: so abre a sessao.
    const win = garantirOverlayEquipamento();
    if (!win) return;
    sessaoEquipAberta = true;
    sessaoEquipId++;
    enviarAoOverlay(win, { tipo: 'equipamento', texto: '', sessao: 'aberta', sessaoId: sessaoEquipId });
    if (!win.isVisible()) win.showInactive();
    registrarPreco('equipamento | sessao aberta');
    return;
  }
  capturaEquipEmAndamento = true;
  const idSessao = sessaoEquipId;
  try {
    const texto = await capturarTextoValidado();
    // A13: se a sessao acabou ou foi trocada durante a espera, esta
    // resposta e de uma sessao velha — descarta sem reabrir nada.
    if (!sessaoEquipAberta || idSessao !== sessaoEquipId) { registrarPreco('equipamento | captura descartada (sessao ' + idSessao + ' nao e mais a atual)'); return; }
    const win = garantirOverlayEquipamento();
    if (!win) return;
    if (!texto) {
      // Apontando para o nada: encerra a sessao antes da hora.
      registrarPreco('equipamento | acionado sem item — sessao encerrada');
      sessaoEquipAberta = false;
      if (win.isVisible()) win.hide();
      return;
    }
    enviarAoOverlay(win, { tipo: 'equipamento', texto, sessaoId: idSessao });
    if (!win.isVisible()) win.showInactive();
  } catch (e) {
    registrarPreco('equipamento | captura falhou: ' + String((e && e.message) || e));
  } finally {
    capturaEquipEmAndamento = false;
  }
}

// L3 do controle: vale o mesmo que o Alt+W (abrir a sessao de
// captura / capturar a peca sob o cursor). Duas fontes chamam a
// mesma funcao, com o mesmo debounce de 900ms: as janelas que leem
// o controle pela Gamepad API (0.30.0 — so enxergam o controle
// quando estao em foco) e o ajudante XInput (0.33.0 — le o controle
// direto no Windows, com qualquer programa na frente).
let ultimoL3Em = 0;
function aoAcaoL3(origem) {
  if (!camadaControleLigada()) return;
  const agora = Date.now();
  if (agora - ultimoL3Em < 900) return;
  ultimoL3Em = agora;
  registrarPreco('controle | L3 (clique do analogico esquerdo) via ' + origem);
  capturarEquipamento('controle');
}
ipcMain.on('painel:acao-controle', (_e, acao) => {
  if (acao !== 'l3') return;
  aoAcaoL3('gamepad-api');
});

/* ================= XInput no processo principal (0.33.0) =================
   A Gamepad API do Chromium so entrega o controle para janelas que
   ja tiveram foco — com o jogo na frente, TODAS as janelas do Atlas
   (paineis e o ouvinte oculto da 0.31.0) ficam cegas, e o L3
   provou isso ao vivo: nao abria a sessao nem capturava. Leitura de
   controle fora de janela focada no Windows se faz por XInput: um
   ajudante minimo (tools/xinput/AtlasXInput.exe, C# compilado com
   o csc do .NET Framework) faz polling do XInputGetState e imprime
   eventos em JSON no stdout; o processo principal distribui: L3 ->
   aoAcaoL3 (a mesma funcao do caminho antigo), direcional e
   analogico direito -> passos de rolagem para a janelinha visivel
   via 'painel:rolar' (o mesmo canal do Shift+PageUp/Down global),
   sem foco e sem roubar o foco do jogo. A Gamepad API dentro do
   painel continua como bonus quando ele esta em foco; nada mais
   depende dela. */
let procXInput = null;
let xinputBuffer = '';
let xinputAvisouErro = false;
// B40 (auditoria 2): a disponibilidade publicada do ajudante
// tem UMA fonte de verdade — xinputPronto. O processo lancado
// so conta como ativo depois que ELE confirma a inicializacao
// (evento 'pronto'); erro ou saida da instancia atual derruba
// a disponibilidade E publica a mudanca (difundirConfig), para
// os paineis reativarem a rolagem local de reserva.
let xinputPronto = false;
function xinputDisponivel() { return !!(procXInput && xinputPronto); }

function rolarPaineisVisiveis(dir) {
  for (const win of Object.values(paineis)) {
    if (win && !win.isDestroyed() && win.isVisible()) {
      try { win.webContents.send('painel:rolar', { dir }); } catch {}
    }
  }
}

function aoEventoXInput(ev) {
  if (!ev || typeof ev !== 'object') return;
  if (ev.e === 'pronto') {
    // B40: so agora o ajudante conta como ativo — e a mudanca
    // e publicada para os paineis suspenderem a rolagem local.
    xinputPronto = true;
    registrarPreco('controle | xinput ativo (' + (ev.dll || '?') + ')');
    difundirConfig();
    return;
  }
  if (ev.e === 'controle') {
    registrarPreco('controle | xinput: controle ' + (ev.ok ? 'conectado' : 'desconectado'));
    return;
  }
  // Qualquer botao ou eixo conta como atividade de controle para o
  // modo Automatico do "Como voce joga" (a funcao so age na troca).
  registrarAtividadeControle();
  if (ev.e === 'botao') {
    if (ev.b === 'l3') aoAcaoL3('xinput');
    else if (ev.b === 'dpad-cima') rolarPaineisVisiveis(-0.5);
    else if (ev.b === 'dpad-baixo') rolarPaineisVisiveis(0.5);
  } else if (ev.e === 'eixo') {
    const y = Number(ev.y) || 0;
    if (y) rolarPaineisVisiveis(y * 0.08);
  }
}

function caminhoXInput() {
  // A28: empacotado, o ajudante vai como extraResources (fora do
  // asar); em desenvolvimento, ele mora na arvore do projeto.
  if (app.isPackaged) return path.join(process.resourcesPath, 'AtlasXInput.exe');
  return path.join(RAIZ, 'tools', 'xinput', 'AtlasXInput.exe');
}
function iniciarXInput() {
  if (procXInput) return;
  const exe = caminhoXInput();
  if (!fs.existsSync(exe)) {
    if (!xinputAvisouErro) { xinputAvisouErro = true; registrarPreco('controle | AtlasXInput.exe nao encontrado em ' + exe + ' - L3 e rolagem sem foco indisponiveis'); }
    return;
  }
  let proc;
  try {
    proc = spawn(exe, [], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
  } catch (e) {
    if (!xinputAvisouErro) { xinputAvisouErro = true; registrarPreco('controle | xinput indisponivel: ' + ((e && e.message) || e)); }
    return;
  }
  procXInput = proc;
  xinputPronto = false; // B40: ativo so quando o ajudante disser 'pronto'
  xinputBuffer = '';
  proc.stdout.on('data', (pedaco) => {
    xinputBuffer += pedaco.toString('utf8');
    let idx;
    while ((idx = xinputBuffer.indexOf('\n')) >= 0) {
      const linha = xinputBuffer.slice(0, idx).trim();
      xinputBuffer = xinputBuffer.slice(idx + 1);
      if (!linha) continue;
      let ev = null;
      try { ev = JSON.parse(linha); } catch {}
      if (ev) { try { aoEventoXInput(ev); } catch {} }
    }
  });
  proc.on('error', (e) => {
    if (!xinputAvisouErro) { xinputAvisouErro = true; registrarPreco('controle | xinput indisponivel: ' + ((e && e.message) || e)); }
    // B40: erro da instancia atual derruba a disponibilidade E
    // PUBLICA — a regra antiga limpava o processo sem avisar, e
    // os paineis ficavam com a rolagem local desligada para
    // sempre (nem sempre vem um 'exit' depois do 'error').
    if (procXInput === proc) { procXInput = null; xinputPronto = false; difundirConfig(); }
  });
  proc.on('exit', (codigo) => {
    if (procXInput === proc) { procXInput = null; xinputPronto = false; }
    if (codigo) registrarPreco('controle | ajudante xinput encerrou (codigo ' + codigo + ')');
    difundirConfig();
  });
}

function encerrarXInput() {
  if (!procXInput) return;
  const proc = procXInput;
  procXInput = null;
  xinputPronto = false;
  try { proc.stdin.end(); } catch {}
  try { proc.kill(); } catch {}
  difundirConfig();
}

function atualizarXInput() {
  if (!camadaControleLigada()) { encerrarXInput(); return; }
  iniciarXInput();
}

// Som pedido por uma janelinha (0.30.0): quando o contexto de audio
// dela esta suspenso (nenhum gesto nela), quem toca e a janela
// principal, que ja recebeu os gestos do usuario.
ipcMain.on('painel:som', (_e, tipoSom) => {
  if (janelaPrincipal && !janelaPrincipal.isDestroyed()) {
    janelaPrincipal.webContents.send('som:evento', tipoSom === 'erro' ? 'erro' : 'ok');
  }
});

/* ============ Como voce joga: modo de entrada (0.31.0; 'mouse' em 0.32.0) ============ */
// Opcao das Configuracoes: 'automatico' (padrao), 'controle',
// 'teclado' (WASD) ou 'mouse' (so mouse, clique para mover) —
// as tres entradas que o proprio PoE2 separa. No Automatico, o
// Atlas segue o ULTIMO input que os
// proprios ouvintes dele viram: atividade de gamepad (o ouvinte
// oculto e as janelinhas relatam) = modo controle; atalho de
// teclado acionado = modo teclado; clique ou rodinha do mouse
// nas janelas do Atlas = modo mouse. O modo efetivo muda a
// linguagem dos rodapes das janelinhas (vai junto na config
// difundida) e, nos modos teclado e mouse TRAVADOS, a camada de controle
// desliga de verdade: sem ouvinte oculto, sem L3, sem rolagem por
// analogico/direcional nas janelinhas. A deteccao cobre so o que
// os ouvintes do Atlas enxergam — e o que importa para os paineis
// dele; nada alem disso e prometido.
let ultimoInputVisto = 'teclado';
let janelaOuvinte = null;

function modoEntradaEfetivo() {
  if (config.modoJogo === 'controle') return 'controle';
  if (config.modoJogo === 'teclado') return 'teclado';
  if (config.modoJogo === 'mouse') return 'mouse';
  return ultimoInputVisto;
}

function camadaControleLigada() {
  return config.modoJogo !== 'teclado' && config.modoJogo !== 'mouse';
}

function registrarAtividadeTeclado() {
  if (config.modoJogo !== 'automatico') return;
  if (ultimoInputVisto !== 'teclado') {
    ultimoInputVisto = 'teclado';
    registrarPreco('controle | automatico: ultimo input = teclado');
    difundirConfig();
  }
}

function registrarAtividadeControle() {
  if (config.modoJogo !== 'automatico') return;
  if (ultimoInputVisto !== 'controle') {
    ultimoInputVisto = 'controle';
    registrarPreco('controle | automatico: ultimo input = controle');
    difundirConfig();
  }
}

ipcMain.on('painel:atividade-controle', () => registrarAtividadeControle());

function registrarAtividadeMouse() {
  if (config.modoJogo !== 'automatico') return;
  if (ultimoInputVisto !== 'mouse') {
    ultimoInputVisto = 'mouse';
    registrarPreco('controle | automatico: ultimo input = mouse');
    difundirConfig();
  }
}

ipcMain.on('painel:atividade-mouse', () => registrarAtividadeMouse());

// Ouvinte oculto de gamepad (0.31.0): uma janelinha que NUNCA
// aparece (show: false, sem estrangulamento de fundo) carregando a
// pagina do painel como tipo 'ouvinte' — ela so le o controle pela
// Gamepad API e relata o L3 e a atividade. E ela que deixa o L3
// ABRIR a sessao de captura com o jogo em foco e nenhuma janela do
// Atlas visivel: a janela do painel ja tinha enxergado o controle
// dele mesmo sem foco (diagnostico da 0.29.0); o ouvinte torna essa
// escuta permanente. No modo teclado travado ele nem e criado.
function atualizarOuvinteControle() {
  if (!camadaControleLigada()) { encerrarOuvinteControle(); return; }
  if (janelaOuvinte && !janelaOuvinte.isDestroyed()) return;
  janelaOuvinte = new BrowserWindow({
    width: 240,
    height: 160,
    show: false,
    frame: false,
    skipTaskbar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false
    }
  });
  janelaOuvinte.loadFile(path.join(RAIZ, 'src', 'painel.html'), { query: { tipo: 'ouvinte', anim: '0', tema: config.tema || 'poe2' } });
  janelaOuvinte.on('closed', () => { janelaOuvinte = null; });
  registrarPreco('controle | ouvinte oculto de gamepad ativo');
}

function encerrarOuvinteControle() {
  if (janelaOuvinte && !janelaOuvinte.isDestroyed()) { try { janelaOuvinte.destroy(); } catch {} }
  janelaOuvinte = null;
}

/* ================= Atalhos globais ================= */
// Captura de tecla (0.27.1): enquanto o usuario esta DEFININDO uma
// tecla (tour de primeiro uso ou Configuracoes > Atalhos), todos os
// atalhos globais ficam suspensos e nenhum painel pode abrir — a
// captura espera a tecla dele, grava, e so entao os atalhos voltam
// (com a tecla nova). Sem isso, o atalho antigo continuava valendo
// durante a configuracao e a janelinha de preco abria por cima.
// ===== Client.txt do jogo (0.28.0) =====
// O alerta da campanha passa a saber ONDE o jogador esta: o Client.txt
// (log local do proprio jogo) registra cada area gerada na linha
// 'Generating level N area "CODIGO"'. Os codigos G1_ a G6_ sao os atos
// 1 a 6 da campanha; Map*/Hideout* e endgame (ato 0, nao dispara o
// alerta). So a area e o nivel da area sao lidos — nada sai do PC.
// Metodo conferido no arquivo real dele (o mesmo que o Central le).
const clientTxt = { caminho: '', desloc: 0, area: '', nivelArea: 0, ato: 0, timer: null, timerRetentativa: null, pastaUsada: null, resto: '', dec: null, emitindo: false };
function caminhosClientTxt() {
  const lista = [];
  if (config.pastaJogo) lista.push(path.join(config.pastaJogo, 'logs', 'Client.txt'));
  const libs = ['C:\\SteamLibrary', 'D:\\SteamLibrary', 'E:\\SteamLibrary', 'C:\\Program Files (x86)\\Steam', 'D:\\Program Files (x86)\\Steam', 'C:\\Steam', 'D:\\Steam', 'C:\\Jogos\\Steam', 'D:\\Jogos\\Steam'];
  for (const l of libs) lista.push(path.join(l, 'steamapps', 'common', 'Path of Exile 2', 'logs', 'Client.txt'));
  return lista;
}
function resolverClientTxt() {
  for (const c of caminhosClientTxt()) { try { if (fs.existsSync(c)) return c; } catch {} }
  return '';
}
function atoDoCodigoArea(codigo) {
  const m = /^G([1-6])_/.exec(codigo || '');
  if (!m) return 0;
  const g = Number(m[1]);
  return g <= 3 ? g : 4;
}
function processarLinhasClient(texto) {
  let mudou = false;
  for (const linha of String(texto).split(/\r?\n/)) {
    const m = /Generating level (\d+) area "([^"]+)"/.exec(linha);
    if (m) { clientTxt.nivelArea = Number(m[1]); clientTxt.area = m[2]; clientTxt.ato = atoDoCodigoArea(m[2]); mudou = true; }
  }
  if (mudou) {
    registrarPreco('client.txt | area ' + clientTxt.area + ' | nivel da area ' + clientTxt.nivelArea + ' | bloco de ato ' + clientTxt.ato);
    if (clientTxt.emitindo && janelaPrincipal && !janelaPrincipal.isDestroyed()) janelaPrincipal.webContents.send('jogo:area', { area: clientTxt.area, nivelArea: clientTxt.nivelArea, ato: clientTxt.ato });
  }
}
// A17: o arquivo e lido em pedacos e uma linha pode vir PARTIDA
// entre duas leituras. O resto (trecho sem '\n' no fim) fica
// guardado e so vira linha quando completa; a decodificacao e
// incremental (StringDecoder) para nao partir caractere no meio.
function processarTrechoClient(trecho) {
  if (!clientTxt.dec) clientTxt.dec = new StringDecoder('utf8');
  const junto = (clientTxt.resto || '') + clientTxt.dec.write(trecho);
  const partes = junto.split(/\r?\n/);
  clientTxt.resto = partes.pop() || '';
  if (clientTxt.resto.length > 8192) clientTxt.resto = '';
  if (partes.length) processarLinhasClient(partes.join('\n'));
}

// 0.42.0 (auditoria cruzada): se o Client.txt ainda nao existe na
// abertura (jogo nunca aberto nesta sessao, pasta recem-trocada), o
// monitor nao morre mais: retenta a cada 30s ate o arquivo aparecer.
function agendarRetentativaClientTxt() {
  if (clientTxt.timerRetentativa) return;
  clientTxt.timerRetentativa = setInterval(() => {
    if (resolverClientTxt()) {
      clearInterval(clientTxt.timerRetentativa);
      clientTxt.timerRetentativa = null;
      iniciarClientTxt();
    }
  }, 30000);
}

function iniciarClientTxt() {
  if (clientTxt.timer) { clearInterval(clientTxt.timer); clientTxt.timer = null; }
  clientTxt.pastaUsada = config.pastaJogo || '';
  const caminho = resolverClientTxt();
  clientTxt.caminho = caminho;
  if (!caminho) {
    registrarPreco('client.txt | nao encontrado (defina a Pasta do jogo nas Configuracoes); nova tentativa a cada 30s');
    agendarRetentativaClientTxt();
    return;
  }
  if (clientTxt.timerRetentativa) { clearInterval(clientTxt.timerRetentativa); clientTxt.timerRetentativa = null; }
  try {
    const st = fs.statSync(caminho);
    clientTxt.desloc = st.size;
    const ini = Math.max(0, st.size - 2 * 1024 * 1024);
    const fd = fs.openSync(caminho, 'r');
    const buf = Buffer.alloc(st.size - ini);
    fs.readSync(fd, buf, 0, buf.length, ini);
    fs.closeSync(fd);
    clientTxt.resto = ''; clientTxt.dec = new StringDecoder('utf8');
    // 0.43.0: o trecho inicial e HISTORICO (a ultima area da campanha
    // de uma sessao anterior nao pode disparar o alerta de campanha
    // agora, com o jogador em mapas). So linhas novas emitem.
    clientTxt.emitindo = false;
    processarTrechoClient(buf);
    clientTxt.emitindo = true;
    registrarPreco('client.txt | monitorando ' + caminho);
    clientTxt.timer = setInterval(() => {
      try {
        const s2 = fs.statSync(caminho);
        if (s2.size < clientTxt.desloc) { clientTxt.desloc = 0; clientTxt.resto = ''; clientTxt.dec = new StringDecoder('utf8'); }
        if (s2.size > clientTxt.desloc) {
          const fd2 = fs.openSync(caminho, 'r');
          try {
            const b2 = Buffer.alloc(s2.size - clientTxt.desloc);
            const lidos = fs.readSync(fd2, b2, 0, b2.length, clientTxt.desloc);
            clientTxt.desloc += lidos; // avanca so o que foi lido de verdade
            if (lidos > 0) processarTrechoClient(b2.subarray(0, lidos));
          } finally { fs.closeSync(fd2); }
        }
      } catch {}
    }, 3000);
  } catch (e) { registrarPreco('client.txt | erro: ' + (e && e.message)); }
}

let capturaTeclaAtiva = false;
let capturaTeclaTimer = null;
function definirCapturaTecla(ativa) {
  ativa = !!ativa;
  if (!ativa && !capturaTeclaAtiva) return;
  capturaTeclaAtiva = ativa;
  if (capturaTeclaTimer) { clearTimeout(capturaTeclaTimer); capturaTeclaTimer = null; }
  if (capturaTeclaAtiva) {
    try { globalShortcut.unregisterAll(); } catch {}
    // Seguranca: se a captura ficar esquecida aberta, os atalhos
    // voltam sozinhos depois de 60s.
    capturaTeclaTimer = setTimeout(() => definirCapturaTecla(false), 60 * 1000);
  } else {
    registrarAtalhos();
  }
}

let ultimoRegistroAtalhos = {};
function registrarAtalhos() {
  if (capturaTeclaAtiva) {
    try { globalShortcut.unregisterAll(); } catch {}
    // B15 (auditoria 2): durante a captura NADA esta registrado
    // — o estado publicado diz isso, em vez de devolver o
    // resultado anterior como se ainda valesse.
    ultimoRegistroAtalhos = { preco: false, dps: false, equipamento: false, rolagemCima: false, rolagemBaixo: false, captura: true };
    return ultimoRegistroAtalhos;
  }
  try { globalShortcut.unregisterAll(); } catch {}
  const acoes = [
    ['preco', () => alternarPainel('preco')],
    ['dps', () => alternarPainel('dps')],
    ['equipamento', () => { capturarEquipamento('teclado'); }],
  ];
  const resultado = {};
  for (const [acao, fn] of acoes) {
    const tecla = config.atalhos[acao];
    if (!tecla) { resultado[acao] = false; continue; }
    let okReg = false;
    try { okReg = globalShortcut.register(tecla, fn); } catch {}
    resultado[acao] = okReg;
    registrarPreco('atalho ' + acao + ' = ' + tecla + ' -> registrado: ' + okReg + (okReg ? '' : ' (outra instancia/processo pode estar segurando esta tecla)'));
  }
  // Rolagem das janelinhas (0.24.0): Shift+Page Up/Down rola a
  // janelinha visivel — o gesto do PR do proprio Weslley no programa
  // original, pensado para quem joga no controle (Page Up/Down puros
  // sao as teclas de preco/DPS dele e nao podem ser tomadas).
  // 0.42.0: o resultado desses dois registros tambem entra no estado
  // publico (atalhos:estado) — antes uma falha aqui ficava invisivel.
  const rolar = (dir) => {
    for (const win of Object.values(paineis)) {
      if (win && !win.isDestroyed() && win.isVisible()) {
        try { win.webContents.send('painel:rolar', { dir }); } catch {}
      }
    }
  };
  let okRolCima = false;
  let okRolBaixo = false;
  try { okRolCima = !!globalShortcut.register('Shift+PageUp', () => rolar(-1)); } catch {}
  try { okRolBaixo = !!globalShortcut.register('Shift+PageDown', () => rolar(1)); } catch {}
  resultado.rolagemCima = okRolCima;
  resultado.rolagemBaixo = okRolBaixo;
  ultimoRegistroAtalhos = resultado;
  return ultimoRegistroAtalhos;
}

ipcMain.handle('atalhos:estado', () => ultimoRegistroAtalhos);

/* ================= Janela principal ================= */
// 0.12.0: a janela lembra tamanho e posicao (pedido do Weslley: ele
// ajustava a janela toda vez que abria). Os bounds ficam salvos no
// config (config.janela) e voltam na abertura; se a posicao salva
// cair fora de qualquer monitor, ela e ignorada.
function createWindow() {
  const opts = {
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 600,
    title: 'Atlas do Exilado',
    icon: ICONE,
    backgroundColor: '#07090c',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false
    }
  };
  const salvo = config.janela;
  if (salvo && Number.isFinite(salvo.width) && Number.isFinite(salvo.height)) {
    opts.width = Math.max(960, Math.min(3840, Math.round(salvo.width)));
    opts.height = Math.max(600, Math.min(2160, Math.round(salvo.height)));
    if (Number.isFinite(salvo.x) && Number.isFinite(salvo.y)) {
      const cx = salvo.x + opts.width / 2;
      const cy = salvo.y + 24;
      const visivel = screen.getAllDisplays().some((d) => {
        const a = d.workArea;
        return cx >= a.x && cx < a.x + a.width && cy >= a.y && cy < a.y + a.height;
      });
      if (visivel) { opts.x = Math.round(salvo.x); opts.y = Math.round(salvo.y); }
    }
  }
  const win = new BrowserWindow(opts);
  janelaPrincipal = win;
  let timerBounds = null;
  const gravarBounds = () => {
    if (win.isDestroyed() || win.isMaximized() || win.isMinimized()) return;
    try {
      const b = win.getBounds();
      config.janela = { x: b.x, y: b.y, width: b.width, height: b.height };
      salvarConfig();
    } catch {}
  };
  const agendarBounds = () => { clearTimeout(timerBounds); timerBounds = setTimeout(gravarBounds, 400); };
  win.on('resize', agendarBounds);
  win.on('move', agendarBounds);
  win.on('close', gravarBounds);
  win.on('closed', () => {
    if (janelaPrincipal === win) {
      janelaPrincipal = null;
      encerrarOuvinteControle();
      // A12: fechar a janela principal ENCERRA o Atlas — paineis
      // ocultos nao seguram o app vivo sem tela acessivel.
      if (!encerrandoApp) { encerrandoApp = true; app.quit(); }
    }
  });
  if (process.env.ATLAS_DEV) {
    win.loadURL('http://localhost:5173');
  } else {
    win.loadFile(path.join(RAIZ, 'index.html'));
  }
}

/* ================= IPC ================= */
ipcMain.handle('config:obter', () => ({ ...config, modoEfetivo: modoEntradaEfetivo(), xinputAtivo: xinputDisponivel() }));

ipcMain.handle('ligas:ler', async () => obterLigas());

ipcMain.handle('jogo:estado', () => ({ monitorando: clientTxt.caminho, area: clientTxt.area, nivelArea: clientTxt.nivelArea, ato: clientTxt.ato }));

ipcMain.on('atalhos:captura', (_e, ativa) => definirCapturaTecla(ativa));

// Aplica no processo principal o que uma config nova muda: atalhos
// (so quando mudaram), monitor do Client.txt, opacidade dos
// paineis, difusao e a camada de controle. Compartilhado entre o
// salvar e o importar (A16: importar nao pode deixar o processo
// principal rodando com o estado antigo).
function aplicarDiferencasConfig(antes, depois) {
  if (JSON.stringify((antes && antes.atalhos) || {}) !== JSON.stringify(depois.atalhos || {})) registrarAtalhos();
  if ((depois.pastaJogo || '') !== (clientTxt.pastaUsada || '')) iniciarClientTxt();
  for (const win of Object.values(paineis)) {
    if (win && !win.isDestroyed()) win.setOpacity(Math.min(100, Math.max(60, depois.opacidade)) / 100);
  }
  difundirConfig();
  atualizarOuvinteControle();
  atualizarXInput();
}

// O salvar generico recebe SO os campos alterados e nunca aceita
// os reservados (A02): equipamentos, builds e janela mudam
// apenas pelas proprias operacoes; o bloco apoio (chave Pix) e
// fixo no app e nunca trafega por IPC (A03).
const CAMPOS_FORA_DO_SALVAR = ['equipamentos', 'builds', 'janela', 'apoio', 'modoEfetivo', 'xinputAtivo'];
ipcMain.handle('config:salvar', (_e, parcial) => {
  if (!parcial || typeof parcial !== 'object' || Array.isArray(parcial)) return config;
  const antes = config;
  const limpo = { ...parcial };
  for (const c of CAMPOS_FORA_DO_SALVAR) delete limpo[c];
  config = mesclar({ ...config, ...limpo });
  config.apoio = antes.apoio;
  try { salvarConfigEstrito(); }
  catch (e) { config = antes; throw new Error('Não consegui salvar a configuração: ' + e.message); }
  aplicarDiferencasConfig(antes, config);
  return config;
});

// Limpeza de dados (botao das Configuracoes): operacao propria,
// porque as marcacoes da campanha sao campo de dados (A02).
ipcMain.handle('dados:limpar', () => {
  const foto = fotoDados();
  config.campanhaMarcados = {};
  if (!salvarDadosEstrito(foto)) throw new Error(ERRO_SALVAR_DADOS);
  difundirConfig();
  return config;
});

// Remarcar a liga dos itens (botao "Mover para a liga atual" das
// Configuracoes): operacao propria, pelo mesmo motivo do dados:limpar
// — equipamentos sao campo reservado do salvar generico
// (A02), entao a remarcacao feita so no renderer nunca chegava ao
// processo principal e se perdia no restart (regressao apontada na
// reauditoria da 0.40.0; corrigida na 0.40.1).
ipcMain.handle('dados:remarcar-liga', () => {
  const foto = fotoDados();
  let movidos = 0;
  for (const lista of [config.equipamentos || []]) {
    for (const item of lista) {
      if (item && item.liga && item.liga !== config.liga) { item.liga = config.liga; movidos++; }
    }
  }
  if (movidos) {
    if (!salvarDadosEstrito(foto)) return { ok: false, erro: ERRO_SALVAR_DADOS, movidos: 0, equipamentos: config.equipamentos };
    difundirEquipamentos(); difundirConfig();
  }
  return { ok: true, movidos, equipamentos: config.equipamentos };
});

ipcMain.handle('config:migrar', (_e, dados) => {
  const antigo = dados && typeof dados === 'object' ? dados.config : null;
  // B25 (auditoria 2): a migracao devolve o que migrou e se foi
  // COMPLETA. A origem legada so pode ser descartada pelo renderer
  // quando completa=true — se nenhum campo foi aceito, ou se a
  // origem tinha outros campos alem dos migraveis, ela fica
  // preservada para uma decisao de recuperacao, nunca apagada em
  // silencio depois de uma migracao vazia ou parcial.
  const CAMPOS_MIGRAVEIS = ['tema', 'fonte', 'opacidade'];
  if (!antigo || typeof antigo !== 'object' || Array.isArray(antigo)) {
    return { config, migrados: [], completa: false };
  }
  const parcial = {};
  if (typeof antigo.tema === 'string' && antigo.tema) parcial.tema = antigo.tema;
  if (antigo.fonte != null && Number.isFinite(Number(antigo.fonte))) parcial.fonte = Math.min(120, Math.max(70, Number(antigo.fonte)));
  if (antigo.opacidade != null && Number.isFinite(Number(antigo.opacidade))) parcial.opacidade = Math.min(100, Math.max(40, Number(antigo.opacidade)));
  const migrados = Object.keys(parcial);
  const sobras = Object.keys(antigo).filter((k) => !CAMPOS_MIGRAVEIS.includes(k));
  const completa = migrados.length > 0 && sobras.length === 0;
  if (migrados.length) {
    const antes = config;
    config = mesclar({ ...config, ...parcial });
    // 0.42.0: rollback em memoria se o salvamento estrito lancar —
    // memoria e disco nao divergem ate o restart (igual salvar/importar).
    try { salvarConfigEstrito(); } // A25: falha aqui = origem legada preservada
    catch (e) { config = antes; throw e; }
    difundirConfig();
  }
  return { config, migrados, completa };
});

ipcMain.handle('captura:item', async () => capturarItem());

/* ============ Cache e fila de consultas de preco (0.3.2) ============ */
// Clicar de novo no MESMO item dentro de alguns minutos devolve o
// resultado guardado, sem nova busca. E as consultas de itens
// diferentes entram numa fila serial: uma consulta por vez, na
// ordem dos cliques, em vez de disputarem o limite da API.
const CACHE_PRECO_MS = 5 * 60 * 1000;
const cachePreco = new Map();
let cadeiaConsultas = Promise.resolve();
let consultasNaFila = 0;

function chaveCachePreco(d, liga) {
  const mods = Array.isArray(d.modificadores) ? [...d.modificadores].sort() : [];
  return normTxt([liga || '', d.nome || '', d.base || '', d.raridade || '', d.classe || '', d.ilvl || '', ...mods].join('|'));
}
function lerCachePreco(chave) {
  const h = cachePreco.get(chave);
  if (!h) return null;
  if (Date.now() - h.quando > CACHE_PRECO_MS) { cachePreco.delete(chave); return null; }
  return h.resultado;
}
function gravarCachePreco(chave, resultado) {
  cachePreco.set(chave, { quando: Date.now(), resultado });
  if (cachePreco.size > 100) cachePreco.delete(cachePreco.keys().next().value);
}

/* ============ Historico local de precos (0.24.0) ============ */
// Cada consulta nova (fora do cache) grava nome/base, a mediana e a
// moeda em atlas-historico.json (so neste PC, teto de 300 registros).
// O painel mostra "ultima vez" do mesmo item; a Inicio monta o resumo
// da sessao com as entradas desde que o app abriu.
const INICIO_SESSAO = Date.now();
function caminhoHistorico() { return path.join(app.getPath('userData'), 'atlas-historico.json'); }
function lerHistoricoPrecos() {
  try {
    const j = JSON.parse(fs.readFileSync(caminhoHistorico(), 'utf8'));
    return Array.isArray(j) ? j : [];
  } catch { return []; }
}
function registrarHistoricoPreco(d, r, liga) {
  try {
    const hist = lerHistoricoPrecos();
    hist.push({
      nome: String(d.nome || ''), base: String(d.base || ''), liga: liga || '',
      moeda: r.grupo ? r.grupo.moeda : '', mediana: r.grupo ? r.grupo.mediana : null,
      quando: Date.now()
    });
    fs.writeFileSync(caminhoHistorico(), JSON.stringify(hist.slice(-300)), 'utf8');
  } catch {}
}
ipcMain.handle('precos:historico', () => ({ inicioSessao: INICIO_SESSAO, entradas: lerHistoricoPrecos() }));

ipcMain.handle('preco:item', (e, dados) => {
  const d = dados || {};
  const sender = e && e.sender;
  // A08: a liga do pedido fica PRESA na chegada — a fila pode
  // executar depois de o usuario trocar de liga na interface.
  const ligaPedida = String(d.liga || config.liga || '');
  const enviarStatus = (estado, info) => {
    try { if (sender && !sender.isDestroyed()) sender.send('preco:status', { estado, ...(info || {}) }); } catch {}
  };
  const chave = chaveCachePreco(d, ligaPedida);
  const emCache = lerCachePreco(chave);
  if (emCache) {
    registrarPreco('cache: resultado reutilizado para "' + (d.nome || '') + '" na liga "' + ligaPedida + '" (sem nova busca)');
    return Promise.resolve(emCache);
  }
  if (consultasNaFila > 0) enviarStatus('fila', {});
  consultasNaFila++;
  const executar = async () => {
    definirAvisoStatus(enviarStatus);
    try {
      // A08: quando a vez desta consulta chega, outra igual pode
      // ter acabado de preencher o cache — confere antes de buscar.
      const deNovo = lerCachePreco(chave);
      if (deNovo) { registrarPreco('cache (na vez da fila): resultado reutilizado para "' + (d.nome || '') + '" na liga "' + ligaPedida + '"'); return deNovo; }
      const r = await precificarItem(d, ligaPedida);
      if (r && r.ok) { gravarCachePreco(chave, r); registrarHistoricoPreco(d, r, ligaPedida); }
      return r;
    } catch (err) {
      registrarPreco('erro na consulta: ' + (err && err.message ? err.message : String(err)));
      return { ok: false, erro: true, status: err && err.status ? err.status : null };
    } finally {
      consultasNaFila--;
      definirAvisoStatus(null);
    }
  };
  const resultado = cadeiaConsultas.then(executar, executar);
  cadeiaConsultas = resultado.then(() => {}, () => {});
  return resultado;
});

ipcMain.handle('equipamento:adicionar', (_e, item) => {
  if (item && item.nome) {
    const foto = fotoDados();
    config.equipamentos = [{ ...item, quando: Date.now(), liga: item.liga || config.liga }, ...config.equipamentos].slice(0, 50);
    if (!salvarDadosEstrito(foto)) throw new Error(ERRO_SALVAR_DADOS);
    difundirEquipamentos();
    difundirConfig();
    registrarPreco('equipamento salvo: ' + item.nome + ' | classe ' + (item.classe || '') + ' | total de pecas ' + config.equipamentos.length);
  }
  return config.equipamentos;
});

ipcMain.handle('equipamento:remover', (_e, indice) => {
  if (Number.isInteger(indice) && indice >= 0 && indice < config.equipamentos.length) {
    const foto = fotoDados();
    config.equipamentos.splice(indice, 1);
    if (!salvarDadosEstrito(foto)) throw new Error(ERRO_SALVAR_DADOS);
    difundirEquipamentos();
    difundirConfig();
  }
  return config.equipamentos;
});

// Substituicao atomica (A14): remover o ocupante e salvar a peca
// nova numa UNICA operacao, persistida uma vez — o fluxo antigo
// (remover, persistir, adicionar, persistir) perdia a peca antiga
// se a janela fechasse ou a segunda chamada falhasse no meio.
ipcMain.handle('equipamento:substituir', (_e, dados) => {
  const item = dados && dados.item;
  let indice = dados && dados.indice;
  if (!item || !item.nome) return { ok: false, erro: 'Item inválido.', equipamentos: config.equipamentos };
  // B13 (auditoria 2): se a chamada traz a sessao de captura, ela
  // precisa ser a sessao ATUAL e estar aberta — uma captura cuja
  // sessao foi encerrada/trocada durante a espera (icones, perfil
  // importado) nao grava mais nada.
  if (dados && dados.sessaoId != null && (!sessaoEquipAberta || dados.sessaoId !== sessaoEquipId)) {
    registrarPreco('equipamento | substituicao recusada: sessao ' + dados.sessaoId + ' nao e a atual (' + sessaoEquipId + ')');
    return { ok: false, erro: 'A sessão de captura foi encerrada — a peça não foi salva. Capture de novo.', equipamentos: config.equipamentos };
  }
  // B14 (auditoria 2): o indice sozinho pode passar a designar
  // OUTRA peca se a lista mudou durante a espera. Com a identidade
  // do ocupante (quando+texto), confere o indice; se ele mudou de
  // dono, procura a peca pela identidade; se ela sumiu, RECUSA em
  // vez de remover a peca errada.
  const temIdentidade = dados && (dados.ocupanteQuando != null || dados.ocupanteTexto != null);
  if (temIdentidade) {
    const bate = (p) => !!p && (dados.ocupanteQuando == null || p.quando === dados.ocupanteQuando) && (dados.ocupanteTexto == null || p.texto === dados.ocupanteTexto);
    if (!(Number.isInteger(indice) && indice >= 0 && indice < config.equipamentos.length && bate(config.equipamentos[indice]))) {
      indice = config.equipamentos.findIndex(bate);
    }
    if (indice < 0) {
      registrarPreco('equipamento | substituicao recusada: ocupante nao encontrado pela identidade');
      return { ok: false, erro: 'A peça que ocupava o slot mudou durante a captura — a nova peça não foi salva. Capture de novo.', equipamentos: config.equipamentos };
    }
  }
  const foto = fotoDados();
  const lista = [...config.equipamentos];
  if (Number.isInteger(indice) && indice >= 0 && indice < lista.length) lista.splice(indice, 1);
  config.equipamentos = [{ ...item, quando: Date.now(), liga: item.liga || config.liga }, ...lista].slice(0, 50);
  if (!salvarDadosEstrito(foto)) return { ok: false, erro: ERRO_SALVAR_DADOS, equipamentos: config.equipamentos };
  difundirEquipamentos();
  difundirConfig();
  registrarPreco('equipamento salvo (substituicao atomica): ' + item.nome + ' | total de pecas ' + config.equipamentos.length);
  return { ok: true, equipamentos: config.equipamentos };
});

/* ================= Sistema (0.9.0) ================= */
// Sistema: so o que da para medir de verdade (PC e o proprio Atlas).
// O FPS do jogo NAO e acessivel por fora — a tela de Desempenho
// explica isso em vez de fingir um numero.

// Hardware de verdade (0.21.0): placa de video e monitor via CIM do
// Windows (PowerShell, o caminho padrao do sistema), com cache — a
// tela de Desempenho adapta as dicas ao que foi detectado.
let cacheHardware = null;
function lerHardware() {
  if (cacheHardware) return cacheHardware;
  cacheHardware = new Promise((resolve) => {
    const ps = [
      "$ErrorActionPreference='SilentlyContinue'",
      '$g = Get-CimInstance Win32_VideoController | Select-Object -First 1',
      '$m = Get-CimInstance Win32_DesktopMonitor | Where-Object { $_.ScreenWidth } | Select-Object -First 1',
      '[pscustomobject]@{ gpu = $g.Name; hz = $g.CurrentRefreshRate; vramGB = [math]::Round($g.AdapterRAM/1GB,1); monitor = $m.Name; largura = $m.ScreenWidth; altura = $m.ScreenHeight } | ConvertTo-Json -Compress'
    ].join('; ');
    exec('powershell -NoProfile -Command "' + ps.replace(/"/g, '\\"') + '"', { windowsHide: true, timeout: 20000 }, (err, stdout) => {
      if (err) return resolve(null);
      try { resolve(JSON.parse(String(stdout).trim())); } catch { resolve(null); }
    });
  });
  return cacheHardware;
}

ipcMain.handle('sistema:info', async () => {
  const os = require('node:os');
  const mem = process.memoryUsage();
  const cpus = os.cpus() || [];
  const hw = await lerHardware().catch(() => null);
  return {
    versao: VERSAO_ROTULO,
    plataforma: process.platform,
    processador: cpus.length ? cpus[0].model + ' (' + cpus.length + ' núcleos lógicos)' : '—',
    memoriaTotalGB: Math.round((os.totalmem() / 1073741824) * 10) / 10,
    memoriaLivreGB: Math.round((os.freemem() / 1073741824) * 10) / 10,
    memoriaAtlasMB: Math.round(mem.rss / 1048576),
    ligadoHaMin: Math.round(process.uptime() / 60),
    gpu: hw && hw.gpu ? String(hw.gpu) : null,
    vramGB: hw && hw.vramGB ? Number(hw.vramGB) : null,
    monitor: hw && hw.monitor ? String(hw.monitor) : null,
    monitorHz: hw && hw.hz ? Number(hw.hz) : null,
    resolucao: hw && hw.largura ? String(hw.largura) + '×' + String(hw.altura) : null
  };
});

/* ================= Noticias oficiais (0.22.0) ================= */
// Fonte provada: o RSS oficial em portugues do jogo. Cache em disco:
// sem internet, a Inicio mostra a ultima copia salva, com aviso
// discreto — nunca quebra a tela.
let cacheNoticias = null;
function caminhoNoticias() { return path.join(app.getPath('userData'), 'atlas-noticias.json'); }
// 0.48.0 (diretriz 27): o RSS oficial mistura noticias dos DOIS
// jogos no mesmo feed, e a Inicio anuncia noticias do Path of
// Exile 2. Regra (sobre titulo + texto do item): quem menciona
// Path of Exile 2 fica (mesmo citando o 1 — post dos dois
// jogos); quem so menciona o 1 sai; sinais fortes do 1 (a
// expansao Covens of Umbra, versoes 3.xx do primeiro jogo, a
// marca "Path of Exile: <expansao>") tambem saem; sinais do 2
// (versao 0.x, acesso antecipado, nomes de liga/evento do 2)
// ficam; sem sinal nenhum, fica — na duvida, nao esconder
// noticia que pode ser do 2.
function noticiaEhDoPoe2(titulo, descTexto) {
  const t = String(titulo || '') + ' ' + String(descTexto || '');
  if (/path of exile 2/i.test(t)) return true;
  if (/path of exile 1/i.test(t)) return false;
  if (/covens of umbra|covens de umbra/i.test(t)) return false;
  if (/\b3\.\d{2}\b/.test(t)) return false;
  if (/path of exile:\s/i.test(t)) return false;
  if (/\b0\.\d+(\.\d+)?\b/.test(t) || /acesso antecipado/i.test(t) || /last of the druids/i.test(t) || /forbidden rites/i.test(t)) return true;
  return true;
}
// 0.48.0 (diretriz 27): a imagem de cada noticia e a arte
// oficial DO POST dela. O RSS nao traz imagem por item e o
// og:image do topico do forum e a arte generica do site — mas
// o corpo do post traz as artes oficiais da noticia
// (web.poecdn.com/public/news/...): a primeira delas (de
// preferencia fora da pasta do PoE 1) e a imagem do cartao.
// Reaproveita o que o cache anterior ja resolveu (mesmo link)
// e busca no maximo 12 topicos por atualizacao, em paralelo,
// com teto de 6 s cada — falhar nunca quebra o feed: o item
// fica sem imagem e a tela usa o rodizio de artes do jogo.
async function completarImagensNoticias(itens) {
  try {
    const anteriores = {};
    const juntar = (lista) => { for (const a of (lista || [])) if (a && a.link && a.imagem) anteriores[a.link] = a.imagem; };
    if (cacheNoticias && Array.isArray(cacheNoticias.itens)) juntar(cacheNoticias.itens);
    else { try { juntar(JSON.parse(fs.readFileSync(caminhoNoticias(), 'utf8')).itens); } catch {} }
    for (const it of itens) if (!it.imagem && anteriores[it.link]) it.imagem = anteriores[it.link];
    const faltam = itens.filter((it) => !it.imagem).slice(0, 12);
    await Promise.all(faltam.map(async (it) => {
      try {
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), 6000);
        let r;
        try {
          r = await fetch(it.link, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 AtlasDoExilado/' + VERSAO }, signal: ctl.signal });
        } finally { clearTimeout(timer); }
        if (!r.ok) return;
        const html = await r.text();
        const urls = [...html.matchAll(/https:\/\/web\.poecdn\.com\/public\/news\/[^"'\s]+/g)].map((m) => m[0]);
        const escolhida = urls.find((u) => !/\/PoE1\//i.test(u)) || urls[0];
        if (escolhida) it.imagem = escolhida;
      } catch {}
    }));
  } catch {}
  return itens;
}
function parseRss(xml) {
  const itens = [];
  const todos = [];
  const blocos = String(xml).match(/<item>[\s\S]*?<\/item>/g) || [];
  const limpa = (s) => String(s || '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").trim();
  for (const b of blocos.slice(0, 30)) {
    const titulo = limpa((b.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/) || [])[1]);
    const link = String((b.match(/<link>([\s\S]*?)<\/link>/) || [])[1] || '').trim();
    const data = String((b.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1] || '').trim();
    if (!titulo || !/^https:\/\//i.test(link)) continue;
    // 0.47.0 (feed da Inicio): resumo curto a partir do texto da
    // descricao do item (sem tags e sem o link "Ler Mais") e a
    // imagem do proprio item, quando o feed trouxer uma
    // (media:content, enclosure ou img na descricao). O RSS
    // oficial atual nao traz imagem por item — nesses casos a
    // tela usa a arte do proprio Atlas como reserva.
    const descBruta = String((b.match(/<description>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/description>/) || [])[1] || '');
    let imagem = '';
    const mImg = b.match(/<media:content[^>]*url="([^"]+)"/i) || b.match(/<enclosure[^>]*url="([^"]+)"/i) || descBruta.match(/<img[^>]*src="([^"]+)"/i);
    if (mImg && /^https:\/\//i.test(mImg[1])) imagem = mImg[1];
    const descTexto = limpa(descBruta.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
    const resumo = descTexto.replace(/Ler Mais\.?$/i, '').trim().slice(0, 320);
    const item = { titulo, link, data, resumo, imagem };
    todos.push(item);
    // 0.48.0 (diretriz 27): so noticias do Path of Exile 2.
    if (noticiaEhDoPoe2(titulo, descTexto)) itens.push(item);
  }
  // Se um dia o filtro tirasse tudo (feed atipico), mostrar o
  // feed inteiro e melhor que uma Inicio vazia.
  return itens.length ? itens : todos;
}
ipcMain.handle('noticias:ler', async () => {
  try {
    const resp = await fetch('https://br.pathofexile.com/news/rss', {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 AtlasDoExilado/' + VERSAO }
    });
    if (!resp.ok) throw new Error('http ' + resp.status);
    const itens = await completarImagensNoticias(parseRss(await resp.text()));
    if (!itens.length) throw new Error('rss vazio');
    cacheNoticias = { quando: Date.now(), itens };
    try { fs.writeFileSync(caminhoNoticias(), JSON.stringify(cacheNoticias), 'utf8'); } catch {}
    return { ok: true, itens, quando: cacheNoticias.quando, cache: false };
  } catch {
    if (!cacheNoticias) { try { cacheNoticias = JSON.parse(fs.readFileSync(caminhoNoticias(), 'utf8')); } catch {} }
    if (cacheNoticias && Array.isArray(cacheNoticias.itens) && cacheNoticias.itens.length) {
      return { ok: true, itens: cacheNoticias.itens, quando: cacheNoticias.quando, cache: true };
    }
    return { ok: false, itens: [] };
  }
});

/* ================= App: sistema e dados (0.21.0) ================= */
ipcMain.handle('app:iniciar-windows', (_e, valor) => {
  const foto = fotoDados();
  // B69 (auditoria 2): a reversao NAO pode presumir que o estado
  // anterior era o oposto do pedido — preferencia e sistema podem
  // divergir. Le o estado REAL do Windows antes de mudar, restaura
  // ESSE valor se a gravacao falhar e confere a reversao.
  let anteriorReal = null;
  try { anteriorReal = !!app.getLoginItemSettings().openAtLogin; } catch {}
  try {
    app.setLoginItemSettings({ openAtLogin: !!valor });
    config.iniciarComWindows = !!valor;
    if (!salvarDadosEstrito(foto)) {
      // Desfaz tambem o registro no Windows: tela, disco e sistema
      // nao podem divergir sobre esta opcao.
      if (anteriorReal !== null) {
        try {
          app.setLoginItemSettings({ openAtLogin: anteriorReal });
          const conferido = !!app.getLoginItemSettings().openAtLogin;
          if (conferido !== anteriorReal) registrarPreco('app | iniciar-windows: REVERSAO NAO CONFIRMOU (esperado ' + anteriorReal + ', sistema ' + conferido + ')');
        } catch (eRev) { registrarPreco('app | iniciar-windows: falha ao reverter (' + (eRev && eRev.message) + ')'); }
      }
      return { ok: false, erro: ERRO_SALVAR_DADOS };
    }
    return { ok: true, valor: app.getLoginItemSettings().openAtLogin };
  } catch { restaurarDados(foto); return { ok: false }; }
});

function rotuloDaTag(tag) {
  const t = String(tag || '').replace(/^v/, '');
  const base = (t.split('-')[0] || '').split('.');
  const rotulo = base.length >= 2 ? base[0] + '.' + base[1] : (base[0] || t);
  return /beta/i.test(t) ? rotulo + ' Beta' : rotulo;
}
function compararVersoes(a, b) {
  const pa = String(a).split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b).split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0); }
  return 0;
}

ipcMain.handle('app:verificar-atualizacao', async () => {
  try {
    const resp = await fetch('https://api.github.com/repos/PapaiW/atlas-do-exilado/releases?per_page=10', {
      headers: { 'User-Agent': 'AtlasDoExilado/' + VERSAO, 'Accept': 'application/vnd.github+json' }
    });
    if (resp.status === 404) return { ok: false, motivo: 'Ainda não há uma versão publicada para baixar.', versaoAtual: VERSAO_ROTULO };
    if (!resp.ok) return { ok: false, motivo: 'Não consegui verificar agora (erro ' + resp.status + ').', versaoAtual: VERSAO_ROTULO };
    const lista = await resp.json();
    const rel = Array.isArray(lista) ? lista.find((r) => r && !r.draft) : null;
    if (!rel) return { ok: false, motivo: 'Ainda não há uma versão publicada para baixar.', versaoAtual: VERSAO_ROTULO };
    const tag = String(rel.tag_name || '');
    const baseRemota = tag.replace(/^v/, '').split('-')[0];
    const temNova = compararVersoes(baseRemota, VERSAO) > 0;
    return { ok: true, versaoAtual: VERSAO_ROTULO, temNova, versaoNova: rotuloDaTag(tag), url: rel.html_url || '' };
  } catch { return { ok: false, motivo: 'Sem conexão para verificar agora.', versaoAtual: VERSAO_ROTULO }; }
});

// Atualizacao automatica (electron-updater, provedor GitHub publico,
// sem token embutido): so roda no app instalado (empacotado). Verifica
// ao abrir quando a opcao esta ligada, baixa em segundo plano e, com o
// download pronto, oferece reiniciar para aplicar (quitAndInstall).
function configurarAtualizacaoAutomatica() {
  if (!app.isPackaged) return;
  try {
    autoUpdater.allowPrerelease = true; // canal beta: enxerga os pre-lancamentos
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.on('update-downloaded', async (info) => {
      try {
        const versaoNova = rotuloDaTag('v' + ((info && info.version) || ''));
        const r = await dialog.showMessageBox({
          type: 'info',
          title: 'Atualização do Atlas',
          message: 'A versão ' + versaoNova + ' do Atlas foi baixada e está pronta para instalar.',
          detail: 'Reinicie o Atlas agora para aplicar a atualização. Se preferir, ela é aplicada sozinha na próxima vez que você fechar o Atlas.',
          buttons: ['Reiniciar agora', 'Depois'],
          defaultId: 0,
          cancelId: 1
        });
        if (r.response === 0) autoUpdater.quitAndInstall();
      } catch {}
    });
    autoUpdater.on('error', (e) => { try { registrarPreco('atualizacao automatica | erro: ' + ((e && e.message) || e)); } catch {} });
    if (config.atualizacaoAutomatica !== false) {
      setTimeout(() => { try { autoUpdater.checkForUpdates().catch(() => {}); } catch {} }, 12000);
    }
  } catch {}
}

ipcMain.handle('app:notificar', (_e, dados) => {
  try {
    if (!Notification.isSupported()) return { ok: false };
    const n = new Notification({
      title: String((dados && dados.titulo) || 'Atlas do Exilado'),
      body: String((dados && dados.texto) || ''),
      icon: ICONE
    });
    n.show();
    return { ok: true };
  } catch { return { ok: false }; }
});

ipcMain.handle('config:exportar', async () => {
  try {
    const r = await dialog.showSaveDialog(janelaPrincipal, {
      title: 'Exportar configurações do Atlas',
      defaultPath: 'atlas-configuracoes.json',
      filters: [{ name: 'Configurações do Atlas', extensions: ['json'] }]
    });
    if (r.canceled || !r.filePath) return { ok: false, cancelado: true };
    const exportavel = { ...config };
    delete exportavel.apoio; // A03: a chave Pix nao sai do app
    delete exportavel.modoEfetivo;
    fs.writeFileSync(r.filePath, JSON.stringify(exportavel, null, 2), 'utf8');
    return { ok: true, caminho: r.filePath };
  } catch { return { ok: false }; }
});

// B47 (auditoria 2): validacao estrutural da importacao ANTES de
// mesclar/salvar. A 0.44.1 aceitava colecoes com entradas nulas
// (uma build nula quebrava a tela de Builds ao ler b.nome) e
// numeros invalidos (opacidade textual virava NaN na janela).
// Retorna a mensagem do primeiro problema, nomeando o campo.
function erroValidacaoImportacao(dados) {
  const ehObjeto = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  for (const campo of ['equipamentos']) {
    if (dados[campo] !== undefined) {
      if (!Array.isArray(dados[campo])) return 'O campo "' + campo + '" deveria ser uma lista.';
      if (dados[campo].some((e) => !ehObjeto(e))) return 'O campo "' + campo + '" tem entradas inválidas (item vazio ou fora do formato).';
    }
  }
  if (dados.builds !== undefined) {
    if (!Array.isArray(dados.builds)) return 'O campo "builds" deveria ser uma lista.';
    if (dados.builds.some((b) => !ehObjeto(b) || typeof b.nome !== 'string')) return 'O campo "builds" tem uma build inválida (sem nome ou fora do formato).';
  }
  if (dados.campanhaMarcados !== undefined && !ehObjeto(dados.campanhaMarcados)) return 'O campo "campanhaMarcados" deveria ser um objeto.';
  if (dados.atalhos !== undefined) {
    if (!ehObjeto(dados.atalhos)) return 'O campo "atalhos" deveria ser um objeto.';
    if (Object.values(dados.atalhos).some((v) => typeof v !== 'string')) return 'O campo "atalhos" tem uma tecla fora do formato.';
  }
  for (const campo of ['fonte', 'opacidade']) {
    if (dados[campo] !== undefined && !Number.isFinite(Number(dados[campo]))) return 'O campo "' + campo + '" deveria ser um número.';
  }
  if (dados.janela !== undefined && dados.janela !== null) {
    const j = dados.janela;
    if (!ehObjeto(j) || !Number.isFinite(j.width) || !Number.isFinite(j.height)) return 'O campo "janela" está fora do formato.';
  }
  return null;
}

ipcMain.handle('config:importar', async () => {
  try {
    const r = await dialog.showOpenDialog(janelaPrincipal, {
      title: 'Importar configurações do Atlas',
      filters: [{ name: 'Configurações do Atlas', extensions: ['json'] }],
      properties: ['openFile']
    });
    if (r.canceled || !r.filePaths || !r.filePaths.length) return { ok: false, cancelado: true };
    // 0.42.0: o mesmo teto da importacao de build (16 MB), conferido
    // ANTES de ler/parsear — um arquivo gigante nao trava o processo.
    let tamanho = 0;
    try { tamanho = fs.statSync(r.filePaths[0]).size; } catch { return { ok: false, erro: 'Não consegui ler esse arquivo.' }; }
    if (tamanho > 16 * 1024 * 1024) return { ok: false, erro: 'Arquivo grande demais para importar (limite de 16 MB).' };
    const dados = JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8'));
    if (!dados || typeof dados !== 'object' || Array.isArray(dados)) return { ok: false, erro: 'Arquivo inválido.' };
    delete dados.apoio; // A03: importar nunca define a chave do Apoiar
    // B47: estrutura interna validada antes de substituir o perfil;
    // com problema, nada e mesclado nem salvo e o campo e nomeado.
    const erroVal = erroValidacaoImportacao(dados);
    if (erroVal) return { ok: false, erro: 'Arquivo recusado: ' + erroVal };
    if (dados.fonte !== undefined) dados.fonte = Math.min(120, Math.max(70, Number(dados.fonte)));
    if (dados.opacidade !== undefined) dados.opacidade = Math.min(100, Math.max(40, Number(dados.opacidade)));
    const antes = config;
    config = mesclar({ ...config, ...dados });
    config.apoio = antes.apoio;
    try { salvarConfigEstrito(); }
    catch { config = antes; return { ok: false, erro: 'Não consegui salvar a configuração importada.' }; }
    aplicarDiferencasConfig(antes, config);
    return { ok: true, config };
  } catch { return { ok: false, erro: 'Não consegui ler esse arquivo.' }; }
});

/* ================= Árvore de passivas: dados oficiais (0.14.0) =================
   Arquivo assets/arvore.json gerado a partir do export oficial da GGG
   (grindinggear/poe2-skilltree-export, data.json): nós com posição,
   nome e efeitos, já resumidos. Leitura com cache em memória. */
let cacheArvore = null;
ipcMain.handle('craft:ler', () => {
  try {
    return JSON.parse(fs.readFileSync(path.join(RAIZ, 'assets', 'craft.json'), 'utf8'));
  } catch { return null; }
});

/* Icones dos itens: mapa nome -> URL do icone (arte oficial do jogo,
   servida pela wiki da comunidade a partir dos arquivos do jogo).
   O mapa vem pronto em assets/icones.json — cobre bases, unicos,
   moedas, gemas e consumiveis, com nomes em ingles e portugues
   (casados pelos catalogos oficiais EN/BR do trade). */
let cacheIcones = null;
ipcMain.handle('icones:itens', () => {
  if (cacheIcones) return cacheIcones;
  try {
    cacheIcones = JSON.parse(fs.readFileSync(path.join(RAIZ, 'assets', 'icones.json'), 'utf8'));
  } catch { cacheIcones = {}; }
  return cacheIcones;
});

ipcMain.handle('arvore:ler', () => {
  if (cacheArvore) return cacheArvore;
  try {
    cacheArvore = JSON.parse(fs.readFileSync(path.join(RAIZ, 'assets', 'arvore.json'), 'utf8'));
  } catch { cacheArvore = null; }
  return cacheArvore;
});

/* ================= Builds: importar (0.18.1) ================= */
// Mecanismo de importacao unico, seguindo o caminho que ja funciona
// no programa de referencia do Weslley (estudado e aplicado aqui,
// com os textos e a estrutura do Atlas):
// - Codigo do Path of Building (base64url de um XML comprimido com
//   zlib) ou o XML cru, colado direto no campo.
// - Links diretos de codigo (pobb.in, poe2db.tw/pob, pob.codes/b,
//   maxroll.gg/poe2/pob/<id>, poe.ninja/poe2/pob/<id>): resolvidos
//   pelas rotas publicas de codigo cru de cada servico, com tempo
//   limite, teto de tamanho e conferencia do formato.
// - Links de GUIA (Mobalytics, guia do Maxroll, pagina de personagem
//   do poe.ninja) NAO sao raspados: o Atlas guarda a fonte e mostra
//   o passo a passo para copiar o codigo que o proprio guia oferece
//   e colar no mesmo campo.
// - Arquivo .build (JSON oficial do Build Planner da GGG) colado no
//   campo de texto: os ids de texto das passivas sao resolvidos
//   para os numeros da arvore oficial (assets/arvore-ids.json).
const zlib = require('node:zlib');

function desescaparXml(s) {
  return String(s || '')
    .replace(/&apos;/g, "'").replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}
function attrsDe(textoAttrs) {
  const out = {};
  const re = /([\w:-]+)="([^"]*)"/g;
  let m;
  while ((m = re.exec(String(textoAttrs || '')))) out[m[1]] = desescaparXml(m[2]);
  return out;
}

// Um codigo do PoB e base64url (com - e _) de um XML comprimido, sem
// espacos; o XML cru tambem e aceito.
function pareceCodigoPob(texto) {
  if (typeof texto !== 'string') return false;
  const t = texto.trim();
  if (t.length < 100) return false;
  if (t.startsWith('<')) return t.includes('<PathOfBuilding');
  return /^[A-Za-z0-9+/=_-]+$/.test(t);
}

// Pesca a URL de dentro do texto colado (link copiado com legenda)
// e devolve um URL valido, ou null quando nao ha link.
function extrairUrlSolta(texto) {
  let t = String(texto || '').trim();
  if (!t) return null;
  if (/\s/.test(t)) {
    const achou = t.match(/(?:https?:\/\/)?(?:www\.)?(?:poe\.ninja|poe2\.ninja|pobb\.in|maxroll\.gg|mobalytics\.gg|poe2db\.tw|pob\.codes)\/\S+/i);
    if (!achou) return null;
    t = achou[0].replace(/[),.;]+$/, '');
  }
  const comEsquema = /^https?:\/\//i.test(t) ? t : 'https://' + t;
  let url;
  try { url = new URL(comEsquema); } catch { return null; }
  if (!url.hostname.includes('.')) return null;
  return url;
}

const SEG_ID = /^[A-Za-z0-9._~-]+$/;
function segmentosDe(url) {
  const hashPath = url.hash ? url.hash.replace(/^#/, '/') : '';
  return (url.pathname + hashPath).split('/').filter(Boolean)
    .map((s) => s.replace(/[),.;]+$/, ''));
}

// Rotas publicas de codigo cru para um link de compartilhamento PoB.
// Devolve { rotulo, hosts, urls } ou null se nao for link direto.
function rotasCodigoCru(url) {
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  const seg = segmentosDe(url);
  const idOk = (s) => SEG_ID.test(s || '') && s !== '.' && s !== '..';
  if (host === 'pobb.in') {
    if (!seg.length || !seg.every(idOk)) return null;
    const parte = '/' + seg.join('/');
    if (seg[0] === 'pob') return { rotulo: 'pobb.in', hosts: ['pobb.in'], urls: ['https://pobb.in' + parte] };
    if (seg[seg.length - 1] === 'raw') return { rotulo: 'pobb.in', hosts: ['pobb.in'], urls: ['https://pobb.in' + parte] };
    return { rotulo: 'pobb.in', hosts: ['pobb.in'], urls: ['https://pobb.in' + parte + '/raw', 'https://pobb.in/pob' + parte] };
  }
  if (host === 'maxroll.gg' && seg[0] === 'poe2' && seg[1] === 'pob' && idOk(seg[2])) {
    return { rotulo: 'Maxroll', hosts: ['maxroll.gg'], urls: ['https://maxroll.gg/poe2/api/pob/' + seg[2]] };
  }
  if (host === 'poe.ninja' && seg[0] === 'poe2' && seg[1] === 'pob' && idOk(seg[2])) {
    return { rotulo: 'poe.ninja', hosts: ['poe.ninja'], urls: ['https://poe.ninja/poe2/pob/raw/' + seg[2]] };
  }
  if (host === 'poe2.ninja' && seg[0] === 'pob' && idOk(seg[1])) {
    return { rotulo: 'poe.ninja', hosts: ['poe.ninja', 'poe2.ninja'], urls: ['https://poe.ninja/poe2/pob/raw/' + seg[1]] };
  }
  if (host === 'poe2db.tw' && seg[0] === 'pob' && idOk(seg[1])) {
    return { rotulo: 'poe2db', hosts: ['poe2db.tw'], urls: ['https://poe2db.tw/pob/' + seg[1] + '/raw'] };
  }
  if (host === 'pob.codes' && seg[0] === 'b' && idOk(seg[1])) {
    return { rotulo: 'pob.codes', hosts: ['api.pob.codes', 'pob.codes'], urls: ['https://api.pob.codes/' + seg[1] + '/raw'] };
  }
  return null;
}

async function buscarTexto(url, timeoutMs, maxBytes) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'AtlasDoExilado/' + VERSAO, Accept: 'text/plain' },
      redirect: 'follow',
      signal: ctrl.signal
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    // A31: o teto vale DURANTE a leitura, em pedacos — nada de
    // materializar a resposta inteira para so depois medir.
    // B31 (auditoria 2): resposta SEM leitor limitado e
    // REJEITADA — o caminho antigo lia o corpo inteiro com
    // res.text() e so media depois, sem teto durante a leitura.
    const leitor = res.body && res.body.getReader ? res.body.getReader() : null;
    if (!leitor) throw new Error('resposta sem leitura limitada'); 
    const pedacos = [];
    let total = 0;
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) { try { await leitor.cancel(); } catch {} throw new Error('resposta grande demais'); }
      pedacos.push(Buffer.from(value));
    }
    return { texto: Buffer.concat(pedacos).toString('utf8'), urlFinal: res.url || url };
  } finally {
    clearTimeout(timer);
  }
}

// Busca o codigo cru num link direto, tentando as rotas candidatas
// e conferindo o host final e o formato da resposta.
async function buscarCodigoDoLink(share) {
  for (const url of share.urls) {
    try {
      const { texto, urlFinal } = await buscarTexto(url, 20000, 4 * 1024 * 1024);
      let hostFinal = null;
      try { hostFinal = new URL(urlFinal).hostname; } catch {}
      if (!share.hosts.includes(hostFinal)) throw new Error('redirect inesperado');
      const codigo = texto.trim();
      if (!pareceCodigoPob(codigo)) throw new Error('resposta nao parece codigo do PoB');
      return codigo;
    } catch { /* tenta a proxima rota candidata */ }
  }
  throw new Error('Não consegui buscar a build nesse link do ' + share.rotulo + '. Confira se o link está certo e se há internet — ou cole o código do Path of Building direto no campo.');
}

function decodificarPob(texto) {
  const t = String(texto || '').trim();
  // B31 (auditoria 2): os tetos valem ANTES de cada conversao.
  // XML cru tambem tem teto (32 MB, o mesmo da descompressao).
  if (t.startsWith('<')) return t.length <= 32 * 1024 * 1024 && t.includes('<PathOfBuilding') ? t : null;
  let b64 = t.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4) b64 += '=';
  // Base64: o tamanho decodificado e ~3/4 do texto — acima de
  // ~22,4 milhoes de caracteres o buffer passaria de 16 MB,
  // entao rejeita ANTES de materializar o Buffer (a regra
  // antiga media so depois de decodificar).
  if (b64.length > 22400000) return null;
  let buf;
  try { buf = Buffer.from(b64, 'base64'); } catch { return null; }
  if (!buf.length || buf.length > 16 * 1024 * 1024) return null; // A31: teto de entrada
  for (const tentar of [
    () => zlib.inflateSync(buf, { maxOutputLength: 32 * 1024 * 1024 }),
    () => zlib.inflateRawSync(buf, { maxOutputLength: 32 * 1024 * 1024 }),
    () => zlib.inflateRawSync(buf.subarray(2), { maxOutputLength: 32 * 1024 * 1024 })
  ]) {
    try { return tentar().toString('utf8'); } catch { /* proxima forma */ }
  }
  return null;
}

// Itens do XML: <Item id="N"> com o texto do item (raridade, nome,
// base nas primeiras linhas — o mesmo texto que o jogo copia).
function parseItensXml(xml) {
  const mapa = new Map();
  const re = /<Item\s+id="(\d+)"[^>]*>([\s\S]*?)<\/Item>/g;
  let m;
  while ((m = re.exec(xml))) {
    const linhas = desescaparXml(m[2]).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (!linhas.length) continue;
    let raridade = '';
    let resto = linhas;
    if (/^Rarity:/i.test(linhas[0])) {
      raridade = linhas[0].replace(/^Rarity:\s*/i, '').trim();
      resto = linhas.slice(1);
    }
    let nome = resto[0] || '';
    let base = '';
    if (/^(RARE|UNIQUE)$/i.test(raridade) && resto.length > 1) base = resto[1];
    mapa.set(m[1], { nome, base, raridade });
  }
  return mapa;
}

function parsePobXml(xml) {
  if (!xml || !xml.includes('<PathOfBuilding')) return null;
  const mBuild = xml.match(/<Build\s+([^>]*?)>/);
  const bAttrs = mBuild ? attrsDe(mBuild[1]) : {};
  const classe = bAttrs.className || '';
  const ascend = bAttrs.ascendClassName && bAttrs.ascendClassName !== 'None' ? bAttrs.ascendClassName : '';
  const nivel = Number(bAttrs.level) || 0;
  const itensPorId = parseItensXml(xml);

  // Equipamentos: TODOS os conjuntos de itens (ItemSet) sao
  // preservados separados (B43, auditoria 2) — antes so o ativo
  // era lido e o resto se perdia na importacao. As variantes
  // usam o conjunto que o PoB marca como ativo; os demais ficam
  // guardados na build (conjuntosItens), sem misturar.
  const mItems = xml.match(/<Items\s+([^>]*?)>/);
  const itemAtivo = mItems ? (attrsDe(mItems[1]).activeItemSet || '1') : '1';
  const conjuntosItens = [];
  const reSet = /<ItemSet\s+([^>]*?)>([\s\S]*?)<\/ItemSet>/g;
  let mSet;
  while ((mSet = reSet.exec(xml))) {
    const attrsSet = attrsDe(mSet[1]);
    const itensDoSet = [];
    const reSlot = /<Slot\s+([^>]*?)\/>/g;
    let mSlot;
    while ((mSlot = reSlot.exec(mSet[2]))) {
      const a = attrsDe(mSlot[1]);
      const id = String(a.itemId || '0');
      if (id === '0') continue;
      const item = itensPorId.get(id);
      if (item && item.nome) itensDoSet.push({ nome: item.nome, base: item.base, slot: a.name || '' });
    }
    conjuntosItens.push({ id: String(attrsSet.id || ''), titulo: attrsSet.title || ('Conjunto ' + (conjuntosItens.length + 1)), itens: itensDoSet });
  }
  const setItensAtivo = conjuntosItens.find((c) => c.id === String(itemAtivo)) || conjuntosItens[0] || null;
  const itens = setItensAtivo ? setItensAtivo.itens : [];

  // Habilidades e suportes: cada <Skill> agrupa gemas; suporte e a
  // gema cujo gemId/skillId marca Support (formato do proprio PoB).
  // B43 (auditoria 2): a leitura e POR CONJUNTO de habilidades
  // (SkillSet), com escopo na secao <Skills> — a regra antiga
  // varria o XML inteiro e fundia TODOS os conjuntos num so,
  // misturando fases. As variantes usam o conjunto ativo do PoB;
  // os demais ficam guardados na build (conjuntosHabilidades).
  function lerSkillsDoTrecho(trecho) {
    const habs = [];
    const flat = [];
    const vistos = new Set();
    const reSkill = /<Skill(?:\s+([^>]*?))?>([\s\S]*?)<\/Skill>/g;
    let mSkill;
    while ((mSkill = reSkill.exec(trecho))) {
      const sAttrs = mSkill[1] ? attrsDe(mSkill[1]) : {};
      const slotSkill = sAttrs.slot || '';
      const corpo = mSkill[2] || '';
      const gemas = [];
      const reGem = /<Gem\s+([^>]*?)\/>/g;
      let mGem;
      while ((mGem = reGem.exec(corpo))) {
        const a = attrsDe(mGem[1]);
        const nome = (a.nameSpec || '').trim();
        if (!nome) continue;
        const suporte = /SupportGem/.test(a.gemId || '') || /^Support/.test(a.skillId || '');
        gemas.push({ nome, suporte, nivel: Number(a.level) || 0, qualidade: Number(a.quality) || 0 });
      }
      if (!gemas.length) continue;
      const ativas = gemas.filter((g) => !g.suporte);
      const suportes = gemas.filter((g) => g.suporte).map((g) => ({ nome: g.nome, nivel: g.nivel }));
      if (ativas.length) {
        habs.push({ nome: ativas[0].nome, nivel: ativas[0].nivel, qualidade: ativas[0].qualidade, slot: slotSkill, suportes });
        for (let i = 1; i < ativas.length; i++) habs.push({ nome: ativas[i].nome, nivel: ativas[i].nivel, qualidade: ativas[i].qualidade, slot: slotSkill, suportes: [] });
      } else if (suportes.length) {
        habs.push({ nome: suportes[0].nome, nivel: suportes[0].nivel, qualidade: 0, slot: slotSkill, suportes: suportes.slice(1) });
      }
      for (const g of gemas) if (!vistos.has(g.nome)) { vistos.add(g.nome); flat.push(g.nome); }
    }
    return { habilidades: habs, gemas: flat };
  }
  const conjuntosHabilidades = [];
  {
    const mSkills = xml.match(/<Skills\s+([^>]*?)>([\s\S]*?)<\/Skills>/);
    const habAtivo = mSkills ? (attrsDe(mSkills[1]).activeSkillSet || '') : '';
    const secaoSkills = mSkills ? mSkills[2] : '';
    const reSetSkill = /<SkillSet\s+([^>]*?)>([\s\S]*?)<\/SkillSet>/g;
    let mSetSkill;
    let achouSet = false;
    while ((mSetSkill = reSetSkill.exec(secaoSkills))) {
      achouSet = true;
      const aSet = attrsDe(mSetSkill[1]);
      const lido = lerSkillsDoTrecho(mSetSkill[2]);
      conjuntosHabilidades.push({ id: String(aSet.id || ''), titulo: aSet.title || ('Conjunto ' + (conjuntosHabilidades.length + 1)), habilidades: lido.habilidades, gemas: lido.gemas });
    }
    if (!achouSet && secaoSkills) {
      const lido = lerSkillsDoTrecho(secaoSkills);
      if (lido.habilidades.length) conjuntosHabilidades.push({ id: '1', titulo: 'Conjunto 1', habilidades: lido.habilidades, gemas: lido.gemas });
    }
    var setHabAtivo = conjuntosHabilidades.find((c) => c.id && c.id === String(habAtivo)) || conjuntosHabilidades[0] || null;
  }
  const habilidades = setHabAtivo ? setHabAtivo.habilidades : [];
  const gemasFlat = setHabAtivo ? setHabAtivo.gemas : [];

  // Variantes: cada <Spec> da arvore, com os nos e as joias dos
  // encaixes (Socket itemId -> nome do item).
  const variantes = [];
  const reSpec = /<Spec\s+([^>]*?)>([\s\S]*?)<\/Spec>|<Spec\s+([^>]*?)\/>/g;
  let mSpec;
  while ((mSpec = reSpec.exec(xml))) {
    const a = attrsDe(mSpec[1] || mSpec[3] || '');
    const corpo = mSpec[2] || '';
    const nos = String(a.nodes || '').split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n) && n > 0);
    const joias = [];
    const reSock = /<Socket\s+([^>]*?)\/>/g;
    let mSock;
    while ((mSock = reSock.exec(corpo))) {
      const sa = attrsDe(mSock[1]);
      const item = itensPorId.get(String(sa.itemId || ''));
      if (item && item.nome) joias.push(item.nome);
    }
    variantes.push({
      nome: a.title || ('Árvore ' + (variantes.length + 1)),
      itens,
      gemas: gemasFlat,
      habilidades,
      joias,
      // B43: de quais conjuntos (ativos no PoB) vieram os itens
      // e as habilidades desta variante — rotulo para a tela nao
      // misturar fases nem creditar conjunto alheio.
      conjuntoItens: setItensAtivo ? setItensAtivo.titulo : '',
      conjuntoHabilidades: setHabAtivo ? setHabAtivo.titulo : '',
      passivas: nos.length ? nos.length + ' nós marcados na árvore' : '',
      nos
    });
  }
  if (!variantes.length && (habilidades.length || itens.length)) {
    variantes.push({ nome: 'Build', itens, gemas: gemasFlat, habilidades, joias: [], passivas: '', nos: [], conjuntoItens: setItensAtivo ? setItensAtivo.titulo : '', conjuntoHabilidades: setHabAtivo ? setHabAtivo.titulo : '' });
  }
  if (!variantes.length) return null;
  const ativa = variantes.length === 1 ? variantes[0] : null;
  const nome = (ativa && ativa.nome && ativa.nome !== 'Árvore 1') ? ativa.nome
    : [classe, ascend].filter(Boolean).join(' ') || 'Build do Path of Building';
  return { nome, classe: [classe, ascend].filter(Boolean).join(' · '), nivel, variantes, conjuntosItens, conjuntosHabilidades };
}

// Nome legivel a partir do id interno da gema do arquivo .build
// ("Metadata/Items/Gems/SkillGemMagnifiedEffect" -> "Magnified Effect").
function nomeGemaDoId(id) {
  let cauda = String(id || '').split('/').pop() || '';
  cauda = cauda.replace(/^(SkillGem|SupportGem|Gem)/, '');
  cauda = cauda.replace(/(One|Two|Three|Four|Five)$/, (m) => ({ One: ' I', Two: ' II', Three: ' III', Four: ' IV', Five: ' V' }[m] || ''));
  return cauda.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/\s+/g, ' ').trim();
}
function limparMarcacaoBuild(texto) {
  let out = String(texto ?? '');
  for (let i = 0; i < 6; i++) {
    const prox = out.replace(/<[a-zA-Z][^>]*>\{([^{}]*)\}/g, '$1');
    if (prox === out) break;
    out = prox;
  }
  return out.replace(/[{}]/g, '').trim();
}
let cacheIdsArvore = null;
function mapaIdsArvore() {
  if (cacheIdsArvore) return cacheIdsArvore;
  try { cacheIdsArvore = JSON.parse(fs.readFileSync(path.join(RAIZ, 'assets', 'arvore-ids.json'), 'utf8')); }
  catch { cacheIdsArvore = {}; }
  return cacheIdsArvore;
}

// Arquivo .build (JSON oficial do Build Planner): name, ascendancy,
// passives (ids de texto), skills (ids com support_skills) e
// inventory_slots (unique_name / anotacoes).
function parseBuildFile(texto) {
  // B31: teto ANTES do JSON.parse (arquivo .build real tem
  // poucos KB; 4 MB e folga enorme).
  if (typeof texto !== 'string' || texto.length > 4 * 1024 * 1024) return null;
  let j;
  try { j = JSON.parse(texto); } catch { return null; }
  if (!j || typeof j !== 'object') return null;
  const ids = mapaIdsArvore();
  const nos = [];
  for (const p of (Array.isArray(j.passives) ? j.passives : [])) {
    const pid = typeof p === 'string' ? p : (p && typeof p.id === 'string' ? p.id : '');
    if (pid && ids[pid]) nos.push(ids[pid]);
  }
  const habilidades = [];
  const gemasFlat = [];
  const vistos = new Set();
  for (const s of (Array.isArray(j.skills) ? j.skills : [])) {
    const sid = typeof s === 'string' ? s : (s && typeof s.id === 'string' ? s.id : '');
    if (!sid) continue;
    const nome = nomeGemaDoId(sid);
    const suportes = [];
    for (const sup of (s && Array.isArray(s.support_skills) ? s.support_skills : [])) {
      const supId = typeof sup === 'string' ? sup : (sup && typeof sup.id === 'string' ? sup.id : '');
      if (supId) suportes.push(nomeGemaDoId(supId));
    }
    if (nome) {
      habilidades.push({ nome, suportes });
      for (const n of [nome, ...suportes]) if (n && !vistos.has(n)) { vistos.add(n); gemasFlat.push(n); }
    }
  }
  const itens = [];
  for (const slot of (Array.isArray(j.inventory_slots) ? j.inventory_slots : [])) {
    if (!slot || typeof slot !== 'object') continue;
    const nome = limparMarcacaoBuild(slot.unique_name || slot.additional_text || '');
    if (nome) itens.push({ nome, base: '', slot: String(slot.inventory_id || '') });
  }
  if (!nos.length && !habilidades.length && !itens.length) return null;
  return {
    nome: limparMarcacaoBuild(j.name || '') || 'Build (arquivo .build)',
    classe: '',
    nivel: 0,
    variantes: [{
      nome: limparMarcacaoBuild(j.name || '') || 'Build',
      itens, gemas: gemasFlat, habilidades, joias: [],
      passivas: nos.length ? nos.length + ' nós marcados na árvore' : '',
      nos
    }]
  };
}

// Passo a passo (textos do Atlas) para links de guia: o guia nao e
// raspado; a fonte fica guardada e o codigo vem do proprio guia.
function passosGuia(site) {
  if (site === 'mobalytics') return [
    'Abra o guia no Mobalytics (o link fica guardado como fonte da build).',
    'No guia, procure a caixa "Build Planner Export" (em geral à direita, no topo). Se tiver "Copy Code", clique e copie o código do Path of Building. Alguns guias também trazem um link pobb.in no texto — serve igual.',
    'Se só tiver "Export Planner" / "Download Build File", baixe o arquivo da build (.build), abra ele num bloco de notas, copie tudo e cole aqui.',
    'Cole o código (ou o conteúdo do arquivo) neste mesmo campo e clique em Importar.'
  ];
  if (site === 'maxroll') return [
    'Abra o guia no Maxroll (o link fica guardado como fonte da build).',
    'No planner/export do guia, copie o link PoB da build (começa com maxroll.gg/poe2/pob/…) ou o código do Path of Building, se o guia mostrar um.',
    'Cole o link PoB ou o código neste mesmo campo e clique em Importar.'
  ];
  return [
    'Na página do personagem no poe.ninja, copie o código em "Import Code for Path of Building" (botão de copiar ao lado do código).',
    'Cole o código neste mesmo campo e clique em Importar.'
  ];
}

// Detecta o que foi colado e age: codigo/XML/.build importam na
// hora; link direto busca o codigo; link de guia devolve o passo a
// passo; link desconhecido devolve a lista do que e aceito.
function detectarFonte(texto) {
  const t = String(texto || '').trim();
  if (!t) return { tipo: 'vazio' };
  if (t.startsWith('<')) {
    return t.includes('<PathOfBuilding')
      ? { tipo: 'xml' }
      : { tipo: 'desconhecido' };
  }
  if (t.startsWith('{')) return { tipo: 'buildfile' };
  const url = extrairUrlSolta(t);
  if (!url) return pareceCodigoPob(t) ? { tipo: 'codigo' } : { tipo: 'desconhecido' };
  const share = rotasCodigoCru(url);
  if (share) return { tipo: 'link-direto', share, urlLimpa: url.href };
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'mobalytics.gg') return { tipo: 'link-guia', site: 'mobalytics', rotulo: 'Mobalytics', urlLimpa: url.href };
  if (host === 'maxroll.gg') return { tipo: 'link-guia', site: 'maxroll', rotulo: 'Maxroll', urlLimpa: url.href };
  if (host === 'poe.ninja' || host === 'poe2.ninja') return { tipo: 'link-guia', site: 'poeninja', rotulo: 'poe.ninja', urlLimpa: url.href };
  return { tipo: 'desconhecido' };
}

const MSG_FONTES = 'Não reconheci o que foi colado. Aceito: código do Path of Building, o XML da build, o conteúdo de um arquivo .build, links diretos do pobb.in, do Maxroll (maxroll.gg/poe2/pob/…), do poe.ninja (poe.ninja/poe2/pob/…), do poe2db (poe2db.tw/pob/…) e do pob.codes (pob.codes/b/…), e links de guia do Mobalytics, Maxroll e poe.ninja (esses mostram o passo a passo para copiar o código).';

ipcMain.handle('build:importar', async (_e, entrada) => {
  // B31: teto da entrada ANTES de detectar/decodificar qualquer
  // coisa (codigo PoB real fica bem abaixo de 1 MB de texto).
  if (typeof entrada === 'string' && entrada.length > 8 * 1024 * 1024) {
    return { ok: false, erro: 'Esse conteúdo é grande demais para importar (limite de 8 MB de texto). Confira se copiou só o código da build.' };
  }
  const det = detectarFonte(entrada);
  try {
    if (det.tipo === 'vazio') return { ok: false, erro: 'Cole o código da build ou um link primeiro.' };
    if (det.tipo === 'desconhecido') return { ok: false, erro: MSG_FONTES };
    if (det.tipo === 'link-guia') {
      return { ok: false, guia: { site: det.site, rotulo: det.rotulo, url: det.urlLimpa, passos: passosGuia(det.site) } };
    }
    let dados = null;
    let fonteRotulo = 'Código do Path of Building';
    let urlFonte = '';
    if (det.tipo === 'xml' || det.tipo === 'codigo') {
      const xml = decodificarPob(entrada);
      dados = xml ? parsePobXml(xml) : null;
      if (!dados) return { ok: false, erro: 'Não consegui ler esse código. Confira se ele foi copiado inteiro (o código do Path of Building é um texto bem longo, sem espaços) e tente de novo.' };
    } else if (det.tipo === 'buildfile') {
      dados = parseBuildFile(String(entrada || '').trim());
      fonteRotulo = 'Arquivo .build';
      if (!dados) return { ok: false, erro: 'Não reconheci esse arquivo .build. Confira se copiou o conteúdo inteiro do arquivo e tente de novo.' };
    } else if (det.tipo === 'link-direto') {
      const codigo = await buscarCodigoDoLink(det.share);
      const xml = decodificarPob(codigo);
      dados = xml ? parsePobXml(xml) : null;
      fonteRotulo = det.share.rotulo;
      urlFonte = det.urlLimpa;
      if (!dados) return { ok: false, erro: 'Busquei o código no ' + det.share.rotulo + ', mas não reconheci a build dentro dele.' };
    }
    const build = {
      id: Date.now(), nome: dados.nome || 'Build sem título', classe: dados.classe || '',
      url: urlFonte, origem: urlFonte, fonte: fonteRotulo, importadoEm: Date.now(), variantes: dados.variantes || [],
      // B43: os conjuntos NAO ativos tambem ficam guardados,
      // separados — nada se perde nem se mistura.
      conjuntosItens: dados.conjuntosItens || [], conjuntosHabilidades: dados.conjuntosHabilidades || []
    };
    const foto = fotoDados();
    config.builds = [build, ...(config.builds || [])].slice(0, 20);
    if (!salvarDadosEstrito(foto)) return { ok: false, erro: ERRO_SALVAR_DADOS };
    difundirConfig();
    registrarPreco('build importada (' + fonteRotulo + '): "' + build.nome + '" (' + build.variantes.length + ' variantes)');
    return { ok: true, builds: config.builds };
  } catch (err) {
    registrarPreco('build importar falhou: ' + (err && err.message ? err.message : String(err)));
    return { ok: false, erro: err && err.message ? err.message : String(err) };
  }
});

ipcMain.handle('build:adicionar-texto', (_e, dados) => {
  const nome = String((dados && dados.nome) || '').trim();
  const texto = String((dados && dados.texto) || '').trim();
  if (!nome || !texto) return { ok: false, erro: 'Dê um nome à build e cole o texto dela.' };
  const build = { id: Date.now(), nome, classe: '', url: '', origem: '', fonte: 'Texto colado', importadoEm: Date.now(), variantes: [], texto };
  const foto = fotoDados();
  config.builds = [build, ...(config.builds || [])].slice(0, 20);
  if (!salvarDadosEstrito(foto)) return { ok: false, erro: ERRO_SALVAR_DADOS };
  difundirConfig();
  return { ok: true, builds: config.builds };
});

ipcMain.handle('build:remover', (_e, indice) => {
  if (Number.isInteger(indice) && indice >= 0 && indice < (config.builds || []).length) {
    const foto = fotoDados();
    config.builds.splice(indice, 1);
    if (!salvarDadosEstrito(foto)) throw new Error(ERRO_SALVAR_DADOS);
    difundirConfig();
  }
  return config.builds;
});

ipcMain.on('app:abrir-url', (_e, url) => {
  const u = String(url || '');
  if (/^https:\/\//i.test(u)) shell.openExternal(u).catch(() => {});
});

/* ================= Filtros de loot (0.7.0) ================= */
// Le e edita os .filter da pasta do jogo (Documents/My Games/
// Path of Exile 2). A edicao e CIRURGICA: mexe so nas linhas de
// acao (Show/Hide, cores, fonte, som) dos blocos da categoria
// escolhida e preserva todo o resto do arquivo. Antes de cada
// aplicacao, grava um backup "<nome>.atlas-bak-<data>.filter" na
// mesma pasta, e a tela permite restaurar o backup mais recente.
function pastaFiltros() {
  return path.join(app.getPath('documents'), 'My Games', 'Path of Exile 2');
}
function nomeFiltroSeguro(nome) {
  const n = String(nome || '');
  if (!/^[^\\/?*:"<>|]+\.filter$/i.test(n) || n.includes('..')) return null;
  return n;
}
function analisarFiltroTexto(texto) {
  const linhas = String(texto).split(/\r?\n/);
  const blocos = [];
  let atual = null;
  const fechar = () => { if (atual) { blocos.push(atual); atual = null; } };
  linhas.forEach((linha, idx) => {
    const t = linha.trim();
    if (/^(Show|Hide)\b/.test(t)) {
      fechar();
      atual = { inicio: idx, visivel: t.indexOf('Show') === 0, linhas: [idx], classes: [], bases: [], raridade: '', fonte: null, som: null, corTexto: null, corBorda: null, corFundo: null, minimapa: null };
      return;
    }
    if (atual) {
      if (!t) { fechar(); return; }
      atual.linhas.push(idx);
      let m;
      if (/^Class\b/.test(t)) atual.classes = [...t.matchAll(/"([^"]+)"/g)].map((x) => x[1]);
      if (/^BaseType\b/.test(t)) atual.bases = [...t.matchAll(/"([^"]+)"/g)].map((x) => x[1]);
      if (/^Rarity\b/.test(t)) atual.raridade = t;
      if ((m = t.match(/^SetFontSize\s+(\d+)/))) atual.fonte = Number(m[1]);
      if ((m = t.match(/^PlayAlertSound\s+(\d+)/))) atual.som = 'id ' + m[1];
      if (/^(PlayCustomAlertSound|CustomAlertSound)\b/.test(t)) atual.som = 'personalizado';
      if ((m = t.match(/^SetTextColor\s+(\d+)\s+(\d+)\s+(\d+)(?:\s+(\d+))?/))) atual.corTexto = [Number(m[1]), Number(m[2]), Number(m[3])];
      if ((m = t.match(/^SetBorderColor\s+(\d+)\s+(\d+)\s+(\d+)(?:\s+(\d+))?/))) atual.corBorda = [Number(m[1]), Number(m[2]), Number(m[3])];
      if ((m = t.match(/^SetBackgroundColor\s+(\d+)\s+(\d+)\s+(\d+)(?:\s+(\d+))?/))) atual.corFundo = [Number(m[1]), Number(m[2]), Number(m[3]), m[4] != null ? Number(m[4]) : 255];
      if ((m = t.match(/^MinimapIcon\s+(-?\d+)\s+(\S+)\s+(\S+)/))) atual.minimapa = { tamanho: Number(m[1]), cor: m[2], forma: m[3] };
    }
  });
  fechar();
  return blocos;
}
const CATS_FILTRO = [
  { id: 'gerais', rotulo: 'Regras gerais (várias classes de uma vez)' },
  { id: 'unicos', rotulo: 'Únicos' },
  { id: 'moedas', rotulo: 'Moedas e essências' },
  { id: 'bestas', rotulo: 'Bestas' },
  { id: 'joalheria', rotulo: 'Joalheria (anéis, amuletos, cintos)' },
  { id: 'armaduras', rotulo: 'Armaduras e escudos' },
  { id: 'armas', rotulo: 'Outras armas' },
  { id: 'joias', rotulo: 'Joias da árvore' },
  { id: 'gemas', rotulo: 'Gemas' },
  { id: 'waystones', rotulo: 'Waystones (mapas)' },
  { id: 'frascos', rotulo: 'Frascos e patuás' },
  { id: 'outros', rotulo: 'Outros' }
];
function categoriaDoBloco(b) {
  const classes = b.classes || [];
  if (classes.length >= 5) return 'gerais';
  if (/Rarity\s*(==\s*)?Unique/.test(b.raridade || '')) return 'unicos';
  const bases = (b.bases || []).join(' ');
  if (classes.includes('Stackable Currency') || /\bOrb\b|Essence/.test(bases)) return 'moedas';
  if (classes.includes('Crossbows')) return 'bestas';
  if (classes.some((c) => ['Rings', 'Amulets', 'Belts'].includes(c))) return 'joalheria';
  if (classes.some((c) => ['Body Armours', 'Boots', 'Gloves', 'Helmets', 'Bucklers', 'Crest Shields', 'Targes', 'Tower Shields'].includes(c))) return 'armaduras';
  if (classes.some((c) => ['Bows', 'Wands', 'Sceptres', 'Quarterstaves', 'Spears', 'Staves', 'Daggers', 'One Hand Maces', 'One Hand Swords', 'Two Hand Maces', 'Two Hand Swords', 'Talismans', 'Traps', 'Foci', 'Quivers', 'Fishing Rods'].includes(c))) return 'armas';
  if (classes.includes('Jewels')) return 'joias';
  if (classes.some((c) => /Gem/.test(c))) return 'gemas';
  if (classes.includes('Waystones') || /Waystone/.test(bases)) return 'waystones';
  if (classes.some((c) => /Flask|Charm/.test(c))) return 'frascos';
  return 'outros';
}
// B36 (auditoria 2): a ordem dos backups NAO pode ser textual —
// no mesmo instante, '.filter' ordena depois de '-1.filter' e
// '-10' antes de '-2', e o 'restaurar o mais recente' escolhia
// um backup antigo (penultimo ou pior). Extrai carimbo e
// contador do nome e compara o contador NUMERICAMENTE (o
// carimbo ISO de largura fixa ordena como texto mesmo).
function chaveBackupFiltro(n) {
  const m = /\.atlas-bak-(\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3})(?:-(\d+))?\.filter$/i.exec(n);
  if (!m) return { stamp: '', n: -1 };
  return { stamp: m[1], n: m[2] ? Number(m[2]) : 0 };
}
function listarBackupsFiltro(nome) {
  try {
    const base = nome.replace(/\.filter$/i, '');
    return fs.readdirSync(pastaFiltros())
      .filter((n) => n.indexOf(base + '.atlas-bak-') === 0)
      .sort((a, b) => {
        const ka = chaveBackupFiltro(a), kb = chaveBackupFiltro(b);
        if (ka.stamp !== kb.stamp) return ka.stamp < kb.stamp ? 1 : -1;
        return kb.n - ka.n;
      });
  } catch { return []; }
}
function aplicarEdicaoFiltro(texto, categoria, edicao) {
  return aplicarEdicaoEmBlocos(texto, (b) => categoriaDoBloco(b) === categoria, edicao);
}
function aplicarEdicaoEmBlocos(texto, predicado, edicao) {
  const linhas = String(texto).split(/\r?\n/);
  const blocos = analisarFiltroTexto(texto);
  const alvo = blocos.filter(predicado);
  const hexParaRgb = (hex) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
    if (!m) return null;
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  for (const b of [...alvo].reverse()) {
    const inserir = [];
    const substituir = (re, novaLinha) => {
      for (const idx of b.linhas) {
        if (re.test(linhas[idx].trim())) {
          const ind = linhas[idx].match(/^\s*/)[0];
          linhas[idx] = ind + novaLinha;
          return true;
        }
      }
      return false;
    };
    if (edicao.visivel === 'show' || edicao.visivel === 'hide') {
      const ind = linhas[b.inicio].match(/^\s*/)[0];
      linhas[b.inicio] = ind + (edicao.visivel === 'show' ? 'Show' : 'Hide');
    }
    if (edicao.corTexto) {
      const rgb = hexParaRgb(edicao.corTexto);
      if (rgb && !substituir(/^SetTextColor\b/, 'SetTextColor ' + rgb[0] + ' ' + rgb[1] + ' ' + rgb[2] + ' 255')) inserir.push('    SetTextColor ' + rgb[0] + ' ' + rgb[1] + ' ' + rgb[2] + ' 255');
    }
    if (edicao.corBorda) {
      const rgb = hexParaRgb(edicao.corBorda);
      if (rgb && !substituir(/^SetBorderColor\b/, 'SetBorderColor ' + rgb[0] + ' ' + rgb[1] + ' ' + rgb[2] + ' 255')) inserir.push('    SetBorderColor ' + rgb[0] + ' ' + rgb[1] + ' ' + rgb[2] + ' 255');
    }
    if (edicao.corFundo) {
      const rgb = hexParaRgb(edicao.corFundo);
      if (rgb && !substituir(/^SetBackgroundColor\b/, 'SetBackgroundColor ' + rgb[0] + ' ' + rgb[1] + ' ' + rgb[2] + ' 255')) inserir.push('    SetBackgroundColor ' + rgb[0] + ' ' + rgb[1] + ' ' + rgb[2] + ' 255');
    }
    if (edicao.minimapa) {
      const mm = edicao.minimapa;
      if (mm === 'off') {
        for (const idx of b.linhas) {
          if (/^MinimapIcon\b/.test(linhas[idx].trim())) {
            const ind = linhas[idx].match(/^\s*/)[0];
            linhas[idx] = ind + '# MinimapIcon removido pelo Atlas';
          }
        }
      } else if (mm.tamanho != null && mm.cor && mm.forma) {
        const linhaMm = 'MinimapIcon ' + mm.tamanho + ' ' + mm.cor + ' ' + mm.forma;
        if (!substituir(/^MinimapIcon\b/, linhaMm)) inserir.push('    ' + linhaMm);
      }
    }
    if (edicao.fonte) {
      const f = Math.min(45, Math.max(18, Number(edicao.fonte) || 0));
      if (f && !substituir(/^SetFontSize\b/, 'SetFontSize ' + f)) inserir.push('    SetFontSize ' + f);
    }
    if (edicao.somId) {
      const id = Math.min(16, Math.max(1, Number(edicao.somId) || 1));
      // B44 (auditoria 2): volume ZERO e silencio pedido, nao
      // 'campo vazio' — Number(0) || 300 transformava silencio
      // em volume maximo. So campo vazio/ausente/invalido cai no
      // padrao 300; numero valido e inteiro limitado a 0..300.
      const volBruto = edicao.somVolume;
      const vol = (volBruto === '' || volBruto == null || Number.isNaN(Number(volBruto)))
        ? 300
        : Math.min(300, Math.max(0, Math.floor(Number(volBruto))));
      if (!substituir(/^PlayAlertSound\b/, 'PlayAlertSound ' + id + ' ' + vol) && !substituir(/^(CustomAlertSound|PlayCustomAlertSound)\b/, 'PlayAlertSound ' + id + ' ' + vol)) inserir.push('    PlayAlertSound ' + id + ' ' + vol);
    }
    if (edicao.somCustom) {
      const nomeSom = String(edicao.somCustom).replace(/["\r\n]/g, '');
      if (nomeSom && !substituir(/^(CustomAlertSound|PlayCustomAlertSound|PlayAlertSound)\b/, 'CustomAlertSound "' + nomeSom + '"')) inserir.push('    CustomAlertSound "' + nomeSom + '"');
    }
    if (inserir.length) linhas.splice(b.inicio + 1, 0, ...inserir);
  }
  return { texto: linhas.join('\r\n'), blocos: alvo.length };
}

ipcMain.handle('filtros:listar', () => {
  try {
    return fs.readdirSync(pastaFiltros())
      .filter((n) => /\.filter$/i.test(n))
      .map((n) => { const st = fs.statSync(path.join(pastaFiltros(), n)); return { nome: n, tamanho: st.size, modificado: st.mtimeMs }; });
  } catch { return []; }
});

ipcMain.handle('filtros:analisar', (_e, nome) => {
  const seguro = nomeFiltroSeguro(nome);
  if (!seguro) return { ok: false, erro: 'Nome de filtro inválido.' };
  let texto = '';
  try { texto = fs.readFileSync(path.join(pastaFiltros(), seguro), 'utf8'); }
  catch { return { ok: false, erro: 'Não consegui ler esse filtro.' }; }
  const blocos = analisarFiltroTexto(texto);
  const porCat = new Map();
  for (const b of blocos) {
    const c = categoriaDoBloco(b);
    if (!porCat.has(c)) porCat.set(c, []);
    porCat.get(c).push(b);
  }
  const moda = (arr) => {
    const cont = new Map();
    for (const v of arr) if (v != null) { const k = JSON.stringify(v); cont.set(k, (cont.get(k) || 0) + 1); }
    let melhor = null, n = 0;
    for (const [k, v] of cont) if (v > n) { n = v; melhor = JSON.parse(k); }
    return melhor;
  };
  const categorias = CATS_FILTRO.filter((c) => porCat.has(c.id)).map((c) => {
    const lista = porCat.get(c.id);
    const exemplos = [];
    for (const b of lista) for (const base of (b.bases || [])) { if (!exemplos.includes(base)) exemplos.push(base); if (exemplos.length >= 8) break; }
    return {
      id: c.id, rotulo: c.rotulo, blocos: lista.length,
      visiveis: lista.filter((b) => b.visivel).length,
      fonte: moda(lista.map((b) => b.fonte)), som: moda(lista.map((b) => b.som)),
      corTexto: moda(lista.map((b) => b.corTexto)), corBorda: moda(lista.map((b) => b.corBorda)),
      corFundo: moda(lista.map((b) => b.corFundo)),
      exemplos
    };
  });
  // Temas globais (0.25.0): blocos agrupados pela assinatura de estilo
  // identica (texto/fundo/borda/fonte/som) no arquivo inteiro.
  const porEstilo = new Map();
  for (const b of blocos) {
    const ass = JSON.stringify([b.corTexto, b.corBorda, b.corFundo, b.fonte, b.som]);
    if (!porEstilo.has(ass)) porEstilo.set(ass, { assinatura: ass, usos: 0, corTexto: b.corTexto, corBorda: b.corBorda, corFundo: b.corFundo, fonte: b.fonte, som: b.som, exemplo: (b.bases || [])[0] || '' });
    porEstilo.get(ass).usos++;
  }
  const estilos = [...porEstilo.values()].filter((e) => e.usos >= 3).sort((a, b) => b.usos - a.usos).slice(0, 10);
  const blocosResumo = blocos.map((b, i) => ({
    i, visivel: b.visivel, categoria: categoriaDoBloco(b),
    classes: b.classes, bases: b.bases, raridade: b.raridade,
    fonte: b.fonte, som: b.som, corTexto: b.corTexto, corBorda: b.corBorda, corFundo: b.corFundo,
    minimapa: b.minimapa
  }));
  if (!basesSessaoFiltro.has(seguro)) basesSessaoFiltro.set(seguro, texto);
  let versao = null;
  try { const st = fs.statSync(path.join(pastaFiltros(), seguro)); versao = { mtimeMs: st.mtimeMs, tamanho: st.size }; } catch {}
  return { ok: true, nome: seguro, versao, totalBlocos: blocos.length, categorias, estilos, blocosResumo, backups: listarBackupsFiltro(seguro) };
});

// Base da sessao por filtro (0.25.0): o texto como estava quando o
// Atlas analisou o filtro pela primeira vez nesta sessao — e dela que
// o REDEFINIR de categoria restaura os blocos.
const basesSessaoFiltro = new Map();

function backupFiltro(seguro, texto) {
  // A04: carimbo com milissegundos, sufixo sequencial em caso de
  // empate e flag 'wx' (exclusivo) — dois backups nunca dividem o
  // mesmo nome nem um sobrescreve o outro.
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 23);
  const base = seguro.replace(/\.filter$/i, '') + '.atlas-bak-' + stamp;
  for (let n = 0; ; n++) {
    const backup = base + (n ? '-' + n : '') + '.filter';
    try {
      fs.writeFileSync(path.join(pastaFiltros(), backup), texto, { encoding: 'utf8', flag: 'wx' });
      return backup;
    } catch (e) {
      if (!e || e.code !== 'EEXIST') throw e;
    }
  }
}

ipcMain.handle('filtros:aplicar-estilo', (_e, dados) => {
  const seguro = nomeFiltroSeguro(dados && dados.nome);
  if (!seguro) return { ok: false, erro: 'Nome de filtro inválido.' };
  const caminho = path.join(pastaFiltros(), seguro);
  let texto = '';
  try { texto = fs.readFileSync(caminho, 'utf8'); } catch { return { ok: false, erro: 'Não consegui ler esse filtro.' }; }
  let backup = '';
  try { backup = backupFiltro(seguro, texto); } catch { return { ok: false, erro: 'Não consegui criar o backup — nada foi alterado.' }; }
  const ass = String((dados && dados.assinatura) || '');
  const r = aplicarEdicaoEmBlocos(texto, (b) => JSON.stringify([b.corTexto, b.corBorda, b.corFundo, b.fonte, b.som]) === ass, (dados && dados.edicao) || {});
  try { fs.writeFileSync(caminho, r.texto, 'utf8'); } catch { return { ok: false, erro: 'Não consegui salvar o filtro (o backup ficou guardado).' }; }
  registrarPreco('filtro ' + seguro + ': estilo global aplicado em ' + r.blocos + ' blocos; backup ' + backup);
  return { ok: true, blocos: r.blocos, backup };
});

ipcMain.handle('filtros:global', (_e, dados) => {
  const seguro = nomeFiltroSeguro(dados && dados.nome);
  if (!seguro) return { ok: false, erro: 'Nome de filtro inválido.' };
  const caminho = path.join(pastaFiltros(), seguro);
  let texto = '';
  try { texto = fs.readFileSync(caminho, 'utf8'); } catch { return { ok: false, erro: 'Não consegui ler esse filtro.' }; }
  let backup = '';
  try { backup = backupFiltro(seguro, texto); } catch { return { ok: false, erro: 'Não consegui criar o backup — nada foi alterado.' }; }
  const op = String((dados && dados.op) || '');
  const params = (dados && dados.params) || {};
  const linhas = texto.split(/\r?\n/);
  let mexidos = 0;
  const blocos = analisarFiltroTexto(texto);
  const idxBloco = new Map();
  blocos.forEach((b, i) => idxBloco.set(b.inicio, i));
  let atual = -1;
  const saida = [];
  for (let i = 0; i < linhas.length; i++) {
    const t = linhas[i].trim();
    if (/^(Show|Hide)\b/.test(t)) atual = idxBloco.get(i) != null ? idxBloco.get(i) : -1;
    const b = atual >= 0 ? blocos[atual] : null;
    if (op === 'fundo-alpha' && b && /^SetBackgroundColor\b/.test(t)) {
      saida.push(linhas[i].replace(/(\d+)\s+(\d+)\s+(\d+)\s+(\d+)/, '$1 $2 $3 ' + Math.min(255, Math.max(0, Number(params.alpha) || 0))));
      mexidos++;
      continue;
    }
    if (op === 'sem-som-drop-add' && b && /^(Show|Hide)\b/.test(t)) {
      saida.push(linhas[i]);
      saida.push('    DisableDropSound');
      mexidos++;
      continue;
    }
    if (op === 'sem-som-drop-remover' && /^DisableDropSound\b/.test(t)) { mexidos++; continue; }
    if (op === 'som-posicional' && b && /^PlayAlertSound\b/.test(t)) {
      saida.push(linhas[i].replace(/^(\s*)PlayAlertSound\b/, '$1PlayAlertSoundPositional'));
      mexidos++;
      continue;
    }
    if (op === 'som-normal' && b && /^PlayAlertSoundPositional\b/.test(t)) {
      saida.push(linhas[i].replace(/^(\s*)PlayAlertSoundPositional\b/, '$1PlayAlertSound'));
      mexidos++;
      continue;
    }
    if (op === 'minimapa-max' && b && /^MinimapIcon\b/.test(t)) {
      saida.push(linhas[i].replace(/MinimapIcon\s+-?\d+/, 'MinimapIcon 0'));
      mexidos++;
      continue;
    }
    if (op === 'fonte-escondidos' && b && !b.visivel && /^SetFontSize\b/.test(t)) {
      saida.push(linhas[i].replace(/\d+/, String(Math.min(45, Math.max(18, Number(params.fonte) || 18)))));
      mexidos++;
      continue;
    }
    saida.push(linhas[i]);
  }
  if (op === 'minimapa-todos') {
    // Precisa inserir a linha MinimapIcon nos blocos que nao tem —
    // usa o editor por blocos.
    const edicao = { minimapa: { tamanho: Number(params.tamanho) || 0, cor: String(params.cor || 'Red'), forma: String(params.forma || 'Circle') } };
    const r = aplicarEdicaoEmBlocos(texto, (bl) => !bl.minimapa, edicao);
    try { fs.writeFileSync(caminho, r.texto, 'utf8'); } catch { return { ok: false, erro: 'Não consegui salvar o filtro.' }; }
    registrarPreco('filtro ' + seguro + ': global ' + op + ' em ' + r.blocos + ' blocos; backup ' + backup);
    return { ok: true, blocos: r.blocos, backup };
  }
  try { fs.writeFileSync(caminho, saida.join('\r\n'), 'utf8'); } catch { return { ok: false, erro: 'Não consegui salvar o filtro.' }; }
  registrarPreco('filtro ' + seguro + ': global ' + op + ' mexeu em ' + mexidos + ' linhas; backup ' + backup);
  return { ok: true, blocos: mexidos, backup };
});

ipcMain.handle('filtros:redefinir', (_e, dados) => {
  const seguro = nomeFiltroSeguro(dados && dados.nome);
  const categoria = String((dados && dados.categoria) || '');
  if (!seguro) return { ok: false, erro: 'Nome de filtro inválido.' };
  const base = basesSessaoFiltro.get(seguro);
  if (!base) return { ok: false, erro: 'Abra a análise deste filtro primeiro (a base da sessão ainda não existe).' };
  const caminho = path.join(pastaFiltros(), seguro);
  let texto = '';
  try { texto = fs.readFileSync(caminho, 'utf8'); } catch { return { ok: false, erro: 'Não consegui ler esse filtro.' }; }
  const blocosAtual = analisarFiltroTexto(texto);
  const blocosBase = analisarFiltroTexto(base);
  const alvoAtual = blocosAtual.filter((b) => categoriaDoBloco(b) === categoria);
  const alvoBase = blocosBase.filter((b) => categoriaDoBloco(b) === categoria);
  if (alvoAtual.length !== alvoBase.length) {
    return { ok: false, erro: 'A quantidade de blocos desta categoria mudou desde o começo da sessão — redefinir por bloco não é seguro. Use "Restaurar backup" para voltar o arquivo inteiro.' };
  }
  let backup = '';
  try { backup = backupFiltro(seguro, texto); } catch { return { ok: false, erro: 'Não consegui criar o backup — nada foi alterado.' }; }
  const linhasAtual = texto.split(/\r?\n/);
  const linhasBase = base.split(/\r?\n/);
  const pares = alvoAtual.map((b, i) => ({ atual: b, base: alvoBase[i] })).sort((a, b) => b.atual.inicio - a.atual.inicio);
  for (const par of pares) {
    const trechoBase = linhasBase.slice(par.base.inicio, par.base.inicio + par.base.linhas.length);
    linhasAtual.splice(par.atual.inicio, par.atual.linhas.length, ...trechoBase);
  }
  try { fs.writeFileSync(caminho, linhasAtual.join('\r\n'), 'utf8'); } catch { return { ok: false, erro: 'Não consegui salvar o filtro.' }; }
  registrarPreco('filtro ' + seguro + ': categoria ' + categoria + ' redefinida (' + pares.length + ' blocos); backup ' + backup);
  return { ok: true, blocos: pares.length, backup };
});

ipcMain.handle('filtros:restaurar-backup', (_e, dados) => {
  const seguro = nomeFiltroSeguro(dados && dados.nome);
  const backup = nomeFiltroSeguro(dados && dados.backup);
  if (!seguro || !backup) return { ok: false, erro: 'Nome inválido.' };
  if (!listarBackupsFiltro(seguro).includes(backup)) return { ok: false, erro: 'Esse backup não pertence a este filtro.' };
  try {
    const conteudo = fs.readFileSync(path.join(pastaFiltros(), backup), 'utf8');
    // B37 (auditoria 2): antes de sobrescrever, o estado ATUAL
    // vira backup tambem — desfazer uma alteracao nao pode
    // destruir em silencio o que veio depois dela. A tela
    // recebe backupAtual e registra a entrada correspondente.
    let backupAtual = '';
    try {
      const atual = fs.readFileSync(path.join(pastaFiltros(), seguro), 'utf8');
      backupAtual = backupFiltro(seguro, atual);
    } catch { return { ok: false, erro: 'Não consegui salvar o estado atual antes de restaurar — nada foi alterado.' }; }
    const caminho = path.join(pastaFiltros(), seguro);
    const tmp = caminho + '.atlas-tmp-' + process.pid;
    try {
      fs.writeFileSync(tmp, conteudo, 'utf8');
      fs.renameSync(tmp, caminho);
    } catch {
      try { fs.unlinkSync(tmp); } catch {}
      return { ok: false, erro: 'Não consegui restaurar esse backup.' };
    }
    registrarPreco('filtro ' + seguro + ': restaurado do backup ' + backup + ' (estado anterior salvo em ' + backupAtual + ')');
    return { ok: true, backup, backupAtual };
  } catch { return { ok: false, erro: 'Não consegui restaurar esse backup.' }; }
});

ipcMain.handle('filtros:testar', (_e, nome) => {
  const seguro = nomeFiltroSeguro(nome);
  if (!seguro) return { ok: false, erro: 'Nome de filtro inválido.' };
  let texto = '';
  try { texto = fs.readFileSync(path.join(pastaFiltros(), seguro), 'utf8'); } catch { return { ok: false, erro: 'Não consegui ler esse filtro.' }; }
  const blocos = analisarFiltroTexto(texto);
  const erros = [];
  if (!blocos.length) erros.push('Nenhum bloco Show/Hide encontrado no arquivo.');
  const linhas = texto.split(/\r?\n/);
  let dentro = false;
  for (const l of linhas) {
    const t = l.trim();
    if (/^(Show|Hide)\b/.test(t)) { dentro = true; continue; }
    if (!t) { dentro = false; continue; }
    if (!dentro && t && !t.startsWith('#')) erros.push('Linha fora de bloco: "' + t.slice(0, 40) + '"');
    if (erros.length >= 5) break;
  }
  return { ok: true, blocos: blocos.length, erros, verificado: erros.length === 0 && blocos.length > 0 };
});

ipcMain.handle('filtros:importar', async (_e, dados) => {
  const origem = String((dados && dados.origem) || '');
  let conteudo = '';
  let nomeSugerido = '';
  try {
    if (origem === 'arquivo') {
      const r = await dialog.showOpenDialog(janelaPrincipal, {
        title: 'Importar filtro de loot',
        filters: [{ name: 'Filtro do Path of Exile 2', extensions: ['filter'] }],
        properties: ['openFile']
      });
      if (r.canceled || !r.filePaths || !r.filePaths.length) return { ok: false, cancelado: true };
      conteudo = fs.readFileSync(r.filePaths[0], 'utf8');
      nomeSugerido = path.basename(r.filePaths[0]);
    } else if (origem === 'link') {
      const url = String((dados && dados.url) || '');
      if (!/^https:\/\//i.test(url)) return { ok: false, erro: 'Link inválido — precisa começar com https://' };
      const resp = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 AtlasDoExilado/' + VERSAO } });
      if (!resp.ok) return { ok: false, erro: 'O link respondeu ' + resp.status + '.' };
      conteudo = await resp.text();
      nomeSugerido = decodeURIComponent(url.split('/').pop() || 'filtro-importado.filter');
    } else return { ok: false, erro: 'Origem desconhecida.' };
  } catch { return { ok: false, erro: 'Não consegui obter o filtro dessa origem.' }; }
  if (!conteudo || conteudo.length > 5 * 1024 * 1024) return { ok: false, erro: 'Arquivo vazio ou grande demais.' };
  const blocos = analisarFiltroTexto(conteudo);
  if (!blocos.length) return { ok: false, erro: 'Isso não parece um filtro válido (nenhum bloco Show/Hide).' };
  if (!/\.filter$/i.test(nomeSugerido)) nomeSugerido += '.filter';
  const destino = nomeFiltroSeguro(nomeSugerido.replace(/[\\/:*?"<>|]/g, '-'));
  if (!destino) return { ok: false, erro: 'Nome de arquivo inválido.' };
  try { fs.writeFileSync(path.join(pastaFiltros(), destino), conteudo, 'utf8'); }
  catch { return { ok: false, erro: 'Não consegui salvar na pasta do jogo.' }; }
  registrarPreco('filtro importado: ' + destino + ' (' + blocos.length + ' blocos, origem ' + origem + ')');
  return { ok: true, nome: destino, blocos: blocos.length };
});

ipcMain.handle('filtros:aplicar', (_e, dados) => {
  const seguro = nomeFiltroSeguro(dados && dados.nome);
  if (!seguro) return { ok: false, erro: 'Nome de filtro inválido.' };
  const caminho = path.join(pastaFiltros(), seguro);
  let texto = '';
  try { texto = fs.readFileSync(caminho, 'utf8'); }
  catch { return { ok: false, erro: 'Não consegui ler esse filtro.' }; }
  let backup = '';
  try { backup = backupFiltro(seguro, texto); }
  catch { return { ok: false, erro: 'Não consegui criar o backup — nada foi alterado.' }; }
  const r = aplicarEdicaoFiltro(texto, String((dados && dados.categoria) || ''), (dados && dados.edicao) || {});
  try { fs.writeFileSync(caminho, r.texto, 'utf8'); }
  catch { return { ok: false, erro: 'Não consegui salvar o filtro (o backup ficou guardado).' }; }
  registrarPreco('filtro ' + seguro + ': categoria ' + dados.categoria + ' aplicada em ' + r.blocos + ' blocos; backup ' + backup);
  return { ok: true, blocos: r.blocos, backup };
});

// Lote de edicoes de UMA acao do usuario (A04/A05): le o arquivo
// uma vez, confere a versao (mtime+tamanho) presa no inicio do
// lote, aplica todas as edicoes em memoria, grava UM backup
// exclusivo do estado anterior e substitui o arquivo uma vez so.
// Se qualquer categoria nao tiver blocos, o lote inteiro e
// recusado — nada fica aplicado pela metade.
ipcMain.handle('filtros:aplicar-lote', (_e, dados) => {
  const seguro = nomeFiltroSeguro(dados && dados.nome);
  if (!seguro) return { ok: false, erro: 'Nome de filtro inválido.' };
  const edicoes = Array.isArray(dados && dados.edicoes) ? dados.edicoes : [];
  if (!edicoes.length) return { ok: false, erro: 'Nenhuma edição neste lote.' };
  const caminho = path.join(pastaFiltros(), seguro);
  let st = null;
  try { st = fs.statSync(caminho); } catch { return { ok: false, erro: 'Não consegui ler esse filtro.' }; }
  // B48 (auditoria 2): a revisao (versao) e OBRIGATORIA — sem ela
  // o lote nao prossegue. A checagem antiga comecava com
  // 'versao &&', entao um lote sem revisao escrevia direto no
  // destino sobre um conteudo que ninguem conferiu.
  const versao = dados && dados.versao;
  if (!versao || Number(versao.mtimeMs) !== st.mtimeMs || Number(versao.tamanho) !== st.size) {
    return { ok: false, erro: 'O arquivo deste filtro mudou desde que a tela foi aberta (ou a tela não registrou a versão dele). Reabra a seção de Filtros e tente de novo — nada foi alterado.' };
  }
  let texto = '';
  try { texto = fs.readFileSync(caminho, 'utf8'); } catch { return { ok: false, erro: 'Não consegui ler esse filtro.' }; }
  // B48: confere o conteudo lido contra a MESMA revisao (o
  // arquivo pode ter mudado entre o stat e a leitura).
  try {
    const st2 = fs.statSync(caminho);
    if (st2.mtimeMs !== st.mtimeMs || st2.size !== st.size) {
      return { ok: false, erro: 'O arquivo deste filtro mudou durante a leitura. Tente de novo — nada foi alterado.' };
    }
  } catch { return { ok: false, erro: 'Não consegui reler esse filtro.' }; }
  let trabalho = texto;
  const detalhes = [];
  for (const ed of edicoes) {
    const catId = String((ed && ed.categoria) || '');
    const r = aplicarEdicaoFiltro(trabalho, catId, (ed && ed.edicao) || {});
    if (!r.blocos) return { ok: false, erro: 'A categoria "' + catId + '" não tem blocos neste filtro — lote cancelado, nada foi alterado.' };
    trabalho = r.texto;
    detalhes.push({ categoria: catId, blocos: r.blocos });
  }
  let backup = '';
  try { backup = backupFiltro(seguro, texto); } catch { return { ok: false, erro: 'Não consegui criar o backup — nada foi alterado.' }; }
  // B48: substituicao ATOMICA — grava em temporario no MESMO
  // diretorio e renomeia por cima. Escrever direto no destino
  // truncava o filtro se algo falhasse no meio da gravacao.
  const tmp = caminho + '.atlas-tmp-' + process.pid;
  try {
    fs.writeFileSync(tmp, trabalho, 'utf8');
    fs.renameSync(tmp, caminho);
  } catch {
    try { fs.unlinkSync(tmp); } catch {}
    return { ok: false, erro: 'Não consegui salvar o filtro (o backup ficou guardado).' };
  }
  registrarPreco('filtro ' + seguro + ': lote com ' + detalhes.length + ' edicoes (' + detalhes.map((d) => d.categoria + ':' + d.blocos).join(', ') + '); backup ' + backup);
  return { ok: true, backup, detalhes };
});

ipcMain.handle('filtros:copiar', (_e, dados) => {
  const origem = nomeFiltroSeguro(dados && dados.nome);
  let novo = String((dados && dados.novoNome) || '').trim();
  if (!/\.filter$/i.test(novo)) novo += '.filter';
  const destino = nomeFiltroSeguro(novo);
  if (!origem || !destino) return { ok: false, erro: 'Nome inválido.' };
  try {
    fs.copyFileSync(path.join(pastaFiltros(), origem), path.join(pastaFiltros(), destino));
    return { ok: true, nome: destino };
  } catch { return { ok: false, erro: 'Não consegui copiar o filtro.' }; }
});

ipcMain.handle('filtros:restaurar', (_e, nome) => {
  const seguro = nomeFiltroSeguro(nome);
  if (!seguro) return { ok: false, erro: 'Nome de filtro inválido.' };
  const backups = listarBackupsFiltro(seguro);
  if (!backups.length) return { ok: false, erro: 'Nenhum backup do Atlas para este filtro.' };
  try {
    const conteudo = fs.readFileSync(path.join(pastaFiltros(), backups[0]), 'utf8');
    fs.writeFileSync(path.join(pastaFiltros(), seguro), conteudo, 'utf8');
    registrarPreco('filtro ' + seguro + ': restaurado do backup ' + backups[0]);
    return { ok: true, backup: backups[0] };
  } catch { return { ok: false, erro: 'Não consegui restaurar o backup.' }; }
});

ipcMain.on('painel:fechar', (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  if (win && !win.isDestroyed()) win.hide();
});

ipcMain.on('painel:recapturar', (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  if (win && !win.isDestroyed() && win.__tipo) iniciarCaptura(win.__tipo, win);
});

// Diagnostico dos paineis (0.29.0): a janela do painel registra no
// log do app o que enxerga do controle (Gamepad API) — detectado ou
// nao — para a rolagem pelo controle ser conferivel de verdade.
ipcMain.on('painel:log', (_e, msg) => {
  registrarPreco('painel | ' + String(msg || ''));
});

ipcMain.on('app:abrir-secao', (_e, secao) => {
  if (janelaPrincipal && !janelaPrincipal.isDestroyed()) {
    if (janelaPrincipal.isMinimized()) janelaPrincipal.restore();
    janelaPrincipal.show();
    janelaPrincipal.webContents.send('navegar', secao || 'equipamento');
  }
});

// Trava de instancia unica: uma segunda copia do Atlas nao registra
// atalhos nem abre paineis — so traz a janela existente para frente.
const instanciaUnica = app.requestSingleInstanceLock();
if (!instanciaUnica) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (janelaPrincipal && !janelaPrincipal.isDestroyed()) {
      if (janelaPrincipal.isMinimized()) janelaPrincipal.restore();
      janelaPrincipal.show();
      janelaPrincipal.focus();
    } else {
      createWindow(); // A12: sem janela principal, recria em vez de nao fazer nada
    }
  });
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  if (!instanciaUnica) return;
  registrarPreco('app iniciou | versao ' + VERSAO + ' | pid ' + process.pid);
  if (estadoConfig !== 'corrompida') salvarConfig();
  else registrarPreco('config | arquivo invalido preservado na abertura (A01)');
  createWindow();
  configurarAtualizacaoAutomatica();
  atualizarOuvinteControle();
  atualizarXInput();
  registrarAtalhos();
  iniciarClientTxt();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('will-quit', () => {
  // A12: saida limpa — atalhos fora, ajudante e ouvinte
  // encerrados, monitor do Client.txt parado, config final salva.
  try { globalShortcut.unregisterAll(); } catch {}
  encerrarXInput();
  encerrarOuvinteControle();
  if (clientTxt.timer) { clearInterval(clientTxt.timer); clientTxt.timer = null; }
  if (clientTxt.timerRetentativa) { clearInterval(clientTxt.timerRetentativa); clientTxt.timerRetentativa = null; }
  salvarConfig();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
