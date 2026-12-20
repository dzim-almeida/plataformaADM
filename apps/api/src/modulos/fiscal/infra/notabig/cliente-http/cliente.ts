// ============================================================================
// Cliente HTTP da NotaBig (fiscal FIS-01 §6.4 e §6.11).
//
// ÚNICO lugar do sistema que faz pedidos HTTP para a NotaBig. Usa o "fetch"
// que já vem no Node 22 (nenhuma biblioteca nova, decisão D-4).
//
// Regras importantes:
// - NUNCA repete um pedido (principalmente POST): repetir uma emissão poderia
//   criar duas notas. Quem decide tentar de novo é a pessoa.
// - Respostas 4xx são DEVOLVIDAS para o adaptador decidir (com o mapper-erros);
//   o que não dá para saber se deu certo (tempo esgotado, rede, 5xx, resposta
//   que não é JSON) vira ErroDoProvedor('INCERTO').
// - Escreve UMA linha de log por chamada (linha-de-log.ts).
// - FIS-05 §6.6: um 5xx que a rota sabe interpretar (ex.: o 501 do cancelamento)
//   pode ser "devolvido" ao adaptador (statusDevolvidos) em vez de virar INCERTO.
// - FIS-06 §6.2: arquivos (XML e PDF) vêm pelo método "baixar", que lê BYTES
//   com limite de tamanho. O "enviar" continua só para JSON.
//
// Fase 4 da refatoração: a parte repetida entre "enviar" e "baixar" (configuração,
// cabeçalhos, URL, tempo máximo, regra do 5xx, linha de INCERTO e resposta JSON)
// foi para montar-pedido.ts, ler-resposta.ts e para os métodos privados abaixo.
// ============================================================================
// Logger: o registrador de logs (pino), recebido pronto de quem monta o cliente.
import type { Logger } from 'pino'
// ErroDoProvedor: o erro que a infra lança quando a chamada ao provedor falha; mora nas portas.
import { ErroDoProvedor } from '../../../aplicacao/portas/erro-do-provedor'
// registrarChamada: escreve a linha única de log de cada chamada.
import { registrarChamada } from './linha-de-log'
// Leitura da resposta: JSON, bytes com limite, Retry-After, nome do arquivo e motivo da falha.
import { lerBytesComLimite, lerJson, lerNomeSugerido, lerRetryAfter, motivoDaFalha, type CorpoLido } from './ler-resposta'
// montarChamada (URL, cabeçalhos e tempo máximo) e ehFalhaDoServidor (a regra do 5xx).
import { ehFalhaDoServidor, montarChamada } from './montar-pedido'
// Os tipos do pedido, da resposta e da configuração.
import type { ConfiguracaoDoCliente, PedidoDeArquivo, PedidoParaANotabig, RespostaDaNotabig, RespostaDeArquivo } from './tipos'

// O JSON lido, ou null quando o corpo veio vazio ou não era JSON (num erro, o mapper trata como "sem mensagem").
const jsonOuNulo = (lido: CorpoLido): unknown => (typeof lido === 'object' ? lido.json : null)

export class ClienteHttpNotabig {
  // O Nest (ou o teste) entrega a configuração e o logger prontos.
  constructor(
    private readonly config: ConfiguracaoDoCliente, // URL base, token, chave de teste e tempo máximo
    private readonly logger: Logger, //               para onde vai a linha de log de cada chamada
  ) {}

  // Faz um pedido que conversa em JSON (GET ou POST) e devolve a resposta 2xx ou 4xx.
  async enviar(pedido: PedidoParaANotabig): Promise<RespostaDaNotabig> {
    // URL, cabeçalhos (Content-Type só no POST) e o cronômetro do tempo máximo.
    const { url, cabecalhos, sinal } = montarChamada(this.config, {
      caminho: pedido.caminho, //                 o caminho já codificado
      idDaRequisicao: pedido.idDaRequisicao, //   vai no X-Request-Id
      aceitar: 'application/json', //             esperamos JSON de volta
      comCorpoJson: pedido.metodo === 'POST', //  só o POST leva corpo
    })
    const inicio = performance.now() // relógio para medir a duração da chamada

    let resposta: Response // a resposta HTTP (status e cabeçalhos)
    let texto: string //      o corpo, como texto
    try {
      // Faz o pedido. O corpo (quando há) vira texto JSON.
      resposta = await fetch(url, {
        method: pedido.metodo,
        headers: cabecalhos,
        body: pedido.corpo === undefined ? undefined : JSON.stringify(pedido.corpo),
        signal: sinal, // desiste depois do tempo máximo (vale também para ler o corpo)
      })
      // Lê o corpo inteiro como texto (ainda dentro do "try": o tempo pode acabar aqui também).
      texto = await resposta.text()
    } catch (erro) {
      // Tempo esgotado ou falha de rede (DNS, conexão recusada): a NotaBig pode ou não ter recebido
      // o pedido. O status vai nulo, mesmo se a falha foi na leitura do corpo (comportamento de sempre).
      throw this.incerto(pedido, null, motivoDaFalha(erro), inicio)
    }

    // 5xx que a rota NÃO conhece: não dá para saber se o pedido foi atendido.
    if (ehFalhaDoServidor(pedido, resposta.status)) throw this.incerto(pedido, resposta.status, 'erro do servidor da NotaBig', inicio)

    // Lê o corpo como JSON.
    const lido = lerJson(texto)
    // 2xx = SUCESSO; 4xx (e 5xx devolvido) = RECUSADO.
    const sucesso = resposta.status < 300
    // Um 2xx que não é JSON, ou vazio, é "resposta estranha". Num 4xx, o mapper trata como "sem mensagem".
    if (sucesso && lido === 'NAO_EH_JSON') throw this.incerto(pedido, resposta.status, 'resposta não é JSON', inicio)
    if (sucesso && lido === 'VAZIO') throw this.incerto(pedido, resposta.status, 'resposta vazia', inicio)

    // Quem classifica a recusa (pelo status e pelo corpo) é o mapper-erros, no adaptador.
    return this.respostaJson(pedido, resposta, jsonOuNulo(lido), sucesso ? 'SUCESSO' : 'RECUSADO', inicio)
  }

  // Baixa um ARQUIVO (XML ou PDF) da NotaBig (fiscal FIS-06 §6.2). Diferenças para o "enviar":
  // manda o Accept pedido, lê o 2xx como BYTES com limite de tamanho e nunca põe os bytes no log.
  async baixar(pedido: PedidoDeArquivo): Promise<RespostaDeArquivo> {
    // Os mesmos cabeçalhos do "enviar", com o Accept do arquivo (XML ou PDF) e sem corpo.
    const { url, cabecalhos, sinal } = montarChamada(this.config, {
      caminho: pedido.caminho, //                o caminho já codificado
      idDaRequisicao: pedido.idDaRequisicao, //  vai no X-Request-Id
      aceitar: pedido.aceitar, //                application/xml ou application/pdf
      comCorpoJson: false, //                    um GET não leva corpo
    })
    const inicio = performance.now() // relógio para medir a duração da chamada
    // Para a linha de log: o pedido de arquivo é sempre um GET.
    const paraOLog: PedidoParaANotabig = { ...pedido, metodo: 'GET' }

    let resposta: Response // a resposta HTTP (status e cabeçalhos)
    try {
      // Faz o pedido. O tempo máximo (o "sinal") vale TAMBÉM para receber os bytes.
      resposta = await fetch(url, { method: 'GET', headers: cabecalhos, signal: sinal })
    } catch (erro) {
      // Tempo esgotado ou falha de rede antes de a resposta chegar.
      throw this.incerto(paraOLog, null, motivoDaFalha(erro), inicio)
    }

    // 5xx que a rota não conhece: igual ao "enviar". Cancela o corpo para liberar a conexão.
    if (ehFalhaDoServidor(pedido, resposta.status)) {
      await resposta.body?.cancel().catch(() => undefined) // erro ao cancelar não importa
      throw this.incerto(paraOLog, resposta.status, 'erro do servidor da NotaBig', inicio)
    }

    // 4xx e 5xx "devolvidos": o erro da NotaBig é sempre JSON ({ "message": ... }), lido como texto.
    if (resposta.status >= 300) {
      let texto: string // o corpo do erro, como texto
      try {
        texto = await resposta.text()
      } catch (erro) {
        // O tempo acabou (ou a rede caiu) no meio do corpo do erro: aqui o status vai junto.
        throw this.incerto(paraOLog, resposta.status, motivoDaFalha(erro), inicio)
      }
      // Erro vazio ou sem JSON: o corpo vai null e o mapper trata como "sem mensagem".
      return { tipo: 'ERRO', ...this.respostaJson(paraOLog, resposta, jsonOuNulo(lerJson(texto)), 'RECUSADO', inicio) }
    }

    // 2xx: lê os BYTES com o limite de tamanho.
    let bytes: Buffer | 'GRANDE_DEMAIS'
    try {
      bytes = await lerBytesComLimite(resposta, pedido.tamanhoMaximo)
    } catch (erro) {
      throw this.incerto(paraOLog, resposta.status, motivoDaFalha(erro), inicio) // ex.: o tempo acabou no meio do arquivo
    }
    // Arquivo grande demais ou vazio: não dá para confiar na resposta.
    if (bytes === 'GRANDE_DEMAIS') throw this.incerto(paraOLog, resposta.status, 'arquivo maior que o limite', inicio)
    if (bytes.length === 0) throw this.incerto(paraOLog, resposta.status, 'resposta vazia', inicio)

    // O tipo do arquivo, como a NotaBig informou (ex.: application/pdf).
    const tipoDeConteudo = resposta.headers.get('content-type')
    // A linha de log leva o TAMANHO e o TIPO, nunca os bytes nem o nome do arquivo (ele tem a chave de acesso).
    registrarChamada(this.logger, paraOLog, resposta.status, 'SUCESSO', inicio, { tamanhoBytes: bytes.length, tipoDeConteudo })
    // Devolve o arquivo com o nome que a NotaBig sugeriu (ainda passa pela regra de nome seguro depois).
    return {
      tipo: 'ARQUIVO', status: resposta.status, bytes, tipoDeConteudo,
      nomeSugerido: lerNomeSugerido(resposta.headers.get('content-disposition')),
    }
  }

  // Lê uma resposta 2xx com o "mapper" da rota (ex.: lerConferencia). Se a NotaBig respondeu
  // fora do formato, o mapper lança INCERTO com os campos que falharam; aqui isso vira UMA linha
  // de ERRO no log, antes de o erro seguir para o caso de uso (que responde 503
  // NOTABIG_RESPOSTA_INESPERADA). Sem isto, o log só mostrava "SUCESSO" e a causa se perdia.
  lerResposta<T>(pedido: PedidoParaANotabig, resposta: RespostaDaNotabig, ler: () => T): T {
    try {
      // Tenta ler com o mapper da rota.
      return ler()
    } catch (erro) {
      // Só o INCERTO do mapper ganha a linha de diagnóstico; outros erros seguem como vieram.
      if (erro instanceof ErroDoProvedor && erro.desfecho === 'INCERTO')
        // "inicio" = agora: a duração da chamada já está na linha de SUCESSO; esta é só o diagnóstico.
        registrarChamada(this.logger, pedido, resposta.status, 'INCERTO', performance.now(), { motivo: erro.message })
      throw erro // o erro segue para o caso de uso
    }
  }

  // INCERTO: escreve a linha de erro no log e devolve o ErroDoProvedor para quem chamou lançar.
  private incerto(pedido: PedidoParaANotabig, status: number | null, motivo: string, inicio: number): ErroDoProvedor {
    // A linha leva o motivo (nunca a mensagem original do fetch, que pode ter a URL).
    registrarChamada(this.logger, pedido, status, 'INCERTO', inicio, { motivo })
    // O erro leva o mesmo motivo, o status (ou null) e o X-Request-Id para o log do caso de uso.
    return new ErroDoProvedor('INCERTO', motivo, status, [], {}, pedido.idDaRequisicao)
  }

  // Resposta JSON 2xx ou 4xx: escreve a linha de log (com os extras da rota) e monta o objeto devolvido.
  private respostaJson(pedido: PedidoParaANotabig, resposta: Response, corpo: unknown, desfecho: 'SUCESSO' | 'RECUSADO', inicio: number): RespostaDaNotabig {
    // Os extras que dependem da resposta (o adaptador escolhe quais) vão na linha.
    registrarChamada(this.logger, pedido, resposta.status, desfecho, inicio, pedido.extrasDaResposta?.(resposta.status, corpo) ?? {})
    // O status, o corpo lido e o Retry-After (só faz sentido no 429).
    return { status: resposta.status, corpo, segundosParaEsperar: lerRetryAfter(resposta.headers.get('retry-after')) }
  }
}
