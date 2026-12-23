// ============================================================================
// As 5 rotas /v2/erp da licença, com PostgreSQL de verdade (licença SPEC-07 §10, casos 9 a 24).
// Sobe um app com a plataforma inteira (token, versão, limite por IP, erros) e o módulo da licença.
// ============================================================================
import { Global, Module, type INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import jwt from 'jsonwebtoken'
import { Writable } from 'node:stream'
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest'
import { AGENDADOR } from '../../../../plataforma/agendador/agendador'
import { BancoDeDados } from '../../../../plataforma/banco/banco-de-dados'
import { BancoModule } from '../../../../plataforma/banco/banco.module'
import { CONFIGURACAO } from '../../../../plataforma/config/configuracao'
import { HttpModule } from '../../../../plataforma/http/http.module'
import { LOGGER, criarLogger } from '../../../../plataforma/logs/logger'
import { conferirRotasNoBoot } from '../../../../plataforma/seguranca/conferir-rotas-no-boot'
import { SegurancaModule } from '../../../../plataforma/seguranca/seguranca.module'
import { chaves, configuracaoDeTeste, tokenDoErp } from '../../../../plataforma/seguranca/testes/apoio'
import { CONFIGURACAO_DA_LICENCA } from '../../config'
import { LicencaDoErpModule } from '../../licenca-do-erp.module'
import { Semeador, emDias, minutosAtras } from '../apoio/licencas-no-banco'

const CHAVE_PRIVADA = Buffer.from(chaves.privateKey).toString('base64') // em base64, como na VPS
const linhasDoLog: string[] = [] // tudo o que a API escreveu no log, para conferir que nenhuma chave vaza

// Sobe um app com as rotas ligadas ou desligadas.
async function subir(rotasAtivas: boolean) {
  const configuracao = { ...configuracaoDeTeste, DATABASE_URL: inject('urlDoBancoDeTeste') }
  const logger = criarLogger({ LOG_NIVEL: 'debug' }, new Writable({ write(pedaco, _c, fim) { linhasDoLog.push(String(pedaco)); fim() } }))
  @Global()
  @Module({
    providers: [
      { provide: CONFIGURACAO, useValue: configuracao },
      // Desligadas, a chave privada nem existe: é assim que a produção está hoje.
      { provide: CONFIGURACAO_DA_LICENCA, useValue: { LICENCA_ROTAS_ATIVAS: rotasAtivas, LICENCA_PRIVATE_KEY: rotasAtivas ? CHAVE_PRIVADA : undefined, LICENCA_TAREFAS_ATIVAS: false } },
      { provide: AGENDADOR, useValue: { registrar: async () => {}, remover: async () => {} } }, // as tarefas (SPEC-09) têm teste próprio
      { provide: LOGGER, useValue: logger },
    ],
    exports: [CONFIGURACAO, CONFIGURACAO_DA_LICENCA, AGENDADOR, LOGGER],
  })
  class BaseDeTeste {}
  const modulo = await Test.createTestingModule({ imports: [BaseDeTeste, BancoModule, HttpModule, SegurancaModule, LicencaDoErpModule] }).compile()
  const app = modulo.createNestApplication({ logger: false })
  app.getHttpAdapter().getInstance().set('trust proxy', 'loopback') // como no main.ts: o IP vem do X-Forwarded-For
  await app.listen(0)
  conferirRotasNoBoot(app)
  return { app, url: await app.getUrl() }
}

let ligado: { app: INestApplication; url: string }
let desligado: { app: INestApplication; url: string }
let semeador: Semeador
beforeAll(async () => {
  ligado = await subir(true)
  desligado = await subir(false)
  semeador = new Semeador(ligado.app.get(BancoDeDados))
})
afterAll(async () => {
  await semeador.apagarTudo()
  await ligado.app.close()
  await desligado.app.close()
})

// Cada chamada finge vir de um IP diferente, para o limite de 20 por minuto não atrapalhar os outros testes.
let proximoIp = 0
type Opcoes = { corpo?: unknown; token?: string; versao?: string | null; ip?: string; url?: string }
async function chamar(metodo: 'GET' | 'POST', rota: string, { corpo, token, versao = '2.14.0', ip = `10.0.${proximoIp >> 8}.${proximoIp++ & 255}`, url = ligado.url }: Opcoes = {}) {
  const resposta = await fetch(`${url}/v2/erp/${rota}`, {
    method: metodo,
    headers: {
      'Content-Type': 'application/json', 'X-Forwarded-For': ip,
      ...(versao === null ? {} : { 'X-ERP-Versao': versao }), ...(token === undefined ? {} : { Authorization: `Bearer ${token}` }),
    },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  })
  return { status: resposta.status, corpo: await resposta.json() }
}
// O status e o código do erro, que é o que o ERP lê.
const recusa = ({ status, corpo }: Awaited<ReturnType<typeof chamar>>) => [status, corpo.erro?.codigo]
const tokenDe = (licencaId: string, hwid = 'PC-1') => tokenDoErp({ licencaId, hwid })

describe('POST /v2/erp/conexoes', () => {
  it('9. conecta: 201 com o token, sem devolver a chave, e a sessão fica no banco', async () => {
    const { licencaId, chave } = await semeador.licenca({ venceEm: emDias(30) })
    const { status, corpo } = await chamar('POST', 'conexoes', { corpo: { chave, hwid: 'PC-1', nomeComputador: 'Balcão' } })
    expect(status).toBe(201)
    expect(corpo.data).toMatchObject({ licencaId, reconexao: false, limite: 2, gracePeriodDias: 7, emCarencia: false, dataLimiteCarencia: null, diasRestantes: 30, diasRestantesCarencia: null })
    expect(Object.keys(corpo.data).sort()).toEqual([
      'dataLimiteCarencia', 'diasRestantes', 'diasRestantesCarencia', 'emCarencia', 'gracePeriodDias', 'licencaId', 'limite', 'proximaValidacaoEm', 'reconexao', 'token', 'venceEm',
    ])
    expect(JSON.stringify(corpo)).not.toContain(chave)
    expect(await semeador.lerSessoes(licencaId)).toMatchObject([{ hwid: 'PC-1', nomeComputador: 'Balcão' }])
    // O token é aceito pela biblioteca do legado (jwt.verify com a chave pública) e pela própria plataforma (o heartbeat).
    expect(jwt.verify(corpo.data.token, chaves.publicKey)).toMatchObject({ licencaId, hwid: 'PC-1', limite: 2 })
    expect((await chamar('POST', 'heartbeats', { token: corpo.data.token })).status).toBe(200)
  })

  it('10. sem X-ERP-Versao → 400, nas três rotas sem token', async () => {
    for (const [metodo, rota] of [['POST', 'conexoes'], ['POST', 'validacoes'], ['GET', 'chave-publica']] as const)
      expect(recusa(await chamar(metodo, rota, { versao: null })), rota).toEqual([400, 'ERP_VERSAO_AUSENTE'])
  })

  it('11. sem hwid (ou vazio) → 422 com o campo, no conectar e no validar', async () => {
    for (const rota of ['conexoes', 'validacoes']) for (const hwid of [undefined, '', '  ']) {
      const { status, corpo } = await chamar('POST', rota, { corpo: { chave: 'X', hwid } })
      expect([status, corpo.erro.detalhes]).toEqual([422, [{ campo: 'hwid', mensagem: 'Informe a identificação da máquina.' }]])
    }
  })

  it('12. recusas: suspensa, transferida e chave inexistente, com detalhes null', async () => {
    const suspensa = await semeador.licenca({ status: 'SUSPENSA' })
    expect(await chamar('POST', 'conexoes', { corpo: { chave: suspensa.chave, hwid: 'PC-1' } }))
      .toEqual({ status: 403, corpo: { erro: { codigo: 'LICENCA_SUSPENSA', mensagem: 'Licença suspensa. Acesso negado.', detalhes: null } } })
    const trocada = await semeador.licenca()
    await semeador.revogar(trocada.licencaId, 'PC-VELHO')
    expect(recusa(await chamar('POST', 'conexoes', { corpo: { chave: trocada.chave, hwid: 'PC-VELHO' } }))).toEqual([403, 'LICENCA_TRANSFERIDA'])
    expect(recusa(await chamar('POST', 'conexoes', { corpo: { chave: 'NAO-EXISTE', hwid: 'PC-1' } }))).toEqual([404, 'LICENCA_NAO_ENCONTRADA'])
  })

  it('12b. vencida → 403, e a marca VENCIDA fica gravada mesmo com a recusa', async () => {
    const { licencaId, chave } = await semeador.licenca({ venceEm: emDias(-1) })
    expect(recusa(await chamar('POST', 'conexoes', { corpo: { chave, hwid: 'PC-1' } }))).toEqual([403, 'LICENCA_VENCIDA'])
    expect(await semeador.lerLicenca(licencaId)).toMatchObject({ status: 'VENCIDA' })
  })

  it('13. 5 caixas ao mesmo tempo numa licença de 2 vagas → 2 entram e 3 recebem 409', async () => {
    const { licencaId, chave } = await semeador.licenca()
    const respostas = await Promise.all([1, 2, 3, 4, 5].map(n => chamar('POST', 'conexoes', { corpo: { chave, hwid: `PC-${n}` } })))
    expect(respostas.map(r => r.status).sort()).toEqual([201, 201, 409, 409, 409])
    expect(respostas.find(r => r.status === 409)!.corpo.erro).toEqual({
      codigo: 'LIMITE_DISPOSITIVOS', mensagem: 'Limite de 2 dispositivo(s) simultâneo(s) atingido. Encerre outra sessão e tente novamente.', detalhes: null,
    })
    expect(await semeador.lerSessoes(licencaId)).toHaveLength(2)
    expect(await semeador.lerLicenca(licencaId)).toMatchObject({ totalUsuarios: 2 })
  })

  it('14. a 21ª tentativa no mesmo minuto e do mesmo IP → 429, no conectar e no validar', async () => {
    for (const rota of ['conexoes', 'validacoes']) {
      const tentar = () => chamar('POST', rota, { ip: '10.9.9.9', corpo: { chave: 'CHUTE', hwid: 'PC-1' } })
      for (let n = 1; n <= 20; n++) expect((await tentar()).status).not.toBe(429)
      expect(recusa(await tentar()), rota).toEqual([429, 'LIMITE_EXCEDIDO'])
    }
  })
})

describe('POST /v2/erp/validacoes', () => {
  it('15. válida → 200 com status e isTrial; em carência também; vencida sem carência → 403', async () => {
    const boa = await semeador.licenca({ venceEm: emDias(10), isTrial: true })
    expect(await chamar('POST', 'validacoes', { corpo: { chave: boa.chave, hwid: 'PC-1' } })).toMatchObject({ status: 200, corpo: { data: { licencaId: boa.licencaId, status: 'ATIVA', isTrial: true } } })
    const emCarencia = await semeador.licenca({ status: 'VENCIDA', venceEm: emDias(-2), carenciaAte: emDias(3) })
    expect(await chamar('POST', 'validacoes', { corpo: { chave: emCarencia.chave, hwid: 'PC-1' } })).toMatchObject({ status: 200, corpo: { data: { emCarencia: true, diasRestantesCarencia: 3 } } })
    const vencida = await semeador.licenca({ venceEm: emDias(-2) })
    expect(await chamar('POST', 'validacoes', { corpo: { chave: vencida.chave, hwid: 'PC-1' } }))
      .toEqual({ status: 403, corpo: { erro: { codigo: 'LICENCA_VENCIDA', mensagem: 'Licença vencida. Renove a assinatura para continuar.', detalhes: null } } })
  })
})

describe('POST /v2/erp/heartbeats', () => {
  it('16. sem token → 401; com token e sessão → 200, e a sessão é renovada', async () => {
    const { licencaId } = await semeador.licenca()
    await semeador.sessao(licencaId, 'PC-1', minutosAtras(8))
    const [antes] = await semeador.lerSessoes(licencaId)
    expect((await chamar('POST', 'heartbeats')).status).toBe(401)
    expect(await chamar('POST', 'heartbeats', { token: tokenDe(licencaId) })).toEqual({ status: 200, corpo: { data: { ok: true } } })
    expect((await semeador.lerSessoes(licencaId))[0]!.ultimoHeartbeat > antes!.ultimoHeartbeat).toBe(true)
  })

  it('20. VENCIDA: em carência → 200; sem carência → 403 LICENCA_VENCIDA', async () => {
    const emCarencia = await semeador.licenca({ status: 'VENCIDA', venceEm: emDias(-2), carenciaAte: emDias(3) })
    expect((await chamar('POST', 'heartbeats', { token: tokenDe(emCarencia.licencaId) })).status).toBe(200)
    const vencida = await semeador.licenca({ status: 'VENCIDA', venceEm: emDias(-2) })
    expect(recusa(await chamar('POST', 'heartbeats', { token: tokenDe(vencida.licencaId) }))).toEqual([403, 'LICENCA_VENCIDA'])
  })

  it('21. REVOGADA → 403 LICENCA_REVOGADA; máquina revogada → 401 LICENCA_HWID_REVOGADO', async () => {
    const revogada = await semeador.licenca({ status: 'REVOGADA' })
    expect(recusa(await chamar('POST', 'heartbeats', { token: tokenDe(revogada.licencaId) }))).toEqual([403, 'LICENCA_REVOGADA'])
    const trocada = await semeador.licenca()
    await semeador.revogar(trocada.licencaId, 'PC-1')
    expect(recusa(await chamar('POST', 'heartbeats', { token: tokenDe(trocada.licencaId) }))).toEqual([401, 'LICENCA_HWID_REVOGADO'])
  })

  it('24. máquina revogada com os fatos ainda no cache do guard → o MESMO 401, nunca LICENCA_TRANSFERIDA (P-11)', async () => {
    const { licencaId } = await semeador.licenca()
    const token = tokenDe(licencaId)
    expect((await chamar('POST', 'heartbeats', { token })).status).toBe(200) // o guard guarda os fatos por 30 s
    await semeador.revogar(licencaId, 'PC-1')
    expect(await chamar('POST', 'heartbeats', { token }))
      .toEqual({ status: 401, corpo: { erro: { codigo: 'LICENCA_HWID_REVOGADO', mensagem: 'Esta máquina não é mais o servidor desta licença.', detalhes: null } } })
  })

  it('24b. sem sessão e sem vaga → 409 LIMITE_DISPOSITIVOS', async () => {
    const { licencaId } = await semeador.licenca({ limite: 1 })
    await semeador.sessao(licencaId, 'PC-2')
    expect(recusa(await chamar('POST', 'heartbeats', { token: tokenDe(licencaId) }))).toEqual([409, 'LIMITE_DISPOSITIVOS'])
  })
})

describe('POST /v2/erp/conexoes/encerrar', () => {
  it('17. a sessão sai, e o total é refeito', async () => {
    const { licencaId } = await semeador.licenca()
    await semeador.sessao(licencaId, 'PC-1')
    await semeador.sessao(licencaId, 'PC-2')
    expect(await chamar('POST', 'conexoes/encerrar', { token: tokenDe(licencaId) })).toEqual({ status: 200, corpo: { data: { encerrada: true } } })
    expect((await semeador.lerSessoes(licencaId)).map(s => s.hwid)).toEqual(['PC-2'])
    expect(await semeador.lerLicenca(licencaId)).toMatchObject({ totalUsuarios: 1 })
  })

  it('22. licença REVOGADA e máquina revogada → sai do mesmo jeito (D8); sem token → 401; licença inexistente → 404', async () => {
    const { licencaId } = await semeador.licenca({ status: 'REVOGADA' })
    await semeador.revogar(licencaId, 'PC-1')
    await semeador.sessao(licencaId, 'PC-1')
    expect((await chamar('POST', 'conexoes/encerrar', { token: tokenDe(licencaId) })).status).toBe(200)
    expect(await semeador.lerSessoes(licencaId)).toEqual([])
    expect((await chamar('POST', 'conexoes/encerrar')).status).toBe(401)
    expect(recusa(await chamar('POST', 'conexoes/encerrar', { token: tokenDe('nao-existe') }))).toEqual([404, 'LICENCA_NAO_ENCONTRADA'])
  })
})

describe('todas as rotas', () => {
  it('18. GET /v2/erp/chave-publica devolve o PEM', async () => {
    expect(await chamar('GET', 'chave-publica')).toEqual({ status: 200, corpo: { data: { chavePublicaPem: chaves.publicKey } } })
  })

  it('19. LICENCA_ROTAS_ATIVAS=false → 503 nas 5, sem gravar nada (e a API sobe sem a chave privada)', async () => {
    const { licencaId, chave } = await semeador.licenca()
    const token = tokenDe(licencaId) // heartbeat e encerrar precisam de um token bom: os guards rodam antes
    const rotas = [['POST', 'conexoes'], ['POST', 'validacoes'], ['POST', 'heartbeats'], ['POST', 'conexoes/encerrar'], ['GET', 'chave-publica']] as const
    for (const [metodo, rota] of rotas) {
      const resposta = await chamar(metodo, rota, { url: desligado.url, token, corpo: metodo === 'POST' ? { chave, hwid: 'PC-1' } : undefined })
      expect(resposta, rota).toEqual({ status: 503, corpo: { erro: { codigo: 'LICENCA_ROTAS_DESLIGADAS', mensagem: 'Rotas de licença desligadas neste servidor.', detalhes: null } } })
    }
    expect(await semeador.lerSessoes(licencaId)).toEqual([])
    expect(await semeador.lerLicenca(licencaId)).toMatchObject({ mexida: false })
  })

  it('23. o conectar não usa o cache do guard: licença reativada agora mesmo já conecta', async () => {
    const { licencaId, chave } = await semeador.licenca({ status: 'SUSPENSA' })
    expect(recusa(await chamar('POST', 'heartbeats', { token: tokenDe(licencaId) }))).toEqual([403, 'LICENCA_SUSPENSA']) // entrou no cache
    await semeador.mudarStatus(licencaId, 'ATIVA')
    expect((await chamar('POST', 'conexoes', { corpo: { chave, hwid: 'PC-1' } })).status).toBe(201)
  })

  // Fica por último: olha tudo o que os testes acima fizeram a API escrever.
  it('nenhuma chave (de ativação ou RSA) nem token aparece no log', () => {
    const log = linhasDoLog.join('')
    expect(log).not.toContain('CHAVE-')
    expect(log).not.toContain('PRIVATE KEY')
    expect(log).not.toContain(CHAVE_PRIVADA.slice(0, 60))
    expect(log).not.toMatch(/eyJ[\w-]+\./) // o começo de todo JWT
  })
})
