# Licença — Resumo da implementação

_Última atualização: 2026-12-23 (plano da fase 5 escrito em specs; código igual ao de 2026-12-18 + o fiscal usando o embrião)_

> **Plano da fase 5:** [`specs/licenca/`](../../specs/licenca/README.md) (16 specs, Backlog), com o [acordo](./ACORDO.md) e a
> [ADR-001](./adr/ADR-001-CONSTRUIR-ANTES-DA-FASE-4.md) da licença. Nada disso está implementado ainda.

## Onde o módulo está

**Embrião: só leitura das tabelas do legado.** O módulo `apps/api/src/modulos/licenca/` existe para que os
outros módulos parem de ter, cada um, o seu SQL sobre `public.licencas*`. Não tem rotas, casos de uso,
eventos nem schema próprio. Isso tudo chega na **fase 5 · Licença** do plano geral (regra `strangler-migration` §1),
quando o módulo migra de verdade. Até lá, a visão do assunto continua em [README.md](./README.md).

## O que existe

| Parte | Arquivo | O quê |
|-------|---------|-------|
| Porta da frente | `index.ts` | `LicencaModule`, `LEITURA_DA_LICENCA` (token) e o tipo `LeituraDaLicenca` |
| Porta | `aplicacao/portas/leitura-da-licenca.ts` | `hwidRevogado(licencaId, hwid)` — só leitura |
| Infra | `infra/legado/licencas-sql.ts` | SQL em `public.licencas_hwids_revogados` (o único arquivo que conhece a tabela) |
| Nest | `licenca.module.ts` | Liga o token ao `LicencasSql`; registrado no `app.module.ts` |
| Testes | `testes/licencas-sql.integracao.test.ts` | PostgreSQL de verdade (banco descartável) |

## Quem usa

- **backup:** `infra/legado/licencas-do-backup-sql.ts` repassa `hwidRevogado` ao módulo, só pelo `index.ts`.
  A porta `LicencasDoBackup` e os casos de uso não mudaram. O resto do SQL (a `SituacaoDaLicenca`, o painel)
  e a escrita `assumirServidorSeVazio` (ADR-002 do backup; pergunta E-3 aberta) continuam no backup.
- **fiscal:** `fiscal/infra/legado/licencas-do-fiscal-sql.ts` repassa `hwidRevogado` ao módulo pelo `index.ts`
  (commit `e1cfd36`). O resto do SQL do fiscal sobre a licença (`porId`, `ficha-fiscal-sql.ts`) continua no fiscal até a
  SPEC-02 da licença.

## Regras

- Só entra aqui uma leitura que sirva a **mais de um** módulo **no mesmo formato**. Formatos próprios
  (`SituacaoDaLicenca` do backup, `LicencaFiscal` do fiscal) ficam nos módulos.
- Nada de escrita no embrião.
- O dependency-cruiser aceita `backup → licenca/index.ts` e recusa qualquer arquivo interno; a `licenca`
  (Núcleo) não pode importar módulos de Negócio.
