// Testes das duas tarefas agendadas da licença, com as portas em memória (licença SPEC-09 §10, casos 1 a 4).
import { describe, expect, it } from 'vitest'
import { LimparSessoesMortas } from '../../aplicacao/tarefas/limpar-sessoes-mortas'
import { MarcarLicencasVencidas } from '../../aplicacao/tarefas/marcar-licencas-vencidas'
import { DiarioEmMemoria } from '../em-memoria/diario-em-memoria'
import { RelogioDeTeste } from '../em-memoria/leitura-em-memoria'
import { LicencasDoErpEmMemoria, umaLicencaDoErp, type LicencaGuardada } from '../em-memoria/licencas-do-erp-em-memoria'

const AGORA = new Date('2026-12-23T04:00:00Z')
const emDias = (n: number) => new Date(AGORA.getTime() + n * 86_400_000)
const minutosAtras = (n: number) => new Date(AGORA.getTime() - n * 60_000)

// Monta as duas tarefas sobre as licenças dadas.
function montar(licencas: Partial<LicencaGuardada>[]) {
  const banco = new LicencasDoErpEmMemoria(licencas.map(umaLicencaDoErp))
  const diario = new DiarioEmMemoria()
  const relogio = new RelogioDeTeste(AGORA)
  return { banco, diario, marcar: new MarcarLicencasVencidas(banco, relogio, banco, diario), limpar: new LimparSessoesMortas(banco, relogio, banco, diario) }
}

describe('MarcarLicencasVencidas', () => {
  it('1 a 3. marca ATIVA e AGUARDANDO vencidas (mesmo em carência), com histórico; o resto fica como está', async () => {
    const { banco, diario, marcar } = montar([
      { licencaId: 'ativa', chave: 'CH-1', venceEm: emDias(-1) },
      { licencaId: 'aguardando', chave: 'CH-2', status: 'AGUARDANDO', venceEm: emDias(-1) },
      { licencaId: 'em-carencia', chave: 'CH-3', venceEm: emDias(-1), carenciaAte: emDias(1) },
      { licencaId: 'em-dia', venceEm: emDias(1) },
      { licencaId: 'sem-data', venceEm: null },
      { licencaId: 'suspensa', status: 'SUSPENSA', venceEm: emDias(-1) },
    ])
    expect(await marcar.executar()).toEqual({ marcadas: 3 })
    expect(banco.licencas.map(l => l.status)).toEqual(['VENCIDA', 'VENCIDA', 'VENCIDA', 'ATIVA', 'ATIVA', 'SUSPENSA'])
    expect(banco.historico).toEqual([
      { licencaId: 'ativa', tipo: 'VENCIMENTO', chave: 'CH-1' }, { licencaId: 'aguardando', tipo: 'VENCIMENTO', chave: 'CH-2' }, { licencaId: 'em-carencia', tipo: 'VENCIMENTO', chave: 'CH-3' },
    ])
    expect(banco.transacoes).toBe(1) // tudo numa transação só
    expect(diario.linhas.at(-1)!.dados).toEqual({ marcadas: 3 })

    // Rodar de novo não acha mais nada: nem marca, nem repete o histórico.
    expect(await marcar.executar()).toEqual({ marcadas: 0 })
    expect(banco.historico).toHaveLength(3)
  })
})

describe('LimparSessoesMortas', () => {
  it('4. sessão de 11 minutos sai, a de 9 fica; o total é recontado só na licença afetada', async () => {
    const { banco, diario, limpar } = montar([{ licencaId: 'a', totalUsuarios: 9 }, { licencaId: 'b', totalUsuarios: 9 }])
    banco.conectada('MORTA-1', minutosAtras(11), 'a')
    banco.conectada('MORTA-2', minutosAtras(60), 'a')
    banco.conectada('VIVA', minutosAtras(9), 'a')
    banco.conectada('VIVA', minutosAtras(9), 'b')
    expect(await limpar.executar()).toEqual({ apagadas: 2 })
    expect([banco.maquinas('a'), banco.maquinas('b')]).toEqual([['VIVA'], ['VIVA']])
    expect(banco.licencas.map(l => l.totalUsuarios)).toEqual([1, 9]) // o 9 de "b" prova que ela não foi tocada
    expect(diario.linhas.at(-1)!.dados).toEqual({ apagadas: 2, licencas: 1 })
    expect(await limpar.executar()).toEqual({ apagadas: 0 })
  })
})
