// ============================================================================
// Testes de integração da leitura da licença no legado (fase 2): rodam contra um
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

// Cria usuário + cliente + plano + licença no legado (a licença precisa deles por causa das chaves estrangeiras).
// Devolve o id da licença criada.
async function semearLicenca(): Promise<string> {
  // Quatro ids novos de uma vez (desestruturação: cada posição da lista vira uma variável).
  const [usuarioId, clienteId, planoId, licencaId] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()]
  // Guarda para o afterAll apagar.
  usuarios.push(usuarioId)
  clientes.push(clienteId)
  // O usuário dono do cliente.
  await banco.consultar('INSERT INTO public.usuarios (id, nome, email, senha) VALUES ($1, $2, $3, $4)', [usuarioId, 'Teste', `u-${clienteId}@example.com`, 'hash-falso'])
  // O cliente (a loja).
  await banco.consultar('INSERT INTO public.clientes (id, email, "usuarioId", "dataAtualizacao") VALUES ($1, $2, $3, now())', [clienteId, `${clienteId}@example.com`, usuarioId])
  // O plano da licença.
  await banco.consultar('INSERT INTO public.planos (id, nome, "precoMensal") VALUES ($1, $2, 10)', [planoId, `Plano ${planoId}`])
  // A licença em si, ATIVA.
  await banco.consultar(
    `INSERT INTO public.licencas (id, "clienteId", "planoId", "chaveAtivacao", status, "atualizadoEm")
     VALUES ($1, $2, $3, $4, 'ATIVA'::"StatusLicenca", now())`,
    [licencaId, clienteId, planoId, `CHAVE-${licencaId}`],
  )
  // Devolve o id para o teste usar.
  return licencaId
}

// Antes de todos os testes: abre o banco descartável e monta a classe testada.
beforeAll(() => {
  // inject('urlDoBancoDeTeste') pega o endereço do banco que o globalSetup criou; o logger descarta tudo.
  banco = new BancoDeDados({ DATABASE_URL: inject('urlDoBancoDeTeste') }, criarLogger({ LOG_NIVEL: 'fatal' }, new Writable({ write(_p, _c, fim) { fim() } })))
  // A classe testada recebe o banco de verdade.
  licencas = new LicencasSql(banco)
})

// Depois de todos os testes: apaga o que foi semeado e fecha a conexão.
afterAll(async () => {
  // Apagar o cliente leva junto a licença e os revogados dela (cascata no banco do legado).
  if (clientes.length > 0) await banco.consultar('DELETE FROM public.clientes WHERE id = ANY($1::text[])', [clientes])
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
