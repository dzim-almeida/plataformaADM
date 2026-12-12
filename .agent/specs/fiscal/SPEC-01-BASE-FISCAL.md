# Fiscal 01 — Base do módulo: Prisma do `apps/api`, configuração e cliente da NotaBig, tradução de erros e `GET /v2/fiscal/eu`

| Campo        | Valor |
|--------------|-------|
| Status       | Backlog |
| Lugar        | Sistema novo (`apps/api`): `prisma/`, `src/plataforma/config/`, `src/plataforma/banco/`, `src/modulos/fiscal/` |
| Fase         | 3 · Fiscal, **construção antecipada** ([ADR-001 do fiscal](../../docs/fiscal/adr/ADR-001-CONSTRUIR-ANTES-DAS-FASES-1-E-2.md), aceita em 2026-12-12) |
| Dependências | Plataforma PLAT-01 a PLAT-07 (concluídas); ADR de exceção de fase (P-1, aceita em 2026-12-12); dependência Prisma (P-2, aprovada em 2026-12-12) |
| Bloqueia     | FIS-02, FIS-03, FIS-04 |
| Referência   | Plano [`09`](../../../docs/fiscal-v2/09-plano-primeira-entrega-notabig.md) §1.3, §1.4 (E6, D4), §1.5 (Spec A), §2, §4.4 e §5.3 (F0); [`08`](../../../docs/fiscal-v2/08-emissao-nfe.md) §8 (PE1, PE14); [`10`](../../../docs/fiscal-v2/10-pendencias-e-divergencias-notabig.md) §5 (U4, U5, U7) e §4 (N2, N6); [backup SPEC-09](../backup/SPEC-09-SCHEMA-PROPRIO-BACKUP.md); regras [`backend-architecture`](../../rules/backend-architecture.md), [`api-contract`](../../rules/api-contract.md); skill [`migration`](../../skills/migration/SKILL.md) |

> **Nota de revisão 0 (2026-12-12) — proposta de divisão, NÃO aplicada (aguarda o usuário):** o plano `09` §1.5 junta nesta spec a base Prisma e o cliente da NotaBig. Só a FIS-04 usa banco. Como a base Prisma espera a **aprovação de dependência** (P-2) e a janela de teste da NotaBig fecha em **2026-12-19**, manter as duas coisas juntas faz a FIS-02 e a FIS-03 (que não usam banco) esperarem a aprovação sem precisar. **Proposta:** a parte "Base Prisma" (§6.10 e critérios 13 a 17) sai desta spec e vira uma spec própria (ou entra no começo da FIS-04). Enquanto o usuário não decidir, a divisão do plano vale; a implementação pode seguir a **ordem interna** da §6.0 (NotaBig primeiro, Prisma por último), que já deixa a FIS-02 e a FIS-03 andarem.

> **Revisão 1 (2026-12-12) — pré-requisitos cumpridos (usuário):** a ADR-001 do fiscal (P-1) foi aceita e a dependência Prisma 7.8.0 (P-2) foi aprovada. Com isso a proposta de divisão da Nota 0 perde o motivo principal (a espera pela aprovação); ela continua registrada, mas a ordem do `09` pode ser seguida sem partir a spec.

## 1. Objetivo

Criar o esqueleto do módulo `fiscal` no sistema novo e tudo o que as specs seguintes reaproveitam:

1. a **configuração** da NotaBig e do fiscal (variáveis de ambiente validadas no boot);
2. o **cliente HTTP da NotaBig** (cabeçalhos, `X-Request-Id`, tempo máximo, 429, sem retentativa);
3. a **tradução de erros** da NotaBig para o nosso formato `{ erro: { codigo, mensagem, detalhes } }`;
4. a rota **`GET /v2/fiscal/eu`** (F0), o primeiro teste real contra a NotaBig: de quem é o token, **todas** as permissões e quando vence;
5. a **base Prisma** do `apps/api` (decisão E6), com o schema `fiscal` declarado, pronta para a tabela de notas da FIS-04.

## 2. Escopo

**Dentro do escopo**

- Pasta `apps/api/src/modulos/fiscal/` com `index.ts`, `fiscal.module.ts` e as camadas usadas pelo F0.
- Variáveis `NOTABIG_*` e `FISCAL_*` (§6.1) em `plataforma/config/configuracao.ts` e no `.env.example` (só os nomes e comentários).
- Cliente HTTP, `mapper-erros.ts` (parte comum) e `mapper-resposta.ts` (formato do `/eu`).
- Porta `ConsultaDoToken`, porta `Relogio`, caso de uso `ConsultarToken`, adaptador `TokenNotabig`, controller `eu.controller.ts`.
- Base Prisma: dependências, `prisma.config.ts`, `schema.prisma` sem tabelas, cliente do Prisma na `plataforma/banco/`, scripts, CI, deploy e banco descartável dos testes.

**Fora do escopo** (e onde ficou)

| Item | Onde |
|------|------|
| Enviar e conferir certificado | [FIS-02](./SPEC-02-CERTIFICADO-FISCAL.md) |
| Conferência da nota | [FIS-03](./SPEC-03-CONFERENCIA-FISCAL.md) |
| Tabela `fiscal.nota`, emissão e consulta | [FIS-04](./SPEC-04-EMISSAO-CONSULTA-FISCAL.md) |
| Tela do painel para estas rotas | Fora da série (sem spec do painel nesta entrega; o admin chama pela API ou por teste) |
| Rotação automática do token de 90 dias | Pendência N2 do [`10`](../../../docs/fiscal-v2/10-pendencias-e-divergencias-notabig.md) §4 (não há rota no OpenAPI) |
| `/saude` e "lista de problemas traduzidos" do diagnóstico | Descartados pelo usuário em 2026-12-12 (`10` §5, ajuste da U4) |
| Ponte `legado-erp` (`/erp/fiscal/*`), cota, franquia, licença | `09` §6 (plano futuro) |
| Mover tabelas fiscais do `public` | Não migram agora (`08` PE14 item 4) |

### 2.1. Pré-requisitos (bloqueiam a **ativação** desta spec)

| # | Pré-requisito | Situação em 2026-12-12 | Por quê |
|---|---------------|------------------------|---------|
| P-1 | **ADR de exceção de fase** do fiscal (V1 do `02`, decidida na E5 do `08`): [ADR-001 do fiscal](../../docs/fiscal/adr/ADR-001-CONSTRUIR-ANTES-DAS-FASES-1-E-2.md) | **Cumprido:** aceita em 2026-12-12 | A regra [`strangler-migration`](../../rules/strangler-migration.md) §1 diz que a fase 3 só começa com a fase 2 pronta. Hoje a fase 1 está em construção e a fase 2 nem começou ([`SUMMARY.md`](../../docs/_arquitetura/SUMMARY.md)). O backup resolveu o mesmo caso com a [ADR-001 do backup](../../docs/backup/adr/ADR-001-CONSTRUIR-ANTES-DO-PORTAO-A.md) |
| P-2 | **Aprovação da dependência Prisma** no `apps/api`: `prisma`, `@prisma/client` e `@prisma/adapter-pg`, versão fixa **7.8.0** (a mesma do `package-lock.json` da raiz), instalada com `npx -y npm@11.21.2 install ...` (o npm 10 quebra, ver `CLAUDE.md`) | **Aprovada pelo usuário em 2026-12-12.** Os três pacotes 7.8.0 foram publicados em 2026-04-22 (conferido com `npm view <pacote>@7.8.0 time`). Ainda **não instalada**: a instalação acontece ao implementar o passo 5 da §6.0 | `AGENT.md` §6.2: dependência nova só com confirmação, versão fixa e publicada há 2 semanas ou mais |
| P-3 | **Coordenação com a [backup SPEC-09](../backup/SPEC-09-SCHEMA-PROPRIO-BACKUP.md)**, que também cria a base Prisma | Combinada aqui (§6.10.1) | Uma base só. Quem for implementado primeiro **cria**; o outro **reaproveita** |
| P-4 | ADR de **troca de provedor** (Focus → NotaBig, V2 do `02`, `08` PE9) | Pendente | Não bloqueia o código desta spec (rotas novas, só admin, só homologação), mas é exigida antes de a ponte do ERP usar a NotaBig |

## 3. Arquivos afetados

| Arquivo | Ação | O quê |
|---------|------|-------|
| `apps/api/src/plataforma/config/configuracao.ts` | alterar | Variáveis da §6.1 |
| `apps/api/src/plataforma/config/testes/configuracao.test.ts` | alterar | Casos 1 a 6 da §10.1 |
| `apps/api/.env.example` | alterar | Bloco "Fiscal (NotaBig)" só com nomes e comentários |
| `apps/api/src/app.module.ts` | alterar | Registrar o `FiscalModule` |
| `apps/api/src/modulos/fiscal/index.ts` | criar | Exporta só o `FiscalModule` (nenhum outro módulo usa o fiscal ainda) |
| `apps/api/src/modulos/fiscal/fiscal.module.ts` | criar | Liga portas, casos de uso e controllers (padrão do `backup.module.ts`) |
| `apps/api/src/modulos/fiscal/dominio/erros.ts` | criar | `DesfechoDoErro`, `ErroDoProvedor`, os códigos comuns e `traduzirErroDoProvedor` (§6.3) |
| `apps/api/src/modulos/fiscal/dominio/aviso-de-vencimento.ts` | criar | `avisoDoToken` (§6.8); a FIS-02 acrescenta `avisoDoCertificado`. **Arquivo novo em relação ao `09` §2** |
| `apps/api/src/modulos/fiscal/aplicacao/opcoes-do-fiscal.ts` | criar | Tipo `OpcoesDoFiscal` e `exigirNotabigConfigurada` (§6.2). **Arquivo novo em relação ao `09` §2** |
| `apps/api/src/modulos/fiscal/aplicacao/portas/relogio.ts` | criar | Porta `Relogio` (igual à do backup) |
| `apps/api/src/modulos/fiscal/aplicacao/portas/consulta-do-token.ts` | criar | Porta `ConsultaDoToken` e o tipo `Contexto` (§6.7) |
| `apps/api/src/modulos/fiscal/aplicacao/consultar-token.ts` | criar | Caso de uso do F0 (§6.8) |
| `apps/api/src/modulos/fiscal/infra/relogio-do-sistema.ts` | criar | O relógio de verdade |
| `apps/api/src/modulos/fiscal/infra/notabig/cliente-http.ts` | criar | §6.4 |
| `apps/api/src/modulos/fiscal/infra/notabig/mapper-erros.ts` | criar | §6.5 (parte comum; FIS-03 e FIS-04 acrescentam) |
| `apps/api/src/modulos/fiscal/infra/notabig/mapper-resposta.ts` | criar | §6.6 (formato do `/eu`; FIS-02 a 04 acrescentam) |
| `apps/api/src/modulos/fiscal/infra/notabig/token-notabig.ts` | criar | Implementa `ConsultaDoToken` |
| `apps/api/src/modulos/fiscal/http/id-da-requisicao.ts` | criar | Normaliza o id da requisição para UUID (§6.4.2). **Arquivo novo em relação ao `09` §2** |
| `apps/api/src/modulos/fiscal/http/eu.controller.ts` | criar | `GET /v2/fiscal/eu` |
| `apps/api/src/modulos/fiscal/http/esquemas.ts` | criar | Schema Zod de saída do `/eu` |
| `apps/api/src/modulos/fiscal/testes/*` | criar | §10.2 a §10.7 |
| `apps/api/openapi.json` | alterar | Regerado (`npm run openapi --workspace=apps/api`) no mesmo commit |
| `apps/api/package.json` | alterar | Dependências Prisma 7.8.0 (P-2); scripts `prisma:gerar`, `prisma:migrar`; `build` e `typecheck` geram o client antes |
| `apps/api/prisma.config.ts` | criar | §6.10.2 |
| `apps/api/prisma/schema.prisma` | criar | Gerador e `datasource` com `schemas = ["fiscal"]`, **sem model** (a tabela é da FIS-04) |
| `apps/api/src/plataforma/banco/prisma.ts` | criar | `PrismaClient` com `@prisma/adapter-pg` (§6.10.3) |
| `apps/api/src/plataforma/banco/banco.module.ts` | alterar | Exportar o cliente do Prisma |
| `apps/api/src/plataforma/banco/testes/prisma.integracao.test.ts` | criar | §10.8 |
| `apps/api/.gitignore` (ou o da raiz) | alterar | Ignorar `src/plataforma/banco/gerado/` |
| `apps/api/testes/apoio/banco-descartavel.ts` | alterar | Depois do `db push` do legado, aplicar as migrações do `apps/api` |
| `apps/api/.dependency-cruiser.cjs` | alterar | Regra nova "Prisma só na infra" (§6.10.5). É **restrição**, não exceção |
| `.github/workflows/api.yml` | alterar | Gerar o client do `apps/api` antes dos tipos |
| `infra/deploy.sh` | alterar | `npm run prisma:migrar --workspace=apps/api` depois do `npm run db:migrar` |
| `CLAUDE.md` | alterar | Comandos do Prisma do `apps/api` e a armadilha da tabela de migrações (`08` PE14 item 5) |

> Os arquivos de `.github/`, `infra/`, `plataforma/`, `CLAUDE.md` e `.dependency-cruiser.cjs` estão **fora do módulo**. Eles foram listados aqui de propósito (nenhuma alteração fora desta lista sem perguntar, `AGENT.md` §7). O `09` §2 cita só `plataforma/config`, `.env.example`, `app.module.ts`, `openapi.json` e `package.json`: os demais são **lacuna do plano** (divergência DV-15 no [README](./README.md#7-divergências-e-lacunas-encontradas)).

## 4. Contrato da API

### 4.1. `GET /v2/fiscal/eu`

| Item | Valor |
|------|-------|
| Quem chama | Painel administrativo (ou teste) · `@RotaDoAdmin()` |
| NotaBig | `GET /eu` (só exige um token válido; nenhuma permissão específica) |
| Entrada | Nenhuma |
| Sucesso | **200** |

Saída: o que a NotaBig devolve, **sem filtrar nem reordenar**, mais o campo nosso `aviso` (só quando o token vence em até `FISCAL_AVISO_VENCIMENTO_DIAS` dias). Nomes de campo **iguais aos da NotaBig** (regra de ouro do `09` §1.1; ver divergência DV-03).

```json
{
  "data": {
    "id": 1,
    "nome": "plataforma-exemplo",
    "permissoes": ["nfe:emitir", "nfe:consultar", "nfe:cancelar", "nfe:corrigir", "nfe:inutilizar", "certificados:gerir"],
    "token_vence_em": "2027-03-11T12:00:00+00:00",
    "aviso": "O token da NotaBig vence em 12 dias. Providencie a troca."
  }
}
```

- Campos extras que a NotaBig acrescentar no futuro passam (o schema de saída é "solto", §6.9).
- O **valor do token nunca** aparece (a NotaBig também não o devolve).

### 4.2. Tradução comum dos erros da NotaBig (vale para todas as rotas do módulo)

Formato da plataforma: `{ "erro": { "codigo", "mensagem", "detalhes" } }`. As specs seguintes **acrescentam** linhas para os casos delas; as linhas abaixo valem quando a spec não diz outra coisa.

| Situação | Status | `codigo` | `mensagem` | `detalhes` |
|----------|:------:|----------|------------|------------|
| `NOTABIG_URL_BASE` ou `NOTABIG_TOKEN` vazios (a NotaBig **nem é chamada**) | 503 | `NOTABIG_NAO_CONFIGURADA` | "A integração com a NotaBig não está configurada nesta plataforma. Avise o suporte técnico." | `null` |
| NotaBig `401` (token inválido, vencido ou revogado) | 503 | `NOTABIG_CREDENCIAL_RECUSADA` | "A plataforma não conseguiu se autenticar na NotaBig. Avise o suporte técnico." | `{ "id_da_requisicao": "<uuid>" }` |
| NotaBig `403` (token sem a permissão da rota) | 503 | `NOTABIG_SEM_PERMISSAO` | "O token da plataforma não tem permissão para esta operação na NotaBig. Avise o suporte técnico." | `{ "permissao": "<a permissão que a rota exige>", "id_da_requisicao": "<uuid>" }` |
| NotaBig `404` numa rota que **não procura recurso** (ex.: `/eu`, todo `POST`) | 503 | `NOTABIG_CONFIGURACAO_INVALIDA` | "A plataforma está sem acesso ao ambiente de teste da NotaBig." | `{ "id_da_requisicao": "<uuid>" }` |
| NotaBig `429` | 429 | `NOTABIG_LIMITE_DE_PEDIDOS` | "Muitos pedidos à NotaBig. Tente de novo em N segundos." (N = `Retry-After`; sem o cabeçalho: "Tente de novo em instantes.") | `{ "segundos": N \| null, "id_da_requisicao": "<uuid>" }` |
| Tempo esgotado (`NOTABIG_TIMEOUT_MS`), falha de rede ou NotaBig `5xx` | 503 | `NOTABIG_SEM_RESPOSTA` | "Sem resposta da NotaBig. Tente de novo em instantes." (FIS-02 e FIS-04 trocam o texto nas rotas que gravam) | `{ "id_da_requisicao": "<uuid>" }` |
| Resposta `2xx` que não é JSON ou não tem o formato esperado (Zod de `mapper-resposta.ts` falhou) | 503 | `NOTABIG_RESPOSTA_INESPERADA` | "A NotaBig respondeu num formato inesperado. Avise o suporte técnico." | `{ "id_da_requisicao": "<uuid>" }` |

- **Nunca** culpar a loja por 401, 403 ou 404 de chave: é problema **nosso** (`09` §3.3). Cada um desses gera um `warn` no log (§6.11).
- `NOTABIG_NAO_CONFIGURADA` e `NOTABIG_RESPOSTA_INESPERADA` **não estão no `09`**: são acréscimos desta spec (DV-17 e DV-18), com a recomendação de seguir o padrão do backup (`BACKUP_NAO_CONFIGURADO`).
- `id_da_requisicao` é o `X-Request-Id` enviado à NotaBig (§6.4.2): o suporte acha a chamada nos **dois** logs.

### 4.3. Tabela de status desta rota

| Status | Quando |
|:------:|--------|
| 200 | Token válido |
| 401 | Sem token de admin, token inválido ou vencido (guard da plataforma) |
| 403 | Token de quem não é admin (guard da plataforma) |
| 429 | `NOTABIG_LIMITE_DE_PEDIDOS` |
| 503 | `NOTABIG_NAO_CONFIGURADA`, `NOTABIG_CREDENCIAL_RECUSADA`, `NOTABIG_CONFIGURACAO_INVALIDA`, `NOTABIG_SEM_RESPOSTA`, `NOTABIG_RESPOSTA_INESPERADA` |

No `/eu` o `404` da NotaBig **só pode** significar chave de teste faltando ou errada (a rota não procura nenhum recurso): vira `NOTABIG_CONFIGURACAO_INVALIDA` com certeza (`09` §5.3). O `403` não acontece no `/eu` (a NotaBig não exige permissão); se vier, segue a tabela 4.2.

## 5. Dados e eventos

- **Nenhuma tabela** nesta spec. O `schema.prisma` nasce com `schemas = ["fiscal"]` e **sem model**; a tabela `fiscal.nota` e a primeira migração são da [FIS-04](./SPEC-04-EMISSAO-CONSULTA-FISCAL.md) §5.
- **Tabela de controle das migrações (`_prisma_migrations`)**: o legado já tem a dele em `public._prisma_migrations`. Se o Prisma do `apps/api` usar a mesma `DATABASE_URL` sem cuidado, as duas cadeias de migração dividem a **mesma tabela** e uma enxerga as migrações da outra como "aplicadas e ausentes" (DV-16). **Decisão pendente do usuário (D-7, recomendação):** a URL do Prisma do `apps/api` aponta o "schema padrão" para um schema só dele, `api_migracoes`, onde fica a tabela de controle. Conferir o comportamento com um teste descartável no scratchpad antes de escrever o arquivo (checklist da skill `spec`: comportamento de biblioteca).
- **Eventos:** nenhum publicado nem escutado.

## 6. Especificação técnica

### 6.0. Ordem interna recomendada

1. Configuração (§6.1, §6.2) → 2. Erros (§6.3) → 3. Cliente HTTP e mappers (§6.4 a §6.6) → 4. F0 de ponta a ponta (§6.7 a §6.9) → 5. Base Prisma (§6.10).

Os passos 1 a 4 não dependem da aprovação do Prisma (P-2). Ao fim do passo 4, a FIS-02 e a FIS-03 já têm tudo de que precisam (ver a proposta de divisão no topo).

### 6.1. Configuração (`plataforma/config/configuracao.ts`)

Acréscimos ao `esquemaDaConfiguracao` (o arquivo continua sendo o **único** que lê `process.env`):

```ts
// ── Fiscal (NotaBig) ───────────────────────────────────────────────────────────
// Opcionais: sem URL e token, a API sobe normalmente e as rotas /v2/fiscal respondem
// 503 NOTABIG_NAO_CONFIGURADA (o mesmo jeito do backup sem bucket).
// URL base da NotaBig, COM o /api/v1 no fim. Teste: o endereço de homologação; produção: só de dentro da VPS.
NOTABIG_URL_BASE: z.string().url('NOTABIG_URL_BASE deve ser uma URL').optional()
  .or(z.literal('').transform(() => undefined)),
// Token da PLATAFORMA (formato "<id>|nbk_<aleatório>"). Segredo: nunca vai para log nem resposta.
NOTABIG_TOKEN: z.string().optional().or(z.literal('').transform(() => undefined)),
// Chave do ambiente de teste (cabeçalho X-Chave-Teste). Vazia em produção.
NOTABIG_CHAVE_TESTE: z.string().optional().or(z.literal('').transform(() => undefined)),
// Tempo máximo de espera por chamada, em milissegundos. 30000 é PREMISSA (pergunta N6 à NotaBig em aberto).
NOTABIG_TIMEOUT_MS: z.coerce
  .number({ error: 'NOTABIG_TIMEOUT_MS deve ser um número inteiro positivo' })
  .int('NOTABIG_TIMEOUT_MS deve ser um número inteiro positivo')
  .positive('NOTABIG_TIMEOUT_MS deve ser um número inteiro positivo')
  .default(30000),
// Ambientes que a plataforma aceita: "2" (só homologação, padrão) ou "1,2". Qualquer outro valor derruba o boot.
FISCAL_AMBIENTES_LIBERADOS: z.string().default('2').transform((texto, contexto) => {
  // "1, 2" vira [1, 2]; itens vazios são ignorados.
  const itens = texto.split(',').map(item => item.trim()).filter(Boolean)
  const ambientes = itens.map(Number)
  // Só 1 (produção) e 2 (homologação) existem; lista vazia também é erro (nenhum ambiente liberado).
  if (ambientes.length === 0 || ambientes.some(a => a !== 1 && a !== 2)) {
    contexto.addIssue({ code: 'custom', message: 'FISCAL_AMBIENTES_LIBERADOS deve ser "2" ou "1,2"' })
    return z.NEVER
  }
  return [...new Set(ambientes)] as (1 | 2)[]
}),
// Quantos dias antes do vencimento (do certificado e do token) a resposta ganha o "aviso". Padrão 30 (U7).
FISCAL_AVISO_VENCIMENTO_DIAS: z.coerce
  .number({ error: 'FISCAL_AVISO_VENCIMENTO_DIAS deve ser um número inteiro de 0 ou mais' })
  .int('FISCAL_AVISO_VENCIMENTO_DIAS deve ser um número inteiro de 0 ou mais')
  .min(0, 'FISCAL_AVISO_VENCIMENTO_DIAS deve ser um número inteiro de 0 ou mais')
  .default(30),
// "true" anexa o registro do banco na resposta da emissão e da consulta (modo teste, U5). Padrão false.
FISCAL_ANEXAR_REGISTRO: booleano,
```

Regra extra, depois do `safeParse` (dentro de `lerConfiguracao`): **URL e token andam juntos**. Só um dos dois preenchido derruba o boot com a mensagem `NOTABIG_URL_BASE e NOTABIG_TOKEN devem ser preenchidas juntas` (nunca o valor). Motivo: meio configurado é erro de digitação, não escolha.

`.env.example` ganha o bloco (só nomes, valores vazios ou padrão, sem nenhum segredo):

```bash
# ── Fiscal (NotaBig) — sem URL e token, as rotas /v2/fiscal respondem NOTABIG_NAO_CONFIGURADA ──
# URL base COM /api/v1 no fim (homologação nesta fase).
NOTABIG_URL_BASE=
# Token da plataforma (segredo). Vence em até 90 dias: GET /v2/fiscal/eu mostra quando.
NOTABIG_TOKEN=
# Chave do ambiente de teste (segredo). Vazia em produção.
NOTABIG_CHAVE_TESTE=
# Tempo máximo por chamada, em ms (premissa: 30000).
NOTABIG_TIMEOUT_MS=30000
# Ambientes aceitos: 2 (só homologação) ou 1,2.
FISCAL_AMBIENTES_LIBERADOS=2
# Dias antes do vencimento (certificado e token) para mostrar o aviso.
FISCAL_AVISO_VENCIMENTO_DIAS=30
# true anexa o registro do banco nas respostas de emissão e consulta (só em teste).
FISCAL_ANEXAR_REGISTRO=false
```

### 6.2. Opções do fiscal (`aplicacao/opcoes-do-fiscal.ts`)

Os casos de uso não podem ler a configuração da plataforma (regra de fronteira `aplicacao-sem-infra`). O `fiscal.module.ts` monta este objeto a partir da `Configuracao` e o entrega por um token, como o `OpcoesDoBackup`.

```ts
// O que os casos de uso do fiscal precisam saber da configuração, sem ler process.env.
import { ErroDeNegocio } from '../../../plataforma/erros/erro-de-negocio'

export interface OpcoesDoFiscal {
  notabigConfigurada: boolean          // URL e token preenchidos?
  ambientesLiberados: readonly (1 | 2)[] // FISCAL_AMBIENTES_LIBERADOS
  diasDeAviso: number                  // FISCAL_AVISO_VENCIMENTO_DIAS
  anexarRegistro: boolean              // FISCAL_ANEXAR_REGISTRO
}

// Primeira linha de TODO caso de uso que fala com a NotaBig: sem configuração, para antes
// de gravar qualquer coisa ou de abrir conexão (a FIS-04 depende disso para não deixar
// um registro "enviando" pendurado).
export function exigirNotabigConfigurada(opcoes: OpcoesDoFiscal): void {
  if (!opcoes.notabigConfigurada)
    throw new ErroDeNegocio(
      'NOTABIG_NAO_CONFIGURADA',
      'A integração com a NotaBig não está configurada nesta plataforma. Avise o suporte técnico.',
      'INDISPONIVEL', // a plataforma traduz para 503
    )
}
```

### 6.3. Erros (`dominio/erros.ts`)

O domínio não fala HTTP. Ele descreve **o que aconteceu** com a chamada à NotaBig (`DesfechoDoErro`) e traduz para `ErroDeNegocio` (que a plataforma converte em status). Diferenças em relação ao trecho do `09` §4.4, de propósito: o `ErroDoProvedor` guarda o **status HTTP** (para separar 401 de 403 e 404) e os **segundos** do 429.

```ts
// dominio/erros.ts (parte comum; FIS-02 a FIS-04 acrescentam funções para os códigos delas)
import { ErroDeNegocio } from '../../../plataforma/erros/erro-de-negocio'

// O que aconteceu com a chamada à NotaBig. Esta diferença decide, na FIS-04, se o
// registro fica 'enviando' (a nota PODE existir lá) ou vira 'recusada' (não existe).
export type DesfechoDoErro =
  | 'RECUSADO_ANTES_DA_SEFAZ'  // 422 com camada conta/regras ou campo faltando: nada foi à Sefaz
  | 'RECUSADO_PELA_SEFAZ'      // 422 com camada sefaz: rejeitada ou denegada (a nota vem junto)
  | 'EM_ANDAMENTO'             // 409: a mesma ref está sendo emitida agora
  | 'INCERTO'                  // tempo esgotado, rede, 5xx ou resposta estranha: PODE ter dado certo lá
  | 'CREDENCIAL_RECUSADA'      // 401 ou 403: problema NOSSO (token ou permissão)
  | 'LIMITE_EXCEDIDO'          // 429 (com Retry-After)
  | 'NAO_ENCONTRADO'           // 404: quem chamou decide se é "não existe" ou "chave de teste errada"

// Erro que a infra da NotaBig lança. NUNCA sai do módulo: o caso de uso sempre traduz
// (com traduzirErroDoProvedor) antes de chegar ao controller.
export class ErroDoProvedor extends Error {
  constructor(
    readonly desfecho: DesfechoDoErro,
    mensagem: string,                              // o texto da NotaBig ("message"), sem alterar
    readonly statusHttp: number | null,            // o status que a NotaBig devolveu (null = nem respondeu)
    readonly detalhes: Record<string, unknown> | null = null, // errors, camada, codigo_sefaz, nota...
    readonly idDaRequisicao: string | null = null, // o X-Request-Id enviado, para o suporte
    readonly segundosParaEsperar: number | null = null, // Retry-After do 429
  ) {
    super(mensagem)
    this.name = 'ErroDoProvedor'
  }
}

// O que o caso de uso informa para a tradução: o que um 404 significa NESTA rota,
// qual permissão a rota exige (para o detalhe do 403) e o texto do "sem resposta".
export interface ComoTraduzir {
  quando404: 'CONFIGURACAO_INVALIDA' | ErroDeNegocio // rota sem recurso → configuração; com recurso → o erro dado
  permissao: string                                   // ex.: 'certificados:gerir'
  mensagemSemResposta?: string                        // padrão: "Sem resposta da NotaBig. Tente de novo em instantes."
}

// Traduz os desfechos COMUNS (tabela 4.2 da FIS-01). Os desfechos de recusa
// (RECUSADO_*, EM_ANDAMENTO) são traduzidos pela spec da rota, que conhece o contexto.
export function traduzirErroDoProvedor(erro: ErroDoProvedor, como: ComoTraduzir): ErroDeNegocio {
  const id = { id_da_requisicao: erro.idDaRequisicao }
  switch (erro.desfecho) {
    case 'CREDENCIAL_RECUSADA':
      return erro.statusHttp === 403
        ? new ErroDeNegocio('NOTABIG_SEM_PERMISSAO',
            'O token da plataforma não tem permissão para esta operação na NotaBig. Avise o suporte técnico.',
            'INDISPONIVEL', { permissao: como.permissao, ...id })
        : new ErroDeNegocio('NOTABIG_CREDENCIAL_RECUSADA',
            'A plataforma não conseguiu se autenticar na NotaBig. Avise o suporte técnico.', 'INDISPONIVEL', id)
    case 'NAO_ENCONTRADO':
      return como.quando404 === 'CONFIGURACAO_INVALIDA'
        ? new ErroDeNegocio('NOTABIG_CONFIGURACAO_INVALIDA',
            'A plataforma está sem acesso ao ambiente de teste da NotaBig.', 'INDISPONIVEL', id)
        : como.quando404
    case 'LIMITE_EXCEDIDO': {
      const s = erro.segundosParaEsperar
      return new ErroDeNegocio('NOTABIG_LIMITE_DE_PEDIDOS',
        s === null ? 'Muitos pedidos à NotaBig. Tente de novo em instantes.' : `Muitos pedidos à NotaBig. Tente de novo em ${s} segundos.`,
        'LIMITE_EXCEDIDO', { segundos: s, ...id })
    }
    case 'INCERTO':
      // "Resposta estranha" (2xx fora do formato) tem código próprio; o resto é "sem resposta".
      return erro.statusHttp !== null && erro.statusHttp < 300
        ? new ErroDeNegocio('NOTABIG_RESPOSTA_INESPERADA',
            'A NotaBig respondeu num formato inesperado. Avise o suporte técnico.', 'INDISPONIVEL', id)
        : new ErroDeNegocio('NOTABIG_SEM_RESPOSTA',
            como.mensagemSemResposta ?? 'Sem resposta da NotaBig. Tente de novo em instantes.', 'INDISPONIVEL', id)
    default:
      // Desfecho de recusa chegou aqui: a spec da rota esqueceu de tratar. É bug: vira 500 no filtro.
      throw new Error(`desfecho ${erro.desfecho} sem tradução nesta rota`)
  }
}
```

### 6.4. Cliente HTTP (`infra/notabig/cliente-http.ts`)

Único lugar que monta pedidos HTTP para a NotaBig. Usa o `fetch` que já vem no Node 22 (**sem dependência nova**).

#### 6.4.1. Comportamento

| Item | Regra |
|------|-------|
| URL | `NOTABIG_URL_BASE` + caminho (`/eu`, `/certificados`...). Pedaços variáveis do caminho (CNPJ, `ref`) passam por `encodeURIComponent` |
| `Authorization` | `Bearer <NOTABIG_TOKEN>` |
| `X-Chave-Teste` | Enviado **só** quando `NOTABIG_CHAVE_TESTE` está preenchida |
| `X-Request-Id` | Sempre; recebido já normalizado (§6.4.2) |
| `Accept` | `application/json` |
| `Content-Type` | `application/json` nos `POST` |
| Tempo máximo | `AbortSignal.timeout(NOTABIG_TIMEOUT_MS)`. Esgotou → `ErroDoProvedor('INCERTO', ..., null)` |
| Rede (DNS, conexão recusada) | `ErroDoProvedor('INCERTO', ..., null)` |
| `5xx` | `ErroDoProvedor('INCERTO', ..., status)` |
| `2xx` com corpo que não é JSON | `ErroDoProvedor('INCERTO', ..., status)` → `NOTABIG_RESPOSTA_INESPERADA` |
| `4xx` | **Não** lança: devolve `{ status, corpo, segundosParaEsperar }` para o adaptador chamar o `mapper-erros` |
| `Retry-After` | Lido como inteiro de segundos; ausente ou inválido → `null` |
| Retentativa | **Nenhuma**, em nenhum método (principalmente `POST`, `09` §1.3) |
| Log | Uma linha por chamada (§6.11) |

```ts
// infra/notabig/cliente-http.ts (trecho esperado)
// O "fetch" faz o pedido HTTP. Recebemos por parâmetro para o teste poder trocar, se quiser;
// o padrão é o fetch do próprio Node.
export interface PedidoParaANotabig {
  metodo: 'GET' | 'POST'
  caminho: string                      // já montado e codificado, ex.: '/certificados/11222333000181'
  rotaParaOLog: string                 // o PADRÃO, sem dados: '/certificados/{cnpj}'
  corpo?: unknown                      // vira JSON; NUNCA vai para o log
  idDaRequisicao: string               // UUID (ver id-da-requisicao.ts)
  quem: string | null                  // id do admin que chamou, para a trilha no log
  extrasDoLog?: Record<string, unknown> // ex.: { cnpj } (mascarado aqui dentro) ou { valido_ate }
}

export interface RespostaDaNotabig {
  status: number                       // 2xx ou 4xx (5xx e falhas viram ErroDoProvedor)
  corpo: unknown                       // JSON já lido
  segundosParaEsperar: number | null   // Retry-After
}
```

#### 6.4.2. Id da requisição (`http/id-da-requisicao.ts`)

O middleware da plataforma reaproveita o `X-Request-Id` que chegar (`plataforma/logs/registro-de-requisicao.middleware.ts`). O nginx manda `$request_id`, que tem **32 caracteres hexadecimais sem hífen** (`infra/nginx/proxy-comum.conf`), e uma chamada direta pode mandar qualquer texto. A NotaBig recomenda **UUID** e a FIS-04 guarda o id numa coluna `uuid`. Regra (DV-10):

```ts
// Converte o id da requisição da plataforma num UUID para mandar à NotaBig.
// - Já é UUID (com hífens): usa igual → o mesmo id nos dois logs.
// - 32 caracteres hexadecimais (o $request_id do nginx): só põe os hífens (8-4-4-4-12) → continua o mesmo id.
// - Qualquer outra coisa: gera um UUID novo; o log da chamada registra os dois (requisicaoId e idNaNotabig).
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const HEX32 = /^[0-9a-f]{32}$/i

export function idParaANotabig(idDaPlataforma: string | undefined, gerar: () => string = randomUUID): string {
  if (idDaPlataforma && UUID.test(idDaPlataforma)) return idDaPlataforma.toLowerCase()
  if (idDaPlataforma && HEX32.test(idDaPlataforma)) {
    const h = idDaPlataforma.toLowerCase()
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
  }
  return gerar()
}
```

### 6.5. `mapper-erros.ts` (parte comum)

Único lugar que lê `message`, `errors`, `camada`, `codigo_sefaz`, `motivo` e `numeros_usados` da NotaBig (`09` §4.4). Nesta spec ele classifica **pelo status HTTP**:

| Status da NotaBig | Desfecho | Mensagem do `ErroDoProvedor` |
|:-----------------:|----------|------------------------------|
| 401, 403 | `CREDENCIAL_RECUSADA` | `message` do corpo, ou "sem mensagem" |
| 404 | `NAO_ENCONTRADO` | idem |
| 409 | `EM_ANDAMENTO` | idem |
| 429 | `LIMITE_EXCEDIDO` (com `segundosParaEsperar`) | idem |
| 422 | Classificação da FIS-03 (camada `conta`/`regras`) e da FIS-04 (camada `sefaz`, textos). **Nesta spec:** `RECUSADO_ANTES_DA_SEFAZ` | idem |
| Outro `4xx` (400, 405, 413...) | `INCERTO` | idem |

- O corpo de erro da NotaBig é **sempre** `{"message": "..."}` (mais `errors`, `camada`... no 422). Corpo que não for objeto → mensagem "sem mensagem", `detalhes: null`.
- `detalhes` do `ErroDoProvedor` = o corpo da NotaBig **sem** nenhum campo que repita o pedido (a NotaBig não repete; se repetir no futuro, este mapper corta: só copia as chaves `message`, `errors`, `camada`, `divergencias`, `problemas`, `totais`, `codigo_sefaz`, `motivo`, `numeros_usados`, `situacao` e `nota`).

### 6.6. `mapper-resposta.ts` (formato do `/eu`)

Confere com Zod o corpo `2xx` e devolve o tipo da porta. Objeto "solto" (`z.looseObject`, campos extras passam, `09` §1.3 "Versão"). Formato fora do esperado → `ErroDoProvedor('INCERTO', 'resposta fora do formato', status)`. A mensagem do Zod **não** vai para o log com os valores recebidos (só os caminhos dos campos que falharam).

```ts
// O formato mínimo que esperamos do GET /eu. "looseObject" deixa passar campos novos que a NotaBig criar.
const respostaDoEu = z.looseObject({
  id: z.number().int(),
  nome: z.string(),
  permissoes: z.array(z.string()),   // TODAS, na ordem da NotaBig: não filtramos nem ordenamos
  token_vence_em: z.iso.datetime({ offset: true }), // data e hora ISO 8601 com fuso
})
```

### 6.7. Portas (`aplicacao/portas/consulta-do-token.ts` e `relogio.ts`)

```ts
// O que toda chamada à NotaBig leva: o id que liga os dois logs e quem pediu (para a trilha).
export interface Contexto {
  idDaRequisicao: string // UUID, já normalizado
  quem: string | null    // id do admin (do token do painel); null em teste
}

// "Quem é este token?" (GET /eu). Nomes iguais aos da NotaBig, de propósito (09 §1.1).
export type IdentidadeDoToken = {
  id: number
  nome: string
  permissoes: string[]     // TODAS as permissões, como a NotaBig devolveu
  token_vence_em: string   // ISO 8601
  [campoNovo: string]: unknown // campos que a NotaBig acrescentar passam adiante
}

export interface ConsultaDoToken {
  // Lança ErroDoProvedor quando a NotaBig não responde 2xx.
  buscar(contexto: Contexto): Promise<IdentidadeDoToken>
}
```

`relogio.ts` é cópia da porta do backup (`agora(): Date`). Cada módulo tem a sua (não se importa porta de outro módulo).

### 6.8. Caso de uso `consultar-token.ts`

```ts
export class ConsultarToken {
  constructor(
    private readonly consulta: ConsultaDoToken,
    private readonly relogio: Relogio,
    private readonly opcoes: OpcoesDoFiscal,
  ) {}

  async executar(contexto: Contexto): Promise<IdentidadeDoToken & { aviso?: string }> {
    exigirNotabigConfigurada(this.opcoes) // sem URL/token: 503 antes de qualquer chamada
    let identidade: IdentidadeDoToken
    try {
      identidade = await this.consulta.buscar(contexto)
    } catch (erro) {
      // /eu não procura recurso: 404 só pode ser chave de teste errada (09 §5.3).
      if (erro instanceof ErroDoProvedor)
        throw traduzirErroDoProvedor(erro, { quando404: 'CONFIGURACAO_INVALIDA', permissao: '(nenhuma)' })
      throw erro
    }
    // Dias inteiros até o vencimento, arredondando para baixo (30 dias e 23 horas = 30).
    const dias = Math.floor((Date.parse(identidade.token_vence_em) - this.relogio.agora().getTime()) / 86_400_000)
    const aviso = avisoDoToken(dias, this.opcoes.diasDeAviso) // undefined quando não há aviso
    return aviso ? { ...identidade, aviso } : identidade
  }
}
```

Textos do `aviso` do token (função pura `avisoDoToken` em `dominio/aviso-de-vencimento.ts`, arquivo que a FIS-02 completa com o aviso do certificado):

| Dias até vencer | `aviso` |
|-----------------|---------|
| maior que o limite | ausente |
| de 2 até o limite | "O token da NotaBig vence em N dias. Providencie a troca." |
| 1 | "O token da NotaBig vence em 1 dia. Providencie a troca." |
| 0 | "O token da NotaBig vence hoje. Providencie a troca." |
| negativo | "O token da NotaBig venceu. Gere um token novo." (na prática a NotaBig já responderia 401) |

### 6.9. HTTP (`http/eu.controller.ts` e `esquemas.ts`)

```ts
@ApiTags('fiscal (painel)')
@Controller('v2/fiscal/eu')
export class EuController {
  constructor(private readonly consultarToken: ConsultarToken) {}

  @Get()
  @RotaDoAdmin()                                   // só o admin; o guard global nega o resto
  @RespostaV2(respostaDoEu, 'IdentidadeDoTokenDaNotabig')
  eu(@Req() req: Request) {
    // O id que vai à NotaBig (UUID) e quem pediu (para a trilha no log).
    return this.consultarToken.executar({ idDaRequisicao: idParaANotabig(req.requisicaoId), quem: req.admin?.userId ?? null })
  }
}
```

Schema de saída: o mesmo `looseObject` da §6.6, mais `aviso: z.string().optional()`.

### 6.10. Base Prisma do `apps/api` (E6)

#### 6.10.1. Coordenação com a backup SPEC-09 (P-3)

| Peça | Quem cria | Quem reaproveita |
|------|-----------|------------------|
| Dependências `prisma`, `@prisma/client`, `@prisma/adapter-pg` 7.8.0 | A **primeira** das duas specs a ser implementada (o mais provável é esta, porque a BKP-09 espera a fase 2) | A outra não reinstala |
| `apps/api/prisma.config.ts`, `src/plataforma/banco/prisma.ts`, scripts, CI, `deploy.sh`, banco descartável, regra do dependency-cruiser | Idem | Idem |
| `schema.prisma` | Idem, com o próprio schema em `schemas` | A outra **acrescenta** o schema dela na lista (`["fiscal"]` → `["backup", "fiscal"]`) e o model dela |
| Migrações | Cada spec gera as **suas** (a FIS-04 cria `fiscal`; a BKP-09 cria `backup`) | — |

Os nomes e caminhos seguem o que a BKP-09 §6.1 já escreveu (gerador `prisma-client`, saída `src/plataforma/banco/gerado`, `moduleFormat = "cjs"`, `adapter-pg`), para as duas specs descreverem **a mesma** base. A nota de revisão a aplicar na BKP-09 está na §8.

#### 6.10.2. `prisma.config.ts` e `schema.prisma`

```ts
// apps/api/prisma.config.ts
// Configuração do Prisma do SISTEMA NOVO. Diferente da raiz (legado), que lê apps/server/.env
// e prefere DIRECT_URL: aqui só DATABASE_URL, para não cair na armadilha do DIRECT_URL (skill migration §0).
import { defineConfig } from 'prisma/config'

// Lê o apps/api/.env quando existir. Variável já exportada no terminal VENCE o arquivo,
// o mesmo comportamento do "node --env-file-if-exists" que o apps/api usa (conferir na implementação).
try { process.loadEnvFile('.env') } catch { /* sem .env: usa só o ambiente */ }

export default defineConfig({
  schema: './prisma/schema.prisma',
  datasource: {
    // D-7 (pendente): "schema=api_migracoes" guarda a tabela _prisma_migrations fora do public,
    // longe da tabela do legado. Conferir com teste descartável antes de escrever.
    url: comSchemaDeMigracoes(process.env.DATABASE_URL!),
    ...(process.env.SHADOW_DATABASE_URL ? { shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL } : {}),
  },
})
```

```prisma
// apps/api/prisma/schema.prisma
// Só os schemas NOVOS, um por módulo. Nunca um model do "public" (regra backend-architecture §4.5).
generator client {
  provider     = "prisma-client"                // gerador novo do Prisma 7
  output       = "../src/plataforma/banco/gerado" // fora do node_modules: não colide com o client do legado
  moduleFormat = "cjs"                           // o apps/api compila para CommonJS
}

datasource db {
  provider = "postgresql"
  schemas  = ["fiscal"]   // a backup SPEC-09 acrescenta "backup" aqui
}

// Sem model nesta spec: a tabela "nota" nasce na FIS-04.
```

#### 6.10.3. Cliente na plataforma (`src/plataforma/banco/prisma.ts`)

- Classe `ClienteDoPrisma` (ou provider `PRISMA`) que cria o `PrismaClient` gerado com `new PrismaPg({ connectionString, max: 5 })` e desconecta no `onModuleDestroy`.
- **Pool próprio, pequeno (`max: 5`)**: o `BancoDeDados` já tem um pool de 10 conexões e o banco é dividido com o legado. Compartilhar o pool do `BancoDeDados` exigiria expor o pool (hoje ele "não sai daqui") e fica para depois (decisão D-8).
- **Limite conhecido:** a `UnidadeDeTrabalho` (transação do `pg`) e o Prisma **não** dividem transação. Nesta série nenhum caso de uso precisa gravar nas duas coisas juntas (a FIS-04 faz uma gravação atômica por vez). Quando a cota entrar (ponte do ERP), isso precisa de decisão (registrado no [ROTEIRO](./ROTEIRO-IMPLEMENTACAO.md) §2).

#### 6.10.4. Scripts, CI, deploy e testes

| Onde | Mudança |
|------|---------|
| `apps/api/package.json` | `"prisma:gerar": "prisma generate"`, `"prisma:migrar": "prisma migrate deploy"`; `build` e `typecheck` rodam `prisma:gerar` antes do `tsc` (o client gerado é ignorado pelo git) |
| `.github/workflows/api.yml` | Depois do `npx prisma generate` da raiz: `npm run prisma:gerar --workspace=apps/api` |
| `infra/deploy.sh` | No passo 6, depois de `npm run db:migrar`: `npm run prisma:migrar --workspace=apps/api`. O script para no primeiro erro (já é assim) |
| `apps/api/testes/apoio/banco-descartavel.ts` | Depois do `prisma db push` do legado no banco descartável: `prisma migrate deploy` do `apps/api` **no mesmo banco descartável** (com `DATABASE_URL` e `SHADOW_DATABASE_URL` exportadas para ele) |
| `CLAUDE.md` | Seção de comandos: `npm run prisma:gerar --workspace=apps/api` e `npm run prisma:migrar --workspace=apps/api`; armadilha: a config do `apps/api` usa só `DATABASE_URL` |

#### 6.10.5. Regra de fronteira nova

```js
// Prisma só na infra: casos de uso e domínio nunca veem o banco (regra backend-architecture §3).
{
  name: 'prisma-so-na-infra',
  comment: 'Só plataforma/banco e infra/ dos módulos importam o Prisma.',
  severity: 'error',
  from: { path: '^src/', pathNot: ['^src/plataforma/banco/', '^src/modulos/[^/]+/infra/'] },
  to: { path: ['^src/plataforma/banco/gerado/', '^src/plataforma/banco/prisma\\.ts$', '@prisma/'] },
},
```

### 6.11. Logs e segredos

- **Uma linha por chamada à NotaBig**, escrita pelo `cliente-http.ts`: `{ tipo: 'notabig', metodo, rota (padrão, ex.: '/certificados/{cnpj}'), status, desfecho, duracaoMs, requisicaoId, idNaNotabig, quem, ...extras }`.
- **Nunca no log:** o token, a chave de teste, o cabeçalho `Authorization`, o corpo do pedido (certificado, senha, dados da nota e do destinatário), o XML, a URL completa com `cnpj`/`ref` (só o padrão da rota).
- **CNPJ só mascarado** (`11**********81`): a regra [`backend-architecture`](../../rules/backend-architecture.md) §6 proíbe CNPJ inteiro no log. O `09` §3.2 passo 4 pede "CNPJ" no log: divergência DV-07, resolvida pela máscara.
- **Nível:** `info` para 2xx; `warn` para 401, 403, 404 de chave e 429 (problema nosso ou limite); `error` para `INCERTO`.
- O `09` §3.4 pede "redigir `certificado`, `senha` e `Authorization` nos logs (pino)". O logger da plataforma já apaga `authorization` e `cookie` e o middleware **não** registra corpo. **Decisão D-6:** não mexer em `plataforma/logs/logger.ts` nesta série; a garantia é o teste que varre o log capturado (critério 10). Mexer na plataforma seria alteração fora do módulo (DV-09).

## 7. Decisões desta spec

| # | Decisão | Motivo | Alternativa descartada |
|---|---------|--------|------------------------|
| D-1 | Variáveis da NotaBig **opcionais**; sem URL e token, 503 `NOTABIG_NAO_CONFIGURADA` | O `api-nova` roda em produção sem o fiscal ligado; obrigatória derrubaria o deploy. Mesmo padrão do backup | Obrigatória no boot (regra §6 vale para segredo de algo **em uso**) |
| D-2 | URL e token **juntos** ou nenhum | Meio configurado é erro, não escolha | Aceitar e falhar na primeira chamada |
| D-3 | `NOTABIG_TIMEOUT_MS` = **30000** (premissa) | N6 em aberto e sem recomendação no `10` §5. 30 s cobre a Sefaz lenta; a NotaBig devolve 202 quando a Sefaz demora. **Decisão pendente do usuário** | 10 s (pode cortar emissão que daria 200) |
| D-4 | `fetch` do Node, sem biblioteca HTTP | Sem dependência nova | `axios`/`undici` direto |
| D-5 | Id da requisição normalizado para UUID (§6.4.2) | `$request_id` do nginx não tem hífen; a FIS-04 grava em coluna `uuid` | Gravar texto livre (perde a recomendação da NotaBig) |
| D-6 | Não alterar o logger da plataforma; o módulo nunca registra corpo; teste varre o log | Evita mudança fora do módulo | Acrescentar caminhos ao `redact` do pino (pede aprovação) |
| D-7 | Tabela `_prisma_migrations` do `apps/api` no schema `api_migracoes` | Não dividir a tabela de controle com o legado. **Decisão pendente do usuário**; conferir com teste descartável | Mesma tabela do `public` (mistura as duas cadeias) |
| D-8 | Pool do Prisma próprio, `max: 5` | Banco dividido com o legado; expor o pool do `BancoDeDados` mexe na plataforma | Reaproveitar o pool (fica para depois) |
| D-9 | Códigos e textos da tabela 4.2, inclusive os dois acréscimos (`NOTABIG_NAO_CONFIGURADA`, `NOTABIG_RESPOSTA_INESPERADA`) | O `09` não cobre configuração ausente nem resposta fora do formato | Deixar virar `ERRO_INTERNO` 500 |
| D-10 | Status 422 da NotaBig sem classificação nesta spec vira `RECUSADO_ANTES_DA_SEFAZ` | A FIS-03 e a FIS-04 refinam; o `/eu` não recebe 422 | — |

## 8. Ajustes em outras specs

- **Backup [SPEC-09](../backup/SPEC-09-SCHEMA-PROPRIO-BACKUP.md)** — nota de revisão a aplicar **quando esta spec for concluída** (não aplicada agora): "A base Prisma do `apps/api` foi criada pela fiscal FIS-01 (dependências, `prisma.config.ts`, `plataforma/banco/prisma.ts`, scripts, CI, `deploy.sh`, banco descartável). Esta spec só acrescenta `"backup"` em `schemas`, o model `Backup`, as migrações dela e o repositório Prisma. A tabela de controle das migrações fica em `<schema decidido na D-7>`." Se a BKP-09 vier primeiro, a nota é invertida e aplicada nesta spec.
- **Plataforma PLAT-02** — a nota que a BKP-09 §8 previa ("o Prisma entra pela backup SPEC-09") passa a ser "o Prisma entra pela fiscal FIS-01 ou pela backup SPEC-09, a que for implementada primeiro".
- **Regra [`api-contract`](../../rules/api-contract.md)** — se o usuário aprovar a regra de ouro do `09` (DV-03), acrescentar nota de revisão em §4 ("rotas `/v2/fiscal/*` repassam os nomes da NotaBig dentro de `data`").

## 9. Critérios de aceite

**Configuração e erros**

- [ ] 1. Sem nenhuma variável `NOTABIG_*`, a API sobe e `GET /v2/fiscal/eu` responde **503 `NOTABIG_NAO_CONFIGURADA`** sem chamar a NotaBig.
- [ ] 2. Só `NOTABIG_URL_BASE` (ou só `NOTABIG_TOKEN`) preenchida: `lerConfiguracao` falha e a mensagem cita os **nomes** das duas variáveis, nunca o valor.
- [ ] 3. `FISCAL_AMBIENTES_LIBERADOS` aceita `2` e `1,2`; `3`, `0`, `abc` e texto vazio derrubam o boot. `NOTABIG_TIMEOUT_MS` e `FISCAL_AVISO_VENCIMENTO_DIAS` inválidos também.
- [ ] 4. Os padrões são: timeout 30000, ambientes `[2]`, aviso 30 dias, anexar registro `false`.

**Cliente HTTP (contra o servidor HTTP falso, §10.4)**

- [ ] 5. Todo pedido leva `Authorization: Bearer <token>`, `X-Request-Id` (UUID), `Accept: application/json`; `X-Chave-Teste` só quando configurada; `Content-Type` só no `POST`.
- [ ] 6. Tempo esgotado gera `NOTABIG_SEM_RESPOSTA` (503) e **uma única** chamada ao servidor falso (sem retentativa). Idem para 500 e conexão recusada.
- [ ] 7. 429 com `Retry-After: 17` gera 429 `NOTABIG_LIMITE_DE_PEDIDOS` com `detalhes.segundos = 17`; sem o cabeçalho, `segundos = null`.
- [ ] 8. 200 com corpo que não é JSON, ou JSON sem `permissoes`, gera 503 `NOTABIG_RESPOSTA_INESPERADA`.

**F0 (`/eu`) — reaproveita e refina os critérios do `09` §5.3**

- [ ] 9. Com a porta em memória, a resposta traz **todas** as permissões, inclusive as que esta série não usa, **na ordem recebida**, e campos extras da NotaBig passam.
- [ ] 10. Nenhum valor de token nem de chave de teste aparece na resposta nem no log capturado (teste que varre o texto inteiro do log).
- [ ] 11. `token_vence_em` dentro do limite: `aviso` presente com o texto da §6.8; fora: ausente. Bordas: limite exato (30) com aviso; 31 sem.
- [ ] 12. Contra o servidor falso: `401` → 503 `NOTABIG_CREDENCIAL_RECUSADA`; `404` → 503 `NOTABIG_CONFIGURACAO_INVALIDA`; `429` → 429; tempo esgotado → 503 `NOTABIG_SEM_RESPOSTA`.
- [ ] 13. O `X-Request-Id` recebido pela NotaBig falsa é o mesmo `idNaNotabig` da linha de log da chamada; com `X-Request-Id` de 32 hexadecimais na entrada, é o mesmo id com hífens.
- [ ] 14. Sem token de admin: 401; com token de não admin: 403 (guard da plataforma).

**Base Prisma**

- [ ] 15. `npx prisma validate` e `npm run prisma:gerar --workspace=apps/api` passam; o client sai em `src/plataforma/banco/gerado/`, que o git ignora.
- [ ] 16. No banco descartável dos testes de integração, o client conecta (`SELECT 1`) e `prisma migrate deploy` do `apps/api` roda sem erro **depois** do schema do legado, sem criar nem alterar nada no `public` (conferido por consulta ao `information_schema`).
- [ ] 17. A tabela `_prisma_migrations` do `apps/api` fica onde a D-7 decidir (recomendação: `api_migracoes`) e a do legado continua intacta.
- [ ] 18. `npm run fronteiras --workspace=apps/api` passa, e um arquivo de teste em `aplicacao/` importando `plataforma/banco/prisma.ts` é recusado pela regra `prisma-so-na-infra` (conferido uma vez, sem commitar o arquivo).
- [ ] 19. CI (`api.yml`) verde com o passo novo; `infra/deploy.sh` lido e conferido (sem rodar: deploy é do usuário).

**Gerais**

- [ ] 20. `npm run typecheck`, `npm run fronteiras`, `npm run openapi:conferir` e `npm test` do `apps/api` verdes; `openapi.json` tem `GET /v2/fiscal/eu`.

## 10. Casos de teste

Sem banco e sem rede, exceto a §10.8 (integração). O "servidor HTTP falso" é um `node:http` em `127.0.0.1`, porta aleatória, dentro do próprio teste (como o `servidor-s3-falso.ts` do backup): não sai da máquina.

### 10.1. `plataforma/config/testes/configuracao.test.ts` (acréscimos)

1. Sem variáveis fiscais: sobe com os padrões do critério 4.
2. URL sem token → erro com os dois nomes; token sem URL → idem.
3. URL inválida (`abc`) → erro com o nome.
4. `FISCAL_AMBIENTES_LIBERADOS`: `2` → `[2]`; `1,2` → `[1, 2]`; ` 2 , 2 ` → `[2]`; `3`, `0`, `abc`, `,` → erro.
5. `NOTABIG_TIMEOUT_MS`: `0`, `-1`, `1.5`, `abc` → erro.
6. A mensagem de erro **nunca** contém o valor de `NOTABIG_TOKEN` (teste com um token de mentira e procura no texto).

### 10.2. `modulos/fiscal/testes/erros.test.ts` (domínio)

1. Cada linha da tabela 4.2 a partir de um `ErroDoProvedor` montado à mão (401, 403 com permissão, 404 com `CONFIGURACAO_INVALIDA`, 404 com erro dado, 429 com e sem segundos, `INCERTO` com status nulo, com 503 e com 200).
2. `RECUSADO_ANTES_DA_SEFAZ` sem tradução → lança (bug).
3. `aviso-de-vencimento.test.ts`: `avisoDoToken` com limite 30: 31 → sem aviso; 30, 2, 1, 0, -1 → textos da tabela §6.8.

### 10.3. `modulos/fiscal/testes/id-da-requisicao.test.ts`

1. UUID com hífens → o mesmo, em minúsculas.
2. 32 hexadecimais → com hífens 8-4-4-4-12.
3. `undefined`, texto vazio, `abc`, 31 hexadecimais → gera (função `gerar` falsa devolvendo um UUID fixo).

### 10.4. `modulos/fiscal/testes/cliente-http.test.ts` (servidor HTTP falso)

1. Cabeçalhos do critério 5, num `GET` e num `POST`.
2. Sem chave de teste configurada: o cabeçalho `X-Chave-Teste` não vai.
3. Tempo esgotado (servidor falso que não responde; `NOTABIG_TIMEOUT_MS` = 50) → `ErroDoProvedor('INCERTO', status null)` e **uma** chamada recebida.
4. 500 e 503 → `INCERTO` com o status; conexão recusada (porta fechada) → `INCERTO` com status nulo.
5. 200 com corpo `ok` (não JSON) → `INCERTO` com status 200.
6. 401, 403, 404, 409, 422 e 429 → devolvidos (não lançados) com o corpo; 429 com `segundosParaEsperar`.
7. Caminho com CNPJ e `ref` especiais (`a/b ç`) chega codificado.
8. Log capturado: uma linha por chamada, com `rota` no padrão, CNPJ mascarado (`11**********81`), sem token, sem chave, sem corpo.

### 10.5. `modulos/fiscal/testes/mapper-erros.test.ts` (parte comum)

1. Status → desfecho conforme a tabela §6.5 (401, 403, 404, 409, 422, 429, 400, 413).
2. Corpo sem `message`, corpo texto e corpo `null` → "sem mensagem", `detalhes: null`.
3. Corpo com chave fora da lista (ex.: `pedido`) → cortada dos `detalhes`.

### 10.6. `modulos/fiscal/testes/mapper-resposta.test.ts` (parte do `/eu`)

1. Corpo completo → tipo da porta, com campo extra preservado.
2. Sem `permissoes`, `permissoes` não lista, `token_vence_em` sem fuso → `INCERTO` (resposta inesperada).

### 10.7. `modulos/fiscal/testes/consultar-token.test.ts` e rota

1. Porta em memória com 6 permissões fora de ordem alfabética → devolve as 6, na mesma ordem.
2. Relógio parado: vence em 12 dias → aviso "vence em 12 dias"; 31 → sem aviso.
3. `OpcoesDoFiscal.notabigConfigurada = false` → `NOTABIG_NAO_CONFIGURADA` e a porta **não** é chamada.
4. Porta lança `ErroDoProvedor` 404 → `NOTABIG_CONFIGURACAO_INVALIDA`; 401 → `NOTABIG_CREDENCIAL_RECUSADA`.
5. `token-notabig.test.ts` contra o servidor falso: 200, 401, 404, 429, tempo esgotado (critério 12) e o critério 13.
6. Teste de rota (`rotas-v2.test.ts` do fiscal, padrão do backup): sem token 401, não admin 403, admin 200 com `{ data }`.

### 10.8. `plataforma/banco/testes/prisma.integracao.test.ts` (PostgreSQL descartável)

1. O client conecta e responde `SELECT 1`.
2. Depois do `banco-descartavel.ts`, nenhuma tabela nova no `public` além das do legado; `_prisma_migrations` do `apps/api` no schema da D-7.
3. `prisma migrate status` do `apps/api` diz "em dia".
