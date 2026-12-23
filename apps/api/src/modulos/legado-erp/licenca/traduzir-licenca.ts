// ============================================================================
// Tradução: resultados e erros da licença → o que o LEGADO respondia (licença SPEC-08 §6.2).
//
// Funções puras, uma por rota: o mesmo código (LICENCA_SUSPENSA) vira textos diferentes no conectar e no
// heartbeat. Os textos e a ordem dos campos são os das gravações da SPEC-04: não "melhore" nada aqui.
// Código sem tradução é erro NOSSO: vira 500 e aparece no teste, em vez de um formato inventado.
// ============================================================================
import { ErroDeNegocio } from '../../../plataforma/erros/erro-de-negocio'
import type { ResultadoDaConexao, ResultadoDaValidacao } from '../../licenca'

// O status HTTP e a parte do corpo que muda de erro para erro ("statusCode" e "path" quem põe é a rota).
export type ErroAntigo = { status: number; corpo: { message: string; codigo?: string } }

const semTraducao = (rota: string, codigo: string) => new Error(`Rota antiga ${rota}: código ${codigo} sem tradução.`)
// "LICENCA_SUSPENSA" → "suspensa", para montar "Licença suspensa. ..." como o legado.
const nomeDoStatus = (codigo: string) => codigo.replace('LICENCA_', '').toLowerCase()
// O limite de máquinas que o caso de uso pôs em "detalhes".
const limiteDe = (erro: ErroDeNegocio) => (erro.detalhes as { limite: number }).limite

const TRANSFERIDA: ErroAntigo = { status: 400, corpo: { message: 'Licença transferida para outro computador.', codigo: 'LICENCA_TRANSFERIDA' } }
const NAO_ENCONTRADA: ErroAntigo = { status: 404, corpo: { message: 'Licença não encontrada.' } }

// ── Conectar ─────────────────────────────────────────────────────────────────
export function erroDoConectarAntigo(erro: ErroDeNegocio): ErroAntigo {
  switch (erro.codigo) {
    case 'LICENCA_NAO_ENCONTRADA':
      return NAO_ENCONTRADA
    case 'LICENCA_TRANSFERIDA':
      return TRANSFERIDA
    case 'LICENCA_VENCIDA': // 402: o app instalado trata este status como "renove"
      return { status: 402, corpo: { message: 'Sua licença está vencida. Renove a assinatura para ativar o sistema neste computador.', codigo: 'LICENCA_VENCIDA' } }
    case 'LIMITE_DISPOSITIVOS': // no conectar, sem código (no heartbeat, com)
      return { status: 400, corpo: { message: `Limite de ${limiteDe(erro)} dispositivo(s) simultâneo(s) atingido. Encerre outra sessão e tente novamente.` } }
    case 'LICENCA_SUSPENSA':
    case 'LICENCA_REVOGADA':
    case 'LICENCA_BLOQUEADA':
    case 'LICENCA_AGUARDANDO':
      return { status: 400, corpo: { message: `Licença ${nomeDoStatus(erro.codigo)}. Acesso negado.` } }
    default:
      throw semTraducao('conectar', erro.codigo)
  }
}

// Os campos do token que o conectar e o validar repetem no corpo, na ordem do legado.
const camposDoToken = ({ token, validade: v }: Pick<ResultadoDaConexao, 'token' | 'validade'>) => ({
  token,
  diasRestantes: v.diasRestantes,
  ultimaSincronizacao: v.ultimaSincronizacao,
  gracePeriodDias: v.gracePeriodDias,
  proximaValidacaoEm: v.proximaValidacaoEm,
  emCarencia: v.emCarencia,
  dataLimiteCarencia: v.dataLimiteCarencia,
  diasRestantesCarencia: v.diasRestantesCarencia,
})

export const respostaDoConectarAntigo = (r: ResultadoDaConexao) => ({
  msg: r.reconexao ? 'Reconexão autorizada.' : 'Conexão autorizada.',
  licencaId: r.licencaId,
  ...(r.sessao === null ? {} : { sessionKey: r.sessao }), // sem hwid não há sessão, e o campo nem aparece
  limite: r.limite,
  dataVencimento: r.venceEm,
  ...camposDoToken(r),
})

// ── Validar ──────────────────────────────────────────────────────────────────
// O texto de cada recusa por status (o /v2 usa outros).
const MOTIVO_DO_STATUS: Record<string, string> = {
  LICENCA_BLOQUEADA: 'Licença bloqueada. Contate o suporte.',
  LICENCA_SUSPENSA: 'Licença suspensa. Contate o suporte.',
  LICENCA_REVOGADA: 'Licença revogada.',
}

// Aqui a recusa NÃO é erro: é uma resposta de sucesso com "valida: false". É assim que o app instalado lê.
export function respostaDoValidarAntigo(r: ResultadoDaValidacao) {
  if (r.valida)
    return { valida: true, licencaId: r.licencaId, status: r.status, dataVencimento: r.venceEm, isTrial: r.isTrial, ...camposDoToken(r) }

  switch (r.codigo) {
    case 'LICENCA_NAO_ENCONTRADA':
      return { valida: false, motivo: 'Licença não encontrada.' }
    case 'LICENCA_TRANSFERIDA':
      return { valida: false, motivo: 'Licença transferida para outro computador.', status: 'TRANSFERIDA', codigo: 'LICENCA_TRANSFERIDA' }
    case 'LICENCA_VENCIDA': // a única com os dados que a tela de renovação precisa
      return { valida: false, motivo: 'Licença vencida.', status: 'VENCIDA', dataVencimento: r.venceEm, licencaId: r.licencaId, isTrial: r.isTrial }
    default: {
      const motivo = MOTIVO_DO_STATUS[r.codigo]
      if (motivo === undefined) throw semTraducao('validar', r.codigo)
      return { valida: false, motivo, status: r.status }
    }
  }
}

// ── Heartbeat ────────────────────────────────────────────────────────────────
// ATENÇÃO: o app instalado trata 400 como "caixa bloqueado". Nunca acrescente um 400 novo aqui.
export function erroDoHeartbeatAntigo(erro: ErroDeNegocio): ErroAntigo {
  switch (erro.codigo) {
    case 'LICENCA_NAO_ENCONTRADA':
      return NAO_ENCONTRADA
    case 'LICENCA_TRANSFERIDA':
      return TRANSFERIDA
    case 'HEARTBEAT_LICENCA_DIVERGENTE':
      return { status: 403, corpo: { message: 'O token não é desta licença.', codigo: 'HEARTBEAT_LICENCA_DIVERGENTE' } }
    case 'SESSAO_INEXISTENTE':
      return { status: 404, corpo: { message: 'Sessão não encontrada. Conecte o caixa de novo.', codigo: 'SESSAO_INEXISTENTE' } }
    case 'LIMITE_DISPOSITIVOS':
      return { status: 400, corpo: { message: `Limite de ${limiteDe(erro)} dispositivo(s) simultâneo(s) atingido. Conexão encerrada pelo servidor.`, codigo: 'LIMITE_DISPOSITIVOS' } }
    case 'LICENCA_VENCIDA': // no heartbeat, a vencida é um status como os outros
    case 'LICENCA_SUSPENSA':
    case 'LICENCA_REVOGADA':
    case 'LICENCA_BLOQUEADA':
    case 'LICENCA_AGUARDANDO':
      return { status: 400, corpo: { message: `Licença ${nomeDoStatus(erro.codigo)}. Conexão encerrada pelo servidor.` } }
    default:
      throw semTraducao('heartbeat', erro.codigo)
  }
}

// ── Desconectar ──────────────────────────────────────────────────────────────
export const respostaDoDesconectarAntigo = ({ encontrada }: { encontrada: boolean }) => ({ msg: encontrada ? 'Desconectado.' : 'OK' })
