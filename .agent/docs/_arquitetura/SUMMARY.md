# Migração — estado atual

> Reescrito (não acumulado) sempre que uma fase muda de situação, um módulo vira rota no nginx ou um portão é atravessado (skill `strangler` §7). O plano está em [`README.md`](./README.md).

_Última atualização: 2026-12-02 (fase 0: PLAT-01 a PLAT-11 implementadas; backup em construção)_

## Fase atual

**Fase 0 · Fundação — em andamento.** O bloco 1 ([PLAT-01 a PLAT-07](../../specs/plataforma/README.md)) está pronto: `apps/api` existe, com CI verde, sem receber tráfego. Do bloco 2, o legado registra as chamadas por rota e versão (PLAT-08), tem o aviso de versão mínima (PLAT-09) e migrações (PLAT-10), e a infra da VPS está pronta no repositório (PLAT-11: nginx por rota, PM2, deploy com CI verde). Falta a PLAT-12 (a partir de 2026-12-09) e o usuário aplicar os roteiros na VPS. A fase 1 (backup) está em construção antes do Portão A ([ADR-001 do backup](../backup/adr/ADR-001-CONSTRUIR-ANTES-DO-PORTAO-A.md)).

## Situação por fase

| Fase | Módulo(s) | Situação | Rotas viradas no nginx | Observação |
|------|-----------|----------|------------------------|------------|
| 0 | `plataforma` | Em andamento: PLAT-01 a PLAT-11 prontas; PLAT-12 a partir de 2026-12-09; roteiros da VPS com o usuário | — | Pré-requisitos: `X-ERP-Versao`, testes de contrato, versão mínima, migrações no legado |
| Portão A | — | Fechado | — | |
| 1 | `backup` | Em construção antes do Portão A ([ADR-001](../backup/adr/ADR-001-CONSTRUIR-ANTES-DO-PORTAO-A.md)): BKP-02, 03, 04 e 06 prontas (branch `feat/backup`); BKP-01 e 05 aguardam o usuário | 0 | Módulo modelo. Virada exige Portão A e LIC-05 no `main` |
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
| Migração de base do legado + `prisma migrate deploy` | Pronto (PLAT-10); em produção, depois do roteiro `docs/migracao-de-base-legado.md` |
| nginx por rota, PM2 com `api-nova`, deploy com CI verde | Pronto no repositório (PLAT-11); aplicar na VPS é do usuário |
| Esqueleto de `apps/api` (plataforma, CI, dependency-cruiser) | Pronto (PLAT-01 a PLAT-07), CI verde |

## Trabalho em andamento fora da migração

- Branch `fix/licenca-seguranca` (e `homologacao-render`): correções de segurança da licença no **legado** (revogação no guard, vagas, heartbeat autenticado, confirmação de cadastro). É correção de segurança, permitida no legado congelado.
- Branch `claude/wonderful-gates-97el7n`: reorganização de pastas do legado, sem mudar rotas. Não é a arquitetura-alvo (plano §2).

## Pendências conhecidas

- [ADR-004](./adr/ADR-004-CONTRATOS-DO-PORTAO-A-POR-MODULO.md) aceita em 2026-12-01: o item "testes de contrato" do Portão A é cumprido por módulo, antes da virada de cada um.
- P-01 e P-02 respondidos (2026-12-01) e aplicados na PLAT-11: nginx; `SERVER_URL` do painel = domínio público (o `deploy.sh` confere).
- Docker: adiado para a fase 7 ([ADR-005](./adr/ADR-005-DOCKER-DEPOIS-DO-LEGADO.md), Proposta).
- ERP desktop mandando `X-ERP-Versao`: checklist para o time do ERP em `docs/erp-cabecalho-versao.md` (entra na próxima versão do ERP).
- PLAT-12 (vulnerabilidades, legado e novo): lembrete agendado para 2026-12-09.
- O plano diz para registrar as decisões em `docs/decisoes/`; hoje elas estão em `@/docs/_arquitetura/adr/`. Decidir com o time se ficam aqui ou se são copiadas na fase 0.
