# Fiscal — Resumo da implementação

> Reescrito (não acumulado) ao concluir uma spec avulsa ou a última spec de uma série (skill `doc` §7.1).

_Última atualização: 2026-12-12 (FIS-01 ativada; nenhuma spec concluída ainda)_

## Onde o módulo está

Em construção em `apps/api` (construção antecipada, [ADR-001 do fiscal](./adr/ADR-001-CONSTRUIR-ANTES-DAS-FASES-1-E-2.md)). O ERP continua emitindo pela Focus no legado (`/erp/fiscal/*`); nenhuma rota foi virada.

## O que está pronto

| Área | Entrega | Spec |
|------|---------|------|
| — | Nada concluído ainda: a série FIS-01 a FIS-04 está em implementação ([specs](../../specs/fiscal/README.md)) | — |

## Arquivos principais

- `apps/api/src/modulos/fiscal/` — nasce com a FIS-01.

## Como usar / integrar

Ainda nada. As rotas `/v2/fiscal/*` (só admin, só homologação) entram ao longo da série.

## Pendências conhecidas

- Verificação real em homologação (roteiro §3): depende do `apps/api/.env` preenchido pelo usuário e dos pedidos N3 e N10 à NotaBig; o acesso de teste vale até 2026-12-19.
- ADR de troca de provedor (Focus → NotaBig, V2): exigida antes de a ponte do ERP usar a NotaBig.
