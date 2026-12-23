// Testes do caso de uso "validar" (licença SPEC-06 §10, casos 12 a 15). O validar nunca lança por regra: ele responde.
import { describe, expect, it } from 'vitest'
import { ValidarLicenca } from '../../aplicacao/validar-licenca'
import { AssinadorFalso, lerTokenFalso } from '../em-memoria/assinador-falso'
import { RelogioDeTeste } from '../em-memoria/leitura-em-memoria'
import { LicencasDoErpEmMemoria, umaLicencaDoErp, type LicencaGuardada } from '../em-memoria/licencas-do-erp-em-memoria'

const AGORA = new Date('2026-12-23T12:00:00Z')
const emDias = (n: number) => new Date(AGORA.getTime() + n * 86_400_000)

// Monta o caso de uso com uma licença, valida, e devolve a resposta e o "banco" para conferir.
async function validar(mudancas: Partial<LicencaGuardada> = {}, opcoes: { hwid?: string | null; revogada?: boolean; chave?: string } = {}) {
  const licencas = new LicencasDoErpEmMemoria([umaLicencaDoErp(mudancas)])
  if (opcoes.revogada) licencas.revogadas.push({ licencaId: 'lic-1', hwid: 'HWID-1' })
  const casoDeUso = new ValidarLicenca(licencas, new AssinadorFalso(), new RelogioDeTeste(AGORA), licencas)
  const resposta = await casoDeUso.executar({ chave: opcoes.chave ?? 'CHAVE-1', hwid: opcoes.hwid === undefined ? 'HWID-1' : opcoes.hwid })
  expect(licencas.transacoes).toBe(1) // uma transação só, em todos os casos
  return { resposta, licencas }
}

describe('ValidarLicenca', () => {
  it('12. ativa → válida, com token e a sincronização marcada; não ocupa vaga', async () => {
    const { resposta, licencas } = await validar({ venceEm: emDias(30), isTrial: true })
    expect(resposta).toMatchObject({ valida: true, licencaId: 'lic-1', status: 'ATIVA', isTrial: true, venceEm: emDias(30), limite: 2 })
    if (resposta.valida) expect(lerTokenFalso(resposta.token).hwid).toBe('HWID-1') // o "if" só ajuda o TypeScript a saber que há token
    expect(licencas.licenca().ultimaSincronizacao).toEqual(AGORA)
    expect(licencas.maquinas()).toEqual([])
  })

  it('13. AGUARDANDO → válida, e vira ATIVA com a data de ativação', async () => {
    const { resposta, licencas } = await validar({ status: 'AGUARDANDO' })
    expect(resposta).toMatchObject({ valida: true, status: 'ATIVA' })
    expect(licencas.licenca()).toMatchObject({ status: 'ATIVA', dataAtivacao: AGORA })
  })

  it('14. vencida sem carência → inválida, com o que a tela de renovação precisa, e marca VENCIDA', async () => {
    const { resposta, licencas } = await validar({ venceEm: emDias(-1), isTrial: true })
    expect(resposta).toEqual({ valida: false, motivo: 'VENCIDA', codigo: 'LICENCA_VENCIDA', status: 'VENCIDA', licencaId: 'lic-1', isTrial: true, venceEm: emDias(-1) })
    expect(licencas.licenca().status).toBe('VENCIDA')
    expect(licencas.licenca().ultimaSincronizacao).toBeUndefined() // recusada não conta como sincronizada
  })

  it('14b. ATIVA vencida em carência → válida, responde o status ANTIGO e marca VENCIDA (gravação V8)', async () => {
    const { resposta, licencas } = await validar({ venceEm: emDias(-1), carenciaAte: emDias(2) })
    expect(resposta).toMatchObject({ valida: true, status: 'ATIVA' })
    expect(licencas.licenca().status).toBe('VENCIDA')
  })

  it('15. máquina revogada → inválida, LICENCA_TRANSFERIDA e status TRANSFERIDA', async () => {
    const { resposta } = await validar({}, { revogada: true })
    expect(resposta).toMatchObject({ valida: false, motivo: 'TRANSFERIDA', codigo: 'LICENCA_TRANSFERIDA', status: 'TRANSFERIDA' })
  })

  it('15b. suspensa e chave inexistente → inválidas, cada uma com o seu código', async () => {
    expect((await validar({ status: 'SUSPENSA' })).resposta).toMatchObject({ valida: false, motivo: 'STATUS_SUSPENSA', codigo: 'LICENCA_SUSPENSA', status: 'SUSPENSA' })
    expect((await validar({}, { chave: 'OUTRA' })).resposta)
      .toMatchObject({ valida: false, motivo: 'NAO_ENCONTRADA', codigo: 'LICENCA_NAO_ENCONTRADA', status: null, licencaId: null })
  })
})
