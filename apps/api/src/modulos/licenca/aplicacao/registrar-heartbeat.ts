// ============================================================================
// Caso de uso: o "sinal de vida" de um computador (licença SPEC-06 §6.4; legado: DispositivoService.heartbeat).
//
// Cada caixa bate a cada 100 segundos. Quem para de bater por 10 minutos deixa de ocupar vaga.
// COM token: renova a sessão ou cria de novo, se couber. SEM token (versões antigas do app): só renova; se
// criasse, qualquer um que soubesse o id da licença ocuparia as vagas da loja com máquinas inventadas.
// ============================================================================
import type { UnidadeDeTrabalho } from '../../../plataforma/banco/unidade-de-trabalho'
import type { Relogio } from '../../../plataforma/nucleo/relogio'
import { decidirHeartbeat } from '../dominio/acesso'
import { licencaDoTokenDivergente, licencaNaoEncontrada, limiteDeDispositivos, recusaDeAcesso, sessaoInexistente } from '../dominio/erros'
import type { LicencasDoErp } from './portas/licencas-do-erp'

export interface PedidoDeHeartbeat {
  licencaId: string
  hwid: string | null
  doToken: { licencaId: string; hwid: string | null } | null // o que o token (já conferido) diz; null = veio sem token
}

export class RegistrarHeartbeat {
  constructor(
    private readonly licencas: LicencasDoErp,
    private readonly relogio: Relogio,
    private readonly unidade: UnidadeDeTrabalho,
  ) {}

  // Aqui os erros podem sair de dentro da transação: nenhuma recusa do heartbeat grava algo que precise ficar.
  executar({ licencaId, hwid, doToken }: PedidoDeHeartbeat): Promise<{ ok: true }> {
    return this.unidade.executar(async () => {
      // 1. O token prova de qual licença o pedido vem; o corpo não pode dizer outra.
      if (doToken && doToken.licencaId !== licencaId) throw licencaDoTokenDivergente()

      const licenca = await this.licencas.porId(licencaId)
      if (licenca === null) throw licencaNaoEncontrada()

      // 2. A licença ainda pode ser usada, e por esta máquina?
      const hwidRevogado = hwid ? await this.licencas.hwidRevogado(licencaId, hwid) : false
      const agora = this.relogio.agora()
      const decisao = decidirHeartbeat({ direitos: licenca, hwidRevogado }, agora)
      if (decisao.tipo === 'RECUSA') throw recusaDeAcesso(decisao.motivo)

      // 3. A sessão da máquina: renova, ou cria de novo (só com token).
      if (hwid) {
        if (await this.licencas.sessaoExiste(licencaId, hwid)) await this.licencas.renovarSessao(licencaId, hwid, agora)
        else if (!doToken) throw sessaoInexistente()
        // Com token, a falta da sessão pode ser só a limpeza depois de 10 minutos sem internet.
        else if (!(await this.licencas.ocuparVagaSeCouber(licencaId, hwid, licenca.limiteDeSessoes, null, agora)))
          throw limiteDeDispositivos(licenca.limiteDeSessoes)
      }

      // 4. Anota que a loja está ativa.
      await this.licencas.registrarAtividade(licencaId, { ultimoHeartbeat: agora })
      return { ok: true }
    })
  }
}
