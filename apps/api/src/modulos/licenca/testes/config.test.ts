// Testes das variáveis de ambiente da licença (SPEC-07 §6.3). Cada teste monta um "ambiente" falso.
import { describe, expect, it } from 'vitest'
import { lerConfiguracaoCompleta } from '../../../plataforma/config/configuracao'
import { ambienteValido } from '../../../plataforma/config/testes/apoio'
import { configuracaoDaLicenca } from '../config'

// Lê o ambiente como o boot faz e devolve só as variáveis da licença.
const ler = (extras: NodeJS.ProcessEnv = {}) => lerConfiguracaoCompleta([configuracaoDaLicenca], { ...ambienteValido(), ...extras }).daParte(configuracaoDaLicenca)

describe('configuração da licença', () => {
  it('sem as variáveis novas (ou com a linha vazia) a API sobe, com as rotas desligadas', () => {
    expect(ler()).toMatchObject({ LICENCA_ROTAS_ATIVAS: false })
    expect(ler({ LICENCA_ROTAS_ATIVAS: '', LICENCA_PRIVATE_KEY: '' })).toMatchObject({ LICENCA_ROTAS_ATIVAS: false, LICENCA_PRIVATE_KEY: undefined })
  })
  it('as tarefas agendadas nascem desligadas; só "true" liga (SPEC-09)', () => {
    for (const valor of [undefined, '', 'false']) expect(ler({ LICENCA_TAREFAS_ATIVAS: valor }).LICENCA_TAREFAS_ATIVAS).toBe(false)
    expect(ler({ LICENCA_TAREFAS_ATIVAS: 'true' }).LICENCA_TAREFAS_ATIVAS).toBe(true)
  })
  it('rotas ligadas sem a chave privada → a API não sobe', () => {
    for (const chave of [undefined, ''])
      expect(() => ler({ LICENCA_ROTAS_ATIVAS: 'true', LICENCA_PRIVATE_KEY: chave })).toThrow('LICENCA_PRIVATE_KEY é obrigatória com LICENCA_ROTAS_ATIVAS=true.')
    expect(ler({ LICENCA_ROTAS_ATIVAS: 'true', LICENCA_PRIVATE_KEY: 'YWJj' })).toMatchObject({ LICENCA_ROTAS_ATIVAS: true, LICENCA_PRIVATE_KEY: 'YWJj' })
  })
})
