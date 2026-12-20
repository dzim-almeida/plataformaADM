// ============================================================================
// Erros do fiscal: eventos da nota, cancelamento e carta de correção (fiscal FIS-05 §4.3).
// 409 (CONFLITO) quando o ESTADO da nota impede; 422 quando a recusa se resolve mudando o texto.
// ============================================================================

// ErroDeNegocio: o erro com código que a plataforma transforma em resposta HTTP.
import { ErroDeNegocio } from '../../../../plataforma/erros/erro-de-negocio'
// RecusaDoProvedor: o formato mínimo de uma recusa do provedor (o ErroDoProvedor da aplicação cabe nele).
import type { RecusaDoProvedor } from './provedor'
// daSefaz e RespostaDaSefaz: pedaços de mensagem que vários arquivos de erro usam.
import { daSefaz, type RespostaDaSefaz } from './comum'

// O tipo do evento, repetido aqui (o domínio de erros não importa o de eventos, para não criar ciclo).
type TipoDoEvento = 'CANCELAMENTO' | 'CARTA_DE_CORRECAO'

// 409: o prazo de cancelamento acabou (a Sefaz recusou com o código 501, ou a NotaBig respondeu
// o status HTTP 501). A plataforma NUNCA responde 501 (D-7): o legado usa o 501 para outro assunto.
// "sefaz" null = veio o HTTP 501 (sem código nem motivo da Sefaz).
export function prazoDeCancelamentoEncerrado(sefaz: RespostaDaSefaz | null): ErroDeNegocio {
  const detalhe = sefaz === null ? '' : ` (código 501: ${sefaz.motivo ?? 'sem motivo informado'})`
  return new ErroDeNegocio('PRAZO_DE_CANCELAMENTO_ENCERRADO',
    `A Sefaz recusou o cancelamento: o prazo para cancelar esta nota acabou${detalhe}. A nota continua autorizada.`, 'CONFLITO')
}

// 422: a Sefaz recusou o cancelamento por outro motivo.
export function cancelamentoRecusadoPelaSefaz(sefaz: RespostaDaSefaz): ErroDeNegocio {
  return new ErroDeNegocio('CANCELAMENTO_RECUSADO_PELA_SEFAZ',
    `A Sefaz recusou o cancelamento (${daSefaz(sefaz)}). A nota continua autorizada.`, 'ENTRADA_INVALIDA')
}

// 422: a Sefaz recusou a carta (a sequência não é gasta, diz o OpenAPI da NotaBig).
export function cartaRecusadaPelaSefaz(sefaz: RespostaDaSefaz): ErroDeNegocio {
  return new ErroDeNegocio('CARTA_RECUSADA_PELA_SEFAZ',
    `A Sefaz recusou a carta de correção (${daSefaz(sefaz)}). Corrija o texto e envie de novo.`, 'ENTRADA_INVALIDA')
}

// 409: o cupom (NFC-e, modelo 65) não aceita carta de correção (código 784 da Sefaz).
export function cartaNaoPermitidaNoCupom(): ErroDeNegocio {
  return new ErroDeNegocio('CARTA_NAO_PERMITIDA_NO_CUPOM',
    'A carta de correção só vale para NF-e (modelo 55). Para corrigir um cupom (NFC-e), cancele e emita outro.', 'CONFLITO')
}

// 409: a Sefaz aceita no máximo 20 cartas por nota.
export function limiteDeCartasAtingido(): ErroDeNegocio {
  return new ErroDeNegocio('LIMITE_DE_CARTAS_ATINGIDO', 'Esta nota já tem 20 cartas de correção, o limite da Sefaz.', 'CONFLITO')
}

// 409: a carta anterior ficou sem resposta confiável e esta tem OUTRO texto (FIS-05 D-4).
// Mandar as duas "no escuro" deixaria incerto qual carta ficou valendo.
export function cartaAnteriorSemResposta(): ErroDeNegocio {
  return new ErroDeNegocio('CARTA_ANTERIOR_SEM_RESPOSTA',
    'A carta de correção anterior desta nota ficou sem resposta confiável da NotaBig. Repita o pedido com o MESMO texto da carta '
    + 'anterior para confirmar o resultado; depois, envie a nova carta com todas as correções (a carta mais recente substitui as anteriores).',
    'CONFLITO')
}

// 409: só nota autorizada pode ser cancelada ou corrigida.
// A mensagem não cita rota da API (decisão E-1 do dono, 20/12/2026): quem chama pode não ser o painel.
export function notaNaoAutorizada(): ErroDeNegocio {
  // Mesmo código, mesmo tipo (409 CONFLITO); só o texto ficou sem o trecho "Consulte a situação em GET ...".
  return new ErroDeNegocio('NOTA_NAO_AUTORIZADA', 'Só dá para cancelar ou corrigir uma nota autorizada.', 'CONFLITO')
}

// 422: a NotaBig recusou o pedido por um motivo que a plataforma não reconhece pelo texto.
// A mensagem leva o texto dela, e os "errors" (se vierem) vão em detalhes.
export function eventoRecusadoPelaNotabig(erro: RecusaDoProvedor): ErroDeNegocio { // recebe o formato da recusa (não a classe da infra)
  const detalhes = erro.camposRecusados.length > 0 ? erro.camposRecusados : null
  return new ErroDeNegocio('EVENTO_RECUSADO_PELA_NOTABIG', `A NotaBig recusou o pedido: ${erro.message}`, 'ENTRADA_INVALIDA', detalhes)
}

// 409: outra chamada criou o mesmo evento neste instante (unicidade no banco); esta não chamou a NotaBig.
export function eventoEmProcessamento(): ErroDeNegocio {
  return new ErroDeNegocio('EVENTO_EM_PROCESSAMENTO',
    'Outro pedido deste evento para esta nota está sendo processado agora. Repita em alguns segundos.', 'CONFLITO')
}

// Códigos da Sefaz que, num EVENTO, têm tradução própria. Para tratar um código novo,
// acrescente uma linha e o teste dela. O resto vira a recusa comum do evento (422).
const REJEICOES_DE_EVENTO: Record<string, { tipo: TipoDoEvento; traduzir: (sefaz: RespostaDaSefaz) => ErroDeNegocio }> = {
  '501': { tipo: 'CANCELAMENTO', traduzir: sefaz => prazoDeCancelamentoEncerrado(sefaz) }, // cancelamento fora do prazo
  '784': { tipo: 'CARTA_DE_CORRECAO', traduzir: () => cartaNaoPermitidaNoCupom() }, //          NFC-e não aceita carta
}

// Porta de entrada da recusa da Sefaz num evento: 409 quando a tabela conhece o código
// (e ele vale para este tipo de evento); 422 comum nos outros casos.
export function traduzirRecusaDoEvento(tipo: TipoDoEvento, sefaz: RespostaDaSefaz): ErroDeNegocio {
  const codigo = (sefaz.codigoSefaz ?? '').trim()
  // hasOwn: só vale uma linha da tabela (um texto como "constructor" não acha nada herdado do objeto).
  const regra = Object.hasOwn(REJEICOES_DE_EVENTO, codigo) ? REJEICOES_DE_EVENTO[codigo] : undefined
  if (regra && regra.tipo === tipo) return regra.traduzir(sefaz)
  return tipo === 'CANCELAMENTO' ? cancelamentoRecusadoPelaSefaz(sefaz) : cartaRecusadaPelaSefaz(sefaz)
}
