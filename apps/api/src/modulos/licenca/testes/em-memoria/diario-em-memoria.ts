// Um diário (log) que só guarda as linhas numa lista, para o teste ler o que a tarefa escreveu.
import type { DadosDoDiario, Diario } from '../../../../plataforma/nucleo/diario'

export class DiarioEmMemoria implements Diario {
  linhas: { mensagem: string; dados?: DadosDoDiario }[] = []
  info(mensagem: string, dados?: DadosDoDiario) { this.linhas.push({ mensagem, dados }) }
  aviso(mensagem: string, dados?: DadosDoDiario) { this.info(mensagem, dados) }
  erro(mensagem: string, dados?: DadosDoDiario) { this.info(mensagem, dados) }
}
