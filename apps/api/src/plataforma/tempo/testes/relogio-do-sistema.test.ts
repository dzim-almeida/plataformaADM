// Testes do relógio de verdade (ADR-007 da arquitetura).
// "vi.useFakeTimers" troca o relógio do Node por um falso, que o teste avança na mão:
// assim dá para conferir a hora e a espera sem depender do relógio do computador.
import { describe, it, expect, vi, afterEach, expectTypeOf } from 'vitest' // ferramentas do Vitest
import { RelogioDoSistema } from '../relogio-do-sistema' // a peça testada
import type { Relogio } from '../../nucleo/relogio' // a porta que ela implementa

// Depois de cada teste, devolve o relógio de verdade ao Node (um teste não atrapalha o outro).
afterEach(() => {
  vi.useRealTimers() // desliga o relógio falso
})

describe('RelogioDoSistema', () => {
  it('1. cumpre a porta Relogio do nucleo (agora e esperar)', () => {
    // Conferência de TIPO: se a classe deixar de ter agora() ou esperar(), o typecheck quebra aqui.
    expectTypeOf<RelogioDoSistema>().toMatchTypeOf<Relogio>()
  })

  it('2. agora() devolve a hora do sistema', () => {
    vi.useFakeTimers() // liga o relógio falso
    vi.setSystemTime(new Date('2026-12-18T10:00:00.000Z')) // para o relógio numa data escolhida
    const agora = new RelogioDoSistema().agora() // pede a hora ao relógio da plataforma
    expect(agora.toISOString()).toBe('2026-12-18T10:00:00.000Z') // tem de ser a hora parada
  })

  it('3. agora() devolve um objeto novo a cada chamada (quem recebe pode mexer sem estragar o próximo)', () => {
    const relogio = new RelogioDoSistema() // um relógio só
    expect(relogio.agora()).not.toBe(relogio.agora()) // "not.toBe" = não é o MESMO objeto
  })

  it('4. esperar(ms) só termina depois de "ms" milissegundos', async () => {
    vi.useFakeTimers() // com o relógio falso, o tempo só anda quando o teste mandar
    let terminou = false // vira true quando a espera acabar
    const espera = new RelogioDoSistema().esperar(1000).then(() => { terminou = true }) // começa a esperar 1 segundo
    await vi.advanceTimersByTimeAsync(999) // anda 999 ms: ainda falta 1 ms
    expect(terminou).toBe(false) // não pode ter terminado antes da hora
    await vi.advanceTimersByTimeAsync(1) // anda o último milissegundo
    await espera // garante que a Promise terminou
    expect(terminou).toBe(true) // agora terminou
  })
})
