// ============================================================================
// Erros do fiscal: arquivos da nota, XML e PDF (fiscal FIS-06 §4.3).
// ============================================================================

// ErroDeNegocio: o erro com código que a plataforma transforma em resposta HTTP.
import { ErroDeNegocio } from '../../../../plataforma/erros/erro-de-negocio'

// 409: a NotaBig não tem o XML autorizado desta nota (ela está processando, foi rejeitada ou denegada).
// A mensagem não cita rota da API (decisão E-1 do dono, 20/12/2026): quem chama pode não ser o painel.
export function notaSemArquivoAutorizado(): ErroDeNegocio {
  // Mesmo código, mesmo tipo (409 CONFLITO); só o texto ficou sem o trecho "Consulte a situação em GET ...".
  return new ErroDeNegocio('NOTA_SEM_ARQUIVO_AUTORIZADO',
    'Esta nota ainda não tem XML autorizado (ela está processando, foi rejeitada ou denegada).', 'CONFLITO')
}

// 409: o evento existe, mas a Sefaz não devolveu o comprovante dele (sem comprovante, não há arquivo).
export function eventoSemComprovante(): ErroDeNegocio {
  return new ErroDeNegocio('EVENTO_SEM_COMPROVANTE',
    'A Sefaz não devolveu o comprovante deste evento, então o arquivo não existe. Avise o suporte técnico.', 'CONFLITO')
}

// 404 do XML do cancelamento: a nota não existe ou não foi cancelada.
export function cancelamentoNaoEncontrado(): ErroDeNegocio {
  return new ErroDeNegocio('CANCELAMENTO_NAO_ENCONTRADO', 'Esta nota não existe ou não foi cancelada.', 'NAO_ENCONTRADO')
}

// 404 dos arquivos da carta: a nota não existe ou não tem a carta com esta sequência.
export function cartaNaoEncontrada(sequencia: number): ErroDeNegocio {
  return new ErroDeNegocio('CARTA_NAO_ENCONTRADA',
    `Esta nota não existe ou não tem a carta de correção de sequência ${sequencia}.`, 'NAO_ENCONTRADO')
}

// 503 com código próprio (D-7): o arquivo guardado na NotaBig falhou na conferência de integridade
// (sha256). "Tente de novo" não resolve; o caso precisa chegar ao suporte da NotaBig.
export function arquivoCorrompidoNaNotabig(): ErroDeNegocio {
  return new ErroDeNegocio('NOTABIG_ARQUIVO_CORROMPIDO',
    'O arquivo guardado na NotaBig não passou na conferência de integridade. Avise o suporte técnico; repetir o pedido não resolve.',
    'INDISPONIVEL')
}
