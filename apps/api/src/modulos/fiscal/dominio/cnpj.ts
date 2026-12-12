// ============================================================================
// Regra do CNPJ nesta fase (fiscal FIS-02 §6.1): 14 DÍGITOS, sempre como TEXTO.
//
// Por que texto: como número JSON, "01234567000189" perde o zero da frente e
// vira outro CNPJ. Não conferimos os dígitos verificadores (quem valida de
// verdade é a NotaBig).
//
// Premissa DV-23: o CNPJ alfanumérico (letras nas 12 primeiras posições) ainda
// é recusado aqui; foi perguntado à NotaBig se ela aceita. Trocar a regra
// depois é mexer só neste arquivo.
// ============================================================================

export const PADRAO_DO_CNPJ = /^\d{14}$/

export function ehCnpjValido(valor: unknown): valor is string {
  return typeof valor === 'string' && PADRAO_DO_CNPJ.test(valor)
}
