// Testes do SQL das rotas do ERP contra um PostgreSQL de verdade (licença SPEC-07 §10, casos 1 a 6).
import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { BancoDeDados } from '../../../../plataforma/banco/banco-de-dados'
import { UnidadeDeTrabalhoPg } from '../../../../plataforma/banco/unidade-de-trabalho-pg'
import { LicencasDoErpSql } from '../../infra/legado/licencas-do-erp-sql'
import { LicencasSql } from '../../infra/legado/licencas-sql'
import { Semeador, abrirBanco, emDias, minutosAtras } from '../apoio/licencas-no-banco'
import { RelogioDeTeste } from '../em-memoria/leitura-em-memoria'

const AGORA = new Date('2026-12-23T23:30:00.123Z') // perto da meia-noite: um erro de fuso mudaria até o dia
const AGORA_NA_COLUNA = '2026-12-23 23:30:00.123' //  a mesma hora como a coluna sem fuso guarda (UTC)

let banco: BancoDeDados
let semeador: Semeador
let licencas: LicencasDoErpSql
let unidade: UnidadeDeTrabalhoPg
beforeAll(() => {
  banco = abrirBanco()
  semeador = new Semeador(banco)
  licencas = new LicencasDoErpSql(banco, new LicencasSql(banco, new RelogioDeTeste(AGORA)))
  unidade = new UnidadeDeTrabalhoPg(banco)
})
afterAll(async () => {
  await semeador.apagarTudo()
  await banco.onModuleDestroy()
})
// Ocupa uma vaga dentro de uma transação, como o caso de uso faz.
const ocupar = (licencaId: string, hwid: string, limite: number, nome: string | null = null, agora = AGORA) =>
  unidade.executar(() => licencas.ocuparVagaSeCouber(licencaId, hwid, limite, nome, agora))

describe('LicencasDoErpSql', () => {
  it('1. porChave e porId trazem os direitos e o nome do plano; o que não existe vira null', async () => {
    const { licencaId, chave, plano, planoId } = await semeador.licenca({ venceEm: emDias(3, AGORA), limite: 3 })
    const moduloId = randomUUID()
    await banco.consultar('INSERT INTO public.modulos (id, identificador, nome) VALUES ($1, $2, $2)', [moduloId, `MOD-${moduloId}`])
    await banco.consultar('INSERT INTO public.plano_modulos ("planoId", "moduloId") VALUES ($1, $2)', [planoId, moduloId])

    const achada = await licencas.porChave(chave)
    expect(achada).toMatchObject({ licencaId, plano, limiteDeSessoes: 3, status: 'ATIVA', venceEm: emDias(3, AGORA) })
    expect(achada!.modulos).toContain(`MOD-${moduloId}`)
    expect(await licencas.porId(licencaId)).toEqual(achada)
    // Dentro de uma transação (uma conexão só) a leitura também funciona.
    expect(await unidade.executar(() => licencas.porChave(chave))).toEqual(achada)
    expect(await licencas.porChave('NAO-EXISTE')).toBeNull()
    expect(await licencas.porId('nao-existe')).toBeNull()
    await banco.consultar('DELETE FROM public.modulos WHERE id = $1', [moduloId])
  })

  it('2. ocuparVagaSeCouber: cabe → grava; reconexão → renova e mantém o nome; não cabe → não grava', async () => {
    const { licencaId } = await semeador.licenca()
    expect(await ocupar(licencaId, 'PC-1', 1, 'Balcão', minutosAtras(5, AGORA))).toBe(true)
    expect(await licencas.sessaoExiste(licencaId, 'PC-1')).toBe(true)
    expect(await ocupar(licencaId, 'PC-1', 1)).toBe(true) //  a única vaga é dela mesma
    expect(await ocupar(licencaId, 'PC-2', 1)).toBe(false)
    expect(await licencas.sessaoExiste(licencaId, 'PC-2')).toBe(false)
    expect(await semeador.lerSessoes(licencaId)).toEqual([{ hwid: 'PC-1', nomeComputador: 'Balcão', ultimoHeartbeat: AGORA_NA_COLUNA }])
  })

  it('3. corrida: 5 máquinas ao mesmo tempo numa licença de 2 vagas → exatamente 2 entram', async () => {
    const { licencaId } = await semeador.licenca()
    const respostas = await Promise.all(['A', 'B', 'C', 'D', 'E'].map(hwid => ocupar(licencaId, hwid, 2)))
    expect(respostas.filter(Boolean)).toHaveLength(2)
    expect(await semeador.lerSessoes(licencaId)).toHaveLength(2)
  })

  it('3b. a trava é a mesma linha do legado: enquanto o legado segura a licença, o conectar daqui espera', async () => {
    const { licencaId } = await semeador.licenca()
    const doLegado = await banco.conectar() // faz o papel da transação do legado
    try {
      await doLegado.query('BEGIN')
      await doLegado.query('SELECT id FROM public.licencas WHERE id = $1 FOR UPDATE', [licencaId]) // o comando do legado
      let terminou = false
      const daqui = ocupar(licencaId, 'PC-NOVO', 1).finally(() => { terminou = true })
      await new Promise(pronto => setTimeout(pronto, 150))
      expect(terminou).toBe(false) // está na fila
      await doLegado.query(`INSERT INTO public.licencas_sessoes (id, "licencaId", hwid, "ultimoHeartbeat") VALUES ($1, $2, 'PC-DO-LEGADO', ($3::timestamptz AT TIME ZONE 'UTC'))`,
        [randomUUID(), licencaId, AGORA.toISOString()])
      await doLegado.query('COMMIT')
      expect(await daqui).toBe(false) // quando chega a vez dele, já vê a vaga ocupada
    } finally {
      doLegado.release()
    }
  })

  it('3c. a mesma máquina conecta, bate heartbeat e desconecta ao mesmo tempo, sem as chamadas travarem umas às outras', async () => {
    const { licencaId } = await semeador.licenca()
    // Cada transação mexe na sessão e na licença, como os casos de uso. Sem a ordem das travas, daria "deadlock".
    const marcar = () => licencas.registrarAtividade(licencaId, { ultimoHeartbeat: AGORA })
    const chamadas = Array.from({ length: 8 }).flatMap(() => [
      unidade.executar(async () => { await licencas.ocuparVagaSeCouber(licencaId, 'PC-1', 2, null, AGORA); await marcar() }),
      unidade.executar(async () => { await licencas.renovarSessao(licencaId, 'PC-1', AGORA); await marcar() }),
      unidade.executar(async () => { await licencas.encerrarSessao(licencaId, 'PC-1'); await marcar() }),
    ])
    const fins = await Promise.allSettled(chamadas)
    expect(fins.filter(f => f.status === 'rejected')).toEqual([])
  })

  it('4. contarSessoesVivas: 9 minutos conta, exatamente 10 conta, 11 não', async () => {
    const { licencaId } = await semeador.licenca()
    for (const minutos of [9, 10, 11]) await semeador.sessao(licencaId, `PC-${minutos}`, minutosAtras(minutos, AGORA))
    expect(await licencas.contarSessoesVivas(licencaId, AGORA)).toBe(2)
  })

  it('5 e 6. as marcas gravam as colunas e o atualizadoEm, com a hora em UTC', async () => {
    const { licencaId } = await semeador.licenca({ status: 'AGUARDANDO' })
    await licencas.ativar(licencaId, AGORA)
    expect(await semeador.lerLicenca(licencaId)).toMatchObject({ status: 'ATIVA', dataAtivacao: AGORA_NA_COLUNA, mexida: true })
    await licencas.registrarAtividade(licencaId, { ultimoHeartbeat: AGORA, totalUsuarios: 3 })
    await licencas.registrarAtividade(licencaId, { ultimaSincronizacao: AGORA }) // o que não veio continua como estava
    expect(await semeador.lerLicenca(licencaId)).toMatchObject({ ultimoHeartbeat: AGORA_NA_COLUNA, ultimaSincronizacao: AGORA_NA_COLUNA, totalUsuarios: 3 })
  })

  it('5b. marcarComoVencida só marca se a data ainda está vencida; ativar não ressuscita uma suspensa', async () => {
    const vencida = await semeador.licenca({ venceEm: emDias(-1, AGORA) })
    const renovada = await semeador.licenca({ venceEm: emDias(30, AGORA) }) // o pagamento entrou no meio do caminho
    const suspensa = await semeador.licenca({ status: 'SUSPENSA' })
    for (const { licencaId } of [vencida, renovada]) await licencas.marcarComoVencida(licencaId, AGORA)
    await licencas.ativar(suspensa.licencaId, AGORA)
    expect(await semeador.lerLicenca(vencida.licencaId)).toMatchObject({ status: 'VENCIDA', mexida: true })
    expect(await semeador.lerLicenca(renovada.licencaId)).toMatchObject({ status: 'ATIVA', mexida: false })
    expect(await semeador.lerLicenca(suspensa.licencaId)).toMatchObject({ status: 'SUSPENSA' })
  })
})
