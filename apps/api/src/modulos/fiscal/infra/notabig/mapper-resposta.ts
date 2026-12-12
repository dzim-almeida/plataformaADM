// ============================================================================
// Leitura das respostas 2xx da NotaBig (fiscal FIS-01 §6.6; FIS-02 a FIS-04
// acrescentam as suas).
//
// Confere com Zod o corpo que chegou, AINDA com os nomes da NotaBig
// (snake_case), e devolve o tipo da porta com os NOSSOS nomes (camelCase, PT-BR,
// regra api-contract §4). É o único lugar que conhece os nomes de resposta da
// NotaBig: se ela mudar um nome, só este arquivo muda.
// ============================================================================
import { z } from 'zod'
import { ErroDoProvedor } from '../../dominio/erros'
import type { IdentidadeDoToken } from '../../aplicacao/portas/consulta-do-token'

// O formato mínimo que esperamos do GET /eu, nos nomes DA NOTABIG.
// "looseObject" aceita campos novos da NotaBig sem falhar; eles só não chegam à nossa resposta.
const respostaDoEu = z.looseObject({
  id: z.number().int(),
  nome: z.string(),
  permissoes: z.array(z.string()), //                  TODAS, na ordem da NotaBig
  token_vence_em: z.iso.datetime({ offset: true }), // data e hora ISO 8601 COM fuso
})

// Resposta fora do formato → INCERTO, que vira 503 NOTABIG_RESPOSTA_INESPERADA.
// A mensagem leva só os CAMINHOS dos campos que falharam, nunca os valores recebidos.
export function respostaForaDoFormato(erro: z.ZodError, status: number, id: string): ErroDoProvedor {
  const caminhos = erro.issues.map(problema => problema.path.join('.') || '(corpo)')
  return new ErroDoProvedor('INCERTO', `resposta fora do formato: ${[...new Set(caminhos)].join(', ')}`, status, [], {}, id)
}

// GET /eu: lê a resposta da NotaBig e devolve no NOSSO formato.
export function lerIdentidadeDoToken(status: number, corpo: unknown, id: string): IdentidadeDoToken {
  const lido = respostaDoEu.safeParse(corpo)
  if (!lido.success) throw respostaForaDoFormato(lido.error, status, id)
  // Tradução campo a campo: snake_case da NotaBig → camelCase nosso. Campo extra fica de fora.
  return { id: lido.data.id, nome: lido.data.nome, permissoes: lido.data.permissoes, tokenVenceEm: lido.data.token_vence_em }
}

// "valor_total" → "valorTotal": cada "_x" vira "X".
function paraCamelCase(chave: string): string {
  return chave.replace(/_([a-zA-Z0-9])/g, (_trecho, letra: string) => letra.toUpperCase())
}

// Conversão GENÉRICA, para as estruturas que a NotaBig devolve sem formato fechado
// (ex.: os "itens" e "totais" da conferência, FIS-03). Troca recursivamente as CHAVES
// dos objetos; os VALORES (textos, números) não mudam.
export function chavesEmCamelCase(valor: unknown): unknown {
  if (Array.isArray(valor)) return valor.map(chavesEmCamelCase)
  if (typeof valor === 'object' && valor !== null)
    return Object.fromEntries(Object.entries(valor).map(([chave, dentro]) => [paraCamelCase(chave), chavesEmCamelCase(dentro)]))
  return valor
}
