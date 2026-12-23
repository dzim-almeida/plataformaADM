# Licença — Histórico de alterações

## 2026-12-23 — SPEC-11 Chave de ativação de 128 bits no legado
**Módulos afetados:** cliente, financeiro, dispositivos (legado), packages/database
**Onde:** apps/server, packages/database
### Segurança
- As chaves novas passam de 8 para 32 caracteres sorteados (`START-` + 32), nos três lugares que criam chave (achado S1). As antigas continuam funcionando.

## 2026-12-23 — SPEC-10 Chave para desligar as tarefas da licença no legado
**Módulos afetados:** cron (legado)
**Onde:** apps/server
### Adicionado
- `LICENCA_TAREFAS_NO_LEGADO` (padrão ligado): com `false`, o cron do legado para de limpar sessões e de marcar licenças vencidas. O alerta por e-mail, o PIX, o fiscal e o backup não mudam.

## 2026-12-23 — SPEC-09 Tarefas agendadas da licença (desligadas)
**Módulos afetados:** licenca
**Onde:** apps/api
### Adicionado
- Tarefas `licenca.limpar-sessoes` (a cada 10 minutos) e `licenca.marcar-vencidas` (01:00, São Paulo), com o mesmo efeito das do legado.
- Variável `LICENCA_TAREFAS_ATIVAS` (padrão `false`: as agendas são removidas do pg-boss no boot).

## 2026-12-23 — SPEC-08 Rotas antigas da licença pelo `legado-erp` (desligadas)
**Módulos afetados:** legado-erp, licenca, plataforma/seguranca
**Onde:** apps/api
### Adicionado
- `/erp/{conectar,validar,heartbeat,desconectar,chave-publica}` e as gêmeas em `/licenca/*` atendidas pelo sistema novo, iguais às 49 gravações do legado. Com `LICENCA_ROTAS_ATIVAS=false` respondem `503`.
- Carimbo `@RotaDoErpLegadaTokenOpcional()` (heartbeat antigo): sem token passa com `req.erp = null`; com token, ele é conferido.
- Linha de log `licenca_sem_hwid` no conectar e no validar sem a máquina, sem a chave (D-11).

## 2026-12-23 — SPEC-07 Rotas `/v2/erp` da licença (desligadas)
**Módulos afetados:** licenca, plataforma/seguranca
**Onde:** apps/api
### Adicionado
- `POST /v2/erp/conexoes`, `/validacoes`, `/heartbeats`, `/conexoes/encerrar` e `GET /v2/erp/chave-publica`, com 20 tentativas por minuto nas duas primeiras.
- SQL nas tabelas do legado (`licencas-do-erp-sql.ts`), com a mesma trava de vagas, e assinatura RS256 com a chave do legado.
- Variáveis `LICENCA_ROTAS_ATIVAS` (padrão `false`: `503 LICENCA_ROTAS_DESLIGADAS`) e `LICENCA_PRIVATE_KEY` (obrigatória só com as rotas ligadas).
- Carimbo `@RotaDoErpSemToken()`, aceito só nas três rotas listadas em `rotas-do-erp-padrao.test.ts`.
### Alterado
- A leitura dos módulos da licença virou uma consulta só. Nenhuma resposta mudou.

## 2026-12-23 — SPEC-06 Casos de uso do ERP na licença
**Módulos afetados:** licenca
**Onde:** apps/api
### Adicionado
- `aplicacao/`: `ConectarErp`, `ValidarLicenca`, `RegistrarHeartbeat`, `DesconectarErp` e `ObterChavePublica`, sem HTTP nem SQL.
- Portas `LicencasDoErp`, `AssinadorDeToken` e `FonteDeBytes`, com versões em memória para os testes. Nenhuma rota as usa ainda.

## 2026-12-23 — SPEC-05 Regras puras da licença
**Módulos afetados:** licenca
**Onde:** apps/api
### Adicionado
- `dominio/acesso.ts`: quem pode conectar, validar e bater heartbeat, na ordem do legado.
- `dominio/{carencia,vencimento,vagas,token,constantes}.ts` e `dominio/chave-de-ativacao.ts` (formato novo de 128 bits; o antigo continua reconhecido).
- Erros dos casos de uso em `dominio/erros.ts`, com o mesmo texto do guard global para o mesmo código (P-12).
### Alterado
- O guard global do `/v2` usa a conta única de carência e de vencimento. Nenhuma resposta mudou.

## 2026-12-23 — SPEC-04 Gravações de contrato das rotas antigas da licença
**Módulos afetados:** legado-erp (só testes), plataforma (ferramenta de contrato, só testes)
**Onde:** apps/api
### Adicionado
- 49 gravações do legado da `develop`: conectar, validar, heartbeat, desconectar e chave pública (`/erp/*` e gêmeas `/licenca/*`), com a conferência do que cada rota grava no banco.
- Coringa `<jwt-licenca>`: confere a assinatura do token e compara o conteúdo, campo por campo.
### Decisões
- `validar` responde 201 (a spec dizia 200): vale a gravação.

## 2026-12-23 — SPEC-03 A licença é a única autorização do ERP no `/v2` (S2)
**Módulos afetados:** licenca, fiscal, backup
**Onde:** apps/api
### Adicionado
- Guard global `AutorizacaoDoErpGuard`: em toda rota `@RotaDoErp()` confere máquina revogada, licença, status, vencimento e módulo, com cache de fatos de 30 s.
- Carimbos no `index.ts`: `@ExigeModulo('NFE')`, `@PermiteCarencia()`, `@SemConferirSituacao(motivo)`, `@SemVerificacaoDeLicenca(motivo)`.
- Mensagem única por código em `dominio/erros.ts` (P-12).
### Alterado
- `/v2` do fiscal e do backup: saíram os guards próprios. Mudam códigos, textos e a ordem de alguns erros: lista em [DIFERENCAS-PARA-O-ERP](./DIFERENCAS-PARA-O-ERP.md).
- Rotas antigas (`/erp/*`): nada mudou; contratos verdes, nenhuma gravação alterada.
### Decisões
- P-15 (dono): no `/v2` do fiscal, o `422` do corpo vem antes do `409` da ficha.

## 2026-12-23 — SPEC-02 Fiscal e backup pedem os dados à licença
**Módulos afetados:** licenca, fiscal, backup
**Onde:** apps/api
### Adicionado
- Leituras `statusDe`, `todosOsIds` e `listarResumos` na `LeituraDaLicenca`.
- Porta de escrita `ServidorDaLicenca.assumirSeVazio` (token `SERVIDOR_DA_LICENCA`), separada da leitura.
- Teste temporário `fiscal/testes/equivalencia-licenca.integracao.test.ts` (SQL antigo × novo); some na SPEC-15.
### Alterado
- `LicencasDoFiscalSql`, `FichaFiscalSql` e `LicencasDoBackupSql` não têm mais SQL nas tabelas da licença, dos planos e dos módulos.
- A gravação de `licencas."hwidServidor"` saiu do backup e veio para o módulo dono (fim dessa exceção da ADR-002 do backup).
### Decisões
- P-14 (dono): módulo-base passa a contar para o NFE no fiscal, como no token (D-07). Em produção não muda nada: o NFE não é módulo-base (P-02).
- Contratos do fiscal e do backup verdes antes e depois; nenhuma gravação alterada.

## 2026-12-23 — SPEC-01 Leitura pública `obterDireitos`
**Módulos afetados:** licenca (fiscal e backup: só a leitura de mentira de um teste de cada um)
**Onde:** apps/api
### Adicionado
- `obterDireitos(licencaId)` no `index.ts`: status, vencimento, carência, trial, servidor, limite de computadores e módulos liberados.
- `dominio/modulos-vigentes.ts`: a regra dos módulos, igual à do token do legado (base + plano + extras).
- Relógio próprio do módulo (`tokens.ts`), para os testes poderem parar a hora.
### Decisões
- Os tipos moram no `dominio/`, e não na porta: a regra de acesso da SPEC-03 precisa deles, e o domínio não pode importar `aplicacao/`.
- Ninguém usa `obterDireitos` ainda (chega na SPEC-02): nenhuma resposta de rota mudou.

## 2026-12-23 — P-01, P-02, P-03, P-04 e P-06 respondidas: nenhuma pergunta aberta (só documentação)

**Módulos afetados:** licenca (specs e acordo)

- **P-01:** o ERP aceita a chave de 38 caracteres (conferido no código dele); teste com uma loja antes da produção. SPEC-11 liberada.
- **P-02:** NFE não é módulo-base em produção; só o plano fiscal o recebe. **P-06:** cerca de 50 notas emitidas. SPEC-02 liberada.
- **P-03:** o acordo antigo citado nos comentários foi dado como perdido.
- **P-04:** o nginx real entra no repositório antes de qualquer virada. Trava só a SPEC-12 e a SPEC-14.
- **SPEC-01:** tirada a citação da D-08 antiga ("cada consumidor mantém a sua regra").

## 2026-12-23 — Respostas do dono às P-10, P-11, P-12, D-18 e D-19 (só documentação)

**Módulos afetados:** licenca (specs, acordo e nota na ADR-001)

- **P-10:** na SPEC-15, as rotas antigas usam a regra da licença com o erro no formato antigo.
- **P-11:** máquina revogada no heartbeat do `/v2` recebe sempre `401 LICENCA_HWID_REVOGADO`.
- **P-12:** textos da mensagem única aprovados (SPEC-05 §6.6).
- **D-18:** login, auto-cadastro e usuários do ERP ficam para a fase 4 (`identidade`).
- **D-19:** nada do painel migra agora; ele vira de uma vez depois das fases 2 e 6. SPEC-13 e SPEC-14 paradas.
- **SPEC-13 §7, decisão 4:** reativar continua sem trava, como no legado.
- **SPEC-15 dividida em duas partes** (consequência da D-19): a do ERP não espera o painel.
- Corrigido o lugar da resposta da P-13, que tinha ficado no fim da §7 do acordo.

## 2026-12-23 — Respostas do dono às P-07, P-08, P-09 e P-13 (só documentação)

**Módulos afetados:** licenca (SPEC-03 e as que dependem dela); fiscal e backup citados, sem mudar código

- **P-07:** guards do fiscal e do backup continuam nas rotas antigas até a SPEC-15; saem só do `/v2`.
- **P-08:** o guard global só age em rota com o carimbo `'erp'`.
- **P-09:** `status` e `confirmar` do backup continuam respondendo com licença recusada (`@SemConferirSituacao`); máquina revogada segue recusada.
- **P-13:** o teste 10 da SPEC-03 aceita o atraso de até 30 s.
- A SPEC-03 não tem mais pergunta aberta; falta a SPEC-02, que espera a P-02, a P-04 e a P-06.

## 2026-12-23 — SPEC-04 a SPEC-16 alinhadas às decisões fechadas (só documentação)

**Módulos afetados:** licenca (specs e acordo); cita fiscal, backup, `legado-erp` e plataforma, sem mudar código deles

### Alterado
- **SPEC-05:** duas regras com papéis separados (guard global × conectar/validar/heartbeat), uma conta só de carência, tabela da mensagem única.
- **SPEC-06:** casos de uso sem cache; o `DesconectarErp` aceita também o `licencaId` (o `/v2` não tinha como chamá-lo).
- **SPEC-07:** `@PermiteCarencia()` no heartbeat, `@SemVerificacaoDeLicenca()` no encerrar; inclui o teste `rotas-do-erp-padrao.test.ts`, que o carimbo novo quebraria.
- **SPEC-08:** heartbeat antigo fora do guard global; log `semHwid` no conectar e no validar.
- **SPEC-12 e SPEC-14:** fiscal em produção no mesmo processo, nginx real antes da virada, Portão A obrigatório (ADR-001), PR ao `aalan-big`.
- **SPEC-13:** atraso de 30 s também na reativação; rotas do admin fora do guard. **SPEC-15:** fim da exceção das rotas antigas.
- **SPEC-04, 09, 10, 11 e 16:** conferidas; só pré-requisitos e referências.
- `README.md` e `ROTEIRO-IMPLEMENTACAO.md` das specs: linhas que ainda descreviam a SPEC-03 antiga.
- `DIFERENCAS-PARA-O-ERP.md`: item 8 levantado, item 9 corrigido, itens 11 a 16 novos.

### Em aberto
- P-04 e P-06 a P-13 no acordo §6.1. (A P-07, a P-08, a P-09 e a P-13 foram respondidas depois: ver a entrada acima.)

## 2026-12-23 — Decisões D1 a D5 da SPEC-03 (só documentação)

**Módulos afetados:** licenca (regra de autorização do ERP); fiscal e backup (códigos de erro, sem código alterado ainda)

### Decidido
- **D1:** código único `LICENCA_NAO_ENCONTRADA`, status 404, para fiscal e backup. Falta combinar com o time do ERP antes da produção.
- **D2:** mensagem única de recusa, escrita na licença.
- **D3:** mantém `MODULO_FISCAL_NAO_CONTRATADO`.
- **D4:** rotas antigas (`@RotaDoErpLegada`) ficam fora da checagem até a SPEC-15. **Exceção** a "todas as rotas do ERP com token".
- **D5:** o padrão recusa qualquer status diferente de `ATIVA`. Carência só nas rotas com `@PermiteCarencia()`.

### Decidido (D6 a D10)
- **D6:** máquina revogada é checada antes de licença inexistente, como no fiscal e no backup hoje.
- **D7:** o cache de fatos por 30 s atrasa bloqueio e reativação em até 30 s. Aceito.
- **D8:** desconectar fica fora da checagem, com `@SemVerificacaoDeLicenca()` e motivo registrado.
- **D9:** a regra "esta máquina é o servidor da loja" fica no backup. O guard da licença cuida só da máquina revogada. É o ponto que mais se afasta de "a licença é o único segurança"; fica registrado para revisão quando a regra de servidor for tratada.
- **D10:** o emitente é chamado explicitamente no caso de uso do fiscal, e não mais pelo guard.

### Confirmação
O dono aceitou expressamente as recomendações de D1 a D5 ("D1 a D5 aceito a recomendação"). Não há código alterado nesta entrada.

## 2026-12-23 — Decisões do dono e aceite da ADR-001 (só documentação)

**Módulos afetados:** licenca (decisões); fiscal e backup (consumidores, sem mudança de código nesta entrada)

### Decidido pelo dono
- **ADR-001 aceita:** construir a fase 5 antes da fase 4 (blocos A, B e C, com as viradas condicionadas aos portões).
- **Licença é a única autorização do ERP.** A plataforma continua com a verificação da assinatura do token, da versão
  do ERP e do JWT do admin (identidade, não licença). Os guards próprios do fiscal e do backup saem.
- **Verificação de licença modularizada**, acessada só pelo `index.ts` do módulo.
- **Checagem global:** todas as rotas que usam o token do ERP passam pela licença, sem carimbo por rota.

### Ainda em aberto (registrado em `docs/licenca/DIFERENCAS-PARA-O-ERP.md`)
- Código de erro quando a licença não existe no fiscal (404 hoje, 401 na proposta).
- Mensagens de licença suspensa e vencida no fiscal.
- Código do módulo NFE não contratado.
- Rotas antigas (`@RotaDoErpLegada`, 15 rotas): entram na checagem ou não.
- Atraso de até 30 s para um bloqueio valer (cache só das aprovações).
- Revisar D-08, D-12 e D-15 do acordo conforme as decisões acima.

### Arquivos trazidos da branch `docs/plano-licenca`
- `specs/licenca/` (16 specs e roteiro), `docs/licenca/ACORDO.md`, `docs/licenca/CHANGELOG.md` e
  `docs/licenca/adr/ADR-001`. O `SUMMARY.md` da `develop` ficou como está.

## 2026-12-23 — Plano da fase 5 em specs (só documentação)

**Módulos afetados:** licenca (plano); cita fiscal, backup, `legado-erp` e plataforma, sem mudar código deles
**Onde:** `.agent/specs/licenca/`, `.agent/docs/licenca/`

### Adicionado
- `specs/licenca/README.md` e `ROTEIRO-IMPLEMENTACAO.md`: mapa, dependências, pré-requisitos de outros módulos, ordem e virada.
- 16 specs (`SPEC-01` a `SPEC-16`), todas em Backlog. Onde cada achado é resolvido:
  - **S1** (chave fraca e conectar sem HWID): SPEC-05 §6.4 e SPEC-07 (sistema novo); SPEC-11 (legado, espera a P-01); SPEC-08 (log `semHwid` na rota antiga).
  - **S2** (token aceito depois de licença bloqueada ou revogada): SPEC-03 (guard do `/v2`, cache de 30 s).
  - **S3** (chave privada no log e opcional): SPEC-07 §6.2 (no sistema novo, obrigatória com as rotas ligadas e nunca escrita no log).
  - **S6** (sem limite de tentativas no conectar e no validar): SPEC-07 §6.4 (20 por minuto por IP no `/v2`).
  - **Vagas** (corrida e sessões mortas): já corrigido no legado pela LIC-09 do legado; copiado na SPEC-05 §6.3 e na SPEC-07 §6.1 (`FOR UPDATE`).
- `docs/licenca/ACORDO.md` (fatos F1–F22, decisões D-01–D-23, perguntas P-01–P-03) e `docs/licenca/adr/ADR-001-CONSTRUIR-ANTES-DA-FASE-4.md` (Proposta).

### Alterado
- `SUMMARY.md`: o fiscal já usa o `hwidRevogado` do embrião (commit `e1cfd36`); aponta para o plano.
- `specs/README.md`: linha do módulo `licenca`.

### Verificação
- Só documentação: nenhum arquivo em `apps/`, `infra/`, `.github/` ou `prisma/` mudou. Links e caminhos citados conferidos
  com `ls` e `grep` no dia.
