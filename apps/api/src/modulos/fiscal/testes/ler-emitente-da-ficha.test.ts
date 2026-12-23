// Testes do caso de uso LerEmitenteDaFicha (licença SPEC-03, D10): quem é o emitente nas rotas /v2 do ERP.
// Usa a porta de licenças em memória: roda sem banco.
import { describe, expect, it } from 'vitest'
import { LerEmitenteDaFicha } from '../aplicacao/erp/ler-emitente-da-ficha'
import { LicencasDoFiscalEmMemoria, umaLicencaFiscal } from './em-memoria/licencas-do-fiscal-em-memoria'

const montar = (...licencas: ReturnType<typeof umaLicencaFiscal>[]) => new LerEmitenteDaFicha(new LicencasDoFiscalEmMemoria(licencas))

describe('LerEmitenteDaFicha', () => {
  it('devolve o CNPJ e o ambiente DA FICHA da licença', async () => {
    await expect(montar(umaLicencaFiscal()).executar('lic-1')).resolves.toEqual({ licencaId: 'lic-1', cnpj: '12345678000195', ambiente: 2 })
  })

  it('sem ficha fiscal → 409 EMPRESA_FISCAL_NAO_CONFIGURADA, com o mesmo texto da rota antiga', async () => {
    await expect(montar(umaLicencaFiscal({ empresa: null })).executar('lic-1'))
      .rejects.toMatchObject({ codigo: 'EMPRESA_FISCAL_NAO_CONFIGURADA', tipo: 'CONFLITO', message: 'A empresa fiscal desta licença ainda não foi configurada.' })
  })

  it('licença que sumiu depois do guard → 404 LICENCA_NAO_ENCONTRADA (o mesmo código do guard)', async () => {
    await expect(montar().executar('lic-1')).rejects.toMatchObject({ codigo: 'LICENCA_NAO_ENCONTRADA', tipo: 'NAO_ENCONTRADO' })
    await expect(montar().licencaDe('lic-1')).rejects.toMatchObject({ codigo: 'LICENCA_NAO_ENCONTRADA', tipo: 'NAO_ENCONTRADO' })
  })

  it('NÃO confere a licença: status, vencimento e módulo são assunto do guard global (D10)', async () => {
    const suspensa = umaLicencaFiscal({ status: 'SUSPENSA', modulos: [], venceEm: new Date('2020-01-01T00:00:00Z') })
    await expect(montar(suspensa).executar('lic-1')).resolves.toMatchObject({ cnpj: '12345678000195' })
  })

  it('licencaDe (rota de config) aceita licença sem ficha: quem ainda não emite precisa ler o motivo', async () => {
    await expect(montar(umaLicencaFiscal({ empresa: null })).licencaDe('lic-1')).resolves.toMatchObject({ id: 'lic-1', empresa: null })
  })
})
