# Migração — estado atual

> Reescrito (não acumulado) sempre que uma fase muda de situação, um módulo vira rota no nginx ou um portão é atravessado (skill `strangler` §7). O plano está em [`README.md`](./README.md).

_Última atualização: 2026-12-01 (fase 0: PLAT-01 a PLAT-09 implementadas na branch `feat/plataforma`)_

## Fase atual

**Fase 0 · Fundação — em andamento.** O bloco 1 ([PLAT-01 a PLAT-07](../../specs/plataforma/README.md)) está pronto: `apps/api` existe, com CI verde, sem receber tráfego. Do bloco 2, o legado já registra as chamadas por rota e versão (PLAT-08) e tem o aviso de versão mínima (PLAT-09); faltam PLAT-10, PLAT-11 e PLAT-12. Tudo na branch `feat/plataforma`, em PR para a `develop`. A fase 1 (backup) tem [acordo](../backup/ACORDO.md) e [9 specs](../../specs/backup/README.md) e pode ser construída antes do Portão A ([ADR-001 do backup](../backup/adr/ADR-001-CONSTRUIR-ANTES-DO-PORTAO-A.md)).

## Situação por fase

| Fase | Módulo(s) | Situação | Rotas viradas no nginx | Observação |
|------|-----------|----------|------------------------|------------|
| 0 | `plataforma` | Em andamento: bloco 1 pronto; PLAT-08 e PLAT-09 prontas; PLAT-10 a PLAT-12 pendentes | — | Pré-requisitos: `X-ERP-Versao`, testes de contrato, versão mínima, migrações no legado |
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
| ERP envia `X-ERP-Versao` e a API registra | API pronta (PLAT-08, ainda não publicada); falta o ERP desktop mandar o cabeçalho |
| Testes de contrato das rotas `/erp/*` gravados | Ferramenta pronta (PLAT-07); gravações por módulo, antes de cada virada ([ADR-004](./adr/ADR-004-CONTRATOS-DO-PORTAO-A-POR-MODULO.md)) |
| Aviso de versão mínima | Pronto (PLAT-09, ainda não publicado) |
| Migração de base do legado + `prisma migrate deploy` | Pendente (PLAT-10, espera a LIC-05 no `main`) |
| Esqueleto de `apps/api` (plataforma, CI, dependency-cruiser) | Pronto (PLAT-01 a PLAT-07), CI verde |

## Trabalho em andamento fora da migração

- Branch `fix/licenca-seguranca` (e `homologacao-render`): correções de segurança da licença no **legado** (revogação no guard, vagas, heartbeat autenticado, confirmação de cadastro). É correção de segurança, permitida no legado congelado.
- Branch `claude/wonderful-gates-97el7n`: reorganização de pastas do legado, sem mudar rotas. Não é a arquitetura-alvo (plano §2).

## Pendências conhecidas

- Porta do `apps/api` definida: **3002**, processo PM2 `api-nova` ([acordo da plataforma](../plataforma/ACORDO.md) D-03). Entra no `CLAUDE.md` com a PLAT-01.
- [ADR-004](./adr/ADR-004-CONTRATOS-DO-PORTAO-A-POR-MODULO.md) aceita em 2026-12-01: o item "testes de contrato" do Portão A é cumprido por módulo, antes da virada de cada um.
- P-01 e P-02 respondidos (2026-12-01): assumir nginx; o `SERVER_URL` do painel passa a ser o domínio público, na PLAT-11.
- Docker: adiado para a fase 7 ([ADR-005](./adr/ADR-005-DOCKER-DEPOIS-DO-LEGADO.md), Proposta).
- ERP desktop mandando `X-ERP-Versao`: checklist para o time do ERP em `docs/erp-cabecalho-versao.md` (entra na próxima versão do ERP).
- PLAT-12 (vulnerabilidades, legado e novo): lembrete agendado para 2026-12-09.
- O plano diz para registrar as decisões em `docs/decisoes/`; hoje elas estão em `@/docs/_arquitetura/adr/`. Decidir com o time se ficam aqui ou se são copiadas na fase 0.
