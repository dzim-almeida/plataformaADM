# Licença 08 — Rotas antigas da licença no `legado-erp`

| Campo        | Valor |
|--------------|-------|
| Status       | Concluída (2026-12-23) |
| Lugar        | Sistema novo: `modulos/legado-erp/licenca/` e um carimbo novo em `plataforma/seguranca/` |
| Fase         | 5 · Licença (bloco B) |
| Dependências | SPEC-04 (gravações), SPEC-07 |
| Bloqueia     | SPEC-12 |
| Referência   | [acordo](../../../docs/licenca/ACORDO.md) D-11, D-15; F9, F10, F11; regra `strangler-migration` §6 ("não melhorar a resposta"); regra `legacy-server` §2 (três formatos de erro); skill `strangler` §4; exemplo: `legado-erp/backup/` |

> **Revisão 1 (2026-12-23) — rotas antigas fora do guard global até a SPEC-15 (SPEC-03, D4).**
> 1. O heartbeat antigo tem token, então o guard global da licença também o enxerga. O carimbo novo
>    `'erp-legado-opcional'` fica de fora sozinho, porque o guard só age no carimbo `'erp'` (P-08, respondida): sem isso, uma licença suspensa receberia `403 LICENCA_SUSPENSA` no lugar do `400`
>    da gravação H9.
> 2. A plataforma continua só com assinatura e versão: o carimbo novo não faz a plataforma conhecer a licença.
> 3. A linha de log ganha o campo `semHwid: true` e vale para conectar **e** validar, como a D-11 (fechada) e a SPEC-12 pedem.

**Pré-requisitos pendentes:** nenhum para construir. Para a virada, os da SPEC-12.

> O **`legado-erp`** é o módulo do sistema novo que atende as rotas **antigas** do ERP, no formato antigo, usando os casos de
> uso dos outros módulos. Ninguém importa ele; ele importa o `index.ts` de quem precisar.

## 1. Objetivo

Atender `POST /erp/{conectar,validar,heartbeat,desconectar}`, `GET /erp/chave-publica` e as gêmeas `/licenca/*` com caminho,
segurança, status e corpo **idênticos** ao legado, usando os casos de uso da SPEC-06. Prova: todas as gravações da SPEC-04
verdes contra o adaptador.

## 2. Escopo

**Dentro do escopo**
- Dois controllers (`/erp` e `/licenca`), finos, chamando a mesma tradução.
- `traduzir-licenca.ts`: resultado e erro da SPEC-06 → corpo e status antigos (tabela da SPEC-05 §6.6).
- Carimbo novo `@RotaDoErpLegadaTokenOpcional()`: o heartbeat antigo aceita **com ou sem** token (LIC-09 do legado).
- Registro no log de cada conectar e validar **sem HWID** (`semHwid: true`, com a versão do ERP, se veio), para saber quando a rota antiga pode passar a recusar (D-11: zero por uma semana).
- `index.ts` da licença exporta os casos de uso usados aqui.

**Fora do escopo**
- `/erp/auth/*`, `/erp/auto-cadastro*`, `/erp/usuario/*` (D-18). Rotas do painel `/licenca/*` (SPEC-13).
- Mudar qualquer formato, mesmo o estranho (`{ msg: 'OK' }` no desconectar de chave inexistente, `201` nos `POST`).

## 3. Arquivos afetados

| Arquivo | Ação | O quê |
|---------|------|-------|
| `legado-erp/licenca/erp-licenca-legado.controller.ts` | criar | `/erp/*` (5 rotas) |
| `legado-erp/licenca/licenca-erp-legado.controller.ts` | criar | `/licenca/*` (as 5 gêmeas) |
| `legado-erp/licenca/traduzir-licenca.ts` | criar | Resultado/erro → formato antigo |
| `legado-erp/licenca/esquemas-do-legado.ts` | criar | Os quatro esquemas de `packages/schemas/src/licenca/licenca.schema.ts:31-52`, copiados (o `apps/api` compilado não carrega `@startbig/schemas`: aprendizado `_arquitetura/learn/2026-12-02-schemas-do-legado-nao-carregam-no-apps-api.md`) |
| `legado-erp/comum/validar-como-o-legado.ts` | alterar | Formato `ERRO_DA_LICENCA` (`400 { erro: 'Dados inválidos', detalhes: issues }`, `dispositivo.service.ts:193`) |
| `legado-erp/testes/esquemas-da-licenca-do-legado.test.ts` | criar | Cópia × original (`safeParse` dos dois, inclusive os `issues`), como `esquemas-do-legado.test.ts` |
| `legado-erp/legado-erp.module.ts` | alterar | Registra os dois controllers e importa o `LicencaModule` |
| `licenca/index.ts` | alterar | Exporta `ConectarErp`, `ValidarLicenca`, `RegistrarHeartbeat`, `DesconectarErp`, `ObterChavePublica` |
| `plataforma/seguranca/decorators.ts` | alterar | `RotaDoErpLegadaTokenOpcional` (carimbo `'erp-legado-opcional'`) |
| `plataforma/seguranca/guarda-de-rotas.ts` | alterar | Caso novo: sem `Authorization` → `req.erp = null`; com → confere como o `erp-legado` |
| `plataforma/seguranca/testes/guarda-de-rotas.test.ts` | alterar | Casos do carimbo novo |
| `legado-erp/testes/contrato/licenca/adaptador-confere.integracao.test.ts` | criar | Gravações × adaptador, com o app completo (o guard global ligado) |
| `legado-erp/testes/traduzir-licenca.test.ts` | criar | Unidade da tradução |

## 4. Contrato da API

O das gravações (SPEC-04). Pontos que o adaptador precisa reproduzir e o `/v2` **não** faz:

| Rota antiga | Comportamento | No `/v2` (SPEC-07) |
|-------------|---------------|---------------------|
| conectar | Aceita sem HWID e devolve token sem ocupar vaga (S1) | `422` |
| conectar | Recusas em `400` (`message` do Nest ou `{ codigo, message }`) e vencida em `402` | `403`/`409` em `{ erro }` |
| validar | Recusa com `200` e `valida: false` | `403` em `{ erro }` |
| heartbeat | Corpo traz `licencaId` e `hwid`; token opcional; sem token só renova | Tudo vem do token, obrigatório |
| heartbeat | Token de máquina revogada → `401 { codigo: 'LICENCA_HWID_REVOGADO', message }` (guard da LIC-05 do legado) | `401` do guard (SPEC-03) |
| desconectar | Chave inexistente → `{ msg: 'OK' }` | `404` |
| todas | Sem `{ data }`; corpo inválido → `400 { erro: 'Dados inválidos', detalhes }` | `{ data }`; `422` |
| todas | `X-ERP-Versao` opcional | Obrigatório |

## 5. Dados e eventos

Nenhum dado próprio: grava pelos casos de uso (SPEC-06/07). Nenhum evento.

## 6. Especificação técnica

### 6.1. Segurança das rotas antigas

| Rota | Carimbo | Por quê |
|------|---------|---------|
| conectar, validar, desconectar, chave-publica | `@RotaPublica()` | No legado são `@Public()` sem guard |
| heartbeat | `@RotaDoErpLegadaTokenOpcional()` | `ErpLicencaGuardOpcional` (LIC-09 do legado) |

**Guard global da licença:** conectar, validar, desconectar e chave-publica são públicas, sem `req.erp`, e ele as deixa passar. O
heartbeat com token preenche `req.erp`, então quem o tira da checagem é o carimbo. Esta exceção acaba na SPEC-15, sem mudar a resposta (P-10).

No heartbeat com token, o controller confere `hwidRevogado` do token **antes** do caso de uso (o guard do legado faz isso,
`erp-licenca.guard.ts:55-61`) e responde `401 { codigo: 'LICENCA_HWID_REVOGADO', message: 'Esta máquina não é mais o servidor desta licença.' }`.

### 6.2. Tradução (`traduzir-licenca.ts`)

Uma função por rota, pura, testada sozinha. Exemplo do formato:

```ts
// Converte o erro do caso de uso (código do /v2) no que o legado respondia no conectar.
// "motivo" e "limite" vêm em erro.detalhes (SPEC-06 §4).
export function erroDoConectarAntigo(erro: ErroDeNegocio): { status: number; corpo: unknown } {
  switch (erro.codigo) {
    // Vencida: 402 com código (LIC-05 do legado, F27 do acordo antigo); o app instalado trata 402 como "renove".
    case 'LICENCA_VENCIDA':
      return { status: 402, corpo: { codigo: 'LICENCA_VENCIDA', message: 'Sua licença está vencida. Renove a assinatura para ativar o sistema neste computador.' } }
    // Máquina transferida: 400 com código.
    case 'LICENCA_TRANSFERIDA':
      return { status: 400, corpo: { codigo: 'LICENCA_TRANSFERIDA', message: 'Licença transferida para outro computador.' } }
    // ... (os outros casos seguem a tabela da SPEC-05 §6.6; o texto exato é o da gravação)
    default:
      // Código sem tradução é bug nosso: deixa virar 500 e aparecer no teste, em vez de inventar um formato.
      throw erro
  }
}
```

### 6.3. Log do "sem HWID" (D-11)

Uma linha `info` do diário da licença, no conectar e no validar: `{ evento: 'licenca_sem_hwid', semHwid: true, rota, licencaId, versaoErp }`.
`rota` diz qual das duas foi. **Sem** a chave.

## 7. Decisões desta spec

1. A tradução é por rota, não genérica: o mesmo código (`LICENCA_SUSPENSA`) vira textos diferentes no conectar e no heartbeat.
2. Erro sem tradução vira `500` (e quebra o teste de contrato) em vez de cair num formato inventado.

## 8. Ajustes em outras specs

- SPEC-15: é onde a exceção das rotas antigas acaba, com o erro traduzido para o formato antigo (P-10).

## 9. Critérios de aceite

- [x] `adaptador-confere` verde para **todas** as gravações da SPEC-04 (inclusive as gêmeas).
- [x] `legado-confere` continua verde (o legado não mudou).
- [x] `fronteiras`: o `legado-erp` importa só `../licenca` (`index.ts`); ninguém importa o `legado-erp`.
- [x] A linha `licenca_sem_hwid`, com `semHwid: true`, aparece no cenário C3 e num validar sem HWID, e não tem a chave.
- [x] Com o guard global ligado, H7 (`401`), H9 (`400`) e H3 (`400`) saem no formato antigo.

## 10. Casos de teste

**`traduzir-licenca.test.ts`**
1. Cada código da SPEC-05 §6.6 → status e corpo antigos do conectar (tabela).
2. Os mesmos códigos no heartbeat → os textos "Conexão encerrada pelo servidor.".
3. Validar: cada recusa vira `200 { valida: false, motivo, ... }` com os campos extras certos (V3 a V7).
4. Código desconhecido → lança (vira 500).

**`adaptador-confere.integracao.test.ts`**
5. Cada gravação da SPEC-04 (C1 a C12, V1 a V7, H1 a H10, D1, D2, K1) contra o adaptador, com o efeito no banco conferido onde
   a gravação pede.
6. As 9 gêmeas `/licenca/*`.

**`guarda-de-rotas.test.ts`**
7. `'erp-legado-opcional'` sem cabeçalho → passa com `req.erp = null`; token ruim → `401 Token de licença inválido ou expirado.`

**App completo (guard global ligado)**
8. Heartbeat antigo com token de licença `SUSPENSA` → `400` com a mensagem antiga, nunca `403 LICENCA_SUSPENSA`.

## 11. Notas de revisão (2026-12-23)

1. **As gravações mandam:** a §4 dizia `200` e `{ erro: 'Dados inválidos' }`. As gravações mostram `201` em todos os `POST` e
   `{ statusCode, path, message: 'Dados inválidos', detalhes }`. O adaptador segue as gravações; nenhuma foi alterada.
2. **`rotas-antigas-da-licenca.ts` (não previsto):** os dois controllers são cascas finas sobre a mesma classe. Sem ela, o código das cinco
   rotas existiria duas vezes.
3. **Rotas desligadas:** com `LICENCA_ROTAS_ATIVAS=false`, as 10 rotas antigas também respondem `503 LICENCA_ROTAS_DESLIGADAS`, no formato
   antigo. O nginx não manda tráfego para elas; é a segunda trava. O teste usa o app do fiscal, sem as variáveis novas.
4. **`409`/`402`/`400`:** a tradução parte do código do caso de uso, nunca do status dele. Código desconhecido vira um erro comum (`500`).
5. O módulo importa `LicencaDoErpModule` (casos de uso) e `LicencaModule` (leitura, para o `hwidRevogado` do token).
6. O log `licenca_sem_hwid` também sai quando a conexão sem HWID é **recusada** (com `licencaId: null`): a contagem da D-11 precisa das duas.
   Um HWID vazio (`''`) conta como "sem". A versão do ERP é cortada em 20 letras, porque é texto que vem de fora.
7. O teste de contrato confere também o efeito no banco (`conferirDepois`) contra o adaptador, e não só a resposta.
8. **Ajuste na SPEC-07:** o `nomeComputador` do `POST /v2/erp/conexoes` aceitava até 255 letras; passou para 100, o limite da rota antiga
   (o `openapi.json` foi regenerado).
