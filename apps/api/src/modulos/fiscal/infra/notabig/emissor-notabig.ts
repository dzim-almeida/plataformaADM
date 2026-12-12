// ============================================================================
// A porta EmissorFiscal falando com a NotaBig de verdade (fiscal FIS-03 §6.4;
// a FIS-04 acrescenta emitir e consultar).
//
// O pedido vai INTEIRO (inclusive campos que a plataforma não conhece). No log
// entram só o CNPJ (mascarado pelo cliente), a ref, o modelo e o ambiente:
// nunca o corpo, o XML nem os dados do destinatário.
// ============================================================================
import type { Contexto } from '../../aplicacao/portas/consulta-do-token'
import type { Conferencia, EmissorFiscal, PedidoDeNota } from '../../aplicacao/portas/emissor-fiscal'
import type { ClienteHttpNotabig } from './cliente-http'
import { erroDaNotabig } from './mapper-erros'
import { lerConferencia } from './mapper-resposta'

// O que vai no log de toda chamada de nota (sem dado sensível).
function extrasDaNota(pedido: PedidoDeNota) {
  return { cnpj: pedido.emitente.cnpj, ref: pedido.ref ?? null, modelo: pedido.modelo, ambiente: pedido.ambiente }
}

export class EmissorNotabig implements EmissorFiscal {
  constructor(private readonly cliente: ClienteHttpNotabig) {}

  async conferir({ pedido, ...contexto }: Contexto & { pedido: PedidoDeNota }): Promise<Conferencia> {
    const resposta = await this.cliente.enviar({
      metodo: 'POST',
      caminho: '/nfe/conferir',
      rotaParaOLog: '/nfe/conferir',
      corpo: pedido,
      ...contexto, // idDaRequisicao, requisicaoId e quem
      extrasDoLog: extrasDaNota(pedido),
    })
    if (resposta.status >= 300) throw erroDaNotabig(resposta, contexto.idDaRequisicao)
    return lerConferencia(resposta.status, resposta.corpo, contexto.idDaRequisicao)
  }
}
