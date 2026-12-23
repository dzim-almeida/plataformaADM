/**
 * Licença SPEC-10 — a chave LICENCA_TAREFAS_NO_LEGADO desliga as duas rotinas da
 * licença no cron do legado (limpar sessões e marcar vencidas), para a virada ao
 * sistema novo. O resto do cron não muda. Só o texto "false" desliga.
 */
import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { reiniciarBanco, tabelas } from '../apoio/prisma-falso'
import { CronService } from '../../src/features/cron/cron.service'

const DIA = 24 * 60 * 60 * 1000
const CHAVES = ['LICENCA_TAREFAS_NO_LEGADO', 'BACKUP_TAREFAS_NO_LEGADO'] as const

// Cria o serviço com um e-mail de mentira (guarda os alertas) e troca o "fechar backups pendurados"
// por um espião, que só anota que foi chamado. O bucket fica "não configurado": nada de nuvem.
function montar() {
  const alertas: string[] = []
  const email = { enviarAvisoVencimento: async (d: any) => { alertas.push(d.email) } }
  const servico = new CronService(email as any, { configurado: false } as any)
  const backup: string[] = []
  ;(servico as any).fecharBackupsPendurados = async () => { backup.push('fecharBackupsPendurados') }
  return { servico, alertas, backup }
}

// Uma licença que venceu ontem, uma que vence em 3 dias (dia de alerta) e uma sessão parada há 2 horas.
function semear() {
  const cliente = (email: string) => ({ email, pf: { nomeCompleto: 'Loja Teste' }, pj: null })
  tabelas.licenca.push(
    { id: 'vencida', status: 'ATIVA', chaveAtivacao: 'CH-1', totalUsuarios: 1, dataVencimento: new Date(Date.now() - DIA), cliente: cliente('vencida@example.com') },
    { id: 'vencendo', status: 'ATIVA', chaveAtivacao: 'CH-2', totalUsuarios: 0, dataVencimento: new Date(Date.now() + 3 * DIA), cliente: cliente('vencendo@example.com') },
  )
  tabelas.licencaSessao.push({ id: 's-1', licencaId: 'vencida', hwid: 'H', ultimoHeartbeat: new Date(Date.now() - 2 * 60 * 60 * 1000) })
}

// Roda as duas rotinas do cron e conta o que aconteceu no banco falso.
async function rodar() {
  semear()
  const { servico, alertas, backup } = montar()
  await servico.handleGarbageCollector()
  await servico.handleDailyJobs()
  return {
    sessoes: tabelas.licencaSessao.length,
    status: tabelas.licenca.find(l => l.id === 'vencida')!.status,
    historico: tabelas.licencaHistorico.map(h => h.tipo),
    alertas, backup,
  }
}

// O valor de cada variável antes dos testes, para devolver no fim.
const originais = CHAVES.map(nome => [nome, process.env[nome]] as const)

beforeEach(() => {
  reiniciarBanco()
  for (const nome of CHAVES) delete process.env[nome]
})
afterEach(() => {
  for (const [nome, valor] of originais) {
    if (valor === undefined) delete process.env[nome]
    else process.env[nome] = valor
  }
})

describe('cron do legado: chave LICENCA_TAREFAS_NO_LEGADO', () => {
  const LIGADAS = { sessoes: 0, status: 'VENCIDA', historico: ['VENCIMENTO'], alertas: ['vencendo@example.com'], backup: ['fecharBackupsPendurados'] }

  it('1. variável ausente → limpa as sessões e marca as vencidas (como hoje)', async () => {
    assert.deepEqual(await rodar(), LIGADAS)
  })

  it('2 e 3. "false" → nenhuma das duas; o backup e o alerta de vencimento por e-mail continuam', async () => {
    process.env.LICENCA_TAREFAS_NO_LEGADO = 'false'
    assert.deepEqual(await rodar(), { ...LIGADAS, sessoes: 1, status: 'ATIVA', historico: [] })
  })

  it('2b. cada chave manda só no seu assunto: a do backup desligada não desliga a licença', async () => {
    process.env.BACKUP_TAREFAS_NO_LEGADO = 'false'
    assert.deepEqual(await rodar(), { ...LIGADAS, backup: [] })
  })

  it('4. "true", vazio ou erro de digitação → continuam ligadas', async () => {
    for (const valor of ['true', '', 'FALSE', '0']) {
      reiniciarBanco()
      process.env.LICENCA_TAREFAS_NO_LEGADO = valor
      assert.deepEqual(await rodar(), LIGADAS, `valor "${valor}"`)
    }
  })
})
