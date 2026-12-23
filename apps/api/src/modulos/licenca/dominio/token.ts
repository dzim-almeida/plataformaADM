// ============================================================================
// O que vai dentro do token da licença e por quanto tempo ele vale (licença SPEC-05 §6.5).
//
// Cópia de "assinarToken" do legado (dispositivo.service.ts), SEM a assinatura: aqui só há contas. Quem
// assina com a chave RSA é a infra (SPEC-07). O ERP instalado nas lojas lê estes nomes: não renomeie nada.
// ============================================================================
import { carenciaVigente } from './carencia'
import { DIAS_MAXIMOS_DO_TOKEN, HORAS_ATE_REVALIDAR, SEGUNDOS_MINIMOS_DO_TOKEN } from './constantes'
import type { DireitosDaLicenca } from './direitos-da-licenca'

const MINUTO_EM_MS = 60_000
const HORA_EM_MS = 60 * MINUTO_EM_MS
const DIA_EM_MS = 24 * HORA_EM_MS

// O resultado das contas. Tudo, menos "segundos", também vai no CORPO da resposta ao ERP.
export interface ValidadeDoToken {
  segundos: number //                      por quantos segundos o token vale
  ultimaSincronizacao: Date //             agora
  gracePeriodDias: number //               quantos dias o ERP aguenta sem internet
  proximaValidacaoEm: Date //              quando o ERP deve pedir outro token
  emCarencia: boolean
  dataLimiteCarencia: Date | null //       só preenchida enquanto a carência vale
  diasRestantesCarencia: number | null
  diasRestantes: number | null //          até o vencimento; null = sem data; 0 = já venceu
}

// Quantos dias faltam, arredondando para CIMA (falta 1 hora → 1 dia) e nunca negativo.
const diasAte = (data: Date, agora: Date) => Math.max(0, Math.ceil((data.getTime() - agora.getTime()) / DIA_EM_MS))

export function calcularValidade({ venceEm, carenciaAte }: Pick<DireitosDaLicenca, 'venceEm' | 'carenciaAte'>, agora: Date): ValidadeDoToken {
  // A data limite da carência, se ela vale agora; senão, null.
  const fimDaCarencia = carenciaVigente(carenciaAte, agora) ? carenciaAte : null
  // "Horizonte" = até quando este token pode valer. Na carência, manda a data dela (o vencimento já passou);
  // se mandasse o vencimento, o token cairia no mínimo de 60 segundos e o ERP pediria outro sem parar.
  const horizonte = fimDaCarencia ?? venceEm

  // Validade: o que faltar até o horizonte, mas no máximo 7 dias e no mínimo 60 segundos.
  let segundos = DIAS_MAXIMOS_DO_TOKEN * 86_400
  if (horizonte !== null) {
    const restantes = Math.floor((horizonte.getTime() - agora.getTime()) / 1000) // corta a fração de segundo
    segundos = Math.min(segundos, Math.max(SEGUNDOS_MINIMOS_DO_TOKEN, restantes))
  }

  // Próxima validação: em 24 horas, ou 1 hora antes do horizonte (o que vier primeiro).
  let proxima = agora.getTime() + HORAS_ATE_REVALIDAR * HORA_EM_MS
  if (horizonte !== null) proxima = Math.min(proxima, horizonte.getTime() - HORA_EM_MS)
  // Se essa hora já passou (ou é agora), daqui a 1 minuto.
  if (proxima <= agora.getTime()) proxima = agora.getTime() + MINUTO_EM_MS

  return {
    segundos,
    ultimaSincronizacao: agora,
    gracePeriodDias: DIAS_MAXIMOS_DO_TOKEN,
    proximaValidacaoEm: new Date(proxima),
    emCarencia: fimDaCarencia !== null,
    dataLimiteCarencia: fimDaCarencia,
    diasRestantesCarencia: fimDaCarencia === null ? null : diasAte(fimDaCarencia, agora),
    // Fica FORA do token de propósito: ele vive até 7 dias, e um "faltam 30" congelado nele ficaria errado.
    diasRestantes: venceEm === null ? null : diasAte(venceEm, agora),
  }
}

// O conteúdo do token ("claims"). As datas vão como texto ISO, que é o que o JSON guarda.
export interface ClaimsDaLicenca {
  licencaId: string
  hwid: string | null
  plano: string | null
  limite: number
  dataVencimento?: string // a claim nem existe quando a licença não tem vencimento, como no legado
  ultimaSincronizacao: string
  gracePeriodDias: number
  proximaValidacaoEm: string
  emCarencia: boolean
  dataLimiteCarencia: string | null
  modulos: string[]
}

// Do que as claims precisam saber sobre a licença (o nome do plano não faz parte dos direitos: vem à parte).
export type LicencaDoToken = Pick<DireitosDaLicenca, 'licencaId' | 'limiteDeSessoes' | 'venceEm' | 'modulos'> & { plano: string | null }

export function montarClaims(licenca: LicencaDoToken, hwid: string | null, validade: ValidadeDoToken): ClaimsDaLicenca {
  return {
    licencaId: licenca.licencaId,
    hwid,
    plano: licenca.plano,
    limite: licenca.limiteDeSessoes,
    // O vencimento REAL, mesmo em carência: o ERP não pode confundir "tolerado até" com "pago até".
    // O "..." só acrescenta o campo quando há data.
    ...(licenca.venceEm === null ? {} : { dataVencimento: licenca.venceEm.toISOString() }),
    ultimaSincronizacao: validade.ultimaSincronizacao.toISOString(),
    gracePeriodDias: validade.gracePeriodDias,
    proximaValidacaoEm: validade.proximaValidacaoEm.toISOString(),
    // Tudo que LIBERA acesso (carência e módulos) vai dentro do token assinado: ninguém consegue forjar no caminho.
    emCarencia: validade.emCarencia,
    dataLimiteCarencia: validade.dataLimiteCarencia?.toISOString() ?? null,
    modulos: licenca.modulos,
  }
}
