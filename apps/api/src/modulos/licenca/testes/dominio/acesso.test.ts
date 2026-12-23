// Testes da regra "este computador pode conectar, validar ou bater heartbeat?" (licença SPEC-05 §10, casos 1 a 8).
// Regra pura: os fatos entram por parâmetro, então não há banco nem relógio de verdade.
import { describe, expect, it } from 'vitest'
import { decidirConexao, decidirHeartbeat, decidirValidacao } from '../../dominio/acesso'
import type { DireitosDaLicenca, StatusDaLicenca } from '../../dominio/direitos-da-licenca'
import { umaLicenca } from '../em-memoria/leitura-em-memoria'

const AGORA = new Date('2026-12-23T12:00:00Z') //  a hora "de agora" em todos os testes
const ONTEM = new Date('2026-12-22T12:00:00Z')
const AMANHA = new Date('2026-12-24T12:00:00Z')
// Monta os fatos: uma licença ATIVA e no prazo, com o que o teste quiser mudar, e se a máquina foi revogada.
const fatos = (mudancas: Partial<DireitosDaLicenca> = {}, hwidRevogado = false) => ({ direitos: umaLicenca(mudancas), hwidRevogado })

describe('decidirConexao', () => {
  it('1. máquina revogada numa licença vencida → TRANSFERIDA (vem antes do vencimento)', () => {
    expect(decidirConexao(fatos({ status: 'VENCIDA' }, true), AGORA)).toEqual({ tipo: 'RECUSA', motivo: 'TRANSFERIDA', marcarComoVencida: false })
  })

  it('2. VENCIDA com carência → libera; sem carência (ou com ela já no fim) → VENCIDA, sem marcar de novo', () => {
    expect(decidirConexao(fatos({ status: 'VENCIDA', venceEm: ONTEM, carenciaAte: AMANHA }), AGORA)).toEqual({ tipo: 'LIBERA', emCarencia: true })
    const recusa = { tipo: 'RECUSA', motivo: 'VENCIDA', marcarComoVencida: false } // já está VENCIDA no banco
    expect(decidirConexao(fatos({ status: 'VENCIDA', venceEm: ONTEM }), AGORA)).toEqual(recusa)
    expect(decidirConexao(fatos({ status: 'VENCIDA', venceEm: ONTEM, carenciaAte: ONTEM }), AGORA)).toEqual(recusa)
  })

  it('3. ATIVA com a data de ontem → VENCIDA, e pede para marcar no banco', () => {
    expect(decidirConexao(fatos({ venceEm: ONTEM }), AGORA)).toEqual({ tipo: 'RECUSA', motivo: 'VENCIDA', marcarComoVencida: true })
  })

  it('3b. ATIVA com a data de ontem, mas em carência → libera', () => {
    expect(decidirConexao(fatos({ venceEm: ONTEM, carenciaAte: AMANHA }), AGORA)).toEqual({ tipo: 'LIBERA', emCarencia: true })
  })

  // Um teste para cada status que não conecta. A carência não ajuda nenhum deles: ela só perdoa o vencimento.
  it.each(['SUSPENSA', 'REVOGADA', 'BLOQUEADA', 'AGUARDANDO'] as StatusDaLicenca[])('4. %s → STATUS_ do próprio status, com ou sem carência', status => {
    const recusa = { tipo: 'RECUSA', motivo: `STATUS_${status}`, marcarComoVencida: false }
    expect(decidirConexao(fatos({ status }), AGORA)).toEqual(recusa)
    expect(decidirConexao(fatos({ status, carenciaAte: AMANHA }), AGORA)).toEqual(recusa)
  })

  it('licença comum e licença sem data de vencimento → liberam, fora da carência', () => {
    expect(decidirConexao(fatos({ venceEm: AMANHA }), AGORA)).toEqual({ tipo: 'LIBERA', emCarencia: false })
    expect(decidirConexao(fatos({ venceEm: null }), AGORA)).toEqual({ tipo: 'LIBERA', emCarencia: false })
  })
})

describe('decidirValidacao', () => {
  it('5. AGUARDANDO → libera e pede para ativar agora', () => {
    expect(decidirValidacao(fatos({ status: 'AGUARDANDO' }), AGORA)).toEqual({ tipo: 'LIBERA', emCarencia: false, marcarComoVencida: false, ativarAgora: true })
  })

  it('5b. ATIVA e no prazo → libera, sem marca nenhuma', () => {
    expect(decidirValidacao(fatos({ venceEm: AMANHA }), AGORA)).toEqual({ tipo: 'LIBERA', emCarencia: false, marcarComoVencida: false, ativarAgora: false })
  })

  it('6. ATIVA vencida sem carência → VENCIDA, pede para marcar, e diz a licença e se é teste', () => {
    expect(decidirValidacao(fatos({ licencaId: 'lic-9', isTrial: true, venceEm: ONTEM }), AGORA))
      .toEqual({ tipo: 'RECUSA', motivo: 'VENCIDA', marcarComoVencida: true, licencaId: 'lic-9', isTrial: true })
  })

  it('6b. já VENCIDA sem carência → VENCIDA, sem marcar de novo', () => {
    expect(decidirValidacao(fatos({ status: 'VENCIDA', venceEm: ONTEM }), AGORA)).toMatchObject({ motivo: 'VENCIDA', marcarComoVencida: false })
  })

  it('6c. ATIVA vencida em carência → libera, mas pede para marcar VENCIDA no banco (gravação V8)', () => {
    expect(decidirValidacao(fatos({ venceEm: ONTEM, carenciaAte: AMANHA }), AGORA))
      .toEqual({ tipo: 'LIBERA', emCarencia: true, marcarComoVencida: true, ativarAgora: false })
  })

  it.each(['BLOQUEADA', 'SUSPENSA', 'REVOGADA'] as StatusDaLicenca[])('7. %s → STATUS_ do status, sem olhar o vencimento', status => {
    expect(decidirValidacao(fatos({ status, venceEm: ONTEM }), AGORA)).toMatchObject({ tipo: 'RECUSA', motivo: `STATUS_${status}`, marcarComoVencida: false })
  })

  it('7b. máquina revogada vem antes de tudo', () => {
    expect(decidirValidacao(fatos({ status: 'BLOQUEADA' }, true), AGORA)).toMatchObject({ motivo: 'TRANSFERIDA' })
  })
})

describe('decidirHeartbeat', () => {
  it('8. SUSPENSA com máquina revogada → STATUS_SUSPENSA (no heartbeat o status vem antes)', () => {
    expect(decidirHeartbeat(fatos({ status: 'SUSPENSA' }, true), AGORA)).toEqual({ tipo: 'RECUSA', motivo: 'STATUS_SUSPENSA' })
  })

  it('8b. ATIVA com máquina revogada → TRANSFERIDA', () => {
    expect(decidirHeartbeat(fatos({}, true), AGORA)).toEqual({ tipo: 'RECUSA', motivo: 'TRANSFERIDA' })
  })

  it('8c. VENCIDA: passa em carência e é recusada fora dela', () => {
    expect(decidirHeartbeat(fatos({ status: 'VENCIDA', carenciaAte: AMANHA }), AGORA)).toEqual({ tipo: 'LIBERA' })
    expect(decidirHeartbeat(fatos({ status: 'VENCIDA' }), AGORA)).toEqual({ tipo: 'RECUSA', motivo: 'STATUS_VENCIDA' })
  })

  it('8d. ATIVA com a data vencida → passa: o heartbeat só olha o status, como o legado', () => {
    expect(decidirHeartbeat(fatos({ venceEm: ONTEM }), AGORA)).toEqual({ tipo: 'LIBERA' })
  })
})
