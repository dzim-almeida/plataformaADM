// Testes do atalho casoDeUso (ADR-007 da arquitetura).
// Monta um módulo Nest de verdade, só para os testes, e confere que o caso de uso
// nasce com as dependências certas, na ordem do construtor.
import { describe, it, expect } from 'vitest' // ferramentas do Vitest
import { Module } from '@nestjs/common' // para declarar um módulo Nest de teste
import { Test } from '@nestjs/testing' // monta o módulo de teste
import { casoDeUso } from '../caso-de-uso' // a peça testada

// Dois tokens de porta, como os módulos fazem (ex.: RELOGIO, DIARIO).
const PORTA_A = Symbol('PortaA') // o Nest entrega uma interface por um nome (Symbol)
const PORTA_B = Symbol('PortaB') // outro nome, outra porta

// Um caso de uso "dependente": recebe outro caso de uso pronto (como EmitirNota recebe ConfirmarNota).
class Ajudante {
  nome = 'ajudante' // só para o teste reconhecer o objeto
}

// O caso de uso de teste: só guarda o que recebeu, para o teste conferir.
class FazerAlgo {
  // A ORDEM dos parâmetros é a ordem da lista passada ao casoDeUso.
  constructor(
    readonly a: string, //          vem de PORTA_A
    readonly b: number, //          vem de PORTA_B
    readonly ajudante: Ajudante, // vem da classe Ajudante
  ) {}
}

describe('casoDeUso', () => {
  it('1. devolve a "receita" do Nest: provide = a classe, inject = as dependências na ordem dada', () => {
    const receita = casoDeUso(FazerAlgo, [PORTA_A, PORTA_B, Ajudante]) // monta a receita
    expect(receita).toMatchObject({ provide: FazerAlgo, inject: [PORTA_A, PORTA_B, Ajudante] }) // nome e ordem
  })

  it('2. o Nest cria o caso de uso com as dependências na ordem do construtor', async () => {
    // Um módulo Nest só para o teste: as portas com valores fixos, o ajudante e o caso de uso.
    @Module({
      providers: [
        { provide: PORTA_A, useValue: 'valor-a' }, // a porta A entrega um texto
        { provide: PORTA_B, useValue: 42 }, //       a porta B entrega um número
        casoDeUso(Ajudante, []), //                  um caso de uso sem dependências
        casoDeUso(FazerAlgo, [PORTA_A, PORTA_B, Ajudante]), // o caso de uso testado
      ],
    })
    class ModuloDeTeste {}

    const modulo = await Test.createTestingModule({ imports: [ModuloDeTeste] }).compile() // o Nest monta tudo
    const fazerAlgo = modulo.get(FazerAlgo) // pede o caso de uso pronto
    expect(fazerAlgo).toBeInstanceOf(FazerAlgo) // é a classe certa
    expect([fazerAlgo.a, fazerAlgo.b]).toEqual(['valor-a', 42]) // cada porta no parâmetro certo
    expect(fazerAlgo.ajudante).toBe(modulo.get(Ajudante)) // recebeu o MESMO Ajudante que o Nest criou
  })
})
