// ============================================================================
// Os hashes sha256 que a aplicação do fiscal calcula.
//
// Ficam na aplicação (e não no domínio) porque usam o "crypto" do Node, que a regra
// de fronteira do domínio não permite importar. Antes eram dois arquivos pequenos,
// um em eventos/ e outro em erp/; o assunto é o mesmo, então moram juntos.
// ============================================================================
import { createHash } from 'node:crypto' // módulo do próprio Node: calcula o sha256

// ----------------------------------------------------------------------------
// Parte 1. Hash do texto de um evento (antes em eventos/hash-do-texto.ts).
// ----------------------------------------------------------------------------
// Hash do texto de um evento (fiscal FIS-05 §5.1 e D-3).
//
// A justificativa do cancelamento e a correção da carta são texto livre e podem
// trazer dados de pessoas: o banco guarda SÓ o sha256 delas, para reconhecer
// "o mesmo pedido de novo" sem guardar o texto. Fica na aplicação (e não no
// domínio) porque usa o "crypto" do Node, que a regra de fronteira do domínio
// não permite importar (conferido com o dependency-cruiser).
// sha256 do texto sem os espaços das pontas, em hexadecimal minúsculo (64 letras).
export function hashDoTexto(texto: string): string {
  return createHash('sha256').update(texto.trim(), 'utf8').digest('hex')
}

// ----------------------------------------------------------------------------
// Parte 2. Hash da assinatura da nota do ERP (antes em erp/hash-da-assinatura.ts).
// ----------------------------------------------------------------------------
// sha256 do texto da assinatura (fiscal FIS-13 §6.4). Fora do domínio porque usa node:crypto.
export const hashDaAssinatura = (texto: string): string => createHash('sha256').update(texto).digest('hex')
