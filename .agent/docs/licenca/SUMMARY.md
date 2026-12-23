# Licença — Resumo da implementação

_Última atualização: 2026-12-23 (SPEC-01: leitura pública `obterDireitos`)_

## Onde o módulo está

**Embrião: só leitura das tabelas do legado.** O módulo `apps/api/src/modulos/licenca/` existe para que os
outros módulos parem de ter, cada um, o seu SQL sobre `public.licencas*`. Não tem rotas, casos de uso,
eventos nem schema próprio. Isso tudo chega na **fase 5 · Licença** do plano geral (regra `strangler-migration` §1),
quando o módulo migra de verdade. Até lá, a visão do assunto continua em [README.md](./README.md).

## O que existe

| Parte | Arquivo | O quê |
|-------|---------|-------|
| Porta da frente | `index.ts` | `LicencaModule`, `LEITURA_DA_LICENCA` (token) e os tipos `LeituraDaLicenca`, `DireitosDaLicenca`, `StatusDaLicenca` |
| Porta | `aplicacao/portas/leitura-da-licenca.ts` | `hwidRevogado(licencaId, hwid)` e `obterDireitos(licencaId)` — só leitura |
| Domínio | `dominio/direitos-da-licenca.ts`, `dominio/modulos-vigentes.ts` | O formato dos direitos e a regra dos módulos (base + plano + extras) |
| Infra | `infra/legado/licencas-sql.ts` | SQL nas tabelas da licença, dos planos e dos módulos do legado |
| Nest | `licenca.module.ts` | Liga o token ao `LicencasSql`; registrado no `app.module.ts` |
| Testes | `testes/licencas-sql.integracao.test.ts` | PostgreSQL de verdade (banco descartável) |

## Quem usa

- **backup:** `infra/legado/licencas-do-backup-sql.ts` repassa `hwidRevogado` ao módulo, só pelo `index.ts`.
  A porta `LicencasDoBackup` e os casos de uso não mudaram. O resto do SQL (a `SituacaoDaLicenca`, o painel)
  e a escrita `assumirServidorSeVazio` (ADR-002 do backup; pergunta E-3 aberta) continuam no backup.
- **fiscal:** ainda **não** usa. `fiscal/infra/legado/licencas-do-fiscal-sql.ts` tem o mesmo `hwidRevogado`
  duplicado; passa para o módulo na fase 5.

## Regras

- A licença oferece **fatos** pelo `index.ts` (`obterDireitos`, `hwidRevogado`). Cada módulo monta com eles o seu formato
  (`SituacaoDaLicenca` do backup, `LicencaFiscal` do fiscal), sem SQL próprio na tabela da licença (acordo D-04).
- Nada de escrita no embrião.
- O dependency-cruiser aceita `backup → licenca/index.ts` e recusa qualquer arquivo interno; a `licenca`
  (Núcleo) não pode importar módulos de Negócio.
