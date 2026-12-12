// ============================================================================
// Schemas Zod das rotas /v2/fiscal (fiscal FIS-01 §6.9; FIS-02 a FIS-04
// acrescentam os seus).
//
// SAÍDA: documentam a resposta no OpenAPI. São FECHADOS e com os NOSSOS nomes
// (camelCase, PT-BR): um campo novo que a NotaBig criar não aparece até ser
// acrescentado aqui (regra api-contract §8).
// ============================================================================
import { z } from 'zod'

// GET /v2/fiscal/eu — de quem é o token da plataforma na NotaBig e quando vence.
export const respostaDoEu = z.object({
  id: z.number().int(),
  nome: z.string(),
  permissoes: z.array(z.string()).describe('TODAS as permissões do token, na ordem da NotaBig (ex.: nfe:emitir)'),
  tokenVenceEm: z.string().describe('Vencimento do token, ISO 8601'),
  aviso: z.string().nullable().describe('Texto quando o token vence em FISCAL_AVISO_VENCIMENTO_DIAS dias ou menos; senão null'),
})
