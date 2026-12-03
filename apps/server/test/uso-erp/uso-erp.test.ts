/**
 * Uso do ERP: a contagem de quem chama cada rota do ERP e com qual versão
 * (pré-requisito 1 do plano de refatoração).
 *
 * O middleware é testado com uma requisição e uma resposta falsas: a resposta
 * é um EventEmitter, e o teste dispara o 'finish' na mão, como o Node faria ao
 * terminar de enviar.
 */
import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import {
  UsoErpService, normalizarVersao, MAX_ENTRADAS,
  VERSAO_AUSENTE, VERSAO_INVALIDA, VERSAO_OUTRAS, ROTA_INEXISTENTE,
} from '../../src/core/uso-erp/uso-erp.service'
import { UsoErpMiddleware, ehCaminhoDoErp, licencaDaRequisicao } from '../../src/core/uso-erp/uso-erp.middleware'

// Dois UUIDs quaisquer, para fazer papel de licença.
const LICENCA_A = '11111111-1111-4111-8111-111111111111'
const LICENCA_B = '22222222-2222-4222-8222-222222222222'

// Relógio fixo: o teste não pode depender da hora em que roda.
const AGORA = new Date('2026-12-03T12:00:00.000Z')

describe('normalizarVersao — o que entra na contagem a partir do cabeçalho', () => {
  it('sem cabeçalho ou vazio: "ausente"', () => {
    assert.equal(normalizarVersao(undefined), VERSAO_AUSENTE)
    assert.equal(normalizarVersao('   '), VERSAO_AUSENTE)
  })

  it('versão normal passa como veio, sem os espaços das pontas', () => {
    assert.equal(normalizarVersao('1.4.2'), '1.4.2')
    assert.equal(normalizarVersao(' 2026.12.1 '), '2026.12.1')
    assert.equal(normalizarVersao('1.5.0-beta+3'), '1.5.0-beta+3')
  })

  it('cabeçalho repetido: vale o primeiro', () => {
    assert.equal(normalizarVersao(['1.4.2', '9.9.9']), '1.4.2')
  })

  it('lixo, texto longo ou com quebra de linha: "invalida", e o texto não é guardado', () => {
    assert.equal(normalizarVersao('1.4.2\n{"evento":"falso"}'), VERSAO_INVALIDA)
    assert.equal(normalizarVersao('versão 1'), VERSAO_INVALIDA)
    assert.equal(normalizarVersao('1'.repeat(33)), VERSAO_INVALIDA)
  })
})

describe('ehCaminhoDoErp — quais caminhos são portas do ERP', () => {
  it('/erp e /licenca, com ou sem subcaminho', () => {
    assert.equal(ehCaminhoDoErp('/erp/backup/status'), true)
    assert.equal(ehCaminhoDoErp('/licenca/heartbeat'), true)
    assert.equal(ehCaminhoDoErp('/licenca'), true)
  })

  it('outros caminhos e prefixos parecidos ficam de fora', () => {
    assert.equal(ehCaminhoDoErp('/clientes'), false)
    assert.equal(ehCaminhoDoErp('/erpx'), false)
    assert.equal(ehCaminhoDoErp('/financeiro/webhook'), false)
  })
})

describe('licencaDaRequisicao — de onde sai o licencaId', () => {
  it('do token conferido pelo guard (req.erp), mesmo se a chamada foi recusada', () => {
    const req = { erp: { licencaId: LICENCA_A }, body: { licencaId: LICENCA_B } } as any
    assert.equal(licencaDaRequisicao(req, 403), LICENCA_A)
  })

  it('do corpo, só quando a API aceitou a chamada', () => {
    const req = { body: { licencaId: LICENCA_B } } as any
    assert.equal(licencaDaRequisicao(req, 201), LICENCA_B)
    assert.equal(licencaDaRequisicao(req, 404), undefined)
  })

  it('texto que não é UUID não vira licença', () => {
    assert.equal(licencaDaRequisicao({ body: { licencaId: 'qualquer-coisa' } } as any, 200), undefined)
    assert.equal(licencaDaRequisicao({ body: undefined } as any, 200), undefined)
  })
})

describe('UsoErpService — contagem e retrato', () => {
  let uso: UsoErpService
  beforeEach(() => { uso = new UsoErpService() })

  it('soma por rota + versão e separa o resultado em 2xx/4xx/5xx', () => {
    uso.registrar({ metodo: 'POST', rota: '/licenca/heartbeat', versao: '1.4.2', status: 201 }, AGORA)
    uso.registrar({ metodo: 'POST', rota: '/licenca/heartbeat', versao: '1.4.2', status: 201 }, AGORA)
    uso.registrar({ metodo: 'POST', rota: '/licenca/heartbeat', versao: '1.4.2', status: 403 }, AGORA)
    uso.registrar({ metodo: 'POST', rota: '/licenca/heartbeat', versao: VERSAO_AUSENTE, status: 500 }, AGORA)

    const { rotas, porVersao } = uso.retrato(AGORA)
    assert.equal(rotas.length, 2)

    const nova = rotas.find(r => r.versao === '1.4.2')!
    assert.equal(nova.chamadas, 3)
    assert.deepEqual(nova.respostas, { '2xx': 2, '4xx': 1 })
    assert.equal(nova.ultimaEm, AGORA.toISOString())

    assert.deepEqual(porVersao['1.4.2'], { chamadas: 3, licencas: 0 })
    assert.deepEqual(porVersao[VERSAO_AUSENTE], { chamadas: 1, licencas: 0 })
  })

  it('guarda por licença cada versão usada (uma loja pode ter máquinas em versões diferentes)', () => {
    uso.registrar({ metodo: 'POST', rota: '/licenca/heartbeat', versao: '1.4.2', status: 201, licencaId: LICENCA_A }, AGORA)
    uso.registrar({ metodo: 'GET', rota: '/erp/backup/status', versao: '1.5.0', status: 200, licencaId: LICENCA_A }, AGORA)
    uso.registrar({ metodo: 'POST', rota: '/licenca/heartbeat', versao: '1.4.2', status: 201, licencaId: LICENCA_B }, AGORA)

    const { licencas, porVersao } = uso.retrato(AGORA)
    assert.deepEqual(licencas, [
      { licencaId: LICENCA_A, versoes: { '1.4.2': AGORA.toISOString(), '1.5.0': AGORA.toISOString() } },
      { licencaId: LICENCA_B, versoes: { '1.4.2': AGORA.toISOString() } },
    ])
    assert.equal(porVersao['1.4.2'].licencas, 2)
    assert.equal(porVersao['1.5.0'].licencas, 1)
  })

  it('teto de entradas: combinação nova depois do teto vira "outras", e as antigas continuam somando', () => {
    for (let i = 0; i < MAX_ENTRADAS; i++) {
      uso.registrar({ metodo: 'GET', rota: '/erp/x', versao: `v${i}`, status: 200 }, AGORA)
    }
    uso.registrar({ metodo: 'GET', rota: '/erp/x', versao: 'v-nova', status: 200 }, AGORA)
    uso.registrar({ metodo: 'GET', rota: '/erp/x', versao: 'v0', status: 200 }, AGORA)

    const { rotas } = uso.retrato(AGORA)
    // As MAX_ENTRADAS originais + a entrada "outras".
    assert.equal(rotas.length, MAX_ENTRADAS + 1)
    assert.equal(rotas.find(r => r.versao === VERSAO_OUTRAS)!.chamadas, 1)
    assert.equal(rotas.find(r => r.versao === 'v0')!.chamadas, 2)
  })

  it('o retrato é uma cópia: mexer nele não muda a contagem', () => {
    uso.registrar({ metodo: 'GET', rota: '/erp/x', versao: '1', status: 200 }, AGORA)
    uso.retrato(AGORA).rotas[0].respostas['2xx'] = 999
    assert.equal(uso.retrato(AGORA).rotas[0].respostas['2xx'], 1)
  })
})

describe('UsoErpMiddleware — o que é contado quando a resposta termina', () => {
  let uso: UsoErpService
  let middleware: UsoErpMiddleware
  beforeEach(() => {
    uso = new UsoErpService()
    middleware = new UsoErpMiddleware(uso)
  })

  /// Simula uma requisição passando pelo middleware e terminando com `status`.
  /// `depois` roda antes do 'finish': é onde os guards preencheriam req.user/req.erp.
  function passar(req: Record<string, any>, status: number, depois?: (req: any) => void) {
    const reqCompleto = { method: 'POST', headers: {}, ...req }
    const res = Object.assign(new EventEmitter(), { statusCode: status })
    let seguiu = false
    middleware.use(reqCompleto as any, res as any, () => { seguiu = true })
    depois?.(reqCompleto)
    res.emit('finish')
    return seguiu
  }

  it('chamada do ERP: conta com o padrão da rota, a versão e a licença do corpo', () => {
    const seguiu = passar({
      originalUrl: '/licenca/heartbeat?x=1',
      route:       { path: '/licenca/heartbeat' },
      headers:     { 'x-erp-versao': '1.4.2' },
      body:        { licencaId: LICENCA_A, chave: 'NUNCA-LIDA' },
    }, 201)

    assert.equal(seguiu, true)
    const { rotas, licencas } = uso.retrato(AGORA)
    assert.deepEqual(rotas.map(r => [r.metodo, r.rota, r.versao, r.chamadas]), [['POST', '/licenca/heartbeat', '1.4.2', 1]])
    assert.equal(licencas[0].licencaId, LICENCA_A)
    // A chave de ativação não aparece em lugar nenhum do retrato.
    assert.ok(!JSON.stringify(uso.retrato(AGORA)).includes('NUNCA-LIDA'))
  })

  it('recusa do guard (403) também conta, com a licença do token', () => {
    passar(
      { originalUrl: '/erp/backup/status', route: { path: '/erp/backup/status' }, method: 'GET' },
      403,
      req => { req.erp = { licencaId: LICENCA_B } },
    )
    const [rota] = uso.retrato(AGORA).rotas
    assert.deepEqual(rota.respostas, { '4xx': 1 })
    assert.equal(rota.versao, VERSAO_AUSENTE)
    assert.equal(uso.retrato(AGORA).licencas[0].licencaId, LICENCA_B)
  })

  it('chamada do painel em /licenca (req.user de admin) não conta', () => {
    passar(
      { originalUrl: '/licenca/abc/bloquear', route: { path: '/licenca/:id/bloquear' }, method: 'PATCH' },
      200,
      req => { req.user = { role: 'ADMIN' } },
    )
    assert.equal(uso.retrato(AGORA).rotas.length, 0)
  })

  it('caminho inexistente em /erp: uma entrada só, "(rota inexistente)"', () => {
    passar({ originalUrl: '/erp/nao-existe' }, 404)
    passar({ originalUrl: '/erp/outra-coisa' }, 404)
    const { rotas } = uso.retrato(AGORA)
    assert.equal(rotas.length, 1)
    assert.equal(rotas[0].rota, ROTA_INEXISTENTE)
    assert.equal(rotas[0].chamadas, 2)
  })

  it('rota fora do ERP: segue adiante e não conta', () => {
    const seguiu = passar({ originalUrl: '/clientes', route: { path: '/clientes' } }, 200)
    assert.equal(seguiu, true)
    assert.equal(uso.retrato(AGORA).rotas.length, 0)
  })

  it('um erro dentro da contagem não derruba nada', () => {
    uso.registrar = () => { throw new Error('quebrou') }
    assert.doesNotThrow(() => passar({ originalUrl: '/erp/x', route: { path: '/erp/x' } }, 200))
  })
})
