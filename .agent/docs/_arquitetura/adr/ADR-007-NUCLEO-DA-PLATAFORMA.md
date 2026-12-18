# ADR-007 — Peças comuns na plataforma: a pasta `plataforma/nucleo/` liberada para a aplicação

- **Status:** Aceita em 2026-12-18 (decisão do dono do projeto na revisão da estrutura da `/v2`, decisão 1)
- **Módulos afetados:** `plataforma`; depois, `backup` e `fiscal` (fase 3 e 4 da refatoração) e todo módulo novo

## 1. Contexto

A revisão da estrutura da `/v2` (16/12/2026) achou as mesmas peças copiadas entre `backup` e `fiscal`: as portas `Relogio` e `Diario`, as implementações `RelogioDoSistema` e `DiarioPino`, o atalho `casoDeUso` dos `*.module.ts` e a lógica de "ligar ou desligar as tarefas agendadas no boot". As cópias já divergiram (o `Diario` do fiscal aceita dados extras, o do backup não), e a `cobranca` faria a terceira cópia.

Elas eram copiadas porque a regra `aplicacao-sem-infra` do dependency-cruiser só deixava a camada `aplicacao/` importar **dois arquivos** da plataforma (`erros/erro-de-negocio.ts` e `banco/unidade-de-trabalho.ts`), e um módulo não importa porta de outro (`so-pelo-index`). A regra do arquivo `.dependency-cruiser.cjs` proíbe acrescentar exceção sem ADR aprovada (regra `backend-architecture` §2.6).

## 2. Decisão

1. Nasce `apps/api/src/plataforma/nucleo/`, **só com interfaces e funções puras**: hoje `relogio.ts` (`agora`, `esperar`) e `diario.ts` (`info`, `aviso`, `erro`, com dados opcionais).
2. A regra `aplicacao-sem-infra` passa a aceitar `^src/plataforma/nucleo/` (além dos dois arquivos de antes).
3. Nova regra **`nucleo-puro`**: `nucleo/` não importa nada fora dele (nem Nest, nem pacote, nem outra pasta da plataforma). É ela que torna a liberação segura: o que a aplicação importa de lá nunca arrasta infraestrutura junto.
4. As implementações e as peças que usam Nest ficam **fora** do `nucleo/`, cada uma na pasta da plataforma do assunto dela:

   | Peça | Onde | Por que lá |
   |------|------|------------|
   | `RelogioDoSistema` | `plataforma/tempo/relogio-do-sistema.ts` | Lê a hora do sistema (efeito colateral); não é interface |
   | `DiarioPino` (recebe o nome do módulo) | `plataforma/logs/diario-pino.ts` | Depende do pino, junto do `logger.ts` |
   | `casoDeUso` | `plataforma/montagem/caso-de-uso.ts` | Devolve um `Provider` do Nest; só os `*.module.ts` usam |
   | `TarefasAgendadasNoBoot` | `plataforma/agendador/tarefas-agendadas-no-boot.ts` | Usa a porta `Agendador` e o ciclo de vida do Nest |

5. As regras de fronteira são conferidas pelo miniprojeto `apps/api/testes/fronteiras/` (`testes/fronteiras.test.ts`, casos 6 e 11).

## 3. Alternativas consideradas

| Alternativa | Por que foi descartada |
|-------------|------------------------|
| Manter uma cópia por módulo | As cópias já divergiram; cada módulo novo faz mais uma |
| Liberar `plataforma/` inteira para a aplicação | Deixaria um caso de uso importar banco, Nest ou o agendador sem a regra perceber |
| Liberar arquivo por arquivo (como o `erro-de-negocio`) | Cada porta comum nova pediria outra ADR; a pasta com a regra `nucleo-puro` dá a mesma garantia |
| Pôr `casoDeUso` e a classe base em `nucleo/` | Usam tipos do Nest e o agendador: quebrariam a `nucleo-puro` e trariam o Nest para a aplicação |

## 4. Consequências

- **Aceitas:** uma pasta a mais para conhecer; quem acrescenta algo ao `nucleo/` precisa manter o arquivo puro (o CI recusa se não for).
- **Efeitos:** os módulos passam a usar as peças comuns na fase 3 (`backup`) e na fase 4 (`fiscal`) da refatoração, apagando as cópias; nesta fase nenhum módulo muda. A regra `backend-architecture` §1 e §3 cita a pasta.

## 5. Como reverter

Tirar `^src/plataforma/nucleo/` do `pathNot` da `aplicacao-sem-infra` faz o CI apontar cada caso de uso que importa o `nucleo/`; as portas voltariam para `aplicacao/portas/` de cada módulo. Nenhuma rota, resposta ou dado depende desta decisão.
