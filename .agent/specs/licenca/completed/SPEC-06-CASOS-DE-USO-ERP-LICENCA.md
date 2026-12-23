# Licença 06 — Casos de uso do ERP (conectar, validar, heartbeat, desconectar, chave pública)

| Campo        | Valor |
|--------------|-------|
| Status       | Concluída (2026-12-23) |
| Lugar        | Sistema novo (`apps/api/src/modulos/licenca/aplicacao/`) |
| Fase         | 5 · Licença (bloco B) |
| Dependências | SPEC-05; PLAT-02 (`ErroDeNegocio`, `UnidadeDeTrabalho`) |
| Bloqueia     | SPEC-07 |
| Referência   | [acordo](../../../docs/licenca/ACORDO.md) D-09, D-11, D-18; F10, F15, F16; `dispositivo.service.ts:753-1034`; plano §4.5 (exemplo `ConectarErp`) |

> **Revisão 1 (2026-12-23) — a licença é a única autorização do ERP (acordo §2.1).**
> 1. Estes casos de uso **não** usam o cache de fatos do guard global (SPEC-03 §6.3): leem a licença do banco, dentro da transação.
>    O guard decide "este token pode usar esta rota?"; o caso de uso decide "este computador pode ocupar ou renovar a vaga?".
> 2. O `DesconectarErp` passa a aceitar também o `licencaId`: o `/v2/erp/conexoes/encerrar` (SPEC-07) tem corpo vazio e só conhece a
>    licença do token. A versão anterior só aceitava a chave de ativação.
> 3. O `DesconectarErp` não olha status, vencimento nem revogação: a loja sempre pode sair (SPEC-03, D8).
> 4. D-11 e D-18 estão fechadas: o login fica fora desta spec.

**Pré-requisitos pendentes:** nenhum (a D-18 foi aceita: o login fica com a `identidade`, fase 4).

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

Sem evento (D-06). Cada `executar` é **uma** transação (`UnidadeDeTrabalho`), inclusive a trava da vaga. Sem cache: a leitura é sempre
do banco.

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

No `/v2`, o guard global roda antes com `@PermiteCarencia()` (SPEC-07). O passo 3 continua necessário: atende a rota antiga, que está
fora do guard até a SPEC-15, e pega um bloqueio feito nos até 30 s em que o guard ainda usa os fatos do cache. Nessa janela, uma
máquina recém-revogada recebe `LICENCA_TRANSFERIDA` do caso de uso, e o controller do `/v2` o traduz para o mesmo
`401 LICENCA_HWID_REVOGADO` do guard (P-11, SPEC-07 §4). O caso de uso não muda, porque a rota antiga precisa do `LICENCA_TRANSFERIDA`.

### 6.5. `DesconectarErp`

Entrada: `{ licenca, hwid }`, em que `licenca` diz por onde procurar:

```ts
// A rota antiga manda a CHAVE no corpo; o /v2 conhece só o ID, que vem do token.
// O "|" (união) obriga quem chama a mandar um dos dois, nunca nenhum.
export type LicencaADesconectar =
  | { chave: string } //      rota antiga: procura com porChave
  | { licencaId: string } //  /v2: procura com porId
```

Não achou → resultado `{ encontrada: false }` (a rota antiga responde `{ msg: 'OK' }`; o `/v2`, `404 LICENCA_NAO_ENCONTRADA`). Não confere
status, vencimento nem máquina revogada (SPEC-03, D8). Com `hwid`: `encerrarSessao` e `registrarAtividade({ totalUsuarios: contarSessoesVivas })`. Resultado `{ encontrada: true }`.

## 7. Decisões desta spec

1. O resultado carrega o `motivo` do domínio; a tradução para os dois formatos fica nas pontas (SPEC-07 e SPEC-08). Assim a
   regra fica num lugar só.
2. A porta em memória imita a trava: duas chamadas `ocuparVagaSeCouber` disparadas juntas (`Promise.all`) são atendidas uma
   depois da outra.

## 8. Ajustes em outras specs

Nenhum.

## 9. Critérios de aceite

- [x] Os casos da §10 passam sem banco.
- [x] Nenhum import de `infra/`, `http/`, Nest ou Prisma em `aplicacao/` (`fronteiras`).
- [x] Cada caso de uso abre uma transação só (conferido pela `UnidadeDeTrabalho` em memória, que conta as aberturas).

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
23. Pelo `licencaId`, com hwid conectado → mesmo resultado do caso 21.
24. Licença `REVOGADA` ou `SUSPENSA`, ou hwid revogado → a sessão sai do mesmo jeito (D8).

## 11. Notas de revisão (2026-12-23)

1. **Recusa que grava:** o conectar de uma licença `ATIVA` já vencida marca `VENCIDA` e recusa. Como um erro lançado dentro da
   `UnidadeDeTrabalho` desfaz tudo, o `ConectarErp` **devolve** a recusa de dentro da transação e só a lança depois do commit. O caso 8 prova
   (a unidade de trabalho em memória também desfaz). O validar já devolvia a recusa; as recusas do heartbeat não gravam nada.
2. **hwid `""`** conta como "sem hwid" para vaga, revogação e sessão, mas vai como veio na claim (gravação C13 da SPEC-04).
3. **Resposta em carência:** o validar devolve o status **lido**, não o recém-marcado (gravação V8).
4. **`ResultadoDaValidacao` é uma união** (`LicencaValida | LicencaInvalida`): o TypeScript só deixa ler o token quando `valida` é `true`.
   A recusa leva também `motivo`, para o `/v2` montar o erro (`erroDaValidacao`) sem repetir a tabela de códigos.
5. **`LicencasDoErp`:** `registrarAtividade` recebe um objeto só com os campos a gravar, no lugar de parâmetros soltos. Os métodos que
   dependem da hora a recebem do caso de uso, para a chamada inteira usar a mesma.
6. **`FonteDeBytes`** fica declarada e sem uso até a SPEC-13 (o legado, na SPEC-11, sorteia com o `crypto` dele).
