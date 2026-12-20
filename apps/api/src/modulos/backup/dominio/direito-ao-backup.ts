// ============================================================================
// "Esta licença tem direito a backup?" (SPEC-02 §6.4; legado com LIC-05).
//
// Uma regra só, usada pelo envio, pelo download e pelo /status. Devolve o
// MOTIVO do bloqueio (código para o ERP decidir, mensagem para a pessoa ler)
// ou null quando pode.
// ============================================================================
import { hwidAusente, hwidDivergente, naoEhOServidor, planoInativo, trialLimite } from './erros'
import type { SituacaoDaLicenca } from './tipos'

// ----------------------------------------------------------------------------
// Parte 1. A licença tem direito a backup?
// ----------------------------------------------------------------------------
// O que a máquina quer fazer. O limite do trial só vale para o ENVIO.
export type Operacao = 'envio' | 'download'

export interface MotivoDeBloqueio {
  codigo: string
  mensagem: string
}

export function motivoDeBloqueio(
  licenca: Pick<SituacaoDaLicenca, 'status' | 'isTrial' | 'dataVencimento'>, // Pick = só estes três campos
  contexto: { operacao: Operacao; trialJaTemFull: boolean },
  agora: Date,
): MotivoDeBloqueio | null {
  // Trial (LIC-05): um full e nada mais, só no ENVIO. O download do trial segue a regra da paga.
  if (licenca.isTrial && contexto.operacao === 'envio' && contexto.trialJaTemFull)
    return {
      codigo: 'TRIAL_BACKUP_USADO',
      mensagem: 'O período de teste permite um backup completo. Assine para ter backups contínuos.',
    }
  // Qualquer status que não seja ATIVA bloqueia, e o código carrega o nome do status
  // (LICENCA_SUSPENSA, LICENCA_REVOGADA...), para o ERP não precisar ler a mensagem.
  if (licenca.status !== 'ATIVA')
    return {
      codigo: `LICENCA_${licenca.status}`,
      mensagem: `Licença ${licenca.status.toLowerCase()} — backup em nuvem indisponível.`,
    }
  // ATIVA, mas com vencimento no passado: mesmo código do status VENCIDA
  // (para quem usa é a mesma situação; só a rotina noturna que ainda não marcou).
  if (licenca.dataVencimento && licenca.dataVencimento < agora)
    return {
      codigo: 'LICENCA_VENCIDA',
      mensagem: 'Licença vencida — backup em nuvem indisponível até a renovação.',
    }
  return null
}

// No envio e no download, o motivo vira o erro que o ERP recebe:
// o trial que já usou o full tem código próprio; o resto é "plano inativo".
export function erroDoBloqueio(motivo: MotivoDeBloqueio) {
  return motivo.codigo === 'TRIAL_BACKUP_USADO' ? trialLimite() : planoInativo(motivo.mensagem)
}

// ----------------------------------------------------------------------------
// Parte 2. Esta máquina é o servidor atual da licença? (antes em servidor-atual.ts)
// ----------------------------------------------------------------------------
// ============================================================================
// "Esta máquina é o servidor atual da licença?" (SPEC-02 §6.5; LIC-05).
//
// O backup só entra e sai pelo SERVIDOR da licença. Sem esta regra, o token de
// um servidor antigo (trocado, mas com token ainda válido) baixaria o banco da
// empresa inteira.
// ============================================================================
// 'OK' = é o servidor. 'ASSUMIR' = a licença ainda não tem servidor: o caso de uso
// grava esta máquina como servidor e confere de novo com o valor gravado.
export type ResultadoDaConferencia = 'OK' | 'ASSUMIR'

export function conferirMaquina(entrada: {
  hwidDoToken: string | null //  a máquina que o token diz ser (assinado pela API: confiável)
  hwidDoCorpo?: string //        só nas rotas antigas, que ainda mandam o hwid no corpo
  servidorRegistrado: string | null
}): ResultadoDaConferencia {
  // 1. O token precisa dizer de qual máquina ele é.
  if (!entrada.hwidDoToken) throw hwidAusente()
  // 2. Se o corpo trouxe um hwid, ele tem que ser o mesmo do token.
  if (entrada.hwidDoCorpo !== undefined && entrada.hwidDoCorpo !== entrada.hwidDoToken) throw hwidDivergente()
  // 3. Licença antiga, sem servidor (null ou texto vazio): quem chama o backup vira o servidor.
  if (!entrada.servidorRegistrado) return 'ASSUMIR'
  // 4. Já tem servidor, e não é esta máquina.
  if (entrada.servidorRegistrado !== entrada.hwidDoToken) throw naoEhOServidor()
  // 5. É o servidor.
  return 'OK'
}
