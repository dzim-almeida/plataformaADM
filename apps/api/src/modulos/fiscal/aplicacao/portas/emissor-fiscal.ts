// ============================================================================
// Porta: o emissor fiscal (fiscal FIS-03 §6.2; a FIS-04 acrescenta emitir e
// consultar). É a ÚNICA porta de saída para a NotaBig na emissão.
// ============================================================================
import type { Ambiente } from '../../dominio/ambiente'
import type { Modelo } from '../../dominio/tipo-documento'
import type { Contexto } from './consulta-do-token'

// O pedido de nota como a NotaBig recebe (entrada no formato DELA: snake_case).
// Só tipamos o que a plataforma confere; o resto passa adiante sem mexer.
// "[campo: string]: unknown" = "pode ter outros campos, de qualquer tipo".
export type PedidoDeNota = {
  ref?: string //  obrigatória na emissão, opcional na conferência
  ambiente: Ambiente
  modelo: Modelo
  numero: number
  serie: number
  emitente: { cnpj: string; [campo: string]: unknown }
  [campo: string]: unknown
}

// O resultado da conferência, já nos NOSSOS nomes (a infra traduz).
export type Conferencia = {
  confere: boolean
  modelo: number
  chave: string //                   muda a cada chamada
  xml: string //                     nota SEM assinatura; nunca vai para o log
  itens: unknown[] //                estrutura da NotaBig com as chaves em camelCase
  totais: Record<string, unknown> // idem
}

export interface EmissorFiscal {
  // Não grava, não reserva número, não vai à Sefaz. Lança ErroDoProvedor se a NotaBig recusar.
  conferir(pedido: Contexto & { pedido: PedidoDeNota }): Promise<Conferencia>
}
