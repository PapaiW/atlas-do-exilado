// ============================================================
// Atlas do Exilado — correcao da Auditoria 2, ETAPA 2 (P0 Bau)
// Metricas do motor de leitura em massa sobre as AMOSTRAS
// PUBLICAS do Exiled-Exchange-2-stashvalue (as mesmas usadas
// pela auditoria), em 1080p e 1440p, com os valores esperados
// conferidos a mao por aquele projeto. Baixa as amostras uma
// unica vez para D:\DEV\Artifacts\amostras-bau\ e converte os
// JPG para BGRA bruto com o System.Drawing (mesmo metodo do
// auditor). NENHUMA imagem de usuario entra aqui.
// Uso: node tools\teste-amostras-bau.cjs
// ============================================================
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const https = require('node:https');
const { execFileSync } = require('node:child_process');

const DIR = 'D:\\DEV\\Artifacts\\amostras-bau';
const BASE = 'https://raw.githubusercontent.com/greesyB/Exiled-Exchange-2-stashvalue/6c88b48e6702f85fee52ff73da7b3e070540cd45/main/test/stash';
const motor = require(path.join(__dirname, '..', 'electron', 'leitura-bau.cjs'));

const LAYOUT_PARA_NOME = {
  '0,0': 'Orb of Transmutation', '0,90': 'Orb of Augmentation', '0,180': 'Regal Orb', '0,270': 'Exalted Orb', '0,360': 'Chaos Orb',
  '81,0': 'Greater Orb of Transmutation', '81,90': 'Greater Orb of Augmentation', '81,180': 'Greater Regal Orb', '81,270': 'Greater Exalted Orb', '81,360': 'Greater Chaos Orb',
  '162,0': 'Perfect Orb of Transmutation', '162,90': 'Perfect Orb of Augmentation', '162,180': 'Perfect Regal Orb', '162,270': 'Perfect Exalted Orb', '162,360': 'Perfect Chaos Orb',
  '270,0': 'Orb of Alchemy', '270,90': 'Orb of Chance', '315,180': 'Mirror of Kalandra', '360,0': 'Vaal Orb', '360,90': 'Fracturing Orb',
  '405,180': "Hinekora's Lock", '450,0': 'Orb of Annulment', '450,90': 'Divine Orb',
  '558,0': "Lesser Jeweller's Orb", '639,0': "Greater Jeweller's Orb", '720,0': "Perfect Jeweller's Orb", '720,90': "Artificer's Orb",
  '540,207': "Arcanist's Etcher", '630,207': "Armourer's Scrap", '720,207': "Blacksmith's Whetstone", '630,297': "Glassblower's Bauble",
  '720,297': "Gemcutter's Prism", '720,414': 'Scroll of Wisdom',
  '225,531': 'Transmutation Shard', '315,531': 'Regal Shard', '405,531': 'Chance Shard', '495,531': "Artificer's Shard"
};

function baixar(url, destino) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': 'Atlas-Teste-Amostras' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) { baixar(res.headers.location, destino).then(resolve, reject); return; }
      if (res.statusCode !== 200) { reject(new Error('HTTP ' + res.statusCode + ' em ' + url)); return; }
      const partes = [];
      res.on('data', (c) => partes.push(c));
      res.on('end', () => { fs.writeFileSync(destino, Buffer.concat(partes)); resolve(); });
    }).on('error', reject);
  });
}

function converter(jpg) {
  const bgra = jpg.replace(/\.jpg$/i, '.bgra');
  const meta = jpg.replace(/\.jpg$/i, '.meta.json');
  if (fs.existsSync(bgra) && fs.existsSync(meta)) return JSON.parse(fs.readFileSync(meta, 'utf8'));
  const ps = [
    'Add-Type -AssemblyName System.Drawing',
    "$img = [System.Drawing.Image]::FromFile('" + jpg.replace(/'/g, "''") + "')",
    '$bmp = New-Object System.Drawing.Bitmap($img)',
    '$w = $bmp.Width; $h = $bmp.Height',
    '$r = New-Object System.Drawing.Rectangle(0, 0, $w, $h)',
    '$d = $bmp.LockBits($r, [System.Drawing.Imaging.ImageLockMode]::ReadOnly, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)',
    '$b = New-Object byte[] ($w * $h * 4)',
    '[System.Runtime.InteropServices.Marshal]::Copy($d.Scan0, $b, 0, $b.Length)',
    '$bmp.UnlockBits($d)',
    "[System.IO.File]::WriteAllBytes('" + bgra.replace(/'/g, "''") + "', $b)",
    "[System.IO.File]::WriteAllText('" + meta.replace(/'/g, "''") + "', ('{\"width\":' + $w + ',\"height\":' + $h + '}'))",
    '$bmp.Dispose(); $img.Dispose()'
  ].join('; ');
  const enc = Buffer.from(ps, 'utf16le').toString('base64');
  execFileSync('powershell', ['-NoProfile', '-EncodedCommand', enc], { stdio: 'pipe' });
  return JSON.parse(fs.readFileSync(meta, 'utf8'));
}

async function garantirAmostras() {
  fs.mkdirSync(DIR, { recursive: true });
  const alvos = [];
  for (const n of ['currency_art_near_count', 'currency_art_under_count', 'currency_text_large', 'currency_text_verylarge']) {
    alvos.push({ nome: n, jpg: BASE + '/samples/2560x1440/' + n + '.jpg', esp: BASE + '/expected/2560x1440/' + n + '.json' });
  }
  const api = 'https://api.github.com/repos/greesyB/Exiled-Exchange-2-stashvalue/contents/main/test/stash/samples/1920x1080?ref=6c88b48e6702f85fee52ff73da7b3e070540cd45';
  const listaTxt = await new Promise((resolve, reject) => {
    https.get(api, { headers: { 'User-Agent': 'Atlas-Teste-Amostras' } }, (res) => {
      const p = []; res.on('data', (c) => p.push(c)); res.on('end', () => resolve(Buffer.concat(p).toString('utf8')));
    }).on('error', reject);
  });
  for (const item of JSON.parse(listaTxt)) {
    if (!/currency|runes/i.test(item.name)) continue;
    const n = '1080-' + item.name.replace(/\.jpg$/i, '');
    alvos.push({ nome: n, jpg: item.download_url, esp: BASE + '/expected/1920x1080/' + item.name.replace(/\.jpg$/i, '.json') });
  }
  for (const a of alvos) {
    const pj = path.join(DIR, a.nome + '.jpg');
    const pe = path.join(DIR, a.nome + '.json');
    if (!fs.existsSync(pj)) await baixar(a.jpg, pj);
    if (!fs.existsSync(pe)) { try { await baixar(a.esp, pe); } catch { } }
    a.jpgLocal = pj; a.espLocal = pe;
  }
  return alvos;
}

function avaliar(amostra) {
  const meta = converter(amostra.jpgLocal);
  const bmp = fs.readFileSync(amostra.jpgLocal.replace(/\.jpg$/i, '.bgra'));
  const t0 = Date.now();
  const det = motor.detectPanel(bmp, meta.width, meta.height);
  const saida = { nome: amostra.nome, res: meta.width + 'x' + meta.height, detectada: det.detected, nota: Math.round(det.score * 1000) / 1000, escala: Math.round(det.scale * 1000) / 1000, ox: det.ox, oy: det.oy, ms: 0 };
  if (!det.detected) { saida.ms = Date.now() - t0; return saida; }
  const tr = motor.slotTransform(det);
  saida.moldura = Math.round(motor.fracaoAzulMoldura(bmp, meta.width, meta.height, tr) * 1000) / 1000;
  const lidos = motor.readAllSlots(bmp, meta.width, meta.height, tr);
  saida.ms = Date.now() - t0;
  if (!fs.existsSync(amostra.espLocal)) { saida.semEsperado = true; return saida; }
  const esp = JSON.parse(fs.readFileSync(amostra.espLocal, 'utf8')).slots || {};
  const m = { lidaCerta: 0, lidaErrada: 0, incertaCerta: 0, incertaErrada: 0, vaziaCerta: 0, falsoVazio: 0, naoLida: 0, comparados: 0, divergencias: [] };
  for (const [chave, nome] of Object.entries(LAYOUT_PARA_NOME)) {
    if (!(chave in esp)) continue;
    const esperado = esp[chave];
    if (typeof esperado !== 'number') continue;
    const r = lidos[nome];
    if (!r) continue;
    m.comparados++;
    if (esperado === 0) {
      if (r.estado === 'vazia') m.vaziaCerta++;
      else if (r.estado === 'nao-lida') m.naoLida++;
      else m.divergencias.push(nome + ': esperado vazio, veio ' + r.estado + ' ' + r.valor);
    } else if (r.estado === 'vazia') { m.falsoVazio++; m.divergencias.push(nome + ': esperado ' + esperado + ', veio VAZIA'); }
    else if (r.estado === 'nao-lida') m.naoLida++;
    else if (r.valor === esperado) { if (r.estado === 'lida') m.lidaCerta++; else m.incertaCerta++; }
    else { if (r.estado === 'lida') m.lidaErrada++; else m.incertaErrada++; m.divergencias.push(nome + ': esperado ' + esperado + ', veio ' + r.estado + ' ' + r.valor); }
  }
  saida.metricas = m;
  return saida;
}

(async () => {
  const amostras = await garantirAmostras();
  console.log('AMOSTRAS: ' + amostras.map((a) => a.nome).join(', '));
  const totais = { lidaCerta: 0, lidaErrada: 0, incertaCerta: 0, incertaErrada: 0, vaziaCerta: 0, falsoVazio: 0, naoLida: 0, comparados: 0 };
  for (const a of amostras) {
    const s = avaliar(a);
    console.log('');
    console.log('--- ' + s.nome + ' (' + s.res + ') detectada=' + s.detectada + ' nota=' + s.nota + ' escala=' + s.escala + ' ox=' + s.ox + ' oy=' + s.oy + ' moldura=' + (s.moldura ?? '-') + ' tempo=' + s.ms + 'ms');
    if (s.metricas) {
      const m = s.metricas;
      console.log('    comparados=' + m.comparados + ' lida certa=' + m.lidaCerta + ' LIDA ERRADA=' + m.lidaErrada + ' incerta certa=' + m.incertaCerta + ' incerta errada=' + m.incertaErrada + ' vazia certa=' + m.vaziaCerta + ' FALSO VAZIO=' + m.falsoVazio + ' nao lida=' + m.naoLida);
      for (const d of m.divergencias) console.log('    diverge: ' + d);
      for (const k of Object.keys(totais)) totais[k] += m[k] || 0;
    } else if (s.semEsperado) console.log('    (sem arquivo de esperados — so deteccao)');
  }
  console.log('');
  console.log('TOTAIS: ' + JSON.stringify(totais));
  const W = 1920, H = 1080;
  const fundo = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) { fundo[i * 4] = 30; fundo[i * 4 + 1] = 30; fundo[i * 4 + 2] = 30; fundo[i * 4 + 3] = 255; }
  for (let sIdx = 0; sIdx < 5; sIdx++) {
    const slot = motor.SLOTS[sIdx];
    for (let y = slot.cy; y < slot.cy + 52; y++) for (let x = slot.cx; x < slot.cx + 52; x++) {
      const i = (y * W + x) * 4; fundo[i] = 30; fundo[i + 1] = 5; fundo[i + 2] = 5; fundo[i + 3] = 255;
    }
  }
  const detN = motor.detectPanel(fundo, W, H);
  let vaziasN = 0, lidasN = 0;
  if (detN.detected) {
    const porNome = motor.readAllSlots(fundo, W, H, motor.slotTransform(detN));
    for (const r of Object.values(porNome)) { if (r.estado === 'vazia') vaziasN++; if (r.estado === 'lida') lidasN++; }
  }
  console.log('CONTROLE NEGATIVO B57: detectada=' + detN.detected + ' nota=' + Math.round(detN.score * 1000) / 1000 + ' vazias=' + vaziasN + ' lidas=' + lidasN);
  console.log('AMOSTRAS-FIM');
})().catch((e) => { console.error('ERRO:', e); process.exit(2); });
