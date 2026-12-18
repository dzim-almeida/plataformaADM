// ============================================================================
// Módulo Nest da licença — EMBRIÃO (fase 2 do plano de refatoração).
//
// Por enquanto só oferece LEITURA das tabelas do legado (LeituraDaLicenca), para
// que backup (e, na fase 5, fiscal) não tenham cada um o seu SQL da licença.
// Não tem rotas, nem casos de uso, nem schema próprio ainda.
// ============================================================================
// "Module" é o decorator que transforma a classe num módulo do Nest.
import { Module } from '@nestjs/common'
// A classe que conversa com o PostgreSQL (vem do BancoModule, que é global).
import { BancoDeDados } from '../../plataforma/banco/banco-de-dados'
// A implementação que lê as tabelas do legado.
import { LicencasSql } from './infra/legado/licencas-sql'

// O "token" da porta: um nome único pelo qual outro módulo pede a LeituraDaLicenca ao Nest.
// (Interfaces do TypeScript somem quando o código roda; por isso o Nest precisa de um Symbol.)
export const LEITURA_DA_LICENCA = Symbol('LeituraDaLicenca')

@Module({
  providers: [
    // Quando alguém pedir LEITURA_DA_LICENCA, o Nest cria um LicencasSql com o banco.
    { provide: LEITURA_DA_LICENCA, useFactory: (banco: BancoDeDados) => new LicencasSql(banco), inject: [BancoDeDados] },
  ],
  // "exports" deixa os módulos que importarem o LicencaModule pedirem este token.
  exports: [LEITURA_DA_LICENCA],
})
// A classe fica vazia: quem trabalha é o decorator @Module acima.
export class LicencaModule {}
