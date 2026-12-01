# Migração — estado atual

> Reescrito (não acumulado) sempre que uma fase muda de situação, um módulo vira rota no nginx ou um portão é atravessado (skill `strangler` §7). O plano está em [`README.md`](./README.md).

_Última atualização: 2026-12-01 (acordos e specs da fase 0 e da fase 1 escritos)_

## Fase atual

**Fase 0 · Fundação — planejada, implementação não iniciada.** [Acordo](../plataforma/ACORDO.md) aprovado e [11 specs](../../specs/plataforma/README.md) escritas em 2026-12-01 (aguardando a revisão final do usuário). `apps/api` ainda não existe e todas as rotas são atendidas pelo legado (`apps/server`). A fase 1 (backup) também tem [acordo](../backup/ACORDO.md) e [9 specs](../../specs/backup/README.md), e pode ser construída antes do Portão A ([ADR-001 do backup](../backup/adr/ADR-001-CONSTRUIR-ANTES-DO-PORTAO-A.md)).

## Situação por fase

| Fase | Módulo(s) | Situação | Rotas viradas no nginx | Observação |
|------|-----------|----------|------------------------|------------|
| 0 | `plataforma` | Planejada: acordo aprovado, specs em revisão | — | Pré-requisitos: `X-ERP-Versao`, testes de contrato, versão mínima, migrações no legado |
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

- Porta do `apps/api` definida: **3002**, processo PM2 `api-nova` ([acordo da plataforma](../plataforma/ACORDO.md) D-03). Entra no `CLAUDE.md` com a PLAT-01.
- [ADR-004](./adr/ADR-004-CONTRATOS-DO-PORTAO-A-POR-MODULO.md) aceita em 2026-12-01: o item "testes de contrato" do Portão A é cumprido por módulo, antes da virada de cada um.
- Pontos a conferir na VPS antes da PLAT-11 e da virada do backup: proxy na frente da API (P-01) e `SERVER_URL` do painel (P-02) — [acordo da plataforma](../plataforma/ACORDO.md) §6.
- O plano diz para registrar as decisões em `docs/decisoes/`; hoje elas estão em `@/docs/_arquitetura/adr/`. Decidir com o time se ficam aqui ou se são copiadas na fase 0.
