// ============================================================================
// Textos do "aviso" de vencimento (fiscal FIS-01 §6.8; a FIS-02 acrescenta o
// aviso do certificado).
//
// Função pura: recebe os dias que faltam (já calculados pelo caso de uso, com
// o relógio) e o limite configurado (FISCAL_AVISO_VENCIMENTO_DIAS), e devolve
// o texto para a pessoa ler — ou null quando ainda não há o que avisar.
// ============================================================================

// Aviso do token da NotaBig. O token vence em até 90 dias e não se renova sozinho.
export function avisoDoToken(diasAteVencer: number, limiteDeAviso: number): string | null {
  // Longe do vencimento: a resposta leva "aviso: null" (a api-contract pede null, não texto vazio).
  if (diasAteVencer > limiteDeAviso) return null
  // Já venceu (na prática a NotaBig já responderia 401 antes de chegar aqui).
  if (diasAteVencer < 0) return 'O token da NotaBig venceu. Gere um token novo.'
  if (diasAteVencer === 0) return 'O token da NotaBig vence hoje. Providencie a troca.'
  // "1 dia" no singular; o resto no plural.
  const quando = diasAteVencer === 1 ? '1 dia' : `${diasAteVencer} dias`
  return `O token da NotaBig vence em ${quando}. Providencie a troca.`
}
