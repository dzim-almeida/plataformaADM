// ============================================================================
// A chave de ativação da licença (licença SPEC-05 §6.4; achado S1 do plano; acordo D-10).
//
// A chave antiga tem só 8 hexadecimais (32 bits): dá para adivinhar tentando. A nova tem 32 (128 bits), o que
// torna isso impossível na prática. As antigas continuam valendo para sempre: ninguém precisa trocar a sua.
// ============================================================================

// Transforma 16 bytes sorteados em uma chave nova. "bytes" vem de fora: o domínio não sorteia nada sozinho.
export function formatarChaveNova(bytes: Uint8Array): string {
  // Menos de 16 bytes = menos de 128 bits: recusamos para nunca gerar chave fraca por engano.
  if (bytes.length !== 16) throw new Error('A chave precisa de exatamente 16 bytes (128 bits).')
  // Cada byte vira dois caracteres hexadecimais (00 a FF); padStart garante o zero à esquerda.
  const hexa = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
  // Mesmo prefixo e mesmo alfabeto (maiúsculo) da chave de hoje, só que 4 vezes mais longa.
  return `START-${hexa.toUpperCase()}`
}

// Que tipo de chave é esta? Serve SÓ para contar quantas lojas ainda usam a antiga.
// Nunca use para recusar: uma chave de cortesia antiga pode ter outro formato e existir no banco.
export function tipoDaChave(texto: string): 'NOVA' | 'ANTIGA' | 'INVALIDA' {
  // Nas expressões: "^" e "$" = o texto inteiro; [0-9A-F]{32} = 32 hexadecimais maiúsculos.
  if (/^START-[0-9A-F]{32}$/.test(texto)) return 'NOVA'
  if (/^START-[0-9A-F]{8}$/.test(texto)) return 'ANTIGA'
  return 'INVALIDA'
}
