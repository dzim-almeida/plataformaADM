// ============================================================================
// Atalho para registrar um caso de uso no Nest (ADR-007 da arquitetura).
//
// Antes estava copiado em backup.module.ts e fiscal.module.ts. Mora na
// plataforma, numa pasta própria da MONTAGEM dos módulos (os *.module.ts), e
// não em plataforma/nucleo/, porque usa um tipo do Nest (Provider): o nucleo/
// só aceita interfaces e funções puras.
//
// Quem usa é só o *.module.ts de cada módulo (a camada "aplicacao" continua sem
// importar nada daqui: a regra "aplicacao-sem-infra" recusaria).
// ============================================================================
import type { Provider } from '@nestjs/common' // só o tipo da "receita" que o Nest usa para criar objetos

// Uma dependência que o Nest sabe entregar: um token (Symbol, ex.: RELOGIO) ou uma classe (ex.: ConfirmarNota).
// "abstract new (...)" aceita qualquer classe, até as que recebem parâmetros no construtor.
export type DependenciaDoNest = symbol | (abstract new (...args: never[]) => unknown)

// "Para criar <Classe>, chame new Classe(...) com estas dependências, nesta ordem."
// A ordem de "dependencias" é a ordem dos parâmetros do construtor do caso de uso.
export function casoDeUso<T>(Classe: new (...args: never[]) => T, dependencias: DependenciaDoNest[]): Provider {
  // Devolve a "receita" que o Nest usa para criar o objeto.
  return {
    provide: Classe, //                                          o nome pelo qual o caso de uso será pedido
    useFactory: (...portas: never[]) => new Classe(...portas), // cria a classe com as portas recebidas
    inject: dependencias, //                                      quais portas o Nest deve entregar, nesta ordem
  }
}
