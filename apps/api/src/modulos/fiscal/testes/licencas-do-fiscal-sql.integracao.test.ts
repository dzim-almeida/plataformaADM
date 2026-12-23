// Testes do adaptador que lê a licença e a ficha fiscal nas tabelas do legado (fiscal FIS-09 §10, casos 14 a 17).
// Roda contra um PostgreSQL DESCARTÁVEL (projeto "integracao" do Vitest).
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { randomUUID } from 'node:crypto'
import type { BancoDeDados } from '../../../plataforma/banco/banco-de-dados'
import { LicencasDoFiscalSql } from '../infra/legado/licencas-do-fiscal-sql'
// Só o tipo da leitura do módulo licenca, pela porta da frente (o SQL dela é testado no próprio módulo).
import type { LeituraDaLicenca } from '../../licenca'
import { abrirBanco, apagarSemeadas, semearLicencaFiscal, type Semeada } from './apoio/licencas-sql'
// A leitura de verdade da licença, ligada ao banco descartável (licença SPEC-02).
import { licencaNoBanco } from '../../../../testes/apoio/licenca-no-banco'

let banco: BancoDeDados
let licencas: LicencasDoFiscalSql //           com a leitura de verdade da licença
let licencasComLeituraFalsa: LicencasDoFiscalSql // só para conferir o repasse da pergunta (caso 15)
const semeadas: Semeada[] = []
// Leitura da licença falsa: anota cada pergunta e responde true só para o par (licença "LIC-A", máquina "VELHO").
const perguntas: [string, string][] = []
const leituraFalsa = {
  // Guarda a pergunta recebida e responde.
  hwidRevogado: async (licencaId, hwid) => { perguntas.push([licencaId, hwid]); return licencaId === 'LIC-A' && hwid === 'VELHO' },
} as Partial<LeituraDaLicenca> as LeituraDaLicenca // só o método que o caso 15 usa

// Os módulos liberados, só os que ESTA semeadura criou e sem o sufixo único do identificador. O filtro é preciso
// porque o módulo-base vale para toda licença: o de um teste apareceria na licença do outro.
function nomesDosModulos(modulos: string[], s: Semeada): string[] {
  return modulos
    .filter(m => m === 'NFE' || s.moduloIds.some(id => m.endsWith(id))) //  o 'NFE' é gravado sem sufixo (ver o apoio)
    .map(m => m.replace(/-[0-9a-f-]{36}$/, '')) //                          tira o "-<uuid>" do fim
    .sort()
}

// Semeia e guarda para apagar no fim.
async function semear(dados: Parameters<typeof semearLicencaFiscal>[1] = {}) {
  const s = await semearLicencaFiscal(banco, dados)
  semeadas.push(s)
  return s
}

beforeAll(async () => {
  banco = abrirBanco()
  licencas = new LicencasDoFiscalSql(banco, (await licencaNoBanco(banco)).leitura) // o banco descartável + a leitura da licença nele
  licencasComLeituraFalsa = new LicencasDoFiscalSql(banco, leituraFalsa)
})
afterAll(async () => {
  await apagarSemeadas(banco, semeadas)
  await banco.onModuleDestroy()
})

describe('LicencasDoFiscalSql', () => {
  it('porId de licença inexistente → null', async () => {
    expect(await licencas.porId(randomUUID())).toBeNull()
  })

  // Até a licença SPEC-02 o módulo-base não contava aqui. A regra agora é a da licença, a mesma do token
  // (acordo D-07 da licença, confirmada pelo dono em 2026-12-23).
  it('14. módulos = base + plano + extras vigentes; extra vencido e módulo inativo não contam', async () => {
    const s = await semear({
      doPlano: [{ identificador: 'NFE', exato: true }, { identificador: 'BACKUP', ativo: false }], //  o inativo do plano não conta
      extras: [
        { identificador: 'FINANCEIRO' }, //                                              sem data: acompanha a licença
        { identificador: 'ESTOQUE', venceEmUtc: '2099-01-01 00:00:00' }, //              vigente
        { identificador: 'VENCIDO', venceEmUtc: '2000-01-01 00:00:00' }, //              vencido: não conta
        { identificador: 'EXTRA-INATIVO', ativo: false }, //                             inativo: não conta
      ],
      base: [{ identificador: 'BASE' }], //                                              vale para toda licença
    })
    const licenca = await licencas.porId(s.licencaId)
    expect(nomesDosModulos(licenca!.modulos, s)).toEqual(['BASE', 'ESTOQUE', 'FINANCEIRO', 'NFE'])
    expect(licenca!.modulos).toContain('NFE') // o identificador que a regra do domínio procura, sem sufixo
  })

  // Fase 5 da refatoração: o SQL do hwidRevogado mudou para o módulo licenca (testado em licenca/testes/licencas-sql.integracao.test.ts).
  // Aqui conferimos que o fiscal repassa a pergunta intacta e devolve a resposta sem mexer.
  it('15. hwidRevogado repassa ao módulo licenca (verdadeiro só para o par licença + hwid)', async () => {
    perguntas.length = 0 // esvazia o caderno de perguntas
    expect(await licencasComLeituraFalsa.hwidRevogado('LIC-A', 'VELHO')).toBe(true) //  o par revogado
    expect(await licencasComLeituraFalsa.hwidRevogado('LIC-A', 'NOVO')).toBe(false) //  outro hwid da mesma licença
    expect(await licencasComLeituraFalsa.hwidRevogado('LIC-B', 'VELHO')).toBe(false) // o mesmo hwid, em outra licença
    // A licença e a máquina chegaram ao módulo licenca exatamente como pedidas, na ordem certa.
    expect(perguntas).toEqual([['LIC-A', 'VELHO'], ['LIC-A', 'NOVO'], ['LIC-B', 'VELHO']])
  })

  it('16. a ficha vem pelo clienteId da licença; cliente sem ficha → empresa null', async () => {
    const com = await semear({ ficha: { ambiente: 2, certificadoStatus: 'ATIVO' } })
    const sem = await semear()
    const comFicha = await licencas.porId(com.licencaId)
    expect(comFicha).toMatchObject({ id: com.licencaId, status: 'ATIVA', empresa: { cnpj: com.cnpj, ambiente: 2, certificadoStatus: 'ATIVO', certificadoVenceEm: null } })
    expect((await licencas.porId(sem.licencaId))!.empresa).toBeNull()
  })

  it('16b. o status da licença vem como está no banco', async () => {
    const s = await semear({ status: 'SUSPENSA' })
    expect((await licencas.porId(s.licencaId))!.status).toBe('SUSPENSA')
  })

  it('17. datas "timestamp" sem fuso são lidas como UTC (vencimentos perto da meia-noite)', async () => {
    const s = await semear({
      venceEmUtc: '2026-12-14 23:59:59',
      ficha: { certificadoVenceEmUtc: '2027-03-01 00:00:00' },
    })
    const licenca = (await licencas.porId(s.licencaId))!
    expect(licenca.venceEm!.toISOString()).toBe('2026-12-14T23:59:59.000Z')
    expect(licenca.empresa!.certificadoVenceEm!.toISOString()).toBe('2027-03-01T00:00:00.000Z')
  })

  it('17b. o vencimento do extra também vale em UTC: um extra que venceu 1 minuto atrás (UTC) não conta', async () => {
    const umMinutoAtras = new Date(Date.now() - 60_000).toISOString().replace('T', ' ').replace('Z', '') // UTC, no formato do timestamp
    const s = await semear({ extras: [{ identificador: 'RECEM-VENCIDO', venceEmUtc: umMinutoAtras }, { identificador: 'AINDA-VALE', venceEmUtc: new Date(Date.now() + 3_600_000).toISOString().replace('T', ' ').replace('Z', '') }] })
    expect(nomesDosModulos((await licencas.porId(s.licencaId))!.modulos, s)).toEqual(['AINDA-VALE'])
  })
})
