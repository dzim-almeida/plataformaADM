// Testes do mapper de respostas 2xx da NotaBig: parte do /eu e conversão de nomes (fiscal FIS-01 §10.6).
import { describe, it, expect } from 'vitest'
import { ErroDoProvedor } from '../dominio/erros'
import { chavesEmCamelCase, lerIdentidadeDoToken } from '../infra/notabig/mapper-resposta'

const ID = '11111111-2222-4333-8444-555555555555'
// Um corpo do GET /eu como a NotaBig manda (nomes dela, em snake_case), com dados fictícios.
const corpoDoEu = {
  id: 7,
  nome: 'plataforma-exemplo',
  permissoes: ['nfe:emitir', 'certificados:gerir'],
  token_vence_em: '2027-03-11T12:00:00+00:00',
  campo_novo_da_notabig: 'qualquer coisa',
}

describe('lerIdentidadeDoToken', () => {
  it('1. corpo completo → IdentidadeDoToken nos nossos nomes; campo extra da NotaBig descartado', () => {
    expect(lerIdentidadeDoToken(200, corpoDoEu, ID)).toEqual({
      id: 7, nome: 'plataforma-exemplo', permissoes: ['nfe:emitir', 'certificados:gerir'], tokenVenceEm: '2027-03-11T12:00:00+00:00',
    })
  })

  it.each([
    ['sem permissoes', { ...corpoDoEu, permissoes: undefined }],
    ['permissoes que não é lista', { ...corpoDoEu, permissoes: 'nfe:emitir' }],
    ['token_vence_em sem fuso', { ...corpoDoEu, token_vence_em: '2027-03-11T12:00:00' }],
    ['corpo que não é objeto', 'ok'],
  ])('2. %s → INCERTO (resposta inesperada) com o status', (_caso, corpo) => {
    let erro: unknown
    try { lerIdentidadeDoToken(200, corpo, ID) } catch (e) { erro = e }
    expect(erro).toBeInstanceOf(ErroDoProvedor)
    expect((erro as ErroDoProvedor).desfecho).toBe('INCERTO')
    expect((erro as ErroDoProvedor).statusHttp).toBe(200)
  })
})

describe('chavesEmCamelCase', () => {
  it('3. troca as chaves snake_case por camelCase, recursivamente, sem mexer nos valores', () => {
    expect(chavesEmCamelCase({ valor_total: 1, itens: [{ codigo_produto: 'a_b' }], ja_camel: { aB_c: null } }))
      .toEqual({ valorTotal: 1, itens: [{ codigoProduto: 'a_b' }], jaCamel: { aBC: null } })
    expect(chavesEmCamelCase('texto_com_sublinhado')).toBe('texto_com_sublinhado')
    expect(chavesEmCamelCase([1, 'x_y'])).toEqual([1, 'x_y'])
  })
})
