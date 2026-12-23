// ============================================================================
// TEMPORÁRIO (licença SPEC-02 §7 decisão 2; apagar na SPEC-15): prova que trocar o SQL antigo do
// fiscal pela leitura da licença não mudou a resposta (caso 8).
//
// O SQL antigo está COPIADO aqui embaixo, como era antes da troca. Para cada licença, comparamos o
// que ele responde com o que o adaptador novo responde.
// ============================================================================
import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest'
import type { BancoDeDados } from '../../../plataforma/banco/banco-de-dados'
import type { LicencaFiscal } from '../dominio/direito-fiscal'
import { LicencasDoFiscalSql } from '../infra/legado/licencas-do-fiscal-sql'
import { abrirBanco, apagarSemeadas, semearLicencaFiscal, type Semeada } from './apoio/licencas-sql'
import { licencaNoBanco } from '../../../../testes/apoio/licenca-no-banco'

let banco: BancoDeDados
let novo: LicencasDoFiscalSql
let semeadas: Semeada[] = []

// Cópia do porId do fiscal de antes da SPEC-02 (a mesma consulta, linha por linha).
async function porIdAntigo(licencaId: string): Promise<LicencaFiscal | null> {
  // 1. A licença.
  const [licenca] = await banco.consultar<{ id: string; status: LicencaFiscal['status']; venceEm: Date | null; clienteId: string; planoId: string }>(
    `SELECT l.id, l.status, (l."dataVencimento" AT TIME ZONE 'UTC') AS "venceEm", l."clienteId", l."planoId"
       FROM public.licencas l
      WHERE l.id = $1`,
    [licencaId],
  )
  if (!licenca) return null
  // 2. Os módulos: só plano + extras (o módulo-base ficava de fora).
  const modulos = await banco.consultar<{ identificador: string }>(
    `SELECT m.identificador
       FROM public.modulos m
      WHERE m.ativo = true
        AND (
          m.id IN (SELECT pm."moduloId" FROM public.plano_modulos pm WHERE pm."planoId" = $1)
          OR m.id IN (
            SELECT e."moduloId" FROM public.licencas_modulos_extras e
             WHERE e."licencaId" = $2 AND (e."dataVencimento" IS NULL OR e."dataVencimento" > (now() AT TIME ZONE 'UTC'))
          )
        )
      ORDER BY m.identificador`,
    [licenca.planoId, licenca.id],
  )
  // 3. A ficha fiscal do cliente.
  const [ficha] = await banco.consultar<{ cnpj: string; ambiente: number; certificadoStatus: string; certificadoVenceEm: Date | null }>(
    `SELECT f.cnpj, f.ambiente, f."certificadoStatus", (f."certificadoVencimento" AT TIME ZONE 'UTC') AS "certificadoVenceEm"
       FROM public.empresas_fiscal_config f
      WHERE f."clienteId" = $1`,
    [licenca.clienteId],
  )
  return { id: licenca.id, status: licenca.status, venceEm: licenca.venceEm, modulos: modulos.map(m => m.identificador), empresa: ficha ?? null }
}

// Semeia uma licença e devolve as duas respostas, a antiga e a nova.
async function comparar(dados: Parameters<typeof semearLicencaFiscal>[1]) {
  const s = await semearLicencaFiscal(banco, dados)
  semeadas.push(s)
  const [antiga, nova] = [await porIdAntigo(s.licencaId), await novo.porId(s.licencaId)]
  // Garante que a comparação não é "null igual a null".
  expect(antiga).not.toBeNull()
  return { antiga: antiga!, nova: nova! }
}

beforeAll(async () => {
  banco = abrirBanco()
  novo = new LicencasDoFiscalSql(banco, (await licencaNoBanco(banco)).leitura)
})
// Apaga depois de CADA teste: o identificador 'NFE' é único no banco, e o módulo-base vale para toda licença.
afterEach(async () => {
  await apagarSemeadas(banco, semeadas)
  semeadas = []
})
afterAll(() => banco.onModuleDestroy())

const NFE = { identificador: 'NFE', exato: true }

describe('8. LicencaFiscal: SQL antigo × módulo licença', () => {
  it.each([
    ['ativa com módulos do plano e extras (vigente, vencido e inativo) e ficha', {
      doPlano: [NFE, { identificador: 'INATIVO', ativo: false }],
      extras: [{ identificador: 'VALE', venceEmUtc: '2099-01-01 00:00:00' }, { identificador: 'VENCEU', venceEmUtc: '2000-01-01 00:00:00' }, { identificador: 'SEM-DATA' }],
      venceEmUtc: '2099-12-14 23:59:59',
      ficha: { ambiente: 1, certificadoStatus: 'ATIVO', certificadoVenceEmUtc: '2027-03-01 00:00:00' },
    }],
    ['suspensa', { status: 'SUSPENSA', doPlano: [NFE], ficha: {} }],
    ['vencida', { status: 'VENCIDA', venceEmUtc: '2026-01-01 03:00:00', doPlano: [NFE], ficha: {} }],
    ['sem ficha fiscal', { doPlano: [NFE], ficha: null }],
  ])('%s → respostas iguais', async (_nome, dados) => {
    const { antiga, nova } = await comparar(dados)
    expect(nova).toEqual(antiga)
  })

  // A ÚNICA diferença aceita (acordo D-07, confirmada pelo dono em 2026-12-23): módulo-base passa a contar.
  // Em produção ela não aparece: o NFE não é módulo-base lá (P-02).
  it.each([
    ['ativo no catálogo', true],
    ['inativo no catálogo (a base não olha "ativo", como no token do legado)', false],
  ])('NFE como módulo-base, %s → só a lista de módulos muda: agora tem o NFE', async (_nome, ativo) => {
    const { antiga, nova } = await comparar({ base: [{ ...NFE, ativo }], ficha: {} })
    expect(antiga.modulos).toEqual([]) //        antes: o fiscal recusava com MODULO_FISCAL_NAO_CONTRATADO
    expect(nova.modulos).toEqual(['NFE']) //     agora: igual ao que o token da licença já diz
    expect({ ...nova, modulos: [] }).toEqual(antiga) // o resto é idêntico
  })
})
