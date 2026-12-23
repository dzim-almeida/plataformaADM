// Testes da assinatura do token e do sorteio (licença SPEC-07 §10, casos 7 e 8). As chaves são geradas na hora.
import { generateKeyPairSync } from 'node:crypto'
import jwt from 'jsonwebtoken'
import { describe, expect, it } from 'vitest'
import { formatarChaveNova, tipoDaChave } from '../../dominio/chave-de-ativacao'
import type { ClaimsDaLicenca } from '../../dominio/token'
import { AssinadorRs256 } from '../../infra/assinador-rs256'
import { FonteDeBytesCripto } from '../../infra/fonte-de-bytes-cripto'

const novoPar = () => generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } })
const base64 = (texto: string) => Buffer.from(texto).toString('base64')
const par = novoPar()
const claims = { licencaId: 'lic-1', hwid: 'HWID-1', limite: 2 } as ClaimsDaLicenca

describe('AssinadorRs256', () => {
  it('7. o token confere com a chave pública, leva as claims e vale os segundos pedidos', () => {
    const assinador = new AssinadorRs256(base64(par.privateKey), par.publicKey)
    const conteudo = jwt.verify(assinador.assinar(claims, 90), par.publicKey, { algorithms: ['RS256'] }) as jwt.JwtPayload
    expect(conteudo).toMatchObject(claims)
    expect(conteudo.exp! - conteudo.iat!).toBe(90)
    expect(assinador.chavePublicaPem()).toBe(par.publicKey)
  })

  it('8. chaves de pares diferentes, ou um texto que não é chave → erro ao criar, sem mostrar a chave', () => {
    const mensagem = 'LICENCA_PRIVATE_KEY não corresponde a LICENCA_PUBLIC_KEY.'
    expect(() => new AssinadorRs256(base64(novoPar().privateKey), par.publicKey)).toThrow(new Error(mensagem))
    expect(() => new AssinadorRs256('isto-nao-e-chave', par.publicKey)).toThrow(new Error(mensagem))
  })

  it('8b. sem chave privada (rotas desligadas) → cria sem erro, mas não assina', () => {
    expect(() => new AssinadorRs256(null, par.publicKey).assinar(claims, 90)).toThrow('desligadas')
  })
})

describe('FonteDeBytesCripto', () => {
  it('sorteia 16 bytes diferentes a cada vez, que viram uma chave nova', () => {
    const fonte = new FonteDeBytesCripto()
    const [uma, outra] = [formatarChaveNova(fonte.sortear(16)), formatarChaveNova(fonte.sortear(16))]
    expect([tipoDaChave(uma), tipoDaChave(outra)]).toEqual(['NOVA', 'NOVA'])
    expect(uma).not.toBe(outra)
  })
})
