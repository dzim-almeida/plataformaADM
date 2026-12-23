// ============================================================================
// O guard global da licença no app INTEIRO (licença SPEC-03 §10, casos 12 a 20).
//
// Sobe o AppModule de verdade, com PostgreSQL (o banco descartável dos testes): assim a ordem dos
// guards conferida aqui é a do app.module.ts, a mesma da produção. Só ficam de mentira a nuvem do
// backup, a agenda das tarefas e os relógios (para "passar" os 30 segundos do cache sem esperar).
//
// Fica em apps/api/testes/ porque junta licença, fiscal, backup e legado-erp: um módulo só pode
// importar o outro pelo index.ts.
// ============================================================================
import { afterAll, beforeAll, describe, expect, inject, it, vi } from 'vitest'
import { Controller, Get, Req, type INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import type { Request } from 'express'
import { randomUUID } from 'node:crypto'
import { AppModule } from '../src/app.module'
import { ARMAZENAMENTO_NA_NUVEM, RELOGIO as RELOGIO_DO_BACKUP } from '../src/modulos/backup/tokens'
import { ArmazenamentoEmMemoria } from '../src/modulos/backup/testes/em-memoria/outras-portas-em-memoria'
import { abrirBanco, apagarSemeadas, semearLicencaFiscal, type Semeada } from '../src/modulos/fiscal/testes/apoio/licencas-sql'
import { ExigeModulo, LEITURA_DA_LICENCA, SemVerificacaoDeLicenca, type LeituraDaLicenca } from '../src/modulos/licenca'
import { RelogioDeTeste } from '../src/modulos/licenca/testes/em-memoria/leitura-em-memoria'
import { AGENDADOR, AgendadorPgBoss } from '../src/plataforma/agendador/agendador'
import type { BancoDeDados } from '../src/plataforma/banco/banco-de-dados'
import { conferirRotasNoBoot } from '../src/plataforma/seguranca/conferir-rotas-no-boot'
import { RotaDoAdmin, RotaDoErp, RotaDoErpLegada, RotaPublica } from '../src/plataforma/seguranca/decorators'
import { SEGREDO_DO_ADMIN, chaves, tokenDoAdmin, tokenDoErp } from '../src/plataforma/seguranca/testes/apoio'
import { RELOGIO_DA_LICENCA } from './apoio/licenca-em-memoria'

// Rotas que só existem neste teste: uma para cada combinação de carimbos.
@Controller('v2/erp/teste-da-licenca')
class RotasDoErpDeTeste {
  // Devolve o req.erp: se ele chegou até aqui, o guard da plataforma rodou antes.
  @Get('comum') @RotaDoErp() comum(@Req() req: Request) { return req.erp }
  @Get('com-nfe') @RotaDoErp() @ExigeModulo('NFE') comNfe() { return { ok: true } }
  @Get('dispensada') @RotaDoErp() @SemVerificacaoDeLicenca('teste: a loja precisa poder sair') dispensada() { return { ok: true } }
}
@Controller('teste-da-licenca')
class OutrasRotasDeTeste {
  @Get('publica') @RotaPublica() publica() { return { ok: true } }
  @Get('admin') @RotaDoAdmin() admin() { return { ok: true } }
  @Get('antiga') @RotaDoErpLegada() antiga() { return { ok: true } }
}

let app: INestApplication
let url: string
let banco: BancoDeDados
const semeadas: Semeada[] = [] // tudo o que o teste criou no banco, para apagar no fim
const relogio = new RelogioDeTeste(new Date()) // começa na hora de verdade; o teste avança quando quer
const armazenamento = new ArmazenamentoEmMemoria(new Map(), () => relogio.agora()) // o "bucket" do backup
let consultas: { obterDireitos: ReturnType<typeof vi.spyOn>; hwidRevogado: ReturnType<typeof vi.spyOn> }

beforeAll(async () => {
  banco = abrirBanco()
  // As variáveis que o AppModule lê do ambiente. "stubEnv" troca só durante este arquivo de teste.
  vi.stubEnv('DATABASE_URL', inject('urlDoBancoDeTeste'))
  vi.stubEnv('JWT_SECRET', SEGREDO_DO_ADMIN)
  vi.stubEnv('LICENCA_PUBLIC_KEY', Buffer.from(chaves.publicKey).toString('base64')) // em base64, como na VPS
  vi.stubEnv('LOG_NIVEL', 'fatal')
  // Garantia: nenhuma versão mínima, nem credencial de fora, entra no teste.
  for (const nome of ['ERP_VERSAO_MINIMA', 'NOTABIG_URL_BASE', 'NOTABIG_TOKEN']) vi.stubEnv(nome, '')

  const semAgenda = { registrar: async () => {}, remover: async () => {} } // agenda que não faz nada
  const modulo = await Test.createTestingModule({ imports: [AppModule], controllers: [RotasDoErpDeTeste, OutrasRotasDeTeste] })
    .overrideProvider(AgendadorPgBoss).useValue(semAgenda)
    .overrideProvider(AGENDADOR).useValue(semAgenda)
    .overrideProvider(ARMAZENAMENTO_NA_NUVEM).useValue(armazenamento)
    .overrideProvider(RELOGIO_DA_LICENCA).useValue(relogio)
    .overrideProvider(RELOGIO_DO_BACKUP).useValue(relogio)
    .compile()
  app = modulo.createNestApplication({ logger: false })
  await app.init()
  conferirRotasNoBoot(app)
  await app.listen(0)
  url = await app.getUrl()

  // "Espiões": contam as chamadas à leitura da licença, sem mudar o que ela responde.
  const leitura = app.get<LeituraDaLicenca>(LEITURA_DA_LICENCA, { strict: false })
  consultas = { obterDireitos: vi.spyOn(leitura, 'obterDireitos'), hwidRevogado: vi.spyOn(leitura, 'hwidRevogado') } as typeof consultas
})
afterAll(async () => {
  await app?.close()
  await apagarSemeadas(banco, semeadas)
  await banco.onModuleDestroy() // fecha a conexão que o próprio teste abriu
  vi.unstubAllEnvs()
})

// Cria uma licença no banco e a guarda na lista do que apagar.
async function semear(dados: Parameters<typeof semearLicencaFiscal>[1] = {}) {
  const semeada = await semearLicencaFiscal(banco, dados)
  semeadas.push(semeada)
  return semeada.licencaId
}
const mudarStatus = (licencaId: string, status: string) =>
  banco.consultar('UPDATE public.licencas SET status = $2::"StatusLicenca" WHERE id = $1', [licencaId, status])
const revogarMaquina = (licencaId: string, hwid: string) =>
  banco.consultar('INSERT INTO public.licencas_hwids_revogados (id, "licencaId", hwid) VALUES ($1, $2, $3)', [randomUUID(), licencaId, hwid])

// Chama uma rota com o token da licença e devolve o status e o corpo.
async function chamar(metodo: 'GET' | 'POST', caminho: string, licencaId: string | null, opcoes: { hwid?: string; corpo?: unknown } = {}) {
  const resposta = await fetch(url + caminho, {
    method: metodo,
    headers: {
      'Content-Type': 'application/json', 'X-ERP-Versao': '2.14.0',
      ...(licencaId === null ? {} : { Authorization: `Bearer ${tokenDoErp({ licencaId, hwid: opcoes.hwid ?? 'HWID-1' })}` }),
    },
    body: opcoes.corpo === undefined ? undefined : JSON.stringify(opcoes.corpo),
  })
  return { status: resposta.status, corpo: await resposta.json() }
}
const COMUM = '/v2/erp/teste-da-licenca/comum'

describe('guard global da licença nas rotas de teste', () => {
  it('12 e 16. licença ATIVA passa, e o req.erp já veio preenchido pelo guard da plataforma', async () => {
    const licencaId = await semear()
    expect(await chamar('GET', COMUM, licencaId)).toEqual({ status: 200, corpo: { data: { licencaId, hwid: 'HWID-1' } } })
  })

  it('16b. sem token quem recusa é a plataforma (401), antes de qualquer consulta à licença', async () => {
    consultas.obterDireitos.mockClear() // zera a contagem do espião
    expect((await chamar('GET', COMUM, null)).status).toBe(401)
    expect(consultas.obterDireitos).not.toHaveBeenCalled()
  })

  it('13. licença REVOGADA → 403 LICENCA_REVOGADA', async () => {
    const licencaId = await semear({ status: 'REVOGADA' })
    expect(await chamar('GET', COMUM, licencaId))
      .toEqual({ status: 403, corpo: { erro: { codigo: 'LICENCA_REVOGADA', mensagem: 'Licença revogada. Acesso negado.', detalhes: null } } })
  })

  it('13b. bloqueio e reativação valem em até 30 segundos (D7), com o cache de verdade no app', async () => {
    const licencaId = await semear()
    expect((await chamar('GET', COMUM, licencaId)).status).toBe(200)
    await mudarStatus(licencaId, 'SUSPENSA')
    expect((await chamar('GET', COMUM, licencaId)).status).toBe(200) // ainda com os fatos de antes
    relogio.avancar(31)
    expect((await chamar('GET', COMUM, licencaId)).status).toBe(403)
    await mudarStatus(licencaId, 'ATIVA')
    relogio.avancar(31)
    expect((await chamar('GET', COMUM, licencaId)).status).toBe(200)
  })

  it('a mesma licença, sem NFE: passa na rota comum e é recusada na que exige o módulo', async () => {
    const licencaId = await semear()
    expect((await chamar('GET', COMUM, licencaId)).status).toBe(200)
    const comNfe = await chamar('GET', '/v2/erp/teste-da-licenca/com-nfe', licencaId)
    expect([comNfe.status, comNfe.corpo.erro.codigo]).toEqual([403, 'MODULO_FISCAL_NAO_CONTRATADO'])
  })

  it('14. rota @SemVerificacaoDeLicenca com licença REVOGADA → 200', async () => {
    expect((await chamar('GET', '/v2/erp/teste-da-licenca/dispensada', await semear({ status: 'REVOGADA' }))).status).toBe(200)
  })

  it('15 e 17. rota pública, do painel e antiga do ERP: o guard não age nem consulta a licença', async () => {
    const licencaId = await semear({ status: 'REVOGADA' })
    consultas.obterDireitos.mockClear()
    consultas.hwidRevogado.mockClear()
    expect((await chamar('GET', '/teste-da-licenca/publica', null)).status).toBe(200) //     sem token nenhum
    expect((await chamar('GET', '/teste-da-licenca/antiga', licencaId)).status).toBe(200) // @RotaDoErpLegada (P-08)
    const admin = await fetch(`${url}/teste-da-licenca/admin`, { headers: { Authorization: `Bearer ${tokenDoAdmin()}` } })
    expect(admin.status).toBe(200)
    expect(consultas.obterDireitos).not.toHaveBeenCalled()
    expect(consultas.hwidRevogado).not.toHaveBeenCalled()
  })
})

describe('rotas de verdade', () => {
  it('18. POST /erp/fiscal/nfe/emitir (rota antiga) continua recusando suspensa e máquina revogada pelo guard dela (P-07)', async () => {
    const suspensa = await chamar('POST', '/erp/fiscal/nfe/emitir', await semear({ status: 'SUSPENSA' }), { corpo: {} })
    expect(suspensa.status).toBe(403)
    // O texto antigo, e não o novo: prova de que quem recusou foi o guard da rota antiga.
    expect(JSON.stringify(suspensa.corpo)).toContain('Licença suspensa — fiscal indisponível.')

    const licencaId = await semear()
    await revogarMaquina(licencaId, 'HWID-VELHO')
    const revogada = await chamar('POST', '/erp/fiscal/nfe/emitir', licencaId, { hwid: 'HWID-VELHO', corpo: {} })
    expect([revogada.status, revogada.corpo.codigo]).toEqual([401, 'LICENCA_HWID_REVOGADO'])
  })

  it('19. GET /v2/erp/backups/status: SUSPENSA → 200 com o motivo; máquina revogada → 401 (P-09)', async () => {
    const licencaId = await semear({ status: 'SUSPENSA' })
    const status = await chamar('GET', '/v2/erp/backups/status', licencaId)
    expect([status.status, status.corpo.data.planoPermiteBackup]).toEqual([200, false])

    await revogarMaquina(licencaId, 'HWID-VELHO')
    const revogada = await chamar('GET', '/v2/erp/backups/status', licencaId, { hwid: 'HWID-VELHO' })
    expect([revogada.status, revogada.corpo.erro.codigo]).toEqual([401, 'LICENCA_HWID_REVOGADO'])
  })

  it('20. a licença é suspensa no meio do envio: confirmar ainda confirma, e um envio novo → 403 LICENCA_SUSPENSA (P-09)', async () => {
    const licencaId = await semear()
    const { corpo: { data: { cicloCorrente } } } = await chamar('GET', '/v2/erp/backups/status', licencaId)
    const pedido = { tipo: 'full', ciclo: cicloCorrente, tamanhoBytes: 31_457_280, codigoConteudo: 'c'.repeat(64) }
    const envio = await chamar('POST', '/v2/erp/backups/envios', licencaId, { corpo: pedido })
    expect(envio.status).toBe(201)
    armazenamento.objetos.set(envio.corpo.data.chave, 31_457_280) // "o arquivo subiu"

    await mudarStatus(licencaId, 'SUSPENSA')
    relogio.avancar(31) // o cache de 30 segundos já venceu: o guard lê a suspensão
    const confirmar = await chamar('POST', `/v2/erp/backups/envios/${envio.corpo.data.uploadId}/confirmar`, licencaId, { corpo: { ok: true } })
    expect([confirmar.status, confirmar.corpo.data?.confirmado]).toEqual([200, true])
    const outro = await chamar('POST', '/v2/erp/backups/envios', licencaId, { corpo: pedido })
    expect([outro.status, outro.corpo.erro.codigo]).toEqual([403, 'LICENCA_SUSPENSA'])
  })

  it('config do fiscal: responde sem o módulo e sem a ficha; as rotas de nota exigem o módulo', async () => {
    const licencaId = await semear()
    const config = await chamar('GET', '/v2/erp/fiscal/config', licencaId)
    expect([config.status, config.corpo.data.pendencias]).toEqual([200, ['MODULO_NFE_AUSENTE', 'EMPRESA_NAO_CONFIGURADA']])
    const nota = await chamar('GET', '/v2/erp/fiscal/nfe/ref-1', licencaId)
    expect([nota.status, nota.corpo.erro.codigo]).toEqual([403, 'MODULO_FISCAL_NAO_CONTRATADO'])
  })
})
