// ============================================================================
// Os erros da licença no /v2 (licença SPEC-03, D2; textos aprovados na P-12, SPEC-05 §6.6).
//
// Uma mensagem só por código, escrita num lugar só: o ERP nunca vê dois textos para o mesmo
// problema, seja a rota do fiscal ou do backup. O "codigo" é o que o ERP usa para decidir; a
// mensagem é para a pessoa; o "tipo" a plataforma traduz em status HTTP (401, 403, 404).
// As rotas ANTIGAS não mostram estes textos: o legado-erp traduz o código para o formato delas (SPEC-08).
// ============================================================================
import { ErroDeNegocio } from '../../../plataforma/erros/erro-de-negocio'
import type { Motivo } from './acesso'
import type { MotivoDeRecusa } from './autorizacao-do-erp'

// 404: o token trouxe uma licença que não existe na base. (Função própria porque o fiscal também a usa.)
export const licencaNaoEncontrada = () => new ErroDeNegocio('LICENCA_NAO_ENCONTRADA', 'Licença não encontrada.', 'NAO_ENCONTRADO')

// Transforma o motivo (que a regra pura devolveu) no erro que o ERP recebe.
export function recusaDoErp(motivo: MotivoDeRecusa): ErroDeNegocio {
  // "switch" compara o motivo com cada "case" e entra no que for igual.
  switch (motivo) {
    case 'LICENCA_HWID_REVOGADO': // 401: o servidor antigo, depois de uma troca de máquina
      return new ErroDeNegocio(motivo, 'Esta máquina não é mais o servidor desta licença.', 'NAO_AUTENTICADO')
    case 'LICENCA_NAO_ENCONTRADA': // 404
      return licencaNaoEncontrada()
    case 'MODULO_FISCAL_NAO_CONTRATADO': // 403: a licença não tem o módulo da rota
      return new ErroDeNegocio(motivo, 'Sua licença não inclui o módulo NFE. Fale com o suporte para contratá-lo.', 'PROIBIDO')
    case 'LICENCA_VENCIDA': // 403: aqui a pessoa pode resolver sozinha, então a mensagem diz como
      return new ErroDeNegocio(motivo, 'Licença vencida. Renove a assinatura para continuar.', 'PROIBIDO')
    default: { // 403: os outros status (SUSPENSA, REVOGADA, BLOQUEADA, AGUARDANDO)
      const status = motivo.replace('LICENCA_', '').toLowerCase() // 'LICENCA_SUSPENSA' → 'suspensa'
      return new ErroDeNegocio(motivo, `Licença ${status}. Acesso negado.`, 'PROIBIDO')
    }
  }
}

// ── Erros dos casos de uso do ERP (conectar, validar, heartbeat; SPEC-05 §6.6) ───────────────

// O código do /v2 de cada motivo que o domínio devolve (acesso.ts).
// "STATUS_SUSPENSA" vira "LICENCA_SUSPENSA": o mesmo código, e portanto o mesmo texto, do guard global.
const codigoDoMotivo = (motivo: Exclude<Motivo, 'TRANSFERIDA'>) =>
  (motivo === 'VENCIDA' ? 'LICENCA_VENCIDA' : motivo.replace('STATUS_', 'LICENCA_')) as MotivoDeRecusa

// 403: a máquina não pode conectar, validar ou bater heartbeat. O motivo vai em "detalhes" (SPEC-06 §4).
export function recusaDeAcesso(motivo: Motivo): ErroDeNegocio {
  // "Transferida" é só destes casos de uso: o guard global chama a mesma situação de LICENCA_HWID_REVOGADO.
  if (motivo === 'TRANSFERIDA')
    return new ErroDeNegocio('LICENCA_TRANSFERIDA', 'Licença transferida para outro computador.', 'PROIBIDO', { motivo })
  const { codigo, mensagem, tipo } = recusaDoErp(codigoDoMotivo(motivo)) // reaproveita o texto único do código
  return new ErroDeNegocio(codigo, mensagem, tipo, { motivo })
}

// 409: todas as vagas estão ocupadas por máquinas vivas. O limite vai em "detalhes" para quem traduz o texto.
export const limiteDeDispositivos = (limite: number) =>
  new ErroDeNegocio('LIMITE_DISPOSITIVOS', `Limite de ${limite} dispositivo(s) simultâneo(s) atingido. Encerre outra sessão e tente novamente.`, 'CONFLITO', { limite })

// 404: heartbeat SEM token (versões antigas do app) de uma máquina que não está conectada. Só a rota antiga chega aqui.
export const sessaoInexistente = () => new ErroDeNegocio('SESSAO_INEXISTENTE', 'Sessão não encontrada. Conecte o caixa de novo.', 'NAO_ENCONTRADO')

// 403: o corpo diz uma licença e o token é de outra. Também só na rota antiga (no /v2 tudo vem do token).
export const licencaDoTokenDivergente = () => new ErroDeNegocio('HEARTBEAT_LICENCA_DIVERGENTE', 'O token não é desta licença.', 'PROIBIDO')

// O validar pode recusar por todos os motivos do acesso e também porque a chave não existe.
export type MotivoDaValidacao = Motivo | 'NAO_ENCONTRADA'
// O erro do /v2 para uma licença que o validar recusou.
export const erroDaValidacao = (motivo: MotivoDaValidacao): ErroDeNegocio => (motivo === 'NAO_ENCONTRADA' ? licencaNaoEncontrada() : recusaDeAcesso(motivo))
