// ============================================================================
// Módulo Nest da licença (fase 5 em construção; licença SPEC-01).
//
// Por enquanto só oferece LEITURA das tabelas do legado (LeituraDaLicenca), para
// que o backup e o fiscal não tenham cada um o seu SQL da licença.
// Não tem rotas, nem schema próprio ainda (os dados continuam no "public": acordo D-02).
// ============================================================================
// "Module" é o decorator que transforma a classe num módulo do Nest.
import { Module } from '@nestjs/common'
// A classe que conversa com o PostgreSQL (vem do BancoModule, que é global).
import { BancoDeDados } from '../../plataforma/banco/banco-de-dados'
// A porta comum do relógio (só o tipo) e o relógio de verdade, único para todos os módulos (ADR-007).
import type { Relogio } from '../../plataforma/nucleo/relogio'
import { RelogioDoSistema } from '../../plataforma/tempo/relogio-do-sistema'
// A implementação que lê as tabelas do legado.
import { LicencasSql } from './infra/legado/licencas-sql'
// O nome (token) pelo qual o relógio deste módulo é pedido ao Nest.
import { RELOGIO } from './tokens'

// O "token" da porta: um nome único pelo qual outro módulo pede a LeituraDaLicenca ao Nest.
// (Interfaces do TypeScript somem quando o código roda; por isso o Nest precisa de um Symbol.)
export const LEITURA_DA_LICENCA = Symbol('LeituraDaLicenca')

@Module({
  providers: [
    // O relógio: a leitura precisa saber que horas são para descartar os módulos extras já vencidos.
    { provide: RELOGIO, useClass: RelogioDoSistema },
    // Quando alguém pedir LEITURA_DA_LICENCA, o Nest cria um LicencasSql com o banco e o relógio.
    // "inject" lista o que entregar à função, na mesma ordem dos parâmetros dela.
    { provide: LEITURA_DA_LICENCA, useFactory: (banco: BancoDeDados, relogio: Relogio) => new LicencasSql(banco, relogio), inject: [BancoDeDados, RELOGIO] },
  ],
  // "exports" deixa os módulos que importarem o LicencaModule pedirem este token.
  exports: [LEITURA_DA_LICENCA],
})
// A classe fica vazia: quem trabalha é o decorator @Module acima.
export class LicencaModule {}
