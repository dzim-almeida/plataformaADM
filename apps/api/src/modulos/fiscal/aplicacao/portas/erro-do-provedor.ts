// ============================================================================
// O erro que a infra do provedor fiscal (hoje a NotaBig) lança (fiscal FIS-01 §6.3).
//
// Mora em aplicacao/portas/ (e não no domínio) porque faz parte do CONTRATO entre os
// casos de uso e a infra: a porta diz "quando a chamada falhar, eu lanço um
// ErroDoProvedor com este desfecho". O domínio não sabe que existe um provedor.
// A tradução para ErroDeNegocio fica em aplicacao/erros-do-provedor.ts.
// (Fase 4 da refatoração: o conteúdo veio de dominio/erros.ts sem mudança.)
// (Fase 5: os "extras" ganharam um tipo fechado, ExtrasDoErro, no lugar do
// Record<string, unknown>; os casos de uso leem cada campo sem "typeof".)
// ============================================================================
// NotaDoProvedor: a nota já traduzida que a infra guarda nos extras quando a Sefaz rejeita ou denega.
import type { NotaDoProvedor } from './emissor-fiscal'

// O que aconteceu com a chamada à NotaBig. Na FIS-04 esta diferença decide se o
// registro da nota fica 'ENVIANDO' (a nota PODE existir lá) ou vira 'RECUSADA' (não existe).
export type DesfechoDoErro =
  | 'RECUSADO_ANTES_DA_SEFAZ' // 422 com camada conta/regras ou campo faltando: nada foi à Sefaz
  | 'RECUSADO_PELA_SEFAZ' //     422 com camada sefaz: rejeitada ou denegada (a nota vem junto)
  | 'EM_ANDAMENTO' //            409: a mesma ref está sendo emitida agora
  | 'INCERTO' //                 tempo esgotado, rede, 5xx ou resposta estranha: PODE ter dado certo lá
  | 'CREDENCIAL_RECUSADA' //     401 ou 403: problema NOSSO (token ou permissão)
  | 'LIMITE_EXCEDIDO' //         429 (com Retry-After)
  | 'NAO_ENCONTRADO' //          404: quem chamou decide se é "não existe" ou "chave de teste errada"

// Um campo que a NotaBig apontou, já no formato da api-contract §5 ({ campo, mensagem }).
export type CampoRecusado = { campo: string; mensagem: string }

// As "camadas" de uma recusa 422 da NotaBig (fiscal FIS-03 §6.4):
export type CamadaDaRecusa =
  | 'conta' //  a conta da nota não fecha (refeita centavo a centavo)
  | 'regras' // o XML não passou nas regras da Sefaz conferidas antes
  | 'sefaz' //  a Sefaz rejeitou ou denegou

// Lista FECHADA dos motivos que a infra reconhece PELO TEXTO de um 422 "sem camada" (premissas
// DV-26 e D-9: a NotaBig ainda não manda um código por causa). Cada caso de uso decide se o motivo vale para ele.
// Por ser uma união de textos, escrever um motivo errado (ex.: 'NOTA_NAO_AUTORIZDA') é erro de COMPILAÇÃO
// (o teste testes/extras-do-erro.test.ts mostra isso com "@ts-expect-error").
export type MotivoLocal =
  | 'NUMERO_JA_USADO' //              emissão: o número já foi usado nesta série
  | 'EMITENTE_SEM_CERTIFICADO' //     emissão, eventos e inutilização: a empresa não tem certificado A1 na NotaBig
  | 'AMBIENTE_NAO_LIBERADO' //        emissão e inutilização: a NotaBig não libera este ambiente (ex.: produção)
  | 'NOTA_NAO_AUTORIZADA' //          eventos: a nota ainda não foi autorizada
  | 'LIMITE_DE_CARTAS_ATINGIDO' //    carta: já há 20 cartas de correção
  | 'CARTA_NAO_PERMITIDA_NO_CUPOM' // carta: NFC-e (cupom) não aceita carta de correção

// O que a Sefaz respondeu a um evento ou a uma inutilização recusados (os dois podem faltar: null).
export type RespostaDaSefazNoErro = {
  codigoSefaz?: string | null // ex.: '221', '573'; no 501 do cancelamento, '501'
  motivo?: string | null //      o texto da Sefaz (ex.: 'Duplicidade de evento')
}

// Tudo o que a infra/notabig grava hoje nos "extras" de um ErroDoProvedor. Cada campo é opcional
// ("?"): só aparece na recusa que o produz. Os nomes são os mesmos de antes (os testes conferem o formato).
export type ExtrasDoErro = RespostaDaSefazNoErro & { // "&" junta os campos da resposta da Sefaz com os de baixo
  camada?: CamadaDaRecusa | null // a camada do 422 (null = 422 sem camada)
  motivoLocal?: MotivoLocal //      só quando o texto do 422 foi reconhecido
  nota?: NotaDoProvedor //          emissão rejeitada ou denegada pela Sefaz: a nota veio junto
  prazoEncerrado?: boolean //       só no 501 do cancelamento (fora do prazo)
  numerosUsados?: number[] //       inutilização: números da faixa que já têm nota emitida na NotaBig
  arquivoCorrompido?: boolean //    arquivos: o 500 "não confere com o sha256"
}

// Erro que a infra da NotaBig lança. NUNCA sai do módulo: o caso de uso sempre o
// traduz (com traduzirErroDoProvedor ou com a função da spec da rota) antes do controller.
export class ErroDoProvedor extends Error {
  constructor(
    readonly desfecho: DesfechoDoErro,
    mensagem: string, //                                o texto da NotaBig ("message"), sem alterar
    readonly statusHttp: number | null, //              o status que a NotaBig devolveu (null = nem respondeu)
    readonly camposRecusados: CampoRecusado[] = [], //  errors/divergências/problemas já traduzidos
    readonly extras: ExtrasDoErro = {}, //              o que a spec da rota precisa (camada, nota...), com tipo fechado
    readonly idDaRequisicao: string | null = null, //   o X-Request-Id enviado, para o log
    readonly segundosParaEsperar: number | null = null, // Retry-After do 429
  ) {
    super(mensagem)
    this.name = 'ErroDoProvedor'
  }
}
