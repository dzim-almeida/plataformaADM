# Licença 13 — Gestão da licença pelo painel (ações sem Stripe e sem e-mail)

| Campo        | Valor |
|--------------|-------|
| Status       | Backlog (**parada**: espera as fases 2 e 6, D-19) |
| Lugar        | Sistema novo (`modulos/licenca/aplicacao/admin/`, `modulos/licenca/http/`, `modulos/legado-erp/licenca/`) |
| Fase         | 5 · Licença (bloco C) |
| Dependências | SPEC-07 (SQL e portas); SPEC-04 (o gravador, para gravar as rotas do painel antes) |
| Bloqueia     | SPEC-14 |
| Referência   | [acordo](../../docs/licenca/ACORDO.md) D-16, D-19 (corrigida nesta revisão, F22); `apps/server/src/features/dispositivos/dispositivo.controller.ts:33-165`; `dispositivo.service.ts:449-760`; `apps/server/src/features/modulo/modulo.controller.ts:97-185`; exemplo de rota antiga do painel no `legado-erp`: `legado-erp/backup/backups-legado.controller.ts` |

> **Revisão 1 (2026-12-23) — conferida contra o acordo §2.1.** A lista de ações não muda. Fica claro que as rotas do admin não passam pelo
> guard da licença, e a §6.4 passa a falar do cache de **fatos** (SPEC-03, D7): ele atrasa o bloqueio **e** a reativação.
>
> **Revisão 2 (2026-12-23) — D-19 respondida: nada do painel migra agora.** O painel vira de uma vez, depois das fases 2 (e-mail) e 6 (Stripe).
> Esta spec fica **parada**, e o texto abaixo é o desenho parcial anterior, guardado como ponto de partida. Ao desbloquear, revisar antes de
> implementar: `criar`, `renovar`, `trocar-plano` e os módulos extras passam a fazer parte do escopo (§2). A §7, decisão 4, também foi
> respondida: reativar continua sem trava, como no legado.

**Pré-requisitos pendentes:**
- **Fase 2** (`comunicacao`, e-mail) e **fase 6** (`cobranca`, Stripe) prontas: bloqueiam a spec inteira (D-19).
- Revisão do escopo da §2 quando as duas fases terminarem.

> **Ação do admin:** o que o operador da StartBIG faz no painel numa licença (bloquear, revogar, dar cortesia...). São rotas
> protegidas por `@RotaDoAdmin()`: só quem tem o token do painel com papel `ADMIN` entra.

## 1. Objetivo

Levar para o sistema novo as ações do admin sobre a licença que **não** mandam e-mail e **não** falam com o Stripe, nas
rotas antigas (formato do legado, pelo `legado-erp`) e nas `/v2/licencas`. As que mandam e-mail ou mexem no Stripe ficam no
legado até as fases 2 e 6.

## 2. Escopo

**Conferido no código (F22):** `criarLicenca` manda a chave por e-mail (`dispositivo.service.ts:460-477`); `renovar` manda
e-mail (`:665-690`); `trocarPlano` fala com o Stripe (`:583-640`); conceder e retirar módulo extra falam com o Stripe
(`modulo.controller.ts:104-185`). Por isso a lista abaixo difere da D-19 original.

**Dentro do escopo (vão para o sistema novo)**

| Rota antiga | Ação |
|-------------|------|
| `GET /licenca` (`status`, `isTrial`, `q`) | Listar |
| `GET /licenca/alertas?dias=` | Vencendo ou vencidas (padrão 30 dias) |
| `GET /licenca/cliente/:clienteId` | Por cliente |
| `GET /licenca/:id` | Detalhe com histórico |
| `DELETE /licenca/:id` | Apagar (recusa com pagamento: "Use Revogar") |
| `PATCH /licenca/:id/cortesia` | Somar dias |
| `PATCH /licenca/:id/resetar-usuarios` | Zerar sessões |
| `PATCH /licenca/:id/adicionar-extra`, `/remover-extra` | Usuários extras (vagas) |
| `PATCH /licenca/:id/bloquear`, `/suspender`, `/revogar`, `/reativar` | Mudar status |
| `PATCH /licenca/:id/trocar-dispositivo` | Encerrar sessões e liberar trocas |
| `GET /modulo/licenca/:licencaId` | Módulos da licença, detalhados |

**Fora do escopo (ficam no legado)**

| Rota antiga | Por quê | Quando sai |
|-------------|---------|------------|
| `POST /licenca` (criar) | Manda a chave por e-mail | Fase 2 |
| `POST /licenca/:id/renovar` | Manda e-mail; gera chave nova | Fase 2 |
| `PATCH /licenca/:id/trocar-plano` | Stripe | Fase 6 |
| `POST /modulo/licenca/:id/extra`, `DELETE /modulo/licenca/:id/extra/:identificador` | Stripe | Fase 6 |
| `GET /licenca/planos`, `GET/PATCH /modulo` | Catálogo (planos e módulos) | Fase 4 |
| `/licenca/renovacao/*` | Cobrança | Fase 6 |
| `POST /licenca/auto-cadastro` | Identidade (D-18) | Fase 4 |

## 3. Arquivos afetados

| Arquivo | Ação | O quê |
|---------|------|-------|
| `licenca/aplicacao/admin/*.ts` | criar | Um caso de uso por ação: `ListarLicencas`, `BuscarLicenca`, `LicencasEmAlerta`, `ApagarLicenca`, `DarCortesia`, `ResetarUsuarios`, `AlterarUsuariosExtras`, `MudarStatusDaLicenca`, `LiberarTrocaDeDispositivo`, `ModulosDaLicenca` |
| `licenca/aplicacao/portas/licencas-do-admin.ts` | criar | Leitura com filtros, histórico, gravação de status e extras |
| `licenca/infra/legado/licencas-do-admin-sql.ts` | criar | SQL no `public` (`licencas`, `licencas_historico`, `licencas_sessoes`, `clientes`, `planos`, `modulos`) |
| `licenca/http/licencas.controller.ts` | criar | `/v2/licencas` (§4) |
| `legado-erp/licenca/licencas-painel-legado.controller.ts` | criar | Rotas antigas da tabela, formato antigo, `@RotaDoAdmin()` |
| `legado-erp/licenca/esquemas-do-legado.ts` | alterar | Corpos de `cortesia` |
| `apps/api/testes/contrato/licenca-painel/*.json` | criar | Gravações P1–P14 (§10) |
| `licenca/testes/**` | criar | Testes da §10 |

## 4. Contrato da API

**Rotas antigas:** mesmo método, caminho, corpo, status e mensagens do legado (gravações P1–P14). Respostas do legado:
`{ data }` nas leituras e `{ msg, ... }` nas ações (ex.: `{ msg: 'Usuário extra removido.', usuariosExtras }`).

**Rotas `/v2` (D-16), todas `@RotaDoAdmin()`:**

| Método e rota | Corpo | Resposta |
|---------------|-------|----------|
| `GET /v2/licencas?status=&trial=&busca=&pagina=` | — | `200 { itens, total }` |
| `GET /v2/licencas/alertas?dias=` | — | `200 { itens }` |
| `GET /v2/licencas/{id}` | — | `200` licença + histórico + módulos; `404 LICENCA_NAO_ENCONTRADA` |
| `DELETE /v2/licencas/{id}` | — | `204`; `409 LICENCA_COM_PAGAMENTOS` |
| `POST /v2/licencas/{id}/cortesia` | `{ dias, observacao? }` (limites do `cortesiaLicencaSchema` do legado) | `200` licença; `409 LICENCA_REVOGADA` |
| `POST /v2/licencas/{id}/status` | `{ acao: 'bloquear' \| 'suspender' \| 'revogar' \| 'reativar' }` | `200` (sem regra de origem, como o legado, §6.2) |
| `POST /v2/licencas/{id}/usuarios-extras` | `{ variacao: 1 \| -1 }` | `200 { usuariosExtras }`; `409 SEM_USUARIO_EXTRA` |
| `POST /v2/licencas/{id}/sessoes/encerrar` | `{ liberarTrocas: boolean }` | `204` (resetar = `false`; trocar dispositivo = `true`) |

A chave de ativação aparece **mascarada** no `/v2` (`START-1A2B…9F0E`, 4 primeiros e 4 últimos) e inteira só no
`GET /v2/licencas/{id}`. Nas rotas antigas, como o legado (inteira), para não quebrar o painel (§7, decisão 2).

## 5. Dados e eventos

Escreve no `public` (D-02): `licencas.status`, `dataVencimento`, `usuariosExtras`, `atualizadoEm`; insere em
`licencas_historico` (mesmos `tipo` e `observacao` do legado: `BLOQUEIO`/"Bloqueado pelo administrador", `SUSPENSAO`,
`REVOGACAO`, `REATIVACAO`, e os da cortesia e da troca de dispositivo); apaga em `licencas_sessoes`. Bloquear, suspender e
revogar também zeram `totalUsuarios`. **Nenhuma** ação grava em `licencas_hwids_revogados` (o legado só grava lá na troca de
servidor, F15). Sem evento (D-06).

## 6. Especificação técnica

### 6.1 Regras copiadas do legado
Cada caso de uso copia **a regra e a mensagem** do método do `DispositivoService` com o mesmo nome. O teste de contrato é o
juiz: onde o legado tiver uma regra que a spec não descreve, vale a gravação.

### 6.2 Trocas de status (`dispositivo.service.ts:483-516`)
O legado **não tem regra de origem**: qualquer status vai para qualquer um dos quatro.

| Ação | Status novo | Também faz | Histórico |
|------|-------------|------------|-----------|
| `bloquear` | `BLOQUEADA` | Apaga as sessões; `totalUsuarios = 0` | `BLOQUEIO` · "Bloqueado pelo administrador" |
| `suspender` | `SUSPENSA` | Apaga as sessões; `totalUsuarios = 0` | `SUSPENSAO` · "Suspenso pelo administrador" |
| `revogar` | `REVOGADA` | Apaga as sessões; `totalUsuarios = 0` | `REVOGACAO` · "Revogado pelo administrador" |
| `reativar` | `ATIVA` | Nada (inclusive de `REVOGADA` e de licença já vencida) | `REATIVACAO` · "Reativado pelo administrador" |

A única regra de status nas ações é a da **cortesia**: recusa licença `REVOGADA` ("Licença revogada — reative antes de
conceder cortesia."). Esta spec copia isso sem mudar. Criar uma máquina de estados (ex.: `REVOGADA` não volta) é a §7,
decisão 4.

### 6.3 Apagar
Apaga as sessões e a licença numa transação. Com pagamento (`pagamentos` ligado à licença), recusa como o legado
(`400` com "Use Revogar" na rota antiga; `409 LICENCA_COM_PAGAMENTOS` no `/v2`). As outras tabelas com chave estrangeira para
`licencas` seguem o `onDelete` do `prisma/schema.prisma` do legado (nenhuma mudança).

### 6.4 Efeito no ERP
- **`/v2/erp/*`:** a mudança vale em até **30 s**, para bloquear e para **reativar** (cache de fatos do guard global, SPEC-03, D7). O suporte
  precisa saber disso: depois de reativar, a loja pode ver a recusa por mais alguns segundos.
- **Conectar e validar:** valem na hora, nas duas versões (o caso de uso lê o banco, SPEC-06).
- **Rotas antigas com token:** continuam como hoje, fora do guard global até a SPEC-15 (SPEC-03, D4), com os guards atuais do fiscal e do backup (P-07).

As ações desta spec **não** limpam o cache do guard: o atraso foi aceito pelo dono (D7).

As rotas `@RotaDoAdmin()` não passam pelo guard da licença: o token do painel não preenche `req.erp`. O admin precisa conseguir abrir e
reativar uma licença bloqueada.

## 7. Decisões desta spec

1. **(substituída pela D-19 em 2026-12-23: o painel vira inteiro)** Tirar `criar` e os módulos extras da lista da D-19, porque mandam e-mail ou falam com o Stripe (F22).
   Alternativa: levar `criar` sem o e-mail (o cliente deixa de receber a chave): recusada, muda o comportamento.
2. Chave inteira nas rotas antigas e mascarada nas listas do `/v2`. Mascarar na rota antiga quebraria a tela do painel que
   mostra a chave para o operador copiar.
3. Duas ações do legado (`resetar-usuarios` e `trocar-dispositivo`) viram uma rota só no `/v2`, com `liberarTrocas`.
4. **(respondida pelo dono em 2026-12-23: opção (a), copiar sem regra)** Regras de troca de status: o legado deixa reativar uma licença revogada e reativar uma vencida (volta
   `ATIVA` com `dataVencimento` no passado; o cron da madrugada a marca `VENCIDA` de novo). Opções: (a) copiar sem regra
   (recomendado nesta série: o contrato fica igual e a virada é segura); (b) criar a regra no `/v2` e deixar a rota antiga
   sem; (c) criar nas duas (muda o comportamento do painel). Se escolher (b) ou (c), vira uma spec nova depois da SPEC-14.

## 8. Ajustes em outras specs

- ACORDO D-19: a lista passa a ser a da §2 (feito nesta revisão, F22).
- SPEC-14: vira só as rotas da tabela "dentro do escopo".

## 9. Critérios de aceite

- [ ] Gravações P1–P14 passam contra o `legado-erp`.
- [ ] As rotas `/v2/licencas*` estão no OpenAPI e recusam sem `@RotaDoAdmin` (401) e com papel diferente de `ADMIN` (403).
- [ ] Nenhum caso de uso desta spec importa e-mail, Stripe ou Asaas (`npm run fronteiras` verde).
- [ ] `npm run typecheck --workspace=apps/api` e `npm run test:api` verdes.

## 10. Casos de teste

**Contrato (gravadas contra o legado antes de escrever o código):** P1 listar com filtro; P2 alertas; P3 por cliente;
P4 detalhe; P5 detalhe inexistente (404); P6 apagar sem pagamento; P7 apagar com pagamento (400); P8 cortesia; P9 resetar;
P10 adicionar extra; P11 remover extra sem extra; P12 bloquear; P13 revogar, cortesia (recusa) e reativar (aceita); P14 módulos da licença.

**Domínio e casos de uso**
1. Cada linha da tabela da §6.2: status novo, sessões apagadas, `totalUsuarios` e o histórico com o texto exato.
2. Cortesia em licença `REVOGADA` → erro com a mensagem do legado; em `ATIVA` → soma os dias pela mesma regra de
   `darCortesiaEmDias` (`packages/database`) e devolve os cinco campos do legado.
3. Remover extra com `usuariosExtras = 0` → erro com a mensagem do legado.
4. Revogar: o `/v2/erp/heartbeats` da licença recusa (`403 LICENCA_REVOGADA`) depois do cache de 30 s; nada é gravado em
   `licencas_hwids_revogados`.
   Reativar: o heartbeat volta a passar depois dos mesmos 30 s.
5. Trocar dispositivo apaga todas as sessões, zera as conexões e grava o histórico de liberação.
6. Apagar com pagamento não apaga nada (transação desfeita).

**HTTP**
7. Cada rota `/v2/licencas*` sem token → 401; token de cliente → 403.
8. Lista do `/v2` mostra a chave mascarada; detalhe mostra inteira.
9. `GET /v2/licencas/{id}` e `POST /v2/licencas/{id}/status` com a licença `REVOGADA` → `200` (o guard da licença não age em rota do admin).
