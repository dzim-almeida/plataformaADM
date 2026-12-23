// ============================================================================
// Apoio dos testes de integração da licença (SPEC-07): abre o banco descartável e semeia licenças nele.
// Cada semeadura usa ids únicos, então arquivos de teste diferentes não se atrapalham.
// ============================================================================
import { randomUUID } from 'node:crypto'
import { Writable } from 'node:stream'
import { inject } from 'vitest'
import { BancoDeDados } from '../../../../plataforma/banco/banco-de-dados'
import { criarLogger } from '../../../../plataforma/logs/logger'

// O PostgreSQL de teste criado pelo globalSetup do Vitest. O log é jogado fora.
export const abrirBanco = () =>
  new BancoDeDados({ DATABASE_URL: inject('urlDoBancoDeTeste') }, criarLogger({ LOG_NIVEL: 'fatal' }, new Writable({ write(_p, _c, fim) { fim() } })))

export const minutosAtras = (n: number, de = new Date()) => new Date(de.getTime() - n * 60_000)
export const emDias = (n: number, de = new Date()) => new Date(de.getTime() + n * 86_400_000)
const iso = (data: Date | null | undefined) => data?.toISOString() ?? null // Date → texto com fuso (ou null)

export type DadosDaLicenca = { status?: string; venceEm?: Date | null; carenciaAte?: Date | null; limite?: number; isTrial?: boolean }

export class Semeador {
  private readonly usuarios: string[] = []
  private readonly planos: string[] = []
  constructor(private readonly banco: BancoDeDados) {}

  // Cria usuário → cliente → plano → licença (as chaves estrangeiras exigem todos) e devolve o que o teste usa.
  async licenca({ status = 'ATIVA', venceEm, carenciaAte, limite = 2, isTrial = false }: DadosDaLicenca = {}) {
    const [usuarioId, clienteId, planoId, licencaId] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()]
    this.usuarios.push(usuarioId)
    this.planos.push(planoId)
    const chave = `CHAVE-${licencaId}`
    const plano = `Plano ${planoId}`
    await this.banco.consultar('INSERT INTO public.usuarios (id, nome, email, senha) VALUES ($1, $2, $3, $4)', [usuarioId, 'Teste', `u-${usuarioId}@example.com`, 'hash-falso'])
    await this.banco.consultar('INSERT INTO public.clientes (id, email, "usuarioId", "dataAtualizacao") VALUES ($1, $2, $3, now())', [clienteId, `${clienteId}@example.com`, usuarioId])
    await this.banco.consultar('INSERT INTO public.planos (id, nome, "precoMensal", "limiteUsuario") VALUES ($1, $2, 10, $3)', [planoId, plano, limite])
    // "atualizadoEm" começa em 2020: assim o teste percebe quando um UPDATE o mudou.
    await this.banco.consultar(
      `INSERT INTO public.licencas (id, "clienteId", "planoId", "chaveAtivacao", status, "isTrial", "dataVencimento", "carenciaAte", "atualizadoEm")
       VALUES ($1, $2, $3, $4, $5::"StatusLicenca", $6, ($7::timestamptz AT TIME ZONE 'UTC'), ($8::timestamptz AT TIME ZONE 'UTC'), '2020-01-01')`,
      [licencaId, clienteId, planoId, chave, status, isTrial, iso(venceEm), iso(carenciaAte)],
    )
    return { licencaId, chave, plano, planoId }
  }

  // Uma máquina já conectada, com o último sinal de vida na hora escolhida.
  sessao(licencaId: string, hwid: string, ultimoHeartbeat = new Date(), nomeComputador: string | null = null) {
    return this.banco.consultar(
      `INSERT INTO public.licencas_sessoes (id, "licencaId", hwid, "nomeComputador", "ultimoHeartbeat") VALUES ($1, $2, $3, $4, ($5::timestamptz AT TIME ZONE 'UTC'))`,
      [randomUUID(), licencaId, hwid, nomeComputador, ultimoHeartbeat.toISOString()],
    )
  }
  revogar(licencaId: string, hwid: string) {
    return this.banco.consultar('INSERT INTO public.licencas_hwids_revogados (id, "licencaId", hwid) VALUES ($1, $2, $3)', [randomUUID(), licencaId, hwid])
  }
  mudarStatus(licencaId: string, status: string) {
    return this.banco.consultar('UPDATE public.licencas SET status = $2::"StatusLicenca" WHERE id = $1', [licencaId, status])
  }

  // O que ficou gravado, com as datas como TEXTO: assim o teste vê exatamente o que está na coluna (em UTC).
  async lerLicenca(licencaId: string) {
    const [linha] = await this.banco.consultar<Record<string, unknown>>(
      `SELECT status::text, "totalUsuarios", "dataAtivacao"::text, "ultimoHeartbeat"::text, "ultimaSincronizacao"::text, "atualizadoEm" > '2021-01-01' AS mexida
         FROM public.licencas WHERE id = $1`,
      [licencaId],
    )
    return linha
  }
  lerSessoes(licencaId: string) {
    return this.banco.consultar<{ hwid: string; nomeComputador: string | null; ultimoHeartbeat: string }>(
      `SELECT hwid, "nomeComputador", "ultimoHeartbeat"::text FROM public.licencas_sessoes WHERE "licencaId" = $1 ORDER BY hwid`, [licencaId])
  }

  // Apaga só o que ESTE semeador criou (apagar o usuário leva junto cliente, licença e sessões, em cascata).
  async apagarTudo() {
    await this.banco.consultar('DELETE FROM public.clientes WHERE "usuarioId" = ANY($1::text[])', [this.usuarios])
    await this.banco.consultar('DELETE FROM public.usuarios WHERE id = ANY($1::text[])', [this.usuarios])
    await this.banco.consultar('DELETE FROM public.planos WHERE id = ANY($1::text[])', [this.planos])
  }
}
