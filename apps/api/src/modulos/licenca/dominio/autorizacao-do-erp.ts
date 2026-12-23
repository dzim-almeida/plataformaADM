// ============================================================================
// "Esta chamada do ERP pode passar?" (licença SPEC-03 §6.1; acordo D-08).
//
// Regra PURA: recebe os FATOS já lidos do banco, o que a rota EXIGE e a hora de agora, e
// devolve o código da recusa (ou null, que quer dizer "pode passar"). Sem Nest, sem banco e
// sem HTTP: por isso dá para testar cada caso em milissegundos.
// É o único lugar do /v2 que decide isso; fiscal e backup não repetem esta conta.
// ============================================================================
import { carenciaVigente } from './carencia' // a única conta de carência do módulo (SPEC-05)
import type { DireitosDaLicenca, StatusDaLicenca } from './direitos-da-licenca'
import { dataPassou } from './vencimento' //    e a única conta de vencimento

// O que a rota pediu nos carimbos dela (http/carimbos.ts).
export interface ExigenciasDaRota {
  modulo: string | null //     módulo que a rota exige (ex.: 'NFE'); null = nenhum
  permiteCarencia: boolean //  true = aceita licença vencida enquanto a carência valer
  semSituacao: boolean //      true = confere só a máquina e se a licença existe (P-09)
}

// O que foi lido do banco sobre quem está chamando.
export interface FatosDaLicenca {
  direitos: DireitosDaLicenca | null // null = a licença do token não existe
  hwidRevogado: boolean //              true = a máquina do token foi trocada por outra
}

// Todos os códigos de recusa possíveis. O trecho com ${...} junta "LICENCA_" com cada status que não é ATIVA
// (LICENCA_SUSPENSA, LICENCA_VENCIDA...): um código escrito errado nem compila.
export type MotivoDeRecusa =
  | 'LICENCA_HWID_REVOGADO'
  | 'LICENCA_NAO_ENCONTRADA'
  | 'MODULO_FISCAL_NAO_CONTRATADO'
  | `LICENCA_${Exclude<StatusDaLicenca, 'ATIVA'>}`

// A ordem das conferências faz parte da regra: o ERP recebe o PRIMEIRO problema achado.
export function motivoDeRecusaDoErp(fatos: FatosDaLicenca, exigencias: ExigenciasDaRota, agora: Date): MotivoDeRecusa | null {
  // 1. Máquina revogada vem antes de tudo (D6), até de "licença não existe".
  if (fatos.hwidRevogado) return 'LICENCA_HWID_REVOGADO'

  // 2. A licença do token existe? (D1)
  const d = fatos.direitos // nome curto, porque aparece em quase todas as linhas abaixo
  if (d === null) return 'LICENCA_NAO_ENCONTRADA'

  // 3. Rota que precisa responder mesmo com a licença recusada (ex.: o status do backup, que explica o motivo): para aqui.
  if (exigencias.semSituacao) return null

  // 4. A carência só ajuda se a rota permite E se a data dela ainda não passou.
  const carenciaVale = exigencias.permiteCarencia && carenciaVigente(d.carenciaAte, agora)

  // 5. Status: só ATIVA passa (D5). A exceção é a VENCIDA dentro da carência.
  if (d.status !== 'ATIVA' && !(d.status === 'VENCIDA' && carenciaVale)) return `LICENCA_${d.status}`

  // 6. Vencimento: ainda ATIVA no banco, mas com a data no passado (a rotina noturna ainda não marcou).
  if (dataPassou(d.venceEm, agora) && !carenciaVale) return 'LICENCA_VENCIDA'

  // 7. Módulo exigido pela rota (D3). A carência perdoa o vencimento, não a falta do módulo.
  if (exigencias.modulo !== null && !d.modulos.includes(exigencias.modulo)) return 'MODULO_FISCAL_NAO_CONTRATADO'

  return null // passou por todas as conferências
}
