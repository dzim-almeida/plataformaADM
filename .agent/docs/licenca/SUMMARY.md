# Licença — Resumo da implementação

_Última atualização: 2026-12-23 (SPEC-02: fiscal e backup pedem os dados à licença)_

## Onde o módulo está

**Em construção (fase 5): os dados continuam nas tabelas do legado.** O módulo `apps/api/src/modulos/licenca/` existe para que os
outros módulos parem de ter, cada um, o seu SQL sobre `public.licencas*`. Não tem rotas, casos de uso,
eventos nem schema próprio. Isso tudo chega na **fase 5 · Licença** do plano geral (regra `strangler-migration` §1),
quando o módulo migra de verdade. Até lá, a visão do assunto continua em [README.md](./README.md).

## O que existe

| Parte | Arquivo | O quê |
|-------|---------|-------|
| Porta da frente | `index.ts` | `LicencaModule`, `LEITURA_DA_LICENCA` (token) e os tipos das respostas; `SERVIDOR_DA_LICENCA` e `ServidorDaLicenca` |
| Porta | `aplicacao/portas/leitura-da-licenca.ts` | `hwidRevogado`, `obterDireitos`, `statusDe`, `todosOsIds`, `listarResumos` — só leitura |
| Porta | `aplicacao/portas/servidor-da-licenca.ts` | `assumirSeVazio(licencaId, hwid)` — a única escrita |
| Domínio | `dominio/direitos-da-licenca.ts`, `dominio/modulos-vigentes.ts` | O formato dos direitos e a regra dos módulos (base + plano + extras) |
| Infra | `infra/legado/licencas-sql.ts` | SQL nas tabelas da licença, dos planos e dos módulos do legado (só leitura) |
| Infra | `infra/legado/servidor-da-licenca-sql.ts` | O `UPDATE` condicional de `licencas."hwidServidor"` |
| Nest | `licenca.module.ts` | Liga o token ao `LicencasSql`; registrado no `app.module.ts` |
| Testes | `testes/licencas-sql.integracao.test.ts` | PostgreSQL de verdade (banco descartável) |

## Quem usa

Os dois só pelo `index.ts`; nenhum tem SQL nas tabelas da licença, dos planos ou dos módulos (SPEC-02).

- **backup:** `infra/legado/licencas-do-backup-sql.ts` pede tudo à licença, inclusive a gravação do servidor da loja
  (`SERVIDOR_DA_LICENCA`). Só o nome e o e-mail do cliente continuam em SQL dele (fase 4, `identidade`).
- **fiscal:** `infra/legado/licencas-do-fiscal-sql.ts` e `ficha-fiscal-sql.ts` pedem os fatos à licença. Só a ficha
  (`empresas_fiscal_config`) continua em SQL dele (FIS-12).

## Regras

- A licença oferece **fatos** pelo `index.ts` (`obterDireitos`, `hwidRevogado`). Cada módulo monta com eles o seu formato
  (`SituacaoDaLicenca` do backup, `LicencaFiscal` do fiscal), sem SQL próprio na tabela da licença (acordo D-04).
- Escrita: só o servidor da loja, por uma porta separada da leitura (`ServidorDaLicenca`).
- O dependency-cruiser aceita `backup → licenca/index.ts` e recusa qualquer arquivo interno; a `licenca`
  (Núcleo) não pode importar módulos de Negócio.
