# Licença 10 — Chave para desligar as tarefas da licença no legado

| Campo        | Valor |
|--------------|-------|
| Status       | Concluída (2026-12-23) |
| Lugar        | Legado (`apps/server/src/features/cron/cron.service.ts`, `apps/server/.env.example`) |
| Fase         | 5 · Licença (bloco B) |
| Dependências | Nenhuma para construir |
| Bloqueia     | SPEC-12 |
| Referência   | [acordo](../../../docs/licenca/ACORDO.md) D-20; `cron.service.ts:108-110` (a chave igual do backup, `BACKUP_TAREFAS_NO_LEGADO`), `:112-131` (GC das sessões), `:133-146` (marcar vencidas); regra `strangler-migration` (o legado só recebe bug, segurança e o que a migração pede); exemplo: BKP-06 |

> **Revisão 1 (2026-12-23) — conferida contra o acordo §2.1.** A D-20 está fechada. Nenhuma mudança no desenho.

**Pré-requisitos pendentes:** nenhum. A chave só é usada na janela da virada (SPEC-12).

> **Chave (variável de ambiente):** um valor no `apps/server/.env` que liga ou desliga um trecho de código sem precisar de
> outro deploy. Aqui, `LICENCA_TAREFAS_NO_LEGADO=false` faz o legado parar de rodar as duas rotinas que passaram para o
> sistema novo (SPEC-09).

## 1. Objetivo

Permitir, na virada do ERP, desligar no legado as duas rotinas que o sistema novo passa a fazer (**limpar sessões mortas** e
**marcar licenças vencidas**), sem apagar o código. Assim as duas rotinas nunca rodam nos dois lados ao mesmo tempo, e a volta
é só trocar o valor da chave.

## 2. Escopo

**Dentro do escopo**
- Um getter `tarefasDaLicencaNoLegado`, igual ao `tarefasDeBackupNoLegado` (`cron.service.ts:108`): verdadeiro a não ser que a
  variável seja exatamente `false`.
- No `handleGarbageCollector` (`:112`), o bloco do `deletarSessoesInativas` só roda com a chave ligada. O
  `fecharBackupsPendurados` continua obedecendo só à chave do backup.
- No `handleDailyJobs` (`:133`), o passo "1. Marcar licenças vencidas" só roda com a chave ligada. Os outros passos (PIX,
  alertas por e-mail, fiscal, backup) não mudam.
- A variável documentada no `apps/server/.env.example`, com o comentário explicando quando desligar.

**Fora do escopo**
- O alerta de vencimento por e-mail (`:172-210`): continua no legado até a fase 2 (D-20).
- Apagar as rotinas: é a SPEC-15.

## 3. Arquivos afetados

| Arquivo | Ação | O quê |
|---------|------|-------|
| `apps/server/src/features/cron/cron.service.ts` | alterar | Getter e os dois `if` |
| `apps/server/.env.example` | alterar | `LICENCA_TAREFAS_NO_LEGADO=true` com comentário |
| `apps/server/test/cron/cron-licenca.test.ts` | criar | Testes da §10 (`node:test` com banco falso, como os outros testes do legado) |

## 4. Contrato da API

Nenhuma rota muda.

## 5. Dados e eventos

Nenhum dado novo. Com a chave desligada, o legado deixa de escrever em `licencas.status`, `licencas_historico` e
`licencas_sessoes` por essas duas rotinas (o sistema novo passa a escrever, SPEC-09).

## 6. Especificação técnica

- Valor padrão **ligado** (ausente = `true`): subir o legado sem a variável não muda nada em produção.
- Com a chave desligada, cada rotina escreve uma linha de log `debug` dizendo que foi pulada e por quê
  (`[GC] sessões da licença: desligado (LICENCA_TAREFAS_NO_LEGADO=false)`), para a observação da SPEC-12.
- A leitura é feita **a cada execução** (getter, não constante no construtor), como a do backup: trocar o `.env` e dar
  `pm2 reload` basta.

## 7. Decisões desta spec

1. Mesmo formato da chave do backup (texto `false` desliga; qualquer outro valor liga). Motivo: um jeito só de pensar nas duas.

## 8. Ajustes em outras specs

- SPEC-12 §6: o passo da virada inclui `LICENCA_TAREFAS_NO_LEGADO=false` no legado e `LICENCA_TAREFAS_ATIVAS=true` no sistema novo.

## 9. Critérios de aceite

- [x] Sem a variável, as duas rotinas rodam como hoje.
- [x] Com `false`, nenhuma das duas roda; as outras rotinas do cron continuam.
- [x] `npx tsc --noEmit -p apps/server/tsconfig.json` sem erro; `npm test --workspace=apps/server` verde.
- [x] A variável está no `.env.example` com o comentário.

## 10. Casos de teste

**`cron-licenca.test.ts`**
1. Sem `LICENCA_TAREFAS_NO_LEGADO` → `deletarSessoesInativas` e `marcarLicencasVencidasBatch` são chamados.
2. Com `false` → nenhum dos dois é chamado; o `fecharBackupsPendurados` continua obedecendo à `BACKUP_TAREFAS_NO_LEGADO`.
3. Com `false` → o envio de alertas de vencimento continua sendo chamado.
4. Com `true` (texto) → as duas rodam.

## 11. Notas de revisão (2026-12-23)

1. Igual ao desenho: um getter e os dois `if`. O corpo das duas rotinas não mudou (só ganhou um nível de recuo).
2. O banco falso dos testes do legado (`prisma-falso.ts`) ganhou o operador `lte` e o `licencaHistorico.createMany`: sem eles, o alerta de
   vencimento e o histórico falhavam dentro do `try/catch` do cron e o teste não perceberia.
3. Os testes conferem o **efeito** no banco falso (sessão apagada, status, histórico, e-mail) em vez de espiar as funções: `import` de função
   não dá para trocar com o `node:test` sem mexer no código do legado.
4. As linhas "desligado" são `debug`, como a spec pede. Confirmar na SPEC-12 se o `pm2 logs` da VPS mostra esse nível.
