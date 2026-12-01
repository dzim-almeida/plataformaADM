# Backup — Resumo da implementação

_Última atualização: 2026-12-01 (BKP-02, BKP-03, BKP-04 e BKP-06)_

## Onde o módulo está

**Em construção em `apps/api`, antes do Portão A** ([ADR-001](./adr/ADR-001-CONSTRUIR-ANTES-DO-PORTAO-A.md)). O módulo existe no sistema novo com regras, banco, bucket, as 7 rotas `/v2` e as tarefas de manutenção (desligadas). **Nenhuma rota virada**: o ERP e o painel continuam usando o legado. Branch `feat/backup`, com PR para a `develop`.

## O que está pronto

| Área | Entrega | Spec |
|------|---------|------|
| Domínio | Ciclo semanal, direito ao backup (trial da LIC-05), servidor atual, decisão do envio, corrente, painel, 20 erros com o texto do legado | 02 |
| Aplicação | 6 portas; 8 casos de uso das rotas; 5 tarefas de limpeza com modo `simular` | 02 |
| Infra | SQL sobre `public.backups` e as tabelas da licença (ADR-002: grava `licencas."hwidServidor"` e `logs`); R2; relógio | 03 |
| API `/v2` | `GET /v2/erp/backups/status`, `POST /v2/erp/backups/envios`, `POST /v2/erp/backups/envios/{uploadId}/confirmar`, `POST /v2/erp/backups/restauracoes`, `GET /v2/backups`, `GET /v2/backups/{licencaId}/eventos`, `POST /v2/backups/{licencaId}/downloads` | 03 |
| Tarefas | `backup.fechar-envios-pendurados` (10 em 10 min) e `backup.rotina-diaria` (01:00), só com `BACKUP_TAREFAS_ATIVAS=true`; `npm run backup:simular --workspace=apps/api` | 04 |
| Legado | `BACKUP_TAREFAS_NO_LEGADO=false` desliga as 5 rotinas de backup do cron (o e-mail de retenção fica) | 06 |

## Arquivos principais

- `apps/api/src/modulos/backup/dominio/decidir-envio.ts` — a ordem das checagens do envio (a regra mais delicada)
- `apps/api/src/modulos/backup/dominio/erros.ts` — códigos e mensagens (cópia literal do legado)
- `apps/api/src/modulos/backup/aplicacao/solicitar-envio.ts` — o pedido de envio, do servidor atual até a URL assinada
- `apps/api/src/modulos/backup/infra/legado/backup-repositorio-sql.ts` — SQL de `public.backups` (datas em UTC)
- `apps/api/src/modulos/backup/infra/legado/licencas-do-backup-sql.ts` — o único arquivo que lê as tabelas da licença; troca na fase 5
- `apps/api/src/modulos/backup/infra/tarefas-agendadas.ts` — liga e desliga as tarefas no boot
- `apps/api/src/modulos/backup/backup.module.ts` — porta → implementação
- `apps/server/src/features/cron/cron.service.ts` — a chave `BACKUP_TAREFAS_NO_LEGADO`

## Como usar / integrar

- `index.ts` exporta `BackupModule`, os 7 casos de uso das rotas (`ConsultarStatus`, `SolicitarEnvio`, `ConfirmarEnvio`, `SolicitarRestauracao`, `MontarPainel`, `ListarEventos`, `BaixarPeloSuporte`), os tipos das respostas e o `MaquinaNaoRevogadaGuard` — é o que o `legado-erp` vai usar na BKP-05.
- Nenhum evento publicado (acordo D-20).
- Configuração em `apps/api/.env`: `BACKUP_S3_*` (sem eles, as rotas respondem `503 BACKUP_NAO_CONFIGURADO`), `BACKUP_LIMITE_DIARIO` (padrão 4) e `BACKUP_TAREFAS_ATIVAS` (padrão `false`).
- Na virada (BKP-07): `BACKUP_TAREFAS_NO_LEGADO=false` no legado **e** `BACKUP_TAREFAS_ATIVAS=true` no `apps/api`, na mesma janela. Antes, rodar `backup:simular` para conferir o que seria apagado.

## Como retomar (sessão nova)

**Branch:** `feat/backup` (já tem a `develop` com a LIC-05 e a plataforma). Um commit por spec; o PR `feat/backup` → `develop` está aberto — as próximas specs entram nele ou num PR novo, conforme o usuário decidir.

**Próximas specs:**

1. **BKP-01** — gravações de contrato das 7 rotas antigas. A LIC-05 **entrou na `develop`** (PR #3) durante a sessão de 01/12; a spec pede a LIC-05 "no `main`". **Perguntar ao usuário** se a `develop` basta antes de começar.
2. **BKP-05** — rotas antigas no `legado-erp` (depende da 01).
3. **BKP-07 a 09** — esperam o Portão A, a virada e a fase 2.

**Ambiente:** instalar dependência com `npx -y npm@11.21.2 install ...` e comparar o lockfile; PostgreSQL de teste fora do scratchpad; código do legado nos testes só por `importarDoLegado()`; SQL com data em tabela do legado usa `AT TIME ZONE 'UTC'` (aprendizados em [`docs/_shared/learn/`](../_shared/learn/README.md)).

**Preferências do usuário:** programador iniciante; todo código comentado em PT-BR. Perguntas em lotes pequenos, com 3 alternativas e uma recomendação. Desvio de spec, dependência nova ou mudança no legado fora da spec → perguntar antes.

## Pendências conhecidas

- **BKP-01 e BKP-05:** a prova de que as mensagens e os formatos batem com o legado pelas gravações (hoje conferido texto a texto contra o código da LIC-05).
- **Logs da restauração:** o legado escreve "corrente com buraco" e "download emitido" no `url-download`; o sistema novo não (a aplicação só tem porta de log nas tarefas). Decidir se a BKP-05 ou uma spec curta traz de volta.
- **Verificação ponta a ponta** (skill `verify`) fica para o fim da série, com a BKP-05 e o nginx de teste.
- **`README.md` do módulo:** cita `features/backup` e `common/storage` como "hoje no legado"; continua certo até a BKP-08.
- Portão A (`X-ERP-Versao` no ERP desktop, PLAT-10, PLAT-11, PLAT-12) antes da virada (BKP-07).
- Limite de 5 GB por envio (acordo D-11), fora desta série.
