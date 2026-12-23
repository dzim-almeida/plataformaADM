// ============================================================================
// Caso de uso: desconectar um computador e devolver a vaga (licença SPEC-06 §6.5; legado: DispositivoService.desconectar).
//
// Não olha status, vencimento nem máquina revogada, de propósito: a loja sempre pode SAIR (SPEC-03, D8).
// ============================================================================
import type { UnidadeDeTrabalho } from '../../../plataforma/banco/unidade-de-trabalho'
import type { Relogio } from '../../../plataforma/nucleo/relogio'
import type { LicencasDoErp } from './portas/licencas-do-erp'

// A rota antiga manda a CHAVE no corpo; o /v2 conhece só o ID, que vem do token.
// O "|" (união) obriga quem chama a mandar um dos dois, nunca nenhum.
export type LicencaADesconectar =
  | { chave: string } //      rota antiga: procura com porChave
  | { licencaId: string } //  /v2: procura com porId

export class DesconectarErp {
  constructor(
    private readonly licencas: LicencasDoErp,
    private readonly relogio: Relogio,
    private readonly unidade: UnidadeDeTrabalho,
  ) {}

  // "encontrada: false" não é erro aqui: a rota antiga responde "OK" assim mesmo; o /v2 responde 404.
  executar({ licenca, hwid }: { licenca: LicencaADesconectar; hwid: string | null }): Promise<{ encontrada: boolean }> {
    return this.unidade.executar(async () => {
      // "'chave' in licenca" pergunta qual dos dois formatos veio.
      const achada = 'chave' in licenca ? await this.licencas.porChave(licenca.chave) : await this.licencas.porId(licenca.licencaId)
      if (achada === null) return { encontrada: false }

      // Sem hwid não há sessão para encerrar (acontece só na rota antiga).
      if (hwid) {
        await this.licencas.encerrarSessao(achada.licencaId, hwid)
        const totalUsuarios = await this.licencas.contarSessoesVivas(achada.licencaId, this.relogio.agora())
        await this.licencas.registrarAtividade(achada.licencaId, { totalUsuarios })
      }
      return { encontrada: true }
    })
  }
}
