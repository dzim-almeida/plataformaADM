// ============================================================================
// Módulo Nest da licença (fase 5 em construção; licença SPEC-01).
//
// Oferece a LEITURA das tabelas do legado (LeituraDaLicenca) e uma única escrita
// (ServidorDaLicenca), para que o backup e o fiscal não tenham SQL da licença.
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
// A implementação que grava o servidor da loja na tabela do legado.
import { ServidorDaLicencaSql } from './infra/legado/servidor-da-licenca-sql'
// O nome (token) pelo qual o relógio deste módulo é pedido ao Nest.
import { RELOGIO } from './tokens'

// O "token" da porta: um nome único pelo qual outro módulo pede a LeituraDaLicenca ao Nest.
// (Interfaces do TypeScript somem quando o código roda; por isso o Nest precisa de um Symbol.)
export const LEITURA_DA_LICENCA = Symbol('LeituraDaLicenca')
// O token da porta de escrita: só quem o pedir recebe o poder de gravar o servidor da loja.
export const SERVIDOR_DA_LICENCA = Symbol('ServidorDaLicenca')

@Module({
  providers: [
    // O relógio: a leitura precisa saber que horas são para descartar os módulos extras já vencidos.
    { provide: RELOGIO, useClass: RelogioDoSistema },
    // Quando alguém pedir LEITURA_DA_LICENCA, o Nest cria um LicencasSql com o banco e o relógio.
    // "inject" lista o que entregar à função, na mesma ordem dos parâmetros dela.
    { provide: LEITURA_DA_LICENCA, useFactory: (banco: BancoDeDados, relogio: Relogio) => new LicencasSql(banco, relogio), inject: [BancoDeDados, RELOGIO] },
    // Quando alguém pedir SERVIDOR_DA_LICENCA, o Nest cria a escrita com o banco.
    { provide: SERVIDOR_DA_LICENCA, useFactory: (banco: BancoDeDados) => new ServidorDaLicencaSql(banco), inject: [BancoDeDados] },
  ],
  // "exports" deixa os módulos que importarem o LicencaModule pedirem estes tokens.
  exports: [LEITURA_DA_LICENCA, SERVIDOR_DA_LICENCA],
})
// A classe fica vazia: quem trabalha é o decorator @Module acima.
export class LicencaModule {}
