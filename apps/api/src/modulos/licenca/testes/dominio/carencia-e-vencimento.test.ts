// Testes das duas contas de data da licença (licença SPEC-05 §6.2), com atenção ao instante exato da virada.
import { describe, expect, it } from 'vitest'
import { carenciaVigente } from '../../dominio/carencia'
import { vencida } from '../../dominio/vencimento'
import { umaLicenca } from '../em-memoria/leitura-em-memoria'

const AGORA = new Date('2026-12-23T12:00:00Z')
const MS = (n: number) => new Date(AGORA.getTime() + n) // "agora" mais n milissegundos

describe('carenciaVigente', () => {
  it('vale enquanto a data está no futuro; no instante exato já acabou; sem data não existe', () => {
    expect(carenciaVigente(MS(1), AGORA)).toBe(true)
    expect(carenciaVigente(MS(0), AGORA)).toBe(false)
    expect(carenciaVigente(MS(-1), AGORA)).toBe(false)
    expect(carenciaVigente(null, AGORA)).toBe(false)
  })
})

describe('vencida', () => {
  it('pelo status, ou pela data no passado; no instante exato do vencimento ainda vale', () => {
    expect(vencida(umaLicenca({ status: 'VENCIDA', venceEm: MS(1000) }), AGORA)).toBe(true)
    expect(vencida(umaLicenca({ venceEm: MS(-1) }), AGORA)).toBe(true)
    expect(vencida(umaLicenca({ venceEm: MS(0) }), AGORA)).toBe(false)
    expect(vencida(umaLicenca({ venceEm: null }), AGORA)).toBe(false)
  })
})
