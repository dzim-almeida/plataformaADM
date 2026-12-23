# Licença 07 — Infra (SQL no `public`, RS256) e rotas `/v2/erp/*` da licença

| Campo        | Valor |
|--------------|-------|
| Status       | Backlog |
| Lugar        | Sistema novo: `modulos/licenca/{infra,http}/`, `modulos/licenca/config.ts` e um carimbo novo em `plataforma/seguranca/` |
| Fase         | 5 · Licença (bloco B) |
| Dependências | SPEC-03 (guard do `/v2`), SPEC-06 |
| Bloqueia     | SPEC-08, SPEC-09, SPEC-13 |
| Referência   | [acordo](../../docs/licenca/ACORDO.md) D-02, D-11, D-13, D-14, D-16; F10, F12, F13; plano §6.1 (S1, S3, S6); regra `api-contract` §2 a §6; regra `backend-architecture` §3 (exemplo do controller) e §6 |

**Pré-requisitos pendentes:** D-13 (limite de 20/min por IP), D-14 (mesma chave privada do legado), D-16 (nomes das rotas).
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
| `licenca/licenca.module.ts` | alterar | Liga portas, controller e config |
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
| `POST /v2/erp/heartbeats` | `@RotaDoErp()` | vazio (licença e máquina vêm do token) | `200 { data: { ok: true } }` |
| `POST /v2/erp/conexoes/encerrar` | `@RotaDoErp()` | vazio | `200 { data: { encerrada: true } }` |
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
(inclui `hwid` ausente, D-11); `429 LIMITE_EXCEDIDO` (código que o filtro da plataforma já usa); no heartbeat e no encerrar,
os `401`/`403` do guard (SPEC-03).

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

### 6.4. Limite de tentativas (S6)

`@Throttle({ default: { limit: 20, ttl: 60_000 } })` do `@nestjs/throttler` (já instalado, `seguranca.module.ts:10`) em
`conexoes` e `validacoes`. A chave do limite é o IP (o padrão do throttler); atrás do nginx, o IP real já chega (`main.ts:27` liga o `trust proxy` para o nginx local e
o `infra/nginx/proxy-comum.conf:5` manda o `X-Forwarded-For`).

## 7. Decisões desta spec

1. `503` com as rotas desligadas, em vez de não registrar o controller: o OpenAPI fica completo e o teste de "desligado" é simples.
2. O heartbeat do `/v2` não recebe `licencaId` nem `hwid` no corpo: o token é a prova (fecha o "quem sabe o licencaId ocupa
   vagas", comentário de `dispositivo.service.ts:926`).

## 8. Ajustes em outras specs

- Regra `backend-architecture` §3: o exemplo cita `@LimiteDeTentativas({ porMinuto: 5 })`, que não existe; o padrão do projeto é
  `@Throttle` (proposta de ajuste no relatório, a regra é do time).

## 9. Critérios de aceite

- [ ] As 5 rotas respondem conforme §4 (teste HTTP com PostgreSQL real).
- [ ] Token do `/v2/erp/conexoes` é aceito pelo `verificarTokenDoErp` da plataforma e por `jwt.verify` com a chave pública de teste
      (o mesmo que o legado faz).
- [ ] Corrida: 5 conectar ao mesmo tempo numa licença de 2 vagas → exatamente 2 sessões.
- [ ] Boot falha sem `LICENCA_PRIVATE_KEY` com rotas ligadas, e com chaves que não formam par.
- [ ] `openapi:conferir` "em dia"; `fronteiras` sem violação; `typecheck` ok.
- [ ] Nenhuma chave (de ativação ou RSA) aparece no log das rotas (teste lê o log de teste).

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
19. `LICENCA_ROTAS_ATIVAS=false` → `503 LICENCA_ROTAS_DESLIGADAS` nas 5.
