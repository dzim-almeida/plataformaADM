# Licença 09 — Tarefas agendadas da licença (desligadas por padrão)

| Campo        | Valor |
|--------------|-------|
| Status       | Concluída (2026-12-23) |
| Lugar        | Sistema novo (`modulos/licenca/aplicacao/tarefas/`, `infra/tarefas-agendadas.ts`) |
| Fase         | 5 · Licença (bloco B) |
| Dependências | SPEC-07; PLAT-05 (agendador pg-boss) |
| Bloqueia     | SPEC-12 |
| Referência   | [acordo](../../../docs/licenca/ACORDO.md) D-20; `apps/server/src/features/cron/cron.service.ts:112-146`; `licenca-sessao.repository.ts:98-125`; `licenca.repository.ts:410`; regra `backend-architecture` §5 (tarefa é do módulo dono; `TarefasAgendadasNoBoot`); exemplo: BKP-04 |

> **Revisão 1 (2026-12-23) — conferida contra o acordo §2.1.** A D-20 está fechada (tarefas desligadas por padrão) e o desenho não muda.
> Só fica explícito o efeito no guard global: ver a §6.

**Pré-requisitos pendentes:** nenhum para construir. Ligar é na janela da virada (SPEC-12), junto com a SPEC-10 no legado.

> **Tarefa agendada:** código que roda sozinho num horário (a cada 10 minutos, todo dia à 01:00). O **pg-boss** guarda a agenda
> no PostgreSQL e garante que cada execução roda **uma vez**, mesmo com dois processos da API ligados.

## 1. Objetivo

Trazer para o módulo licença as duas rotinas do `features/cron` que são dela: **marcar licenças vencidas** (todo dia) e **limpar
sessões mortas** (a cada 10 minutos). Nascem desligadas (`LICENCA_TAREFAS_ATIVAS=false`).

## 2. Escopo

**Dentro do escopo**
- `MarcarLicencasVencidas`: mesma regra de `marcarLicencasVencidasBatch` (`licenca.repository.ts:410`).
- `LimparSessoesMortas`: apaga sessões sem heartbeat há mais de 10 minutos e recalcula `totalUsuarios` das licenças afetadas
  (`deletarSessoesInativas`, `licenca-sessao.repository.ts:98`).
- Registro no pg-boss pelo `TarefasAgendadasNoBoot` da plataforma, com os mesmos horários do legado.

**Fora do escopo**
- Alerta de vencimento por e-mail (`cron.service.ts:172-210`): fica no legado até a fase 2 (D-20).
- Rotinas de cobrança, fiscal e backup do mesmo `cron.service.ts`.

## 3. Arquivos afetados

| Arquivo | Ação | O quê |
|---------|------|-------|
| `licenca/aplicacao/tarefas/marcar-licencas-vencidas.ts` | criar | Caso de uso |
| `licenca/aplicacao/tarefas/limpar-sessoes-mortas.ts` | criar | Caso de uso |
| `licenca/aplicacao/portas/licencas-do-erp.ts` | alterar | `marcarVencidasAte(agora)` (grava também o histórico), `apagarSessoesMortas(agora)` (devolve os ids das licenças afetadas), `recalcularTotalUsuarios(ids)` |
| `licenca/infra/legado/licencas-do-erp-sql.ts` | alterar | O SQL dos três métodos |
| `licenca/infra/tarefas-agendadas.ts` | criar | Estende `TarefasAgendadasNoBoot`; nomes `licenca.limpar-sessoes` (`*/10 * * * *`) e `licenca.marcar-vencidas` (`0 1 * * *`, fuso de São Paulo) |
| `licenca/config.ts` | alterar | `LICENCA_TAREFAS_ATIVAS` (`booleano`, padrão `false`) |
| `licenca/testes/aplicacao/tarefas.test.ts` | criar | Portas em memória |
| `licenca/testes/infra/tarefas.integracao.test.ts` | criar | PostgreSQL real e pg-boss |

## 4. Contrato da API

Nenhuma rota.

## 5. Dados e eventos

Escreve no `public` (D-02): `licencas.status = 'VENCIDA'` e `atualizadoEm`; insere em `licencas_historico`; apaga em `licencas_sessoes`; recalcula
`licencas."totalUsuarios"`. Sem evento (D-06): quando houver barramento, `MarcarLicencasVencidas` publica `LicencaStatusAlterado`.

## 6. Especificação técnica

- **Marcar vencidas** (cópia de `marcarLicencasVencidasBatch`, `licenca.repository.ts:410-440`): licenças com status `ATIVA` ou
  `AGUARDANDO` e `dataVencimento < agora` viram `VENCIDA`, **sem olhar `carenciaAte`** (a carência é aplicada na leitura: o
  conectar e o validar aceitam `VENCIDA` com carência). Para cada uma, uma linha em `licencas_historico` com `tipo = 'VENCIMENTO'`,
  a `chaveAtivacao` da licença e a observação `Licença expirada automaticamente pelo sistema`. Tudo numa transação.
- **Limpar sessões:** o recálculo do `totalUsuarios` conta **todas** as sessões que sobraram (como o legado, `licenca-sessao.repository.ts:117`),
  e não só as vivas.
- **Efeito no guard global (SPEC-03):** marcar `VENCIDA` não muda o que o guard responde. Uma licença `ATIVA` com a data vencida já recebe
  `403 LICENCA_VENCIDA`, e a carência já vale só nas rotas com `@PermiteCarencia()`. A tarefa não limpa o cache de fatos: não precisa.
- Desligada (`LICENCA_TAREFAS_ATIVAS=false`): a agenda é **removida** do pg-boss no boot, não só deixa de ser registrada
  (regra `backend-architecture` §5).
- Cada execução escreve no diário quantas licenças marcou e quantas sessões apagou.

## 7. Decisões desta spec

1. Horário da rotina diária: 01:00 no fuso de São Paulo. O `@Cron('0 1 * * *')` do legado roda no fuso do servidor; se a VPS
   estiver em UTC, o horário real muda 3 horas. **Confirmar o fuso da VPS** na virada (anotado na SPEC-12).

## 8. Ajustes em outras specs

Nenhum.

## 9. Critérios de aceite

- [x] Com `LICENCA_TAREFAS_ATIVAS=false`, nenhuma agenda `licenca.*` existe no pg-boss depois do boot.
- [x] Com `true`, as duas agendas existem com os crons da §3.
- [x] Os casos da §10 passam.

## 10. Casos de teste

**`tarefas.test.ts`**
1. Licença `ATIVA` vencida ontem → marcada, com uma linha `VENCIMENTO` no histórico; vencendo amanhã → não.
2. Licença sem `dataVencimento` → nunca marcada.
3. `AGUARDANDO` vencida → marcada; `SUSPENSA` vencida → não; `ATIVA` vencida **com** carência até amanhã → marcada (regra do legado).
4. Sessão de 11 minutos apagada; de 9 minutos fica; `totalUsuarios` recalculado só nas licenças afetadas.

**`tarefas.integracao.test.ts`**
5. As duas tarefas rodam contra o `public` semeado e gravam o esperado.
6. Boot com tarefas desligadas remove uma agenda que existia.

## 11. Notas de revisão (2026-12-23)

1. **Travas em ordem:** as duas tarefas trancam várias licenças de uma vez, sempre em ordem de `id`. Às 01:00 elas rodam juntas; sem a ordem,
   poderiam ficar uma esperando a outra (*deadlock*).
2. **Heartbeat no meio da limpeza (melhor que o legado):** a sessão só é apagada depois de trancar a licença e conferir a hora de novo. Um
   caixa que volta a bater naquele instante não perde a vaga (teste 5c). Por isso `apagarSessoesMortas` devolve `{ apagadas, licencas }`.
3. **Diário a cada execução, mesmo com zero:** a linha prova que a tarefa rodou, que é o que se observa na virada. São 6 linhas por hora.
4. As tarefas ficam no `LicencaDoErpModule`, e não no `LicencaModule`, para o fiscal e o backup não dependerem delas.
5. **Atenção na virada (SPEC-12):** com as tarefas ligadas nos dois sistemas, o histórico pode ganhar linhas repetidas. Desligar no legado
   (`LICENCA_TAREFAS_NO_LEGADO=false`) antes de ligar aqui.
