# Backup — pendências de teste

> Organiza o que ainda precisa ser testado ou decidido no backup. Não é uma spec: não muda escopo nem código.
> Base: branch `feat/plataforma` (commit `40645d4`), levantado em 2026-12-08.
> Fontes: `.agent/docs/backup/SUMMARY.md`, `.agent/specs/backup/SPEC-07` a `09`, `.agent/docs/backup/ACORDO.md` (D-11) e os commits das branches `feat/backup` e `feat/plataforma`.

## Legenda

| Símbolo | Significado |
|---------|-------------|
| ✅ | Já coberto por teste automático que passa hoje |
| ⚠️ | Pendência de código ou de decisão, que eu consigo resolver aqui |
| 🔌 | Precisa de ambiente real (VPS, nginx, R2, PLAT-12) |
| 🧑 | Decisão ou ação que é sua |

---

## 1. Já coberto por testes automáticos ✅

Rodado hoje no `apps/api` (`npx vitest run`): **40 arquivos, 307 testes, todos passando**, com integração em PostgreSQL local. Também passam `tsc --noEmit` e a regra de fronteiras (168 módulos).

| Área | O que os testes cobrem | Onde |
|------|------------------------|------|
| Regras do envio | Ordem das checagens do envio, ciclo, direito ao backup, servidor atual | `backup/testes/decidir-envio`, `ciclo`, `direito-ao-backup`, `servidor-atual` |
| Casos de uso | Status, envio, confirmação, restauração, painel, eventos, download pelo suporte | `backup/testes/*.test.ts` |
| Infra | SQL das tabelas, R2 (com servidor falso), tarefas agendadas | `*.integracao.test.ts`, `armazenamento-r2.test.ts` |
| Rotas `/v2` | Autenticação, `X-ERP-Versao` obrigatório nas rotas do ERP | `backup/testes/rotas-v2.test.ts` |
| Contrato com o ERP | 50 gravações das 7 rotas antigas, conferidas contra o legado e contra o adaptador | `legado-erp/testes/contrato/backup/` |
| Schemas do legado | A cópia dos schemas bate com o legado | `legado-erp/testes/esquemas-do-legado.test.ts` |

---

## 2. Pendências de código e de decisão ⚠️ 🧑

| ID | Pendência | Origem | O que testar | Ação necessária |
|----|-----------|--------|--------------|-----------------|
| **A1** | Logs da restauração ("corrente com buraco" e "download emitido") não estão na `feat/plataforma` | Commit `8f5f062` (BKP-10), só na `feat/backup`. O `SUMMARY` ainda lista como pendência | Restaurar uma corrente com fragmento faltando e conferir se as duas linhas entram no diário | 🧑 Decidir se trazemos o `8f5f062` para a `feat/plataforma`. Depois, teste novo na mesma spec |
| **A2** | Conflito entre o ADR-003 e o SPEC-07 sobre a LIC-05 | ADR-003 (só na `feat/backup`) diz que a LIC-05 deixa de ser condição. O SPEC-07 ainda a exige em produção | Não há teste: é uma decisão documental | 🧑 Confirmar qual vale. Depois, atualizar o SPEC-07 com nota de revisão |
| **A3** | Gravações de contrato precisam ser reconferidas depois da atualização de segurança | Commit `d573ae2`. O `zod` novo pode mudar o texto de `detalhes` (ex.: `BACKUP_DADOS_INVALIDOS`) | `npx vitest run --project integracao src/modulos/legado-erp/testes/contrato/backup` depois da PLAT-12 | ⚠️ Rodar logo após a PLAT-12 (agendada para 2026-12-09). Se mudar, refazer só com aprovação |
| **A4** | Teste explícito da recusa de arquivo acima de 5 GB | D-11 (limite por envio, fora da série). O código recusa com "Arquivo acima do limite por envio.", mas não encontrei teste que confirme a recusa | Enviar um tamanho acima de `TAMANHO_MAXIMO_BYTES` e conferir o status e a mensagem do erro | ⚠️ Eu posso escrever esse teste. Não muda comportamento |

---

## 3. Dependem de ambiente real 🔌

| ID | Pendência | Pré-requisito | O que testar | Quem executa |
|----|-----------|---------------|--------------|--------------|
| **E1** | Ensaio da virada no nginx | PLAT-11 e nginx de teste | Virar e desvirar `/erp/backup/*` e `/backups/*` (diff do `rotas.conf`, PLAT-11 §10.2) | Você (VPS) ou agente com nginx de teste |
| **E2** | Ponta a ponta com o ERP | E1 | Envio real: pedido de URL, upload, confirmação e restauração, passando pelo nginx | Você, com um ERP de teste |
| **E3** | Armazenamento real no R2 | Credenciais do bucket | `npm run test:r2` com o bucket real | Você (credenciais) |
| **E4** | Tarefas agendadas | Nenhum (rodar a simulação) | `npm run backup:simular --workspace=apps/api`: conferir o que seria apagado **antes** de ligar `BACKUP_TAREFAS_ATIVAS=true` | Agente pode rodar; decisão de ligar é sua |
| **E5** | Virada com janela segura | E1 a E4 e Portão A | Evitar 00:45–01:30 (rotinas diárias). Checklist do SPEC-07 §9 | Você |
| **E6** | Sete dias de observação | Virada feita | Erros 5xx e p95 por rota com `infra/relatorios/chamadas-por-rota.mjs`, sem sinal de volta | Você confirma; agente prepara o relatório |
| **E7** | Remoção do backup no legado (BKP-08) | E6 concluída | `npm test` e `tsc` do legado passam; aviso de retenção por e-mail continua; sem referência a `StorageService` no legado | Agente, depois da confirmação |

Pré-requisitos do Portão A (SPEC-07 §8, todos ainda abertos): ERP enviando `X-ERP-Versao`, PLAT-10 (feita, falta aplicar na VPS), PLAT-11 (feita, falta aplicar na VPS), PLAT-12 (agendada), LIC-05 em produção, `api-nova` no ar na VPS e `.env` da VPS com as mesmas chaves do legado.

---

## 4. Ordem sugerida

1. **Decisões primeiro:** A1 e A2 (sem elas não dá para fechar o backup).
2. **Depois da PLAT-12 (2026-12-09):** A3, reconferir as gravações.
3. **Enquanto isso, sem ambiente real:** A4 (teste de limite) e E4 (simulação das tarefas).
4. **Com ambiente:** E1 e E2 (nginx e ponta a ponta), depois E3 (R2).
5. **Virada:** E5, depois E6.
6. **Depois de 7 dias:** E7.

---

## 5. Checklist

- [ ] A1 — decidir sobre o `8f5f062` e testar o diário da restauração
- [ ] A2 — decidir a LIC-05 (ADR-003 × SPEC-07) e registrar
- [ ] A3 — reconferir as 50 gravações depois da PLAT-12
- [ ] A4 — teste de recusa acima de 5 GB
- [ ] E1 — ensaio de virada e volta no nginx de teste
- [ ] E2 — envio ponta a ponta com o ERP de teste
- [ ] E3 — `test:r2` com o bucket real
- [ ] E4 — `backup:simular` conferido antes de ligar as tarefas
- [ ] E5 — virada na janela segura, com checklist do SPEC-07
- [ ] E6 — sete dias sem sinal de volta
- [ ] E7 — remoção do backup do legado (BKP-08)
