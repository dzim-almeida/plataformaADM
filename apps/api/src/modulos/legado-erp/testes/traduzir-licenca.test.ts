// Testes da tradução da licença para o formato antigo (licença SPEC-08 §10, casos 1 a 4).
// Os textos aqui são os das gravações da SPEC-04; o teste de contrato confere os mesmos pela rota.
import { describe, expect, it } from 'vitest'
import { ErroDeNegocio } from '../../../plataforma/erros/erro-de-negocio'
import type { ResultadoDaValidacao } from '../../licenca'
import { erroDoConectarAntigo, erroDoHeartbeatAntigo, respostaDoDesconectarAntigo, respostaDoValidarAntigo } from '../licenca/traduzir-licenca'

// O erro do caso de uso com este código. A mensagem do /v2 não pode aparecer na rota antiga.
const erro = (codigo: string) => new ErroDeNegocio(codigo, 'texto do /v2', 'PROIBIDO', { limite: 3 })

describe('erroDoConectarAntigo', () => {
  it.each([
    ['LICENCA_NAO_ENCONTRADA', 404, { message: 'Licença não encontrada.' }],
    ['LICENCA_TRANSFERIDA', 400, { message: 'Licença transferida para outro computador.', codigo: 'LICENCA_TRANSFERIDA' }],
    ['LICENCA_VENCIDA', 402, { message: 'Sua licença está vencida. Renove a assinatura para ativar o sistema neste computador.', codigo: 'LICENCA_VENCIDA' }],
    ['LIMITE_DISPOSITIVOS', 400, { message: 'Limite de 3 dispositivo(s) simultâneo(s) atingido. Encerre outra sessão e tente novamente.' }],
    ['LICENCA_SUSPENSA', 400, { message: 'Licença suspensa. Acesso negado.' }],
    ['LICENCA_REVOGADA', 400, { message: 'Licença revogada. Acesso negado.' }],
    ['LICENCA_BLOQUEADA', 400, { message: 'Licença bloqueada. Acesso negado.' }],
    ['LICENCA_AGUARDANDO', 400, { message: 'Licença aguardando. Acesso negado.' }],
  ])('1. %s → %i', (codigo, status, corpo) => {
    expect(erroDoConectarAntigo(erro(codigo))).toEqual({ status, corpo })
  })
})

describe('erroDoHeartbeatAntigo', () => {
  it.each([
    ['LICENCA_NAO_ENCONTRADA', 404, { message: 'Licença não encontrada.' }],
    ['LICENCA_TRANSFERIDA', 400, { message: 'Licença transferida para outro computador.', codigo: 'LICENCA_TRANSFERIDA' }],
    ['HEARTBEAT_LICENCA_DIVERGENTE', 403, { message: 'O token não é desta licença.', codigo: 'HEARTBEAT_LICENCA_DIVERGENTE' }],
    ['SESSAO_INEXISTENTE', 404, { message: 'Sessão não encontrada. Conecte o caixa de novo.', codigo: 'SESSAO_INEXISTENTE' }],
    ['LIMITE_DISPOSITIVOS', 400, { message: 'Limite de 3 dispositivo(s) simultâneo(s) atingido. Conexão encerrada pelo servidor.', codigo: 'LIMITE_DISPOSITIVOS' }],
    ['LICENCA_VENCIDA', 400, { message: 'Licença vencida. Conexão encerrada pelo servidor.' }],
    ['LICENCA_SUSPENSA', 400, { message: 'Licença suspensa. Conexão encerrada pelo servidor.' }],
    ['LICENCA_REVOGADA', 400, { message: 'Licença revogada. Conexão encerrada pelo servidor.' }],
    ['LICENCA_BLOQUEADA', 400, { message: 'Licença bloqueada. Conexão encerrada pelo servidor.' }],
    ['LICENCA_AGUARDANDO', 400, { message: 'Licença aguardando. Conexão encerrada pelo servidor.' }],
  ])('2. %s → %i', (codigo, status, corpo) => {
    expect(erroDoHeartbeatAntigo(erro(codigo))).toEqual({ status, corpo })
  })
})

describe('respostaDoValidarAntigo', () => {
  const venceEm = new Date('2026-12-22T12:00:00Z')
  // Uma recusa do caso de uso, com este código e este status.
  const recusa = (codigo: string, status: string | null) =>
    respostaDoValidarAntigo({ valida: false, motivo: 'VENCIDA', codigo, status, licencaId: 'lic-1', isTrial: true, venceEm } as ResultadoDaValidacao)

  it('3. cada recusa vira "valida: false" só com os campos que o legado mandava', () => {
    expect(recusa('LICENCA_NAO_ENCONTRADA', null)).toEqual({ valida: false, motivo: 'Licença não encontrada.' })
    expect(recusa('LICENCA_TRANSFERIDA', 'TRANSFERIDA')).toEqual({ valida: false, motivo: 'Licença transferida para outro computador.', status: 'TRANSFERIDA', codigo: 'LICENCA_TRANSFERIDA' })
    expect(recusa('LICENCA_VENCIDA', 'VENCIDA')).toEqual({ valida: false, motivo: 'Licença vencida.', status: 'VENCIDA', dataVencimento: venceEm, licencaId: 'lic-1', isTrial: true })
    expect(recusa('LICENCA_BLOQUEADA', 'BLOQUEADA')).toEqual({ valida: false, motivo: 'Licença bloqueada. Contate o suporte.', status: 'BLOQUEADA' })
    expect(recusa('LICENCA_SUSPENSA', 'SUSPENSA')).toEqual({ valida: false, motivo: 'Licença suspensa. Contate o suporte.', status: 'SUSPENSA' })
    expect(recusa('LICENCA_REVOGADA', 'REVOGADA')).toEqual({ valida: false, motivo: 'Licença revogada.', status: 'REVOGADA' })
  })

  it('4. código sem tradução → lança um erro COMUM (vira 500), e não um erro de negócio', () => {
    for (const traduzir of [() => erroDoConectarAntigo(erro('NOVO')), () => erroDoHeartbeatAntigo(erro('NOVO')), () => recusa('NOVO', null)]) {
      expect(traduzir).toThrow('NOVO sem tradução')
      try { traduzir() } catch (e) { expect(e).not.toBeInstanceOf(ErroDeNegocio) }
    }
  })
})

it('desconectar: "Desconectado." ou, com a chave inexistente, "OK"', () => {
  expect(respostaDoDesconectarAntigo({ encontrada: true })).toEqual({ msg: 'Desconectado.' })
  expect(respostaDoDesconectarAntigo({ encontrada: false })).toEqual({ msg: 'OK' })
})
