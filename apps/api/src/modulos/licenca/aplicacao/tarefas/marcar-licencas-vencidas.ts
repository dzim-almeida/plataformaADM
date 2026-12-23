// ============================================================================
// Tarefa: marcar como VENCIDA a licença cuja data passou (licença SPEC-09; no legado, marcarLicencasVencidasBatch).
//
// Ignora a carência de propósito, como o legado: a licença em carência também vira VENCIDA, e quem conecta ou
// valida é que olha a carência. O acesso do ERP não muda por causa desta tarefa; ela mantém o painel em dia.
// ============================================================================
import type { UnidadeDeTrabalho } from '../../../../plataforma/banco/unidade-de-trabalho'
import type { Diario } from '../../../../plataforma/nucleo/diario'
import type { Relogio } from '../../../../plataforma/nucleo/relogio'
import type { LicencasDoErp } from '../portas/licencas-do-erp'

export class MarcarLicencasVencidas {
  constructor(
    private readonly licencas: LicencasDoErp,
    private readonly relogio: Relogio,
    private readonly unidade: UnidadeDeTrabalho, // abre a transação: a marca e o histórico entram juntos, ou nenhum
    private readonly diario: Diario,
  ) {}

  async executar(): Promise<{ marcadas: number }> {
    const marcadas = await this.unidade.executar(() => this.licencas.marcarVencidasAte(this.relogio.agora()))
    // Escreve mesmo com zero: a linha prova que a tarefa rodou (é o que se observa na virada).
    this.diario.info(`[licenca] ${marcadas} licença(s) marcada(s) como VENCIDA.`, { marcadas })
    return { marcadas }
  }
}
