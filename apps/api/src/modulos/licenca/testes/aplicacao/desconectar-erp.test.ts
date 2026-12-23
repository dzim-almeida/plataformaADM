// Testes do caso de uso "desconectar" (licença SPEC-06 §10, casos 21 a 24) e da chave pública.
import { beforeEach, describe, expect, it } from 'vitest'
import { DesconectarErp } from '../../aplicacao/desconectar-erp'
import { ObterChavePublica } from '../../aplicacao/obter-chave-publica'
import type { StatusDaLicenca } from '../../dominio/direitos-da-licenca'
import { AssinadorFalso } from '../em-memoria/assinador-falso'
import { RelogioDeTeste } from '../em-memoria/leitura-em-memoria'
import { LicencasDoErpEmMemoria, umaLicencaDoErp } from '../em-memoria/licencas-do-erp-em-memoria'

const AGORA = new Date('2026-12-23T12:00:00Z')

let licencas: LicencasDoErpEmMemoria
let desconectar: DesconectarErp
// Uma licença com duas máquinas conectadas.
function montar(status: StatusDaLicenca = 'ATIVA') {
  licencas = new LicencasDoErpEmMemoria([umaLicencaDoErp({ status })])
  licencas.conectada('HWID-1', AGORA)
  licencas.conectada('HWID-2', AGORA)
  desconectar = new DesconectarErp(licencas, new RelogioDeTeste(AGORA), licencas)
}
beforeEach(() => montar())

describe('DesconectarErp', () => {
  // A rota antiga procura pela chave; o /v2, pelo id que veio no token. O resultado é o mesmo.
  it.each([{ chave: 'CHAVE-1' }, { licencaId: 'lic-1' }])('21 e 23. por %j → a sessão sai, e a contagem é refeita, numa transação só', async licenca => {
    expect(await desconectar.executar({ licenca, hwid: 'HWID-1' })).toEqual({ encontrada: true })
    expect(licencas.maquinas()).toEqual(['HWID-2'])
    expect(licencas.licenca().totalUsuarios).toBe(1)
    expect(licencas.transacoes).toBe(1)
  })

  it.each([{ chave: 'OUTRA' }, { licencaId: 'outra' }])('22. por %j, que não existe → encontrada: false, e nada muda', async licenca => {
    expect(await desconectar.executar({ licenca, hwid: 'HWID-1' })).toEqual({ encontrada: false })
    expect(licencas.maquinas()).toEqual(['HWID-1', 'HWID-2'])
  })

  it.each(['REVOGADA', 'SUSPENSA', 'VENCIDA'] as StatusDaLicenca[])('24. licença %s e máquina revogada → a sessão sai do mesmo jeito (D8)', async status => {
    montar(status)
    licencas.revogadas.push({ licencaId: 'lic-1', hwid: 'HWID-1' })
    await desconectar.executar({ licenca: { licencaId: 'lic-1' }, hwid: 'HWID-1' })
    expect(licencas.maquinas()).toEqual(['HWID-2'])
  })

  it('24b. sem hwid → encontrada, mas ninguém sai (gravação D3)', async () => {
    expect(await desconectar.executar({ licenca: { chave: 'CHAVE-1' }, hwid: null })).toEqual({ encontrada: true })
    expect(licencas.maquinas()).toEqual(['HWID-1', 'HWID-2'])
  })
})

describe('ObterChavePublica', () => {
  it('devolve o PEM do assinador', () => {
    expect(new ObterChavePublica(new AssinadorFalso()).executar()).toEqual({ chavePublicaPem: 'CHAVE PUBLICA DE TESTE' })
  })
})
