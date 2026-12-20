// ============================================================================
// A linha de log de cada chamada à NotaBig (fiscal FIS-01 §6.11).
//
// UMA linha por chamada, sem token, chave, corpo nem URL completa (só o "padrão"
// da rota) e com o CNPJ mascarado.
// ============================================================================
// Logger: o registrador de logs (pino), que escreve cada linha em JSON.
import type { Logger } from 'pino'
// mascararCnpj: 11222333000181 → 11**********81 (CNPJ inteiro nunca vai para o log).
import { mascararCnpj } from '../../../dominio/pedido'
// O pedido que gerou a chamada (de onde saem a rota, o método e os ids).
import type { PedidoParaANotabig } from './tipos'

// Escreve a linha. Nível: info no sucesso e nas recusas comuns; warn quando o problema é
// nosso ou de limite (401, 403, 404, 429) ou num 5xx devolvido (uma recusa definitiva, ex.:
// prazo de cancelamento); error quando é INCERTO.
export function registrarChamada(
  logger: Logger, //                    para onde a linha vai
  pedido: PedidoParaANotabig, //        o pedido feito
  status: number | null, //             o status HTTP (null = a NotaBig nem respondeu)
  desfecho: string, //                  SUCESSO, RECUSADO ou INCERTO
  inicio: number, //                    quando a chamada começou (performance.now()), para a duração
  mais: Record<string, unknown> = {}, // campos a mais desta linha (motivo, tamanho do arquivo...)
): void {
  // Copia os extras do pedido para não alterar o objeto de quem chamou.
  const extras = { ...pedido.extrasDoLog }
  // Se veio um CNPJ nos extras, ele vai mascarado.
  if (typeof extras.cnpj === 'string') extras.cnpj = mascararCnpj(extras.cnpj)
  // Os extras vêm PRIMEIRO: assim um extra nunca troca um campo padrão da linha (ex.: "status").
  const linha = {
    ...extras,
    tipo: 'notabig', //                                     marca para filtrar estas linhas no log
    metodo: pedido.metodo, //                               GET ou POST
    rota: pedido.rotaParaOLog, //                           o padrão da rota, sem dados
    status, //                                              o status HTTP
    desfecho, //                                            SUCESSO, RECUSADO ou INCERTO
    duracaoMs: Math.round(performance.now() - inicio), //  quanto tempo a chamada levou
    requisicaoId: pedido.requisicaoId, //                   o id da requisição na plataforma
    idNaNotabig: pedido.idDaRequisicao, //                  o X-Request-Id enviado
    quem: pedido.quem, //                                   quem pediu (admin ou licença)
    ...mais, //                                             os campos a mais vêm por último
  }
  // Escolhe o nível do log pelo desfecho e pelo status.
  if (desfecho === 'INCERTO') logger.error(linha, 'notabig: sem resposta confiável')
  else if (status === 401 || status === 403 || status === 404 || status === 429) logger.warn(linha, 'notabig: recusa da plataforma')
  else if (status !== null && status >= 500) logger.warn(linha, 'notabig: erro devolvido pela NotaBig')
  else logger.info(linha, 'notabig: chamada')
}
