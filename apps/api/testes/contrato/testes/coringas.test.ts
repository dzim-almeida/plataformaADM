// Testes dos coringas (PLAT-07 §10.1).
import { describe, it, expect } from 'vitest'
import { generateKeyPairSync } from 'node:crypto' // cria um par de chaves na hora (para a "outra chave" do caso 3)
import jwt from 'jsonwebtoken' // assina os tokens de exemplo
import { chavesDeTeste } from '../chaves-de-teste' // o par de chaves que o legado de teste usa
import { compararComGravacao } from '../comparar'
import { aplicarCoringasAutomaticos, casaComCoringa } from '../coringas'

describe('coringas', () => {
  it('1. <uuid> casa com um UUID e não com texto qualquer', () => {
    expect(casaComCoringa('<uuid>', '3f2504e0-4f89-41d3-9a0c-0305e82c3301')).toBe(true)
    expect(casaComCoringa('<uuid>', 'abc')).toBe(false)
  })

  it('2. coringas no meio de um texto', () => {
    const gravado = 'clientes/<uuid>/<uuid>/ciclos/<ciclo-corrente>/full.zip'
    const real = 'clientes/3f2504e0-4f89-41d3-9a0c-0305e82c3301/8c1e2d3a-1b2c-4d5e-8f90-112233445566/ciclos/2026-11-30/full.zip'
    expect(casaComCoringa(gravado, real)).toBe(true)
    expect(casaComCoringa(gravado, real, { '<ciclo-corrente>': '2026-11-30' })).toBe(true)
    expect(casaComCoringa(gravado, real, { '<ciclo-corrente>': '2026-12-07' })).toBe(false)
    expect(casaComCoringa(gravado, real.replace('full.zip', 'frag-001.zip'))).toBe(false)
  })

  it('3. ao gravar, UUID, data ISO e URL viram coringas automaticamente', () => {
    const corpo = {
      id: '3f2504e0-4f89-41d3-9a0c-0305e82c3301',
      chave: 'clientes/3f2504e0-4f89-41d3-9a0c-0305e82c3301/full.zip',
      expiraEm: '2026-12-01T10:00:00.000Z',
      url: 'https://r2.example.com/x?assinatura=1',
      lista: [{ quando: '2026-12-01T10:00:00Z' }],
      total: 3,
    }
    expect(aplicarCoringasAutomaticos(corpo)).toEqual({
      id: '<uuid>',
      chave: 'clientes/<uuid>/full.zip',
      expiraEm: '<data-iso>',
      url: '<url-assinada>',
      lista: [{ quando: '<data-iso>' }],
      total: 3,
    })
  })
})

// ============================================================================
// O coringa <jwt-licenca> (licença SPEC-04 §10, casos 1 a 4).
//
// O token da licença muda a cada chamada (a hora entra na assinatura), então não dá para comparar o
// texto. O que importa é: a chave de teste assinou, e o CONTEÚDO (as "claims") bate com o gravado.
// ============================================================================
describe('coringa <jwt-licenca>', () => {
  // O conteúdo de um token de exemplo, parecido com o que o legado assina.
  const claims = { licencaId: '3f2504e0-4f89-41d3-9a0c-0305e82c3301', hwid: 'HWID-1', limite: 2, ultimaSincronizacao: '2026-12-23T10:00:00.000Z' }
  // Assina o conteúdo com a chave privada recebida (por padrão, a de teste), válido por 1 hora.
  const assinar = (conteudo: object, chave = chavesDeTeste.privateKey) => jwt.sign(conteudo, chave, { algorithm: 'RS256', expiresIn: '1h' })
  // A resposta gravada: o que o gravador escreve quando encontra um token.
  const gravada = { status: 201, corpo: aplicarCoringasAutomaticos({ msg: 'ok', token: assinar(claims) }) }
  // Atalho: compara uma resposta que traz este token com a gravação acima.
  const comparar = (token: unknown) => compararComGravacao({ status: 201, corpo: { msg: 'ok', token } }, gravada)

  it('ao gravar, o token vira as claims, com os coringas dentro delas (o token nunca vai para o arquivo)', () => {
    expect(gravada.corpo).toEqual({
      msg: 'ok',
      token: { '<jwt-licenca>': { licencaId: '<uuid>', hwid: 'HWID-1', limite: 2, ultimaSincronizacao: '<data-iso>', iat: '<numero>', exp: '<numero>' } },
    })
  })

  it('1. token válido com as mesmas claims → sem diferença', () => {
    // Outra hora de sincronização: é outro texto de token, mas o formato é o mesmo.
    expect(comparar(assinar({ ...claims, ultimaSincronizacao: '2026-12-24T11:00:00.000Z' }))).toEqual([])
  })

  it('2. token válido com outro limite → a diferença aponta o "limite"', () => {
    expect(comparar(assinar({ ...claims, limite: 5 }))).toEqual([{ caminho: 'corpo.token.limite', esperado: 2, recebido: 5 }])
  })

  it('3. token assinado por outra chave → diferença de assinatura', () => {
    // Um par de chaves que não é o do teste: o conteúdo é igual, mas a assinatura não confere.
    const outra = generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } })
    const diferencas = comparar(assinar(claims, outra.privateKey))
    expect(diferencas).toHaveLength(1)
    expect(diferencas[0]!.caminho).toBe('corpo.token (assinatura)')
  })

  it('4. texto que não é token (ou campo que não é texto) → diferença', () => {
    expect(comparar('nao-sou-um-token')).toHaveLength(1)
    expect(comparar(null)).toHaveLength(1)
  })
})
