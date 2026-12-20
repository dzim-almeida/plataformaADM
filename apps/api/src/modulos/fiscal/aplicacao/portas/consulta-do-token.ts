// ============================================================================
// Porta: "quem é este token?" — o GET /eu da NotaBig (fiscal FIS-01 §6.7).
//
// Uma PORTA é uma interface: o caso de uso diz o que precisa, e a infra
// (infra/notabig/token-notabig.ts) implementa. Nos testes entra uma versão em
// memória. Os tipos já vêm nos NOSSOS nomes (camelCase): quem traduz os nomes
// da NotaBig é a infra.
// ============================================================================

// O contexto da chamada (id da requisição e quem pediu) agora mora em aplicacao/contexto.ts.
import type { Contexto } from '../contexto'

// A identidade do token da plataforma na NotaBig.
export type IdentidadeDoToken = {
  id: number
  nome: string
  permissoes: string[] // TODAS as permissões, na ordem em que a NotaBig devolveu
  tokenVenceEm: string // data e hora ISO 8601
}

export interface ConsultaDoToken {
  // Lança ErroDoProvedor quando a NotaBig não responde 2xx (o caso de uso traduz).
  buscar(contexto: Contexto): Promise<IdentidadeDoToken>
}
