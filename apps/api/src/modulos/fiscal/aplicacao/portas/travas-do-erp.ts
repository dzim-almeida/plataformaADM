// ============================================================================
// As duas travas do ERP contra nota em dobro (fiscal FIS-13): a idempotência pelo
// cabeçalho X-Idempotency-Key e a assinatura da venda. Implementação das duas:
// infra/prisma/travas-do-erp-prisma.ts.
// ============================================================================

// ----------------------------------------------------------------------------
// Parte 1. IdempotenciaDoErp: a trava do X-Idempotency-Key (antes em idempotencia-do-erp.ts).
// ----------------------------------------------------------------------------
// Porta: a "segunda trava" do ERP, o cabeçalho X-Idempotency-Key (fiscal FIS-13 §5.1).
// A implementação (infra/prisma/travas-do-erp-prisma.ts, Parte 1) usa a tabela fiscal.idempotencia_do_erp.
export type OperacaoIdempotente = 'EMISSAO' | 'INUTILIZACAO'

export type RespostaGravada = {
  licencaId: string
  chave: string
  operacao: OperacaoIdempotente
  ref: string //        a ref da nota, ou a faixa ("s1-20-25") na inutilização
  resultado: unknown // o resultado NEUTRO (nossos nomes); o adaptador do ERP o traduz ao ler
}

export interface IdempotenciaDoErp {
  buscar(licencaId: string, chave: string): Promise<RespostaGravada | null>
  // Grava. Se a chave já existe (outra chamada gravou agora), não troca nada e devolve o que já estava.
  gravar(resposta: RespostaGravada): Promise<RespostaGravada>
}

// ----------------------------------------------------------------------------
// Parte 2. AssinaturasDasNotas: a trava da mesma venda em dobro (antes em assinaturas-das-notas.ts).
// ----------------------------------------------------------------------------
// ============================================================================
// Porta: assinaturas das notas já aceitas, para barrar a mesma venda em dobro (fiscal FIS-13 §6.4).
// Implementação: infra/prisma/travas-do-erp-prisma.ts (Parte 2) (tabela fiscal.assinatura_da_nota).
// ============================================================================
export type AssinaturaDaNota = { licencaId: string; assinatura: string; ref: string; ambiente: number; criadaEm: Date }

export interface AssinaturasDasNotas {
  // Uma nota aceita com esta assinatura, nesta licença e ambiente, com ref DIFERENTE e criada depois de "desde".
  buscarRecente(filtro: { licencaId: string; assinatura: string; ambiente: number; refDiferenteDe: string; desde: Date }): Promise<AssinaturaDaNota | null>
  gravar(assinatura: AssinaturaDaNota): Promise<void>
}
