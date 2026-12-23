// ============================================================================
// "A carência ainda vale?" (licença SPEC-05 §6.2; acordo D-09).
//
// Carência = uns dias a mais depois do vencimento, que a loja ganha quando a cobrança no cartão falha.
// Esta é a ÚNICA conta de carência do módulo: o guard do /v2, o conectar, o validar, o heartbeat e o
// cálculo do token usam esta função.
// ============================================================================

// "carenciaAte" é a data limite gravada na licença (null = não tem carência). "agora" vem de fora.
// "carenciaAte is Date" avisa ao TypeScript: quando a resposta é true, a data com certeza existe.
export function carenciaVigente(carenciaAte: Date | null, agora: Date): carenciaAte is Date {
  return carenciaAte !== null && carenciaAte > agora // no instante exato do fim, já não vale (como no legado)
}
