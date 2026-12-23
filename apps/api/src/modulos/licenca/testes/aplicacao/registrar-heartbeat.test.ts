// Testes do caso de uso "heartbeat" (licença SPEC-06 §10, casos 16 a 20).
import { beforeEach, describe, expect, it } from 'vitest'
import { RegistrarHeartbeat } from '../../aplicacao/registrar-heartbeat'
import { RelogioDeTeste } from '../em-memoria/leitura-em-memoria'
import { LicencasDoErpEmMemoria, umaLicencaDoErp } from '../em-memoria/licencas-do-erp-em-memoria'

const AGORA = new Date('2026-12-23T12:00:00Z')
const minutosAtras = (n: number) => new Date(AGORA.getTime() - n * 60_000)
const TOKEN = { licencaId: 'lic-1', hwid: 'HWID-1' } // quem o token diz que é

let licencas: LicencasDoErpEmMemoria
let heartbeat: RegistrarHeartbeat
function montar(mudancas: Parameters<typeof umaLicencaDoErp>[0] = {}) {
  licencas = new LicencasDoErpEmMemoria([umaLicencaDoErp(mudancas)])
  heartbeat = new RegistrarHeartbeat(licencas, new RelogioDeTeste(AGORA), licencas)
}
beforeEach(() => montar())

// Bate o heartbeat da máquina HWID-1. "doToken" null = pedido sem token (app antigo).
const bater = (doToken: typeof TOKEN | null = TOKEN, hwid: string | null = 'HWID-1') => heartbeat.executar({ licencaId: 'lic-1', hwid, doToken })

describe('RegistrarHeartbeat', () => {
  it('16. com token e com sessão → renova, numa transação só', async () => {
    licencas.conectada('HWID-1', minutosAtras(5))
    expect(await bater()).toEqual({ ok: true })
    expect(licencas.sessoes[0]!.ultimoHeartbeat).toEqual(AGORA)
    expect(licencas.licenca().ultimoHeartbeat).toEqual(AGORA)
    expect(licencas.transacoes).toBe(1)
  })

  it('16b. sem token e com sessão → também renova', async () => {
    licencas.conectada('HWID-1', minutosAtras(5))
    await bater(null)
    expect(licencas.sessoes[0]!.ultimoHeartbeat).toEqual(AGORA)
  })

  it('17. com token, sem sessão, e cabe → cria', async () => {
    await bater()
    expect(licencas.maquinas()).toEqual(['HWID-1'])
  })

  it('17b. com token, sem sessão, e não cabe → LIMITE_DISPOSITIVOS', async () => {
    montar({ limiteDeSessoes: 1 })
    licencas.conectada('HWID-2', minutosAtras(1))
    await expect(bater()).rejects.toMatchObject({ codigo: 'LIMITE_DISPOSITIVOS', detalhes: { limite: 1 } })
  })

  it('18. sem token e sem sessão → SESSAO_INEXISTENTE, e nada é criado', async () => {
    await expect(bater(null)).rejects.toMatchObject({ codigo: 'SESSAO_INEXISTENTE' })
    expect(licencas.maquinas()).toEqual([])
    expect(licencas.licenca().ultimoHeartbeat).toBeUndefined()
  })

  it('19. token de outra licença → HEARTBEAT_LICENCA_DIVERGENTE, antes de ler a licença', async () => {
    await expect(bater({ licencaId: 'lic-2', hwid: 'HWID-1' })).rejects.toMatchObject({ codigo: 'HEARTBEAT_LICENCA_DIVERGENTE' })
    expect(licencas.leituras).toBe(0)
  })

  it('20. suspensa → LICENCA_SUSPENSA; máquina revogada → LICENCA_TRANSFERIDA; licença inexistente → LICENCA_NAO_ENCONTRADA', async () => {
    montar({ status: 'SUSPENSA' })
    await expect(bater()).rejects.toMatchObject({ codigo: 'LICENCA_SUSPENSA' })
    montar()
    licencas.revogadas.push(TOKEN)
    await expect(bater()).rejects.toMatchObject({ codigo: 'LICENCA_TRANSFERIDA' })
    licencas.licencas = []
    await expect(bater()).rejects.toMatchObject({ codigo: 'LICENCA_NAO_ENCONTRADA' })
  })

  it('20b. sem hwid → só marca a atividade da licença, sem criar sessão', async () => {
    expect(await bater(TOKEN, null)).toEqual({ ok: true })
    expect(licencas.maquinas()).toEqual([])
    expect(licencas.licenca().ultimoHeartbeat).toEqual(AGORA)
  })
})
