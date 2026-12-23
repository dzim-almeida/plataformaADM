// Testes da regra "quais módulos valem agora" (licença SPEC-01 §10, casos 1 a 8).
// Regra pura: sem banco e sem relógio de verdade; a data de "agora" é escolhida aqui.
import { describe, it, expect } from 'vitest'
import { modulosVigentes, type OrigensDosModulos } from '../dominio/modulos-vigentes'

// A data de "agora" de todos os testes.
const AGORA = new Date('2026-12-23T12:00:00Z')
// Um dia em milissegundos (24 h × 60 min × 60 s × 1000), para calcular "ontem" e "amanhã".
const UM_DIA = 24 * 60 * 60 * 1000
const amanha = new Date(AGORA.getTime() + UM_DIA)
const ontem = new Date(AGORA.getTime() - UM_DIA)

// Monta as três origens vazias e troca só o que o teste pedir ("Partial" = pode vir incompleto).
const origens = (mudancas: Partial<OrigensDosModulos>): OrigensDosModulos => ({ base: [], doPlano: [], extras: [], ...mudancas })

describe('modulosVigentes', () => {
  it('1. só módulos-base → devolve a base em ordem alfabética', () => {
    expect(modulosVigentes(origens({ base: ['VENDAS', 'CAIXA'] }), AGORA)).toEqual(['CAIXA', 'VENDAS'])
  })

  it('2. módulo do plano desativado no catálogo não entra', () => {
    const doPlano = [{ identificador: 'NFE', ativo: true }, { identificador: 'ANTIGO', ativo: false }]
    expect(modulosVigentes(origens({ doPlano }), AGORA)).toEqual(['NFE'])
  })

  it('3. extra sem data de vencimento entra', () => {
    expect(modulosVigentes(origens({ extras: [{ identificador: 'NFE', ativo: true, venceEm: null }] }), AGORA)).toEqual(['NFE'])
  })

  it('4. extra que vence amanhã entra; o que venceu ontem não', () => {
    const extras = [{ identificador: 'VALE', ativo: true, venceEm: amanha }, { identificador: 'VENCEU', ativo: true, venceEm: ontem }]
    expect(modulosVigentes(origens({ extras }), AGORA)).toEqual(['VALE'])
  })

  it('5. extra que vence EXATAMENTE agora não entra', () => {
    // O segundo extra (1 ms depois) prova que a fronteira está no lugar certo.
    const extras = [
      { identificador: 'NO-INSTANTE', ativo: true, venceEm: AGORA },
      { identificador: 'UM-MS-DEPOIS', ativo: true, venceEm: new Date(AGORA.getTime() + 1) },
    ]
    expect(modulosVigentes(origens({ extras }), AGORA)).toEqual(['UM-MS-DEPOIS'])
  })

  it('6. extra de módulo desativado não entra, mesmo sem vencimento', () => {
    const extras = [{ identificador: 'DESATIVADO', ativo: false, venceEm: null }, { identificador: 'NFE', ativo: true, venceEm: null }]
    expect(modulosVigentes(origens({ extras }), AGORA)).toEqual(['NFE'])
  })

  it('7. módulo que está na base, no plano e nos extras aparece uma vez só', () => {
    const tudo = origens({
      base: ['CAIXA'],
      doPlano: [{ identificador: 'CAIXA', ativo: true }],
      extras: [{ identificador: 'CAIXA', ativo: true, venceEm: null }],
    })
    expect(modulosVigentes(tudo, AGORA)).toEqual(['CAIXA'])
  })

  it('8. módulo-base continua entrando mesmo que o plano o traga como desativado (comportamento do legado)', () => {
    // A base chega só com o identificador: a regra não pergunta se o módulo está ativo, de propósito.
    const tudo = origens({ base: ['CAIXA'], doPlano: [{ identificador: 'CAIXA', ativo: false }] })
    expect(modulosVigentes(tudo, AGORA)).toEqual(['CAIXA'])
  })
})
