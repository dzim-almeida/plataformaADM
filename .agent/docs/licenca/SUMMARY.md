# Licença — Resumo da implementação

_Última atualização: 2026-12-23 (SPEC-04 a SPEC-11: rotas do ERP e tarefas construídas, **desligadas**)_

## Onde o módulo está

**Em construção (fase 5): os dados continuam nas tabelas do legado.** O módulo `apps/api/src/modulos/licenca/` existe para que os
outros módulos parem de ter, cada um, o seu SQL sobre `public.licencas*`, e é a **única autorização** das rotas `/v2/erp/*`.
As rotas do ERP (as 5 do `/v2` e as 10 antigas) e as duas tarefas agendadas estão prontas e **desligadas**: em produção quem atende é o
legado, até a virada (SPEC-12, feita pelo dono). Ainda não tem eventos nem schema próprio. Até lá, a visão do assunto continua em [README.md](./README.md).

## O que existe

| Parte | Arquivo | O quê |
|-------|---------|-------|
| Porta da frente | `index.ts` | `LicencaModule`, `LEITURA_DA_LICENCA` (token) e os tipos das respostas; `SERVIDOR_DA_LICENCA` e `ServidorDaLicenca`; os quatro carimbos e `licencaNaoEncontrada` |
| Porta | `aplicacao/portas/leitura-da-licenca.ts` | `hwidRevogado`, `obterDireitos`, `statusDe`, `todosOsIds`, `listarResumos` — só leitura |
| Porta | `aplicacao/portas/servidor-da-licenca.ts` | `assumirSeVazio(licencaId, hwid)` — a única escrita |
| Domínio | `dominio/direitos-da-licenca.ts`, `dominio/modulos-vigentes.ts` | O formato dos direitos e a regra dos módulos (base + plano + extras) |
| Domínio | `dominio/autorizacao-do-erp.ts`, `dominio/erros.ts` | A regra "pode passar?" e o texto único de cada recusa |
| Caso de uso | `aplicacao/verificar-autorizacao-do-erp.ts` | Lê os fatos (cache de 30 s, até 10 000 entradas) e aplica a regra |
| HTTP | `http/autorizacao-do-erp.guard.ts`, `http/carimbos.ts` | Guard global (`APP_GUARD`), só para o carimbo `'erp'`, e os carimbos das rotas |
| Infra | `infra/legado/licencas-sql.ts` | SQL nas tabelas da licença, dos planos e dos módulos do legado (só leitura) |
| Infra | `infra/legado/servidor-da-licenca-sql.ts` | O `UPDATE` condicional de `licencas."hwidServidor"` |
| Nest | `licenca.module.ts` | Liga as portas e o guard; no `app.module.ts` vem **depois** do `SegurancaModule` (o guard precisa do `req.erp`) |
| Domínio | `dominio/{acesso,carencia,vencimento,vagas,token,chave-de-ativacao}.ts` | As regras puras do ERP: quem conecta, quantas vagas, quanto vale o token |
| Casos de uso | `aplicacao/{conectar-erp,validar-licenca,registrar-heartbeat,desconectar-erp,obter-chave-publica}.ts` | Uma ação do ERP cada; `/v2` e rotas antigas usam os mesmos |
| Tarefas | `aplicacao/tarefas/`, `infra/tarefas-agendadas.ts` | Marcar vencidas (01:00) e limpar sessões mortas (a cada 10 minutos) |
| Porta | `aplicacao/portas/licencas-do-erp.ts` → `infra/legado/licencas-do-erp-sql.ts` | Tudo o que as rotas do ERP e as tarefas gravam, com a mesma trava de vagas do legado |
| HTTP | `http/erp-licenca.controller.ts`, `http/rotas-ligadas.interceptor.ts` | As 5 rotas `/v2/erp` e o `503` quando desligadas |
| Nest | `licenca-do-erp.module.ts` | Rotas, casos de uso e tarefas; separado para o fiscal e o backup não dependerem da chave privada |
| Rotas antigas | `apps/api/src/modulos/legado-erp/licenca/` | `/erp/*` e `/licenca/*` no formato do legado, conferidas contra 49 gravações |
| Testes | `testes/`, `apps/api/testes/guarda-global-da-licenca.integracao.test.ts` | Regra pura e cache sem banco; SQL e app inteiro com PostgreSQL descartável |

## Variáveis (todas desligadas por padrão)

| Variável | Onde | O quê |
|----------|------|-------|
| `LICENCA_ROTAS_ATIVAS` | `apps/api` | `true` liga as 15 rotas; sem ela, `503 LICENCA_ROTAS_DESLIGADAS` |
| `LICENCA_PRIVATE_KEY` | `apps/api` | A mesma chave do legado; obrigatória só com as rotas ligadas |
| `LICENCA_TAREFAS_ATIVAS` | `apps/api` | `true` liga as duas tarefas |
| `LICENCA_TAREFAS_NO_LEGADO` | `apps/server` | `false` desliga as duas rotinas iguais do legado (ausente = ligado) |

## Quem usa

Os dois só pelo `index.ts`; nenhum tem SQL nas tabelas da licença, dos planos ou dos módulos (SPEC-02).

- **backup:** `infra/legado/licencas-do-backup-sql.ts` pede tudo à licença, inclusive a gravação do servidor da loja
  (`SERVIDOR_DA_LICENCA`). Só o nome e o e-mail do cliente continuam em SQL dele (fase 4, `identidade`).
- **fiscal:** `infra/legado/licencas-do-fiscal-sql.ts` e `ficha-fiscal-sql.ts` pedem os fatos à licença. Só a ficha
  (`empresas_fiscal_config`) continua em SQL dele (FIS-12).

## Regras

- A licença oferece **fatos** pelo `index.ts` (`obterDireitos`, `hwidRevogado`). Cada módulo monta com eles o seu formato
  (`SituacaoDaLicenca` do backup, `LicencaFiscal` do fiscal), sem SQL próprio na tabela da licença (acordo D-04).
- Rota nova do ERP no `/v2` já nasce conferida. Padrão: recusa tudo que não é `ATIVA` e no prazo; exceção é um carimbo com motivo.
- Bloquear ou reativar uma licença leva até 30 s para valer no `/v2` (cache, D7).
- Rotas antigas (`@RotaDoErpLegada`) ficam fora do guard global até a SPEC-15: usam os guards do fiscal e do backup (P-07).
- Escrita para os outros módulos: só o servidor da loja, por uma porta separada da leitura (`ServidorDaLicenca`).
- Quem mexe em `licencas_sessoes` tranca antes a linha da licença; quem tranca várias, em ordem de `id` (evita *deadlock*).
- Chave de ativação nova: `START-` + 32 hexadecimais, também no legado (SPEC-11). As antigas, de 8, continuam valendo.
- O dependency-cruiser aceita `backup → licenca/index.ts` e recusa qualquer arquivo interno; a `licenca`
  (Núcleo) não pode importar módulos de Negócio.
