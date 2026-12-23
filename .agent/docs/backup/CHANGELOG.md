# Backup — Histórico de alterações

## 2026-12-23 — Rotas `/v2/erp/backups/*` autorizadas pelo guard global da licença (SPEC-03 da licença)

**Módulos afetados:** backup, licenca (rotas antigas `/erp/backup/*` sem mudança; contratos verdes)
**Onde:** `apps/api/src/modulos/backup/http/erp-backups.controller.ts`

### Alterado
- Saiu o `MaquinaNaoRevogadaGuard` do `/v2`; ele fica só nas rotas antigas até a SPEC-15 da licença.
- `envios` e `restauracoes` com licença recusada: `403 LICENCA_<STATUS>` ou `LICENCA_VENCIDA` no lugar de `BACKUP_PLANO_INATIVO`; licença inexistente: `404 LICENCA_NAO_ENCONTRADA` nas 4 rotas do ERP.
- `status` e `confirmar` continuam respondendo com licença suspensa ou vencida (`@SemConferirSituacao`, P-09 da licença).

## 2026-12-23 — O backup pede tudo da licença ao módulo licença (SPEC-02 da licença)

**Módulos afetados:** backup, licenca (nenhuma resposta mudou; contratos verdes antes e depois)
**Onde:** `apps/api/src/modulos/backup/infra/legado/licencas-do-backup-sql.ts`, `backup.module.ts`

### Alterado
- Situação da licença, lista do painel, ids, status e gravação do servidor vêm do `index.ts` da licença. O SQL que ficou é só o do nome e do e-mail do cliente (fase 4).
- ADR-002: a exceção de gravar em `licencas."hwidServidor"` acabou; sobrou só a de `logs`.

## 2026-12-20 — Variáveis do backup no próprio módulo (refatoração da `/v2`, fase 6; decisão E-2)

**Módulos afetados:** backup (sem mudança de comportamento)
**Onde:** `apps/api/src/modulos/backup/config.ts`

### Alterado
- `config.ts` declara `BACKUP_S3_BUCKET`, `BACKUP_S3_ACCESS_KEY_ID`, `BACKUP_S3_SECRET_ACCESS_KEY`, `BACKUP_S3_ENDPOINT`, `BACKUP_S3_REGION`, `BACKUP_S3_PATH_STYLE`, `BACKUP_TAREFAS_ATIVAS` e `BACKUP_LIMITE_DIARIO` (nomes, padrões e mensagens iguais). O `index.ts` exporta a parte `configuracaoDoBackup`.
- `backup.module.ts`, `infra/armazenamento-r2.ts` e `infra/tarefas-agendadas.ts` pedem `CONFIGURACAO_DO_BACKUP` (só as variáveis do backup) no lugar de `CONFIGURACAO`.

## 2026-12-20 — Backup e `legado-erp` usam as peças comuns da plataforma (refatoração da `/v2`, fase 3; ADR-007)

**Módulos afetados:** backup, legado-erp (sem mudança de comportamento)
**Onde:** `apps/api/src/modulos/backup/`, `apps/api/src/modulos/legado-erp/{backup,comum,fiscal}/`, testes em `apps/api/testes/`

### Alterado
- `Relogio` e `Diario` vêm de `plataforma/nucleo/`; `RelogioDoSistema` de `plataforma/tempo/`; `DiarioPino` de `plataforma/logs/` (com o nome `'backup'`); `casoDeUso` de `plataforma/montagem/`.
- `TarefasAgendadasDoBackup` estende `TarefasAgendadasNoBoot`. Nomes no pg-boss (`backup.fechar-envios-pendurados`, `backup.rotina-diaria`), crons e linhas do diário iguais.
- Tokens das portas (inclusive `DIARIO`) em `backup/tokens.ts`; `backup.module.ts`, a infra e os testes importam de lá.
- `legado-erp`: `erp-backup-legado.controller.ts` usa o `@LicencaDoErp()` da plataforma no lugar do `doToken`; as duas validações "como o legado" viram `legado-erp/comum/validar-como-o-legado.ts`, que recebe o formato do erro (`ERRO_DO_BACKUP` ou `ERRO_DO_FISCAL`). `confirmouDuplicidade` foi para o `nfe-legado.controller.ts`, único que usa.

### Removido
- `backup/aplicacao/portas/{relogio,diario}.ts`, `backup/infra/{relogio-do-sistema,diario-pino}.ts`, o `casoDeUso` local do `backup.module.ts`, `legado-erp/backup/validar-como-o-legado.ts` e `legado-erp/fiscal/validar-fiscal-como-o-legado.ts`.

### Verificação (resultado real, 2026-12-20)
- `test:unidade` 83 arquivos / 783 testes; `fronteiras` sem violação (373 módulos); `typecheck` ok; `openapi:conferir` "em dia"; `npm run test:api` com PostgreSQL 16 local: 114 arquivos / 1216 testes (contratos do backup e do fiscal verdes); `mutacao -- backup`: 32 de 32.

## 2026-12-03 — Teste de mutação do backup vira script do projeto

**Módulos afetados:** backup (testes)
**Onde:** apps/api (ferramenta de teste), sem mudança de comportamento

### Adicionado
- `npm run mutacao --workspace=apps/api -- backup`: quebra de propósito 32 regras críticas do backup, uma de cada vez, e confere que os testes de unidade pegam cada uma (`apps/api/testes/mutacao/`). Resultado atual: 32 de 32.
- Teste da fronteira das 36 h do painel (o único mutante que sobrevivia) e `hojeHa()` na semeadura dos contratos (nunca semeia "hoje" no dia anterior).

## 2026-12-02 — BKP-05 Rotas antigas do backup no `legado-erp`

**Módulos afetados:** legado-erp (nasce aqui), backup
**Onde:** apps/api

### Adicionado
- Módulo `legado-erp` com `ErpBackupLegadoController` (`/erp/backup/url-upload`, `/confirmar`, `/status`, `/url-download`) e `BackupsLegadoController` (`/backups`, `/backups/:licencaId/eventos`, `/backups/:licencaId/url-download`), registrado no `app.module.ts`. Respondem no formato antigo, com os mesmos status (todo `POST` é 201) e os 404 do painel sem `codigo`.
- Cópia dos 3 schemas do backup do legado (`backup/esquemas-do-legado.ts`) e `validarComoOLegado` (400 `BACKUP_DADOS_INVALIDOS` com os problemas do Zod).
- Testes: as 50 gravações da BKP-01 contra o adaptador, 5 efeitos no banco e a comparação cópia × original dos schemas.

### Decisões
- Schemas copiados em vez de importar `@startbig/schemas`, que o `apps/api` compilado não carrega (decisão do usuário). Aprendizado em `_arquitetura/learn/`.
- As rotas existem no `api-nova`, mas nada chega a elas até a virada no nginx (BKP-07).

## 2026-12-02 — BKP-01 Gravações de contrato das 7 rotas antigas

**Módulos afetados:** backup, legado-erp (testes)
**Onde:** apps/api (só testes)

### Adicionado
- 50 gravações em `apps/api/src/modulos/legado-erp/testes/contrato/backup/` (23 do `url-upload`, 6 do `confirmar`, 7 do `status`, 7 do `url-download` e 7 do painel), gravadas do legado com a LIC-05 da `develop`.
- `legado-confere.integracao.test.ts` (grava com `GRAVAR_CONTRATOS=1`, confere sem ela), `cenarios.ts`, `semear.ts`, `armazenamento-falso.ts` e `banco-do-contrato.ts`.

### Decisões
- Gravado a partir da LIC-05 na `develop`, e não no `main` (decisão do usuário, opção A).
- Cada arquivo de contrato usa um banco próprio, criado e apagado pelo teste.

## 2026-12-01 — BKP-06 Chave para desligar as tarefas de backup do legado

**Módulos afetados:** backup
**Onde:** apps/server (legado)

### Adicionado
- `BACKUP_TAREFAS_NO_LEGADO` no `features/cron/cron.service.ts`: com o texto `false`, o legado deixa de rodar `fecharBackupsPendurados` (no GC de 10 em 10 minutos) e verificação, rotação, retenção e órfãos (na rotina das 01:00). Ausente, vazia ou qualquer outro valor: tudo como antes.
- Uma linha de log no boot com o estado da chave; `.env.example` documenta a variável e a troca na virada.
- 4 testes em `apps/server/test/cron/tarefas-de-backup.test.ts`.

### Decisões
- O aviso de retenção por e-mail continua sempre ligado no legado (acordo D-20).

## 2026-12-01 — BKP-04 Tarefas no pg-boss (desligadas por padrão)

**Módulos afetados:** backup
**Onde:** apps/api

### Adicionado
- `RotinaDiariaDoBackup`: verificação → rotação → retenção → órfãos, cada etapa com o próprio tratamento de erro.
- `TarefasAgendadasDoBackup`: no boot, com `BACKUP_TAREFAS_ATIVAS=true` registra `backup.fechar-envios-pendurados` (`*/10 * * * *`) e `backup.rotina-diaria` (`0 1 * * *`); com `false` (padrão) remove as duas. O log diz o estado nos dois casos.
- `DiarioPino` (log das tarefas com `modulo: backup`).
- Script `npm run backup:simular --workspace=apps/api` (`src/simular-rotina-do-backup.ts`).
- 4 testes de integração com o pg-boss e 1 de simulação.

### Alterado
- Na simulação, a rotação escreve "REMOVERIA o ciclo ..." no diário.

## 2026-12-01 — BKP-03 Infraestrutura e rotas `/v2`

**Módulos afetados:** backup (grava em `licencas."hwidServidor"` e `logs`, ADR-002)
**Onde:** apps/api, docs/

### Adicionado
- Adaptadores SQL em `infra/legado/`: `BackupRepositorioSql` (`public.backups`), `LicencasDoBackupSql` (licença, revogação, cliente, plano), `RegistroDeAuditoriaSql` (`logs`).
- `ArmazenamentoR2` (URL de envio com o tamanho na assinatura, download com nome, HEAD, listagem, remoção em lotes, simulação) e `RelogioDoSistema`.
- Guard `MaquinaNaoRevogadaGuard` e as 7 rotas: `GET /v2/erp/backups/status`, `POST /v2/erp/backups/envios`, `POST /v2/erp/backups/envios/{uploadId}/confirmar`, `POST /v2/erp/backups/restauracoes`, `GET /v2/backups`, `GET /v2/backups/{licencaId}/eventos`, `POST /v2/backups/{licencaId}/downloads`.
- `BackupModule` registrado no `app.module.ts`; `index.ts` com os casos de uso e o guard; `openapi.json` com as 7 rotas.
- Seção 11 "Rotas `/v2`" em `docs/erp-portas-de-entrada-backup.md`.
- 23 testes de integração (PostgreSQL) e 16 de unidade (R2 e rotas).

### Decisões
- Datas convertidas com `AT TIME ZONE 'UTC'` no SQL (o `pg` usaria o fuso do processo). Aprendizado em `_shared/learn/`.
- `@aws-sdk/*` 3.1095.0, a mesma do legado: nenhuma versão do lockfile mudou.

## 2026-12-01 — BKP-02 Domínio, portas e casos de uso

**Módulos afetados:** backup
**Onde:** apps/api

### Adicionado
- `apps/api/src/modulos/backup/dominio/`: ciclo semanal, direito ao backup (com o trial da LIC-05), servidor atual, decisão do envio na ordem do legado, chave no bucket, corte da corrente no primeiro buraco, situação no painel, os 20 erros com o texto exato do legado e as constantes da regra.
- 6 portas (`BackupRepositorio`, `LicencasDoBackup`, `ArmazenamentoNaNuvem`, `RegistroDeAuditoria`, `Relogio`, `Diario`) e `OpcoesDoBackup`.
- 8 casos de uso das rotas (`ConferirMaquina`, `ConsultarStatus`, `SolicitarEnvio`, `ConfirmarEnvio`, `SolicitarRestauracao`, `MontarPainel`, `ListarEventos`, `BaixarPeloSuporte`) e 5 tarefas (`FecharEnviosPendurados`, `VerificarIntegridade`, `RotacionarCiclos`, `AplicarRetencao`, `RemoverOrfaos`), com modo `simular`.
- Portas em memória e 71 testes de unidade (sem banco).

### Decisões
- Checagem do bucket no mesmo ponto em que o legado lançava; retenção com a mesma consulta do legado; tarefas sem bucket registram no diário (nota de revisão 1 da spec).
- Os dois logs da restauração do legado ficaram de fora (sem porta de log fora das tarefas).

## 2026-12-01 — Planejamento da série

**Módulos afetados:** backup
**Onde:** `.agent/` (só documentação)

### Adicionado
- Acordo de decisões (`ACORDO.md`), 9 specs no backlog, índice e roteiro de implementação.
