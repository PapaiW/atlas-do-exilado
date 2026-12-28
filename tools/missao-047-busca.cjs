const fs = require('fs');
const alvos = [
  { arq: 'src/main.mjs', padroes: ['paginaInicio', 'Resumo do Atlas', 'Resumo da Sess', 'sessao', 'Sessao', 'alertas', 'Alertas', 'conversor', 'Conversor', 'historico', 'noticias', 'noticia', 'Novidades', 'NOVIDADES', 'paginaEquipamento', 'mostrarAba', 'feed'] },
  { arq: 'electron/main.cjs', padroes: ['noticias', 'rss', 'VERSAO', 'historico', 'feed'] },
  { arq: 'electron/preload.cjs', padroes: ['versao', 'noticias'] },
  { arq: 'src/styles.css', padroes: ['noticia', 'feed', 'resumo', 'sessao', 'alerta', 'conversor', 'historico'] },
];
for (const { arq, padroes } of alvos) {
  const linhas = fs.readFileSync(arq, 'utf8').split('\n');
  console.log('==== ' + arq + ' (' + linhas.length + ' linhas) ====');
  for (const p of padroes) {
    const achados = [];
    linhas.forEach((l, i) => { if (l.includes(p)) achados.push(i + 1); });
    console.log('-- "' + p + '": ' + (achados.length ? achados.join(', ') : '(nada)'));
  }
}
