// Testes das tarefas da licença contra um PostgreSQL e um pg-boss de verdade (licença SPEC-09 §10, casos 5 e 6).
import { Writable } from 'node:stream'
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest'
import { AgendadorPgBoss } from '../../../../plataforma/agendador/agendador'
import type { BancoDeDados } from '../../../../plataforma/banco/banco-de-dados'
import { UnidadeDeTrabalhoPg } from '../../../../plataforma/banco/unidade-de-trabalho-pg'
import { criarLogger } from '../../../../plataforma/logs/logger'
import { LimparSessoesMortas } from '../../aplicacao/tarefas/limpar-sessoes-mortas'
import { MarcarLicencasVencidas } from '../../aplicacao/tarefas/marcar-licencas-vencidas'
import { LicencasDoErpSql } from '../../infra/legado/licencas-do-erp-sql'
import { LicencasSql } from '../../infra/legado/licencas-sql'
import { TarefasAgendadasDaLicenca } from '../../infra/tarefas-agendadas'
import { Semeador, abrirBanco, emDias, minutosAtras } from '../apoio/licencas-no-banco'
import { DiarioEmMemoria } from '../em-memoria/diario-em-memoria'
import { RelogioDeTeste } from '../em-memoria/leitura-em-memoria'

const AGORA = new Date('2026-12-23T23:30:00.123Z') // perto da meia-noite: um erro de fuso mudaria até o dia
let banco: BancoDeDados
let semeador: Semeador
let marcar: MarcarLicencasVencidas
let limpar: LimparSessoesMortas
let agendador: AgendadorPgBoss
const diario = new DiarioEmMemoria()

beforeAll(async () => {
  banco = abrirBanco()
  semeador = new Semeador(banco)
  const relogio = new RelogioDeTeste(AGORA)
  const licencas = new LicencasDoErpSql(banco, new LicencasSql(banco, relogio))
  const unidade = new UnidadeDeTrabalhoPg(banco)
  marcar = new MarcarLicencasVencidas(licencas, relogio, unidade, diario)
  limpar = new LimparSessoesMortas(licencas, relogio, unidade, diario)
  agendador = new AgendadorPgBoss({ DATABASE_URL: inject('urlDoBancoDeTeste') }, criarLogger({ LOG_NIVEL: 'fatal' }, new Writable({ write(_p, _c, fim) { fim() } })))
  await agendador.onModuleInit() // liga o pg-boss, como o Nest faria
}, 60_000)
afterAll(async () => {
  await agendador?.onModuleDestroy()
  await semeador.apagarTudo()
  await banco.onModuleDestroy()
})

const historico = (licencaId: string) =>
  banco.consultar(`SELECT tipo, "chaveAtivacao" AS chave, observacao, "criadoEm"::text AS quando FROM public.licencas_historico WHERE "licencaId" = $1`, [licencaId])

describe('as tarefas no banco do legado', () => {
  it('5a. marcar vencidas: por um segundo de diferença, uma vence e a outra não; grava o histórico', async () => {
    const vencida = await semeador.licenca({ venceEm: new Date(AGORA.getTime() - 1000), carenciaAte: emDias(1, AGORA) })
    const aguardando = await semeador.licenca({ status: 'AGUARDANDO', venceEm: emDias(-1, AGORA) })
    const intactas = [
      await semeador.licenca({ venceEm: new Date(AGORA.getTime() + 1000) }), await semeador.licenca({ venceEm: null }),
      await semeador.licenca({ status: 'SUSPENSA', venceEm: emDias(-1, AGORA) }),
    ]
    await marcar.executar()
    for (const l of [vencida, aguardando]) {
      expect(await semeador.lerLicenca(l.licencaId)).toMatchObject({ status: 'VENCIDA', mexida: true })
      expect(await historico(l.licencaId)).toEqual([
        { tipo: 'VENCIMENTO', chave: l.chave, observacao: 'Licença expirada automaticamente pelo sistema', quando: '2026-12-23 23:30:00.123' },
      ])
    }
    for (const l of intactas) {
      expect(await semeador.lerLicenca(l.licencaId)).toMatchObject({ mexida: false })
      expect(await historico(l.licencaId)).toEqual([])
    }
  })

  it('5b. limpar sessões: a de 11 minutos sai, a de 9 fica, e o total da licença é recontado', async () => {
    const { licencaId } = await semeador.licenca()
    const outra = await semeador.licenca()
    await semeador.sessao(licencaId, 'MORTA', minutosAtras(11, AGORA))
    await semeador.sessao(licencaId, 'VIVA', minutosAtras(9, AGORA))
    await semeador.sessao(outra.licencaId, 'VIVA', minutosAtras(9, AGORA))
    await limpar.executar()
    expect((await semeador.lerSessoes(licencaId)).map(s => s.hwid)).toEqual(['VIVA'])
    expect(await semeador.lerLicenca(licencaId)).toMatchObject({ totalUsuarios: 1, mexida: true })
    expect(await semeador.lerLicenca(outra.licencaId)).toMatchObject({ mexida: false })
  })

  it('5c. um heartbeat que renova a sessão enquanto a limpeza espera a trava NÃO perde a vaga', async () => {
    const { licencaId } = await semeador.licenca()
    await semeador.sessao(licencaId, 'PC-1', minutosAtras(11, AGORA)) // parece morta...
    const conexao = await banco.conectar() //                            ...mas o heartbeat dela está chegando agora
    try {
      await conexao.query('BEGIN')
      await conexao.query('SELECT id FROM public.licencas WHERE id = $1 FOR UPDATE', [licencaId])
      const limpeza = limpar.executar() // fica esperando a licença ser destrancada
      await new Promise(pronto => setTimeout(pronto, 200))
      await conexao.query(`UPDATE public.licencas_sessoes SET "ultimoHeartbeat" = ($2::timestamptz AT TIME ZONE 'UTC') WHERE "licencaId" = $1`, [licencaId, AGORA.toISOString()])
      await conexao.query('COMMIT')
      await limpeza
    } finally {
      conexao.release()
    }
    expect((await semeador.lerSessoes(licencaId)).map(s => s.hwid)).toEqual(['PC-1'])
  })
})

describe('TarefasAgendadasDaLicenca', () => {
  // As agendas da licença que o pg-boss tem gravadas agora.
  const agendas = async () => (await banco.consultar<{ name: string; cron: string; timezone: string }>(
    `SELECT name, cron, timezone FROM pgboss.schedule WHERE name LIKE 'licenca.%' ORDER BY name`)).map(l => [l.name, l.cron, l.timezone])
  const subir = (LICENCA_TAREFAS_ATIVAS: boolean) => new TarefasAgendadasDaLicenca(agendador, { LICENCA_TAREFAS_ATIVAS }, limpar, marcar, diario).onApplicationBootstrap()

  it('6. ligadas → as duas agendas; no boot seguinte, desligadas → nenhuma', async () => {
    await subir(true)
    expect(await agendas()).toEqual([
      ['licenca.limpar-sessoes', '*/10 * * * *', 'America/Sao_Paulo'], ['licenca.marcar-vencidas', '0 1 * * *', 'America/Sao_Paulo'],
    ])
    await subir(false)
    expect(await agendas()).toEqual([])
    expect(diario.linhas.at(-1)!.mensagem).toContain('DESLIGADAS (LICENCA_TAREFAS_ATIVAS=false)')
  }, 40_000)
})
