// ============================================================================
// Porta de entrada da pasta do cliente HTTP da NotaBig (fase 4 da refatoração).
//
// Antes era um arquivo só (infra/notabig/cliente-http.ts). Agora é uma pasta, e
// este index.ts repassa os MESMOS nomes de antes: quem escrevia
// "from './cliente-http'" continua igual (importar uma pasta = importar o index.ts).
// ============================================================================

// A classe que faz os pedidos (enviar, baixar e lerResposta).
export { ClienteHttpNotabig } from './cliente'
// Os tipos do pedido, da resposta e da configuração.
export type { ConfiguracaoDoCliente, PedidoDeArquivo, PedidoParaANotabig, RespostaDaNotabig, RespostaDeArquivo } from './tipos'
// Lê o nome do arquivo do cabeçalho Content-Disposition (os testes dos arquivos usam).
export { lerNomeSugerido } from './ler-resposta'
