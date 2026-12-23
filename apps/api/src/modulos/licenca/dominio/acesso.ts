// ============================================================================
// "Este computador pode CONECTAR, VALIDAR ou BATER HEARTBEAT?" (licença SPEC-05 §6.1; F7).
//
// Cópia fiel das regras do legado (dispositivo.service.ts: conectar, validar e heartbeat). As três são
// parecidas, mas a ORDEM das conferências muda de uma para a outra, e a ordem decide qual recusa a loja vê.
//
// Não confundir com autorizacao-do-erp.ts: lá se decide se um token já emitido pode usar uma ROTA do /v2.
//
// Nada aqui lança erro: cada função devolve uma DECISÃO, e o caso de uso resolve o que fazer com ela
// (o conectar vira erro; o validar vira "valida: false").
// ============================================================================
import { carenciaVigente } from './carencia'
import type { DireitosDaLicenca, StatusDaLicenca } from './direitos-da-licenca'
import { dataPassou, vencida } from './vencimento'

// O que foi lido do banco sobre a licença e a máquina que está chamando.
export interface FatosDoAcesso {
  direitos: DireitosDaLicenca
  hwidRevogado: boolean // true = é o servidor antigo de uma licença que foi para outro computador
}

// Por que foi recusado. É uma lista FECHADA: um motivo novo obriga a escrever a mensagem dele em erros.ts.
// O `STATUS_${...}` junta "STATUS_" com cada status que não é ATIVA (STATUS_SUSPENSA, STATUS_BLOQUEADA...).
export type Motivo = 'TRANSFERIDA' | 'VENCIDA' | `STATUS_${Exclude<StatusDaLicenca, 'ATIVA'>}`

// As respostas possíveis de cada decisão. O campo "tipo" diz qual é, e o TypeScript sabe quais campos vêm junto.
// "marcarComoVencida" = a data passou e o banco ainda diz ATIVA: quem chamou deve gravar VENCIDA.
export type DecisaoDeConexao =
  | { tipo: 'LIBERA'; emCarencia: boolean }
  | { tipo: 'RECUSA'; motivo: Motivo; marcarComoVencida: boolean }
export type DecisaoDeValidacao =
  // "ativarAgora" = primeira ativação: a licença estava AGUARDANDO e passa a ATIVA.
  | { tipo: 'LIBERA'; emCarencia: boolean; marcarComoVencida: boolean; ativarAgora: boolean }
  // A recusa por vencimento leva a licença e se é teste: o ERP precisa dos dois para abrir a tela de renovação.
  | { tipo: 'RECUSA'; motivo: 'VENCIDA'; marcarComoVencida: boolean; licencaId: string; isTrial: boolean }
  | { tipo: 'RECUSA'; motivo: Exclude<Motivo, 'VENCIDA'>; marcarComoVencida: false }
export type DecisaoDeHeartbeat = { tipo: 'LIBERA' } | { tipo: 'RECUSA'; motivo: Motivo }

// O status deixa a máquina trabalhar? Só ATIVA, ou VENCIDA dentro da carência.
const statusPermite = (status: StatusDaLicenca, emCarencia: boolean) => status === 'ATIVA' || (status === 'VENCIDA' && emCarencia)
// O motivo de um status que não é ATIVA. (O "as" é seguro: só é chamada depois de conferir que não é ATIVA.)
const motivoDoStatus = (status: StatusDaLicenca) => `STATUS_${status}` as Exclude<Motivo, 'VENCIDA' | 'TRANSFERIDA'>

// ── Conectar ─────────────────────────────────────────────────────────────────
export function decidirConexao({ direitos: d, hwidRevogado }: FatosDoAcesso, agora: Date): DecisaoDeConexao {
  // 1. Servidor antigo: para ele a resposta certa é "foi para outro computador", e não "renove".
  if (hwidRevogado) return { tipo: 'RECUSA', motivo: 'TRANSFERIDA', marcarComoVencida: false }

  const emCarencia = carenciaVigente(d.carenciaAte, agora)
  // 2. Já marcada como VENCIDA e sem carência: "renove" (não precisa marcar de novo).
  if (d.status === 'VENCIDA' && !emCarencia) return { tipo: 'RECUSA', motivo: 'VENCIDA', marcarComoVencida: false }
  // 3. Suspensa, revogada, bloqueada ou ainda não ativada.
  if (!statusPermite(d.status, emCarencia)) return { tipo: 'RECUSA', motivo: motivoDoStatus(d.status), marcarComoVencida: false }
  // 4. O banco diz ATIVA, mas a data passou: recusa e pede para marcar VENCIDA.
  if (dataPassou(d.venceEm, agora) && !emCarencia) return { tipo: 'RECUSA', motivo: 'VENCIDA', marcarComoVencida: true }
  // 5. Tudo certo.
  return { tipo: 'LIBERA', emCarencia }
}

// ── Validar ──────────────────────────────────────────────────────────────────
export function decidirValidacao({ direitos: d, hwidRevogado }: FatosDoAcesso, agora: Date): DecisaoDeValidacao {
  // 1. Servidor antigo.
  if (hwidRevogado) return { tipo: 'RECUSA', motivo: 'TRANSFERIDA', marcarComoVencida: false }
  // 2. Recusas imediatas, sem olhar data nem carência. (AGUARDANDO não está aqui: validar é o que ativa.)
  if (d.status === 'BLOQUEADA' || d.status === 'SUSPENSA' || d.status === 'REVOGADA')
    return { tipo: 'RECUSA', motivo: motivoDoStatus(d.status), marcarComoVencida: false }

  // 3. Vencida: marca no banco se ainda não estava marcada (mesmo em carência, como o legado).
  const emCarencia = carenciaVigente(d.carenciaAte, agora)
  const estaVencida = vencida(d, agora)
  const marcarComoVencida = estaVencida && d.status !== 'VENCIDA'
  if (estaVencida && !emCarencia) return { tipo: 'RECUSA', motivo: 'VENCIDA', marcarComoVencida, licencaId: d.licencaId, isTrial: d.isTrial }

  // 4 e 5. Libera; se estava AGUARDANDO, é a primeira ativação.
  return { tipo: 'LIBERA', emCarencia, marcarComoVencida, ativarAgora: d.status === 'AGUARDANDO' }
}

// ── Heartbeat ────────────────────────────────────────────────────────────────
// Só olha o status, nunca a data: uma loja que venceu hoje não cai no meio do expediente; ela é marcada
// VENCIDA pela rotina da madrugada (ou pelo próximo validar) e só então o heartbeat a recusa.
export function decidirHeartbeat({ direitos: d, hwidRevogado }: FatosDoAcesso, agora: Date): DecisaoDeHeartbeat {
  // 1. Aqui o status vem ANTES da máquina revogada (o contrário do conectar).
  if (!statusPermite(d.status, carenciaVigente(d.carenciaAte, agora))) return { tipo: 'RECUSA', motivo: motivoDoStatus(d.status) }
  // 2. Servidor antigo.
  if (hwidRevogado) return { tipo: 'RECUSA', motivo: 'TRANSFERIDA' }
  return { tipo: 'LIBERA' }
}
