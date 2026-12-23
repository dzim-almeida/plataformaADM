// Testes da regra das vagas (licença SPEC-05 §10, casos 9 e 10).
import { describe, expect, it } from 'vitest'
import { cabe, inicioDaJanela, sessaoViva } from '../../dominio/vagas'

const AGORA = new Date('2026-12-23T12:00:00Z')
const segundosAtras = (n: number) => new Date(AGORA.getTime() - n * 1000)

describe('sessaoViva', () => {
  it('9. 9min59s → viva; exatamente 10 min → viva; 10min1s → morta', () => {
    expect(sessaoViva(segundosAtras(599), AGORA)).toBe(true)
    expect(sessaoViva(segundosAtras(600), AGORA)).toBe(true) // ">=": o instante exato ainda conta
    expect(sessaoViva(segundosAtras(601), AGORA)).toBe(false)
  })
  it('a janela começa 10 minutos antes de agora', () => {
    expect(inicioDaJanela(AGORA)).toEqual(new Date('2026-12-23T11:50:00Z'))
  })
})

describe('cabe', () => {
  it('10. cheia → não; cheia, mas a máquina já tinha vaga → sim; com vaga livre → sim', () => {
    expect(cabe(2, false, 2)).toBe(false)
    expect(cabe(2, true, 2)).toBe(true)
    expect(cabe(1, false, 2)).toBe(true)
  })
})
