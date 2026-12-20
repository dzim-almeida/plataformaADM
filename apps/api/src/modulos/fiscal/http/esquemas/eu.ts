// ============================================================================
// Schema da rota GET /v2/fiscal/eu (fiscal FIS-01 §6.9).
// ============================================================================

// z: a biblioteca Zod, que descreve o formato esperado de cada campo.
import { z } from 'zod'

// GET /v2/fiscal/eu — de quem é o token da plataforma na NotaBig e quando vence.
export const respostaDoEu = z.object({
  id: z.number().int(),
  nome: z.string(),
  permissoes: z.array(z.string()).describe('TODAS as permissões do token, na ordem da NotaBig (ex.: nfe:emitir)'),
  tokenVenceEm: z.string().describe('Vencimento do token, ISO 8601'),
  aviso: z.string().nullable().describe('Texto quando o token vence em FISCAL_AVISO_VENCIMENTO_DIAS dias ou menos; senão null'),
})
