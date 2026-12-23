// ============================================================================
// Testes de integração da leitura da licença no legado (fase 2 e licença SPEC-01): rodam contra um
// PostgreSQL de verdade (o banco descartável criado pelo globalSetup do Vitest).
// No molde de backup/testes/licencas-do-backup-sql.integracao.test.ts. A semeadura
// fica aqui mesmo: o apoio-sql.ts do backup é interno dele e não pode ser importado.
// ============================================================================
// Funções do Vitest: describe agrupa, it é um teste, expect confere, beforeAll/afterAll rodam antes/depois de tudo.
import { describe, it, expect, beforeAll, afterAll, inject } from 'vitest'
// Gera ids únicos (UUID), para os dados deste arquivo não baterem com os de outro teste.
import { randomUUID } from 'node:crypto'
// Um "lugar para escrever" que joga tudo fora: usado para o log não sujar a saída dos testes.
import { Writable } from 'node:stream'
// A classe que conversa com o PostgreSQL.
import { BancoDeDados } from '../../../plataforma/banco/banco-de-dados'
// Cria o logger (pino) da plataforma.
import { criarLogger } from '../../../plataforma/logs/logger'
// A classe testada aqui.
import { LicencasSql } from '../infra/legado/licencas-sql'

// O banco e a classe testada, criados no beforeAll.
let banco: BancoDeDados
let licencas: LicencasSql
// Ids do que este arquivo semeou, para apagar no fim.
const clientes: string[] = []
const usuarios: string[] = []
const planos: string[] = []
const modulos: string[] = []
// A hora de "agora" destes testes: um relógio parado, para o vencimento dos extras não depender do dia em que rodam.
const AGORA = new Date('2026-12-23T12:00:00Z')

// O que cada teste pode escolher na licença e no plano. O "?" torna o campo opcional.
type DadosDaLicenca = {
  status?: string
  isTrial?: boolean
  vencimentoUtc?: string //    texto 'AAAA-MM-DD HH:MM:SS', que é como a coluna sem fuso guarda (em UTC)
  carenciaUtc?: string
  hwidServidor?: string
  usuariosExtras?: number
  nomeDispositivo?: string
  criadoEmUtc?: string //      quando a licença nasceu; ausente = agora
  limiteUsuario?: number //    do plano; ausente = o INSERT não cita a coluna e o banco põe o padrão dele (1)
}

// Cria usuário + cliente + plano + licença no legado (a licença precisa deles por causa das chaves estrangeiras).
// Devolve o id da licença criada.
async function semearLicenca(dados: DadosDaLicenca = {}): Promise<string> {
  return (await semearCompleta(dados)).licencaId
}

// Igual à de cima, mas devolve também os ids do cliente e do plano.
async function semearCompleta(dados: DadosDaLicenca = {}): Promise<{ licencaId: string; clienteId: string; planoId: string }> {
  // Quatro ids novos de uma vez (desestruturação: cada posição da lista vira uma variável).
  const [usuarioId, clienteId, planoId, licencaId] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()]
  // Guarda para o afterAll apagar.
  usuarios.push(usuarioId)
  clientes.push(clienteId)
  planos.push(planoId)
  // O usuário dono do cliente.
  await banco.consultar('INSERT INTO public.usuarios (id, nome, email, senha) VALUES ($1, $2, $3, $4)', [usuarioId, 'Teste', `u-${clienteId}@example.com`, 'hash-falso'])
  // O cliente (a loja).
  await banco.consultar('INSERT INTO public.clientes (id, email, "usuarioId", "dataAtualizacao") VALUES ($1, $2, $3, now())', [clienteId, `${clienteId}@example.com`, usuarioId])
  // O plano da licença.
  await banco.consultar('INSERT INTO public.planos (id, nome, "precoMensal") VALUES ($1, $2, 10)', [planoId, `Plano ${planoId}`])
  // Limite escolhido pelo teste (sem ele, vale o padrão da coluna).
  if (dados.limiteUsuario !== undefined) await banco.consultar('UPDATE public.planos SET "limiteUsuario" = $2 WHERE id = $1', [planoId, dados.limiteUsuario])
  // A licença em si. "?? valor" = se o teste não escolheu, usa o valor da direita (ATIVA, sem datas, sem servidor).
  await banco.consultar(
    `INSERT INTO public.licencas (id, "clienteId", "planoId", "chaveAtivacao", status, "isTrial", "dataVencimento", "carenciaAte", "hwidServidor", "usuariosExtras", "nomeDispositivo", "criadoEm", "atualizadoEm")
     VALUES ($1, $2, $3, $4, $5::"StatusLicenca", $6, $7::timestamp, $8::timestamp, $9, $10, $11, COALESCE($12::timestamp, now()), now())`,
    [
      licencaId, clienteId, planoId, `CHAVE-${licencaId}`, dados.status ?? 'ATIVA', dados.isTrial ?? false,
      dados.vencimentoUtc ?? null, dados.carenciaUtc ?? null, dados.hwidServidor ?? null, dados.usuariosExtras ?? 0,
      dados.nomeDispositivo ?? null, dados.criadoEmUtc ?? null,
    ],
  )
  // Devolve os ids para o teste usar.
  return { licencaId, clienteId, planoId }
}

// Cria um módulo no catálogo e devolve o id e o identificador. O identificador é único no banco: por isso o sufixo.
async function semearModulo(nome: string, opcoes: { ativo?: boolean; base?: boolean } = {}): Promise<{ id: string; identificador: string }> {
  const id = randomUUID()
  modulos.push(id) // para o afterAll apagar
  const identificador = `${nome}-${id}`
  await banco.consultar(
    'INSERT INTO public.modulos (id, identificador, nome, ativo, "incluidoPorPadrao") VALUES ($1, $2, $3, $4, $5)',
    [id, identificador, nome, opcoes.ativo ?? true, opcoes.base ?? false],
  )
  return { id, identificador }
}

// Antes de todos os testes: abre o banco descartável e monta a classe testada.
beforeAll(() => {
  // inject('urlDoBancoDeTeste') pega o endereço do banco que o globalSetup criou; o logger descarta tudo.
  banco = new BancoDeDados({ DATABASE_URL: inject('urlDoBancoDeTeste') }, criarLogger({ LOG_NIVEL: 'fatal' }, new Writable({ write(_p, _c, fim) { fim() } })))
  // A classe testada recebe o banco de verdade
  // e um relógio parado em AGORA ("esperar" não é usado aqui: só existe porque a interface pede).
  licencas = new LicencasSql(banco, { agora: () => AGORA, esperar: async () => {} })
})

// Depois de todos os testes: apaga o que foi semeado e fecha a conexão.
afterAll(async () => {
  // Apagar o cliente leva junto a licença e os revogados dela (cascata no banco do legado).
  if (clientes.length > 0) await banco.consultar('DELETE FROM public.clientes WHERE id = ANY($1::text[])', [clientes])
  // Módulos e planos: só dá para apagar depois das licenças que os usam (os vínculos entre eles vão em cascata).
  if (modulos.length > 0) await banco.consultar('DELETE FROM public.modulos WHERE id = ANY($1::text[])', [modulos])
  if (planos.length > 0) await banco.consultar('DELETE FROM public.planos WHERE id = ANY($1::text[])', [planos])
  // Os usuários não vão em cascata: apaga à parte.
  if (usuarios.length > 0) await banco.consultar('DELETE FROM public.usuarios WHERE id = ANY($1::text[])', [usuarios])
  // Fecha a conexão com o banco.
  await banco.onModuleDestroy()
})

// Agrupa os testes da classe LicencasSql.
describe('LicencasSql (leitura da licença no legado)', () => {
  // Caso principal: a máquina revogada é reconhecida; outra máquina não.
  it('hwidRevogado: verdadeiro para a máquina revogada e falso para outra', async () => {
    // Uma licença nova.
    const licencaId = await semearLicenca()
    // Marca a máquina "VELHO" como revogada nesta licença.
    await banco.consultar('INSERT INTO public.licencas_hwids_revogados (id, "licencaId", hwid) VALUES ($1, $2, $3)', [randomUUID(), licencaId, 'VELHO'])
    // A revogada → true.
    expect(await licencas.hwidRevogado(licencaId, 'VELHO')).toBe(true)
    // Outra máquina → false.
    expect(await licencas.hwidRevogado(licencaId, 'NOVO')).toBe(false)
  })

  // A revogação vale só para a licença onde foi feita.
  it('hwidRevogado: a mesma máquina em OUTRA licença não está revogada', async () => {
    // Duas licenças.
    const [a, b] = [await semearLicenca(), await semearLicenca()]
    // Revoga "MAQ" só na licença "a".
    await banco.consultar('INSERT INTO public.licencas_hwids_revogados (id, "licencaId", hwid) VALUES ($1, $2, $3)', [randomUUID(), a, 'MAQ'])
    // Na "a" está revogada.
    expect(await licencas.hwidRevogado(a, 'MAQ')).toBe(true)
    // Na "b" não.
    expect(await licencas.hwidRevogado(b, 'MAQ')).toBe(false)
  })

  // Licença que nem existe: não quebra, só responde "não revogado".
  it('hwidRevogado: licença inexistente → false', async () => {
    // Um id que não está no banco.
    expect(await licencas.hwidRevogado(randomUUID(), 'QUALQUER')).toBe(false)
  })
})

// Licença SPEC-01 §10, casos 9 a 14.
describe('LicencasSql.obterDireitos', () => {
  it('9. limite do plano (3) + usuários extras (2) → limiteDeSessoes 5, com os ids certos', async () => {
    const { licencaId, clienteId, planoId } = await semearCompleta({ limiteUsuario: 3, usuariosExtras: 2 })
    // toMatchObject confere só os campos citados.
    expect(await licencas.obterDireitos(licencaId)).toMatchObject({ licencaId, clienteId, planoId, status: 'ATIVA', limiteDeSessoes: 5 })
  })

  // A spec pedia "limiteUsuario nulo", mas a coluna é NOT NULL com padrão 1: o nulo não existe no banco.
  // O caso real equivalente é o plano criado sem dizer o limite.
  it('10. plano sem limite informado e licença sem extras → limiteDeSessoes 1', async () => {
    expect((await licencas.obterDireitos(await semearLicenca()))!.limiteDeSessoes).toBe(1)
  })

  it('11. venceEm e carenciaAte voltam iguais ao gravado, mesmo com o servidor no fuso do Brasil', async () => {
    const licencaId = await semearLicenca({ status: 'VENCIDA', vencimentoUtc: '2026-12-14 23:59:59', carenciaUtc: '2026-12-30 00:00:00' })
    // Finge que o servidor está no fuso de São Paulo: sem o AT TIME ZONE 'UTC', as datas sairiam 3 horas erradas.
    const fusoDeAntes = process.env.TZ
    process.env.TZ = 'America/Sao_Paulo'
    try {
      const direitos = (await licencas.obterDireitos(licencaId))!
      expect(direitos.venceEm!.toISOString()).toBe('2026-12-14T23:59:59.000Z')
      expect(direitos.carenciaAte!.toISOString()).toBe('2026-12-30T00:00:00.000Z')
    } finally {
      // "finally" roda mesmo se o teste falhar: devolve o fuso para não atrapalhar os outros testes.
      if (fusoDeAntes === undefined) delete process.env.TZ
      else process.env.TZ = fusoDeAntes
    }
  })

  it('12. hwidServidor e isTrial voltam como gravados; o que está vazio volta null', async () => {
    const cheia = await semearLicenca({ hwidServidor: 'SERVIDOR-1', isTrial: true })
    expect(await licencas.obterDireitos(cheia)).toMatchObject({ hwidServidor: 'SERVIDOR-1', isTrial: true })
    const vazia = await semearLicenca()
    expect(await licencas.obterDireitos(vazia)).toMatchObject({ hwidServidor: null, isTrial: false, venceEm: null, carenciaAte: null })
  })

  it('13. módulos: base + plano (só o ativo) + extras (só o vigente), sem os de outra licença', async () => {
    const { licencaId, planoId } = await semearCompleta()
    const outra = await semearCompleta()
    const [base, doPlano, inativo, vigente, vencido, alheio] = [
      await semearModulo('BASE', { base: true }), await semearModulo('PLANO'), await semearModulo('INATIVO', { ativo: false }),
      await semearModulo('VIGENTE'), await semearModulo('VENCIDO'), await semearModulo('ALHEIO'),
    ]
    // Os dois módulos do plano desta licença (um deles desativado no catálogo).
    for (const m of [doPlano, inativo]) await banco.consultar('INSERT INTO public.plano_modulos ("planoId", "moduloId") VALUES ($1, $2)', [planoId, m.id])
    // Um extra que vence 1 segundo depois de AGORA (vale) e um que venceu 1 segundo antes (não vale).
    const extra = 'INSERT INTO public.licencas_modulos_extras ("licencaId", "moduloId", "dataVencimento") VALUES ($1, $2, $3::timestamp)'
    await banco.consultar(extra, [licencaId, vigente.id, '2026-12-23 12:00:01'])
    await banco.consultar(extra, [licencaId, vencido.id, '2026-12-23 11:59:59'])
    // Um extra de OUTRA licença: não pode aparecer nesta.
    await banco.consultar(extra, [outra.licencaId, alheio.id, null])

    // O banco é dividido com outros testes, que podem ter módulos-base próprios: olhamos só os criados aqui.
    const criadosAqui = [base, doPlano, inativo, vigente, vencido, alheio].map(m => m.identificador)
    const liberados = (await licencas.obterDireitos(licencaId))!.modulos.filter(m => criadosAqui.includes(m))
    expect(liberados).toEqual([base.identificador, doPlano.identificador, vigente.identificador])
  })

  it('14. licença inexistente → null', async () => {
    expect(await licencas.obterDireitos(randomUUID())).toBeNull()
  })
})

// Licença SPEC-02 §10, casos 1 a 4: as leituras para listas e tarefas (quem usa é o backup).
describe('LicencasSql: leituras de várias licenças', () => {
  it('SPEC-02 1. statusDe de lista vazia → mapa vazio, sem ir ao banco', async () => {
    // Um banco de mentira que falha se for chamado: prova que a consulta nem acontece.
    const bancoProibido = { consultar: async () => { throw new Error('não deveria ir ao banco') } } as unknown as BancoDeDados
    const semBanco = new LicencasSql(bancoProibido, { agora: () => AGORA, esperar: async () => {} })
    expect((await semBanco.statusDe([])).size).toBe(0)
  })

  it('SPEC-02 2. statusDe devolve só as licenças que existem, com o status certo', async () => {
    const [a, b] = [await semearLicenca({ status: 'SUSPENSA' }), await semearLicenca()]
    const status = await licencas.statusDe([a, b, randomUUID()])
    expect(status).toEqual(new Map([[a, 'SUSPENSA'], [b, 'ATIVA']]))
  })

  it('SPEC-02 3. todosOsIds contém as licenças semeadas', async () => {
    const [a, b] = [await semearLicenca(), await semearLicenca({ status: 'REVOGADA' })]
    expect(await licencas.todosOsIds()).toEqual(expect.arrayContaining([a, b]))
  })

  it('SPEC-02 4. listarResumos traz todos os campos e vem da mais nova para a mais antiga', async () => {
    // Semeadas fora de ordem de propósito: a do meio, a antiga e a nova.
    const meio = await semearCompleta({ criadoEmUtc: '2026-02-01 00:00:00' })
    const antiga = await semearCompleta({ criadoEmUtc: '2026-01-01 00:00:00' })
    const nova = await semearCompleta({
      criadoEmUtc: '2026-03-01 00:00:00', status: 'VENCIDA', isTrial: true, vencimentoUtc: '2026-12-14 23:59:59', nomeDispositivo: 'Caixa 1',
    })
    const idsDaqui = [meio, antiga, nova].map(l => l.licencaId)
    // O banco tem licenças de outros testes: olhamos só as três daqui (o filter mantém a ordem recebida).
    const resumos = (await licencas.listarResumos()).filter(r => idsDaqui.includes(r.licencaId))
    expect(resumos.map(r => r.licencaId)).toEqual([nova.licencaId, meio.licencaId, antiga.licencaId])
    expect(resumos[0]).toEqual({
      licencaId: nova.licencaId, clienteId: nova.clienteId, status: 'VENCIDA', isTrial: true,
      venceEm: new Date('2026-12-14T23:59:59Z'), nomeDispositivo: 'Caixa 1', plano: `Plano ${nova.planoId}`,
    })
    // O que está vazio no banco volta null.
    expect(resumos[1]).toMatchObject({ venceEm: null, nomeDispositivo: null })
  })
})
