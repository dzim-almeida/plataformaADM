// Assinador de mentira (licença SPEC-06): o "token" é só o texto "token:" com as claims em JSON.
// Assim o teste lê o que foi para dentro do token sem precisar de chave RSA.
import type { AssinadorDeToken } from '../../aplicacao/portas/assinador-de-token'
import type { ClaimsDaLicenca } from '../../dominio/token'

export class AssinadorFalso implements AssinadorDeToken {
  segundos = 0 // a validade pedida na última assinatura
  assinar(claims: ClaimsDaLicenca, segundos: number) {
    this.segundos = segundos
    return `token:${JSON.stringify(claims)}`
  }
  chavePublicaPem() { return 'CHAVE PUBLICA DE TESTE' }
}

// O caminho de volta: do token falso para as claims.
export const lerTokenFalso = (token: string) => JSON.parse(token.replace('token:', '')) as ClaimsDaLicenca
