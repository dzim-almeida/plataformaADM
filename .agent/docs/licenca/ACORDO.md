# Acordo — `licenca` (fase 5 · Licença)

> Escrito pelo agente na skill `spec` §2.2, junto com o plano em specs ([`specs/licenca/`](../../specs/licenca/README.md)).
> **O dono aprova este acordo antes de qualquer spec ser implementada.** Cada decisão tem um número (`D-NN`) para as
> specs e os testes poderem citá-la. As marcadas com **(decisão do dono)** são as que o relatório de 2026-12-23 pede para
> o dono responder; até lá vale a recomendação escrita aqui.

**Status:** Em revisão (2026-12-23). Decisões fechadas estão na §2.1; as demais seguem como rascunho até o dono responder.

## 1. Contexto

### 1.1. Material lido

- `CLAUDE.md`, `AGENTS.md`, `.agent/AGENT.md`, todas as regras de `.agent/rules/`, as skills `spec`, `doc` e `strangler`.
- Plano: `.agent/docs/_arquitetura/README.md` (§3 a §8) e `SUMMARY.md` (atualizado em 2026-12-15).
- Módulo: `.agent/docs/licenca/README.md` e `SUMMARY.md`.
- Código do sistema novo: `apps/api/src/modulos/licenca/` (embrião), os adaptadores `backup/infra/legado/licencas-do-backup-sql.ts`,
  `fiscal/infra/legado/licencas-do-fiscal-sql.ts` e `ficha-fiscal-sql.ts`, `plataforma/seguranca/`, `apps/api/testes/contrato/`.
- Código do legado: `features/dispositivos/`, `features/erp/erp-licenca.controller.ts`, `features/erp/erp-auth.service.ts`,
  `core/guards/erp-licenca.guard.ts`, `core/config/secrets.ts`, `features/cron/cron.service.ts`,
  `packages/database/src/repositories/licenca*.ts`, `prisma/schema.prisma`.
- Histórico do git: os commits da LIC-05, LIC-09 e LIC-06 **do legado** (`b735773`, `003c167`, `9b7ba47`, PR #3).
- Contratos com o ERP: `docs/erp-portas-de-entrada.md`, `docs/integracao-erp-local.md`, `docs/relatorio-rotas-erp-2026-12-15.md`.
- Duas informações do dono em 2026-12-23: (1) o código do fork vai aos poucos para produção por PRs ao projeto real
  `aalan-big/plataformaADM`; (2) o fiscal já roda pela rota nova.

> **Aviso sobre nomes.** "LIC-05", "LIC-06" e "LIC-09" já são nomes usados para as **correções do legado** da branch
> `fix/licenca-seguranca` (PR #3). Nesta série, quando o texto fala dessas correções, escreve "**LIC-05 do legado**".
> As specs novas são citadas como "**SPEC-NN**" (ver D-17).

### 1.2. Fatos do sistema que moldaram as decisões

| # | Fato | Onde |
|---|------|------|
| F1 | O embrião da licença só tem `hwidRevogado(licencaId, hwid)`, lendo `public.licencas_hwids_revogados` | `apps/api/src/modulos/licenca/infra/legado/licencas-sql.ts:19` |
| F2 | **Backup e fiscal já usam** o `hwidRevogado` do embrião pelo `index.ts` (o `SUMMARY.md` da licença dizia que o fiscal ainda não usava: estava desatualizado e foi corrigido) | `backup/infra/legado/licencas-do-backup-sql.ts:48`, `fiscal/infra/legado/licencas-do-fiscal-sql.ts:80`, commit `e1cfd36` |
| F3 | O fiscal ainda lê, por SQL, `public.licencas`, `planos`, `modulos`, `plano_modulos`, `licencas_modulos_extras` (status, vencimento, módulos) e `empresas_fiscal_config` (a ficha, que é do fiscal) | `fiscal/infra/legado/licencas-do-fiscal-sql.ts:34-77` |
| F4 | `ficha-fiscal-sql.ts` lê `public.licencas` só para achar o `clienteId` (JOIN e `SELECT "clienteId"`) | `fiscal/infra/legado/ficha-fiscal-sql.ts:26`, `:50` |
| F5 | O backup lê `public.licencas` (+ clientes, planos) em `porId`, `paraOPainel`, `todosOsIds`, `statusDe`, e **grava** `licencas."hwidServidor"` em `assumirServidorSeVazio` (exceção da ADR-002 do backup) | `backup/infra/legado/licencas-do-backup-sql.ts:37-83` |
| F6 | A lista de módulos do **token** do legado é `base ∪ plano ∪ extras` (base = `modulos.incluidoPorPadrao`, sem filtro de `ativo`); a do **fiscal** é só `plano ∪ extras`, com `ativo = true` | `packages/database/src/repositories/licenca.repository.ts:50`, `modulo.repository.ts:54`; `licencas-do-fiscal-sql.ts:45-60` |
| F7 | O fiscal bloqueia qualquer status diferente de `ATIVA` (inclusive `VENCIDA` em carência); o conectar e o validar do legado **aceitam** `VENCIDA` com `carenciaAte` no futuro | `fiscal/dominio/direito-fiscal.ts:25`; `dispositivo.service.ts:771-778`, `:985-1000` |
| F8 | No legado, **9 arquivos de `apps/server/src`** usam o Prisma direto nas tabelas da licença: `cliente.service.ts`, `erp-auth.service.ts`, `erp-usuario.service.ts` e 6 do fiscal (`fiscal-comum.ts`, `fiscal-cota`, `fiscal-excedente`, `fiscal-franquia`, `fiscal-onboarding`, `fiscal-saude`). Confirmado com `grep -rlE '\.(licenca|licencaHistorico|licencaSessao|licencaHwidRevogado|licencaModuloExtra)\.(find|update|create|delete|upsert|count|aggregate|groupBy)' apps/server/src`. Além deles, **6 repositórios** de `packages/database` e **12 arquivos** do legado usam as funções desses repositórios | `apps/server/src/...`, `packages/database/src/repositories/{licenca,licenca-sessao,licenca-servidor,backup,modulo,plano}.repository.ts` |
| F9 | A **LIC-05 do legado** fez o guard do ERP recusar **máquina revogada** (`401 LICENCA_HWID_REVOGADO`). Ele **não** confere o **status** da licença: uma licença `REVOGADA`, `SUSPENSA` ou `BLOQUEADA` continua passando no guard enquanto o token não vence (até 7 dias). **S2 está resolvido só pela metade** | `core/guards/erp-licenca.guard.ts:55-61`, `:64-79` |
| F10 | A **LIC-09 do legado** resolveu as vagas: sessão sem heartbeat há mais de **10 minutos** não ocupa vaga; a vaga é contada e gravada com a linha da licença **trancada** (`SELECT ... FOR UPDATE`); heartbeat com token opcional (`404 SESSAO_INEXISTENTE` sem token, `403 HEARTBEAT_LICENCA_DIVERGENTE`) | `licenca-sessao.repository.ts:10`, `:71-96`; `dispositivo.service.ts:897-953` |
| F11 | **S1 continua aberto:** a chave é `START-` + 8 hexadecimais (32 bits), gerada em **3** lugares (o README do módulo fala em 4: o de `dispositivo.service.ts:768` sumiu); e o conectar **sem HWID** devolve token sem ocupar vaga | `cliente.service.ts:149`, `financeiro.service.ts:299`, `licenca.repository.ts:94`; `dispositivo.service.ts:797-806` |
| F12 | **S3 continua aberto no legado:** sem `LICENCA_PRIVATE_KEY`, o legado gera um par RSA e **imprime a chave privada** no log; `validarSegredosProducao` não exige as chaves da licença. No sistema novo, `LICENCA_PUBLIC_KEY` já é obrigatória no boot | `dispositivo.service.ts:146-171`; `core/config/secrets.ts:35`; `apps/api/src/plataforma/config/configuracao.ts:30` |
| F13 | **S6 continua aberto:** conectar e validar só têm o limite global de 100 chamadas/min do legado | `apps/server/src/app.module.ts:47` |
| F14 | O guard do sistema novo confere só a **assinatura** do token do ERP (síncrono, sem banco). Cada módulo confere status e máquina revogada por conta própria | `apps/api/src/plataforma/seguranca/guarda-de-rotas.ts:47-51` |
| F15 | O `/erp/auth/login` do legado (dono: `identidade`) chama o `DispositivoService.conectar` com `autenticado` e `servidor` (troca de servidor, revogação, e-mail de aviso) | `erp-auth.service.ts:136-143`; `dispositivo.service.ts:404-424` |
| F16 | O `/erp/conectar` **com chave** nunca manda e-mail (o aviso só sai no ramo `autenticado`); conectar, validar, heartbeat e desconectar não falam com Stripe | `dispositivo.service.ts:753-866` |
| F17 | O sistema novo **não tem** barramento de eventos nem outbox (`apps/api/src/plataforma/eventos/` não existe) e não manda e-mail | `ls apps/api/src/plataforma` |
| F18 | `public.licencas` é referenciada por chave estrangeira de 10 tabelas de outros assuntos (pagamentos, backups, consumo fiscal, emissão, comissões...) | `prisma/schema.prisma:332-346` (relações do model `Licenca`) |
| F19 | O gravador de contratos (PLAT-07) troca `uuid`, data e URL por coringas; não tem coringa para um **JWT** na resposta (o token do conectar e do validar muda a cada chamada) | `apps/api/testes/contrato/coringas.ts`; spec PLAT-07 §6.2 |
| F20 | Rotas antigas da licença que o ERP chama, sem gravação de contrato até hoje: `POST /erp/{conectar,validar,heartbeat,desconectar}`, `GET /erp/chave-publica` e as gêmeas em `/licenca/*` | `docs/relatorio-rotas-erp-2026-12-15.md` (itens 29, 31, 34, 57 e 67 da tabela de rotas, e as gêmeas a partir do item 107) |
| F21 | Os contratos citam um "ACORDO D-04, D-37, D-38" e uma "ADR-004" da licença (comentários do guard e do heartbeat). Esse acordo **não está** no repositório | `erp-licenca.guard.ts:13`, `:18`; `grep -rn "D-37"` sem resultado em `.md` |
| F22 | No painel, além de `renovar` (e-mail) e `trocar-plano` (Stripe), mais três ações têm efeito externo: `POST /licenca` (criar) manda a chave por e-mail; `POST /modulo/licenca/:id/extra` e `DELETE /modulo/licenca/:id/extra/:identificador` mexem na assinatura do Stripe. Bloquear, suspender, revogar e reativar **não têm regra de origem** (reativar aceita `REVOGADA`) e nenhuma grava em `licencas_hwids_revogados` | `dispositivo.service.ts:460-477`, `:483-516`; `modulo.controller.ts:104-185` |

## 2. Decisões

### A. Arquitetura e dados

| ID | Decisão | Motivo | Alternativa descartada |
|----|---------|--------|------------------------|
| D-01 **(decisão do dono)** | **Construir a fase 5 antes das fases 1 a 4 prontas**, em blocos: o bloco A (leitura pública e guarda do `/v2`) começa já; os blocos B e C são construídos sem tráfego; a **virada** exige Portão A, contratos verdes e fiscal e backup estáveis. Registrado na [ADR-001 da licença](./adr/ADR-001-CONSTRUIR-ANTES-DA-FASE-4.md) (Proposta) | O fiscal (fase 3) e o backup (fase 1) já dependem da licença; esperar a fase 4 deixaria o SQL deles na tabela da licença por meses. É o mesmo caminho do fiscal (ADR-001 e ADR-002 do fiscal) | Esperar a fase 4 (fere a dependência real dos módulos já construídos) |
| D-02 **(decisão do dono)** | Durante a fase 5 os dados continuam nas tabelas do **`public`**. O módulo licença, **dono** delas, lê e grava por `infra/legado/` (regra `backend-architecture` §4.4). O schema próprio `licenca` fica para a SPEC-16, **bloqueada** até a cobrança (fase 6) migrar e as chaves estrangeiras de F18 terem destino | O legado (cobrança, painel, login) continua gravando em `public.licencas` até as fases 4 e 6. Duas cópias dos dados exigiriam sincronia | Copiar para o schema `licenca` agora, com sincronia nos dois sentidos |
| D-03 | Quem lê identidade e catálogo (nome do cliente, plano, módulos) é a licença, por `infra/legado/` (SQL nas tabelas `clientes`, `planos`, `modulos`, `plano_modulos`), até a fase 4 | Mesma regra de F3: um arquivo de infra que se troca quando o dono migrar | Antecipar a fase 4 |
| D-04 | O embrião deixa de ser "só leitura que sirva a mais de um módulo": a licença oferece pelo `index.ts` o que **cada** consumidor precisa **da licença** (status, vencimento, servidor, módulos, ids, status em lote) e o comando `assumirServidorSeVazio` | Na fase 5 a licença é dona de verdade; a regra do embrião existia para não crescer antes da hora | Manter a regra e deixar o SQL nos consumidores |
| D-05 **(decisão do dono)** | As trocas nos adaptadores do fiscal e do backup (`infra/legado/`) são feitas **pela série da licença** (SPEC-02), como no embrião. Nenhum caso de uso, porta ou rota deles muda | Precedente do embrião (commits `4dc2df9`, `e1cfd36`); o arquivo de infra foi feito para ser trocado quando o dono migra | Uma spec FIS e uma BKP (mais burocracia, mesmo diff) |
| D-06 | **Sem eventos nesta série.** A licença não publica `LicencaCriada`, `LicencaStatusAlterado` etc. enquanto a plataforma não tiver barramento e outbox (F17). Quando tiver, uma spec nova publica | Não há onde publicar; inventar um barramento local fere o plano | Barramento só da licença |

### B. Regras de negócio

| ID | Decisão | Motivo | Alternativa descartada |
|----|---------|--------|------------------------|
| D-07 **(decisão do dono)** | `obterDireitos(licencaId).modulos` usa a **regra do token** do legado (`base ∪ plano ∪ extras vigentes`, F6). A SPEC-02 confere, antes da troca, se algum módulo-base é `NFE` (se for, o fiscal passaria a liberar onde hoje recusa) | Uma regra só para "o que a licença pode usar": a que o ERP já vê | Manter as duas regras |
| D-08 | `obterDireitos` devolve **fatos** (status, vencimento, carência, trial, servidor, limite, módulos). Cada consumidor continua com a **sua** regra de acesso (o fiscal recusa `VENCIDA` em carência; o conectar aceita) | Mudar a regra do fiscal mudaria resposta de rota em produção | Uma regra única de acesso para todos |
| D-09 | O domínio da licença copia as regras do legado **com** LIC-05, LIC-06 e LIC-09 do legado: janela de 10 minutos, limite = `plano.limiteUsuario` (padrão 1) + `usuariosExtras`, carência só com `carenciaAte`, token de até 7 dias, `proximaValidacaoEm` = mínimo entre 24 h e 1 h antes do horizonte | O comportamento de referência é o legado da `develop` (como no backup, ADR-003 do backup) | — |
| D-10 **(decisão do dono)** | **S1, a chave:** chave nova = `START-` + **32 hexadecimais maiúsculos** (128 bits), gerada **num lugar só** (domínio da licença; no legado, um gerador único na SPEC-11). As chaves antigas de 8 caracteres continuam valendo; não há troca forçada | Mesmo alfabeto de hoje (menor risco de o ERP recusar); trocar a chave de quem já tem quebraria lojas | Base32 agrupado (`START-XXXX-XXXX-...`); rotação forçada |
| D-11 **(decisão do dono)** | **S1, o HWID:** o `/v2` exige `hwid` no conectar e no validar (`422`). A rota antiga continua aceitando sem `hwid`, e o adaptador registra no log `semHwid: true` com a versão do ERP; quando os logs mostrarem zero por uma semana, uma nota de revisão passa a recusar | Contrato antigo não muda (regra `api-contract` §8) | Recusar já na rota antiga |
| D-12 **(decisão do dono)** | **S2:** no `/v2`, o guard da plataforma consulta a licença (status e máquina revogada) com cache de **30 segundos** (SPEC-03). Nas rotas antigas não muda nada no guard: os módulos já conferem (backup, fiscal) e as rotas da licença conferem no caso de uso. O resto de S2 (rotas `/erp/usuario/*` do legado, que só conferem a máquina) fica até a `identidade` migrar | Mudar o guard das rotas antigas mudaria respostas gravadas do fiscal e do backup | Corrigir o guard do legado agora (spec avulsa possível, se o dono pedir) |
| D-13 **(decisão do dono)** | **S6:** `POST /v2/erp/conexoes` e `POST /v2/erp/validacoes` com limite de **20 por minuto por IP**. A rota antiga mantém o limite global de 100/min | Lojas com vários caixas atrás do mesmo IP abrem o ERP juntas; 5/min bloquearia a loja | 5/min (o exemplo da regra `backend-architecture` §3) |
| D-14 | **S3:** no sistema novo, `LICENCA_PRIVATE_KEY` é obrigatória no boot **quando as rotas da licença estiverem ligadas** (variável `LICENCA_ROTAS_ATIVAS`), declarada no `config.ts` do módulo. A mesma chave do legado: o token assinado por um sistema vale no outro (volta no nginx sem derrubar ninguém) | Rollback seguro; segredo obrigatório no boot | Par de chaves novo (todos os ERPs teriam de baixar a chave pública de novo) |

### C. Contrato da API

| ID | Decisão | Motivo | Alternativa descartada |
|----|---------|--------|------------------------|
| D-15 | As rotas antigas `POST /erp/{conectar,validar,heartbeat,desconectar}`, `GET /erp/chave-publica` e as gêmeas `/licenca/{conectar,validar,heartbeat,desconectar,chave-publica}` são atendidas pelo `legado-erp` com caminho, segurança, status e corpo **idênticos** ao legado da `develop` (com LIC-05, LIC-06 e LIC-09 do legado), inclusive os três formatos de erro | Regra `api-contract` §8 | — |
| D-16 | Rotas `/v2` do ERP: `POST /v2/erp/conexoes`, `POST /v2/erp/validacoes`, `POST /v2/erp/heartbeats`, `POST /v2/erp/conexoes/encerrar`, `GET /v2/erp/chave-publica`. Do painel: `/v2/licencas` e ações em `/v2/licencas/{id}/<acao>` (SPEC-13) | Recurso no plural e ação como verbo no fim (`api-contract` §2). `chave-publica` é singular porque é uma só | `/v2/erp/licencas/conectar` (verbo no meio) |
| D-17 **(decisão do dono)** | Esta série chama as specs de **SPEC-01 a SPEC-16** e cita as correções antigas como "LIC-05 do legado" | Pedido do dono (arquivos `SPEC-01-...`); o nome LIC-05 já existe em ADRs do backup | Começar a série no número 10 |

### D. Migração

| ID | Decisão | Motivo | Alternativa descartada |
|----|---------|--------|------------------------|
| D-18 **(decisão do dono)** | `/erp/auth/login`, `/erp/auth/*`, `/erp/auto-cadastro`, `/erp/auto-cadastro/confirmar` e `/erp/usuario/*` ficam com a **`identidade`** (fase 4). Consequência: o `DispositivoService.conectar` do legado continua existindo (o login o usa, F15) até a `identidade` migrar; a SPEC-15 apaga só o resto | Login prova identidade e mexe em cliente e e-mail, assunto da `identidade` | Levar o login para a licença |
| D-19 **(decisão do dono)** | No painel, a SPEC-13 leva as ações **sem Stripe e sem e-mail**: listar, buscar, alertas, detalhe, bloquear, suspender, revogar, reativar, cortesia, usuários extras, resetar usuários, trocar dispositivo, apagar e a leitura dos módulos da licença. Ficam no legado: `criar` e `renovar` (mandam e-mail com a chave, fase 2), `trocar-plano` e conceder ou retirar módulo extra (Stripe, fase 6). O nginx vira rota por rota. *Revisão 0: `criar` e módulos extras saíram da lista depois de conferidos no código (F22)* | Não dá para mandar e-mail nem falar com o Stripe pelo sistema novo hoje | Virar o painel inteiro depois das fases 2 e 6 |
| D-20 | Tarefas da licença no pg-boss (marcar vencidas, limpar sessões mortas), **desligadas por padrão**, com a chave `LICENCA_TAREFAS_NO_LEGADO` no legado para desligar as de lá na virada. O alerta de vencimento por e-mail fica no legado (fase 2) | Mesmo desenho do backup (BKP-04 e BKP-06) | Duas rotinas rodando juntas |
| D-21 | A virada da licença **nunca** na mesma janela da virada do fiscal ou da cobrança (regra `strangler-migration` §6) | Risco alto | — |
| D-22 **(decisão do dono)** | **Premissa nova (fork → produção por PRs):** tratada como premissa a confirmar. A ADR-003 do backup diz que nada do fork vai a produção; ela **não** é reescrita aqui. Para a licença: as gravações de contrato (SPEC-04) são feitas contra o legado da `develop`, e a virada (SPEC-12) exige confirmar que o legado **em produção** tem as LIC-05, LIC-06 e LIC-09 do legado; se não tiver, regravar contra o que está em produção | O contrato é o que as lojas recebem hoje | Assumir que produção = `develop` |
| D-23 **(decisão do dono)** | **Fiscal em produção pela rota nova** (informado pelo dono, ainda não refletido no `_arquitetura/SUMMARY.md`): a SPEC-02 só mexe no adaptador do fiscal com os contratos do fiscal verdes antes e depois e entra em produção numa janela própria, fora de qualquer virada | A troca muda a origem dos dados de uma rota que emite nota | Trocar junto com o backup |

## 2.1. Decisões fechadas em 2026-12-23

Registradas a partir das respostas do dono. Quando uma decisão aqui contraria um item acima, vale esta seção.

| ID | Decisão | Origem |
|----|---------|--------|
| D-01 | **Aceita.** Construir a fase 5 antes da fase 4 | ADR-001 aceita |
| D-04 | A licença oferece pelo `index.ts` o que cada consumidor precisa (só dados) | SPEC-02 revisada |
| D-05 | A troca dos adaptadores do fiscal e do backup é feita pela série da licença (SPEC-02) | Resposta do dono no bloco 1 |
| D-07 | A regra dos módulos liberados é a do token (base + plano + extras). Só o NFE-base muda a resposta do fiscal, e a P-02 confirmou que não há NFE-base em produção | Resposta do dono no bloco 1 |
| D-08 | **Substituído:** a licença é a única autorização do ERP. Fiscal e backup não têm regra de acesso própria | Decisão do dono (2026-12-23) |
| D-12 | **Substituído** pelas decisões D1 a D10 da SPEC-03 (guard global, cache de fatos, rotas antigas fora até a SPEC-15). Implementado em 2026-12-23 | SPEC-03 |
| D-22 | **Premissa nova:** o código do fork chega à produção **por PR ao projeto real `aalan-big/plataformaADM`**. A ADR-003 do backup diz o contrário ("nada do fork vai a produção") e precisa de revisão | Resposta do dono no bloco 1 |
| D-23 | A troca do adaptador do fiscal entra em produção numa janela própria, com contratos verdes antes e depois e plano de volta | Resposta do dono no bloco 1 |

**Consequências das decisões acima:**
- O Bloco A só vai à produção por PR ao projeto `aalan-big`. Esse PR é uma ação de publicação: não será aberto sem pedido explícito seu.
- A ADR-003 do backup e o `_arquitetura/SUMMARY.md` precisam ser revisados por causa do D-22.
- A SPEC-12 continua exigindo que as correções LIC-05, LIC-06 e LIC-09 do legado estejam em produção, e agora isso é verificado no projeto `aalan-big`, e não na `develop` deste fork.

| D-02 | Dados continuam no `public` até as fases 4 e 6 | Confirmação do dono (2026-12-23): recomendação aceita |
| D-03 | Licença lê identidade e catálogo por `infra/legado` até a fase 4 | Idem |
| D-06 | Nenhum evento nesta série | Idem |
| D-09 | Domínio copia as regras do legado, com LIC-05, LIC-06 e LIC-09 | Idem |
| D-16 | Nomes das rotas `/v2` | Idem |
| D-17 | Nomes das specs `SPEC-NN` | Idem |
| D-20 | Tarefas da licença desligadas por padrão | Idem |
| D-21 | Virada da licença nunca na mesma janela do fiscal ou da cobrança | Idem |

| D-10 | Chave nova: `START-` + 32 hexadecimais maiúsculos (128 bits), gerada num lugar só. As chaves antigas continuam valendo | Resposta do dono (Bloco B). P-01 respondida: a SPEC-11 está liberada |
| D-11 | O `/v2` exige `hwid` no conectar e no validar (422 se faltar). A rota antiga aceita sem `hwid` e registra `semHwid` no log até zerar por uma semana | Resposta do dono (Bloco B) |
| D-13 | Limite de 20 por minuto por IP nas rotas `/v2` de conectar e validar. A rota antiga mantém 100 por minuto | Resposta do dono (Bloco B) |
| D-14 | `LICENCA_PRIVATE_KEY` obrigatória no boot quando as rotas da licença estão ligadas, a mesma chave do legado | Resposta do dono (Bloco B) |

| D-18 | **Aceita.** Login, auto-cadastro e `/erp/usuario/*` ficam com a `identidade` (fase 4). O legado mantém o `conectar` só para o login até lá | Resposta do dono (2026-12-23) |
| D-19 | **Substituída.** Nada do painel migra nesta fase: ele espera as fases 2 e 6 e vira **de uma vez**. A SPEC-13 e a SPEC-14 ficam paradas. *Consequência:* a SPEC-15 se divide em parte 1 (ERP, depois da SPEC-12) e parte 2 (painel, depois da SPEC-14) | Resposta do dono (2026-12-23), diferente da recomendação do agente |
| SPEC-13 §7, decisão 4 | Reativar licença revogada ou vencida: copiar o legado como está, sem trava. Uma trava pode vir depois, em spec própria | Resposta do dono (2026-12-23) |

**Nenhuma pergunta aberta** (2026-12-23): da P-01 à P-13 e da D-01 à D-23, tudo respondido. Sobram duas ações do dono: enviar o nginx real
antes da primeira virada (P-04) e testar a chave de 38 caracteres numa loja antes de publicar a SPEC-11 (P-01).
A revisão das SPEC-04 a SPEC-16 (2026-12-23) abriu a P-04 e as P-06 a P-13 (§6). Todas foram respondidas no mesmo dia.

## 3. Consequências

- **ERP:** nada muda nas rotas antigas (D-15). As rotas `/v2/erp/*` da licença ficam prontas para uma versão futura do ERP, que precisa mandar `X-ERP-Versao` e o `hwid` sempre.
- **Fiscal e backup:** deixam de ter SQL na tabela da licença (SPEC-02), menos o que é de outro dono: a ficha fiscal (fiscal) e o nome do cliente e o plano no painel do backup (`identidade`, `catalogo`).
- **Plataforma:** ganha uma porta para o guard consultar a licença (SPEC-03) e um coringa de JWT no gravador (SPEC-04).
- **Legado:** ganha a chave `LICENCA_TAREFAS_NO_LEGADO` (SPEC-10) e o gerador único de chave forte (SPEC-11). Perde as rotas da licença só na SPEC-15.
- **Painel:** nenhuma tela muda nesta série; o repasse continua chamando as rotas antigas, viradas no nginx.

## 4. Rotas e códigos de erro

Rotas antigas: ver D-15 e a SPEC-04 (cenários gravados). Rotas novas: SPEC-07 §4 (ERP) e SPEC-13 §4 (painel).
Códigos novos do `/v2` (o domínio cria; os da rota antiga não mudam): `LICENCA_NAO_ENCONTRADA` (404), `LICENCA_SUSPENSA`,
`LICENCA_REVOGADA`, `LICENCA_BLOQUEADA`, `LICENCA_AGUARDANDO` (403), `LICENCA_VENCIDA` (403), `LICENCA_TRANSFERIDA` (403),
`LIMITE_DISPOSITIVOS` (409), `SESSAO_INEXISTENTE` (404), `LICENCA_HWID_REVOGADO` (401, guard), `LIMITE_EXCEDIDO` (429).

## 5. Mapeamento das specs

Ver [`specs/licenca/README.md`](../../specs/licenca/README.md) §1 e §2 e o [roteiro](../../specs/licenca/ROTEIRO-IMPLEMENTACAO.md).

## 6. Pontos pendentes

As decisões marcadas **(decisão do dono)** acima. Além delas:

- P-01 O ERP aceita uma chave de 38 caracteres (`START-` + 32)? Precisa do time do ERP (D-10).
  **Respondida pelo dono (2026-12-23):** fechada como **aceita**, com um teste antes da produção. *Evidência:* no código do ERP
  (repositório `start-big`, commit `b98bd6a`, de 2026-11-16) a chave chega pela API sem limite de tamanho (`schemas/licenca/cadastro.py`), é
  cifrada e guardada numa coluna `Text` (`models/configuracao_licenca.py`), e nenhuma tela para digitá-la foi achada. Versões mais antigas instaladas nas
  lojas não foram vistas: por isso o teste com uma loja (SPEC-11 §9).
- P-02 Algum módulo com `incluidoPorPadrao = true` é `NFE` em produção? O dono pode conferir com `scripts/auditar-modulos.ts` (D-07).
  **Respondida pelo dono (2026-12-23):** **não**. Só recebe o NFE a licença com plano fiscal (palavra do dono; o banco não foi consultado).
- P-03 O acordo da licença citado nos comentários (D-04, D-37, D-38, "ADR-004") existe em outro lugar? Se existir, vale trazer para `docs/licenca/` (F21).
  **Respondida pelo dono (2026-12-23):** dado como **perdido**. Não está no histórico da `develop`, em outras seis branches
  conferidas nem no repositório do ERP. Nas citações antigas dos comentários do código (ex.: D-32, D-38), vale o que o código faz; **não**
  são as decisões de mesmo número deste acordo.

### 6.1. Perguntas levantadas na revisão das SPEC-04 a SPEC-16 (2026-12-23)

Nenhuma reabre uma decisão fechada: são pontos em que duas decisões, ou uma decisão e o código, não combinam. A recomendação é do agente;
**vale só depois da resposta do dono**. (A SPEC-02 já citava a P-04 e a P-06, mas elas não estavam escritas em lugar nenhum. O número P-05
não foi usado. O fato F23, citado nas SPEC-02 e 03, também não está na tabela da §1.2: é "a ponte `/erp/fiscal/*` está em produção".)

- **P-04 — O nginx real da VPS pode ser versionado?** O `rotas.conf` do repositório ainda manda `/erp/fiscal/` para o legado, mas a ponte está
  em produção no sistema novo. Publicar o arquivo do repositório tiraria a emissão da NotaBig. *Recomendação:* o dono copia a configuração
  real para `infra/nginx/` antes de qualquer virada. **Bloqueia:** SPEC-12 e SPEC-14 (e a SPEC-02, que já a citava).
  **Respondida pelo dono (2026-12-23):** recomendação aceita. A construção segue; **antes de qualquer mudança no nginx**, o dono envia o
  `rotas.conf` e o `upstreams.conf` reais, sem segredos. Até lá, o `rotas.conf` do repositório **não pode ser publicado**. Não trava mais a SPEC-02.
- **P-06 — Quantas notas o sistema novo já emitiu em produção?** Citada pela SPEC-02 como conferência antes de trocar o adaptador do
  fiscal. **Bloqueia:** SPEC-02.
  **Respondida pelo dono (2026-12-23):** cerca de **50** (número aproximado, informado pelo dono).
- **P-07 — O que protege as rotas antigas quando os guards do fiscal e do backup saírem?** A SPEC-03 apaga o `ErpFiscalGuard` e o
  `MaquinaNaoRevogadaGuard`, e a D4 deixa as rotas antigas fora do guard global. Mas são esses dois guards que protegem as rotas antigas
  hoje (`legado-erp/fiscal/nfe-legado.controller.ts:33`, `config-legado.controller.ts:27`, `legado-erp/backup/erp-backup-legado.controller.ts:27`).
  Fazendo as duas coisas, a ponte do fiscal **em produção** ficaria sem conferir máquina revogada, status, vencimento e módulo NFE, e sem o
  emitente que o guard descobre. *Recomendação:* (a) tirar os guards só dos controllers do `/v2` e mantê-los, com
  `exigirDireitoFiscal`, só para as rotas antigas até a SPEC-15. Alternativa: (b) pôr as rotas antigas no guard global já, com tradução para
  o formato antigo (contraria a D4). A (a) muda o critério de aceite da SPEC-03 que pede `grep` sem resultado. **Bloqueia:** SPEC-03.
  **Respondida pelo dono (2026-12-23):** opção (a): os guards saem só do `/v2` e ficam nas rotas antigas até a SPEC-15.
- **P-08 — Como o guard global pula as rotas antigas?** O código da SPEC-03 §6.2 confere toda rota que tenha `req.erp`, e as antigas têm: do
  jeito escrito, a D4 não acontece. *Recomendação:* o guard lê o carimbo da plataforma (`QUEM_PODE_CHAMAR`) e só age quando ele é `'erp'`.
  **Bloqueia:** SPEC-03 e SPEC-08.
  **Respondida pelo dono (2026-12-23):** o guard lê o carimbo da plataforma e só age em `'erp'`.
- **P-09 — O que o backup do `/v2` responde com licença recusada?** A tabela da SPEC-03 §4 diz que hoje é `403 LICENCA_<STATUS>`, mas isso é só
  o fiscal. No backup (`backup/dominio/direito-ao-backup.ts`, `aplicacao/consultar-status.ts`, `confirmar-envio.ts`): envio e restauração
  respondem `403 BACKUP_PLANO_INATIVO`; o `status` responde **`200`** com `planoPermiteBackup: false` e o motivo; e o `confirmar` nem olha a
  licença. Com o guard global, os três viram `403 LICENCA_<STATUS>`: o ERP perde a tela que explica o bloqueio, e um envio já feito
  quando a licença é suspensa não consegue ser confirmado. *Recomendação:* aceitar o código novo no envio e na restauração, e
  dispensar `status` e `confirmar` com `@SemVerificacaoDeLicenca(motivo)`, mantendo neles a conferência de máquina revogada.
  **Bloqueia:** SPEC-03.
  **Respondida pelo dono (2026-12-23):** `status` e `confirmar` continuam como hoje, ainda recusando máquina revogada; envio e restauração passam a `403 LICENCA_<STATUS>`. Na SPEC-03 virou o carimbo `@SemConferirSituacao(motivo)`, porque o `@SemVerificacaoDeLicenca` não confere nem a máquina.
- **P-10 — O que acontece com as rotas antigas na SPEC-15?** A D4 diz "fora até a SPEC-15"; a D-15 diz que a resposta das rotas antigas
  é idêntica ao legado. Entrar no guard global muda respostas gravadas (ex.: `BACKUP_PLANO_INATIVO`). *Recomendação:* na SPEC-15 elas
  passam a usar a regra da licença com o erro **traduzido** para o formato antigo pelo `legado-erp`; os contratos continuam verdes.
  **Bloqueia:** parte da SPEC-15.
  **Respondida pelo dono (2026-12-23):** recomendação aceita. Regra da licença, resposta no formato antigo; as lojas não percebem mudança.
- **P-11 — Máquina revogada no heartbeat do `/v2`: um código ou dois?** O guard responde `401 LICENCA_HWID_REVOGADO`; se a revogação aconteceu
  há menos de 30 s, o cache ainda não sabe e quem recusa é o caso de uso, com `403 LICENCA_TRANSFERIDA`. *Recomendação:* no heartbeat do
  `/v2`, o controller traduz para o mesmo `401 LICENCA_HWID_REVOGADO`; `LICENCA_TRANSFERIDA` fica só no conectar e no validar.
  **Bloqueia:** nada na construção; responder antes de o `/v2` receber tráfego.
  **Respondida pelo dono (2026-12-23):** recomendação aceita. No heartbeat do `/v2`, sempre `401 LICENCA_HWID_REVOGADO`.
- **P-12 — Qual o texto da mensagem única (D2)?** A D2 decidiu que há uma só, mas não o texto. A proposta está na SPEC-05 §6.6. **Bloqueia:**
  o tráfego nas rotas `/v2`, não a construção.
  **Respondida pelo dono (2026-12-23):** aceitos os textos da SPEC-05 §6.6.
- **P-13 — O teste 10 da SPEC-03 contradiz a D7?** Ele espera que a licença reativada passe já na chamada seguinte. Com o cache de fatos, ela
  continua recusada por até 30 s, que é o que a D7 aceitou. *Recomendação:* reescrever o teste 10 para "31 s depois, passa".
  **Bloqueia:** SPEC-03 (só o texto do teste).
  **Respondida pelo dono (2026-12-23):** o teste 10 foi reescrito; a D7 não muda.

### 6.2. Perguntas levantadas na implementação do bloco A (2026-12-23)

- **P-14 — O teste do fiscal que diz "módulo-base não conta" pode mudar?** A SPEC-02 pedia os testes do fiscal "sem alteração", mas o caso 14 de
  `licencas-do-fiscal-sql` afirmava o contrário da D-07.
  **Respondida pelo dono (2026-12-23):** seguir a D-07 e atualizar o teste. Nenhuma gravação de contrato muda.
- **P-15 — No `/v2` do fiscal, loja sem ficha que também manda corpo inválido recebe qual erro primeiro?** Com a D10 (emitente chamado
  explicitamente, depois de o corpo ser conferido), o `422` passa a vir antes do `409 EMPRESA_FISCAL_NAO_CONFIGURADA`.
  **Respondida pelo dono (2026-12-23):** seguir a D10. As rotas antigas não mudam.

## 7. Fora do escopo (registrado)

- Login, auto-cadastro, usuário do ERP: fase 4 (`identidade`), D-18.
- Todo o painel da licença: depois das fases 2 e 6 (D-19, §2.1).
- Ouvinte de `PagamentoConfirmado`; `stripeSubscriptionId` e `carenciaAte` gravados pelo webhook: fase 6 (`cobranca`), D-19.
- E-mails da licença (aviso de troca, chave renovada, alerta de vencimento): fase 2 (`comunicacao`), D-20.
- Telas do painel (`apps/web/src/app/dispositivos/`, `ModalDetalhe.tsx`): fora desta série.
- Cotas por módulo no `obterDireitos` (o plano cita "cotas"): sem consumidor hoje (a FIS-10 foi arquivada). Entra quando alguém precisar.
