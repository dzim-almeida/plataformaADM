// ============================================================================
// Os tipos do cliente HTTP da NotaBig: o que um adaptador pede e o que recebe de volta
// (fiscal FIS-01 §6.4; FIS-05 §6.6; FIS-06 §6.2). Só tipos: nenhum código roda aqui.
// ============================================================================
// ConfiguracaoDoFiscal: as variáveis de ambiente do fiscal, já conferidas (só a plataforma lê o process.env; decisão E-2).
import type { ConfiguracaoDoFiscal } from '../../../config'

// O pedido que um adaptador quer fazer.
export interface PedidoParaANotabig {
  metodo: 'GET' | 'POST'
  caminho: string //                     já montado e codificado, ex.: '/certificados/11222333000181'
  rotaParaOLog: string //                o PADRÃO, sem dados: '/certificados/{cnpj}'
  corpo?: unknown //                     vira JSON; NUNCA vai para o log
  idDaRequisicao: string //              UUID enviado no X-Request-Id (ver http/id-da-requisicao.ts)
  requisicaoId: string | null //         o id da requisição na plataforma, para ligar os dois logs
  quem: string | null //                 id do admin que chamou, para a trilha no log
  extrasDoLog?: Record<string, unknown> // ex.: { cnpj } (mascarado aqui dentro)
  // Extras do log que dependem da RESPOSTA 2xx/4xx (ex.: validoAte no sucesso, ou
  // possivelChaveDeTeste num 404). O adaptador escolhe; nunca devolva dado sensível aqui.
  extrasDaResposta?: (status: number, corpo: unknown) => Record<string, unknown>
  // 5xx que ESTA rota sabe interpretar (ex.: [501] no cancelamento, [500] nos arquivos). Esses
  // voltam para o adaptador como uma resposta comum (corpo JSON lido), em vez de virarem INCERTO.
  // Os outros 5xx continuam INCERTO ("não sei se deu certo"). Padrão: nenhum.
  statusDevolvidos?: readonly number[]
}

// A resposta 2xx ou 4xx, ainda com os nomes da NotaBig.
export interface RespostaDaNotabig {
  status: number
  corpo: unknown //                      JSON já lido
  segundosParaEsperar: number | null //  cabeçalho Retry-After (só faz sentido no 429)
}

// O pedido de um ARQUIVO (só GET). Os mesmos campos do PedidoParaANotabig, menos o método e o corpo.
// "Omit<Tipo, 'a' | 'b'>" = o Tipo sem os campos a e b.
export interface PedidoDeArquivo extends Omit<PedidoParaANotabig, 'metodo' | 'corpo'> {
  aceitar: 'application/xml' | 'application/pdf' // vai no cabeçalho Accept (o OpenAPI da NotaBig pede assim)
  tamanhoMaximo: number //                          em bytes; passou disso, desiste (FIS-06 D-4)
}

// O que o "baixar" devolve: o arquivo (2xx) ou a resposta de erro em JSON (4xx e 5xx "devolvidos").
export type RespostaDeArquivo =
  | { tipo: 'ARQUIVO'; status: number; bytes: Buffer; tipoDeConteudo: string | null; nomeSugerido: string | null }
  | ({ tipo: 'ERRO' } & RespostaDaNotabig)

// O pedaço da configuração que o cliente usa.
export type ConfiguracaoDoCliente = Pick<ConfiguracaoDoFiscal, 'NOTABIG_URL_BASE' | 'NOTABIG_TOKEN' | 'NOTABIG_CHAVE_TESTE' | 'NOTABIG_TIMEOUT_MS'>
