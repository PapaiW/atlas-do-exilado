// Pix copia e cola (BR Code / EMV) — padrao publico do Banco Central
// do Brasil para QR estatico: monta o payload a partir da chave, do
// nome do recebedor e da cidade, com CRC16-CCITT (0xFFFF) no fim.

function tlv(id, valor) {
  return id + String(valor.length).padStart(2, '0') + valor;
}

export function crc16Ccitt(texto) {
  let crc = 0xFFFF;
  for (let i = 0; i < texto.length; i++) {
    crc ^= (texto.charCodeAt(i) & 0xFF) << 8;
    for (let j = 0; j < 8; j++) {
      crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) : (crc << 1);
      crc &= 0xFFFF;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

// Nome e cidade no padrao Pix: maiusculas, sem acento, ate o limite.
export function normalizarTextoPix(texto, max) {
  return String(texto || '')
    .normalize('NFD').replace(new RegExp('[\u0300-\u036f]', 'g'), '')
    .replace(/[^A-Za-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim().toUpperCase().slice(0, max);
}

export function montarPayloadPix({ chave, nome, cidade, valor } = {}) {
  const chaveLimpa = String(chave || '').trim();
  if (!chaveLimpa) return null;
  const nomeOk = normalizarTextoPix(nome, 25) || 'RECEBEDOR';
  const cidadeOk = normalizarTextoPix(cidade, 15) || 'BRASIL';
  const conta = tlv('00', 'br.gov.bcb.pix') + tlv('01', chaveLimpa);
  let p = tlv('00', '01') + tlv('26', conta) + tlv('52', '0000') + tlv('53', '986');
  if (valor != null && isFinite(Number(valor)) && Number(valor) > 0) {
    p += tlv('54', Number(valor).toFixed(2));
  }
  p += tlv('58', 'BR') + tlv('59', nomeOk) + tlv('60', cidadeOk);
  p += tlv('62', tlv('05', '***'));
  p += '6304';
  return p + crc16Ccitt(p);
}
