// Testes do texto do aviso de vencimento do token da NotaBig (fiscal FIS-01 §10.2 item 3 e §6.8).
import { describe, it, expect } from 'vitest'
import { avisoDoToken } from '../dominio/aviso-de-vencimento'

describe('avisoDoToken (limite de 30 dias)', () => {
  it('31 dias → null (nada a avisar)', () => {
    expect(avisoDoToken(31, 30)).toBeNull()
  })

  it.each([
    [30, 'O token da NotaBig vence em 30 dias. Providencie a troca.'], // o limite exato ainda avisa
    [2, 'O token da NotaBig vence em 2 dias. Providencie a troca.'],
    [1, 'O token da NotaBig vence em 1 dia. Providencie a troca.'], //   singular
    [0, 'O token da NotaBig vence hoje. Providencie a troca.'],
    [-1, 'O token da NotaBig venceu. Gere um token novo.'],
  ])('%i dias → texto da tabela', (dias, texto) => {
    expect(avisoDoToken(dias, 30)).toBe(texto)
  })
})
