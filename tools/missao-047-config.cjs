const fs = require('fs');
const p = 'C:\\Users\\wesll\\AppData\\Roaming\\atlas-do-exilado\\atlas-config.json';
const c = JSON.parse(fs.readFileSync(p, 'utf8'));
const saida = {
  chaves: Object.keys(c).sort(),
  versaoApp: c.versaoApp || null,
  liga: c.liga,
  fonte: c.fonte,
  tema: c.tema,
  atalhos: c.atalhos,
  equipamentos: (c.equipamentos || []).length,
  builds: (c.builds || []).length,
  alertas: (c.alertas || []).length,
  alertasDetalhe: c.alertas || [],
  sessaoZeradaEm: c.sessaoZeradaEm || 0,
  sessaoZeradaEmData: c.sessaoZeradaEm ? new Date(c.sessaoZeradaEm).toISOString() : null,
  apoioPresente: !!c.apoio,
  apoioChaves: c.apoio ? Object.keys(c.apoio) : [],
  modoJogo: c.modoJogo,
  densidade: c.densidade
};
console.log(JSON.stringify(saida, null, 1));
