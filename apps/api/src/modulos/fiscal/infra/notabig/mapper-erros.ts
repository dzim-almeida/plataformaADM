// ============================================================================
// Tradução das respostas de ERRO (4xx) da NotaBig para o ErroDoProvedor do
// domínio (fiscal FIS-01 §6.5; FIS-03 e FIS-04 acrescentam a leitura do 422).
//
// Único lugar que lê os campos de erro da NotaBig ("message", "errors"...).
// Nunca copia o corpo inteiro para o erro: só a mensagem, os campos recusados
// e os "extras" que cada spec pede. Assim nenhum dado do pedido (certificado,
// senha, destinatário) vaza para o log ou para a resposta por engano.
// ============================================================================
import { ErroDoProvedor, type CampoRecusado, type DesfechoDoErro } from '../../dominio/erros'
import type { RespostaDaNotabig } from './cliente-http'

// Classificação PELO STATUS HTTP (tabela da §6.5). O 422 é refinado pelas specs seguintes
// (pela "camada" e pelo texto); nesta parte comum ele é uma recusa antes da Sefaz (D-10).
export function desfechoPeloStatus(status: number): DesfechoDoErro {
  if (status === 401 || status === 403) return 'CREDENCIAL_RECUSADA'
  if (status === 404) return 'NAO_ENCONTRADO'
  if (status === 409) return 'EM_ANDAMENTO'
  if (status === 422) return 'RECUSADO_ANTES_DA_SEFAZ'
  if (status === 429) return 'LIMITE_EXCEDIDO'
  // Outro 4xx (400, 405, 413...) não deveria acontecer: tratamos como "não sabemos o que houve".
  return 'INCERTO'
}

// "É um objeto comum?" (e não texto, número, lista ou null). Ajuda a ler o corpo com segurança.
function ehObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor)
}

// O texto de "message" do corpo, ou "sem mensagem" quando não há um texto lá.
export function mensagemDoCorpo(corpo: unknown): string {
  return ehObjeto(corpo) && typeof corpo.message === 'string' ? corpo.message : 'sem mensagem'
}

// "errors" da NotaBig ({ "<campo>": ["mensagem 1", "mensagem 2"] }) → um item por mensagem,
// na ordem recebida. O campo fica com o caminho da NotaBig (ex.: items.0.ncm), que é o
// mesmo caminho do corpo que o admin enviou.
export function camposDeErrors(corpo: unknown): CampoRecusado[] {
  if (!ehObjeto(corpo) || !ehObjeto(corpo.errors)) return []
  const campos: CampoRecusado[] = []
  for (const [campo, mensagens] of Object.entries(corpo.errors)) {
    // Aceita tanto a lista de mensagens quanto uma mensagem solta; ignora o que não é texto.
    for (const mensagem of Array.isArray(mensagens) ? mensagens : [mensagens])
      if (typeof mensagem === 'string') campos.push({ campo, mensagem })
  }
  return campos
}

// Monta o ErroDoProvedor de uma resposta 4xx (parte comum: pelo status).
export function erroDaNotabig(resposta: RespostaDaNotabig, idDaRequisicao: string): ErroDoProvedor {
  return new ErroDoProvedor(
    desfechoPeloStatus(resposta.status),
    mensagemDoCorpo(resposta.corpo),
    resposta.status,
    camposDeErrors(resposta.corpo),
    {}, // a parte comum não precisa de extras; FIS-03 e FIS-04 acrescentam os deles
    idDaRequisicao,
    resposta.segundosParaEsperar,
  )
}
