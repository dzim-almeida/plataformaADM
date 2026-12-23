// ============================================================================
// "A licença está vencida?" (licença SPEC-05 §6.2).
// Dois jeitos de estar vencida: o banco já diz VENCIDA, ou a data passou e a rotina da madrugada ainda
// não marcou. A carência NÃO entra nesta conta: estar vencida e poder usar são perguntas diferentes.
// ============================================================================
import type { DireitosDaLicenca } from './direitos-da-licenca'

// "Pick" = só estes dois campos dos direitos: é tudo de que a conta precisa.
export function vencida(licenca: Pick<DireitosDaLicenca, 'status' | 'venceEm'>, agora: Date): boolean {
  return licenca.status === 'VENCIDA' || dataPassou(licenca.venceEm, agora)
}

// Só a data, sem olhar o status. "<" (e não "<=") faz o instante exato do vencimento ainda valer.
export function dataPassou(venceEm: Date | null, agora: Date): boolean {
  return venceEm !== null && venceEm < agora // sem data = nunca vence
}
