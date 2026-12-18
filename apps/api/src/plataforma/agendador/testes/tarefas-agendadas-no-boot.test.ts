// Testes da classe base que liga ou desliga as tarefas agendadas no boot (ADR-007 da arquitetura).
// Sem banco: o agendador e o diário são versões em memória que só anotam o que receberam.
import { describe, it, expect } from 'vitest' // ferramentas do Vitest
import { TarefasAgendadasNoBoot, type GrupoDeTarefas } from '../tarefas-agendadas-no-boot' // a peça testada
import type { Agendador, TarefaAgendada } from '../agendador' // a porta do agendador
import type { Diario } from '../../nucleo/diario' // a porta do diário

// Agendador em memória: anota, em ordem, cada "registrar" e cada "remover".
class AgendadorEmMemoria implements Agendador {
  chamadas: string[] = [] // ex.: ['registrar a', 'remover b']
  async registrar(tarefa: TarefaAgendada) { this.chamadas.push(`registrar ${tarefa.nome}`) } // anota o registro
  async remover(nome: string) { this.chamadas.push(`remover ${nome}`) } // anota a remoção
}

// Diário em memória: guarda as linhas de info (as únicas que a classe base escreve).
class DiarioEmMemoria implements Diario {
  linhas: string[] = [] // as mensagens, em ordem
  info(mensagem: string) { this.linhas.push(mensagem) } // anota a linha
  aviso() {} // a classe base não usa
  erro() {} // a classe base não usa
}

// Uma tarefa de teste: o "executar" não faz nada (o teste não roda as tarefas).
const tarefa = (nome: string): TarefaAgendada => ({ nome, cron: '* * * * *', executar: async () => {} })

// Uma classe filha de teste: os grupos vêm de fora, para cada teste escolher os seus.
class TarefasDeTeste extends TarefasAgendadasNoBoot {
  constructor(agendador: Agendador, diario: Diario, private readonly lista: GrupoDeTarefas[]) {
    super(agendador, diario) // entrega agendador e diário à classe base
  }
  protected grupos() { return this.lista } // os grupos que o teste passou
}

// Monta a classe de teste, roda o "boot" e devolve o que o agendador e o diário anotaram.
async function rodarBoot(grupos: GrupoDeTarefas[]) {
  const agendador = new AgendadorEmMemoria() // agendador novo, sem anotações
  const diario = new DiarioEmMemoria() // diário novo, sem linhas
  await new TarefasDeTeste(agendador, diario, grupos).onApplicationBootstrap() // o que o Nest chamaria no boot
  return { chamadas: agendador.chamadas, linhas: diario.linhas } // o resultado para o teste conferir
}

describe('TarefasAgendadasNoBoot', () => {
  it('1. grupo LIGADO: registra cada tarefa, na ordem, e escreve o aviso de ligado', async () => {
    const resultado = await rodarBoot([
      { tarefas: [tarefa('x.a'), tarefa('x.b')], ligadas: true, avisoLigadas: '[x] LIGADAS', avisoDesligadas: '[x] DESLIGADAS' },
    ])
    expect(resultado.chamadas).toEqual(['registrar x.a', 'registrar x.b']) // as duas, na ordem
    expect(resultado.linhas).toEqual(['[x] LIGADAS']) // só o aviso de ligado
  })

  it('2. grupo DESLIGADO: REMOVE a agenda de cada tarefa (não só deixa de registrar) e escreve o aviso de desligado', async () => {
    const resultado = await rodarBoot([
      { tarefas: [tarefa('x.a'), tarefa('x.b')], ligadas: false, avisoLigadas: '[x] LIGADAS', avisoDesligadas: '[x] DESLIGADAS' },
    ])
    expect(resultado.chamadas).toEqual(['remover x.a', 'remover x.b']) // remove as duas agendas
    expect(resultado.linhas).toEqual(['[x] DESLIGADAS']) // só o aviso de desligado
  })

  it('3. sem aviso definido, não escreve nada no diário (ex.: a vigia do token desligada)', async () => {
    const resultado = await rodarBoot([
      { tarefas: [tarefa('x.a')], ligadas: false }, // desligado, sem aviso
      { tarefas: [tarefa('x.b')], ligadas: true }, //  ligado, sem aviso
    ])
    expect(resultado.chamadas).toEqual(['remover x.a', 'registrar x.b']) // o agendador recebe as duas
    expect(resultado.linhas).toEqual([]) // nenhuma linha no diário
  })

  it('4. grupos independentes: um desligado não impede o seguinte de ligar, e a ordem da lista é respeitada', async () => {
    const resultado = await rodarBoot([
      { tarefas: [tarefa('x.a')], ligadas: false, avisoDesligadas: 'a desligada' }, // primeiro grupo, desligado
      { tarefas: [tarefa('x.b')], ligadas: true, avisoLigadas: 'b ligada' }, //       segundo grupo, ligado
    ])
    expect(resultado.chamadas).toEqual(['remover x.a', 'registrar x.b']) // na ordem da lista
    expect(resultado.linhas).toEqual(['a desligada', 'b ligada']) // um aviso por grupo, na mesma ordem
  })

  it('5. registra a tarefa inteira (nome, cron, limite e executar) sem mudar nada', async () => {
    const recebidas: TarefaAgendada[] = [] // o que o agendador recebeu
    const agendador: Agendador = { registrar: async t => { recebidas.push(t) }, remover: async () => {} } // agendador que guarda a tarefa
    const original: TarefaAgendada = { nome: 'x.a', cron: '15 8 * * *', limiteEmSegundos: 60, executar: async () => {} } // tarefa completa
    await new TarefasDeTeste(agendador, new DiarioEmMemoria(), [{ tarefas: [original], ligadas: true }]).onApplicationBootstrap() // boot
    expect(recebidas).toEqual([original]) // a mesma tarefa, com todos os campos
    expect(recebidas[0]!.executar).toBe(original.executar) // e a MESMA função de executar
  })
})
