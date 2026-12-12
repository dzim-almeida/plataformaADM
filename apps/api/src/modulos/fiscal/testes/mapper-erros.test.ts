// Testes da parte comum do mapper de erros da NotaBig (fiscal FIS-01 §10.5 e §6.5).
import { describe, it, expect } from 'vitest'
import { erroDaNotabig } from '../infra/notabig/mapper-erros'

const ID = '11111111-2222-4333-8444-555555555555'

describe('erroDaNotabig (parte comum)', () => {
  it.each([
    [401, 'CREDENCIAL_RECUSADA'],
    [403, 'CREDENCIAL_RECUSADA'],
    [404, 'NAO_ENCONTRADO'],
    [409, 'EM_ANDAMENTO'],
    [422, 'RECUSADO_ANTES_DA_SEFAZ'],
    [429, 'LIMITE_EXCEDIDO'],
    [400, 'INCERTO'],
    [413, 'INCERTO'],
  ])('1. status %i → desfecho %s, com a mensagem da NotaBig e o status guardado', (status, desfecho) => {
    const erro = erroDaNotabig({ status, corpo: { message: 'texto da NotaBig' }, segundosParaEsperar: null }, ID)
    expect(erro.desfecho).toBe(desfecho)
    expect(erro.message).toBe('texto da NotaBig')
    expect(erro.statusHttp).toBe(status)
    expect(erro.idDaRequisicao).toBe(ID)
  })

  it('429 leva os segundos de espera do Retry-After', () => {
    expect(erroDaNotabig({ status: 429, corpo: {}, segundosParaEsperar: 17 }, ID).segundosParaEsperar).toBe(17)
  })

  it.each([[{}], ['texto solto'], [null], [{ message: 42 }]])('2. corpo %j → "sem mensagem" e nenhum campo recusado', corpo => {
    const erro = erroDaNotabig({ status: 404, corpo, segundosParaEsperar: null }, ID)
    expect(erro.message).toBe('sem mensagem')
    expect(erro.camposRecusados).toEqual([])
  })

  it('3. errors da NotaBig → um campo recusado por mensagem, na ordem recebida', () => {
    const corpo = { message: 'dados inválidos', errors: { cnpj: ['a', 'b'], senha: ['c'] } }
    expect(erroDaNotabig({ status: 422, corpo, segundosParaEsperar: null }, ID).camposRecusados).toEqual([
      { campo: 'cnpj', mensagem: 'a' },
      { campo: 'cnpj', mensagem: 'b' },
      { campo: 'senha', mensagem: 'c' },
    ])
  })

  it('4. chave desconhecida no corpo (ex.: "pedido") não aparece em lugar nenhum do erro', () => {
    const corpo = { message: 'x', pedido: { certificado: 'BASE64-SECRETO' } }
    const erro = erroDaNotabig({ status: 422, corpo, segundosParaEsperar: null }, ID)
    expect(JSON.stringify({ ...erro, mensagem: erro.message })).not.toContain('BASE64-SECRETO')
    expect(erro.extras).toEqual({})
  })
})
