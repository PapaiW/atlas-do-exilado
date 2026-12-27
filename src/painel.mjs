import { analisarItem, calcularDps, derivarBaseMagica, formatarNumero, traduzirNome } from './item.mjs';

const params = new URLSearchParams(location.search);
const tipo = params.get('tipo') || 'preco';

const tituloEl = document.getElementById('painel-titulo');
const conteudoEl = document.getElementById('painel-conteudo');

const TITULOS = { preco: 'Preço rápido', dps: 'DPS da arma', equipamento: 'Meu Equipamento' };
tituloEl.textContent = TITULOS[tipo] || 'Atlas do Exilado';

let config = { tema: 'poe2', fonte: 100, opacidade: 100, liga: 'Conquerors of Wraeclast', equipamentos: [] };

// Como voce joga (0.31.0; 'mouse' em 0.32.0): o processo principal
// difunde modoJogo (automatico/controle/teclado/mouse) e
// modoEfetivo (o que vale agora). Nos modos teclado e mouse a
// camada de controle desliga nesta janela tambem: sem polling de
// gamepad, sem L3, sem rolagem por analogico.
let camadaControle = true;
let modoEfetivoPainel = 'controle';
function aplicarModoEntrada() {
  camadaControle = config.modoJogo !== 'teclado' && config.modoJogo !== 'mouse';
  modoEfetivoPainel = config.modoEfetivo || (['controle', 'teclado', 'mouse'].includes(config.modoJogo) ? config.modoJogo : 'teclado');
}

// Atividade de mouse (0.32.0): clique ou rodinha NESTA janela
// avisam o processo principal (no maximo 1x a cada 3s) — e assim
// que o modo Automatico sabe que o ultimo input foi o mouse
// (quem joga so de mouse, clique para mover). So conta o que
// ESTA janela enxerga.
let ultimoReporteMouse = 0;
function relatarAtividadeMouse() {
  if (Date.now() - ultimoReporteMouse < 3000) return;
  ultimoReporteMouse = Date.now();
  try { if (window.atlas && window.atlas.atividadeMouse) window.atlas.atividadeMouse(); } catch {}
}
window.addEventListener('mousedown', relatarAtividadeMouse);
window.addEventListener('wheel', relatarAtividadeMouse, { passive: true });

// Nomes de botao por FAMILIA do controle (0.31.0): a LEITURA e
// sempre por POSICAO no mapeamento padrao (botao 10 = clique do
// analogico esquerdo, 12/13 = direcional, axes[3] = analogico
// direito) — vale igual para Xbox, PlayStation e Switch Pro. O que
// muda por marca e o NOME: a letra X fica em posicoes diferentes
// no Xbox (esquerda) e no PlayStation (baixo), e no Nintendo A/B
// sao trocados em relacao ao Xbox — por isso nome so sai junto com
// a familia detectada pelo id do gamepad. Familia desconhecida ou
// mapping diferente de 'standard' = nomes neutros por posicao.
// Os cliques dos analogicos sao L3/R3 nos layouts Xbox e
// PlayStation (conferido nas telas de botoes que o Weslley mandou).
const NOMES_CONTROLE = {
  xbox: { l3: 'L3', ombroE: 'LB', ombroD: 'RB', gatilhoE: 'LT', gatilhoD: 'RT' },
  playstation: { l3: 'L3', ombroE: 'L1', ombroD: 'R1', gatilhoE: 'L2', gatilhoD: 'R2' },
  nintendo: { l3: 'clique do analogico esquerdo', ombroE: 'L', ombroD: 'R', gatilhoE: 'ZL', gatilhoD: 'ZR' },
  generico: { l3: 'clique do analogico esquerdo', ombroE: 'ombro esquerdo', ombroD: 'ombro direito', gatilhoE: 'gatilho esquerdo', gatilhoD: 'gatilho direito' }
};
let familiaControle = 'generico';
function detectarFamilia(pad) {
  if (!pad || pad.mapping !== 'standard') return 'generico';
  const id = String(pad.id || '').toLowerCase();
  if (/xbox|xinput|microsoft|045e/.test(id)) return 'xbox';
  if (/playstation|dualshock|dualsense|sony|054c|wireless controller/.test(id)) return 'playstation';
  if (/nintendo|switch|057e|pro controller/.test(id)) return 'nintendo';
  return 'generico';
}
function nomesControle() { return NOMES_CONTROLE[familiaControle] || NOMES_CONTROLE.generico; }

function aplicarTema() {
  document.documentElement.dataset.theme = config.tema || 'poe2';
  document.documentElement.style.setProperty('--escala-fonte', (config.fonte || 100) + '%');
}

function el(tag, classe, texto) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texto != null) e.textContent = texto;
  return e;
}

function mensagem(texto) {
  conteudoEl.innerHTML = '';
  conteudoEl.appendChild(el('p', 'painel-msg', texto));
}

// Engrenagens girando durante a busca (desenho proprio em SVG, o mesmo
// espirito da engrenagem das Configuracoes). Com as animacoes
// desativadas (classe sem-animacoes no <html>, via ?anim=0), fica so o
// texto — nada gira.
const SVG_ENGRENAGEM = '<svg viewBox="0 0 48 48" aria-hidden="true"><g fill="currentColor"><rect x="21.5" y="3" width="5" height="10" rx="1.2"/><rect x="21.5" y="3" width="5" height="10" rx="1.2" transform="rotate(45 24 24)"/><rect x="21.5" y="3" width="5" height="10" rx="1.2" transform="rotate(90 24 24)"/><rect x="21.5" y="3" width="5" height="10" rx="1.2" transform="rotate(135 24 24)"/><rect x="21.5" y="3" width="5" height="10" rx="1.2" transform="rotate(180 24 24)"/><rect x="21.5" y="3" width="5" height="10" rx="1.2" transform="rotate(225 24 24)"/><rect x="21.5" y="3" width="5" height="10" rx="1.2" transform="rotate(270 24 24)"/><rect x="21.5" y="3" width="5" height="10" rx="1.2" transform="rotate(315 24 24)"/><circle cx="24" cy="24" r="12.5"/></g></svg>';
function animacoesLigadas() {
  return !document.documentElement.classList.contains('sem-animacoes');
}
function criarEngrenagens() {
  const s = document.createElement('span');
  s.className = 'engrenagens';
  s.innerHTML = SVG_ENGRENAGEM + SVG_ENGRENAGEM.replace('<svg ', '<svg class="g2" ');
  return s;
}
function mensagemBusca(texto) {
  conteudoEl.innerHTML = '';
  const p = el('p', 'painel-msg');
  if (animacoesLigadas()) p.appendChild(criarEngrenagens());
  p.appendChild(document.createTextNode(texto));
  conteudoEl.appendChild(p);
}

function cabecalhoItem(item) {
  const frag = document.createDocumentFragment();
  frag.appendChild(el('h2', 'item-nome', item.nome || '(sem nome)'));
  if (item.base && item.base !== item.nome) frag.appendChild(el('p', 'item-base', item.base));
  const meta = [item.raridade, item.classe].filter(Boolean).join(' · ');
  if (meta) frag.appendChild(el('p', 'item-raridade', meta));
  return frag;
}

const NOMES_MOEDA = {
  exalted: 'Exalted Orb',
  divine: 'Divine Orb',
  chaos: 'Chaos Orb',
  regal: 'Regal Orb',
  alchemy: 'Orb of Alchemy',
  vaal: 'Vaal Orb',
  chance: 'Orb of Chance',
  annul: 'Orb of Annulment',
  transmute: 'Orb of Transmutation',
  augment: 'Orb of Augmentation'
};

function nomeMoeda(id) {
  return NOMES_MOEDA[String(id || '').toLowerCase()] || String(id || '');
}

// Rolagem da janelinha por teclas (0.24.0, pacote pos-correcao do
// programa de referencia): Page Up/Down e setas rolam quando a
// janelinha esta em foco, e Shift+Page Up/Down (atalho global do
// processo principal) rola mesmo com o jogo em foco — pensado para
// quem joga no controle.
function rolarPainel(dir) {
  try { conteudoEl.scrollBy({ top: dir * 320, behavior: 'smooth' }); }
  catch { conteudoEl.scrollTop += dir * 320; }
}
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'PageDown') { rolarPainel(1); ev.preventDefault(); }
  else if (ev.key === 'PageUp') { rolarPainel(-1); ev.preventDefault(); }
  else if (ev.key === 'ArrowDown') rolarPainel(0.25);
  else if (ev.key === 'ArrowUp') rolarPainel(-0.25);
});
if (window.atlas && window.atlas.aoRolarPainel) {
  window.atlas.aoRolarPainel((d) => rolarPainel(d && d.dir ? d.dir : 1));
}

let xinputAtivoPainel = false; // S02: ajudante XInput ativo = rolagem vem dele
// Rolagem pelo CONTROLE (0.29.0): quem joga no controle nao tem
// teclado a mao, e o controle dele so tem os botoes extras M1/M2,
// ja ocupados com preco e DPS — nao sobra botao para "rolar". A
// solucao nao usa botao nenhum: com a janelinha aberta, lemos o
// controle pela Gamepad API padrao do Chromium
// (navigator.getGamepads, polling leve de 50ms) — o direcional
// (botoes 12/13 do mapeamento padrao) e o analogico direito
// (eixo Y, axes[3]) rolam o conteudo. A rolagem por teclado acima
// continua existindo como extra para quem usa teclado.
// Diagnostico honesto: cada mudanca de estado (detectado / nao
// detectado) vai para o log do app via registrarLogPainel, para
// dar para conferir se a janela do painel enxerga o controle dele.
(function rolagemControle() {
  function logDiag(msg) {
    try { if (window.atlas && window.atlas.registrarLogPainel) window.atlas.registrarLogPainel('controle: ' + msg); } catch {}
  }
  if (!navigator.getGamepads) { logDiag('Gamepad API indisponivel nesta janela'); return; }
  const inicio = Date.now();
  let detectado = null; // null = ainda nao sei; true/false = ultimo estado logado
  function registrar(estado, detalhe) {
    if (estado === detectado) return;
    detectado = estado;
    logDiag((estado ? 'detectado' : 'NAO detectado') + (detalhe ? ' | ' + detalhe : ''));
  }
  window.addEventListener('gamepadconnected', (ev) => {
    if (ev && ev.gamepad) registrar(true, ev.gamepad.id + ' | mapping ' + (ev.gamepad.mapping || '?') + ' (evento)');
  });
  window.addEventListener('gamepaddisconnected', () => registrar(false, 'controle desconectou (evento)'));
  // Direcional segurado: um passo na pressao e, depois de 350ms,
  // rolagem continua enquanto estiver segurado.
  const dirEstado = { cima: { desde: 0, ultimo: 0 }, baixo: { desde: 0, ultimo: 0 } };
  function passoDirecional(nome, pressionado, dir) {
    const st = dirEstado[nome];
    const agora = performance.now();
    if (!pressionado) { st.desde = 0; st.ultimo = 0; return; }
    if (!st.desde) { st.desde = agora; st.ultimo = agora; conteudoEl.scrollTop += dir * 140; return; }
    if (agora - st.desde > 350 && agora - st.ultimo > 50) { st.ultimo = agora; conteudoEl.scrollTop += dir * 16; }
  }
  let l3Anterior = false;
  let ultimoReporteAtividade = 0;
  setInterval(() => {
    if (!camadaControle) return;
    let pad = null;
    try {
      const pads = navigator.getGamepads();
      for (const p of pads) { if (p && p.connected) { pad = p; break; } }
    } catch {}
    if (!pad) {
      if (detectado === true) registrar(false, 'controle desconectou');
      else if (detectado === null && Date.now() - inicio > 5000) registrar(false, 'nenhum gamepad visivel para a janela do painel apos 5s');
      return;
    }
    const famNova = detectarFamilia(pad);
    if (famNova !== familiaControle) {
      familiaControle = famNova;
      logDiag('familia do controle: ' + famNova + (pad.mapping !== 'standard' ? ' | mapping nao-padrao (' + (pad.mapping || '?') + ') — nomes neutros por posicao' : ''));
    }
    registrar(true, pad.id + ' | mapping ' + (pad.mapping || '?'));
    const b = pad.buttons || [];
    // Atividade de controle (0.31.0): qualquer botao apertado ou
    // analogico mexido avisa o processo principal (no maximo 1x a
    // cada 3s) — e assim que o modo Automatico sabe que o ultimo
    // input foi o controle. So conta o que ESTA janela enxerga.
    const algumBotao = b.some((x) => x && x.pressed);
    const algumEixo = (pad.axes || []).some((a) => Math.abs(a || 0) > 0.6);
    if ((algumBotao || algumEixo) && Date.now() - ultimoReporteAtividade > 3000) {
      ultimoReporteAtividade = Date.now();
      try { if (window.atlas && window.atlas.atividadeControle) window.atlas.atividadeControle(); } catch {}
    }
    // L3 (botao 10): segundo acionamento da captura de equipamento
    // (0.30.0), em paridade com o Alt+W. So a sobreposicao de
    // equipamento escuta; quem decide (abrir sessao ou capturar) e
    // o processo principal, pelo mesmo caminho do atalho.
    if (tipo === 'equipamento' || tipo === 'ouvinte') {
      const l3 = !!(b[10] && b[10].pressed);
      if (l3 && !l3Anterior) { logDiag(nomesControle().l3 + ' pressionado nesta janela (familia ' + familiaControle + ')'); try { window.atlas.acaoControle('l3'); } catch {} }
      l3Anterior = l3;
    }
    if (tipo !== 'ouvinte' && !xinputAtivoPainel) {
      // S02: com o ajudante XInput ativo, quem rola e ele (via
      // processo principal); esta leitura local e a reserva para
      // quando o ajudante nao esta rodando. As duas juntas
      // rolavam em dobro com o painel em foco.
      passoDirecional('cima', !!(b[12] && b[12].pressed), -1);
      passoDirecional('baixo', !!(b[13] && b[13].pressed), 1);
      const eixoY = (pad.axes && pad.axes.length > 3) ? pad.axes[3] : 0;
      if (Math.abs(eixoY) > 0.35) conteudoEl.scrollTop += eixoY * 18;
    }
  }, 50);
})();

// Sons suaves dos paineis (0.24.0): dois tons curtos e baixinhos
// quando o preco chega, um tom baixo no erro. Da para desligar nas
// Configuracoes (opcao Sons) — config.sons vem na config difundida.
let ctxAudio = null;
function tocarSom(tipoSom) {
  if (config.sons === false) return;
  try {
    ctxAudio = ctxAudio || new (window.AudioContext || window.webkitAudioContext)();
    if (ctxAudio.state === 'suspended') ctxAudio.resume();
    // Sem gesto do usuario NESTA janela, o Chromium mantem o contexto
    // suspenso e o som nao sai (sons ligados e o Weslley nao ouvia
    // nada). Nesse caso quem toca e a janela principal do Atlas,
    // que ja recebeu os gestos dele.
    if (ctxAudio.state !== 'running') {
      try { if (window.atlas && window.atlas.somPainel) window.atlas.somPainel(tipoSom); } catch {}
      return;
    }
    const t0 = ctxAudio.currentTime;
    const notas = tipoSom === 'erro' ? [196] : [523.25, 783.99];
    notas.forEach((f, i) => {
      const o = ctxAudio.createOscillator();
      const g = ctxAudio.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      const ini = t0 + i * 0.09;
      g.gain.setValueAtTime(0.0001, ini);
      g.gain.exponentialRampToValueAtTime(0.045, ini + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ini + 0.16);
      o.connect(g);
      g.connect(ctxAudio.destination);
      o.start(ini);
      o.stop(ini + 0.18);
    });
  } catch {}
}

// Preco SOMENTE pelo trade oficial (trade2): o processo principal casa a
// base e os modificadores do item nos catalogos da API e busca anuncios
// parecidos; aqui so apresentamos o resultado (mediana do grupo de moeda
// com mais anuncios, sem converter moedas).
let geracaoPreco = 0;
async function mostrarPreco(item) {
  // A19: cada consulta ganha uma geracao — a resposta de uma
  // consulta antiga nunca desenha por cima da atual.
  const minha = ++geracaoPreco;
  const ligaConsulta = config.liga;
  conteudoEl.innerHTML = '';
  conteudoEl.scrollTop = 0;
  conteudoEl.appendChild(cabecalhoItem(item));
  const status = el('p', 'preco-fonte');
  if (animacoesLigadas()) status.appendChild(criarEngrenagens());
  const statusTxt = document.createElement('span');
  statusTxt.textContent = 'Consultando o trade oficial...';
  status.appendChild(statusTxt);
  conteudoEl.appendChild(status);
  // Estados da fila/ritmo do processo principal (0.3.2): a consulta
  // pode esperar na fila ou numa pausa da API — e retoma sozinha.
  let pararStatus = null;
  if (window.atlas.aoPrecoStatus) {
    pararStatus = window.atlas.aoPrecoStatus((d) => {
      if (minha !== geracaoPreco || !status.isConnected) return;
      if (d.estado === 'fila') statusTxt.textContent = 'Na fila do trade — uma consulta por vez; a sua já entra...';
      else if (d.estado === 'pausa') statusTxt.textContent = 'O trade pediu uma pausa — retomando sozinho em ~' + (d.segundos || '?') + 's...';
      else statusTxt.textContent = 'Consultando o trade oficial...';
    });
  }
  let r = null;
  try {
    r = await window.atlas.precificar({
      nome: item.nome,
      base: item.base,
      classe: item.classe,
      raridade: item.raridade,
      ilvl: item.ilvl || null,
      modificadores: item.modificadores || [],
      liga: ligaConsulta
    });
  } catch {}
  if (pararStatus) { try { pararStatus(); } catch {} }
  if (minha !== geracaoPreco) return; // A19: resposta de consulta velha nao desenha
  status.remove();
  if (r && r.ok) {
    // 0.4.0: painel completo — faixa/mediana no topo, checkboxes dos
    // modificadores do item e lista de anuncios individuais. Marcar e
    // desmarcar refiltra LOCALMENTE os anuncios ja buscados (amostra
    // maior no processo principal), sem nova consulta ao trade.
    const mods = Array.isArray(r.mods) ? r.mods : [];
    const anuncios = Array.isArray(r.anuncios) ? r.anuncios : [];
    const resumoEl = el('div');
    const listaEl = el('div');
    const travadoEl = el('div');
    let travado = null;
    function renderTravado() {
      travadoEl.innerHTML = '';
      if (!travado) return;
      const caixa = el('div', 'anuncio travado');
      caixa.appendChild(el('div', 'an-preco', formatarNumero(travado.preco.amount) + ' ' + nomeMoeda(travado.preco.currency)));
      caixa.appendChild(el('div', 'an-nome', [travado.nome, travado.base].filter(Boolean).join(' · ') || '(sem nome)'));
      const metaT = ['Anúncio travado para comparar'];
      if (mods.length) metaT.push(travado.parecidos + ' de ' + mods.length + ' modificadores parecidos');
      caixa.appendChild(el('div', 'an-meta', metaT.join(' · ')));
      const btnD = el('button', 'btn an-travar', 'Destravar');
      btnD.addEventListener('click', () => { travado = null; renderTravado(); });
      caixa.appendChild(btnD);
      travadoEl.appendChild(caixa);
    }
    const marcados = new Set(mods.map((m) => String(m.id).split('.').pop()));

    function grupoDe(lista) {
      const grupos = new Map();
      for (const a of lista) {
        const chave = String((a.preco && a.preco.currency) || '?');
        if (!grupos.has(chave)) grupos.set(chave, []);
        grupos.get(chave).push(a);
      }
      let melhor = null;
      for (const [moeda, itens] of grupos) {
        const valores = itens.map((a) => Number(a.preco.amount)).sort((x, y) => x - y);
        const meio = Math.floor(valores.length / 2);
        const mediana = valores.length % 2 ? valores[meio] : (valores[meio - 1] + valores[meio]) / 2;
        const g = { moeda, n: valores.length, mediana, menor: valores[0], maior: valores[valores.length - 1], itens };
        if (!melhor || g.n > melhor.n) melhor = g;
      }
      return melhor;
    }

    function tempoRel(iso) {
      if (!iso) return '';
      const min = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
      if (!Number.isFinite(min) || min < 1) return 'agora';
      if (min < 60) return 'há ' + min + ' min';
      const h = Math.floor(min / 60);
      if (h < 24) return 'há ' + h + ' h';
      const d = Math.floor(h / 24);
      return d === 1 ? 'há 1 dia' : 'há ' + d + ' dias';
    }

    function atualizar() {
      // A20: com caixas marcadas, TODAS precisam estar no anuncio.
      // O atalho antigo aceitava tudo justamente quando TODAS
      // estavam marcadas — que e o estado inicial. Se NENHUM
      // anuncio traz hashes (dado indisponivel), nao da para
      // filtrar: aceita todos em vez de fingir que nada combina.
      const algumHash = anuncios.some((a) => (a.hashes || []).length);
      const filtrados = anuncios.filter((a) => {
        if (!marcados.size || !algumHash) return true;
        const hs = new Set((a.hashes || []).map((h) => String(h).split('.').pop()));
        for (const id of marcados) if (!hs.has(id)) return false;
        return true;
      });
      resumoEl.innerHTML = '';
      listaEl.innerHTML = '';
      const g = grupoDe(filtrados);
      if (!g) {
        resumoEl.appendChild(el('p', 'painel-msg', 'Nenhum anúncio com todos os modificadores marcados — desmarque algum para ampliar.'));
        return;
      }
      const espalhado = g.n >= 4 && g.maior > g.menor && g.maior >= g.menor * 3;
      if (espalhado) {
        resumoEl.appendChild(el('p', 'preco-grande', formatarNumero(g.menor) + '–' + formatarNumero(g.maior) + ' ' + nomeMoeda(g.moeda)));
        resumoEl.appendChild(el('p', 'preco-fonte', 'Preços espalhados: faixa de referência (não é preço garantido). Mediana: ' + formatarNumero(g.mediana) + ' ' + nomeMoeda(g.moeda) + ', de ' + g.n + ' anúncios.'));
      } else {
        resumoEl.appendChild(el('p', 'preco-grande', '≈ ' + formatarNumero(g.mediana) + ' ' + nomeMoeda(g.moeda)));
        resumoEl.appendChild(el('p', 'preco-fonte', 'Preço pelo trade oficial: mediana de ' + g.n + ' anúncios em ' + nomeMoeda(g.moeda) + ' · faixa ' + formatarNumero(g.menor) + '–' + formatarNumero(g.maior)));
      }
      if (g.n < 4) resumoEl.appendChild(el('p', 'preco-fonte', 'Poucos anúncios (' + g.n + ') — cuidado com preço isca.'));
      const ordenados = [...g.itens].sort((a, b) => Number(a.preco.amount) - Number(b.preco.amount)).slice(0, 10);
      listaEl.appendChild(el('p', 'secao-titulo', 'Anúncios mais baratos em ' + nomeMoeda(g.moeda)));
      for (const a of ordenados) {
        const caixa = el('div', 'anuncio');
        caixa.appendChild(el('div', 'an-preco', formatarNumero(a.preco.amount) + ' ' + nomeMoeda(a.preco.currency)));
        caixa.appendChild(el('div', 'an-nome', [a.nome, a.base].filter(Boolean).join(' · ') || '(sem nome)'));
        const meta = [];
        if (a.ilvl) meta.push('Nv. ' + a.ilvl);
        const t = tempoRel(a.indexado);
        if (t) meta.push(t);
        if (mods.length) meta.push(a.parecidos + ' de ' + mods.length + ' modificadores parecidos');
        caixa.appendChild(el('div', 'an-meta', meta.join(' · ')));
        const btnT = el('button', 'btn an-travar', 'Travar');
        btnT.addEventListener('click', () => { travado = a; renderTravado(); conteudoEl.scrollTop = 0; });
        caixa.appendChild(btnT);
        listaEl.appendChild(caixa);
      }
    }

    if (anuncios.length) {
      conteudoEl.appendChild(resumoEl);
      conteudoEl.appendChild(travadoEl);
      if (mods.length) {
        const caixaMods = el('div', 'mods-checks');
        caixaMods.appendChild(el('p', 'secao-titulo', 'Modificadores do seu item'));
        for (const m of mods) {
          const idCurto = String(m.id).split('.').pop();
          const rot = el('label', 'mod-check');
          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.checked = true;
          cb.addEventListener('change', () => {
            if (cb.checked) marcados.add(idCurto); else marcados.delete(idCurto);
            atualizar();
          });
          rot.appendChild(cb);
          rot.appendChild(el('span', null, m.linha));
          caixaMods.appendChild(rot);
        }
        conteudoEl.appendChild(caixaMods);
      }
      conteudoEl.appendChild(listaEl);
      atualizar();
    } else {
      const g = r.grupo;
      conteudoEl.appendChild(el('p', 'preco-grande', '≈ ' + formatarNumero(g.mediana) + ' ' + nomeMoeda(g.moeda)));
      conteudoEl.appendChild(el('p', 'preco-fonte', 'Preço pelo trade oficial: mediana de ' + g.n + ' anúncios em ' + nomeMoeda(g.moeda) + ' · faixa ' + formatarNumero(g.menor) + '–' + formatarNumero(g.maior)));
      if (r.poucos) conteudoEl.appendChild(el('p', 'preco-fonte', 'Poucos anúncios (' + g.n + ') — cuidado com preço isca.'));
    }
    conteudoEl.appendChild(el('p', 'preco-fonte', 'Total de ' + r.totalEncontrados + ' anúncios encontrados · ' + r.modsCasados + ' de ' + r.modsTotal + ' modificadores comparados · liga ' + (r.liga || ligaConsulta)));
    if (r.parcial === 'count') {
      conteudoEl.appendChild(el('p', 'preco-fonte', 'Comparação parcial: anúncios com pelo menos ' + Math.max(1, r.modsCasados - 1) + ' dos ' + r.modsCasados + ' modificadores — são os mais parecidos que existem para este item.'));
    } else if (r.parcial === 'base') {
      conteudoEl.appendChild(el('p', 'preco-fonte', 'Comparação parcial: só pela base do item (modificadores não entraram).'));
    } else if (r.parcial === 'categoria') {
      conteudoEl.appendChild(el('p', 'preco-fonte', 'Estimativa só pela CATEGORIA: a base deste item não está nos catálogos, então a mediana é de itens raros desta categoria — referência grossa, não é o preço deste item.'));
    }
    if (r.urlBusca) {
      const btnTrade = el('button', 'btn btn-trade', 'Abrir no trade');
      btnTrade.addEventListener('click', () => window.atlas.abrirUrl(r.urlBusca));
      conteudoEl.appendChild(btnTrade);
    }
    try {
      const h = await window.atlas.historicoPrecos();
      if (minha !== geracaoPreco) return; // A19: nao completa um desenho velho
      const anteriores = ((h && h.entradas) || []).filter((e) => e.nome === item.nome && e.base === item.base && e.liga === ligaConsulta);
      let ant = anteriores[anteriores.length - 1];
      if (ant && Date.now() - ant.quando < 60000) ant = anteriores[anteriores.length - 2];
      if (ant && ant.mediana != null) {
        conteudoEl.appendChild(el('p', 'preco-fonte', 'Última vez (' + new Date(ant.quando).toLocaleDateString('pt-BR') + '): ≈ ' + formatarNumero(ant.mediana) + ' ' + nomeMoeda(ant.moeda)));
      }
    } catch {}
    conteudoEl.appendChild(el('p', 'preco-fonte', modoEfetivoPainel === 'controle'
      ? 'No controle: role com o direcional ou o analógico direito · sua tecla de preço fecha.'
      : (modoEfetivoPainel === 'mouse'
        ? 'Role com a rodinha do mouse, Page Up ou Page Down · sua tecla de preço fecha.'
        : 'Role com Page Up, Page Down ou as setas · sua tecla de preço fecha.')));
    tocarSom('ok');
    return;
  }
  tocarSom('erro');
  if (r && r.semResultados) {
    conteudoEl.appendChild(el('p', 'painel-msg', 'Não achei anúncios deste item no trade oficial agora.'));
  } else if (r && r.status === 429) {
    conteudoEl.appendChild(el('p', 'painel-msg', 'O trade oficial pediu uma pausa (muitas consultas seguidas) — tente de novo em alguns segundos.'));
  } else {
    conteudoEl.appendChild(el('p', 'painel-msg', 'Não consegui consultar o trade oficial agora — tente de novo em alguns segundos.'));
  }
}

function mostrarDps(item) {
  conteudoEl.innerHTML = '';
  conteudoEl.appendChild(cabecalhoItem(item));
  const calc = calcularDps(item);
  if (!calc) {
    conteudoEl.appendChild(el('p', 'painel-msg', 'Este item não é uma arma com dano e velocidade de ataque — não dá para calcular o DPS.'));
    tocarSom('erro');
    return;
  }
  conteudoEl.appendChild(el('p', 'dps-grande', formatarNumero(calc.total, 1)));
  conteudoEl.appendChild(el('p', 'dps-rotulo', 'DPS total'));
  for (const parte of calc.partes) {
    const linha = el('div', 'dps-linha');
    const nome = el('span', null, parte.rotulo);
    const detalhe = el('span', 'detalhe', formatarNumero(parte.min, 0) + '–' + formatarNumero(parte.max, 0) + ' (média ' + formatarNumero(parte.medio, 1) + ') × ' + formatarNumero(calc.aps) + '/s');
    const valor = el('span', 'valor', formatarNumero(parte.dps, 1));
    linha.appendChild(nome);
    linha.appendChild(detalhe);
    linha.appendChild(valor);
    conteudoEl.appendChild(linha);
  }
  const linhaAps = el('div', 'dps-linha');
  linhaAps.appendChild(el('span', null, 'Ataques por segundo'));
  linhaAps.appendChild(el('span', 'valor', formatarNumero(calc.aps)));
  conteudoEl.appendChild(linhaAps);
  if (calc.partes.length === 1 && calc.partes[0].rotulo === 'Físico') {
    conteudoEl.appendChild(el('p', 'preco-fonte', 'DPS físico = dano médio × ataques por segundo.'));
  }
  tocarSom('ok');
}

// ===== Sobreposicao de captura de equipamento (0.30.0) =====
// Paper-doll lateral, SEM foco e sem botao: a captura chega pronta do
// processo principal (atalho -> copia com o jogo em foco -> texto) e
// aqui ela e salva e desenhada. Slot capturado mostra a arte do item;
// slot vazio mostra o rotulo do que falta. Cada captura acende o ✓ no
// slot; a sessao fica aberta entre capturas e fecha sozinha quando o
// boneco completa (ou num clique). Os slots e a regra classe->slot
// sao os mesmos do Meu
// Equipamento da janela principal (SLOTS_DOLL/slotDaPeca).
const SLOTS_DOLL_PAINEL = [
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
let iconesMapaPainel = null;
let ultimoDestaqueEquip = 0;
function normIconePainel(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
}
function slotDaPecaPainel(classe) {
  const c = normIconePainel(classe || '');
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
function ocupacaoDoll(itens) {
  const grupos = { anel: ['anel1', 'anel2'], frasco: ['frasco1', 'frasco2'], patua: ['patua1', 'patua2', 'patua3'] };
  const ocupados = {};
  (itens || []).forEach((item, i) => {
    const base = slotDaPecaPainel(item.classe);
    if (!base) return;
    const destinos = grupos[base] || [base];
    for (const d of destinos) { if (!ocupados[d]) { ocupados[d] = { item, i }; break; } }
  });
  return ocupados;
}
function progressoDoll(itens) {
  const ocupados = ocupacaoDoll(itens);
  const armaOc = ocupados.arma;
  // Duas maos (0.33.0, espelho da regra da janela principal):
  // bestas, arcos, cajados e bordoes sao SEMPRE de duas maos no
  // PoE 2, mesmo sem o texto "duas maos" escrito na peca.
  const classeArmaNorm = normIconePainel((armaOc && armaOc.item.classe) || '');
  const duasMaos = !!(armaOc && (/^(bestas|arcos|cajados|bordoes|crossbows|bows|staves|quarterstaves)$/.test(classeArmaNorm)
    || /two hand|duas mãos|duas maos/i.test(String(armaOc.item.classe || '') + ' ' + String(armaOc.item.base || '') + ' ' + String(armaOc.item.nome || ''))));
  const aplicaveis = SLOTS_DOLL_PAINEL.filter((s) => !(s.id === 'escudo' && duasMaos));
  const faltam = aplicaveis.filter((s) => !ocupados[s.id]);
  return { ocupados, duasMaos, total: aplicaveis.length, feitos: aplicaveis.length - faltam.length, faltam };
}
function logEquip(msg) {
  try { if (window.atlas && window.atlas.registrarLogPainel) window.atlas.registrarLogPainel('equipamento: ' + msg); } catch {}
}
let sessaoAtualPainel = 0;
let timerFecharSessao = null;
function fecharSeCompleto() {
  const prog = progressoDoll(config.equipamentos || []);
  if (prog.faltam.length) return;
  // Boneco completo: a sessao fecha sozinha — ele ve o ultimo ✓ por
  // um instante antes de a janelinha sumir. A13: o timer guarda o id
  // da sessao que o criou; se uma sessao NOVA ja abriu, o timer
  // velho nao fecha nada.
  const id = sessaoAtualPainel;
  if (timerFecharSessao) clearTimeout(timerFecharSessao);
  timerFecharSessao = setTimeout(() => {
    timerFecharSessao = null;
    if (id !== sessaoAtualPainel) return;
    try { window.atlas.fecharPainel(); } catch {}
  }, 1600);
}
async function garantirIconesPainel() {
  if (iconesMapaPainel) return;
  try { iconesMapaPainel = await window.atlas.iconesItens(); } catch { iconesMapaPainel = {}; }
}
function renderEquipamentos() {
  // Nao apaga o ✓ recem-mostrado quando a difusao de config chega
  // logo depois da captura: o destaque fica ate a janela se ocultar.
  if (Date.now() - ultimoDestaqueEquip < 6000) return;
  renderOverlayEquip(null);
}
function renderOverlayEquip(destaque) {
  if (destaque) ultimoDestaqueEquip = Date.now();
  conteudoEl.innerHTML = '';
  const itens = config.equipamentos || [];
  const prog = progressoDoll(itens);
  conteudoEl.appendChild(el('div', 'equip-overlay-topo', 'Equipamentos ' + prog.feitos + '/' + prog.total));
  if (destaque && destaque.ok) conteudoEl.appendChild(el('div', 'equip-check', '✓ Capturado: ' + destaque.nome));
  else if (destaque && destaque.erro) conteudoEl.appendChild(el('div', 'equip-erro', destaque.erro));
  const envoltorio = el('div', 'doll-coluna');
  const doll = el('div', 'doll doll-mini');
  const fileira = el('div', 'doll-fileira doll-mini-fileira');
  for (const s of SLOTS_DOLL_PAINEL) {
    const cel = el('div', 'slot-doll');
    if (s.area) cel.style.gridArea = s.area;
    const oc = prog.ocupados[s.id];
    if (!oc && s.id === 'escudo' && prog.duasMaos) {
      cel.classList.add('vazio');
      cel.appendChild(el('div', 'slot-rotulo', 'DUAS MÃOS'));
    } else if (oc) {
      const baseEfP = oc.item.base || derivarBaseMagica(oc.item.texto, oc.item.nome) || '';
      const url = iconesMapaPainel ? (iconesMapaPainel[normIconePainel(oc.item.nome)] || iconesMapaPainel[normIconePainel(baseEfP)] || '') : '';
      if (url) { const img = document.createElement('img'); img.src = url; img.alt = ''; cel.appendChild(img); }
      if (destaque && destaque.slot === s.id) cel.classList.add('slot-check');
      cel.title = (s.rotulo ? s.rotulo + ': ' : '') + (oc.item.nome || '');
    } else {
      cel.classList.add('vazio');
      cel.appendChild(el('div', 'slot-rotulo', s.rotulo));
      cel.title = 'Falta: ' + s.rotulo;
    }
    (s.fileira ? fileira : doll).appendChild(cel);
  }
  envoltorio.appendChild(doll);
  envoltorio.appendChild(fileira);
  conteudoEl.appendChild(envoltorio);
  conteudoEl.appendChild(el('p', 'equip-faltam', prog.faltam.length
    ? 'Faltam: ' + prog.faltam.map((s) => s.rotulo).join(', ')
    : 'Tudo capturado ✓'));
}
async function processarCapturaEquipamento(texto) {
  // A14: o chamador dispara sem await — nenhuma rejeicao pode
  // escapar em silencio; a falha aparece na propria sobreposicao.
  try { await processarCapturaEquipamentoInterno(texto); }
  catch (e) {
    logEquip('falha ao processar a captura: ' + String((e && e.message) || e));
    renderOverlayEquip({ erro: 'Não consegui salvar esta peça agora — tente de novo.' });
    tocarSom('erro');
  }
}
async function processarCapturaEquipamentoInterno(texto) {
  // B13 (auditoria 2): fotografa a sessao no inicio; se ela for
  // encerrada ou trocada durante qualquer espera, a captura e
  // descartada em vez de gravar no perfil/sessao novos.
  const sessaoInicio = sessaoAtualPainel;
  await garantirIconesPainel();
  if (sessaoInicio !== sessaoAtualPainel) { logEquip('captura descartada: a sessao mudou durante o processamento'); return; }
  const item = analisarItem(texto);
  if (!item || !item.nome) {
    logEquip('nada capturado (mouse fora de um item?)');
    renderOverlayEquip({ erro: 'Nenhum item detectado — confira o mouse sobre o item. Com o painel aberto, apertar o atalho de novo só fecha; feche e aperte outra vez sobre o item para capturar.' });
    tocarSom('erro');
    return;
  }
  const slotBase = slotDaPecaPainel(item.classe);
  if (!slotBase) {
    logEquip('"' + item.nome + '" nao e peca de equipamento (classe ' + (item.classe || '?') + ')');
    renderOverlayEquip({ erro: 'Isso não é uma peça de equipamento.' });
    tocarSom('erro');
    return;
  }
  const itens = config.equipamentos || [];
  const identico = itens.find((it) => it.texto === item.texto);
  if (identico) {
    const oc = ocupacaoDoll(itens);
    const slotId = Object.keys(oc).find((k) => oc[k].item === identico) || '';
    logEquip('"' + item.nome + '" ja estava capturado');
    renderOverlayEquip({ ok: true, nome: item.nome, slot: slotId });
    tocarSom('ok');
    fecharSeCompleto();
    return;
  }
  // Slot ja ocupado por outra peca: a captura nova e a que vale.
  const grupos = { anel: ['anel1', 'anel2'], frasco: ['frasco1', 'frasco2'], patua: ['patua1', 'patua2', 'patua3'] };
  const destinos = grupos[slotBase] || [slotBase];
  const ocAntes = ocupacaoDoll(itens);
  let slotIdNovo = destinos.find((d) => !ocAntes[d]) || destinos[0];
  const ocupante = ocAntes[slotIdNovo];
  // B13/B14: envia a sessao e a identidade estavel do ocupante
  // (quando+texto) — o processo principal recusa se a sessao
  // morreu ou se o indice passou a designar outra peca.
  const rSub = await window.atlas.substituirEquipamento({
    indice: ocupante ? ocupante.i : -1,
    sessaoId: sessaoInicio,
    ocupanteQuando: ocupante ? (ocupante.item.quando ?? null) : null,
    ocupanteTexto: ocupante ? (ocupante.item.texto ?? null) : null,
    item: { nome: item.nome, base: item.base, raridade: item.raridade, classe: item.classe, texto: item.texto }
  });
  if (sessaoInicio !== sessaoAtualPainel) { logEquip('captura descartada apos a substituicao: a sessao mudou'); return; }
  if (!rSub || !rSub.ok) throw new Error((rSub && rSub.erro) || 'substituicao recusada');
  config.equipamentos = rSub.equipamentos;
  logEquip('capturado "' + item.nome + '" (' + (item.classe || '') + ') -> slot ' + slotIdNovo);
  renderOverlayEquip({ ok: true, nome: item.nome, slot: slotIdNovo });
  tocarSom('ok');
  fecharSeCompleto();
}

function aoReceberItem(texto, dados) {
  if (tipo === 'equipamento') {
    if (dados && dados.sessaoId) sessaoAtualPainel = dados.sessaoId;
    // Abertura da sessao: so desenha o paper-doll, sem capturar nada.
    if (dados && dados.sessao === 'aberta') {
      if (timerFecharSessao) { clearTimeout(timerFecharSessao); timerFecharSessao = null; }
      garantirIconesPainel().then(() => renderOverlayEquip(null));
      return;
    }
    processarCapturaEquipamento(texto);
    return;
  }
  const item = analisarItem(texto);
  if (!item || (!item.nome && !item.ehArma)) {
    // B19 (auditoria 2): captura vazia TAMBEM invalida a consulta
    // em curso — sem isto, o preco do item A (ainda voltando do
    // trade) desenhava por cima da janela do item B, que chegou
    // vazio e so mostrou 'nenhum item detectado'.
    geracaoPreco++;
    // B51 (auditoria 2): com o painel ABERTO, apertar o atalho
    // de novo so FECHA o painel — a mensagem antiga mandava
    // 'aperte o atalho de novo' como se ele recapturasse.
    mensagem('Nenhum item detectado. Com esta janelinha aberta, apertar o atalho de novo só fecha. Feche a janelinha, passe o mouse sobre o item no jogo e aperte o atalho outra vez para capturar.');
    return;
  }
  if (tipo === 'preco') mostrarPreco(item);
  else if (tipo === 'dps') mostrarDps(item);
}

document.getElementById('btn-fechar').addEventListener('click', () => {
  geracaoPreco++; // B19: fechar o painel invalida a consulta em curso
  window.atlas.fecharPainel();
});
document.getElementById('btn-recapturar').addEventListener('click', () => {
  window.atlas.recapturar();
});

// Sobreposicao de equipamento (0.30.0): sem botoes no topo (nada para
// clicar — ela nem recebe foco) e um clique em qualquer lugar a
// encerra, como o Weslley aprovou para a variante com janela.
if (tipo === 'equipamento') {
  document.getElementById('painel-titulo').textContent = 'Captura de equipamento';
  document.getElementById('btn-fechar').style.display = 'none';
  document.getElementById('btn-recapturar').style.display = 'none';
  document.getElementById('painel-app').addEventListener('click', () => window.atlas.fecharPainel());
}

if (window.atlas) {
  window.atlas.aoStatus(() => {
    // B19: uma captura NOVA comecando invalida a consulta em
    // curso desde o inicio — nao so quando o item valido chega.
    geracaoPreco++;
    mensagemBusca('Capturando o item sob o mouse...');
  });
  window.atlas.aoItem((d) => aoReceberItem(d.texto, d));
  window.atlas.aoConfig((c) => {
    // B45 (auditoria 2): trocou a liga, a resposta em curso e da
    // liga ANTERIOR — invalida para ela nao desenhar como se
    // fosse da liga nova. O resultado sempre rotula a liga do
    // pedido (ver mostrarPreco).
    if (c && c.liga !== config.liga) geracaoPreco++;
    config = c;
    xinputAtivoPainel = !!c.xinputAtivo;
    aplicarTema();
    aplicarModoEntrada();
    if (tipo === 'equipamento') renderEquipamentos();
  });
  window.atlas.aoEquipamentos((lista) => { config.equipamentos = lista; if (tipo === 'equipamento') renderEquipamentos(); });
  window.atlas.obterConfig().then((c) => {
    config = c;
    xinputAtivoPainel = !!c.xinputAtivo;
    aplicarTema();
    aplicarModoEntrada();
    if (tipo === 'equipamento') renderEquipamentos();
    else mensagem('Aguardando captura...');
  });
}
