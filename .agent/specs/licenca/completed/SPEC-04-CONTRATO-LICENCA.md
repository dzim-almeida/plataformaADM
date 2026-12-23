# Licença 04 — Gravações de contrato das rotas antigas da licença

| Campo        | Valor |
|--------------|-------|
| Status       | Concluída (2026-12-23) |
| Lugar        | Sistema novo (testes): `apps/api/src/modulos/legado-erp/testes/contrato/licenca/` e `apps/api/testes/contrato/` |
| Fase         | 5 · Licença (bloco B) |
| Dependências | PLAT-07 (gravador); LIC-05, LIC-06 e LIC-09 do legado na `develop` (já estão, PR #3) |
| Bloqueia     | SPEC-08 |
| Referência   | [acordo](../../../docs/licenca/ACORDO.md) D-15, D-22, F10, F19, F20; [ADR-004](../../../docs/_arquitetura/adr/ADR-004-CONTRATOS-DO-PORTAO-A-POR-MODULO.md); skill `strangler` §2; spec PLAT-07 §6 |

> **Revisão 1 (2026-12-23) — decisões vigentes (acordo §2.1).** Os cenários não mudam. Muda o pré-requisito do D-22 (a conferência é
> no projeto real `aalan-big`) e fica escrito que estas rotas estão **fora** do guard global da licença até a SPEC-15 (SPEC-03, D4):
> quem recusa aqui é o caso de uso, no formato antigo, e não o guard.

**Pré-requisitos pendentes:**
- D-22 (fechada): as gravações são feitas contra o legado da `develop`, e o código chega à produção por PR ao projeto real
  `aalan-big/plataformaADM`. Antes da virada (SPEC-12), confere-se **naquele projeto** que o legado tem as LIC-05, 06 e 09 do
  legado; se não tiver, os cenários afetados são regravados. Não bloqueia a construção.

> **Gravação de contrato:** o teste sobe o legado com um banco descartável, faz o pedido do cenário, e salva o pedido e a
> resposta num arquivo `.json`. Depois, o mesmo arquivo é usado para conferir que o sistema novo responde **igual**.

## 1. Objetivo

Gravar como o legado responde **hoje** às 10 rotas da licença que o ERP chama, para que o adaptador `legado-erp` (SPEC-08) seja
construído e conferido contra respostas reais.

## 2. Escopo

**Dentro do escopo**
- Cenários e gravações de `POST /erp/conectar`, `/erp/validar`, `/erp/heartbeat`, `/erp/desconectar`, `GET /erp/chave-publica`
  e das gêmeas em `/licenca/*` (as gêmeas reaproveitam os cenários: o legado chama o mesmo serviço).
- Coringa novo `<jwt-licenca>` no gravador (F19): confere que o texto é um JWT RS256 válido e compara as **claims**, com
  coringas dentro delas.
- Teste `legado-confere` (o legado de hoje bate com as gravações).

**Fora do escopo**
- `/erp/auth/login`, `/erp/auto-cadastro` e `/confirmar`: são da `identidade` (D-18).
- Rotas do painel `/licenca/*`: gravadas na SPEC-13.
- O teste `adaptador-confere`: SPEC-08.

## 3. Arquivos afetados

| Arquivo | Ação | O quê |
|---------|------|-------|
| `apps/api/testes/contrato/coringas.ts` | alterar | Coringa `<jwt-licenca>` (módulo afetado: plataforma) |
| `apps/api/testes/contrato/testes/coringas.test.ts` | alterar | Casos do coringa novo |
| `legado-erp/testes/contrato/licenca/cenarios.ts` | criar | Os cenários da §6.2, com a semeadura de cada um |
| `legado-erp/testes/contrato/licenca/banco-do-contrato.ts` | criar | Semeia cliente, plano, módulos, licença, sessões e revogados |
| `legado-erp/testes/contrato/licenca/servicos-falsos.ts` | criar | `EmailService` e `StripeService` falsos (o `DispositivoService` pede no construtor; nenhum cenário os usa, F16) |
| `legado-erp/testes/contrato/licenca/legado-confere.integracao.test.ts` | criar | Legado × gravações |
| `legado-erp/testes/contrato/licenca/*.json` | criar | Uma gravação por cenário (nome `metodo-rota.ID-descricao.json`) |

## 4. Contrato da API

O contrato **é** o conteúdo das gravações. Formatos conhecidos do legado que as gravações vão mostrar (não corrigir):

- Sucesso do conectar e do validar: objeto puro (sem `{ data }`), com `msg` ou `valida`.
- Recusa com código: `{ codigo, message }` (`LICENCA_VENCIDA` 402, `LICENCA_TRANSFERIDA` 400, `SESSAO_INEXISTENTE` 404...).
- Recusa sem código: `message` do Nest (`BadRequestException('Licença suspensa. Acesso negado.')`).
- Corpo inválido: `{ erro: 'Dados inválidos', detalhes: [...] }` com 400.
- O validar recusa com `200` e `valida: false`, nunca com erro HTTP.
- O heartbeat com token de licença `SUSPENSA` responde `400` (H9), e não o `403 LICENCA_SUSPENSA` do guard global: se uma gravação
  passar a mostrar o `403` no adaptador, o guard global entrou numa rota antiga por engano (SPEC-03, D4).

## 5. Dados e eventos

Banco descartável do Vitest (`globalSetup`). A semeadura usa `randomUUID()` e e-mails `@example.com`. Datas relativas ao
relógio real do teste, com margem (aprendizado `_arquitetura/learn/2026-12-03-contratos-com-relogio-real-perto-da-meia-noite.md`).

## 6. Especificação técnica

### 6.1. O coringa `<jwt-licenca>`

- Na gravação: um texto que é JWT RS256 assinado pela chave de teste vira `{"<jwt-licenca>": { ...claims } }`, com as claims
  passando pelos coringas automáticos (`<uuid>`, `<data-iso>`) e com `iat` e `exp` trocados por `<numero>`.
- Na comparação: a resposta recebida precisa ter, no mesmo lugar, um JWT que **a chave pública de teste confirma**, e as claims
  dele precisam bater com as gravadas.
- `exp - iat` é conferido à parte pelo cenário quando importa (C1: 7 dias; C6: até o horizonte da carência).

### 6.2. Cenários

| ID | Rota | Situação semeada | Esperado (legado da `develop`) |
|----|------|------------------|---------------------------------|
| C1 | conectar | Ativa, plano 2 vagas, HWID novo | 201, `Conexão autorizada.`, `sessionKey`, token |
| C2 | conectar | Mesmo HWID já conectado | 201, `Reconexão autorizada.` |
| C3 | conectar | Sem HWID | 201, sem `sessionKey`, nenhuma sessão gravada (S1, registrado) |
| C4 | conectar | Limite 1 já ocupado por outra máquina viva | 400, mensagem de limite |
| C5 | conectar | Limite 1 ocupado por máquina sem heartbeat há 11 min | 201 (janela de 10 min, LIC-09 do legado) |
| C6 | conectar | `VENCIDA` com carência até amanhã | 201, `emCarencia: true` |
| C7 | conectar | `VENCIDA` sem carência | 402 `LICENCA_VENCIDA` |
| C8 | conectar | `ATIVA` com vencimento ontem | 402 `LICENCA_VENCIDA` e a licença fica `VENCIDA` no banco |
| C9 | conectar | `SUSPENSA` | 400 `Licença suspensa. Acesso negado.` |
| C10 | conectar | HWID revogado | 400 `LICENCA_TRANSFERIDA` |
| C11 | conectar | Chave inexistente | 404 `Licença não encontrada.` |
| C12 | conectar | Corpo sem `chave` | 400 `Dados inválidos` |
| V1 | validar | Ativa | 200, `valida: true`, token |
| V2 | validar | `AGUARDANDO` | 200, `valida: true`, status `ATIVA`, e a licença fica `ATIVA` com `dataAtivacao` |
| V3 | validar | `BLOQUEADA`, `SUSPENSA`, `REVOGADA` (3 gravações) | 200, `valida: false` com o motivo de cada |
| V4 | validar | Vencida sem carência | 200, `valida: false`, `licencaId`, `isTrial` |
| V5 | validar | Vencida com carência | 200, `valida: true`, `emCarencia: true` |
| V6 | validar | HWID revogado | 200, `valida: false`, `codigo: LICENCA_TRANSFERIDA` |
| V7 | validar | Chave inexistente | 200, `valida: false`, `Licença não encontrada.` |
| H1 | heartbeat | Com token, sessão existe | 201, `{ ok: true }` |
| H2 | heartbeat | Com token, sem sessão, cabe | 201 e a sessão é criada |
| H3 | heartbeat | Com token, sem sessão, não cabe | 400 `LIMITE_DISPOSITIVOS` |
| H4 | heartbeat | Sem token, sessão existe | 201 |
| H5 | heartbeat | Sem token, sem sessão | 404 `SESSAO_INEXISTENTE` |
| H6 | heartbeat | Token de outra licença | 403 `HEARTBEAT_LICENCA_DIVERGENTE` |
| H7 | heartbeat | Token de máquina revogada | 401 `LICENCA_HWID_REVOGADO` |
| H8 | heartbeat | Sem token, HWID revogado no corpo | 400 `LICENCA_TRANSFERIDA` |
| H9 | heartbeat | Licença `SUSPENSA` | 400 `Licença suspensa. Conexão encerrada pelo servidor.` |
| H10 | heartbeat | Token vencido ou de outra chave | 401 `Token de licença inválido ou expirado.` |
| D1 | desconectar | Com HWID conectado | 201 `Desconectado.` e a sessão some |
| D2 | desconectar | Chave inexistente | 201 `{ msg: 'OK' }` |
| K1 | chave-publica | — | 200 `{ publicKey }` (a chave pública de teste) |

As gêmeas `/licenca/*` rodam os cenários C1, C4, C10, V1, V3, H1, H5, D1 e K1 (mesmo serviço; o objetivo é provar o caminho e a
segurança, não repetir a regra).

> Os status `201` dos `POST` vêm do Nest (padrão de `@Post` sem `@HttpCode`), conferidos no `docs/relatorio-rotas-erp-2026-12-15.md`.

## 7. Decisões desta spec

1. Gravar também o **efeito no banco** quando a rota grava (C8, V2, H2, D1): o cenário confere a linha depois da chamada.
2. O tempo de vida do token é conferido em segundos com tolerância de 5 s.

## 8. Ajustes em outras specs

- PLAT-07: nota de revisão "coringa `<jwt-licenca>` (SPEC-04 da licença)" na spec concluída da plataforma, quando a pasta de
  docs da plataforma estiver livre.

## 9. Critérios de aceite

- [x] Uma gravação por linha da §6.2 (V3 com três) e as das gêmeas.
- [x] `legado-confere` verde contra o legado da `develop`.
- [x] Nenhum dado real nas gravações (só `@example.com`, chaves de teste).
- [x] `npm run contrato:gravar --workspace=apps/api` regrava sem diferença numa segunda rodada (gravação estável).

## 10. Casos de teste

**`apps/api/testes/contrato/testes/coringas.test.ts`**
1. JWT válido com claims iguais → sem diferença.
2. JWT válido com `limite` diferente → diferença apontando `limite`.
3. JWT assinado por outra chave → diferença "assinatura".
4. Texto que não é JWT onde se esperava `<jwt-licenca>` → diferença.

**`legado-confere.integracao.test.ts`**
5. Cada cenário da §6.2 (32 linhas, V3 com três gravações) e as 9 gêmeas: o legado bate com a gravação.

## 11. Notas de revisão (2026-12-23)

1. **O `validar` responde `201`, e não `200`.** A tabela da §6.2 e a §4 dizem 200; o legado usa `@Post` sem `@HttpCode`, então o Nest responde
   201 (a nota do fim da §6.2 já dizia isso). Vale a gravação. A recusa continua sendo `valida: false`, nunca erro HTTP.
2. **49 gravações, e não 43:** as 34 da §6.2 (V3 com três), as 9 gêmeas e **6 a mais**: H10 com dois arquivos (token vencido e token de outra
   chave), C13 (hwid como texto vazio), V8 (ATIVA que venceu e está em carência), H11 (corpo inválido), H12 (licença inexistente) e
   D3 (desconectar sem hwid). São comportamentos do legado que a SPEC-08 precisa imitar e que a tabela não cobria.
3. **Estranhezas gravadas de propósito:** no V8 o legado responde `status: ATIVA` e, no mesmo pedido, grava `VENCIDA`; no C13 o token leva
   `hwid: ""`, mas nenhuma vaga é ocupada.
4. **Ids fixos em vez de `randomUUID()` (§5):** os ids aparecem na requisição gravada; sorteados, a gravação mudaria a cada rodada.
5. **Chave pública (K1):** é sorteada a cada rodada. O arquivo guarda o coringa `<chave-publica>`, e a conferência exige a chave exata.
6. **Além dos arquivos da §3:** `comparar.ts` (usa o coringa novo), `formato.ts` e `gravar.ts` (`conferirDepois`: o cenário confere o banco
   depois da resposta, §7.1) e `chaves-de-teste.ts` (token estragado de propósito, para o H10).
7. **`contrato:gravar` regrava TODOS os contratos** (backup e fiscal também). Aqui gravou-se só a pasta da licença, com o comando que está no
   topo do `legado-confere`. A estabilidade foi conferida gravando duas vezes: nenhum arquivo mudou.
