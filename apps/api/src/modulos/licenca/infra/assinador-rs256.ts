// ============================================================================
// AssinadorDeToken com RSA (licença SPEC-07 §6.2; acordo D-14).
//
// RS256 usa um PAR de chaves: a privada assina, a pública só confere. Usamos o mesmo par do legado: um token
// criado aqui vale lá, e o contrário também. Nunca escreva a chave privada em log nem em mensagem de erro (S3).
// ============================================================================
import jwt from 'jsonwebtoken'
import type { AssinadorDeToken } from '../aplicacao/portas/assinador-de-token'
import type { ClaimsDaLicenca } from '../dominio/token'

export class AssinadorRs256 implements AssinadorDeToken {
  // "chavePrivadaBase64" null = as rotas estão desligadas: a API sobe sem a chave, e ninguém consegue assinar.
  constructor(chavePrivadaBase64: string | null, private readonly publicaPem: string) {
    this.privadaPem = chavePrivadaBase64 === null ? null : Buffer.from(chavePrivadaBase64, 'base64').toString('utf8') // base64 → texto PEM
    if (this.privadaPem !== null) this.conferirPar(this.privadaPem)
  }
  private readonly privadaPem: string | null

  assinar(claims: ClaimsDaLicenca, segundos: number): string {
    if (this.privadaPem === null) throw new Error('Sem LICENCA_PRIVATE_KEY: as rotas da licença estão desligadas.')
    // "expiresIn" em número são segundos. O jsonwebtoken acrescenta "iat" (criado em) e "exp" (vale até).
    return jwt.sign(claims, this.privadaPem, { algorithm: 'RS256', expiresIn: segundos })
  }

  chavePublicaPem(): string {
    return this.publicaPem
  }

  // As duas chaves são do mesmo par? Assina um texto de teste com uma e confere com a outra.
  // Se não forem, o erro derruba o boot: senão, todo token criado seria recusado por todo mundo.
  private conferirPar(privadaPem: string): void {
    try {
      jwt.verify(jwt.sign({ teste: true }, privadaPem, { algorithm: 'RS256' }), this.publicaPem, { algorithms: ['RS256'] })
    } catch {
      // O erro original fica de fora de propósito: ele poderia trazer pedaços da chave.
      throw new Error('LICENCA_PRIVATE_KEY não corresponde a LICENCA_PUBLIC_KEY.')
    }
  }
}
