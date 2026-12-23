// ============================================================================
// Liga ou desliga as tarefas da licença no agendador (pg-boss), no boot (licença SPEC-09).
//
// Nascem DESLIGADAS (LICENCA_TAREFAS_ATIVAS=false): enquanto o legado faz este trabalho, ligar aqui também criaria
// linhas repetidas no histórico das licenças. A lógica de ligar e de REMOVER a agenda mora na classe base.
// ============================================================================
import { Inject, Injectable } from '@nestjs/common'
import { AGENDADOR, type Agendador } from '../../../plataforma/agendador/agendador'
import { TarefasAgendadasNoBoot, type GrupoDeTarefas } from '../../../plataforma/agendador/tarefas-agendadas-no-boot'
import type { Diario } from '../../../plataforma/nucleo/diario'
import { LimparSessoesMortas } from '../aplicacao/tarefas/limpar-sessoes-mortas'
import { MarcarLicencasVencidas } from '../aplicacao/tarefas/marcar-licencas-vencidas'
import { CONFIGURACAO_DA_LICENCA, type ConfiguracaoDaLicenca } from '../config'
import { DIARIO } from '../tokens'

// Os NOMES não podem mudar: são eles que o pg-boss guarda no banco. O cron vale no fuso de São Paulo (o agendador já usa).
export const TAREFA_LIMPAR_SESSOES = { nome: 'licenca.limpar-sessoes', cron: '*/10 * * * *' } // a cada 10 minutos
export const TAREFA_MARCAR_VENCIDAS = { nome: 'licenca.marcar-vencidas', cron: '0 1 * * *' } //  todo dia à 01:00

@Injectable()
export class TarefasAgendadasDaLicenca extends TarefasAgendadasNoBoot {
  constructor(
    @Inject(AGENDADOR) agendador: Agendador,
    @Inject(CONFIGURACAO_DA_LICENCA) private readonly config: Pick<ConfiguracaoDaLicenca, 'LICENCA_TAREFAS_ATIVAS'>,
    private readonly limparSessoes: LimparSessoesMortas,
    private readonly marcarVencidas: MarcarLicencasVencidas,
    @Inject(DIARIO) diario: Diario,
  ) {
    super(agendador, diario) // a classe base é quem registra ou remove as agendas
  }

  protected grupos(): GrupoDeTarefas[] {
    return [{
      tarefas: [
        // "async () => { await ... }": o agendador espera uma função que não devolve nada.
        { ...TAREFA_LIMPAR_SESSOES, executar: async () => { await this.limparSessoes.executar() } },
        { ...TAREFA_MARCAR_VENCIDAS, executar: async () => { await this.marcarVencidas.executar() } },
      ],
      ligadas: this.config.LICENCA_TAREFAS_ATIVAS, // false = REMOVER as agendas
      avisoLigadas: '[licenca] tarefas da licença LIGADAS',
      avisoDesligadas: '[licenca] tarefas da licença DESLIGADAS (LICENCA_TAREFAS_ATIVAS=false); o legado cuida delas',
    }]
  }
}
