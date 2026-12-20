// ============================================================================
// Logger do sistema novo: pino, escrevendo uma linha JSON por evento (acordo D-05).
// JSON porque dá para filtrar e somar com ferramentas (ex.: o relatório da PLAT-08),
// em vez de procurar texto solto no meio do log.
// ============================================================================
import { LoggerService } from '@nestjs/common'
import pino, { type DestinationStream, type Logger } from 'pino'
import type { Configuracao } from '../config/configuracao'
import type { DadosDoDiario, Diario } from '../nucleo/diario' // o formato que esta classe precisa cumprir

// ----------------------------------------------------------------------------
// Parte 1. O logger pino da API e o adaptador para o log do Nest.
// ----------------------------------------------------------------------------
// Nome pelo qual os outros arquivos pedem o logger ao Nest.
export const LOGGER = Symbol('Logger')

// Cria o logger. O "destino" só é passado nos testes (para ler o que foi escrito);
// em produção as linhas vão para a saída padrão, que o PM2 grava em arquivo.
export function criarLogger(config: Pick<Configuracao, 'LOG_NIVEL'>, destino?: DestinationStream): Logger {
  const opcoes: pino.LoggerOptions = {
    level: config.LOG_NIVEL,
    base: { servico: 'api-nova' },          // toda linha diz de qual processo veio
    timestamp: pino.stdTimeFunctions.isoTime, // data legível: "2026-12-01T10:00:00.000Z"
    // Segurança extra: se alguém registrar os cabeçalhos por engano, estes saem apagados.
    redact: ['req.headers.authorization', 'req.headers.cookie', 'headers.authorization', 'headers.cookie'],
  }
  return destino ? pino(opcoes, destino) : pino(opcoes)
}

// O Nest tem o próprio jeito de escrever log (mensagens de boot, de erro...).
// Esta classe repassa tudo para o pino, para TODO o log sair em JSON.
export class LoggerDoNest implements LoggerService {
  constructor(private readonly logger: Logger) {}

  // O Nest manda o "contexto" (ex.: "RoutesResolver") como último parâmetro.
  private contexto(extras: unknown[]): string | undefined {
    const ultimo = extras[extras.length - 1]
    return typeof ultimo === 'string' ? ultimo : undefined
  }

  log(mensagem: unknown, ...extras: unknown[]) {
    this.logger.info({ contexto: this.contexto(extras) }, String(mensagem))
  }

  error(mensagem: unknown, ...extras: unknown[]) {
    // No erro, o Nest manda a pilha (stack) antes do contexto.
    const pilha = typeof extras[0] === 'string' && extras.length > 1 ? extras[0] : undefined
    this.logger.error({ contexto: this.contexto(extras), pilha }, String(mensagem))
  }

  warn(mensagem: unknown, ...extras: unknown[]) {
    this.logger.warn({ contexto: this.contexto(extras) }, String(mensagem))
  }

  debug(mensagem: unknown, ...extras: unknown[]) {
    this.logger.debug({ contexto: this.contexto(extras) }, String(mensagem))
  }

  verbose(mensagem: unknown, ...extras: unknown[]) {
    this.logger.trace({ contexto: this.contexto(extras) }, String(mensagem))
  }
}

// ----------------------------------------------------------------------------
// Parte 2. DiarioPino: a porta Diario escrevendo neste logger (antes em diario-pino.ts).
// ----------------------------------------------------------------------------
// ============================================================================
// A porta Diario (plataforma/nucleo/diario.ts) escrevendo no log da API (pino,
// uma linha JSON por evento). É por aqui que o "pm2 logs" mostra o que as
// tarefas e os casos de uso fizeram.
//
// Implementação ÚNICA para todos os módulos (antes havia uma cópia em
// backup/infra e outra em fiscal/infra, com o nome do módulo fixo). Agora quem
// cria diz de qual módulo é: new DiarioPino(logger, 'backup').
// ============================================================================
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
