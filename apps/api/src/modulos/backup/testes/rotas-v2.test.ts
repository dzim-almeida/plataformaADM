// Testes das 7 rotas /v2 do backup (SPEC-03 §10.5). Sobe o app de verdade (pipe, envelope,
// filtro de erros e guard global da plataforma + o BackupModule), mas com as portas em
// memória no lugar do banco e do R2. Por isso roda sem PostgreSQL.
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import { Global, Module, type INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { Writable } from 'node:stream'
import { AGENDADOR } from '../../../plataforma/agendador/agendador'
import { CONFIGURACAO } from '../../../plataforma/config/configuracao'
import { CONFIGURACAO_DO_BACKUP } from '../config' // o token das variáveis do backup (decisão E-2)
import { HttpModule } from '../../../plataforma/http/http.module'
import { LOGGER, criarLogger } from '../../../plataforma/logs/logger'
import { SegurancaModule } from '../../../plataforma/seguranca/seguranca.module'
import { conferirRotasNoBoot } from '../../../plataforma/seguranca/conferir-rotas-no-boot'
import { SEGREDO_DO_ADMIN, configuracaoDeTeste, tokenDoAdmin, tokenDoErp } from '../../../plataforma/seguranca/testes/apoio'
import { BackupModule } from '../backup.module' // o módulo Nest do backup, testado de verdade
// Os tokens das portas que o teste troca por versões em memória (agora em tokens.ts).
import { ARMAZENAMENTO_NA_NUVEM, BACKUP_REPOSITORIO, LICENCAS_DO_BACKUP, REGISTRO_DE_AUDITORIA, RELOGIO } from '../tokens'
// O token da leitura da licença (fase 2), pela porta da frente do módulo licenca.
import { LEITURA_DA_LICENCA, SERVIDOR_DA_LICENCA } from '../../licenca'
// A leitura da licença feita a partir das licenças do teste, para o guard global da licença (licença SPEC-03).
import { RELOGIO_DA_LICENCA, leituraAPartirDe } from '../../../../testes/apoio/licenca-em-memoria'
import { BackupRepositorioEmMemoria } from './em-memoria/backup-repositorio-em-memoria'
import { ArmazenamentoEmMemoria, AuditoriaEmMemoria, LicencasEmMemoria, RelogioParado } from './em-memoria/outras-portas-em-memoria'
import { umaLicenca, umaLicencaNoPainel, umRegistro } from './em-memoria/fabricas'

// Ids em formato UUID: as rotas do painel exigem.
const LIC = '11111111-1111-4111-8111-111111111111'
const CHAVE_FULL = `clientes/cli-1/${LIC}/ciclos/2026-11-30/full.zip`

// As portas em memória, recriadas antes de cada teste (o app aponta sempre para estes objetos).
const relogio = new RelogioParado()
let licencas: LicencasEmMemoria
let repositorio: BackupRepositorioEmMemoria
let armazenamento: ArmazenamentoEmMemoria
let auditoria: AuditoriaEmMemoria

// "Proxy" = um objeto que repassa cada chamada para a porta ATUAL (a do teste que está rodando).
// O Nest pergunta "isto é uma Promise?" (lê .then) ao montar o app, antes de a porta existir:
// por isso "then" e porta ainda indefinida devolvem undefined.
const repassar = <T extends object>(atual: () => T | undefined) => new Proxy({}, { get: (_alvo, nome) => {
  const porta = atual()
  if (nome === 'then' || !porta) return undefined
  const valor = (porta as Record<string | symbol, unknown>)[nome]
  return typeof valor === "function" ? valor.bind(porta) : valor
} }) as T

@Global()
@Module({
  providers: [
    { provide: CONFIGURACAO, useValue: configuracaoDeTeste }, //                     a configuração da plataforma
    { provide: CONFIGURACAO_DO_BACKUP, useValue: { BACKUP_LIMITE_DIARIO: 4 } }, //  as variáveis do backup (decisão E-2)
    { provide: LOGGER, useValue: criarLogger({ LOG_NIVEL: 'fatal' }, new Writable({ write(_p, _c, fim) { fim() } })) },
    // Agendador que não faz nada: estes testes são das rotas, não das tarefas (SPEC-04 tem as dela).
    { provide: AGENDADOR, useValue: { registrar: async () => {}, remover: async () => {} } },
  ],
  exports: [CONFIGURACAO, CONFIGURACAO_DO_BACKUP, LOGGER, AGENDADOR],
})
class BaseDeTeste {}

let app: INestApplication
let url: string

beforeAll(async () => {
  const modulo = await Test.createTestingModule({ imports: [BaseDeTeste, HttpModule, SegurancaModule, BackupModule] })
    // Troca as portas de verdade (SQL e R2) pelas em memória.
    .overrideProvider(BACKUP_REPOSITORIO).useValue(repassar(() => repositorio))
    .overrideProvider(LICENCAS_DO_BACKUP).useValue(repassar(() => licencas))
    // A leitura do módulo licenca (que o guard global usa) também sai das licenças em memória:
    // sem isto o Nest pediria o banco de verdade, que este teste não sobe.
    .overrideProvider(LEITURA_DA_LICENCA).useValue(leituraAPartirDe(repassar(() => licencas)))
    .overrideProvider(RELOGIO_DA_LICENCA).useValue(relogio) // a mesma hora parada do backup
    // A gravação do servidor (licença SPEC-02): a LICENCAS_DO_BACKUP em memória já faz esse papel, então basta um objeto vazio.
    .overrideProvider(SERVIDOR_DA_LICENCA).useValue({})
    .overrideProvider(ARMAZENAMENTO_NA_NUVEM).useValue(repassar(() => armazenamento))
    .overrideProvider(REGISTRO_DE_AUDITORIA).useValue(repassar(() => auditoria))
    .overrideProvider(RELOGIO).useValue(relogio)
    .compile()
  app = modulo.createNestApplication({ logger: false })
  await app.init()
  conferirRotasNoBoot(app) // toda rota do backup declarou quem pode chamar (senão lança)
  await app.listen(0)
  url = await app.getUrl()
})

afterAll(async () => { await app.close() })

beforeEach(() => {
  licencas = new LicencasEmMemoria(
    [
      umaLicenca({ id: LIC }), umaLicenca({ id: 'lic-revogada' }),
      // As duas situações que o guard da licença recusa no pedido de envio (licença SPEC-03).
      umaLicenca({ id: 'lic-suspensa', status: 'SUSPENSA' }), umaLicenca({ id: 'lic-vencida', dataVencimento: new Date('2026-11-01T00:00:00Z') }),
    ],
    [{ licencaId: 'lic-revogada', hwid: 'HWID-1' }],
    [umaLicencaNoPainel({ id: LIC })],
  )
  repositorio = new BackupRepositorioEmMemoria()
  armazenamento = new ArmazenamentoEmMemoria(new Map(), () => relogio.agora())
  auditoria = new AuditoriaEmMemoria()
})

// Cabeçalhos de um ERP novo (token da licença + versão).
const doErp = (licencaId = LIC) => ({ Authorization: `Bearer ${tokenDoErp({ licencaId, hwid: 'HWID-1' })}`, 'X-ERP-Versao': '2.14.0' })
const doAdmin = () => ({ Authorization: `Bearer ${tokenDoAdmin()}` })

async function chamar(metodo: string, caminho: string, cabecalhos: Record<string, string> = {}, corpo?: unknown) {
  const resposta = await fetch(url + caminho, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...cabecalhos },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  })
  return { status: resposta.status, corpo: await resposta.json() }
}

const envioValido = { tipo: 'full', ciclo: '2026-11-30', tamanhoBytes: 31_457_280, codigoConteudo: 'c'.repeat(64) }

// As 7 rotas, para os testes que percorrem todas.
const ROTAS_DO_ERP: [string, string][] = [
  ['GET', '/v2/erp/backups/status'],
  ['POST', '/v2/erp/backups/envios'],
  ['POST', '/v2/erp/backups/envios/22222222-2222-4222-8222-222222222222/confirmar'],
  ['POST', '/v2/erp/backups/restauracoes'],
]
const ROTAS_DO_PAINEL: [string, string][] = [
  ['GET', '/v2/backups'],
  ['GET', `/v2/backups/${LIC}/eventos`],
  ['POST', `/v2/backups/${LIC}/downloads`],
]

describe('rotas /v2 do backup', () => {
  it('1. sem token → 401 em todas; rota do ERP sem X-ERP-Versao → 400', async () => {
    for (const [metodo, caminho] of [...ROTAS_DO_ERP, ...ROTAS_DO_PAINEL])
      expect((await chamar(metodo, caminho, {}, metodo === 'POST' ? {} : undefined)).status, caminho).toBe(401)
    for (const [metodo, caminho] of ROTAS_DO_ERP) {
      const { status, corpo } = await chamar(metodo, caminho, { Authorization: doErp().Authorization }, metodo === 'POST' ? {} : undefined)
      expect(status, caminho).toBe(400)
      expect(corpo.erro.codigo).toBe('ERP_VERSAO_AUSENTE')
    }
  })

  it('2. máquina revogada → 401 LICENCA_HWID_REVOGADO, MESMO com o corpo inválido (o guard roda antes do pipe)', async () => {
    const { status, corpo } = await chamar('POST', '/v2/erp/backups/envios', doErp('lic-revogada'), { tamanhoBytes: 'lixo' })
    expect(status).toBe(401)
    expect(corpo).toEqual({ erro: { codigo: 'LICENCA_HWID_REVOGADO', mensagem: 'Esta máquina não é mais o servidor desta licença.', detalhes: null } })
  })

  it('2b. máquina revogada → 401 nas 4 rotas, inclusive em status e confirmar (licença P-09)', async () => {
    for (const [metodo, caminho] of ROTAS_DO_ERP) {
      const { status, corpo } = await chamar(metodo, caminho, doErp('lic-revogada'), metodo === 'POST' ? { ok: true } : undefined)
      expect([status, corpo.erro.codigo], caminho).toEqual([401, 'LICENCA_HWID_REVOGADO'])
    }
  })

  it('2c. licença suspensa, vencida ou inexistente: envios e restauracoes respondem o código da licença, antes do corpo (licença SPEC-03)', async () => {
    const casos: [string, number, string, string][] = [
      ['lic-suspensa', 403, 'LICENCA_SUSPENSA', 'Licença suspensa. Acesso negado.'],
      ['lic-vencida', 403, 'LICENCA_VENCIDA', 'Licença vencida. Renove a assinatura para continuar.'],
      ['nao-existe', 404, 'LICENCA_NAO_ENCONTRADA', 'Licença não encontrada.'],
    ]
    for (const [licencaId, statusEsperado, codigo, mensagem] of casos) {
      for (const caminho of ['/v2/erp/backups/envios', '/v2/erp/backups/restauracoes']) {
        const resposta = await chamar('POST', caminho, doErp(licencaId), { ciclo: 'lixo' }) // corpo inválido de propósito
        expect(resposta, `${licencaId} ${caminho}`).toEqual({ status: statusEsperado, corpo: { erro: { codigo, mensagem, detalhes: null } } })
      }
    }
  })

  it('2d. licença suspensa ou vencida: status responde 200 com o motivo, e confirmar chega ao caso de uso (licença P-09)', async () => {
    for (const licencaId of ['lic-suspensa', 'lic-vencida']) {
      const status = await chamar('GET', '/v2/erp/backups/status', doErp(licencaId))
      expect([status.status, status.corpo.data.planoPermiteBackup], licencaId).toEqual([200, false])
      // Não existe envio com este id: o 404 do PRÓPRIO backup prova que o guard deixou passar.
      const confirmar = await chamar('POST', ROTAS_DO_ERP[2]![1], doErp(licencaId), { ok: true })
      expect([confirmar.status, confirmar.corpo.erro.codigo], licencaId).toEqual([404, 'BACKUP_NAO_ENCONTRADO'])
    }
  })

  it('3. envios com ENVIAR → 201; com PULAR → 200', async () => {
    const enviar = await chamar('POST', '/v2/erp/backups/envios', doErp(), envioValido)
    expect(enviar.status).toBe(201)
    expect(enviar.corpo.data).toMatchObject({ acao: 'ENVIAR', sequencia: 0, ciclo: '2026-11-30', headers: { 'Content-Length': '31457280' } })

    repositorio.linhas = [umRegistro({ licencaId: LIC, codigoConteudo: 'c'.repeat(64) })]
    const pular = await chamar('POST', '/v2/erp/backups/envios', doErp(), envioValido)
    expect(pular.status).toBe(200)
    expect(pular.corpo.data).toMatchObject({ acao: 'PULAR', motivo: 'Nada mudou desde o último envio confirmado.' })
  })

  it('4. tamanhoBytes: 10 → 422 com o campo e a mensagem escrita no schema', async () => {
    const { status, corpo } = await chamar('POST', '/v2/erp/backups/envios', doErp(), { ...envioValido, tamanhoBytes: 10 })
    expect(status).toBe(422)
    expect(corpo.erro.codigo).toBe('ENTRADA_INVALIDA')
    expect(corpo.erro.detalhes[0]).toEqual({ campo: 'tamanhoBytes', mensagem: 'Arquivo pequeno demais para ser um backup válido.' })
  })

  // 4b. Limite de 5 GiB por envio (acordo D-11): 1 byte acima do máximo tem que ser recusado com 422.
  it('4b. tamanhoBytes acima de 5 GiB → 422 com a mensagem de limite (D-11)', async () => {
    const acimaDoLimite = 5 * 1024 * 1024 * 1024 + 1 // o máximo aceito é exatamente 5 GiB
    const { status, corpo } = await chamar('POST', '/v2/erp/backups/envios', doErp(), { ...envioValido, tamanhoBytes: acimaDoLimite })
    expect(status).toBe(422)
    expect(corpo.erro.codigo).toBe('ENTRADA_INVALIDA')
    expect(corpo.erro.detalhes[0]).toEqual({ campo: 'tamanhoBytes', mensagem: 'Arquivo acima do limite por envio.' })
  })

  it('4c. tamanhoBytes exatamente 5 GiB passa do schema (fronteira aceita)', async () => {
    const noLimite = 5 * 1024 * 1024 * 1024
    const { status } = await chamar('POST', '/v2/erp/backups/envios', doErp(), { ...envioValido, tamanhoBytes: noLimite })
    expect(status).not.toBe(422) // pode ser 201 ou outra regra de negócio, mas não a validação de tamanho
  })

  it('5. hwid no corpo é ignorado: vale só o do token', async () => {
    const { status } = await chamar('POST', '/v2/erp/backups/envios', doErp(), { ...envioValido, hwid: 'OUTRA-MAQUINA' })
    expect(status).toBe(201) // sem BACKUP_HWID_DIVERGENTE no /v2 (acordo D-13)
    expect(repositorio.linhas[0]!.hwid).toBe('HWID-1')
  })

  it('6. rota do painel com token do ERP → 401', async () => {
    for (const [metodo, caminho] of ROTAS_DO_PAINEL)
      expect((await chamar(metodo, caminho, doErp(), metodo === 'POST' ? {} : undefined)).status, caminho).toBe(401)
  })

  it('6b. rota do painel com token válido que NÃO é de administrador → 403 SEM_PERMISSAO (DV-35), sem chegar ao caso de uso', async () => {
    const deCliente = { Authorization: `Bearer ${tokenDoAdmin(SEGREDO_DO_ADMIN, 'CLIENTE')}` }
    for (const [metodo, caminho] of ROTAS_DO_PAINEL) {
      const { status, corpo } = await chamar(metodo, caminho, deCliente, metodo === 'POST' ? {} : undefined)
      expect([status, corpo.erro.codigo], caminho).toEqual([403, 'SEM_PERMISSAO'])
    }
  })

  it('7. downloads (e eventos) com licencaId que não é UUID → 422; confirmar com uploadId inválido → 422', async () => {
    expect((await chamar('POST', '/v2/backups/lic-1/downloads', doAdmin(), {})).status).toBe(422)
    expect((await chamar('GET', '/v2/backups/lic-1/eventos', doAdmin())).status).toBe(422)
    expect((await chamar('POST', '/v2/erp/backups/envios/nao-uuid/confirmar', doErp(), { ok: true })).status).toBe(422)
  })

  it('status, confirmar e restauracoes respondem 200 em { data }; erro de negócio sai em { erro }', async () => {
    const status = await chamar('GET', '/v2/erp/backups/status', doErp())
    expect(status).toMatchObject({ status: 200, corpo: { data: { planoPermiteBackup: true, cicloCorrente: '2026-11-30', fullDoCicloConfirmado: false } } })

    const envio = await chamar('POST', '/v2/erp/backups/envios', doErp(), envioValido)
    armazenamento.objetos.set(envio.corpo.data.chave, 31_457_280)
    const confirmar = await chamar('POST', `/v2/erp/backups/envios/${envio.corpo.data.uploadId}/confirmar`, doErp(), { ok: true })
    expect(confirmar).toMatchObject({ status: 200, corpo: { data: { confirmado: true, tamanhoBytes: 31_457_280 } } })

    const restaurar = await chamar('POST', '/v2/erp/backups/restauracoes', doErp(), {})
    expect(restaurar).toMatchObject({ status: 200, corpo: { data: { ciclo: '2026-11-30', cadeiaCompleta: true } } })

    const semBackup = await chamar('POST', '/v2/erp/backups/restauracoes', doErp(), { ciclo: '2026-11-23' })
    expect(semBackup).toEqual({ status: 404, corpo: { erro: { codigo: 'BACKUP_INEXISTENTE', mensagem: 'Nenhum backup confirmado no ciclo 2026-11-23 para esta licença.', detalhes: null } } })
  })

  it('painel: lista, eventos e download (201, com auditoria do admin e do IP)', async () => {
    repositorio.linhas = [umRegistro({ licencaId: LIC, chave: CHAVE_FULL })]
    armazenamento.objetos.set(CHAVE_FULL, 10_000)

    const lista = await chamar('GET', '/v2/backups', doAdmin())
    expect(lista).toMatchObject({ status: 200, corpo: { data: { resumo: { elegiveis: 1 }, itens: [{ licencaId: LIC, situacao: 'EM_DIA', horasDesdeUltimo: 23 }] } } })

    const eventos = await chamar('GET', `/v2/backups/${LIC}/eventos`, doAdmin())
    expect(eventos).toMatchObject({ status: 200, corpo: { data: { licencaId: LIC, eventos: [{ tipo: 'FULL' }] } } })

    const download = await chamar('POST', `/v2/backups/${LIC}/downloads`, doAdmin(), { ciclo: '2026-11-30' })
    expect(download).toMatchObject({ status: 201, corpo: { data: { tipo: 'FULL', sequencia: 0, nomeArquivo: 'jose-da-silva-full-2026-11-30.zip' } } })
    expect(auditoria.entradas[0]).toMatchObject({ usuarioId: 'adm-1', acao: 'BACKUP_DOWNLOAD', ip: expect.stringMatching(/127\.0\.0\.1|::1/) })

    const naoExiste = await chamar('POST', `/v2/backups/${LIC}/downloads`, doAdmin(), { sequencia: 9 })
    expect(naoExiste).toMatchObject({ status: 404, corpo: { erro: { codigo: 'BACKUP_ELO_NAO_ENCONTRADO' } } })
  })
})
