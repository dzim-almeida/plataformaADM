// ============================================================================
// Apoio dos testes de rota do fiscal e do backup (licença SPEC-03): a licença SEM banco.
//
// O guard global da licença confere toda rota /v2/erp/*, então o app de teste precisa de uma leitura
// da licença que combine com as licenças do teste. Cada módulo já tem as licenças dele em memória,
// no formato dele: a função abaixo as "traduz" para o formato da licença, para não semear duas vezes.
//
// Mora aqui (e não dentro de um módulo) porque um módulo não pode importar o apoio interno de outro.
// ============================================================================
import type { LeituraDaLicenca, StatusDaLicenca } from '../../src/modulos/licenca'
import { LeituraEmMemoria, umaLicenca } from '../../src/modulos/licenca/testes/em-memoria/leitura-em-memoria'
// O token do relógio da licença: o teste põe nele o mesmo relógio parado dos outros módulos.
export { RELOGIO as RELOGIO_DA_LICENCA } from '../../src/modulos/licenca/tokens'

// O mínimo que os dois módulos sabem dizer de uma licença. Os campos com "?" só existem num deles.
type LicencaDoModulo = { status: string; venceEm?: Date | null; dataVencimento?: Date | null; modulos?: string[] }
// A parte da porta em memória do módulo que interessa aqui.
type LicencasDoModulo = { porId(id: string): Promise<LicencaDoModulo | null>; hwidRevogado(licencaId: string, hwid: string): Promise<boolean> }

// Recebe as licenças do módulo e devolve uma leitura da licença que responde a partir delas.
export function leituraAPartirDe(licencas: LicencasDoModulo): LeituraDaLicenca {
  const leitura = new LeituraEmMemoria() // os métodos que o guard não usa continuam os dela
  leitura.hwidRevogado = (licencaId, hwid) => licencas.hwidRevogado(licencaId, hwid)
  leitura.obterDireitos = async licencaId => {
    const l = await licencas.porId(licencaId)
    if (l === null) return null // não existe no módulo = não existe na licença
    // O fiscal chama o vencimento de "venceEm" e o backup de "dataVencimento": usa o que houver.
    // "as StatusDaLicenca": o backup guarda o status como texto comum; aqui dizemos ao TypeScript que é um dos seis conhecidos.
    return umaLicenca({ licencaId, status: l.status as StatusDaLicenca, venceEm: l.venceEm ?? l.dataVencimento ?? null, modulos: l.modulos ?? [] })
  }
  return leitura
}
