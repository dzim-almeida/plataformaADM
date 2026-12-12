// ============================================================================
// EmissorFiscal em memória (fiscal FIS-03): guarda os pedidos recebidos e
// devolve o resultado (ou o erro) que o teste escolher. Sem rede.
// ============================================================================
import type { Contexto } from '../../aplicacao/portas/consulta-do-token'
import type { Conferencia, EmissorFiscal, PedidoDeNota } from '../../aplicacao/portas/emissor-fiscal'

// Uma conferência de exemplo, já nos nossos nomes (dados fictícios).
export function umaConferencia(mudar: Partial<Conferencia> = {}): Conferencia {
  return {
    confere: true, modelo: 55, chave: '3'.repeat(44), xml: '<NFe>exemplo-sem-assinatura</NFe>',
    itens: [{ numeroItem: 1, valorTotal: '10.00' }], totais: { valorProdutos: '10.00', valorNota: '10.00' }, ...mudar,
  }
}

export class EmissorEmMemoria implements EmissorFiscal {
  conferencias: (Contexto & { pedido: PedidoDeNota })[] = [] // cada chamada a conferir, em ordem
  resultadoDaConferencia: Conferencia = umaConferencia()
  erroDaConferencia: Error | null = null

  async conferir(pedido: Contexto & { pedido: PedidoDeNota }): Promise<Conferencia> {
    this.conferencias.push(pedido)
    if (this.erroDaConferencia) throw this.erroDaConferencia
    return this.resultadoDaConferencia
  }
}
