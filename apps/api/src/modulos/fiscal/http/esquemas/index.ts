// ============================================================================
// Porta de entrada da pasta de schemas Zod das rotas do fiscal (fase 4 da refatoração).
//
// Antes, todos os schemas moravam num arquivo só (http/esquemas.ts). Agora há um
// arquivo por recurso, e este index.ts repassa os MESMOS nomes que aquele arquivo
// exportava: os controllers continuam escrevendo "from './esquemas'", porque
// importar uma PASTA é importar o index.ts dela.
//
// A lista é explícita (e não "export *") de propósito: os pedaços compartilhados
// (comum.ts, camposDaNota, registroDaNota) ficam só dentro da pasta.
// ============================================================================

// GET /v2/fiscal/eu: de quem é o token da plataforma na NotaBig.
export { respostaDoEu } from './eu'
// Nota: pedido (conferência e emissão), consulta pela ref e as respostas.
export {
  esquemaDoPedidoDeNota, //   o schema do pedido de nota (com ou sem ref e número obrigatórios)
  PedidoDeConferenciaDto, //  corpo do POST /v2/fiscal/nfe/conferir
  respostaDaConferencia, //   resposta da conferência
  PedidoDeEmissaoDto, //      corpo do POST /v2/fiscal/nfe
  ParametroDaRefDto, //       a ref no caminho da URL
  ConsultaPorCnpjDto, //      o CNPJ na query (?cnpj=)
  respostaDaNota, //          resposta da emissão e da consulta
} from './nota'
// Certificado A1: envio, CNPJ no caminho e a resposta.
export { LIMITE_DO_PFX, EnvioDeCertificadoDto, ParametroDoCnpjDto, respostaDoCertificado } from './certificado'
// Eventos da nota: cancelamento e carta de correção.
export {
  PedidoDeCancelamentoDto, // corpo do cancelamento (painel)
  PedidoDeCartaDto, //        corpo da carta de correção (painel)
  registroDoEvento, //        o nosso registro do evento
  respostaDoCancelamento, //  resposta do cancelamento
  respostaDaCarta, //         resposta da carta
} from './eventos'
// Arquivos dos eventos: a ref e a sequência da carta no caminho.
export { ParametroDaCartaDto } from './arquivos'
// Inutilização de faixas de números.
export { PedidoDeInutilizacaoDto, respostaDaInutilizacao } from './inutilizacao'
// Numeração: consulta, semente e a resposta.
export { ConsultaDaNumeracaoDto, SementeDaNumeracaoDto, respostaDaNumeracao } from './numeracao'
// Rotas /v2/erp/fiscal: cancelamento e carta sem CNPJ, e a config da licença.
export { PedidoDeCancelamentoDoErpDto, PedidoDeCartaDoErpDto, respostaDaConfigDoErp } from './erp'
