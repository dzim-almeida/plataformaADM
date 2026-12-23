# Licença 06 — Casos de uso do ERP (conectar, validar, heartbeat, desconectar, chave pública)

| Campo        | Valor |
|--------------|-------|
| Status       | Backlog |
| Lugar        | Sistema novo (`apps/api/src/modulos/licenca/aplicacao/`) |
| Fase         | 5 · Licença (bloco B) |
| Dependências | SPEC-05; PLAT-02 (`ErroDeNegocio`, `UnidadeDeTrabalho`) |
| Bloqueia     | SPEC-07 |
| Referência   | [acordo](../../docs/licenca/ACORDO.md) D-09, D-11, D-18; F10, F15, F16; `dispositivo.service.ts:753-1034`; plano §4.5 (exemplo `ConectarErp`) |

**Pré-requisitos pendentes:** D-11 (HWID obrigatório só no `/v2`) e D-18 (o login fica com a `identidade`).

> **Caso de uso:** uma classe por ação, com um método `executar`. Ela busca os dados pelas **portas** (interfaces), pede a
> decisão ao domínio e grava. Não sabe se a porta é o PostgreSQL ou uma lista em memória: por isso dá para testar sem banco.

## 1. Objetivo

Fazer as cinco ações que o ERP pede à licença, na ordem exata do legado, com testes sem banco. A mesma classe atende o `/v2`
(SPEC-07) e a rota antiga (SPEC-08): o que muda entre as duas é só o formato da resposta, montado fora daqui.

## 2. Escopo

**Dentro do escopo**
- Portas: `LicencasDoErp` (licença por chave e por id, sessões, marcas no registro da licença), `AssinadorDeToken`, `Relogio`,
  `FonteDeBytes` (sorteio, usada só na SPEC-11 e no futuro; declarada aqui para o domínio da chave ter dono).
- Casos de uso: `ConectarErp`, `ValidarLicenca`, `RegistrarHeartbeat`, `DesconectarErp`, `ObterChavePublica`.
- Versões em memória das portas, com a regra da trava das vagas imitada.

**Fora do escopo**
- O modo `autenticado`/`servidor` do conectar (usado só pelo `/erp/auth/login`): fica no legado (D-18). Nada de troca de
  servidor, `LIMITE_TRANSFERENCIAS` ou e-mail aqui.
- SQL e assinatura RS256: SPEC-07.

## 3. Arquivos afetados

Todos em `apps/api/src/modulos/licenca/` (criar, salvo o `tokens.ts`):

| Arquivo | O quê |
|---------|-------|
| `aplicacao/portas/licencas-do-erp.ts` | Porta (§6.1) |
| `aplicacao/portas/assinador-de-token.ts` | `assinar(claims, segundos)`, `chavePublicaPem()` |
| `aplicacao/portas/fonte-de-bytes.ts` | `sortear(quantos)` |
| `aplicacao/conectar-erp.ts` | §6.2 |
| `aplicacao/validar-licenca.ts` | §6.3 |
| `aplicacao/registrar-heartbeat.ts` | §6.4 |
| `aplicacao/desconectar-erp.ts` | §6.5 |
| `aplicacao/obter-chave-publica.ts` | Devolve o PEM |
| `tokens.ts` | alterar: `LICENCAS_DO_ERP`, `ASSINADOR_DE_TOKEN`, `FONTE_DE_BYTES` |
| `testes/em-memoria/licencas-do-erp-em-memoria.ts` | Porta em memória |
| `testes/em-memoria/assinador-falso.ts` | Devolve `"token:" + JSON das claims` (o teste lê as claims sem RSA) |
| `testes/aplicacao/*.test.ts` | Um arquivo por caso de uso |

## 4. Contrato da API

Nenhuma rota aqui. Cada caso de uso devolve um **resultado** com todos os campos que as duas respostas (nova e antiga) usam, e
lança `ErroDeNegocio` com o código do `/v2` e, em `detalhes`, o `motivo` do domínio (a SPEC-08 traduz o motivo para o formato antigo).

## 5. Dados e eventos

Sem evento (D-06). Cada `executar` é **uma** transação (`UnidadeDeTrabalho`), inclusive a trava da vaga.

## 6. Especificação técnica

### 6.1. A porta `LicencasDoErp`

```ts
// Uma licença como o ERP precisa: os direitos (SPEC-01) + o nome do plano, que vai dentro do token.
export type LicencaDoErp = DireitosDaLicenca & { plano: string | null }

export interface LicencasDoErp {
  porChave(chave: string): Promise<LicencaDoErp | null>
  porId(licencaId: string): Promise<LicencaDoErp | null>
  hwidRevogado(licencaId: string, hwid: string): Promise<boolean>
  sessaoExiste(licencaId: string, hwid: string): Promise<boolean>
  // Tranca a licença, conta as vivas e grava a vaga SÓ se couber. true = ficou com a vaga.
  ocuparVagaSeCouber(licencaId: string, hwid: string, limite: number, nomeComputador: string | null, agora: Date): Promise<boolean>
  renovarSessao(licencaId: string, hwid: string, agora: Date): Promise<void>
  encerrarSessao(licencaId: string, hwid: string): Promise<void>
  contarSessoesVivas(licencaId: string, agora: Date): Promise<number>
  // Marcas no registro da licença (as mesmas colunas que o legado atualiza).
  marcarComoVencida(licencaId: string): Promise<void>
  ativar(licencaId: string, agora: Date): Promise<void> //                                  AGUARDANDO → ATIVA + dataAtivacao
  registrarAtividade(licencaId: string, marca: { ultimoHeartbeat?: Date; ultimaSincronizacao?: Date; totalUsuarios?: number }): Promise<void>
}
```

### 6.2. `ConectarErp`

Entrada: `{ chave, hwid: string | null, nomeComputador: string | null, exigirHwid: boolean }`.

1. `exigirHwid` e sem `hwid` → `ENTRADA_INVALIDA` (só o `/v2` pede, D-11).
2. `porChave` → não achou: `LICENCA_NAO_ENCONTRADA`.
3. `decidirConexao` (SPEC-05 §6.1). Recusa com `marcarComoVencida` → grava a marca **e depois** recusa (como o legado, que
   marca e lança).
4. Monta claims e validade (SPEC-05 §6.5) e assina.
5. Sem `hwid`: `registrarAtividade({ ultimoHeartbeat: agora })` e devolve sem sessão.
6. Com `hwid`: `reconexao = sessaoExiste(...)`; `ocuparVagaSeCouber`; não coube → `LIMITE_DISPOSITIVOS` com `limite` em `detalhes`.
7. `totalUsuarios = contarSessoesVivas`; `registrarAtividade({ totalUsuarios, ultimoHeartbeat: agora })`.

Resultado: `{ licencaId, reconexao, sessao: hwid | null, limite, venceEm, token, validade }` (validade = os campos de
SPEC-05 §6.5 que vão no corpo).

### 6.3. `ValidarLicenca`

Entrada: `{ chave, hwid }`. Resultado é **sempre** um objeto (nunca lança por regra): `{ valida: true, ... }` ou
`{ valida: false, motivo, status?, ...extras }`. Isso espelha o legado, que nunca recusa o validar com erro HTTP. O `/v2` transforma
`valida: false` em erro na SPEC-07.

Ordem: não achou → `valida: false`; `decidirValidacao`; marcas (`marcarComoVencida`, `ativar`); `registrarAtividade({ ultimaSincronizacao })`; assina.

### 6.4. `RegistrarHeartbeat`

Entrada: `{ licencaId, hwid: string | null, doToken: { licencaId, hwid } | null }`.

1. `doToken` de outra licença → `HEARTBEAT_LICENCA_DIVERGENTE`.
2. `porId` → não achou: `LICENCA_NAO_ENCONTRADA`.
3. `decidirHeartbeat`.
4. Com `hwid`: sessão existe → `renovarSessao`; não existe e **sem** token → `SESSAO_INEXISTENTE`; não existe **com** token →
   `ocuparVagaSeCouber`, não coube → `LIMITE_DISPOSITIVOS`.
5. `registrarAtividade({ ultimoHeartbeat: agora })`; resultado `{ ok: true }`.

### 6.5. `DesconectarErp`

Entrada: `{ chave, hwid }`. Não achou → resultado `{ encontrada: false }` (o legado responde `{ msg: 'OK' }`). Com `hwid`:
`encerrarSessao` e `registrarAtividade({ totalUsuarios: contarSessoesVivas })`. Resultado `{ encontrada: true }`.

## 7. Decisões desta spec

1. O resultado carrega o `motivo` do domínio; a tradução para os dois formatos fica nas pontas (SPEC-07 e SPEC-08). Assim a
   regra fica num lugar só.
2. A porta em memória imita a trava: duas chamadas `ocuparVagaSeCouber` disparadas juntas (`Promise.all`) são atendidas uma
   depois da outra.

## 8. Ajustes em outras specs

Nenhum.

## 9. Critérios de aceite

- [ ] Os casos da §10 passam sem banco.
- [ ] Nenhum import de `infra/`, `http/`, Nest ou Prisma em `aplicacao/` (`fronteiras`).
- [ ] Cada caso de uso abre uma transação só (conferido pela `UnidadeDeTrabalho` em memória, que conta as aberturas).

## 10. Casos de teste

**`conectar-erp.test.ts`**
1. Com hwid, vaga livre → sessão criada, `reconexao: false`, `totalUsuarios` 1.
2. Mesmo hwid de novo → `reconexao: true`, `totalUsuarios` continua 1.
3. Sem hwid, `exigirHwid: false` → token, sem sessão, `ultimoHeartbeat` marcado.
4. Sem hwid, `exigirHwid: true` → `ENTRADA_INVALIDA`.
5. Limite 1 ocupado por máquina viva → `LIMITE_DISPOSITIVOS` (`detalhes.limite = 1`), nada gravado.
6. Limite 1 ocupado por máquina morta (11 min) → entra.
7. Duas máquinas juntas numa licença de 1 vaga (`Promise.all`) → uma entra, a outra `LIMITE_DISPOSITIVOS`.
8. `ATIVA` vencida ontem → marca `VENCIDA` e recusa `LICENCA_VENCIDA`.
9. Hwid revogado → `LICENCA_TRANSFERIDA`, nenhuma sessão.
10. Chave inexistente → `LICENCA_NAO_ENCONTRADA`.
11. As claims assinadas têm `limite`, `modulos` e `plano` da licença.

**`validar-licenca.test.ts`**
12. Ativa → `valida: true`, `ultimaSincronizacao` marcada.
13. `AGUARDANDO` → `valida: true`, status `ATIVA`, `ativar` chamado.
14. Vencida sem carência → `valida: false`, `licencaId`, `isTrial`, marca `VENCIDA`.
15. Revogado → `valida: false`, `codigo: LICENCA_TRANSFERIDA`, status `TRANSFERIDA`.

**`registrar-heartbeat.test.ts`**
16. Com token e sessão → renova.
17. Com token, sem sessão, cabe → cria.
18. Sem token, sem sessão → `SESSAO_INEXISTENTE`.
19. Token de outra licença → `HEARTBEAT_LICENCA_DIVERGENTE` antes de ler a licença.
20. `SUSPENSA` → `LICENCA_SUSPENSA`.

**`desconectar-erp.test.ts`**
21. Com hwid conectado → sessão sai, `totalUsuarios` recalculado.
22. Chave inexistente → `{ encontrada: false }`, nada gravado.
