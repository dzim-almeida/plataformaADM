// ============================================================================
// Porta: assinar o token da licença (licença SPEC-06 §3).
// O caso de uso decide O QUE vai no token e por quanto tempo; quem assina com a chave RSA é a infra (SPEC-07).
// ============================================================================
import type { ClaimsDaLicenca } from '../../dominio/token'

export interface AssinadorDeToken {
  // Devolve o token pronto. "segundos" = por quanto tempo ele vale.
  assinar(claims: ClaimsDaLicenca, segundos: number): string
  // A chave PÚBLICA, em texto PEM: com ela o ERP confere o token sem internet. (A privada nunca sai da infra.)
  chavePublicaPem(): string
}
