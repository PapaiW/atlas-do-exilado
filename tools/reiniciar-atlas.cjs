// Reinicia o Atlas do Exilado de forma limpa (0.3.2): mata SO os
// processos electron do projeto Atlas e sobe uma instancia nova.
// Saida: tools\logs\restart-032.log
// Rodar com: node tools\reiniciar-atlas.cjs
const { execFileSync, spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const PROJ = path.join(__dirname, '..');
const LOG = path.join(__dirname, 'logs', 'restart-032.log');
const linhas = [];
function log(s) { linhas.push(s); console.log(s); }
function esperar(ms) { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); }
function listarAtlas() {
  const ps = "Get-CimInstance Win32_Process -Filter \"Name='electron.exe'\" | Where-Object { $_.ExecutablePath -like 'D:\\DEV\\Projects\\atlas-do-exilado*' } | ForEach-Object { $_.ProcessId }";
  const out = execFileSync('powershell', ['-NoProfile', '-Command', ps], { encoding: 'utf8' });
  return out.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
}

log('=== reinicio ' + new Date().toISOString() + ' ===');
try {
  const antes = listarAtlas();
  log('processos do Atlas antes: ' + (antes.length ? antes.join(', ') : 'nenhum'));
  const psKill = "Get-CimInstance Win32_Process -Filter \"Name='electron.exe'\" | Where-Object { $_.ExecutablePath -like 'D:\\DEV\\Projects\\atlas-do-exilado*' } | ForEach-Object { Write-Output ('matando pid ' + $_.ProcessId); Stop-Process -Id $_.ProcessId -Force }";
  const out = execFileSync('powershell', ['-NoProfile', '-Command', psKill], { encoding: 'utf8' });
  if (out.trim()) log(out.trim());
} catch (e) { log('aviso ao encerrar processos: ' + e.message); }
esperar(2000);
const exe = path.join(PROJ, 'node_modules', 'electron', 'dist', 'electron.exe');
const filho = spawn(exe, [PROJ], { cwd: PROJ, detached: true, stdio: 'ignore' });
filho.unref();
log('Atlas iniciado via spawn; pid retornado: ' + filho.pid);
esperar(4000);
try {
  const depois = listarAtlas();
  log('processos do Atlas depois: ' + depois.length + ' (pids: ' + depois.join(', ') + ')');
} catch (e) { log('aviso ao listar depois: ' + e.message); }
fs.mkdirSync(path.dirname(LOG), { recursive: true });
fs.writeFileSync(LOG, linhas.join('\n'), 'utf8');
console.log('log gravado em ' + LOG);
