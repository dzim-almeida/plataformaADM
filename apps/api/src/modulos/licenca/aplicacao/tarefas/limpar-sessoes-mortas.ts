// ============================================================================
// Tarefa: apagar as sessões de computadores que pararam de dar sinal de vida (licença SPEC-09; no legado, o
// "Garbage Collector" do cron). A vaga já estava livre na contagem; aqui só limpamos as linhas e o total do painel.
// ============================================================================
import type { UnidadeDeTrabalho } from '../../../../plataforma/banco/unidade-de-trabalho'
import type { Diario } from '../../../../plataforma/nucleo/diario'
import type { Relogio } from '../../../../plataforma/nucleo/relogio'
import type { LicencasDoErp } from '../portas/licencas-do-erp'

export class LimparSessoesMortas {
  constructor(
    private readonly licencas: LicencasDoErp,
    private readonly relogio: Relogio,
    private readonly unidade: UnidadeDeTrabalho, // abre a transação: apagar e recontar são um passo só
    private readonly diario: Diario,
  ) {}

  async executar(): Promise<{ apagadas: number }> {
    const { apagadas, licencas } = await this.unidade.executar(async () => {
      const resultado = await this.licencas.apagarSessoesMortas(this.relogio.agora())
      // Reconta só as licenças que perderam alguma sessão.
      if (resultado.licencas.length > 0) await this.licencas.recalcularTotalUsuarios(resultado.licencas)
      return resultado
    })
    this.diario.info(`[licenca] ${apagadas} sessão(ões) sem sinal de vida apagada(s).`, { apagadas, licencas: licencas.length })
    return { apagadas }
  }
}
