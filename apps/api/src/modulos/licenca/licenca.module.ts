// ============================================================================
// Módulo Nest da licença (fase 5 em construção; licença SPEC-01).
//
// Oferece a LEITURA das tabelas do legado (LeituraDaLicenca) e uma única escrita
// (ServidorDaLicenca), para que o backup e o fiscal não tenham SQL da licença.
// Também registra o guard GLOBAL que autoriza as rotas do ERP no /v2 (SPEC-03).
// Não tem rotas (as do ERP ficam no licenca-do-erp.module.ts), nem schema próprio ainda (os dados continuam no
// "public": acordo D-02).
// ============================================================================
// "Module" é o decorator que transforma a classe num módulo do Nest.
import { Module } from '@nestjs/common'
// "APP_GUARD" é o nome especial do Nest para um guard que vale no app INTEIRO.
import { APP_GUARD } from '@nestjs/core'
// A classe que conversa com o PostgreSQL (vem do BancoModule, que é global).
import { BancoDeDados } from '../../plataforma/banco/banco-de-dados'
// A porta comum do relógio (só o tipo) e o relógio de verdade, único para todos os módulos (ADR-007).
import type { Relogio } from '../../plataforma/nucleo/relogio'
import { RelogioDoSistema } from '../../plataforma/tempo/relogio-do-sistema'
// O atalho que registra um caso de uso no Nest com as portas que ele pede.
import { casoDeUso } from '../../plataforma/montagem/caso-de-uso'
// O caso de uso e o guard que conferem a licença em toda rota do ERP no /v2.
import { VerificarAutorizacaoDoErp } from './aplicacao/verificar-autorizacao-do-erp'
import { AutorizacaoDoErpGuard } from './http/autorizacao-do-erp.guard'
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
    // O caso de uso com o cache de 30 segundos. O Nest cria UM só, dividido por todas as requisições.
    casoDeUso(VerificarAutorizacaoDoErp, [LEITURA_DA_LICENCA, RELOGIO]),
    // O guard global. Os APP_GUARD rodam na ordem em que os módulos são importados: por isso o app.module.ts
    // importa o SegurancaModule (que preenche o req.erp) ANTES deste módulo.
    { provide: APP_GUARD, useClass: AutorizacaoDoErpGuard },
  ],
  // "exports" deixa os módulos que importarem o LicencaModule pedirem estes tokens.
  // O RELOGIO é só para o licenca-do-erp.module.ts, aqui do lado: o index.ts não o entrega a ninguém de fora.
  exports: [LEITURA_DA_LICENCA, SERVIDOR_DA_LICENCA, RELOGIO],
})
// A classe fica vazia: quem trabalha é o decorator @Module acima.
export class LicencaModule {}
