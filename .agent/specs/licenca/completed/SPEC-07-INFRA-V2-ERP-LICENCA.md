# Licença 07 — Infra (SQL no `public`, RS256) e rotas `/v2/erp/*` da licença

| Campo        | Valor |
|--------------|-------|
| Status       | Concluída (2026-12-23) |
| Lugar        | Sistema novo: `modulos/licenca/{infra,http}/`, `modulos/licenca/config.ts` e um carimbo novo em `plataforma/seguranca/` |
| Fase         | 5 · Licença (bloco B) |
| Dependências | SPEC-03 (guard global e carimbos da licença), SPEC-06 |
| Bloqueia     | SPEC-08, SPEC-09, SPEC-13 |
| Referência   | [acordo](../../../docs/licenca/ACORDO.md) D-02, D-11, D-13, D-14, D-16; F10, F12, F13; plano §6.1 (S1, S3, S6); regra `api-contract` §2 a §6; regra `backend-architecture` §3 (exemplo do controller) e §6 |

> **Revisão 1 (2026-12-23) — guard global da licença (SPEC-03 revisada).**
> 1. A segurança do heartbeat e do encerrar vem do **guard global da licença**, que mora no módulo licença. A plataforma só confere
>    assinatura do token, versão do ERP e JWT do admin: não há porta da licença nela, e nenhuma rota daqui tem guard próprio.
> 2. O heartbeat leva `@PermiteCarencia()` e o encerrar leva `@SemVerificacaoDeLicenca(motivo)` (SPEC-03, D5 e D8).
> 3. O carimbo `@RotaDoErpSemToken()` **quebra** o teste `apps/api/testes/rotas-do-erp-padrao.test.ts`, que hoje exige `@RotaDoErp()` em
>    toda rota `v2/erp/*`. O teste entra em "Arquivos afetados".
> 4. D-11, D-13, D-14 e D-16 estão fechadas.

**Pré-requisitos pendentes:** nenhuma decisão. A SPEC-03 precisa estar pronta.
Portão A **não** é preciso para construir: as rotas ficam desligadas (`LICENCA_ROTAS_ATIVAS=false`) e o ERP ainda não as chama.

## 1. Objetivo

Ligar os casos de uso da SPEC-06 ao banco (tabelas da licença no `public`, com a **mesma trava** de vaga do legado), à
assinatura RS256 com a chave do legado e a cinco rotas `/v2/erp/*`, com limite de tentativas (S6), HWID obrigatório (S1) e a
chave privada obrigatória no boot quando as rotas estão ligadas (S3).

## 2. Escopo

**Dentro do escopo**
- `infra/legado/licencas-do-erp-sql.ts`: implementa `LicencasDoErp` sobre `public.licencas`, `licencas_sessoes`,
  `licencas_hwids_revogados`, `planos`, `modulos`, `plano_modulos`, `licencas_modulos_extras`.
- `infra/assinador-rs256.ts` e `infra/fonte-de-bytes-cripto.ts`.
- `config.ts` do módulo: `LICENCA_ROTAS_ATIVAS` (padrão `false`) e `LICENCA_PRIVATE_KEY` (obrigatória se as rotas estiverem ligadas).
- Carimbo novo `@RotaDoErpSemToken()`: sem token, mas com `X-ERP-Versao` obrigatório (o exemplo da regra `backend-architecture` §3
  já usa esse nome; ele ainda não existe).
- Controller `http/erp-licenca.controller.ts`, esquemas Zod e o `openapi.json` regenerado.

**Fora do escopo**
- Rotas antigas: SPEC-08. Painel: SPEC-13. Tarefas: SPEC-09.

## 3. Arquivos afetados

| Arquivo | Ação | O quê |
|---------|------|-------|
| `licenca/infra/legado/licencas-do-erp-sql.ts` | criar | §6.1 |
| `licenca/infra/assinador-rs256.ts` | criar | §6.2 |
| `licenca/infra/fonte-de-bytes-cripto.ts` | criar | `randomBytes` do Node |
| `licenca/config.ts` | criar | §6.3 (`ParteDaConfiguracao`, como `backup/config.ts`) |
| `licenca/http/erp-licenca.controller.ts` | criar | As 5 rotas (§4) |
| `licenca/http/esquemas.ts` | criar | Entrada e saída Zod |
| `licenca/licenca.module.ts` | alterar | Liga portas, controller e config. O `APP_GUARD` da SPEC-03 não muda |
| `apps/api/testes/rotas-do-erp-padrao.test.ts` | alterar | Aceitar `erp-sem-token` sob `v2/erp/`, só nas três rotas listadas pelo nome (conectar, validar e chave pública). Qualquer outra continua exigindo `@RotaDoErp()` |
| `licenca/index.ts` | alterar | Exporta `configuracaoDaLicenca` |
| `app.module.ts` | alterar | Junta a parte de config da licença |
| `plataforma/seguranca/decorators.ts` | alterar | `RotaDoErpSemToken` (carimbo `'erp-sem-token'`) |
| `plataforma/seguranca/guarda-de-rotas.ts` | alterar | Caso `'erp-sem-token'`: só `conferirVersaoDoErp(..., { obrigatoria: true })` |
| `plataforma/seguranca/testes/guarda-de-rotas.test.ts` | alterar | Casos do carimbo novo |
| `apps/api/openapi.json` | regenerar | `npm run openapi --workspace=apps/api` |
| `docs/erp-v2-padrao.md` (raiz) | alterar | As 5 rotas novas na lista do `/v2` |
| `licenca/testes/infra/*.integracao.test.ts` | criar | PostgreSQL real |
| `licenca/testes/http/erp-licenca.integracao.test.ts` | criar | App Nest com as rotas |

## 4. Contrato da API

Todas com `X-ERP-Versao` obrigatório (`400 ERP_VERSAO_AUSENTE`; abaixo da mínima `426 ERP_DESATUALIZADO`). Sucesso em `{ data }`.
Com `LICENCA_ROTAS_ATIVAS=false`, todas respondem `503 LICENCA_ROTAS_DESLIGADAS` ("Rotas de licença desligadas neste servidor.").

| Rota | Segurança | Corpo | Sucesso |
|------|-----------|-------|---------|
| `POST /v2/erp/conexoes` | `@RotaDoErpSemToken()` + 20/min por IP | `{ chave, hwid, nomeComputador? }` | `201 { data: Conexao }` |
| `POST /v2/erp/validacoes` | `@RotaDoErpSemToken()` + 20/min por IP | `{ chave, hwid }` | `200 { data: Validacao }` |
| `POST /v2/erp/heartbeats` | `@RotaDoErp()` + `@PermiteCarencia()` | vazio (licença e máquina vêm do token) | `200 { data: { ok: true } }` |
| `POST /v2/erp/conexoes/encerrar` | `@RotaDoErp()` + `@SemVerificacaoDeLicenca('A loja precisa poder sair mesmo com a licença recusada.')` | vazio | `200 { data: { encerrada: true } }` |
| `GET /v2/erp/chave-publica` | `@RotaDoErpSemToken()` | — | `200 { data: { chavePublicaPem } }` |

```ts
// Formato de "Conexao" (e de "Validacao", que tem os mesmos campos mais "status" e "isTrial").
// Datas em ISO 8601; nada de chave de ativação na resposta (regra api-contract §4).
{
  licencaId: string, reconexao: boolean, limite: number, venceEm: string | null,
  token: string, proximaValidacaoEm: string, gracePeriodDias: 7,
  emCarencia: boolean, dataLimiteCarencia: string | null, diasRestantes: number | null, diasRestantesCarencia: number | null
}
```

**Erros** (`{ erro: { codigo, mensagem, detalhes } }`): `404 LICENCA_NAO_ENCONTRADA`; `403 LICENCA_TRANSFERIDA`, `LICENCA_VENCIDA`,
`LICENCA_SUSPENSA`, `LICENCA_REVOGADA`, `LICENCA_BLOQUEADA`, `LICENCA_AGUARDANDO`; `409 LIMITE_DISPOSITIVOS` (`detalhes: null`,
mensagem com o limite); `404 SESSAO_INEXISTENTE` (heartbeat sem sessão e sem vaga é `409 LIMITE_DISPOSITIVOS`); `422` corpo inválido
(inclui `hwid` ausente, D-11); `429 LIMITE_EXCEDIDO` (código que o filtro da plataforma já usa).

**O que o guard global faz em cada rota (SPEC-03):**

| Rota | Guard global | Recusas dele |
|------|--------------|--------------|
| `conexoes`, `validacoes`, `chave-publica` | Deixa passar: o carimbo não é `'erp'` (P-08). Quem recusa é o caso de uso | — |
| `heartbeats` | Confere máquina, existência, status e vencimento, aceitando carência. Não exige módulo | `401 LICENCA_HWID_REVOGADO`, `404 LICENCA_NAO_ENCONTRADA`, `403 LICENCA_<STATUS>`, `403 LICENCA_VENCIDA` |
| `conexoes/encerrar` | Dispensado (D8). O token ainda é conferido pela plataforma | — (o caso de uso responde `404 LICENCA_NAO_ENCONTRADA` se a licença não existe) |

Diferença para a rota antiga: licença `ATIVA` com a data vencida e sem carência recebe `403 LICENCA_VENCIDA` no heartbeat do `/v2`; o
heartbeat antigo só olha o status e aceita até a rotina da madrugada marcar `VENCIDA` (item 14 do `DIFERENCAS-PARA-O-ERP.md`).

**Máquina revogada no heartbeat é sempre `401 LICENCA_HWID_REVOGADO` (P-11).** Nos até 30 s em que o guard ainda não sabe da revogação, quem
recusa é o caso de uso, com `LICENCA_TRANSFERIDA`; o controller do heartbeat traduz esse código para o `401`. `LICENCA_TRANSFERIDA` só
aparece no conectar e no validar.

No `/v2` o validar recusa com **erro** (`403 LICENCA_<X>`), não com `valida: false`: o formato antigo é só da rota antiga.

## 5. Dados e eventos

- Escreve no `public`, como dono (D-02, regra `backend-architecture` §4.4): `licencas` (`status`, `dataAtivacao`,
  `ultimoHeartbeat`, `ultimaSincronizacao`, `totalUsuarios`, `atualizadoEm`) e `licencas_sessoes` (inserir, renovar, apagar).
- `atualizadoEm` é `@updatedAt` no Prisma do legado: o SQL daqui precisa gravar `(now() AT TIME ZONE 'UTC')` a cada `UPDATE`.
- Sem migração, sem evento.

## 6. Especificação técnica

### 6.1. A trava das vagas (`licencas-do-erp-sql.ts`)

A **mesma** trava do legado (`licenca-sessao.repository.ts:79`), para que o login do legado e o conectar novo, rodando ao mesmo
tempo na convivência, nunca passem do limite:

```ts
// Dentro da transação aberta pelo caso de uso (a UnidadeDeTrabalho). O banco usa a conexão da transação sozinho.
async ocuparVagaSeCouber(licencaId: string, hwid: string, limite: number, nomeComputador: string | null, agora: Date) {
  // 1. Tranca a linha da licença: quem chegar depois (aqui OU no legado) espera esta transação terminar.
  await this.banco.consultar(`SELECT id FROM public.licencas WHERE id = $1 FOR UPDATE`, [licencaId])
  // 2. Já tem vaga? (reconexão não conta duas vezes)
  const [jaTem] = await this.banco.consultar(`SELECT 1 FROM public.licencas_sessoes WHERE "licencaId" = $1 AND hwid = $2`, [licencaId, hwid])
  // 3. Quantas vivas (heartbeat nos últimos 10 minutos, regra do domínio)?
  const vivas = await this.contarSessoesVivas(licencaId, agora)
  // 4. A decisão é do domínio (SPEC-05 §6.3); aqui só obedecemos.
  if (!cabe(vivas, !!jaTem, limite)) return false
  // 5. Grava ou renova a sessão, com as datas em UTC como o Prisma do legado grava.
  await this.banco.consultar(
    `INSERT INTO public.licencas_sessoes (id, "licencaId", hwid, "nomeComputador", "ultimoHeartbeat")
     VALUES ($1, $2, $3, $4, ($5::timestamptz AT TIME ZONE 'UTC'))
     ON CONFLICT ("licencaId", hwid) DO UPDATE
       SET "ultimoHeartbeat" = EXCLUDED."ultimoHeartbeat",
           "nomeComputador" = COALESCE(EXCLUDED."nomeComputador", public.licencas_sessoes."nomeComputador")`,
    [randomUUID(), licencaId, hwid, nomeComputador, agora.toISOString()],
  )
  return true
}
```

`porChave` e `porId` reaproveitam as consultas de `obterDireitos` (SPEC-01) mais `planos.nome`.

**Sem cache aqui.** Estas leituras vão sempre ao banco. O cache de fatos de 30 s é só do guard global (SPEC-03 §6.3); contar vaga com
dado guardado deixaria passar do limite.

### 6.2. Assinatura (`assinador-rs256.ts`)

- `jsonwebtoken` (já é dependência do `apps/api`), `algorithm: 'RS256'`, `expiresIn` em segundos (SPEC-05 §6.5).
- Chave privada = `LICENCA_PRIVATE_KEY` em base64, **a mesma do legado** (D-14). Chave pública = a `licencaChavePublicaPem` da
  plataforma. No boot, a infra confere que as duas formam um par (assina e verifica um texto de teste); se não formarem, o boot
  falha com "LICENCA_PRIVATE_KEY não corresponde a LICENCA_PUBLIC_KEY.".
- Nunca escrever a chave em log (S3).

### 6.3. Configuração (`config.ts`)

| Variável | Regra |
|----------|-------|
| `LICENCA_ROTAS_ATIVAS` | `booleano` da plataforma, padrão `false` |
| `LICENCA_PRIVATE_KEY` | Texto base64. **Obrigatória** quando `LICENCA_ROTAS_ATIVAS=true` (o boot falha com "LICENCA_PRIVATE_KEY é obrigatória com LICENCA_ROTAS_ATIVAS=true.") |

Os carimbos no controller (trecho):

```ts
@Post('heartbeats')
@HttpCode(200) //        POST responde 201 por padrão; aqui nada é criado para quem chama
@RotaDoErp() //          a plataforma confere a assinatura do token e a versão do ERP
@PermiteCarencia() //    o guard da licença aceita licença vencida que ainda está na carência
heartbeat(@LicencaDoErp() licenca: LicencaDoToken) {
  // A licença e a máquina vêm do token assinado, nunca do corpo: ninguém bate heartbeat por outra loja.
  return this.registrarHeartbeat.executar({ licencaId: licenca.licencaId, hwid: licenca.hwid, doToken: licenca })
}

@Post('conexoes/encerrar')
@HttpCode(200) //        encerrar não cria nada
@RotaDoErp() //          o token continua obrigatório: só a própria loja encerra a própria sessão
@SemVerificacaoDeLicenca('A loja precisa poder sair mesmo com a licença recusada.') // dispensa o guard da licença (D8)
async encerrar(@LicencaDoErp() licenca: LicencaDoToken) {
  // Procura pelo id do token (SPEC-06 §6.5), porque o corpo desta rota é vazio.
  const { encontrada } = await this.desconectarErp.executar({ licenca: { licencaId: licenca.licencaId }, hwid: licenca.hwid })
  if (!encontrada) throw licencaNaoEncontrada() // 404 LICENCA_NAO_ENCONTRADA (dominio/erros.ts)
  return { encerrada: true } //                    a plataforma embrulha em { data }
}
```

### 6.4. Limite de tentativas (S6)

`@Throttle({ default: { limit: 20, ttl: 60_000 } })` do `@nestjs/throttler` (já instalado, `seguranca.module.ts:10`) em
`conexoes` e `validacoes`. A chave do limite é o IP (o padrão do throttler); atrás do nginx, o IP real já chega (`main.ts:27` liga o `trust proxy` para o nginx local e
o `infra/nginx/proxy-comum.conf:5` manda o `X-Forwarded-For`).

## 7. Decisões desta spec

1. `503` com as rotas desligadas, em vez de não registrar o controller: o OpenAPI fica completo e o teste de "desligado" é simples.
2. O heartbeat do `/v2` não recebe `licencaId` nem `hwid` no corpo: o token é a prova (fecha o "quem sabe o licencaId ocupa
   vagas", comentário de `dispositivo.service.ts:926`).

## 8. Ajustes em outras specs

- `DIFERENCAS-PARA-O-ERP.md`: itens 14 a 16 (heartbeat e encerrar do `/v2`).
- Regra `backend-architecture` §3: o exemplo cita `@LimiteDeTentativas({ porMinuto: 5 })`, que não existe; o padrão do projeto é
  `@Throttle` (proposta de ajuste no relatório, a regra é do time).

## 9. Critérios de aceite

- [x] As 5 rotas respondem conforme §4 (teste HTTP com PostgreSQL real).
- [x] Token do `/v2/erp/conexoes` é aceito pelo `verificarTokenDoErp` da plataforma e por `jwt.verify` com a chave pública de teste
      (o mesmo que o legado faz).
- [x] Nenhum `@UseGuards` nas rotas da licença, e `plataforma/` não importa `modulos/` (`fronteiras`).
- [x] `rotas-do-erp-padrao.test.ts` verde, com as três exceções listadas pelo nome.
- [x] Corrida: 5 conectar ao mesmo tempo numa licença de 2 vagas → exatamente 2 sessões.
- [x] Boot falha sem `LICENCA_PRIVATE_KEY` com rotas ligadas, e com chaves que não formam par.
- [x] `openapi:conferir` "em dia"; `fronteiras` sem violação; `typecheck` ok.
- [x] Nenhuma chave (de ativação ou RSA) aparece no log das rotas (teste lê o log de teste).

## 10. Casos de teste

**`infra/licencas-do-erp-sql.integracao.test.ts`**
1. `porChave`: acha pela chave, com `plano`, `limiteDeSessoes` e `modulos`; chave inexistente → `null`.
2. `ocuparVagaSeCouber`: cabe → grava; não cabe → não grava; reconexão → renova sem contar duas vezes.
3. Corrida de 5 chamadas numa licença de 2 vagas → 2 `true`, 3 `false`, 2 linhas.
4. `contarSessoesVivas` ignora sessão de 11 minutos.
5. `marcarComoVencida`, `ativar`, `registrarAtividade` gravam as colunas e o `atualizadoEm`.
6. Datas gravadas e lidas sem deslocar o fuso.

**`infra/assinador-rs256.test.ts`**
7. Assina e verifica com o par de teste; `exp - iat` igual ao pedido.
8. Par trocado → erro no boot.

**`http/erp-licenca.integracao.test.ts`**
9. `POST /v2/erp/conexoes` feliz → `201`, `{ data }` sem `chave`.
10. Sem `X-ERP-Versao` → `400 ERP_VERSAO_AUSENTE`.
11. Sem `hwid` → `422` com `detalhes[0].campo = 'hwid'`.
12. Licença suspensa → `403 LICENCA_SUSPENSA`.
13. Sem vaga → `409 LIMITE_DISPOSITIVOS`.
14. 21ª chamada no minuto → `429 LIMITE_EXCEDIDO`.
15. `POST /v2/erp/validacoes` vencida sem carência → `403 LICENCA_VENCIDA`; com carência → `200`, `emCarencia: true`.
16. `POST /v2/erp/heartbeats` sem token → `401`; com token e sessão → `200`.
17. `POST /v2/erp/conexoes/encerrar` → sessão some.
18. `GET /v2/erp/chave-publica` → o PEM de teste.
19. `LICENCA_ROTAS_ATIVAS=false` → `503 LICENCA_ROTAS_DESLIGADAS` nas 5 (heartbeat e encerrar chamados com token válido de licença
    `ATIVA`, porque os guards rodam antes).
20. Heartbeat com licença `VENCIDA` em carência → `200` (`@PermiteCarencia()`); sem carência → `403 LICENCA_VENCIDA`.
21. Heartbeat com licença `REVOGADA` → `403 LICENCA_REVOGADA`; com máquina revogada → `401 LICENCA_HWID_REVOGADO`.
22. Encerrar com licença `REVOGADA`, e com máquina revogada → `200`, e a sessão some (D8). Sem token → `401`.
23. Conectar sem token não consulta o cache do guard: licença reativada agora mesmo conecta na hora.
24. Heartbeat com os fatos ainda no cache e a máquina revogada agora mesmo no banco → `401 LICENCA_HWID_REVOGADO`, nunca `LICENCA_TRANSFERIDA` (P-11).

## 11. Notas de revisão (2026-12-23)

1. **Módulo Nest separado:** as rotas ficaram em `licenca-do-erp.module.ts` (`LicencaDoErpModule`), e não no `licenca.module.ts`. O fiscal e
   o backup importam o segundo só para ler a licença; juntos, a emissão de nota passaria a depender das variáveis e da chave novas.
2. **Rotas desligadas** respondem `503` por um interceptor na classe do controller (`http/rotas-ligadas.interceptor.ts`): depois dos guards e
   antes do corpo. Desligadas, a chave privada nem é lida; o par só é conferido no boot com as rotas ligadas.
3. **Ordem das travas:** renovar e encerrar a sessão também trancam a linha da licença antes. No legado cada comando é solto; aqui tudo está
   numa transação, e o heartbeat (sessão → licença) cruzaria com o conectar (licença → sessão) em *deadlock*. O teste 3c falha sem isso.
4. **`marcarComoVencida(id, agora)`** confere a data de novo no `UPDATE`, e `ativar` só age em `AGUARDANDO` ou `VENCIDA`: um pagamento ou uma
   suspensão que entra no meio da chamada não é atropelado.
5. **`obterDireitos` (SPEC-01)** passou a ler os módulos numa consulta só. Duas ao mesmo tempo na conexão da transação são recusadas a
   partir do `pg` 9 (hoje dão aviso).
6. **`detalhes` é `null`** em todos os erros destas rotas, menos no `422` (regra `api-contract` §5): o controller tira o `motivo` e o `limite`
   que os casos de uso põem ali para a tradução das rotas antigas.
7. `SESSAO_INEXISTENTE` não acontece no `/v2` (só no heartbeat sem token). O texto de `LICENCA_PRIVATE_KEY` vazia conta como ausente.
8. **Proposta para o time (regra não alterada):** o exemplo da `backend-architecture` §3 cita `@LimiteDeTentativas`, que não existe; o padrão
   em uso é o `@Throttle`.
