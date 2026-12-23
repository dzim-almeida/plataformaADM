# Licença 05 — Domínio puro (acesso, carência, vagas, chave de 128 bits, validade do token)

| Campo        | Valor |
|--------------|-------|
| Status       | Concluída (2026-12-23) |
| Lugar        | Sistema novo (`apps/api/src/modulos/licenca/dominio/`) |
| Fase         | 5 · Licença (bloco B) |
| Dependências | SPEC-01 (`StatusDaLicenca`, `modulosVigentes`) |
| Bloqueia     | SPEC-06 |
| Referência   | [acordo](../../../docs/licenca/ACORDO.md) D-09, D-10, D-11; F7, F10, F11; `dispositivo.service.ts:206-335`, `:753-1034`; plano §4.5 e §6.1 (S1) |

> **Revisão 1 (2026-12-23) — a licença é a única autorização do ERP (acordo §2.1).**
> 1. O domínio da licença passa a ter **duas** regras, com papéis diferentes, e as duas moram aqui:
>    `autorizacao-do-erp.ts` (criada na SPEC-03) decide se um token já emitido pode usar uma rota; `acesso.ts` (esta spec) decide
>    se o computador pode **conectar, validar ou bater heartbeat**. A primeira recusa tudo fora de `ATIVA`, salvo rota com
>    `@PermiteCarencia()`; a segunda aceita carência, como o legado (D-09).
> 2. `carencia.ts` vira a única conta de carência: a `autorizacao-do-erp.ts` passa a usá-la.
> 3. As mensagens do `/v2` são uma só por código (SPEC-03, D2) e moram em `erros.ts`. O texto foi aprovado pelo dono (P-12, §6.6).
> 4. D-10 e D-11 estão fechadas.

**Pré-requisitos pendentes:** nenhum bloqueia a construção. A P-01 foi respondida (o ERP aceita 38 caracteres). A chave nova só é **gerada** por quem
cria licença; aqui ela é só reconhecida.

> **Domínio** é a camada das regras puras: sem Nest, sem banco, sem HTTP, sem ler o relógio sozinha. Recebe tudo por
> parâmetro e devolve uma decisão ou lança um erro com código. É testada só com dados em memória.

## 1. Objetivo

Trazer para o sistema novo **todas** as regras que decidem se um computador pode usar a licença, copiadas do legado com as
LIC-05, 06 e 09 do legado: quem pode conectar e validar, carência, vencimento, vagas, a chave de ativação e o cálculo do token.

## 2. Escopo

**Dentro do escopo**
- `acesso.ts`: decisão do conectar, do validar e do heartbeat (cada um tem a sua, F7).
- `carencia.ts` e `vencimento.ts`.
- `vagas.ts`: janela de 10 minutos, limite, "cabe ou não cabe".
- `chave-de-ativacao.ts`: formato novo de 128 bits, formato antigo reconhecido, geração a partir de bytes recebidos.
- `token.ts`: as claims e a validade (`expiresIn`, `proximaValidacaoEm`, `diasRestantes`, `diasRestantesCarencia`).
- `erros.ts`: uma função por recusa, com o código e a mensagem do `/v2` e o equivalente da rota antiga.

**Fora do escopo**
- Assinar o token (é infra, SPEC-07), sortear bytes (porta, SPEC-06), trocar servidor e login (D-18).

## 3. Arquivos afetados

Todos em `apps/api/src/modulos/licenca/` (criar):

| Arquivo | O quê |
|---------|-------|
| `dominio/constantes.ts` | `MINUTOS_SESSAO_VIVA = 10`, `DIAS_MAXIMOS_DO_TOKEN = 7`, `HORAS_ATE_REVALIDAR = 24`, `SEGUNDOS_MINIMOS_DO_TOKEN = 60`, `LIMITE_PADRAO = 1` |
| `dominio/carencia.ts` | `carenciaVigente(carenciaAte, agora)` |
| `dominio/vencimento.ts` | `vencida(direitos, agora)` |
| `dominio/acesso.ts` | `decidirConexao`, `decidirValidacao`, `decidirHeartbeat` |
| `dominio/vagas.ts` | `inicioDaJanela(agora)`, `sessaoViva(ultimoHeartbeat, agora)`, `cabe(vivas, jaTem, limite)` |
| `dominio/chave-de-ativacao.ts` | `formatarChaveNova(bytes)`, `tipoDaChave(texto)` |
| `dominio/token.ts` | `montarClaims(...)`, `calcularValidade(...)` |
| `dominio/erros.ts` | Funções de erro (§6.6), com a mensagem única do `/v2` por código |
| `dominio/autorizacao-do-erp.ts` | **alterar** (criado na SPEC-03): trocar a conta de carência escrita à mão por `carenciaVigente`. Os testes da SPEC-03 continuam passando sem mudança |
| `testes/dominio/*.test.ts` | Um arquivo por arquivo de domínio |

## 4. Contrato da API

Nenhuma rota. As mensagens e os códigos da §6.6 são usados pela SPEC-07 (`/v2`) e pela SPEC-08 (rota antiga).

## 5. Dados e eventos

Nenhum.

## 6. Especificação técnica

### 6.1. Acesso (`acesso.ts`)

A decisão devolve `{ tipo: 'LIBERA', ... }` ou `{ tipo: 'RECUSA', motivo }`, nunca lança: o caso de uso decide se a recusa vira
erro (conectar) ou resposta `valida: false` (validar). Ordem de cada uma, igual ao legado:

**Conectar** (`dispositivo.service.ts:753-783`): (1) hwid revogado → `TRANSFERIDA`; (2) `VENCIDA` sem carência → `VENCIDA`;
(3) status ≠ `ATIVA` e não (`VENCIDA` com carência) → `STATUS_<X>`; (4) `venceEm < agora` sem carência → `VENCIDA` **e**
`marcarComoVencida: true`; (5) libera.

**Validar** (`:955-1034`): (1) hwid revogado → `TRANSFERIDA`; (2) `BLOQUEADA`, `SUSPENSA`, `REVOGADA` → `STATUS_<X>`;
(3) vencida (status ou data) → `marcarComoVencida` se ainda não estava; sem carência → `VENCIDA` (com `licencaId` e `isTrial`);
(4) `AGUARDANDO` → libera com `ativarAgora: true`; (5) libera.

**Heartbeat** (`:897-953`): (1) status ≠ `ATIVA` e não (`VENCIDA` com carência) → `STATUS_<X>`; (2) hwid revogado → `TRANSFERIDA`.

```ts
// Exemplo do formato (trecho de acesso.ts).
// "Recusa" carrega só o MOTIVO; a mensagem e o status saem de erros.ts, uma vez só.
export type Motivo = 'TRANSFERIDA' | 'VENCIDA' | `STATUS_${Exclude<StatusDaLicenca, 'ATIVA'>}`
export type DecisaoDeConexao =
  | { tipo: 'LIBERA'; emCarencia: boolean }
  | { tipo: 'RECUSA'; motivo: Motivo; marcarComoVencida: boolean }
```

**Não confundir com o guard global (SPEC-03).** Uma loja em carência conecta, valida e bate heartbeat, mas o guard recusa as rotas sem
`@PermiteCarencia()` (hoje, todas as do fiscal e do backup). É o comportamento de hoje: os dois já recusam `VENCIDA`.

### 6.2. Carência e vencimento

- `carenciaVigente(carenciaAte, agora)` = `carenciaAte !== null && carenciaAte > agora`.
- `vencida(d, agora)` = `d.status === 'VENCIDA' || (d.venceEm !== null && d.venceEm < agora)`.

### 6.3. Vagas (`vagas.ts`)

- `inicioDaJanela(agora)` = `agora - 10 min`; `sessaoViva` = `ultimoHeartbeat >= inicioDaJanela` (`licenca-sessao.repository.ts:51`).
- `cabe(vivas, jaTem, limite)` = `jaTem || vivas < limite` (reconexão não conta duas vezes).
- O limite já vem pronto em `DireitosDaLicenca.limiteDeSessoes` (SPEC-01).

### 6.4. Chave de ativação (`chave-de-ativacao.ts`) — S1

- **Nova:** `START-` + 32 hexadecimais maiúsculos (128 bits), feita de 16 bytes recebidos (o sorteio é da infra, por uma porta).
- **Antiga:** `START-` + 8 hexadecimais maiúsculos. Continua aceita (D-10).
- `tipoDaChave(texto)` → `'NOVA' | 'ANTIGA' | 'INVALIDA'`. Usada só para log e métrica (quantas lojas ainda usam a antiga);
  **nunca** para recusar uma chave que existe no banco (chaves de cortesia antigas podem ter outro formato).

```ts
// Transforma 16 bytes sorteados em uma chave nova. "bytes" vem de fora: o domínio não sorteia nada sozinho.
export function formatarChaveNova(bytes: Uint8Array): string {
  // Menos de 16 bytes = menos de 128 bits: recusamos para nunca gerar chave fraca por engano.
  if (bytes.length !== 16) throw new Error('A chave precisa de exatamente 16 bytes (128 bits).')
  // Cada byte vira dois caracteres hexadecimais (00 a FF); padStart garante o zero à esquerda.
  const hexa = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
  // Mesmo prefixo e mesmo alfabeto (maiúsculo) da chave de hoje, só que 4 vezes mais longa.
  return `START-${hexa.toUpperCase()}`
}
```

### 6.5. Token (`token.ts`)

Cópia de `assinarToken` (`dispositivo.service.ts:212-335`), sem a assinatura:

- `horizonte` = `carenciaAte` se a carência vale, senão `venceEm` (pode ser nulo).
- `expiresIn` = `min(7 dias, max(60 s, horizonte - agora))`; sem horizonte, 7 dias.
- `proximaValidacaoEm` = `min(agora + 24 h, horizonte - 1 h)`; se ficar no passado, `agora + 60 s`.
- `diasRestantes` e `diasRestantesCarencia`: `ceil` de dias, nunca negativo; `null` sem data.
- Claims, **nesta ordem e com estes nomes**: `licencaId`, `hwid`, `plano`, `limite`, `dataVencimento` (ISO ou ausente),
  `ultimaSincronizacao`, `gracePeriodDias` (7), `proximaValidacaoEm`, `emCarencia`, `dataLimiteCarencia`, `modulos`.

### 6.6. Erros (`erros.ts`)

| Motivo | `/v2` (código, status) | Rota antiga (status, corpo) |
|--------|------------------------|------------------------------|
| Licença não encontrada | `LICENCA_NAO_ENCONTRADA`, 404 | conectar: 404 `Licença não encontrada.`; validar: `valida: false` |
| `TRANSFERIDA` | `LICENCA_TRANSFERIDA`, 403 | 400 `{ codigo: 'LICENCA_TRANSFERIDA', message: 'Licença transferida para outro computador.' }` |
| `VENCIDA` | `LICENCA_VENCIDA`, 403 | conectar: 402 `{ codigo: 'LICENCA_VENCIDA', message: 'Sua licença está vencida. Renove a assinatura para ativar o sistema neste computador.' }` |
| `STATUS_<X>` | `LICENCA_<X>`, 403 | conectar: 400 `Licença <x>. Acesso negado.`; heartbeat: 400 `Licença <x>. Conexão encerrada pelo servidor.` |
| Sem vaga | `LIMITE_DISPOSITIVOS`, 409 | conectar: 400 `Limite de N dispositivo(s) simultâneo(s) atingido. Encerre outra sessão e tente novamente.`; heartbeat: 400 `{ codigo: 'LIMITE_DISPOSITIVOS', ... Conexão encerrada pelo servidor. }` |
| Sessão inexistente (heartbeat sem token) | `SESSAO_INEXISTENTE`, 404 | 404 `{ codigo: 'SESSAO_INEXISTENTE', message: 'Sessão não encontrada. Conecte o caixa de novo.' }` |
| Token de outra licença | `HEARTBEAT_LICENCA_DIVERGENTE`, 403 | 403 igual |

As mensagens da coluna "rota antiga" são as das gravações (SPEC-04); em diferença, **a gravação vence**.

**Mensagem única do `/v2` por código (SPEC-03, D2).** O guard global e os casos de uso usam as mesmas funções de `erros.ts`, para o ERP
nunca ver dois textos para o mesmo código. Textos aprovados pelo dono em 2026-12-23 (P-12):

| Código | Mensagem no `/v2` | Origem |
|--------|-------------------|--------|
| `LICENCA_HWID_REVOGADO` | `Esta máquina não é mais o servidor desta licença.` | Igual a hoje (fiscal e backup) |
| `LICENCA_NAO_ENCONTRADA` | `Licença não encontrada.` | Igual a hoje (fiscal e backup) |
| `MODULO_FISCAL_NAO_CONTRATADO` | `Sua licença não inclui o módulo NFE. Fale com o suporte para contratá-lo.` | Igual a hoje (fiscal) |
| `LICENCA_VENCIDA` | `Licença vencida. Renove a assinatura para continuar.` | Novo (P-12) |
| `LICENCA_<STATUS>` (os outros) | `Licença <status>. Acesso negado.` (ex.: `Licença suspensa. Acesso negado.`) | Texto do conectar do legado (P-12) |
| `LICENCA_TRANSFERIDA` | `Licença transferida para outro computador.` | Texto do legado (P-12) |
| `LIMITE_DISPOSITIVOS` | `Limite de N dispositivo(s) simultâneo(s) atingido. Encerre outra sessão e tente novamente.` | Texto do legado (P-12) |

## 7. Decisões desta spec

1. No `/v2`, as recusas de regra são `403`/`409` (regra `api-contract` §5). Na rota antiga continuam `400`/`402` (o ERP instalado
   trata `400` como "caixa bloqueado", comentário de `dispositivo.service.ts:894`).
2. O motivo é um tipo fechado: um motivo novo obriga a dizer a mensagem nas duas colunas (o TypeScript reclama).

## 8. Ajustes em outras specs

- SPEC-03: `autorizacao-do-erp.ts` passa a usar `carencia.ts`, e o guard global, as mensagens de `erros.ts`. Só muda onde o código
  mora; nenhuma decisão da SPEC-03 muda.

## 9. Critérios de aceite

- [x] Nenhum import de fora do `dominio/` além de `plataforma/erros/erro-de-negocio.ts` (`fronteiras`).
- [x] Todos os casos da §10 passam com `npm run test:unidade --workspace=apps/api`.
- [x] `carenciaAte > agora` aparece só em `carencia.ts`, e cada código do `/v2` tem um texto só.
- [x] Os testes da SPEC-03 passam sem alteração depois da troca em `autorizacao-do-erp.ts`.
- [x] As mensagens da coluna "rota antiga" batem com as gravações da SPEC-04 (conferido à mão uma vez, e pelo SPEC-08 para sempre).

## 10. Casos de teste

**`acesso.test.ts`**
1. Conectar: revogado numa licença vencida → `TRANSFERIDA` (vem antes).
2. Conectar: `VENCIDA` com carência → libera com `emCarencia: true`; sem carência → `VENCIDA`, `marcarComoVencida: false`.
3. Conectar: `ATIVA` com `venceEm` ontem → `VENCIDA`, `marcarComoVencida: true`.
4. Conectar: `SUSPENSA`, `REVOGADA`, `BLOQUEADA`, `AGUARDANDO` → `STATUS_<X>`.
5. Validar: `AGUARDANDO` → libera com `ativarAgora: true`.
6. Validar: `ATIVA` vencida sem carência → `VENCIDA` com `marcarComoVencida: true`, `licencaId` e `isTrial`.
7. Validar: `BLOQUEADA` → `STATUS_BLOQUEADA` (sem olhar vencimento).
8. Heartbeat: `SUSPENSA` com hwid revogado → `STATUS_SUSPENSA` (no heartbeat o status vem antes).

**`vagas.test.ts`**
9. Sessão de 9 min 59 s → viva; de 10 min 1 s → morta; exatamente 10 min → viva (`>=`).
10. `cabe(2, false, 2)` → não; `cabe(2, true, 2)` → sim; `cabe(1, false, 2)` → sim.

**`chave-de-ativacao.test.ts`**
11. 16 bytes conhecidos → chave esperada (38 caracteres, maiúscula).
12. 15 ou 17 bytes → erro.
13. `tipoDaChave`: `START-1A2B3C4D` → `ANTIGA`; chave nova → `NOVA`; `start-...` minúsculo, texto vazio ou outro prefixo → `INVALIDA`.

**`token.test.ts`**
14. Sem vencimento → 7 dias e revalidar em 24 h.
15. Vence em 3 dias → 3 dias e revalidar em 24 h.
16. Vence em 30 minutos → `expiresIn` 1800 s e revalidar em 60 s (1 h antes já passou).
17. Vencida há 2 dias com carência de mais 5 → horizonte é a carência; `dataVencimento` real continua nas claims.
18. Vencida sem carência → `expiresIn` 60 s (piso).
19. `diasRestantes`: vence em 1 h → 1; vencida → 0; sem data → `null`.
20. Claims na ordem e com os nomes da §6.5 (comparação com objeto literal).

**`erros.test.ts`**
21. Cada código da §6.6 → o status e a mensagem do `/v2` (tabela). `LICENCA_NAO_ENCONTRADA` é 404, nunca 401 (SPEC-03, D1).

## 11. Notas de revisão (2026-12-23)

1. **`erros.ts` só tem a coluna do `/v2`.** A §2 pedia ali também o equivalente da rota antiga, mas a SPEC-08 §6.2 já dá essa tradução ao
   `legado-erp` (`traduzir-licenca.ts`). Escrita nos dois lugares, uma das cópias envelheceria. O domínio continua sem saber de status HTTP.
2. **Código a mais em `vencimento.ts`:** `dataPassou(venceEm, agora)`, porque o conectar e o guard do `/v2` olham só a data, e `vencida`
   olha o status também. A `autorizacao-do-erp.ts` usa as duas funções comuns; os testes da SPEC-03 passaram sem mudança.
3. **`STATUS_VENCIDA` existe** só por causa do heartbeat: lá a VENCIDA sem carência é recusada pelo status (`Licença vencida. Conexão
   encerrada pelo servidor.` na rota antiga). No `/v2` ela vira o mesmo `LICENCA_VENCIDA`.
4. **A decisão do validar carrega `marcarComoVencida` também quando libera:** em carência, o legado responde "válida" e mesmo assim grava
   `VENCIDA` (gravação V8 da SPEC-04).
5. **`LIMITE_PADRAO`** passou a ser usado também pela leitura da SPEC-01 (`licencas-sql.ts`), que tinha o `1` escrito à mão.
6. **Testes de data juntos** em `carencia-e-vencimento.test.ts` (as duas contas têm uma linha cada).
