# Migração — estado atual

> Reescrito (não acumulado) sempre que uma fase muda de situação, um módulo vira rota no nginx ou um portão é atravessado (skill `strangler` §7). O plano está em [`README.md`](./README.md).

_Última atualização: 2026-12-01 (acordo do backup aprovado)_

## Fase atual

**Fase 0 · Fundação — não iniciada.** O plano foi escrito em 25/11/2026; `apps/api` ainda não existe e todas as rotas são atendidas pelo legado (`apps/server`).

## Situação por fase

| Fase | Módulo(s) | Situação | Rotas viradas no nginx | Observação |
|------|-----------|----------|------------------------|------------|
| 0 | `plataforma` | Não iniciada | — | Pré-requisitos: `X-ERP-Versao`, testes de contrato, versão mínima, migrações no legado |
| Portão A | — | Fechado | — | |
| 1 | `backup` | Planejamento: [acordo](../backup/ACORDO.md) aprovado; specs em escrita. Construção antes do Portão A ([ADR-001](../backup/adr/ADR-001-CONSTRUIR-ANTES-DO-PORTAO-A.md)) | 0 | Módulo modelo. Virada exige Portão A e LIC-05 no `main` |
| 2 | `comunicacao` | Não iniciada | 0 | |
| 3 | `fiscal` | Não iniciada | 0 | |
| 4 | `identidade`, `catalogo` | Não iniciada | 0 | |
| 5 | `licenca` | Não iniciada | 0 | |
| 6 | `cobranca`, `parceiros` | Não iniciada | 0 | |
| Portão B | — | Fechado | — | |
| 7 | Desligar o legado | Não iniciada | — | |

## Pré-requisitos da fase 0

| Item | Situação |
|------|----------|
| ERP envia `X-ERP-Versao` e a API registra | Pendente |
| Testes de contrato das rotas `/erp/*` gravados | Pendente |
| Aviso de versão mínima | Pendente |
| Migração de base do legado + `prisma migrate deploy` | Pendente |
| Esqueleto de `apps/api` (plataforma, CI, dependency-cruiser) | Pendente |

## Trabalho em andamento fora da migração

- Branch `fix/licenca-seguranca` (e `homologacao-render`): correções de segurança da licença no **legado** (revogação no guard, vagas, heartbeat autenticado, confirmação de cadastro). É correção de segurança, permitida no legado congelado.
- Branch `claude/wonderful-gates-97el7n`: reorganização de pastas do legado, sem mudar rotas. Não é a arquitetura-alvo (plano §2).

## Pendências conhecidas

- Porta do `apps/api` em desenvolvimento ainda não definida (registrar no `CLAUDE.md` na fase 0).
- O plano diz para registrar as decisões em `docs/decisoes/`; hoje elas estão em `@/docs/_arquitetura/adr/`. Decidir com o time se ficam aqui ou se são copiadas na fase 0.
