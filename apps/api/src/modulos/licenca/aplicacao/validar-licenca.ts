// ============================================================================
// Caso de uso: validar a licença (licença SPEC-06 §6.3; legado: DispositivoService.validar).
//
// O ERP chama de tempos em tempos para trocar o token por um novo. Também é o que ATIVA a licença na primeira
// vez. NUNCA lança por regra: "não pode" é uma resposta (valida: false), como no legado. A rota antiga devolve
// isso ao ERP; o /v2 transforma em erro (SPEC-07).
// ============================================================================
import type { UnidadeDeTrabalho } from '../../../plataforma/banco/unidade-de-trabalho'
import type { Relogio } from '../../../plataforma/nucleo/relogio'
import { decidirValidacao } from '../dominio/acesso'
import type { StatusDaLicenca } from '../dominio/direitos-da-licenca'
import { erroDaValidacao, type MotivoDaValidacao } from '../dominio/erros'
import { calcularValidade, montarClaims, type ValidadeDoToken } from '../dominio/token'
import type { AssinadorDeToken } from './portas/assinador-de-token'
import type { LicencaDoErp, LicencasDoErp } from './portas/licencas-do-erp'

export interface LicencaValida {
  valida: true
  licencaId: string
  status: StatusDaLicenca
  isTrial: boolean
  limite: number
  venceEm: Date | null
  token: string
  validade: ValidadeDoToken
}
export interface LicencaInvalida {
  valida: false
  motivo: MotivoDaValidacao
  codigo: string //                                   o código do /v2 (ex.: LICENCA_VENCIDA)
  status: StatusDaLicenca | 'TRANSFERIDA' | null //   o que a rota antiga mostra; null = a licença não existe
  // O que a tela de renovação do ERP precisa. null quando a licença não existe.
  licencaId: string | null
  isTrial: boolean | null
  venceEm: Date | null
}
export type ResultadoDaValidacao = LicencaValida | LicencaInvalida

export class ValidarLicenca {
  constructor(
    private readonly licencas: LicencasDoErp,
    private readonly assinador: AssinadorDeToken,
    private readonly relogio: Relogio,
    private readonly unidade: UnidadeDeTrabalho,
  ) {}

  executar(pedido: { chave: string; hwid: string | null }): Promise<ResultadoDaValidacao> {
    return this.unidade.executar(() => this.validar(pedido)) // uma transação só
  }

  private async validar({ chave, hwid }: { chave: string; hwid: string | null }): Promise<ResultadoDaValidacao> {
    const licenca = await this.licencas.porChave(chave)
    if (licenca === null) return invalida('NAO_ENCONTRADA', null)
    const { licencaId } = licenca

    const hwidRevogado = hwid ? await this.licencas.hwidRevogado(licencaId, hwid) : false
    const agora = this.relogio.agora()
    const decisao = decidirValidacao({ direitos: licenca, hwidRevogado }, agora)

    // A marca VENCIDA vale tanto na recusa quanto na carência (o legado grava nos dois casos).
    if (decisao.marcarComoVencida) await this.licencas.marcarComoVencida(licencaId, agora)
    if (decisao.tipo === 'RECUSA') return invalida(decisao.motivo, licenca)
    if (decisao.ativarAgora) await this.licencas.ativar(licencaId, agora) // primeira ativação

    await this.licencas.registrarAtividade(licencaId, { ultimaSincronizacao: agora })
    const validade = calcularValidade(licenca, agora)
    return {
      valida: true,
      licencaId,
      // O status LIDO, e não o recém-marcado: em carência, o legado ainda responde ATIVA nesta chamada (gravação V8).
      status: decisao.ativarAgora ? 'ATIVA' : licenca.status,
      isTrial: licenca.isTrial,
      limite: licenca.limiteDeSessoes,
      venceEm: licenca.venceEm,
      token: this.assinador.assinar(montarClaims(licenca, hwid, validade), validade.segundos),
      validade,
    }
  }
}

// Monta a resposta "não é válida".
function invalida(motivo: MotivoDaValidacao, licenca: LicencaDoErp | null): LicencaInvalida {
  return {
    valida: false,
    motivo,
    codigo: erroDaValidacao(motivo).codigo, // o mesmo código do erro do /v2, sem repetir a tabela
    status: statusDaRecusa(motivo),
    licencaId: licenca?.licencaId ?? null,
    isTrial: licenca?.isTrial ?? null,
    venceEm: licenca?.venceEm ?? null,
  }
}

// O status que acompanha a recusa. "TRANSFERIDA" não existe no banco: é só como o ERP a conhece.
function statusDaRecusa(motivo: MotivoDaValidacao): LicencaInvalida['status'] {
  if (motivo === 'NAO_ENCONTRADA') return null
  if (motivo === 'TRANSFERIDA' || motivo === 'VENCIDA') return motivo
  return motivo.replace('STATUS_', '') as Exclude<StatusDaLicenca, 'ATIVA'> // 'STATUS_SUSPENSA' → 'SUSPENSA'
}
