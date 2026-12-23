// ============================================================================
// Os corpos das rotas antigas da licença, COPIADOS de packages/schemas/src/licenca/licenca.schema.ts.
// Cópia porque o apps/api compilado não carrega o pacote do legado. O teste
// esquemas-da-licenca-do-legado.test.ts confere a cópia contra o original, inclusive as mensagens do Zod.
// Não "melhore" nada aqui: o ERP instalado depende destes formatos.
// ============================================================================
import { z } from 'zod'

export const conectarSchema = z.object({
  chave: z.string().min(1),
  hwid: z.string().optional(), //                          a rota antiga aceita sem (D-11)
  nomeComputador: z.string().trim().max(100).optional(), // só para as pessoas lerem
})

export const desconectarSchema = z.object({
  chave: z.string().min(1),
  hwid: z.string().optional(),
})

export const heartbeatSchema = z.object({
  licencaId: z.string().uuid(),
  hwid: z.string().optional(),
  totalUsuarios: z.number().int().min(0).optional(), // aceito e ignorado, como no legado
})

export const validarSchema = z.object({
  chave: z.string().min(1),
  hwid: z.string().optional(),
})
