// ============================================================================
// Os "tokens" das portas internas da licença (licença SPEC-01), no mesmo padrão de
// backup/tokens.ts e fiscal/tokens.ts.
//
// Um token é só um nome único (Symbol) pelo qual se pede uma interface ao Nest: as
// interfaces do TypeScript somem quando o código roda, então o Nest precisa de outro "nome".
//
// Este arquivo não importa nada: qualquer peça do módulo pode importá-lo sem criar ciclo.
// (O LEITURA_DA_LICENCA continua no licenca.module.ts, de onde o index.ts já o exporta.)
// ============================================================================

// Que horas são (a porta Relogio de plataforma/nucleo/); nos testes, um relógio parado.
export const RELOGIO = Symbol('RelogioDaLicenca')

// O que as rotas do ERP leem e gravam (a porta LicencasDoErp, SPEC-06): licença, vagas e marcas.
export const LICENCAS_DO_ERP = Symbol('LicencasDoErp')
// Quem assina o token da licença com a chave RSA (a porta AssinadorDeToken).
export const ASSINADOR_DE_TOKEN = Symbol('AssinadorDeToken')
// O diário (log) das tarefas agendadas (a porta Diario de plataforma/nucleo/; SPEC-09).
export const DIARIO = Symbol('DiarioDaLicenca')
// O sorteio de bytes para chaves de ativação novas (a porta FonteDeBytes).
export const FONTE_DE_BYTES = Symbol('FonteDeBytes')
