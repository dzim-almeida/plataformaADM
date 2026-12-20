// ============================================================================
// Teste de TIPO dos extras do ErroDoProvedor (fase 5 da refatoração, item 3).
//
// O que este arquivo garante: um motivo escrito errado (ou um campo inventado)
// nos extras NÃO COMPILA. Quem confere é o "npm run typecheck" (tsc), que lê
// também os testes: a linha logo abaixo de cada "@ts-expect-error" TEM de dar
// erro de tipo; se um dia ela passar a compilar (alguém afrouxou o tipo), o
// próprio "@ts-expect-error" vira erro e o typecheck quebra.
// O Vitest roda as partes que executam (os "expect" de valor), como qualquer teste.
// ============================================================================
import { describe, it, expect, expectTypeOf } from 'vitest' // "expectTypeOf" confere tipos, não valores
// O erro da infra, o tipo dos extras e a lista fechada dos motivos.
import { ErroDoProvedor, type ExtrasDoErro, type MotivoLocal } from '../aplicacao/portas/erro-do-provedor'

describe('ExtrasDoErro (tipo fechado)', () => {
  it('aceita os motivos da lista e recusa, na compilação, um motivo escrito errado', () => {
    // Um motivo da lista: compila e chega ao caso de uso como está.
    const certo = new ErroDoProvedor('RECUSADO_ANTES_DA_SEFAZ', 'x', 422, [], { camada: null, motivoLocal: 'NOTA_NAO_AUTORIZADA' })
    expect(certo.extras.motivoLocal).toBe('NOTA_NAO_AUTORIZADA') // o valor guardado é o mesmo que foi passado

    // @ts-expect-error — 'NOTA_NAO_AUTORIZDA' (falta um "A") não está em MotivoLocal: o tsc recusa esta linha.
    const errado: ExtrasDoErro = { motivoLocal: 'NOTA_NAO_AUTORIZDA' }
    expect(errado).toBeDefined() // só para a variável ser usada; o que importa é a recusa na compilação

    // @ts-expect-error — campo que a infra não grava ("codigo" em vez de "codigoSefaz"): o tsc recusa.
    const inventado: ExtrasDoErro = { codigo: '221' }
    expect(inventado).toBeDefined() // idem: o teste de verdade é o typecheck

    // @ts-expect-error — prazoEncerrado é sim/não (boolean), não texto: o tsc recusa.
    const prazoComTexto: ExtrasDoErro = { prazoEncerrado: 'sim' }
    expect(prazoComTexto).toBeDefined() // idem
  })

  it('cada campo tem o tipo certo (sem precisar de "typeof" no caso de uso)', () => {
    // motivoLocal é a união dos motivos conhecidos (ou ausente).
    expectTypeOf<ExtrasDoErro['motivoLocal']>().toEqualTypeOf<MotivoLocal | undefined>()
    // Código e motivo da Sefaz: texto, null ou ausente. Por isso "?? null" basta no caso de uso.
    expectTypeOf<ExtrasDoErro['codigoSefaz']>().toEqualTypeOf<string | null | undefined>()
    expectTypeOf<ExtrasDoErro['motivo']>().toEqualTypeOf<string | null | undefined>()
    // Os números usados da inutilização já são uma lista de números.
    expectTypeOf<ExtrasDoErro['numerosUsados']>().toEqualTypeOf<number[] | undefined>()
  })
})
