// ============================================================================
// O erro que a infra do provedor fiscal (hoje a NotaBig) lança (fiscal FIS-01 §6.3).
//
// Mora em aplicacao/portas/ (e não no domínio) porque faz parte do CONTRATO entre os
// casos de uso e a infra: a porta diz "quando a chamada falhar, eu lanço um
// ErroDoProvedor com este desfecho". O domínio não sabe que existe um provedor.
// A tradução para ErroDeNegocio fica em aplicacao/erros-do-provedor.ts.
// (Fase 4 da refatoração: o conteúdo veio de dominio/erros.ts sem mudança.)
// ============================================================================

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

// Erro que a infra da NotaBig lança. NUNCA sai do módulo: o caso de uso sempre o
// traduz (com traduzirErroDoProvedor ou com a função da spec da rota) antes do controller.
export class ErroDoProvedor extends Error {
  constructor(
    readonly desfecho: DesfechoDoErro,
    mensagem: string, //                                o texto da NotaBig ("message"), sem alterar
    readonly statusHttp: number | null, //              o status que a NotaBig devolveu (null = nem respondeu)
    readonly camposRecusados: CampoRecusado[] = [], //  errors/divergências/problemas já traduzidos
    readonly extras: Record<string, unknown> = {}, //   o que a spec da rota precisa (camada, nota...)
    readonly idDaRequisicao: string | null = null, //   o X-Request-Id enviado, para o log
    readonly segundosParaEsperar: number | null = null, // Retry-After do 429
  ) {
    super(mensagem)
    this.name = 'ErroDoProvedor'
  }
}
