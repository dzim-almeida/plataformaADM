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
