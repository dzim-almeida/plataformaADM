// ============================================================================
// Testes de integração da ÚNICA escrita da licença por enquanto (licença SPEC-02 §10,
// casos 5 a 7): gravar qual máquina é o servidor da loja, só se ainda não houver uma.
// Rodam contra o PostgreSQL descartável criado pelo globalSetup do Vitest.
// ============================================================================
import { describe, it, expect, beforeAll, afterAll, inject } from 'vitest'
import { randomUUID } from 'node:crypto'
import { Writable } from 'node:stream'
import { BancoDeDados } from '../../../plataforma/banco/banco-de-dados'
import { criarLogger } from '../../../plataforma/logs/logger'
import { ServidorDaLicencaSql } from '../infra/legado/servidor-da-licenca-sql'

let banco: BancoDeDados
let servidor: ServidorDaLicencaSql
// O que foi semeado, para apagar no fim.
const semeados: { usuarioId: string; clienteId: string; planoId: string }[] = []

// Cria uma licença com o servidor pedido (null = ainda não tem) e devolve o id dela.
async function semearLicenca(hwidServidor: string | null): Promise<string> {
  const [usuarioId, clienteId, planoId, licencaId] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()]
  semeados.push({ usuarioId, clienteId, planoId })
  // A licença depende de cliente e plano, e o cliente depende de usuário (chaves estrangeiras do banco).
  await banco.consultar('INSERT INTO public.usuarios (id, nome, email, senha) VALUES ($1, $2, $3, $4)', [usuarioId, 'Teste', `u-${clienteId}@example.com`, 'hash-falso'])
  await banco.consultar('INSERT INTO public.clientes (id, email, "usuarioId", "dataAtualizacao") VALUES ($1, $2, $3, now())', [clienteId, `${clienteId}@example.com`, usuarioId])
  await banco.consultar('INSERT INTO public.planos (id, nome, "precoMensal") VALUES ($1, $2, 10)', [planoId, `Plano ${planoId}`])
  await banco.consultar(
    `INSERT INTO public.licencas (id, "clienteId", "planoId", "chaveAtivacao", status, "hwidServidor", "atualizadoEm")
     VALUES ($1, $2, $3, $4, 'ATIVA'::"StatusLicenca", $5, now())`,
    [licencaId, clienteId, planoId, `CHAVE-${licencaId}`, hwidServidor],
  )
  return licencaId
}

// Lê direto da tabela o que ficou gravado (sem passar pela classe testada).
async function servidorGravado(licencaId: string): Promise<string | null> {
  const [linha] = await banco.consultar<{ hwidServidor: string | null }>('SELECT "hwidServidor" FROM public.licencas WHERE id = $1', [licencaId])
  return linha!.hwidServidor
}

beforeAll(() => {
  // O logger descarta tudo: o teste não precisa ver o log.
  banco = new BancoDeDados({ DATABASE_URL: inject('urlDoBancoDeTeste') }, criarLogger({ LOG_NIVEL: 'fatal' }, new Writable({ write(_p, _c, fim) { fim() } })))
  servidor = new ServidorDaLicencaSql(banco)
})

afterAll(async () => {
  // Apagar o cliente leva a licença junto (cascata); plano e usuário são apagados à parte.
  await banco.consultar('DELETE FROM public.clientes WHERE id = ANY($1::text[])', [semeados.map(s => s.clienteId)])
  await banco.consultar('DELETE FROM public.planos WHERE id = ANY($1::text[])', [semeados.map(s => s.planoId)])
  await banco.consultar('DELETE FROM public.usuarios WHERE id = ANY($1::text[])', [semeados.map(s => s.usuarioId)])
  await banco.onModuleDestroy()
})

describe('ServidorDaLicencaSql.assumirSeVazio', () => {
  it('5. licença sem servidor (null ou texto vazio) → grava e devolve o hwid', async () => {
    for (const vazio of [null, '']) {
      const licencaId = await semearLicenca(vazio)
      expect(await servidor.assumirSeVazio(licencaId, 'A')).toBe('A')
      expect(await servidorGravado(licencaId)).toBe('A')
    }
  })

  it('6. licença que já tem o servidor A, pedido com B → não grava e devolve A', async () => {
    const licencaId = await semearLicenca('A')
    expect(await servidor.assumirSeVazio(licencaId, 'B')).toBe('A')
    expect(await servidorGravado(licencaId)).toBe('A')
  })

  it('6b. licença inexistente → null, sem erro', async () => {
    expect(await servidor.assumirSeVazio(randomUUID(), 'A')).toBeNull()
  })

  it('7. duas máquinas ao mesmo tempo → só uma grava, e as duas recebem o mesmo servidor', async () => {
    const licencaId = await semearLicenca(null)
    const [x, y] = await Promise.all([servidor.assumirSeVazio(licencaId, 'X'), servidor.assumirSeVazio(licencaId, 'Y')])
    expect(x).toBe(y)
    expect(['X', 'Y']).toContain(x)
    expect(await servidorGravado(licencaId)).toBe(x)
  })
})
