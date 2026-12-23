// ============================================================================
// Contrato da licença: o ADAPTADOR (legado-erp no sistema novo) responde igual às 49 gravações do legado (licença
// SPEC-08 §10). Mesmos cenários e mesmas requisições; só muda quem responde. O app sobe com o guard global da
// licença ligado. Gravação que não bate: corrija o adaptador ou o caso de uso, NUNCA a gravação.
// ============================================================================
import { Writable } from 'node:stream'
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest'
import { compararComGravacao } from '../../../../../../testes/contrato/comparar'
import { abrirBancoDeTeste, executarCenario, lerGravacao } from '../../../../../../testes/contrato/gravar'
import { subirAdaptador } from '../../apoio-adaptador'
import { ArmazenamentoFalso } from '../backup/armazenamento-falso'
import { criarBancoDoContrato } from '../backup/banco-do-contrato'
import { semearCatalogo } from './banco-do-contrato'
import { MOMENTO, montarCenarios } from './cenarios'

const cenarios = montarCenarios()
const linhasDoLog: string[] = [] // o que a API escreveu no log
const log = new Writable({ write(pedaco, _c, fim) { linhasDoLog.push(String(pedaco)); fim() } })

let url: string
let fecharAdaptador: () => Promise<void>
let banco: ReturnType<typeof abrirBancoDeTeste>
let apagarBanco: () => Promise<void>

beforeAll(async () => {
  const criado = await criarBancoDoContrato(inject('urlDoBancoDeTeste')) // um banco só destes cenários
  apagarBanco = criado.apagar
  banco = abrirBancoDeTeste(criado.url)
  await semearCatalogo(banco)
  ;({ url, fechar: fecharAdaptador } = await subirAdaptador({ urlDoBanco: criado.url, bucket: new ArmazenamentoFalso(), log }))
}, 120_000)

afterAll(async () => {
  await fecharAdaptador?.()
  await banco?.fechar()
  await apagarBanco?.()
})

// Roda um cenário e devolve a resposta e as linhas "sem hwid" que ele escreveu no log.
async function rodar(cenario: (typeof cenarios)[number]) {
  linhasDoLog.length = 0
  await cenario.preparar?.(banco)
  const resposta = await executarCenario(url, cenario)
  const semHwid = linhasDoLog.join('').split('\n').filter(l => l.includes('licenca_sem_hwid')).map(l => JSON.parse(l) as Record<string, unknown>)
  return { resposta, semHwid }
}

describe('contrato da licença: o adaptador responde igual ao legado', () => {
  it.each(cenarios.map(c => [c.arquivo, c] as const))('adaptador responde igual à gravação %s', async (_nome, cenario) => {
    const { resposta, semHwid } = await rodar(cenario)
    expect(compararComGravacao(resposta, lerGravacao(__dirname, cenario.arquivo).resposta, MOMENTO)).toEqual([]) // vazio = igual
    await cenario.conferirDepois?.(banco, resposta) // e deixou no banco o mesmo que o legado deixa

    // D-11: conectar e validar sem a máquina deixam UMA linha no log, sem a chave; os outros, nenhuma.
    const { caminho, corpo } = cenario.requisicao
    const dados = corpo as { chave?: string; hwid?: string } | undefined
    const rota = /(conectar|validar)$/.exec(caminho)?.[1]
    if (rota && !caminho.endsWith('desconectar') && dados?.chave && !dados.hwid) {
      expect(semHwid).toMatchObject([{ evento: 'licenca_sem_hwid', semHwid: true, rota, modulo: 'licenca' }])
      expect(linhasDoLog.join('')).not.toContain(dados.chave)
    } else expect(semHwid).toEqual([])
  })

  it('validar sem hwid também deixa a linha, com a licença e a versão do ERP', async () => {
    const v1 = cenarios.find(c => c.arquivo === 'post-erp-validar.V1-ativa')!
    const chave = (v1.requisicao.corpo as { chave: string }).chave
    const { resposta, semHwid } = await rodar({ ...v1, requisicao: { ...v1.requisicao, corpo: { chave }, cabecalhos: { 'x-erp-versao': '2.13.0' } } })
    expect(resposta.status).toBe(201)
    expect(semHwid).toMatchObject([{ rota: 'validar', licencaId: (resposta.corpo as { licencaId: string }).licencaId, versaoErp: '2.13.0' }])
    expect(linhasDoLog.join('')).not.toContain(chave)
  })
})
