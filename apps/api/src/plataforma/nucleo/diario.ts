// ============================================================================
// Porta comum: o "diário" (log) dos casos de uso e das tarefas (ADR-007 da arquitetura).
//
// A camada "aplicacao" não pode importar o logger da plataforma (regra de
// fronteira): é por aqui que os casos de uso e as tarefas agendadas avisam o
// suporte do que fizeram, do que ficou para trás e do que deu errado.
//
// É a versão do fiscal (com "dados" opcionais), que cobre a do backup: quem só
// passa a mensagem continua funcionando igual.
//
// Os "dados" NUNCA levam senha, token, chave de ativação, CNPJ/CPF inteiro, XML
// fiscal nem corpo de webhook (regra backend-architecture §6).
// ============================================================================

// Informações extras de uma linha do diário: um objeto com nomes de campo e valores quaisquer.
export type DadosDoDiario = Record<string, unknown>

// O formato que toda implementação do diário precisa ter.
export interface Diario {
  // Algo normal que vale registrar (ex.: "tarefa LIGADA", "3 envios fechados").
  info(mensagem: string, dados?: DadosDoDiario): void
  // Algo estranho, mas que não impediu o trabalho (ex.: uma transição recusada).
  aviso(mensagem: string, dados?: DadosDoDiario): void
  // Algo que deu errado e alguém precisa conferir.
  erro(mensagem: string, dados?: DadosDoDiario): void
}
