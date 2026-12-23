// Testes da regra pura "esta chamada do ERP pode passar?" (licença SPEC-03 §10, casos 1 a 7).
import { describe, expect, it } from 'vitest'
import { motivoDeRecusaDoErp, type ExigenciasDaRota } from '../dominio/autorizacao-do-erp'
import { recusaDoErp } from '../dominio/erros'
import { umaLicenca } from './em-memoria/leitura-em-memoria'

const AGORA = new Date('2026-12-23T12:00:00Z') // a hora de todos os testes deste arquivo
const ONTEM = new Date('2026-12-22T12:00:00Z')
const AMANHA = new Date('2026-12-24T12:00:00Z')

// Uma rota sem nenhum carimbo; cada teste muda o que precisa.
const rota = (mudancas: Partial<ExigenciasDaRota> = {}): ExigenciasDaRota => ({ modulo: null, permiteCarencia: false, semSituacao: false, ...mudancas })
// Atalho: a resposta da regra para uma licença (com a máquina boa) numa rota.
const motivo = (direitos: ReturnType<typeof umaLicenca> | null, exigencias = rota()) => motivoDeRecusaDoErp({ direitos, hwidRevogado: false }, exigencias, AGORA)

describe('motivoDeRecusaDoErp', () => {
  it('1. máquina revogada vem antes de tudo, até de licença inexistente (D6)', () => {
    expect(motivoDeRecusaDoErp({ direitos: null, hwidRevogado: true }, rota(), AGORA)).toBe('LICENCA_HWID_REVOGADO')
    // Nem a rota que não confere a situação deixa a máquina revogada passar (P-09).
    expect(motivoDeRecusaDoErp({ direitos: umaLicenca(), hwidRevogado: true }, rota({ semSituacao: true }), AGORA)).toBe('LICENCA_HWID_REVOGADO')
  })

  it('2. licença inexistente → LICENCA_NAO_ENCONTRADA, mesmo na rota que não confere a situação', () => {
    expect(motivo(null)).toBe('LICENCA_NAO_ENCONTRADA')
    expect(motivo(null, rota({ semSituacao: true }))).toBe('LICENCA_NAO_ENCONTRADA')
  })

  it.each(['SUSPENSA', 'REVOGADA', 'BLOQUEADA', 'AGUARDANDO', 'VENCIDA'] as const)('3. status %s → LICENCA_<STATUS>', status => {
    expect(motivo(umaLicenca({ status }))).toBe(`LICENCA_${status}`)
    // Só a VENCIDA tem carência: nos outros status, nem a rota que permite carência deixa passar.
    if (status !== 'VENCIDA') expect(motivo(umaLicenca({ status, carenciaAte: AMANHA }), rota({ permiteCarencia: true }))).toBe(`LICENCA_${status}`)
  })

  it('4. carência só vale na rota que a permite, e só até a data dela', () => {
    // As duas formas de estar vencida: já marcada no banco, ou ainda ATIVA com a data no passado.
    for (const vencida of [umaLicenca({ status: 'VENCIDA', venceEm: ONTEM, carenciaAte: AMANHA }), umaLicenca({ venceEm: ONTEM, carenciaAte: AMANHA })]) {
      expect(motivo(vencida)).toBe('LICENCA_VENCIDA')
      expect(motivo(vencida, rota({ permiteCarencia: true }))).toBeNull()
      expect(motivo({ ...vencida, carenciaAte: ONTEM }, rota({ permiteCarencia: true }))).toBe('LICENCA_VENCIDA') // a carência já acabou
    }
  })

  it('5. ATIVA vencida ontem → LICENCA_VENCIDA; vencendo em 1 minuto, no instante exato ou sem data → passa', () => {
    expect(motivo(umaLicenca({ venceEm: ONTEM }))).toBe('LICENCA_VENCIDA')
    expect(motivo(umaLicenca({ venceEm: new Date(AGORA.getTime() + 60_000) }))).toBeNull()
    expect(motivo(umaLicenca({ venceEm: AGORA }))).toBeNull()
    expect(motivo(umaLicenca({ venceEm: null }))).toBeNull()
  })

  it('6. rota que exige NFE: sem o módulo → MODULO_FISCAL_NAO_CONTRATADO; com ele → passa', () => {
    expect(motivo(umaLicenca({ modulos: ['BACKUP'] }), rota({ modulo: 'NFE' }))).toBe('MODULO_FISCAL_NAO_CONTRATADO')
    expect(motivo(umaLicenca({ modulos: ['NFE'] }), rota({ modulo: 'NFE' }))).toBeNull()
  })

  it('6b. a carência perdoa o vencimento, não a falta do módulo', () => {
    const vencida = umaLicenca({ status: 'VENCIDA', carenciaAte: AMANHA, modulos: [] })
    expect(motivo(vencida, rota({ permiteCarencia: true, modulo: 'NFE' }))).toBe('MODULO_FISCAL_NAO_CONTRATADO')
  })

  it('7. rota que não exige módulo: licença sem NFE passa', () => {
    expect(motivo(umaLicenca({ modulos: [] }))).toBeNull()
  })

  it('P-09. rota que não confere a situação aceita suspensa, vencida e sem módulo', () => {
    expect(motivo(umaLicenca({ status: 'SUSPENSA', modulos: [] }), rota({ semSituacao: true }))).toBeNull()
    expect(motivo(umaLicenca({ venceEm: ONTEM }), rota({ semSituacao: true }))).toBeNull()
  })
})

describe('recusaDoErp: o texto e o status de cada motivo (SPEC-05 §6.6, P-12)', () => {
  it.each([
    ['LICENCA_HWID_REVOGADO', 'NAO_AUTENTICADO', 'Esta máquina não é mais o servidor desta licença.'],
    ['LICENCA_NAO_ENCONTRADA', 'NAO_ENCONTRADO', 'Licença não encontrada.'],
    ['MODULO_FISCAL_NAO_CONTRATADO', 'PROIBIDO', 'Sua licença não inclui o módulo NFE. Fale com o suporte para contratá-lo.'],
    ['LICENCA_VENCIDA', 'PROIBIDO', 'Licença vencida. Renove a assinatura para continuar.'],
    ['LICENCA_SUSPENSA', 'PROIBIDO', 'Licença suspensa. Acesso negado.'],
    ['LICENCA_REVOGADA', 'PROIBIDO', 'Licença revogada. Acesso negado.'],
    ['LICENCA_BLOQUEADA', 'PROIBIDO', 'Licença bloqueada. Acesso negado.'],
    ['LICENCA_AGUARDANDO', 'PROIBIDO', 'Licença aguardando. Acesso negado.'],
  ] as const)('%s → %s', (codigo, tipo, message) => {
    expect(recusaDoErp(codigo)).toMatchObject({ codigo, tipo, message })
  })
})
