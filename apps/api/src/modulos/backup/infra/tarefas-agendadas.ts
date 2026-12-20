// ============================================================================
// Liga ou desliga as tarefas do backup no agendador (pg-boss), no boot
// (SPEC-04 §6.2; acordo D-18).
//
// Rotação e retenção APAGAM arquivos do bucket: nunca podem rodar no legado e no
// sistema novo ao mesmo tempo. Por isso nascem DESLIGADAS
// (BACKUP_TAREFAS_ATIVAS=false) e só ligam na virada, quando o legado desliga
// as dele (BACKUP_TAREFAS_NO_LEGADO=false, SPEC-06).
//
// A lógica de "ligar = registrar; desligar = REMOVER a agenda" mora na classe
// base da plataforma (TarefasAgendadasNoBoot, ADR-007). Aqui o backup só diz
// quais são as tarefas, quando ligam e o que o diário escreve.
// ============================================================================
import { Inject, Injectable } from '@nestjs/common' // "Injectable" deixa o Nest criar a classe; "Inject" diz qual token entregar
import { AGENDADOR, type Agendador } from '../../../plataforma/agendador/agendador' // a porta do agendador (pg-boss) e o token dela
import { TarefasAgendadasNoBoot, type GrupoDeTarefas } from '../../../plataforma/agendador/tarefas-agendadas-no-boot' // a classe base comum
import { CONFIGURACAO_DO_BACKUP, type ConfiguracaoDoBackup } from '../config' // as variáveis do backup, validadas no boot (decisão E-2)
import type { Diario } from '../../../plataforma/nucleo/diario' // a porta comum do diário (ADR-007)
import { FecharEnviosPendurados } from '../aplicacao/tarefas/fechar-envios-pendurados' // a tarefa dos envios esquecidos
import { RotinaDiariaDoBackup } from '../aplicacao/tarefas/rotina-diaria' // a rotina da madrugada (4 limpezas em ordem)
import { DIARIO } from '../tokens' // o token do diário (agora em tokens.ts, com os outros tokens do backup)

// As duas tarefas, com o cron no fuso de São Paulo (o agendador já usa esse fuso).
// Os NOMES não podem mudar: são eles que o pg-boss guarda na tabela pgboss.schedule.
export const TAREFA_PENDURADOS = { nome: 'backup.fechar-envios-pendurados', cron: '*/10 * * * *' } // a cada 10 minutos
export const TAREFA_ROTINA_DIARIA = { nome: 'backup.rotina-diaria', cron: '0 1 * * *' } //          todo dia à 01:00

// "extends TarefasAgendadasNoBoot": herda da classe base o "onApplicationBootstrap" (o que o Nest chama no boot).
@Injectable()
export class TarefasAgendadasDoBackup extends TarefasAgendadasNoBoot {
  constructor(
    @Inject(AGENDADOR) agendador: Agendador, // onde as tarefas são registradas ou removidas
    @Inject(CONFIGURACAO_DO_BACKUP) private readonly config: Pick<ConfiguracaoDoBackup, 'BACKUP_TAREFAS_ATIVAS'>, // só a chave que liga/desliga
    private readonly rotinaDiaria: RotinaDiariaDoBackup, // o que roda à 01:00
    private readonly fecharPendurados: FecharEnviosPendurados, // o que roda a cada 10 minutos
    @Inject(DIARIO) diario: Diario, // onde vai a linha "LIGADAS" / "DESLIGADAS"
  ) {
    super(agendador, diario) // entrega o agendador e o diário à classe base
  }

  // O único grupo do backup: as duas tarefas ligam e desligam juntas, pela BACKUP_TAREFAS_ATIVAS.
  protected grupos(): GrupoDeTarefas[] {
    return [{
      tarefas: [
        // "async () => { await ... }": o agendador espera uma função que não devolve nada (o executar devolve um resumo).
        { ...TAREFA_PENDURADOS, executar: async () => { await this.fecharPendurados.executar() } },
        // A rotina diária já devolve Promise<void>: entra direto.
        { ...TAREFA_ROTINA_DIARIA, executar: () => this.rotinaDiaria.executar() },
      ],
      ligadas: this.config.BACKUP_TAREFAS_ATIVAS, // true = registrar; false = REMOVER as agendas (SPEC-04 §7.2)
      // As linhas aparecem nos DOIS casos, para o "pm2 logs" mostrar o estado sem depender da falta de uma linha.
      avisoLigadas: '[backup] tarefas do backup LIGADAS', //                                                          texto igual ao de antes
      avisoDesligadas: '[backup] tarefas do backup DESLIGADAS (BACKUP_TAREFAS_ATIVAS=false); o legado cuida delas', // texto igual ao de antes
    }]
  }
}
