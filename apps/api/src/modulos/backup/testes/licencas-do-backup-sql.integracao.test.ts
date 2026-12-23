// Testes do adaptador que lê as licenças do legado (SPEC-03 §10.2).
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { randomUUID } from 'node:crypto'
import type { BancoDeDados } from '../../../plataforma/banco/banco-de-dados'
import { LicencasDoBackupSql } from '../infra/legado/licencas-do-backup-sql'
// Só o tipo da leitura do módulo licenca, pela porta da frente (o SQL dela é testado no próprio módulo).
import type { LeituraDaLicenca } from '../../licenca'
import { abrirBanco, apagarSemeadas, semearLicenca, type LicencaSemeada } from './apoio-sql'
// A leitura e a escrita de verdade da licença, ligadas ao banco descartável (licença SPEC-02).
import { licencaNoBanco } from '../../../../testes/apoio/licenca-no-banco'

let banco: BancoDeDados
let licencas: LicencasDoBackupSql //             com as portas de verdade da licença
let licencasComLeituraFalsa: LicencasDoBackupSql // só para conferir o repasse da pergunta (caso 2)
const semeadas: LicencaSemeada[] = []
// Leitura da licença falsa: anota cada pergunta e responde true só para a máquina "VELHO".
const perguntas: [string, string][] = []
const leituraFalsa = {
  // Guarda a pergunta recebida e responde.
  hwidRevogado: async (licencaId, hwid) => { perguntas.push([licencaId, hwid]); return hwid === 'VELHO' },
} as Partial<LeituraDaLicenca> as LeituraDaLicenca // só o método que o caso 2 usa

// Semeia e guarda para apagar no fim.
async function semear(dados: Parameters<typeof semearLicenca>[1] = {}) {
  const s = await semearLicenca(banco, dados)
  semeadas.push(s)
  return s
}

beforeAll(async () => {
  banco = abrirBanco()
  const { leitura, servidor } = await licencaNoBanco(banco)
  licencas = new LicencasDoBackupSql(banco, leitura, servidor)
  licencasComLeituraFalsa = new LicencasDoBackupSql(banco, leituraFalsa, servidor)
})

afterAll(async () => {
  await apagarSemeadas(banco, semeadas)
  await banco.onModuleDestroy()
})

describe('LicencasDoBackupSql', () => {
  it('1. porId de PF e de PJ → nomeCliente certo; sem PF/PJ → e-mail; inexistente → null', async () => {
    const pf = await semear({ pf: 'José da Silva', hwidServidor: 'HWID-1', status: 'SUSPENSA', isTrial: true })
    const pj = await semear({ pj: 'Padaria LTDA' })
    const nenhum = await semear({ email: `so-email-${randomUUID()}@example.com` })

    expect(await licencas.porId(pf.licencaId)).toEqual({
      id: pf.licencaId, clienteId: pf.clienteId, status: 'SUSPENSA', isTrial: true, dataVencimento: null,
      hwidServidor: 'HWID-1', nomeCliente: 'José da Silva', email: `${pf.clienteId}@example.com`,
    })
    expect((await licencas.porId(pj.licencaId))!.nomeCliente).toBe('Padaria LTDA')
    expect((await licencas.porId(nenhum.licencaId))!.nomeCliente).toMatch(/^so-email-/)
    expect(await licencas.porId(randomUUID())).toBeNull()
  })

  // Fase 2: o SQL do hwidRevogado mudou para o módulo licenca (testado em licenca/testes/licencas-sql.integracao.test.ts).
  // Aqui conferimos que o backup repassa a pergunta intacta e devolve a resposta sem mexer.
  it('2. hwidRevogado repassa ao módulo licenca (verdadeiro e falso)', async () => {
    // Esvazia o caderno de perguntas.
    perguntas.length = 0
    // A máquina revogada → true; outra → false (respostas da leitura falsa).
    expect(await licencasComLeituraFalsa.hwidRevogado('LIC-1', 'VELHO')).toBe(true)
    expect(await licencasComLeituraFalsa.hwidRevogado('LIC-1', 'NOVO')).toBe(false)
    // A licença e a máquina chegaram ao módulo licenca exatamente como pedidas, na ordem certa.
    expect(perguntas).toEqual([['LIC-1', 'VELHO'], ['LIC-1', 'NOVO']])
  })

  it('3. assumirServidorSeVazio com null, com texto vazio e com valor (não troca)', async () => {
    const vazio = await semear({ hwidServidor: null })
    expect(await licencas.assumirServidorSeVazio(vazio.licencaId, 'A')).toBe('A')
    const textoVazio = await semear({ hwidServidor: '' })
    expect(await licencas.assumirServidorSeVazio(textoVazio.licencaId, 'B')).toBe('B')
    const comValor = await semear({ hwidServidor: 'ANTIGO' })
    expect(await licencas.assumirServidorSeVazio(comValor.licencaId, 'C')).toBe('ANTIGO')
  })

  it('4. duas chamadas simultâneas com hwids diferentes → as duas devolvem o MESMO hwid', async () => {
    const l = await semear({ hwidServidor: null })
    const [x, y] = await Promise.all([licencas.assumirServidorSeVazio(l.licencaId, 'X'), licencas.assumirServidorSeVazio(l.licencaId, 'Y')])
    expect(x).toBe(y)
    expect(['X', 'Y']).toContain(x)
  })

  // Licença SPEC-02: a lista vem da licença e os nomes vêm de outra consulta. Este teste prova que cada
  // licença recebe o nome do cliente DELA e que a ordem (mais nova primeiro) não se perde na junção.
  it('painel: as mais novas primeiro, cada uma com o nome e o e-mail do seu cliente', async () => {
    const criadas = [await semear({ pf: 'Ana' }), await semear({ pj: 'Bar LTDA' }), await semear({ email: `sem-nome-${randomUUID()}@example.com` })]
    // Datas de criação fora da ordem de semeadura: a do meio (Bar) é a mais nova.
    const datas = ['2026-01-01', '2026-03-01', '2026-02-01']
    for (const [i, l] of criadas.entries()) await banco.consultar('UPDATE public.licencas SET "criadoEm" = $2::timestamp WHERE id = $1', [l.licencaId, datas[i]])
    const painel = (await licencas.paraOPainel()).filter(i => criadas.some(c => c.licencaId === i.id))
    expect(painel.map(i => i.nomeCliente)).toEqual(['Bar LTDA', expect.stringMatching(/^sem-nome-/), 'Ana'])
    expect(painel.map(i => i.email)).toEqual([`${criadas[1]!.clienteId}@example.com`, painel[1]!.nomeCliente, `${criadas[0]!.clienteId}@example.com`])
    // Nenhum campo a mais nem a menos do que a tela recebia.
    expect(Object.keys(painel[0]!).sort()).toEqual(['clienteId', 'dataVencimento', 'email', 'id', 'isTrial', 'nomeCliente', 'nomeDispositivo', 'plano', 'status'])
  })

  it('painel, ids e status', async () => {
    const l = await semear({ pf: 'Maria', nomeDispositivo: 'Servidor', status: 'VENCIDA' })
    const item = (await licencas.paraOPainel()).find(i => i.id === l.licencaId)
    expect(item).toMatchObject({ clienteId: l.clienteId, status: 'VENCIDA', isTrial: false, nomeDispositivo: 'Servidor', nomeCliente: 'Maria' })
    expect(item!.plano).toMatch(/^Plano /)
    expect(await licencas.todosOsIds()).toContain(l.licencaId)
    const status = await licencas.statusDe([l.licencaId, 'nao-existe'])
    expect([...status.entries()]).toEqual([[l.licencaId, 'VENCIDA']])
  })
})
