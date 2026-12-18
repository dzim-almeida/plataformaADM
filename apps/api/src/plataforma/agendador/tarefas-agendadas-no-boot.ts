// ============================================================================
// Classe base para "ligar ou desligar as tarefas agendadas de um módulo no boot"
// (ADR-007 da arquitetura; molde de backup/infra/tarefas-agendadas.ts e
// fiscal/infra/tarefas-agendadas.ts, que repetiam a mesma lógica).
//
// A regra que as duas cópias seguiam, agora num lugar só:
// - tarefa LIGADA → registra no agendador (pg-boss) e escreve no diário;
// - tarefa DESLIGADA → REMOVE a agenda. Só "não registrar" deixaria a agenda
//   antiga gravada no banco do pg-boss, e os trabalhos se acumulariam na fila.
//
// Mora em plataforma/agendador/ (e não em plataforma/nucleo/) porque conversa
// com o agendador e com o ciclo de vida do Nest (OnApplicationBootstrap).
//
// Como usar, num módulo (infra/tarefas-agendadas.ts):
//   @Injectable()
//   export class TarefasAgendadasDoX extends TarefasAgendadasNoBoot {
//     constructor(@Inject(AGENDADOR) agendador: Agendador, @Inject(DIARIO) diario: Diario, ...) {
//       super(agendador, diario)
//     }
//     protected grupos() { return [{ tarefas: [...], ligadas: this.config.X_ATIVA, avisoLigadas: '...' }] }
//   }
// ============================================================================
import type { OnApplicationBootstrap } from '@nestjs/common' // só o tipo do "gancho" que o Nest chama no boot
import type { Diario } from '../nucleo/diario' // a porta do log
import type { Agendador, TarefaAgendada } from './agendador' // a porta do agendador e o formato de uma tarefa

// Um grupo de tarefas que liga e desliga junto (pela mesma variável de configuração).
export interface GrupoDeTarefas {
  // As tarefas do grupo, na ordem em que serão registradas (ou removidas).
  tarefas: TarefaAgendada[]
  // true = registrar as tarefas; false = remover as agendas delas.
  ligadas: boolean
  // Linha escrita no diário depois de ligar (opcional: sem ela, nada é escrito).
  avisoLigadas?: string
  // Linha escrita no diário depois de desligar (opcional: sem ela, nada é escrito).
  avisoDesligadas?: string
}

// "abstract" = a classe não é usada sozinha: cada módulo cria a sua, dizendo quais são os grupos.
export abstract class TarefasAgendadasNoBoot implements OnApplicationBootstrap {
  // "protected readonly": as classes filhas enxergam, mas ninguém de fora troca.
  constructor(
    protected readonly agendador: Agendador, // onde as tarefas são registradas ou removidas
    protected readonly diario: Diario, //       onde vai a linha "LIGADA" / "DESLIGADA"
  ) {}

  // Cada módulo diz aqui os seus grupos de tarefas (lendo a própria configuração).
  protected abstract grupos(): GrupoDeTarefas[]

  // O Nest chama "onApplicationBootstrap" depois que todos os módulos iniciaram (o pg-boss já está de pé).
  async onApplicationBootstrap(): Promise<void> {
    // Um grupo de cada vez, na ordem da lista: um grupo não decide pelo outro.
    for (const grupo of this.grupos()) await this.aplicar(grupo)
  }

  // Liga ou desliga um grupo inteiro.
  private async aplicar(grupo: GrupoDeTarefas): Promise<void> {
    // Desligado: remove a agenda de cada tarefa (pode ter ficado de um boot antigo).
    if (!grupo.ligadas) {
      for (const tarefa of grupo.tarefas) await this.agendador.remover(tarefa.nome) // sem agenda com esse nome, não faz nada
      if (grupo.avisoDesligadas) this.diario.info(grupo.avisoDesligadas) // a linha só sai se o módulo pediu
      return // terminou este grupo
    }
    // Ligado: registra cada tarefa no agendador, na ordem da lista.
    for (const tarefa of grupo.tarefas) await this.agendador.registrar(tarefa)
    if (grupo.avisoLigadas) this.diario.info(grupo.avisoLigadas) // a linha só sai se o módulo pediu
  }
}
