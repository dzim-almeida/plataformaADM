// ============================================================================
// A porta Diario (plataforma/nucleo/diario.ts) escrevendo no log da API (pino,
// uma linha JSON por evento). É por aqui que o "pm2 logs" mostra o que as
// tarefas e os casos de uso fizeram.
//
// Implementação ÚNICA para todos os módulos (antes havia uma cópia em
// backup/infra e outra em fiscal/infra, com o nome do módulo fixo). Agora quem
// cria diz de qual módulo é: new DiarioPino(logger, 'backup').
// ============================================================================
import type { Logger } from 'pino' // só o tipo do logger do pino
import type { DadosDoDiario, Diario } from '../nucleo/diario' // o formato que esta classe precisa cumprir

// "implements Diario" faz o compilador conferir que a classe tem info, aviso e erro.
export class DiarioPino implements Diario {
  // O logger "filho", que carimba toda linha com o nome do módulo.
  private readonly logger: Logger

  // "logger" é o logger da API (token LOGGER); "modulo" é o nome que vai em toda linha (ex.: 'fiscal').
  constructor(logger: Logger, modulo: string) {
    // "child" cria um logger que acrescenta { modulo: '...' } a toda linha (fácil de filtrar no log).
    this.logger = logger.child({ modulo })
  }

  // Linha de nível "info". Sem "dados", vai um objeto vazio (o pino pede o objeto antes da mensagem).
  info(mensagem: string, dados: DadosDoDiario = {}) {
    this.logger.info(dados, mensagem) // no pino, primeiro os campos extras e depois o texto
  }

  // Linha de nível "warn" (aviso).
  aviso(mensagem: string, dados: DadosDoDiario = {}) {
    this.logger.warn(dados, mensagem) // mesmo formato da linha de info, com outro nível
  }

  // Linha de nível "error".
  erro(mensagem: string, dados: DadosDoDiario = {}) {
    this.logger.error(dados, mensagem) // mesmo formato, nível de erro
  }
}
