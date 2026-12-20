// ============================================================================
// O contexto de uma chamada do fiscal: o que toda chamada à NotaBig (e todo
// caso de uso) leva junto para ligar os logs e registrar quem pediu.
//
// Morava em aplicacao/portas/consulta-do-token.ts, mas não é de uma porta só:
// quase todos os casos de uso e portas usam. Por isso ganhou arquivo próprio
// na fase 4 da refatoração (o conteúdo não mudou).
// ============================================================================

// O que toda chamada à NotaBig leva: o id que liga os logs e quem pediu (para a trilha).
export interface Contexto {
  idDaRequisicao: string //      UUID que vai no X-Request-Id da NotaBig (já normalizado)
  requisicaoId: string | null // o id da requisição na plataforma (pode não ser UUID), para o log
  quem: string | null //         id do admin (token do painel) OU id da licença (token do ERP, FIS-09); null em teste
}
