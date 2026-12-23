/**
 * Licença SPEC-11 (achado S1) — a chave de ativação nova tem 128 bits.
 *
 * Confere o gerador, os três lugares que criam chave (painel, cadastro de cliente
 * e pagamento manual) e que a chave antiga, de 8 caracteres, continua conectando.
 */
import { describe, it, beforeEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import dns from 'node:dns/promises'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { criarLicenca, gerarChaveDeAtivacao } from '@startbig/database'
import { ClienteService } from '../../src/features/cliente/cliente.service'
import { DispositivoService } from '../../src/features/dispositivos/dispositivo.service'
import { FinanceiroService } from '../../src/features/financeiro/financeiro.service'
import { prismaFalso, reiniciarBanco, tabelas } from '../apoio/prisma-falso'
// O formato que o sistema novo reconhece (SPEC-05 §6.4): as duas pontas precisam concordar.
import { tipoDaChave } from '../../../api/src/modulos/licenca/dominio/chave-de-ativacao'

const FORMATO = /^START-[0-9A-F]{32}$/
const LICENCA = '6f1d2c3b-4a5e-4f60-8a7b-9c0d1e2f3a4b' // o schema do pagamento exige uuid
const dias = (n: number) => new Date(Date.now() + n * 24 * 60 * 60 * 1000)

// O domínio do e-mail sempre "existe": o teste não consulta DNS de verdade.
mock.method(dns, 'resolveMx', async () => [{ exchange: 'mx.teste', priority: 1 }])

// E-mail de mentira: qualquer método existe e não faz nada (nenhum e-mail sai daqui).
const email = new Proxy({}, { get: () => async () => {} }) as any

// Pagamento e transação não existem no banco falso comum; aqui basta aceitar a gravação.
const guardar = { create: async ({ data }: any) => ({ id: 'linha-1', ...data }) }
Object.assign(prismaFalso, { pagamento: guardar, transacaoHistorico: guardar })

// Uma licença pronta para conectar, com a chave que o teste escolher.
function cadastrar(chaveAtivacao: string) {
  tabelas.licenca.push({
    id: LICENCA, clienteId: 'cli-1', planoId: 'plano-1', chaveAtivacao, status: 'ATIVA', usuariosExtras: 0, isTrial: false,
    totalUsuarios: 0, dataVencimento: dias(30), carenciaAte: null, hwidServidor: null, modulosExtras: [],
    plano: { id: 'plano-1', nome: 'Básico', limiteUsuario: 2, modulos: [] },
    cliente: { email: 'loja@example.com', pf: { nomeCompleto: 'Loja Teste' }, pj: null },
  })
}

// Todos os arquivos .ts de uma pasta, com as subpastas.
const arquivosDe = (pasta: string) =>
  readdirSync(pasta, { recursive: true, encoding: 'utf8' }).filter(nome => nome.endsWith('.ts')).map(nome => join(pasta, nome))

describe('SPEC-11 — chave de ativação de 128 bits', () => {
  beforeEach(() => reiniciarBanco())

  it('1 e 3. tem 38 caracteres, no formato que o sistema novo chama de NOVA', () => {
    const chave = gerarChaveDeAtivacao()
    assert.equal(chave.length, 38)
    assert.match(chave, FORMATO)
    assert.equal(tipoDaChave(chave), 'NOVA')
  })

  it('2. 10.000 chaves sorteadas não se repetem', () => {
    const chaves = new Set(Array.from({ length: 10_000 }, gerarChaveDeAtivacao)) // o Set descarta repetidas
    assert.equal(chaves.size, 10_000)
  })

  it('criação no painel (criarLicenca): a licença e o histórico recebem a mesma chave nova', async () => {
    await criarLicenca({ clienteId: 'cli-1', planoId: 'plano-1' })
    assert.match(tabelas.licenca[0].chaveAtivacao, FORMATO)
    assert.equal(tabelas.licencaHistorico[0].chaveAtivacao, tabelas.licenca[0].chaveAtivacao)
  })

  it('cadastro de cliente pelo painel: a licença de teste nasce com a chave nova', async () => {
    tabelas.plano.push({ id: 'plano-1', nome: 'Básico', status: 'ATIVO', precoMensal: 99 })
    await new ClienteService(email).registrar({
      nomeCompleto: 'Dono da Loja', cpf: '52998224725', email: 'novo@example.com', usuarioId: '0a0b0c0d-1e2f-4a5b-8c6d-7e8f9a0b1c2d',
    })
    assert.match(tabelas.licenca[0].chaveAtivacao, FORMATO)
  })

  it('pagamento manual: a renovação troca a chave antiga por uma nova', async () => {
    cadastrar('START-1A2B3C4D')
    const servico = new FinanceiroService({} as any, email, { apurarComissao: async () => {} } as any, { notificarPagamento: async () => {} } as any)
    const r = await servico.confirmarPagamentoManual({ licencaId: LICENCA, meses: 1, valor: 99 })
    assert.match(r.data.chaveAtivacao, FORMATO)
    assert.equal(tabelas.licenca[0].chaveAtivacao, r.data.chaveAtivacao)
  })

  it('4. nenhum gerador antigo (8 caracteres de um UUID) sobrou no código', () => {
    const raiz = join(__dirname, '../../../..')
    const fracos = [...arquivosDe(join(raiz, 'apps/server/src')), ...arquivosDe(join(raiz, 'packages/database/src'))]
      .filter(arquivo => /substring\(0, ?8\)/.test(readFileSync(arquivo, 'utf8')))
    assert.deepEqual(fracos, [])
  })

  it('5. conectar funciona com a chave antiga e com a nova', async () => {
    for (const chave of ['START-1A2B3C4D', gerarChaveDeAtivacao()]) {
      reiniciarBanco()
      cadastrar(chave)
      const r = await new DispositivoService(email, {} as any).conectar({ chave, hwid: 'PC-1' }) as any
      assert.equal(r.licencaId, LICENCA)
    }
  })
})
