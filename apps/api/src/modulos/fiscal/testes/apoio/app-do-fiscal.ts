// ============================================================================
// Sobe o app de verdade para os testes das rotas novas do fiscal (FIS-05 a FIS-07):
// middleware de log, pipe, envelope, filtro de erros e guard global da plataforma
// + o FiscalModule, apontando para a NotaBig falsa. Roda sem banco e sem rede:
// o teste troca as portas que gravam (registro das notas, dos eventos...) por
// versões em memória.
// (Mesmo molde do subirApp do rotas-v2.test.ts, que fica como está.)
// ============================================================================
import { Global, Module, type INestApplication, type MiddlewareConsumer, type NestModule } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { AGENDADOR } from '../../../../plataforma/agendador/agendador'
import { CONFIGURACAO } from '../../../../plataforma/config/configuracao'
import { CONFIGURACAO_DO_FISCAL } from '../../config' // o token das variáveis do fiscal (decisão E-2)
import { HttpModule } from '../../../../plataforma/http/http.module'
import { LOGGER } from '../../../../plataforma/logs/logger'
import { RegistroDeRequisicaoMiddleware } from '../../../../plataforma/logs/registro-de-requisicao.middleware'
import { conferirRotasNoBoot } from '../../../../plataforma/seguranca/conferir-rotas-no-boot'
import { SegurancaModule } from '../../../../plataforma/seguranca/seguranca.module'
import { configuracaoDeTeste, tokenDoAdmin } from '../../../../plataforma/seguranca/testes/apoio'
import { FiscalModule } from '../../fiscal.module'
// O token da leitura do módulo licenca (pela porta da frente): sem banco, ele também é trocado.
import { LEITURA_DA_LICENCA, SERVIDOR_DA_LICENCA } from '../../../licenca'
// Os tokens (nomes únicos) das portas do fiscal, para trocar as implementações nos testes.
import {
  ASSINATURAS_DAS_NOTAS, FICHA_FISCAL, IDEMPOTENCIA_DO_ERP, LICENCAS_DO_FISCAL, NUMERACAO, REGISTRO_DE_EVENTOS,
  REGISTRO_DE_INUTILIZACOES, REGISTRO_DE_NOTAS, RELOGIO,
} from '../../tokens'
import { AssinaturasEmMemoria, FichaFiscalEmMemoria, IdempotenciaEmMemoria } from '../em-memoria/ponte-em-memoria'
import { LicencasDoFiscalEmMemoria } from '../em-memoria/licencas-do-fiscal-em-memoria'
import { RelogioParado } from '../em-memoria/portas-em-memoria'
import { RegistroDeEventosEmMemoria } from '../em-memoria/registro-de-eventos-em-memoria'
import { NumeracaoEmMemoria } from '../em-memoria/numeracao-em-memoria'
import { RegistroDeInutilizacoesEmMemoria } from '../em-memoria/registro-de-inutilizacoes-em-memoria'
import { RegistroDeNotasEmMemoria } from '../em-memoria/registro-de-notas-em-memoria'
import { logCapturado } from './log-capturado'

// Segredos de mentira: os testes procuram por eles no log e na resposta para garantir que NÃO aparecem.
export const TOKEN_NOTABIG = '1|nbk_token-de-mentira-para-teste'
export const CHAVE_TESTE = 'chave-de-teste-de-mentira'

// Troca de uma porta: [token do Nest, implementação em memória].
export type Troca = [symbol, unknown]

// As portas que usam o banco ganham, por padrão, uma versão em memória (os testes de rota rodam
// sem PostgreSQL). Uma troca pedida pelo teste para o MESMO token vence a padrão.
function trocasPadrao(): Troca[] {
  const notas = new RegistroDeNotasEmMemoria()
  const faixas = new RegistroDeInutilizacoesEmMemoria(notas.contadores)
  return [
    [REGISTRO_DE_NOTAS, notas],
    [REGISTRO_DE_EVENTOS, new RegistroDeEventosEmMemoria()],
    [REGISTRO_DE_INUTILIZACOES, faixas],
    [NUMERACAO, new NumeracaoEmMemoria(notas, faixas)],
    // FIS-09: a leitura da licença (SQL do legado) também fica em memória; os testes das rotas do ERP trocam por uma com licenças.
    [LICENCAS_DO_FISCAL, new LicencasDoFiscalEmMemoria()],
    // Fase 5 da refatoração: o FiscalModule importa o LicencaModule, cuja leitura usa o banco. Como a porta
    // LICENCAS_DO_FISCAL já está em memória (acima), ninguém chama esta leitura: um objeto vazio basta.
    [LEITURA_DA_LICENCA, {}],
    [SERVIDOR_DA_LICENCA, {}], // a gravação do servidor da loja (licença SPEC-02): também usaria o banco
    // FIS-13: idempotência, assinaturas e ficha da ponte das rotas antigas também ficam em memória (sem PostgreSQL).
    [IDEMPOTENCIA_DO_ERP, new IdempotenciaEmMemoria()],
    [ASSINATURAS_DAS_NOTAS, new AssinaturasEmMemoria()],
    [FICHA_FISCAL, new FichaFiscalEmMemoria()],
  ]
}

// "modulos": quais módulos Nest o app carrega (padrão: só o FiscalModule). O teste das rotas antigas (FIS-13)
// carrega o LegadoErpModule, que traz o fiscal e o backup juntos.
// "outrasConfiguracoes": tokens de variáveis de OUTROS módulos que também recebem o objeto "config" (decisão E-2).
// O teste das rotas antigas passa o do backup; daqui o fiscal não pode importá-lo (regra de fronteira).
export async function subirAppDoFiscal(opcoes: { config?: Record<string, unknown>; trocas?: Troca[]; modulos?: unknown[]; outrasConfiguracoes?: symbol[] } = {}) {
  const outrasConfiguracoes = opcoes.outrasConfiguracoes ?? [] // nenhum token extra, por padrão
  const log = logCapturado()
  const config = {
    ...configuracaoDeTeste, NOTABIG_TIMEOUT_MS: 2000, FISCAL_AMBIENTES_LIBERADOS: [2], FISCAL_AVISO_VENCIMENTO_DIAS: 30,
    FISCAL_ANEXAR_REGISTRO: false, FISCAL_RECONCILIACAO_ATIVA: false, FISCAL_RECONCILIACAO_IDADE_MINIMA_MINUTOS: 15,
    ...opcoes.config,
  }

  // A base do app: configuração, logger capturado e o middleware que dá o id a cada requisição.
  @Global()
  @Module({
    providers: [
      { provide: CONFIGURACAO, useValue: config }, { provide: LOGGER, useValue: log.logger },
      // O mesmo objeto também como variáveis do fiscal (decisão E-2): o fiscal lê só as chaves dele.
      { provide: CONFIGURACAO_DO_FISCAL, useValue: config },
      // E como variáveis de cada outro módulo pedido (ex.: o backup, que o LegadoErpModule traz).
      ...outrasConfiguracoes.map(token => ({ provide: token, useValue: config })),
      // Agendador falso (FIS-07): a tarefa de reconciliação liga/desliga no boot sem pg-boss.
      { provide: AGENDADOR, useValue: { registrar: async () => {}, remover: async () => {} } },
    ],
    exports: [CONFIGURACAO, CONFIGURACAO_DO_FISCAL, ...outrasConfiguracoes, LOGGER, AGENDADOR],
  })
  class BaseDeTeste implements NestModule {
    configure(consumidor: MiddlewareConsumer) { consumidor.apply(RegistroDeRequisicaoMiddleware).forRoutes('{*caminho}') }
  }

  let construtor = Test.createTestingModule({ imports: [BaseDeTeste, HttpModule, SegurancaModule, ...((opcoes.modulos ?? [FiscalModule]) as never[])] })
    .overrideProvider(RELOGIO).useValue(new RelogioParado(new Date('2026-12-12T12:00:00Z')))
  // As trocas padrão (banco → memória) e as pedidas pelo teste. "new Map" fica com a ÚLTIMA de cada token.
  const trocas = new Map<symbol, unknown>([...trocasPadrao(), ...(opcoes.trocas ?? [])])
  for (const [token, valor] of trocas) construtor = construtor.overrideProvider(token).useValue(valor)
  const modulo = await construtor.compile()
  const app: INestApplication = modulo.createNestApplication({ logger: false })
  await app.init()
  conferirRotasNoBoot(app) // toda rota do fiscal declarou quem pode chamar (senão lança)
  await app.listen(0)
  return { app, url: await app.getUrl(), log }
}

// Cabeçalho de um admin de verdade (papel ADMIN).
export const doAdmin = () => ({ Authorization: `Bearer ${tokenDoAdmin()}` })

// Chama uma rota JSON e devolve o status e o corpo já lido.
export async function chamarJson(url: string, metodo: 'GET' | 'POST' | 'PUT', cabecalhos: Record<string, string> = {}, corpo?: unknown) {
  const resposta = await fetch(url, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...cabecalhos },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  })
  const texto = await resposta.text()
  return { status: resposta.status, corpo: texto === '' ? null : JSON.parse(texto), cabecalhos: resposta.headers }
}
