// ============================================================================
// Formatos (Zod) das rotas /v2/erp da licença (licença SPEC-07 §4).
// ENTRADA: o pipe global confere o corpo; fora do formato vira 422 com a lista de campos.
// SAÍDA: serve para documentar a resposta no OpenAPI. As datas saem como texto ISO 8601.
// ============================================================================
import { createZodDto } from 'nestjs-zod'
import { z } from 'zod'

// Texto obrigatório, sem espaços nas pontas. A mesma mensagem para "não veio" e "veio vazio".
const texto = (mensagem: string) => z.string({ error: mensagem }).trim().min(1, mensagem).max(255, 'Texto longo demais.')
const chave = texto('Informe a chave de ativação.')
const hwid = texto('Informe a identificação da máquina.') // obrigatório no /v2 (D-11): sem ele, não ocuparia vaga

// ── Entradas ─────────────────────────────────────────────────────────────────
export class PedidoDeConexaoDto extends createZodDto(
  z.object({ chave, hwid, nomeComputador: z.string().trim().max(255, 'Texto longo demais.').optional() }), // o nome é só para as pessoas lerem
) {}
export class PedidoDeValidacaoDto extends createZodDto(z.object({ chave, hwid })) {}

// ── Saídas (documentação) ────────────────────────────────────────────────────
const data = z.iso.datetime()

// O que o conectar e o validar têm em comum. A chave de ativação nunca volta na resposta.
const tokenDaLicenca = z.object({
  licencaId: z.string(),
  limite: z.number().int().describe('Quantos computadores podem ficar conectados ao mesmo tempo'),
  venceEm: data.nullable(),
  token: z.string().describe('Token RS256 da licença: vai no cabeçalho Authorization das outras rotas'),
  proximaValidacaoEm: data,
  gracePeriodDias: z.number().int(),
  emCarencia: z.boolean(),
  dataLimiteCarencia: data.nullable(),
  diasRestantes: z.number().int().nullable(),
  diasRestantesCarencia: z.number().int().nullable(),
})
export const respostaDaConexao = tokenDaLicenca.extend({ reconexao: z.boolean() })
export const respostaDaValidacao = tokenDaLicenca.extend({
  status: z.enum(['ATIVA', 'SUSPENSA', 'REVOGADA', 'VENCIDA', 'BLOQUEADA', 'AGUARDANDO']),
  isTrial: z.boolean(),
})
export const respostaDoHeartbeat = z.object({ ok: z.literal(true) })
export const respostaDoEncerramento = z.object({ encerrada: z.literal(true) })
export const respostaDaChavePublica = z.object({ chavePublicaPem: z.string() })
