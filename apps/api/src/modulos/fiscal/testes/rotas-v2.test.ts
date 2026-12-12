// Testes das rotas /v2 do fiscal (fiscal FIS-01 §10.7 item 6; critérios 1, 9, 10, 12, 13 e 14).
// Sobe o app de verdade (middleware de log, pipe, envelope, filtro de erros e guard global da
// plataforma + o FiscalModule) apontando para a NotaBig falsa. Roda sem banco e sem rede.
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import { Global, Module, type INestApplication, type MiddlewareConsumer, type NestModule } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { CONFIGURACAO } from '../../../plataforma/config/configuracao'
import { HttpModule } from '../../../plataforma/http/http.module'
import { LOGGER } from '../../../plataforma/logs/logger'
import { RegistroDeRequisicaoMiddleware } from '../../../plataforma/logs/registro-de-requisicao.middleware'
import { conferirRotasNoBoot } from '../../../plataforma/seguranca/conferir-rotas-no-boot'
import { SegurancaModule } from '../../../plataforma/seguranca/seguranca.module'
import { configuracaoDeTeste, tokenDoAdmin, tokenDoErp } from '../../../plataforma/seguranca/testes/apoio'
import { FiscalModule, RELOGIO } from '../fiscal.module'
import { logCapturado } from './apoio/log-capturado'
import { subirNotabigFalsa, type NotabigFalsa } from './apoio/notabig-falsa'
import { RelogioParado } from './em-memoria/portas-em-memoria'

// Segredos de mentira: o teste procura por eles no log e na resposta para garantir que NÃO aparecem.
const TOKEN_NOTABIG = '1|nbk_token-de-mentira-para-teste'
const CHAVE_TESTE = 'chave-de-teste-de-mentira'
const PERMISSOES = ['nfe:emitir', 'nfe:consultar', 'nfe:cancelar', 'nfe:corrigir', 'nfe:inutilizar', 'certificados:gerir']
const corpoDoEu = { id: 1, nome: 'plataforma-exemplo', permissoes: PERMISSOES, token_vence_em: '2026-12-24T12:00:00+00:00', extra_da_notabig: 'x' }

// Sobe um app de teste com a configuração dada (com ou sem a NotaBig).
async function subirApp(configFiscal: Record<string, unknown>) {
  const log = logCapturado()
  const config = {
    ...configuracaoDeTeste, NOTABIG_TIMEOUT_MS: 2000, FISCAL_AMBIENTES_LIBERADOS: [2], FISCAL_AVISO_VENCIMENTO_DIAS: 30,
    FISCAL_ANEXAR_REGISTRO: false, ...configFiscal,
  }

  // A base do app: configuração, logger capturado e o middleware que dá o id a cada requisição.
  @Global()
  @Module({
    providers: [{ provide: CONFIGURACAO, useValue: config }, { provide: LOGGER, useValue: log.logger }],
    exports: [CONFIGURACAO, LOGGER],
  })
  class BaseDeTeste implements NestModule {
    configure(consumidor: MiddlewareConsumer) { consumidor.apply(RegistroDeRequisicaoMiddleware).forRoutes('{*caminho}') }
  }

  const modulo = await Test.createTestingModule({ imports: [BaseDeTeste, HttpModule, SegurancaModule, FiscalModule] })
    // Relógio parado em 2026-12-12: o token de 2026-12-24 vence em 12 dias.
    .overrideProvider(RELOGIO).useValue(new RelogioParado(new Date('2026-12-12T12:00:00Z')))
    .compile()
  const app: INestApplication = modulo.createNestApplication({ logger: false })
  await app.init()
  conferirRotasNoBoot(app) // toda rota do fiscal declarou quem pode chamar (senão lança)
  await app.listen(0)
  return { app, url: await app.getUrl(), log }
}

let falsa: NotabigFalsa
let comNotabig: Awaited<ReturnType<typeof subirApp>>
let semNotabig: Awaited<ReturnType<typeof subirApp>>

beforeAll(async () => {
  falsa = await subirNotabigFalsa()
  comNotabig = await subirApp({ NOTABIG_URL_BASE: falsa.url, NOTABIG_TOKEN: TOKEN_NOTABIG, NOTABIG_CHAVE_TESTE: CHAVE_TESTE })
  semNotabig = await subirApp({})
})
afterAll(async () => {
  await comNotabig.app.close()
  await semNotabig.app.close()
  await falsa.fechar()
})
beforeEach(() => {
  falsa.pedidos.length = 0
  falsa.responder = () => ({ status: 200, corpo: corpoDoEu })
})

const doAdmin = () => ({ Authorization: `Bearer ${tokenDoAdmin()}` })

async function chamar(base: string, caminho: string, cabecalhos: Record<string, string> = {}) {
  const resposta = await fetch(base + caminho, { headers: cabecalhos })
  return { status: resposta.status, corpo: await resposta.json() }
}

describe('GET /v2/fiscal/eu', () => {
  it('14. sem token → 401; token que não é do painel (outro segredo ou token do ERP) → 401', async () => {
    expect((await chamar(comNotabig.url, '/v2/fiscal/eu')).status).toBe(401)
    expect((await chamar(comNotabig.url, '/v2/fiscal/eu', { Authorization: `Bearer ${tokenDoAdmin('outro-segredo-qualquer')}` })).status).toBe(401)
    expect((await chamar(comNotabig.url, '/v2/fiscal/eu', { Authorization: `Bearer ${tokenDoErp()}` })).status).toBe(401)
    // O "403 para quem não é admin" do critério 14 NÃO é testado: o guard de admin do /v2 não confere
    // papel (a PLAT-04 deixou @Roles de fora). Divergência DV-35, registrada na FIS-01 (Revisão 3).
    expect(falsa.pedidos).toHaveLength(0) // a NotaBig nem foi chamada
  })

  it('9. admin → 200 com { data } só com os 5 campos, todas as permissões na ordem e o aviso de 12 dias', async () => {
    const { status, corpo } = await chamar(comNotabig.url, '/v2/fiscal/eu', doAdmin())
    expect(status).toBe(200)
    expect(corpo).toEqual({
      data: {
        id: 1, nome: 'plataforma-exemplo', permissoes: PERMISSOES, tokenVenceEm: '2026-12-24T12:00:00+00:00',
        aviso: 'O token da NotaBig vence em 12 dias. Providencie a troca.',
      },
    })
  })

  it('1. sem as variáveis da NotaBig → 503 NOTABIG_NAO_CONFIGURADA, sem chamar a NotaBig', async () => {
    const { status, corpo } = await chamar(semNotabig.url, '/v2/fiscal/eu', doAdmin())
    expect(status).toBe(503)
    expect(corpo).toEqual({
      erro: { codigo: 'NOTABIG_NAO_CONFIGURADA', mensagem: 'A integração com a NotaBig não está configurada nesta plataforma. Avise o suporte técnico.', detalhes: null },
    })
    expect(falsa.pedidos).toHaveLength(0)
  })

  it('12. 401 → 503; 404 → 503; 429 → 429 com os segundos; todos com detalhes null', async () => {
    const casos: [number, number, string, Record<string, string>?][] = [
      [401, 503, 'NOTABIG_CREDENCIAL_RECUSADA'],
      [404, 503, 'NOTABIG_CONFIGURACAO_INVALIDA'],
      [429, 429, 'NOTABIG_LIMITE_DE_PEDIDOS', { 'Retry-After': '17' }],
    ]
    for (const [daNotabig, nosso, codigo, cabecalhos] of casos) {
      falsa.responder = () => ({ status: daNotabig, corpo: { message: 'x' }, cabecalhos })
      const { status, corpo } = await chamar(comNotabig.url, '/v2/fiscal/eu', doAdmin())
      expect([status, corpo.erro.codigo, corpo.erro.detalhes], String(daNotabig)).toEqual([nosso, codigo, null])
    }
  })

  it('8. 200 com corpo que não é JSON, ou sem permissoes → 503 NOTABIG_RESPOSTA_INESPERADA', async () => {
    for (const corpo of ['ok', { ...corpoDoEu, permissoes: undefined }]) {
      falsa.responder = () => ({ status: 200, corpo })
      const resposta = await chamar(comNotabig.url, '/v2/fiscal/eu', doAdmin())
      expect([resposta.status, resposta.corpo.erro.codigo]).toEqual([503, 'NOTABIG_RESPOSTA_INESPERADA'])
    }
  })

  it('13. X-Request-Id de 32 hexadecimais na entrada → a NotaBig recebe o mesmo id com hífens, igual ao idNaNotabig do log', async () => {
    const id = '0123456789abcdef0123456789abcdef'
    const resposta = await fetch(comNotabig.url + '/v2/fiscal/eu', { headers: { ...doAdmin(), 'X-Request-Id': id } })
    expect(resposta.headers.get('x-request-id')).toBe(id) // a plataforma devolve o id original
    const recebido = falsa.pedidos[0]?.cabecalhos['x-request-id']
    expect(recebido).toBe('01234567-89ab-cdef-0123-456789abcdef')
    const linha = comNotabig.log.linhas().filter(l => l.tipo === 'notabig').at(-1)
    expect(linha).toMatchObject({ idNaNotabig: recebido, requisicaoId: id, quem: 'adm-1', rota: '/eu' })
  })

  it('10. nenhum valor de token nem de chave de teste aparece na resposta nem no log', async () => {
    const { corpo } = await chamar(comNotabig.url, '/v2/fiscal/eu', doAdmin())
    const textoDaResposta = JSON.stringify(corpo)
    const textoDoLog = comNotabig.log.texto()
    for (const segredo of [TOKEN_NOTABIG, CHAVE_TESTE, 'nbk_']) {
      expect(textoDaResposta, segredo).not.toContain(segredo)
      expect(textoDoLog, segredo).not.toContain(segredo)
    }
    // Nenhum campo em snake_case nem o campo extra da NotaBig na resposta.
    expect(Object.keys(corpo.data).some(chave => chave.includes('_'))).toBe(false)
  })
})
