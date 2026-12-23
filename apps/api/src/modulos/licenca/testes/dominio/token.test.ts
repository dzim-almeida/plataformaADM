// Testes do cálculo do token da licença (licença SPEC-05 §10, casos 14 a 20). Aqui ninguém assina nada: só contas.
import { describe, expect, it } from 'vitest'
import { calcularValidade, montarClaims } from '../../dominio/token'

const AGORA = new Date('2026-12-23T12:00:00Z')
const MINUTO = 60_000 //      em milissegundos
const HORA = 60 * MINUTO
const DIA = 24 * HORA
const daqui = (ms: number) => new Date(AGORA.getTime() + ms) // "agora" mais este tempo (negativo = no passado)
// Atalho: a validade de uma licença com estas duas datas.
const validade = (venceEm: Date | null, carenciaAte: Date | null = null) => calcularValidade({ venceEm, carenciaAte }, AGORA)

describe('calcularValidade', () => {
  it('14. sem vencimento → 7 dias, e revalidar em 24 h', () => {
    expect(validade(null)).toEqual({
      segundos: 7 * 86_400, ultimaSincronizacao: AGORA, gracePeriodDias: 7, proximaValidacaoEm: daqui(DIA),
      emCarencia: false, dataLimiteCarencia: null, diasRestantesCarencia: null, diasRestantes: null,
    })
  })
  it('15. vence em 3 dias → o token vale 3 dias, e revalidar em 24 h', () => {
    expect(validade(daqui(3 * DIA))).toMatchObject({ segundos: 3 * 86_400, proximaValidacaoEm: daqui(DIA), diasRestantes: 3 })
  })
  it('15b. vence em 10 h → revalidar 1 h antes', () => {
    expect(validade(daqui(10 * HORA))).toMatchObject({ segundos: 36_000, proximaValidacaoEm: daqui(9 * HORA) })
  })
  it('16. vence em 30 minutos → 1800 s, e revalidar em 60 s (1 h antes já passou)', () => {
    expect(validade(daqui(30 * MINUTO))).toMatchObject({ segundos: 1800, proximaValidacaoEm: daqui(MINUTO) })
  })
  it('16b. vence em exatamente 1 h → "1 h antes" é agora, então revalidar em 60 s', () => {
    expect(validade(daqui(HORA)).proximaValidacaoEm).toEqual(daqui(MINUTO))
  })
  it('17. vencida há 2 dias, com carência de mais 5 → quem manda é a carência', () => {
    expect(validade(daqui(-2 * DIA), daqui(5 * DIA))).toEqual({
      segundos: 5 * 86_400, ultimaSincronizacao: AGORA, gracePeriodDias: 7, proximaValidacaoEm: daqui(DIA),
      emCarencia: true, dataLimiteCarencia: daqui(5 * DIA), diasRestantesCarencia: 5, diasRestantes: 0,
    })
  })
  it('18. vencida e sem carência (ou com ela já no fim) → 60 s, o mínimo', () => {
    expect(validade(daqui(-2 * DIA)).segundos).toBe(60)
    expect(validade(daqui(-2 * DIA), daqui(-DIA))).toMatchObject({ segundos: 60, emCarencia: false, dataLimiteCarencia: null, diasRestantesCarencia: null })
  })
  it('18b. fração de segundo é cortada para baixo, como no legado', () => {
    expect(validade(daqui(90_999)).segundos).toBe(90)
  })
  it('19. dias restantes: vence em 1 h → 1; vencida → 0; sem data → null', () => {
    expect(validade(daqui(HORA)).diasRestantes).toBe(1)
    expect(validade(daqui(-DIA)).diasRestantes).toBe(0)
    expect(validade(null).diasRestantes).toBeNull()
  })
})

describe('montarClaims', () => {
  const licenca = { licencaId: 'lic-1', plano: 'Plano Pro', limiteDeSessoes: 3, venceEm: daqui(-2 * DIA), modulos: ['NFE', 'VENDAS'] }

  it('20. as claims saem com os nomes e na ordem do legado (o vencimento REAL continua lá, mesmo em carência)', () => {
    const claims = montarClaims(licenca, 'HWID-1', validade(licenca.venceEm, daqui(5 * DIA)))
    // Comparar o texto JSON confere a ORDEM também (toEqual não olha a ordem das chaves).
    expect(JSON.stringify(claims)).toBe(JSON.stringify({
      licencaId: 'lic-1', hwid: 'HWID-1', plano: 'Plano Pro', limite: 3, dataVencimento: '2026-12-21T12:00:00.000Z',
      ultimaSincronizacao: '2026-12-23T12:00:00.000Z', gracePeriodDias: 7, proximaValidacaoEm: '2026-12-24T12:00:00.000Z',
      emCarencia: true, dataLimiteCarencia: '2026-12-28T12:00:00.000Z', modulos: ['NFE', 'VENDAS'],
    }))
  })
  it('20b. sem vencimento, a claim dataVencimento nem existe; sem máquina, hwid é null', () => {
    const claims = montarClaims({ ...licenca, venceEm: null }, null, validade(null))
    expect('dataVencimento' in claims).toBe(false)
    expect(claims.hwid).toBeNull()
    expect(claims.dataLimiteCarencia).toBeNull()
  })
})
