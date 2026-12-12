// ============================================================================
// Porta: o relógio do fiscal (cópia da porta do backup; cada módulo tem a sua,
// porque um módulo não importa porta de outro).
//
// Os casos de uso pedem a hora por aqui em vez de chamar new Date(). Nos testes
// entra um relógio parado numa data escolhida: os avisos de vencimento ficam previsíveis.
// ============================================================================

export interface Relogio {
  agora(): Date
}
