// ============================================================================
// Erros do fiscal: inutilização de números (fiscal FIS-07 §4.5, parte b).
// ============================================================================

// ErroDeNegocio: o erro com código que a plataforma transforma em resposta HTTP.
import { ErroDeNegocio } from '../../../../plataforma/erros/erro-de-negocio'
// RecusaDoProvedor: o formato mínimo de uma recusa do provedor (o ErroDoProvedor da aplicação cabe nele).
import type { RecusaDoProvedor } from './provedor'
// daSefaz e RespostaDaSefaz: o tipo e a frase "código X: motivo" que vários arquivos de erro usam.
import { daSefaz, type RespostaDaSefaz } from './comum'

// Uma lista de números para a mensagem: até 20, e "e mais N" no fim.
function listaDeNumeros(numeros: readonly number[]): string {
  const primeiros = numeros.slice(0, 20).join(', ')
  return numeros.length > 20 ? `${primeiros} e mais ${numeros.length - 20}` : primeiros
}

// 409: números da faixa que já viraram nota (ou podem ter virado). A lista vai na MENSAGEM (e não
// em "detalhes", que é só para campos: api-contract §5, DV-52).
export function faixaComNotaEmitida(numeros: readonly number[]): ErroDeNegocio {
  return new ErroDeNegocio('FAIXA_COM_NOTA_EMITIDA',
    `Os números ${listaDeNumeros(numeros)} desta faixa já viraram nota (ou podem ter virado) e não podem ser inutilizados. `
    + 'Peça a inutilização sem esses números.', 'CONFLITO')
}

// 409: há um pedido nosso desta série que cruza a faixa e ainda não terminou (ou uma corrida).
export function inutilizacaoEmProcessamento(): ErroDeNegocio {
  return new ErroDeNegocio('INUTILIZACAO_EM_PROCESSAMENTO',
    'Há um pedido de inutilização desta série que cruza esta faixa e ainda não terminou. Repita aquele pedido (mesma faixa) antes.', 'CONFLITO')
}

// 409: parte da faixa já foi inutilizada. Local (com os números) ou dito pela Sefaz (código 256).
export function faixaJaInutilizadaEmParte(origem: { inicio: number; fim: number } | RespostaDaSefaz): ErroDeNegocio {
  const mensagem = 'inicio' in origem
    ? `Os números ${origem.inicio} a ${origem.fim} desta série já foram inutilizados. Peça só os números que faltam.`
    : `A Sefaz diz que uma parte desta faixa já está inutilizada (código 256: ${origem.motivo ?? 'sem motivo informado'}). Peça só os números que faltam.`
  return new ErroDeNegocio('FAIXA_JA_INUTILIZADA_EM_PARTE', mensagem, 'CONFLITO')
}

// 422: a Sefaz recusou a inutilização por outro motivo.
export function inutilizacaoRecusadaPelaSefaz(sefaz: RespostaDaSefaz): ErroDeNegocio {
  return new ErroDeNegocio('INUTILIZACAO_RECUSADA_PELA_SEFAZ', `A Sefaz recusou a inutilização (${daSefaz(sefaz)}).`, 'ENTRADA_INVALIDA')
}

// 422: a NotaBig recusou por um motivo que a plataforma não reconhece pelo texto ("errors" em detalhes).
export function inutilizacaoRecusadaPelaNotabig(erro: RecusaDoProvedor): ErroDeNegocio { // recebe o formato da recusa (não a classe da infra)
  const detalhes = erro.camposRecusados.length > 0 ? erro.camposRecusados : null
  return new ErroDeNegocio('INUTILIZACAO_RECUSADA_PELA_NOTABIG', `A NotaBig recusou a inutilização: ${erro.message}`, 'ENTRADA_INVALIDA', detalhes)
}

// 422 no formato do pipe para o "ano" acima do atual (o caso de uso confere com o relógio).
export function anoInvalido(mensagem: string): ErroDeNegocio {
  return new ErroDeNegocio('ENTRADA_INVALIDA', 'Alguns campos estão inválidos.', 'ENTRADA_INVALIDA', [{ campo: 'ano', mensagem }])
}

// Códigos da Sefaz que, na INUTILIZAÇÃO, têm tradução própria (premissa DV-53, D-10). Para tratar
// um código novo, acrescente uma linha e o teste dela.
//   JA_INUTILIZADA → a faixa está inutilizada de fato: é SUCESSO (200, jaEstavaInutilizada: true)
//   EM_PARTE       → uma parte já estava: 409 FAIXA_JA_INUTILIZADA_EM_PARTE
const REJEICOES_DA_INUTILIZACAO: Record<string, 'JA_INUTILIZADA' | 'EM_PARTE'> = {
  '563': 'JA_INUTILIZADA', // já existe pedido de inutilização com a mesma faixa
  '206': 'JA_INUTILIZADA', // NF-e já está inutilizada na base da Sefaz
  '256': 'EM_PARTE', //       uma parte da faixa já está inutilizada
}

// O que fazer com a recusa da Sefaz numa inutilização: "JA_INUTILIZADA" (sucesso) ou o erro a lançar.
export function traduzirRecusaDaInutilizacao(sefaz: RespostaDaSefaz): 'JA_INUTILIZADA' | ErroDeNegocio {
  const codigo = (sefaz.codigoSefaz ?? '').trim()
  const regra = Object.hasOwn(REJEICOES_DA_INUTILIZACAO, codigo) ? REJEICOES_DA_INUTILIZACAO[codigo] : undefined
  if (regra === 'JA_INUTILIZADA') return 'JA_INUTILIZADA'
  if (regra === 'EM_PARTE') return faixaJaInutilizadaEmParte(sefaz)
  return inutilizacaoRecusadaPelaSefaz(sefaz)
}
