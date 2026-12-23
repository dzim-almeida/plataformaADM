// ============================================================================
// Caso de uso: conectar um computador da loja (licença SPEC-06 §6.2; legado: DispositivoService.conectar).
//
// Procura a licença pela chave, confere se ela pode ser usada, assina o token e ocupa uma vaga.
// A mesma classe atende o /v2 e a rota antiga: quem monta o formato da resposta é cada controller.
//
// Fora daqui: o conectar do LOGIN (com e-mail e senha), que troca o servidor da loja, continua no legado (D-18).
// ============================================================================
import type { UnidadeDeTrabalho } from '../../../plataforma/banco/unidade-de-trabalho'
import { ErroDeNegocio } from '../../../plataforma/erros/erro-de-negocio'
import type { Relogio } from '../../../plataforma/nucleo/relogio'
import { decidirConexao } from '../dominio/acesso'
import { licencaNaoEncontrada, limiteDeDispositivos, recusaDeAcesso } from '../dominio/erros'
import { calcularValidade, montarClaims, type ValidadeDoToken } from '../dominio/token'
import type { AssinadorDeToken } from './portas/assinador-de-token'
import type { LicencasDoErp } from './portas/licencas-do-erp'

export interface PedidoDeConexao {
  chave: string //                    a chave de ativação da loja
  hwid: string | null //              a identificação da máquina; null = não veio
  nomeComputador: string | null //    o nome da máquina, só para as pessoas lerem
  exigirHwid: boolean //              true no /v2; false na rota antiga, que ainda aceita sem (D-11)
}

export interface ResultadoDaConexao {
  licencaId: string
  reconexao: boolean //     true = esta máquina já tinha sessão
  sessao: string | null //  a máquina que ocupou a vaga; null = conectou sem ocupar
  limite: number
  venceEm: Date | null
  token: string
  validade: ValidadeDoToken // as datas e contas que também vão no corpo da resposta
}

export class ConectarErp {
  constructor(
    private readonly licencas: LicencasDoErp,
    private readonly assinador: AssinadorDeToken,
    private readonly relogio: Relogio,
    private readonly unidade: UnidadeDeTrabalho, // "grava tudo ou nada"
  ) {}

  async executar(pedido: PedidoDeConexao): Promise<ResultadoDaConexao> {
    // Sem a máquina, qualquer um com a chave pegaria um token sem ocupar vaga (S1): o /v2 não aceita.
    if (pedido.exigirHwid && !pedido.hwid)
      throw new ErroDeNegocio('ENTRADA_INVALIDA', 'Alguns campos estão inválidos.', 'ENTRADA_INVALIDA', [{ campo: 'hwid', mensagem: 'Informe a identificação da máquina.' }])

    // ATENÇÃO: a recusa que marca VENCIDA é DEVOLVIDA pela transação, e só depois lançada. Um erro lançado lá
    // dentro desfaz tudo o que ela gravou, inclusive a marca.
    const fim = await this.unidade.executar(() => this.conectar(pedido))
    if (fim instanceof ErroDeNegocio) throw fim
    return fim
  }

  // O trabalho que roda dentro da transação. Devolve o resultado, ou a recusa a ser lançada depois do commit.
  private async conectar({ chave, hwid, nomeComputador }: PedidoDeConexao): Promise<ResultadoDaConexao | ErroDeNegocio> {
    const licenca = await this.licencas.porChave(chave)
    if (licenca === null) return licencaNaoEncontrada()
    const { licencaId, limiteDeSessoes: limite } = licenca

    // 1. A regra decide; aqui só obedecemos. (Sem hwid, não há máquina para estar revogada.)
    const hwidRevogado = hwid ? await this.licencas.hwidRevogado(licencaId, hwid) : false
    const agora = this.relogio.agora() // uma hora só para a chamada inteira
    const decisao = decidirConexao({ direitos: licenca, hwidRevogado }, agora)
    if (decisao.tipo === 'RECUSA') {
      if (decisao.marcarComoVencida) await this.licencas.marcarComoVencida(licencaId, agora)
      return recusaDeAcesso(decisao.motivo)
    }

    // 2. O token. Vem antes da vaga, como no legado: assinar demora, e a licença ainda não está trancada.
    const validade = calcularValidade(licenca, agora)
    const token = this.assinador.assinar(montarClaims(licenca, hwid, validade), validade.segundos)
    const resultado = { licencaId, limite, venceEm: licenca.venceEm, token, validade }

    // 3. Sem hwid (só na rota antiga): anota a atividade e devolve, sem ocupar vaga.
    if (!hwid) {
      await this.licencas.registrarAtividade(licencaId, { ultimoHeartbeat: agora })
      return { ...resultado, reconexao: false, sessao: null }
    }

    // 4. Com hwid: ocupa a vaga, se couber. "reconexao" é lida antes, porque ocupar cria a sessão.
    const reconexao = await this.licencas.sessaoExiste(licencaId, hwid)
    if (!(await this.licencas.ocuparVagaSeCouber(licencaId, hwid, limite, nomeComputador, agora))) return limiteDeDispositivos(limite)

    // 5. O total que o painel mostra sai da contagem das máquinas vivas, e não de uma soma de cabeça.
    const totalUsuarios = await this.licencas.contarSessoesVivas(licencaId, agora)
    await this.licencas.registrarAtividade(licencaId, { totalUsuarios, ultimoHeartbeat: agora })
    return { ...resultado, reconexao, sessao: hwid }
  }
}
