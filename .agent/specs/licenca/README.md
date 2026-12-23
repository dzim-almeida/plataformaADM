# Specs da Licença (`licenca`) — plataformaADM

Migração da licença (chave de ativação, conexão do ERP, vagas, heartbeat, validação, token, gestão pelo painel) do legado
(`features/dispositivos/`, `features/erp/erp-licenca.controller.ts`, `core/guards/erp-licenca.guard.ts`, trechos de
`features/cron/` e de `packages/database`) para `apps/api/src/modulos/licenca/`, com as rotas antigas atendidas pelo
`legado-erp`. Fase **5 · Licença**, camada **Núcleo**.

> **Revisão 0 (2026-12-23) — série escrita de uma vez, para revisão do dono no fim** (como a do backup). As 16 specs estão em
> **Backlog**. A [ADR-001 da licença](../../docs/licenca/adr/ADR-001-CONSTRUIR-ANTES-DA-FASE-4.md) está aceita.
>
> **Revisão 1 (2026-12-23):** SPEC-02 a SPEC-16 alinhadas às decisões fechadas ([acordo](../../docs/licenca/ACORDO.md) §2.1). Perguntas que
> sobraram: acordo §6. **Nenhuma pergunta está aberta.** Pela D-19, **o painel (SPEC-13 e
> SPEC-14) está parado** até as fases 2 e 6, e a SPEC-15 tem duas partes.
>
> **Aviso sobre nomes:** "LIC-05", "LIC-06" e "LIC-09" são as **correções antigas do legado** (branch `fix/licenca-seguranca`,
> PR #3). Nesta série elas aparecem como "LIC-05 do legado". As specs novas são "SPEC-NN" (acordo D-17).

## 1. Mapa das specs

| Spec | Arquivo | Lugar | Bloco | Situação | O que entrega |
|------|---------|-------|-------|----------|---------------|
| SPEC-01 | [`SPEC-01-OBTER-DIREITOS-LICENCA.md`](./completed/SPEC-01-OBTER-DIREITOS-LICENCA.md) | Sistema novo | A | Concluída (2026-12-23) | `obterDireitos(licencaId)` no `index.ts`, lendo o `public` |
| SPEC-02 | [`SPEC-02-CONSUMIDORES-USAM-DIREITOS-LICENCA.md`](./completed/SPEC-02-CONSUMIDORES-USAM-DIREITOS-LICENCA.md) | Sistema novo (fiscal e backup) | A | Concluída (2026-12-23) | Fiscal e backup sem SQL nas tabelas da licença; `assumirServidorSeVazio` passa para a licença |
| SPEC-03 | [`SPEC-03-GUARDA-DA-LICENCA-V2-LICENCA.md`](./completed/SPEC-03-GUARDA-DA-LICENCA-V2-LICENCA.md) | Sistema novo (licença, fiscal e backup) | A | Concluída (2026-12-23) | Guard global no módulo licença: única autorização do ERP no `/v2` (**S2**) |
| SPEC-04 | [`SPEC-04-CONTRATO-LICENCA.md`](./completed/SPEC-04-CONTRATO-LICENCA.md) | Sistema novo (testes) | B | Concluída (2026-12-23) | Gravações das 10 rotas antigas da licença (5 + 5 gêmeas) e coringa de JWT |
| SPEC-05 | [`SPEC-05-DOMINIO-LICENCA.md`](./completed/SPEC-05-DOMINIO-LICENCA.md) | Sistema novo | B | Concluída (2026-12-23) | Regras puras: acesso, carência, vencimento, vagas, chave de 128 bits (**S1**), validade do token |
| SPEC-06 | [`SPEC-06-CASOS-DE-USO-ERP-LICENCA.md`](./completed/SPEC-06-CASOS-DE-USO-ERP-LICENCA.md) | Sistema novo | B | Concluída (2026-12-23) | Conectar, validar, heartbeat, desconectar e chave pública, com portas em memória |
| SPEC-07 | [`SPEC-07-INFRA-V2-ERP-LICENCA.md`](./completed/SPEC-07-INFRA-V2-ERP-LICENCA.md) | Sistema novo | B | Concluída (2026-12-23) | SQL no `public` com a trava das vagas, assinatura RS256 (**S3**), 5 rotas `/v2/erp/*` com limite (**S6**) |
| SPEC-08 | [`SPEC-08-LEGADO-ERP-LICENCA.md`](./completed/SPEC-08-LEGADO-ERP-LICENCA.md) | Sistema novo (`legado-erp`) | B | Concluída (2026-12-23) | Rotas antigas da licença no formato antigo, gravações verdes |
| SPEC-09 | [`SPEC-09-TAREFAS-LICENCA.md`](./completed/SPEC-09-TAREFAS-LICENCA.md) | Sistema novo | B | Concluída (2026-12-23) | Marcar vencidas e limpar sessões mortas no pg-boss, desligadas |
| SPEC-10 | [`SPEC-10-CHAVE-TAREFAS-LEGADO-LICENCA.md`](./completed/SPEC-10-CHAVE-TAREFAS-LEGADO-LICENCA.md) | Legado | B | Concluída (2026-12-23) | `LICENCA_TAREFAS_NO_LEGADO` |
| SPEC-11 | [`SPEC-11-CHAVE-FORTE-LEGADO-LICENCA.md`](./completed/SPEC-11-CHAVE-FORTE-LEGADO-LICENCA.md) | Legado | B | Concluída (2026-12-23) | Um gerador só de chave de 128 bits nas 3 criações de licença (**S1**) |
| SPEC-12 | [`SPEC-12-VIRADA-ERP-LICENCA.md`](./SPEC-12-VIRADA-ERP-LICENCA.md) | Infra (dono) | B | Backlog | Virada das rotas do ERP, volta e semana de observação |
| SPEC-13 | [`SPEC-13-GESTAO-PAINEL-LICENCA.md`](./SPEC-13-GESTAO-PAINEL-LICENCA.md) | Sistema novo | C | Backlog (**parada**, D-19) | Ações do admin: `/v2/licencas` e as rotas antigas do painel |
| SPEC-14 | [`SPEC-14-VIRADA-PAINEL-LICENCA.md`](./SPEC-14-VIRADA-PAINEL-LICENCA.md) | Infra (dono) | C | Backlog (**parada**, D-19) | Virada das rotas do painel, volta e observação |
| SPEC-15 | [`SPEC-15-REMOCAO-LEGADO-LICENCA.md`](./SPEC-15-REMOCAO-LEGADO-LICENCA.md) | Legado | D | Backlog | Apaga do legado o que virou: parte 1 (ERP), parte 2 (painel). O `conectar` do login fica (D-18) |
| SPEC-16 | [`SPEC-16-SCHEMA-PROPRIO-LICENCA.md`](./SPEC-16-SCHEMA-PROPRIO-LICENCA.md) | Sistema novo | D | Backlog (**bloqueada**) | Tabelas no schema `licenca` com migração |

> Spec concluída: o link passa a ser `./completed/SPEC-NN-....md` e a situação, `Concluída (AAAA-MM-DD)`.

## 2. Dependências

```mermaid
graph TD
    EMB([Embrião · hwidRevogado]) --> S01
    S01[01 · obterDireitos] --> S02[02 · Fiscal e backup usam]
    S02 --> S03[03 · Guard global da licença · S2]
    S01 --> S05[05 · Domínio]
    LIC05([LIC-05, 06 e 09 do legado na develop]) --> S04[04 · Gravações de contrato]
    S05 --> S06[06 · Casos de uso do ERP]
    S06 --> S07[07 · Infra e /v2 do ERP]
    S03 --> S07
    S07 --> S08[08 · legado-erp]
    S04 --> S08
    S07 --> S09[09 · Tarefas]
    S08 --> S12[12 · Virada do ERP]
    S09 --> S12
    S10[10 · Chave das tarefas no legado] --> S12
    PORTAO([Portão A]) --> S12
    FISC([Fiscal estável em produção]) --> S12
    S11[11 · Chave forte no legado · S1]
    ERPCH([Teste da chave longa numa loja]) -->|antes da produção| S11
    S07 --> S13[13 · Gestão pelo painel]
    S13 --> S14[14 · Virada do painel]
    S12 -->|7 dias estáveis| S15[15 · Remoção do legado]
    S14 -->|7 dias estáveis · só a parte 2| S15
    FASE2([Fase 2 · comunicação]) --> S13
    FASE6 --> S13
    NGINX([P-04 · nginx real versionado]) --> S12
    PORTAO --> S14
    S15 --> S16[16 · Schema próprio]
    FASE6([Fase 6 · cobrança]) --> S16
    FASE4([Fase 4 · identidade]) --> S16
```

**Ordem recomendada:** 01 → 02 → 03 (bloco A, pode ir a produção sozinho) → 04 e 05 em paralelo → 06 → 07 → 08 → 09 → 10 →
12 (virada do ERP) → 15 parte 1. Depois das fases 2 e 6: 13 → 14 → 15 parte 2. Por fim, a 16. A SPEC-11 é independente e está liberada (P-01)
assim que o formato da SPEC-05 estiver pronto.
O motivo de cada mudança em relação à ordem sugerida pelo dono está no [roteiro](./ROTEIRO-IMPLEMENTACAO.md) §1.

**Pré-requisitos pendentes de outros módulos** (cada spec repete os dela no cabeçalho):

| Pré-requisito | Situação em 2026-12-23 | Bloqueia |
|---------------|------------------------|----------|
| ADR-001 da licença aceita (construir antes da fase 4) | Aceita em 2026-12-23 | — |
| Respostas das P-01 a P-13 (acordo §6) | Respondidas em 2026-12-23 | — |
| P-04: o dono enviar o nginx real da VPS | Decidido; falta enviar | SPEC-12, SPEC-14 |
| D-18 e D-19 | Respondidas em 2026-12-23 | — |
| Portão A (ERP mandando `X-ERP-Versao`) | Fechado: o ERP ainda não manda | SPEC-12, SPEC-14 |
| Fiscal estável em produção pela rota nova | Em produção (emissão pela NotaBig); data da virada a confirmar pelo dono | SPEC-02 (janela própria), SPEC-12 |
| Backup virado (BKP-07) | Não virado | Nada: a SPEC-02 só troca o adaptador; os contratos do backup precisam continuar verdes |
| LIC-05, 06 e 09 do legado em produção no projeto real (`aalan-big`) | Não confirmado | SPEC-12 (D-22) |
| Fase 2 (comunicação) e barramento de eventos na plataforma | Não existem | SPEC-13 e SPEC-14 (D-19); os e-mails da licença ficam no legado (D-06) |
| Fase 4 (identidade e catálogo) | Não iniciada | SPEC-15 (parcial), SPEC-16 |
| Fase 6 (cobrança) | Não iniciada | SPEC-13 e SPEC-14 (D-19), ouvinte de `PagamentoConfirmado`, SPEC-16 |
| Teste da chave de 38 caracteres numa loja (P-01) | A fazer | Só o deploy da SPEC-11 |

## 3. Roteamento por tarefa

| Preciso... | Spec | Seção |
|------------|------|-------|
| Saber o que outro módulo pode perguntar à licença | 01 | §6.1 |
| Entender a regra dos módulos liberados (base, plano, extras) | 01 | §6.2 |
| Trocar o SQL de licença do fiscal ou do backup | 02 | §6 |
| Entender por que o `/v2` recusa uma licença revogada (S2) | 03 | §6 |
| Dispensar uma rota do guard ou aceitar carência | 03 §6 · 07 §4 | — |
| Ver o texto da mensagem única de cada código | 05 | §6.6 |
| Gravar ou regravar um contrato da licença | 04 | §6 |
| Mudar a regra de quem pode conectar | 05 | §6.1 |
| Mudar a janela das vagas ou o limite | 05 | §6.3 |
| Mudar a chave de ativação (S1) | 05 §6.4 · 11 | — |
| Mudar a validade do token | 05 | §6.5 |
| Entender a ordem das checagens do conectar | 06 | §6.2 |
| Mexer na trava das vagas (`FOR UPDATE`) | 07 | §6.1 |
| Mexer na assinatura do token ou nas chaves RSA (S3) | 07 | §6.2 |
| Mudar o limite de tentativas (S6) | 07 | §6.4 |
| Entender por que uma rota antiga responde diferente do `/v2` | 08 | §4 |
| Ligar ou desligar as tarefas | 09 §6 · 10 | — |
| Virar ou desvirar a licença | 12 · 14 | §6 |
| Saber o que fica no legado depois da série | 15 | §2 |

## 4. Roteamento por arquivo

| Arquivo | Spec |
|---------|------|
| `apps/api/src/modulos/licenca/index.ts` | 01, 02, 03, 07 |
| `apps/api/src/modulos/licenca/aplicacao/portas/leitura-da-licenca.ts` | 01, 02 |
| `apps/api/src/modulos/licenca/infra/legado/licencas-sql.ts` | 01, 02 |
| `apps/api/src/modulos/licenca/dominio/*` | 01 (`modulos-vigentes.ts`), 03 (`autorizacao-do-erp.ts`), 05 |
| `apps/api/src/modulos/licenca/aplicacao/*.ts` | 03, 06, 09, 13 |
| `apps/api/src/modulos/licenca/infra/legado/{sessoes,licencas-do-erp}-sql.ts` | 07, 13 |
| `apps/api/src/modulos/licenca/infra/assinador-rs256.ts` | 07 |
| `apps/api/src/modulos/licenca/http/*` | 03 (guard e carimbos), 07, 13 |
| `apps/api/src/modulos/licenca/config.ts` | 07, 09 |
| `apps/api/src/modulos/fiscal/infra/legado/{licencas-do-fiscal,ficha-fiscal}-sql.ts` | 02 |
| `apps/api/src/modulos/backup/infra/legado/licencas-do-backup-sql.ts` | 02 |
| `apps/api/src/plataforma/seguranca/{guarda-de-rotas,decorators}.ts` | 07, 08 (só carimbos novos; a plataforma não conhece a licença) |
| `apps/api/testes/rotas-do-erp-padrao.test.ts` | 07 |
| `apps/api/src/modulos/{fiscal,backup}/http/*` (guards próprios) | 03 |
| `apps/api/testes/contrato/coringas.ts` | 04 |
| `apps/api/src/modulos/legado-erp/licenca/*` | 08, 13 |
| `apps/server/src/features/cron/cron.service.ts` | 10, 15 |
| `packages/database/src/repositories/licenca.repository.ts`, `cliente.service.ts`, `financeiro.service.ts` | 11 |
| `infra/nginx/rotas.conf` | 12, 14 |
| `apps/server/src/features/dispositivos/*`, `features/erp/erp-licenca.controller.ts` | 15 |
| `apps/api/prisma/schema.prisma` | 16 |

## 5. Rotas

| Método e rota | Quem chama · segurança | Spec |
|---------------|------------------------|------|
| `POST /v2/erp/conexoes` | ERP · pública + limite 20/min por IP | 07 §4 |
| `POST /v2/erp/validacoes` | ERP · pública + limite 20/min por IP | 07 §4 |
| `POST /v2/erp/heartbeats` | ERP · `@RotaDoErp()` + `@PermiteCarencia()` | 07 §4 |
| `POST /v2/erp/conexoes/encerrar` | ERP · `@RotaDoErp()` + `@SemVerificacaoDeLicenca()` | 07 §4 |
| `GET /v2/erp/chave-publica` | ERP · pública | 07 §4 |
| `POST /erp/conectar`, `/licenca/conectar` (via `legado-erp`) | ERP · aberta | 08 |
| `POST /erp/validar`, `/licenca/validar` | ERP · aberta | 08 |
| `POST /erp/heartbeat`, `/licenca/heartbeat` | ERP · token opcional | 08 |
| `POST /erp/desconectar`, `/licenca/desconectar` | ERP · aberta | 08 |
| `GET /erp/chave-publica`, `/licenca/chave-publica` | ERP · aberta | 08 |
| `GET /v2/licencas`, `GET /v2/licencas/{id}`, `POST /v2/licencas`, `POST /v2/licencas/{id}/<acao>` | Painel · `@RotaDoAdmin()` | 13 §4 |
| `GET/POST/PATCH/DELETE /licenca/*` do painel e `/modulo/licenca/*` (via `legado-erp`) | Painel · JWT do painel | 13 §4 |

## 6. Referências

- Acordo de decisões: [`docs/licenca/ACORDO.md`](../../docs/licenca/ACORDO.md)
- ADRs: [`docs/licenca/adr/`](../../docs/licenca/adr/)
- Roteiro: [`ROTEIRO-IMPLEMENTACAO.md`](./ROTEIRO-IMPLEMENTACAO.md)
- Plano: [`docs/_arquitetura/README.md`](../../docs/_arquitetura/README.md) §3, §4.5, §6.1
- Contrato com o ERP: `docs/erp-portas-de-entrada.md`, `docs/integracao-erp-local.md` §3 a §8 (raiz do repositório)
- Série modelo: [`specs/backup/`](../backup/README.md)
