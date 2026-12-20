// ============================================================================
// Erros do fiscal: conferência, emissão e consulta da nota (fiscal FIS-03 §4.2 e FIS-04 §4.3).
// ============================================================================

// ErroDeNegocio: o erro com código que a plataforma transforma em resposta HTTP.
import { ErroDeNegocio } from '../../../../plataforma/erros/erro-de-negocio'
// RecusaDoProvedor: o formato mínimo de uma recusa do provedor (o ErroDoProvedor da aplicação cabe nele).
import type { RecusaDoProvedor } from './provedor'
// RespostaDaSefaz e daSefaz: o tipo e a frase "código X: motivo" que vários arquivos de erro usam.
import { daSefaz, type RespostaDaSefaz } from './comum'

// ── Conferência e emissão (fiscal FIS-03 §4.2) ─────────────────────────────────

// 409: o valor é válido, só não está liberado nesta fase (regra de negócio, api-contract §5).
export function modeloNaoLiberado(): ErroDeNegocio {
  return new ErroDeNegocio('MODELO_NAO_LIBERADO', 'Esta plataforma só emite NF-e (modelo 55) por enquanto.', 'CONFLITO')
}

// Nome de cada ambiente, para as mensagens (1 = nota de verdade, 2 = teste).
const NOME_DO_AMBIENTE: Record<number, string> = { 1: 'produção', 2: 'homologação' }

// 409 do ambiente não liberado. Sem argumentos (ou com só a homologação liberada) a frase é a de
// sempre; com outra lista (ex.: só produção, FIS-11) a frase diz o que está liberado. O código não muda.
export function ambienteNaoLiberado(pedido?: number, liberados?: readonly number[]): ErroDeNegocio {
  const soHomologacao = liberados === undefined || (liberados.length === 1 && liberados[0] === 2)
  const mensagem = soHomologacao || pedido === undefined
    ? 'Esta plataforma só emite em homologação (ambiente 2) por enquanto.'
    // Ex.: "Esta plataforma não emite no ambiente 2 (homologação) agora. Ambientes liberados: 1 (produção)."
    : `Esta plataforma não emite no ambiente ${pedido} (${NOME_DO_AMBIENTE[pedido] ?? 'desconhecido'}) agora. Ambientes liberados: ${liberados!.map(a => `${a} (${NOME_DO_AMBIENTE[a]})`).join(', ')}.`
  return new ErroDeNegocio('AMBIENTE_NAO_LIBERADO', mensagem, 'CONFLITO')
}

// A NotaBig recusou a nota ANTES da Sefaz (422). A "camada" (que a infra guardou nos extras)
// escolhe o código; a lista de campos vai em "detalhes" (null quando a NotaBig não apontou nenhum).
export function notaRecusadaNaConferencia(erro: RecusaDoProvedor): ErroDeNegocio { // recebe o formato da recusa (não a classe da infra)
  const detalhes = erro.camposRecusados.length > 0 ? erro.camposRecusados : null
  const camada = erro.extras.camada
  if (camada === 'conta')
    return new ErroDeNegocio('NOTA_RECUSADA_NA_CONTA', 'A conta da nota não confere com a da NotaBig.', 'ENTRADA_INVALIDA', detalhes)
  if (camada === 'regras')
    return new ErroDeNegocio('NOTA_RECUSADA_NAS_REGRAS', 'A nota não passou nas regras da Sefaz conferidas pela NotaBig.', 'ENTRADA_INVALIDA', detalhes)
  // Sem camada: a mensagem leva o texto da NotaBig (ex.: "dados inválidos").
  return new ErroDeNegocio('NOTA_RECUSADA_NA_CONFERENCIA', `A NotaBig recusou a nota: ${erro.message}`, 'ENTRADA_INVALIDA', detalhes)
}

// ── Emissão e consulta (fiscal FIS-04 §4.3) ──────────────────────────────────────
// 409 (CONFLITO) = o pedido está bem formado, mas o ESTADO impede; 422 = dados da nota recusados.


// 422: corrigindo os dados e reenviando com a MESMA ref e o MESMO número, a nota pode ser autorizada.
export function notaRejeitadaPelaSefaz(nota: RespostaDaSefaz): ErroDeNegocio {
  return new ErroDeNegocio('NOTA_REJEITADA_PELA_SEFAZ',
    `A Sefaz rejeitou a nota (${daSefaz(nota)}). Corrija os dados e envie de novo com a mesma ref e o mesmo número.`, 'ENTRADA_INVALIDA')
}

// ── Rejeições da Sefaz que "queimam" o número (ajuste A2 de 2026-12-13) ───────────
// Na rejeição comum, corrigir os dados e reenviar com a MESMA ref e o MESMO número funciona.
// Em alguns códigos da Sefaz isso é mentira: o NÚMERO em si não pode mais ser usado. Esta
// tabela é o ÚNICO lugar que sabe quais são. Para tratar um código novo, acrescente uma
// linha (a chave é o código da Sefaz, em texto) e o teste dela; nada mais precisa mudar.
//   codigo     → o código de erro que a plataforma devolve (sempre 409: o estado impede, não os dados)
//   explicacao → por que o número não serve mais, em português simples
const REJEICOES_COM_NUMERO_QUEIMADO: Record<string, { codigo: 'NUMERO_JA_USADO' | 'NUMERO_INUTILIZADO'; explicacao: string }> = {
  '539': {
    codigo: 'NUMERO_JA_USADO',
    explicacao: 'este número já foi usado em outra nota, com outra chave de acesso',
  },
  '206': {
    codigo: 'NUMERO_INUTILIZADO',
    explicacao: 'este número já foi inutilizado na Sefaz (declarado como não usado) e não pode mais ser usado',
  },
  // Ponto em aberto (CHANGELOG, 2026-12-13): o código 204 (duplicidade com a MESMA chave) pode
  // pedir o mesmo tratamento. Não incluído de propósito: falta ver como a NotaBig o devolve.
}

// Os códigos da tabela acima (FIS-07 §6.1.5: um número rejeitado com eles está queimado, não é buraco).
export const CODIGOS_QUE_QUEIMAM_O_NUMERO: readonly string[] = Object.keys(REJEICOES_COM_NUMERO_QUEIMADO)

// 409: a Sefaz rejeitou o NÚMERO da nota. A mensagem manda usar OUTRO número e uma ref NOVA
// (a plataforma recusa a mesma ref com outro número: REF_JA_USADA_COM_OUTRO_NUMERO) e avisa
// que a nota anterior ficou registrada como rejeitada (o registro continua REJEITADA).
function numeroQueimadoPelaSefaz(
  regra: { codigo: 'NUMERO_JA_USADO' | 'NUMERO_INUTILIZADO'; explicacao: string },
  nota: RespostaDaSefaz,
): ErroDeNegocio {
  return new ErroDeNegocio(regra.codigo,
    `A Sefaz rejeitou o número desta nota (${daSefaz(nota)}): ${regra.explicacao}. `
    // FIS-07 §8: com a numeração da plataforma, a nota também pode ir SEM o campo numero.
    + 'Envie a nota com uma ref nova e OUTRO número (ou sem o campo numero, para a plataforma escolher o próximo); '
    + 'a plataforma recusa a mesma ref com outro número: REF_JA_USADA_COM_OUTRO_NUMERO. '
    + 'A nota anterior ficou registrada como rejeitada.', 'CONFLITO')
}

// Porta de entrada da tradução de uma rejeição da Sefaz: se o código está na tabela acima, o
// número está queimado (409); senão é a rejeição comum (422), que se corrige com a mesma ref.
export function traduzirRejeicaoDaSefaz(nota: RespostaDaSefaz): ErroDeNegocio {
  const codigo = (nota.codigoSefaz ?? '').trim()
  // hasOwn: só vale uma linha da tabela (um texto como "constructor" não pode achar nada herdado do objeto).
  const regra = Object.hasOwn(REJEICOES_COM_NUMERO_QUEIMADO, codigo) ? REJEICOES_COM_NUMERO_QUEIMADO[codigo] : undefined
  return regra ? numeroQueimadoPelaSefaz(regra, nota) : notaRejeitadaPelaSefaz(nota)
}

// 409: nota denegada não volta; o número fica gasto.
export function notaDenegadaPelaSefaz(nota: RespostaDaSefaz): ErroDeNegocio {
  return new ErroDeNegocio('NOTA_DENEGADA_PELA_SEFAZ',
    `A Sefaz denegou a nota (${daSefaz(nota)}). Este número não pode ser usado de novo.`, 'CONFLITO')
}

// 409 com o texto da NotaBig (ela não manda código por causa: N1).
export function numeroJaUsado(mensagemDaNotabig: string): ErroDeNegocio {
  return new ErroDeNegocio('NUMERO_JA_USADO', mensagemDaNotabig, 'CONFLITO')
}

export function emitenteSemCertificado(): ErroDeNegocio {
  return new ErroDeNegocio('EMITENTE_SEM_CERTIFICADO',
    'O CNPJ emitente não tem certificado ativo na NotaBig. Envie o certificado (POST /v2/fiscal/certificados) e tente de novo.', 'CONFLITO')
}

// A própria NotaBig recusou o ambiente (ex.: produção ainda não liberada para o CNPJ): o texto é o dela.
export function ambienteNaoLiberadoPelaNotabig(mensagemDaNotabig: string): ErroDeNegocio {
  return new ErroDeNegocio('AMBIENTE_NAO_LIBERADO', mensagemDaNotabig, 'CONFLITO')
}

// 409: a mesma ref está sendo emitida agora (na NotaBig ou por outra chamada nossa).
export function refEmProcessamento(): ErroDeNegocio {
  return new ErroDeNegocio('REF_EM_PROCESSAMENTO', 'Esta nota está sendo emitida agora. Repita em alguns segundos.', 'CONFLITO')
}

// 409: a ref já existe no nosso registro com outros valores (a ref é a identidade da nota).
export function refJaUsadaComOutroNumero(registro: { ref: string; numero: number; serie: number; modelo: number; ambiente: number }): ErroDeNegocio {
  return new ErroDeNegocio('REF_JA_USADA_COM_OUTRO_NUMERO',
    `A ref ${registro.ref} já foi usada com o número ${registro.numero}, série ${registro.serie}, modelo ${registro.modelo}, ambiente ${registro.ambiente}. Use outra ref ou os mesmos valores.`,
    'CONFLITO')
}

export function notaNaoEncontrada(): ErroDeNegocio {
  return new ErroDeNegocio('NOTA_NAO_ENCONTRADA', 'Não há nota com esta ref para este CNPJ.', 'NAO_ENCONTRADO')
}
