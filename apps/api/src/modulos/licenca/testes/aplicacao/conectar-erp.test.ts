// Testes do caso de uso "conectar" (licença SPEC-06 §10, casos 1 a 11). Sem banco e sem RSA.
import { beforeEach, describe, expect, it } from 'vitest'
import { ConectarErp } from '../../aplicacao/conectar-erp'
import { AssinadorFalso, lerTokenFalso } from '../em-memoria/assinador-falso'
import { RelogioDeTeste } from '../em-memoria/leitura-em-memoria'
import { LicencasDoErpEmMemoria, umaLicencaDoErp } from '../em-memoria/licencas-do-erp-em-memoria'

const AGORA = new Date('2026-12-23T12:00:00Z')
const minutosAtras = (n: number) => new Date(AGORA.getTime() - n * 60_000)
const emDias = (n: number) => new Date(AGORA.getTime() + n * 86_400_000)

let licencas: LicencasDoErpEmMemoria
let assinador: AssinadorFalso
let conectar: ConectarErp
// Troca as licenças do "banco" e monta o caso de uso.
function montar(...guardadas: ReturnType<typeof umaLicencaDoErp>[]) {
  licencas = new LicencasDoErpEmMemoria(guardadas)
  assinador = new AssinadorFalso()
  conectar = new ConectarErp(licencas, assinador, new RelogioDeTeste(AGORA), licencas) // o "banco" falso também é a unidade de trabalho
}
beforeEach(() => montar(umaLicencaDoErp()))

// O pedido comum; cada teste muda o que precisa.
const pedido = (mudancas: Partial<Parameters<ConectarErp['executar']>[0]> = {}) =>
  ({ chave: 'CHAVE-1', hwid: 'HWID-1' as string | null, nomeComputador: null, exigirHwid: false, ...mudancas })

describe('ConectarErp', () => {
  it('1. vaga livre → cria a sessão e conta 1 máquina, numa transação só', async () => {
    const r = await conectar.executar(pedido({ nomeComputador: 'PC do Balcão' }))
    expect(r).toMatchObject({ licencaId: 'lic-1', reconexao: false, sessao: 'HWID-1', limite: 2, venceEm: null })
    expect(licencas.sessoes).toEqual([{ licencaId: 'lic-1', hwid: 'HWID-1', nomeComputador: 'PC do Balcão', ultimoHeartbeat: AGORA }])
    expect(licencas.licenca()).toMatchObject({ totalUsuarios: 1, ultimoHeartbeat: AGORA })
    expect(licencas.transacoes).toBe(1)
  })

  it('2. a mesma máquina de novo → reconexão, e continua contando 1', async () => {
    await conectar.executar(pedido())
    expect((await conectar.executar(pedido())).reconexao).toBe(true)
    expect(licencas.licenca().totalUsuarios).toBe(1)
  })

  // hwid vazio vale como "sem hwid" (gravação C13), mas o token leva o texto como veio.
  it.each([null, ''])('3. sem hwid (%j) e sem exigir → token, sem sessão, com o heartbeat marcado', async hwid => {
    const r = await conectar.executar(pedido({ hwid }))
    expect(r).toMatchObject({ reconexao: false, sessao: null })
    expect(lerTokenFalso(r.token).hwid).toBe(hwid)
    expect(licencas.maquinas()).toEqual([])
    expect(licencas.licenca().ultimoHeartbeat).toEqual(AGORA)
    expect(licencas.licenca().totalUsuarios).toBeUndefined() // não mexe na contagem
  })

  it('4. sem hwid e exigindo (é o que o /v2 pede) → ENTRADA_INVALIDA', async () => {
    await expect(conectar.executar(pedido({ hwid: null, exigirHwid: true }))).rejects.toMatchObject({ codigo: 'ENTRADA_INVALIDA' })
  })

  it('5. a única vaga está com uma máquina viva → LIMITE_DISPOSITIVOS, e nada é gravado', async () => {
    montar(umaLicencaDoErp({ limiteDeSessoes: 1 }))
    licencas.conectada('HWID-2', minutosAtras(1))
    await expect(conectar.executar(pedido())).rejects.toMatchObject({ codigo: 'LIMITE_DISPOSITIVOS', detalhes: { limite: 1 } })
    expect(licencas.maquinas()).toEqual(['HWID-2'])
    expect(licencas.licenca().ultimoHeartbeat).toBeUndefined()
  })

  it('6. a única vaga está com uma máquina sem sinal há 11 minutos → entra, e só a viva conta', async () => {
    montar(umaLicencaDoErp({ limiteDeSessoes: 1 }))
    licencas.conectada('HWID-2', minutosAtras(11))
    expect((await conectar.executar(pedido())).sessao).toBe('HWID-1')
    expect(licencas.licenca().totalUsuarios).toBe(1)
  })

  it('7. duas máquinas juntas numa licença de 1 vaga → uma entra, a outra recebe o limite', async () => {
    montar(umaLicencaDoErp({ limiteDeSessoes: 1 }))
    // "allSettled" espera as duas e diz como cada uma terminou, sem parar no primeiro erro.
    const fins = await Promise.allSettled([conectar.executar(pedido()), conectar.executar(pedido({ hwid: 'HWID-2' }))])
    expect(fins.map(f => f.status).sort()).toEqual(['fulfilled', 'rejected'])
    expect(licencas.maquinas()).toHaveLength(1)
  })

  it('8. ATIVA que venceu ontem → recusa LICENCA_VENCIDA, e a marca VENCIDA FICA no banco', async () => {
    montar(umaLicencaDoErp({ venceEm: emDias(-1) }))
    await expect(conectar.executar(pedido())).rejects.toMatchObject({ codigo: 'LICENCA_VENCIDA', detalhes: { motivo: 'VENCIDA' } })
    expect(licencas.licenca().status).toBe('VENCIDA') // se o erro saísse de dentro da transação, a marca seria desfeita
    expect(licencas.maquinas()).toEqual([])
  })

  it('9. máquina revogada → LICENCA_TRANSFERIDA, sem sessão', async () => {
    licencas.revogadas.push({ licencaId: 'lic-1', hwid: 'HWID-1' })
    await expect(conectar.executar(pedido())).rejects.toMatchObject({ codigo: 'LICENCA_TRANSFERIDA' })
    expect(licencas.maquinas()).toEqual([])
  })

  it('10. chave que não existe → LICENCA_NAO_ENCONTRADA', async () => {
    await expect(conectar.executar(pedido({ chave: 'OUTRA' }))).rejects.toMatchObject({ codigo: 'LICENCA_NAO_ENCONTRADA' })
  })

  it('11. o token leva o limite, os módulos e o plano; e vale só até o fim da carência', async () => {
    montar(umaLicencaDoErp({ status: 'VENCIDA', venceEm: emDias(-3), carenciaAte: emDias(1), modulos: ['NFE', 'VENDAS'] }))
    const r = await conectar.executar(pedido())
    expect(lerTokenFalso(r.token)).toMatchObject({ licencaId: 'lic-1', hwid: 'HWID-1', plano: 'Plano Pro', limite: 2, modulos: ['NFE', 'VENDAS'], emCarencia: true })
    expect(assinador.segundos).toBe(86_400)
    expect(r.validade).toMatchObject({ emCarencia: true, diasRestantesCarencia: 1 })
  })
})
