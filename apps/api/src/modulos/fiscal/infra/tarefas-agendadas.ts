// ============================================================================
// Liga ou desliga a tarefa do fiscal no agendador (pg-boss), no boot
// (fiscal FIS-07 §6.3.6; mesmo molde de modulos/backup/infra/tarefas-agendadas.ts).
//
// A reconciliação nasce DESLIGADA (FISCAL_RECONCILIACAO_ATIVA=false): o admin liga
// depois de conferir em homologação.
// A vigia do token da NotaBig (FIS-11) liga SOZINHA quando a NotaBig está configurada:
// ela só lê, e ficar desligada sem querer seria pior (o token vencido para toda a emissão).
//
// A lógica de "ligar = registrar; desligar = REMOVER a agenda" mora na classe
// base da plataforma (TarefasAgendadasNoBoot, ADR-007). Aqui o fiscal só diz
// quais são as tarefas, quando ligam e o que o diário escreve.
// ============================================================================
import { Inject, Injectable } from '@nestjs/common' // "Injectable" deixa o Nest criar a classe; "Inject" diz qual token entregar
import { AGENDADOR, type Agendador } from '../../../plataforma/agendador/agendador' // a porta do agendador (pg-boss) e o token dela
import { TarefasAgendadasNoBoot, type GrupoDeTarefas } from '../../../plataforma/agendador/tarefas-agendadas-no-boot' // a classe base comum
import { CONFIGURACAO_DO_FISCAL, type ConfiguracaoDoFiscal } from '../config' // as variáveis do fiscal, validadas no boot (decisão E-2)
import type { Diario } from '../../../plataforma/nucleo/diario' // a porta comum do diário (ADR-007)
import { ReconciliarNotasPendentes } from '../aplicacao/tarefas/reconciliar-notas-pendentes' // a tarefa que confere as notas sem resposta
import { VigiarTokenDaNotabig } from '../aplicacao/tarefas/vigiar-token-da-notabig' // a tarefa que vigia o vencimento do token
// DIARIO: o token da porta Diario (mora em tokens.ts, que não importa nada: sem risco de ciclo).
import { DIARIO } from '../tokens'

// Os NOMES não podem mudar: são eles que o pg-boss guarda na tabela pgboss.schedule.
// A tarefa: a cada 10 minutos (fuso de São Paulo, o do agendador), no máximo 5 minutos por execução.
export const TAREFA_RECONCILIAR = { nome: 'fiscal.reconciliar-notas-pendentes', cron: '*/10 * * * *', limiteEmSegundos: 300 }

// A vigia do token (FIS-11 §6.3.3): todo dia às 08h15 (São Paulo), no máximo 1 minuto por execução.
export const TAREFA_VIGIAR_TOKEN = { nome: 'fiscal.vigiar-token-da-notabig', cron: '15 8 * * *', limiteEmSegundos: 60 }

// "extends TarefasAgendadasNoBoot": herda da classe base o "onApplicationBootstrap" (o que o Nest chama no boot).
@Injectable()
export class TarefasAgendadasDoFiscal extends TarefasAgendadasNoBoot {
  constructor(
    @Inject(AGENDADOR) agendador: Agendador, // onde as tarefas são registradas ou removidas
    // Só as duas variáveis que decidem: a da reconciliação e a URL da NotaBig (para a vigia).
    @Inject(CONFIGURACAO_DO_FISCAL) private readonly config: Pick<ConfiguracaoDoFiscal, 'FISCAL_RECONCILIACAO_ATIVA' | 'NOTABIG_URL_BASE'>,
    private readonly reconciliar: ReconciliarNotasPendentes, // o que roda a cada 10 minutos
    private readonly vigiar: VigiarTokenDaNotabig, //            o que roda todo dia às 08h15
    @Inject(DIARIO) diario: Diario, // onde vão as linhas "LIGADA" / "DESLIGADA"
  ) {
    super(agendador, diario) // entrega o agendador e o diário à classe base
  }

  // Dois grupos independentes, nesta ordem (a mesma de antes): um não impede o outro de ser ligado.
  protected grupos(): GrupoDeTarefas[] {
    return [
      {
        // "async () => { await ... }": o agendador espera uma função que não devolve nada (o executar devolve um resumo).
        tarefas: [{ ...TAREFA_RECONCILIAR, executar: async () => { await this.reconciliar.executar() } }],
        ligadas: this.config.FISCAL_RECONCILIACAO_ATIVA, // true = registrar; false = REMOVER a agenda
        avisoLigadas: '[fiscal] reconciliação de notas pendentes LIGADA', //                                                texto igual ao de antes
        avisoDesligadas: '[fiscal] reconciliação de notas pendentes DESLIGADA (FISCAL_RECONCILIACAO_ATIVA=false)', // texto igual ao de antes
      },
      {
        // A vigia do token: mesma forma de chamar (o agendador espera uma função que não devolve nada).
        tarefas: [{ ...TAREFA_VIGIAR_TOKEN, executar: async () => { await this.vigiar.executar() } }],
        // Sem NotaBig configurada não há token para vigiar: a agenda é REMOVIDA (pode ter ficado de um boot antigo).
        ligadas: Boolean(this.config.NOTABIG_URL_BASE), // "Boolean(...)": texto preenchido = true; vazio ou ausente = false
        avisoLigadas: '[fiscal] vigia do token da NotaBig LIGADA (todo dia às 08h15)', // texto igual ao de antes
        // Sem "avisoDesligadas": antes, desligar a vigia não escrevia linha nenhuma (e continua assim).
      },
    ]
  }
}
