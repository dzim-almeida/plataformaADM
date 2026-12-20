// ============================================================================
// Monta o que vai na chamada à NotaBig: a URL completa, os cabeçalhos e o tempo máximo.
//
// Antes da fase 4 da refatoração, o "enviar" e o "baixar" do cliente repetiam este
// código. Agora os dois chamam esta função, e a regra mora num lugar só.
// ============================================================================
// O pedaço da configuração que o cliente usa (URL base, token, chave de teste e tempo máximo).
import type { ConfiguracaoDoCliente } from './tipos'

// O que a função precisa saber do pedido para montar a chamada.
export interface DadosDaChamada {
  caminho: string //           o caminho já codificado, ex.: '/certificados/11222333000181'
  idDaRequisicao: string //    o UUID que vai no X-Request-Id
  aceitar: string //           o valor do cabeçalho Accept (JSON, XML ou PDF)
  comCorpoJson: boolean //     true quando o pedido leva um corpo JSON (o POST): aí vai o Content-Type
}

// O resultado: tudo o que o "fetch" precisa, menos o método e o corpo.
export interface ChamadaMontada {
  url: string //                          a URL completa (base + caminho)
  cabecalhos: Record<string, string> //   os cabeçalhos do pedido (o token vai SÓ aqui, nunca no log)
  sinal: AbortSignal //                   o "cronômetro": desiste depois do tempo máximo
}

// Monta a chamada. Lança um Error comum (bug, vira 500) se a configuração estiver faltando.
export function montarChamada(config: ConfiguracaoDoCliente, dados: DadosDaChamada): ChamadaMontada {
  // Pega a URL base e o token da configuração, com nomes curtos.
  const { NOTABIG_URL_BASE: urlBase, NOTABIG_TOKEN: token } = config
  // Os casos de uso conferem a configuração antes (exigirNotabigConfigurada). Chegar aqui sem ela é bug.
  if (!urlBase || !token) throw new Error('cliente da NotaBig chamado sem NOTABIG_URL_BASE/NOTABIG_TOKEN')

  // Cabeçalhos do pedido, na mesma ordem de antes.
  const cabecalhos: Record<string, string> = {
    Authorization: `Bearer ${token}`, //       o token da plataforma na NotaBig
    'X-Request-Id': dados.idDaRequisicao, //  o id que liga o nosso log ao log da NotaBig
    Accept: dados.aceitar, //                  o formato que esperamos de volta
  }
  // A chave do ambiente de teste só vai quando está configurada (em produção fica vazia).
  if (config.NOTABIG_CHAVE_TESTE) cabecalhos['X-Chave-Teste'] = config.NOTABIG_CHAVE_TESTE
  // Quem manda um corpo JSON avisa o formato dele.
  if (dados.comCorpoJson) cabecalhos['Content-Type'] = 'application/json'

  // Tira a barra do fim da URL base, para não virar "//eu", e junta com o caminho.
  const url = urlBase.replace(/\/+$/, '') + dados.caminho
  // Desiste depois do tempo máximo. O mesmo sinal vale também para a leitura do corpo.
  const sinal = AbortSignal.timeout(config.NOTABIG_TIMEOUT_MS)
  // Devolve as três peças para quem chamou.
  return { url, cabecalhos, sinal }
}

// "Este status é um erro do servidor da NotaBig que a rota NÃO sabe interpretar?" Esse vira INCERTO
// (a NotaBig quebrou no meio: não dá para saber se o pedido foi atendido). Um 5xx listado em
// "statusDevolvidos" (ex.: o 501 do cancelamento) segue o caminho do 4xx: o adaptador decide.
export function ehFalhaDoServidor(pedido: { statusDevolvidos?: readonly number[] }, status: number): boolean {
  // 5xx e fora da lista da rota (sem lista, nenhum 5xx é devolvido).
  return status >= 500 && !(pedido.statusDevolvidos?.includes(status) ?? false)
}
