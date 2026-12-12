# Fiscal 04 — Emissão (`POST /v2/fiscal/nfe`), consulta (`GET /v2/fiscal/nfe/{ref}?cnpj=`) e tabela `fiscal.nota`

| Campo        | Valor |
|--------------|-------|
| Status       | Backlog |
| Lugar        | Sistema novo (`apps/api/prisma/`, `apps/api/src/modulos/fiscal/`) |
| Fase         | 3 · Fiscal, construção antecipada (pré-requisito P-1 da [FIS-01](./SPEC-01-BASE-FISCAL.md) §2.1) |
| Dependências | [FIS-01](./SPEC-01-BASE-FISCAL.md) **com a base Prisma**; [FIS-03](./SPEC-03-CONFERENCIA-FISCAL.md) (formato do pedido, modelo, ambiente, `ref`, porta `EmissorFiscal`). Para o teste real: certificado ativo do CNPJ de teste no cofre (já está, segundo o `10` N10) |
| Bloqueia     | — (próximos planos: cancelamento, carta, inutilização, arquivos, NFC-e, ponte `legado-erp`, tarefa `conferir-pendentes`) |
| Referência   | Plano [`09`](../../../docs/fiscal-v2/09-plano-primeira-entrega-notabig.md) §1.2, §1.4 (E1, E2, E4), §4 inteira e §5.2 (F4); [`08`](../../../docs/fiscal-v2/08-emissao-nfe.md) §3 (E2); [`10`](../../../docs/fiscal-v2/10-pendencias-e-divergencias-notabig.md) §3 (numeração), §4 (N1, N5, N6, N7) e §5 (U2, U5); skill [`migration`](../../skills/migration/SKILL.md) |

## 1. Objetivo

Emitir a NF-e (modelo 55) pela NotaBig e consultá-la, guardando **o nosso registro** da nota (situação e identificadores) no schema `fiscal`. O coração é a decisão E2, **"registrar antes, confirmar depois"**: gravamos `enviando` **antes** de chamar a NotaBig; se a resposta se perder, o registro mostra que a nota pode existir lá e o reenvio com a **mesma `ref`** é seguro (a NotaBig é idempotente por `ref`).

## 2. Escopo

**Dentro do escopo**

- `POST /v2/fiscal/nfe` (F3) e `GET /v2/fiscal/nfe/{ref}?cnpj=` (F4), só admin.
- Tabela `fiscal.nota` (model Prisma + **primeira migração** do `apps/api`), porta `RegistroDeNotas`, repositório Prisma e versão em memória.
- `dominio/nota.ts`: as situações e as **transições permitidas**.
- Casos de uso `emitir-nota.ts`, `consultar-nota.ts` e `confirmar-nota.ts` (aplica o resultado da NotaBig ao registro).
- `EmissorFiscal.emitir` e `EmissorFiscal.consultar`; classificação do 422 da Sefaz e dos 422 "sem camada".
- `registro` anexado à resposta quando `FISCAL_ANEXAR_REGISTRO=true` (U5).

**Fora do escopo**

| Item | Onde |
|------|------|
| Alocar `numero` e `serie` | Quem chama informa os dois (`09` §4.6). Quem aloca é a decisão U2 (`10` §3), antes de ligar o ERP |
| Tarefa `conferir-pendentes` (resolver `enviando` e `processando` antigos) | `09` §6; nesta fase quem fecha `processando` é a consulta (F4) |
| Cota, franquia, `emissao_log`, licença, idempotência por `X-Idempotency-Key`, duplicidade por hash | Ponte `legado-erp` (`09` §6) |
| Cancelamento, carta de correção, inutilização, XML e DANFE | `09` §6 |
| NFC-e e produção (`ambiente: 1`) | `09` §6; produção nunca sem confirmação do usuário |
| Guardar a nota inteira ou dados do destinatário | Nunca: o registro guarda **só situação e identificadores** (`09` §4.5) |

## 3. Arquivos afetados

| Arquivo | Ação | O quê |
|---------|------|-------|
| `apps/api/prisma/schema.prisma` | alterar | Enum `SituacaoDaNota` e model `Nota` em `@@schema("fiscal")` (§5.1) |
| `apps/api/prisma/migrations/<carimbo>_fiscal_nota/migration.sql` | criar | Cria o schema `fiscal`, o enum, a tabela e os índices (§5.2) |
| `modulos/fiscal/dominio/nota.ts` | criar | Situações e transições (§6.1) |
| `modulos/fiscal/dominio/erros.ts` | alterar | Códigos da §4.3 |
| `modulos/fiscal/aplicacao/portas/registro-de-notas.ts` | criar | §6.2 |
| `modulos/fiscal/aplicacao/portas/emissor-fiscal.ts` | alterar | `NotaDoProvedor`, `emitir`, `consultar` (§6.3) |
| `modulos/fiscal/aplicacao/portas/diario.ts` | criar | Porta `Diario` (`aviso` e `erro`) para os casos de uso registrarem no log sem importar o pino (§6.10). **Arquivo novo em relação ao `09` §2** (o `10` §2 adiou o "diário"; ver D-11) |
| `modulos/fiscal/infra/diario-pino.ts` | criar | Implementa o `Diario` com o logger da plataforma (mesmo padrão do backup) |
| `modulos/fiscal/aplicacao/emitir-nota.ts` | criar | §6.4 |
| `modulos/fiscal/aplicacao/confirmar-nota.ts` | criar | §6.5 |
| `modulos/fiscal/aplicacao/consultar-nota.ts` | criar | §6.6 |
| `modulos/fiscal/infra/notabig/emissor-notabig.ts` | alterar | `emitir` e `consultar` (§6.7) |
| `modulos/fiscal/infra/notabig/mapper-erros.ts` | alterar | 422 `sefaz` e 422 "sem camada" por texto (§6.7) |
| `modulos/fiscal/infra/notabig/mapper-resposta.ts` | alterar | Formato da `Nota` |
| `modulos/fiscal/infra/prisma/registro-de-notas-prisma.ts` | criar | Implementa `RegistroDeNotas` (§6.8) |
| `modulos/fiscal/http/nfe.controller.ts` | alterar | `POST` e `GET` (§6.9) |
| `modulos/fiscal/http/esquemas.ts` | alterar | `ref` obrigatória na emissão; parâmetros e saídas |
| `modulos/fiscal/fiscal.module.ts` | alterar | Registro, casos de uso |
| `modulos/fiscal/testes/nota.test.ts`, `emitir-nota.test.ts`, `confirmar-nota.test.ts`, `consultar-nota.test.ts`, `em-memoria/registro-de-notas-em-memoria.ts` | criar | §10 |
| `modulos/fiscal/testes/registro-de-notas-prisma.integracao.test.ts` | criar | Integração (§10.6). O `09` §2 chama de `registro-de-notas-prisma.test.ts`, mas sem o `.integracao` o Vitest roda no projeto **sem banco** e falha (DV-12) |
| `modulos/fiscal/testes/emissor-notabig.test.ts`, `mapper-erros.test.ts`, `mapper-resposta.test.ts`, `em-memoria/emissor-em-memoria.ts`, `rotas-v2.test.ts` | alterar | §10 |
| `apps/api/openapi.json` | alterar | Regerado no mesmo commit |

## 4. Contrato da API

### 4.1. `POST /v2/fiscal/nfe` (emitir)

| Item | Valor |
|------|-------|
| Quem chama | Painel administrativo (ou teste) · `@RotaDoAdmin()` (U1) |
| NotaBig | `POST /nfe` (`nfe:emitir`). Limites: 60 pedidos/min em teste; em produção, 30/min por CNPJ neste método |
| Corpo | O `PedidoDeNota` da [FIS-03 §6.5](./SPEC-03-CONFERENCIA-FISCAL.md#65-formato-do-pedido-httpesquemasts), **repassado**, com a `ref` **obrigatória** (1 a 60 caracteres) |
| Sucesso | **200** (autorizada; nova ou `ja_existia: true`) ou **202** (`processando`), repassando o status da NotaBig (DV-05) |

Validações locais **antes** de qualquer gravação ou chamada (`09` §4.2):

| Regra | Se falhar | `codigo` |
|-------|-----------|----------|
| Formato do pedido (FIS-03 §6.5) e `ref` presente | 422 com **todos** os campos | `ENTRADA_INVALIDA` |
| `modelo` = 55 | 422 | `MODELO_NAO_LIBERADO` |
| `ambiente` em `FISCAL_AMBIENTES_LIBERADOS` | 422 | `AMBIENTE_NAO_LIBERADO` |
| Já existe registro com a mesma (`cnpj`, `ref`) e **outro** `numero`, `serie`, `modelo` ou `ambiente` | 409 | `REF_JA_USADA_COM_OUTRO_NUMERO` |

Saída 200 (`data` = a nota da NotaBig, nomes dela; `registro` só com `FISCAL_ANEXAR_REGISTRO=true`):

```json
{
  "data": {
    "ref": "teste-0001", "situacao": "autorizada", "codigo_sefaz": "100",
    "motivo": "Autorizado o uso da NF-e", "chave": "<44 dígitos>", "serie": 1, "numero": 1,
    "protocolo": "<protocolo>", "modelo": 55, "ja_existia": false,
    "registro": {
      "id": "<uuid>", "cnpjEmitente": "11222333000181", "modelo": 55, "ambiente": 2,
      "ref": "teste-0001", "serie": 1, "numero": 1, "situacao": "autorizada",
      "chave": "<44 dígitos>", "protocolo": "<protocolo>", "codigoSefaz": "100",
      "motivo": "Autorizado o uso da NF-e", "idDaRequisicao": "<uuid>",
      "criadaEm": "2026-12-12T18:00:00.000Z", "atualizadaEm": "2026-12-12T18:00:02.000Z"
    }
  }
}
```

Saída 202: a mesma, com `situacao: "processando"`, `protocolo: null` e o campo nosso `orientacao`: "A Sefaz ainda não respondeu. Consulte GET /v2/fiscal/nfe/teste-0001?cnpj=11222333000181 em alguns instantes." (o `09` §4.3 pede "orientação" sem dar o nome do campo; decisão D-6).

> O `registro` mostra o CNPJ inteiro: ele vai **na resposta** ao admin (que enviou o CNPJ), nunca no log.

### 4.2. `GET /v2/fiscal/nfe/{ref}?cnpj={cnpj}` (consultar)

| Item | Valor |
|------|-------|
| Quem chama | Admin · `@RotaDoAdmin()` |
| NotaBig | `GET /nfe/{ref}?cnpj=` (`nfe:consultar`). A NotaBig **não** fala com a Sefaz aqui: devolve a nota como está |
| Entrada | `ref` no caminho (1 a 60 caracteres); `cnpj` na query, **obrigatório** na nossa rota (14 dígitos), para evitar o 409 "a ref existe em mais de um CNPJ" (`09` §5.2) |
| Sucesso | **200** com a nota (nomes da NotaBig) e, com `FISCAL_ANEXAR_REGISTRO=true`, o `registro` atualizado **ou `null`** quando a nota não foi emitida por esta plataforma (não criamos registro na consulta) |

### 4.3. Erros (acrescentam à [tabela comum da FIS-01 §4.2](./SPEC-01-BASE-FISCAL.md#42-tradução-comum-dos-erros-da-notabig-vale-para-todas-as-rotas-do-módulo))

Desfechos da emissão (refina a tabela do `09` §4.3; a coluna "registro" diz como o nosso registro fica):

| Resposta da NotaBig | Registro | Status | `codigo` | `mensagem` | `detalhes` |
|---------------------|----------|:------:|----------|------------|------------|
| 200 autorizada | `autorizada` + chave, protocolo, código, motivo | 200 | — | — | — |
| 202 `processando` | `processando` | 202 | — | — | — |
| 422 `camada: "sefaz"`, `situacao: "rejeitada"` | `rejeitada` + código e motivo | 422 | `NOTA_REJEITADA_PELA_SEFAZ` | "A Sefaz rejeitou a nota. Corrija os dados e envie de novo com a mesma ref e o mesmo número." | `{ situacao, codigo_sefaz, motivo, ref, numero, id_da_requisicao, registro? }` |
| 422 `camada: "sefaz"`, `situacao: "denegada"` | `denegada` | 422 | `NOTA_DENEGADA_PELA_SEFAZ` | "A Sefaz denegou a nota. Este número não pode ser usado de novo." | idem |
| 422 `camada: "conta"`/`"regras"` ou só `errors` | `recusada` (`motivo`: texto da NotaBig) | 422 | `NOTA_RECUSADA_NA_CONFERENCIA` | "A nota não passou na conferência da NotaBig." | como a FIS-03 §4.3, mais `registro?` |
| 422 "número já usado" (classificado por texto, §6.7) | `recusada` | 422 | `NUMERO_JA_USADO` | o texto da NotaBig | `{ message, id_da_requisicao, registro? }` |
| 422 "CNPJ sem certificado ativo" (por texto) | `recusada` | 422 | `CERTIFICADO_NAO_ENCONTRADO` | o texto da NotaBig | idem |
| 422 "produção não liberada" (por texto) | `recusada` | 422 | `AMBIENTE_NAO_LIBERADO` | o texto da NotaBig | idem |
| 409 (a mesma `ref` sendo emitida agora) | **não muda** | 409 | `REF_EM_PROCESSAMENTO` | "Esta nota está sendo emitida agora. Repita em alguns segundos." | `{ ref, id_da_requisicao }` |
| 401 / 403 / 404 | `recusada` só se estava `enviando` (`motivo`: o código, ex.: `NOTABIG_CREDENCIAL_RECUSADA`) | 503 | tabela comum | | `permissao: "nfe:emitir"` no 403 |
| 429 | idem (`motivo`: `NOTABIG_LIMITE_DE_PEDIDOS`) | 429 | `NOTABIG_LIMITE_DE_PEDIDOS` | tabela comum | |
| Tempo esgotado, rede, `5xx`, resposta inesperada | **não muda** (continua `enviando`) | 503 | `NOTABIG_SEM_RESPOSTA` ou `NOTABIG_RESPOSTA_INESPERADA` | `NOTABIG_SEM_RESPOSTA`: "A nota pode ter sido emitida. Repita com a mesma ref ou consulte GET /v2/fiscal/nfe/{ref}." | tabela comum + `registro?` |
| Concorrência: outra chamada criou o registro da mesma (`cnpj`, `ref`) neste instante (local, **sem chamar**) | o da outra chamada | 409 | `REF_EM_PROCESSAMENTO` | idem acima | `{ ref }` |

Consulta:

| Resposta da NotaBig | Status | `codigo` | Observação |
|---------------------|:------:|----------|------------|
| 200 | 200 | — | Registro atualizado pelo `confirmar-nota`, se existir |
| 404 | 404 | `NOTA_NAO_ENCONTRADA` | "Não há nota com esta ref para este CNPJ." `detalhes.dica` igual à do certificado: se o `/eu` também falhar, é a chave de teste (DV-22). O registro local **não** muda |
| 401, 403 (`nfe:consultar`), 429, tempo esgotado | tabela comum | | O registro **não** muda |
| `cnpj` ausente ou inválido, `ref` fora de 1 a 60 | 422 | `ENTRADA_INVALIDA` | Sem chamar |

> **Mesmo código, dois status (DV-25):** `CERTIFICADO_NAO_ENCONTRADO` é 404 no `GET` do certificado (FIS-02) e 422 na emissão. O `09` escolheu assim; o código mantém o significado ("não há certificado ativo"), só o status muda com a rota. Registrado para o usuário decidir se quer um código próprio na emissão.

### 4.4. Tabela de status

| Status | `POST /v2/fiscal/nfe` | `GET /v2/fiscal/nfe/{ref}` |
|:------:|-----------------------|----------------------------|
| 200 | Autorizada (ou repetição devolvida pela NotaBig) | Nota encontrada |
| 202 | `processando` | — |
| 401 / 403 | Guard | Guard |
| 404 | — | `NOTA_NAO_ENCONTRADA` |
| 409 | `REF_JA_USADA_COM_OUTRO_NUMERO`, `REF_EM_PROCESSAMENTO` | — |
| 422 | `ENTRADA_INVALIDA`, `MODELO_NAO_LIBERADO`, `AMBIENTE_NAO_LIBERADO`, `NOTA_*`, `NUMERO_JA_USADO`, `CERTIFICADO_NAO_ENCONTRADO` | `ENTRADA_INVALIDA` |
| 429 | `NOTABIG_LIMITE_DE_PEDIDOS` | idem |
| 503 | `NOTABIG_*` | idem |

Todos os 422 do fiscal usam o tipo `ENTRADA_INVALIDA` do `ErroDeNegocio` (é o único tipo que a plataforma traduz para 422). Não criamos tipo novo em `plataforma/erros` (DV-27).

## 5. Dados e eventos

### 5.1. Model (refina o esquema ilustrativo do `09` §4.5)

```prisma
/// Situação do NOSSO registro. Iguais às da NotaBig, mais duas locais (enviando e recusada).
enum SituacaoDaNota {
  enviando     // local: gravado ANTES de chamar a NotaBig; pode ter virado nota lá
  processando  // NotaBig: a Sefaz não respondeu a tempo; a NotaBig consulta sozinha a cada minuto
  autorizada   // NotaBig: Sefaz autorizou
  rejeitada    // NotaBig: Sefaz rejeitou; corrigir e reenviar com a mesma ref e o mesmo número
  denegada     // NotaBig: Sefaz denegou (fim)
  cancelada    // NotaBig: cancelada (cancelamento é de outro plano)
  recusada     // local: a NotaBig recusou antes da Sefaz, ou nem aceitou o pedido (credencial, limite)
  @@schema("fiscal")
}

/// O nosso registro de uma nota pedida à NotaBig. SÓ situação e identificadores:
/// nunca a nota inteira nem dados do destinatário (09 §4.5).
model Nota {
  id             String         @id @default(uuid()) @db.Uuid
  cnpjEmitente   String         @map("cnpj_emitente") @db.VarChar(14)  // texto: preserva o zero à esquerda
  modelo         Int                                                    // 55 nesta fase
  ambiente       Int                                                    // 2 nesta fase
  ref            String         @db.VarChar(60)
  serie          Int
  numero         Int
  situacao       SituacaoDaNota
  chave          String?        @db.VarChar(44)
  protocolo      String?        @db.VarChar(60)                         // nulo enquanto processando
  codigoSefaz    String?        @map("codigo_sefaz") @db.VarChar(10)
  motivo         String?        @db.VarChar(500)                        // texto da NotaBig/Sefaz ou o nosso código
  idDaRequisicao String?        @map("id_da_requisicao") @db.Uuid       // X-Request-Id da ÚLTIMA chamada
  criadaEm       DateTime       @default(now()) @map("criada_em")
  atualizadaEm   DateTime       @updatedAt @map("atualizada_em")

  // Mesma regra da NotaBig: a ref é única por CNPJ. É ela que resolve duas emissões simultâneas.
  @@unique([cnpjEmitente, ref], map: "nota_cnpj_ref_unica")
  @@map("nota")
  @@schema("fiscal")
}
```

Diferenças em relação ao `09` §4.5:

- **Sem** a segunda unicidade `(cnpjEmitente, ambiente, modelo, serie, numero)` que o `09` marcava "confirmar na spec" (decisão pendente **D-1**, DV-11). Motivo: um registro `recusada` (por exemplo, por 429 ou token vencido) **nunca** chegou à NotaBig e o número continua livre lá; com a unicidade, o mesmo número numa `ref` nova seria barrado pelo nosso banco com um erro sem tradução. Quem garante "número uma vez só" nesta fase é a NotaBig (422 `NUMERO_JA_USADO`). A alternativa (unicidade **parcial**, `WHERE situacao <> 'recusada'`) exige SQL à mão na migração; fica para a decisão U2 da numeração.
- Tamanhos máximos em `protocolo`, `codigoSefaz` e `motivo` (o `09` deixava sem). `motivo` maior que 500 caracteres é **cortado** pelo repositório (o texto inteiro vai na resposta, não no banco).
- `idDaRequisicao` continua `@db.Uuid`, porque a FIS-01 §6.4.2 garante que o id enviado à NotaBig é sempre UUID (DV-10).
- Nomes de constraint explícitos (skill `migration` §2.3).

### 5.2. Migração

- `npx prisma migrate dev --name fiscal_nota --create-only` no `apps/api`, com `DATABASE_URL` (e `SHADOW_DATABASE_URL`) num banco **descartável**.
- Revisar o SQL (skill `migration` §2.3): só `CREATE SCHEMA IF NOT EXISTS "fiscal"`, o `CREATE TYPE`, o `CREATE TABLE` e o índice único; **nada** no `public`.
- É a **primeira migração** do `apps/api`. Em produção ela roda pelo `infra/deploy.sh` (FIS-01 §6.10.4), com backup do banco antes (skill `migration` §4.5). Tabela nova e vazia: sem migração de dados.

### 5.3. Eventos

Nenhum publicado nem escutado nesta fase. O evento de cota/franquia nasce com a ponte do ERP.

## 6. Especificação técnica

### 6.1. Situações e transições (`dominio/nota.ts`)

Lacuna do `09` (DV-13): ele diz "grava `enviando`" a cada emissão, mas repetir a emissão de uma nota já `autorizada` com a mesma `ref` (idempotência) **rebaixaria** o registro para `enviando`; se a resposta da repetição se perdesse, a nota autorizada ficaria marcada como "pode não existir". Regra desta spec:

**Antes de chamar a NotaBig** (`situacaoAntesDeEnviar`):

| Registro atual | O que gravamos antes da chamada |
|----------------|--------------------------------|
| não existe | **cria** em `enviando` |
| `enviando`, `recusada`, `rejeitada` | passa para `enviando` (é um envio novo de verdade: reenvio após falha, recusa ou correção) |
| `processando`, `autorizada`, `denegada`, `cancelada` | **não muda** (a NotaBig devolve a mesma nota; nada é rebaixado) |

**Depois da resposta** (`aplicarResultado`, usada por `confirmar-nota`):

| De \ Para | `processando` | `autorizada` | `rejeitada` | `denegada` | `cancelada` | `recusada` |
|-----------|:---:|:---:|:---:|:---:|:---:|:---:|
| `enviando` | sim | sim | sim | sim | sim | sim |
| `processando` | sim (mantém) | sim | sim | sim | sim | **não** |
| `autorizada` | **não** | sim (mantém) | **não** | **não** | sim | **não** |
| `rejeitada` | sim | sim | sim (mantém) | sim | **não** | **não** |
| `denegada`, `cancelada` | **não** | **não** | **não** | **não** | **não** (mantém) | **não** |
| `recusada` | sim | sim | sim | sim | **não** | sim (mantém) |

- Transição recusada ("não") **não lança erro**: o registro fica como está e o `confirmar-nota` registra um `aviso` no `Diario` (§6.10) com as duas situações (a NotaBig é a fonte da verdade da nota; o nosso registro só não anda para trás).
- `recusada` só nasce de `enviando`: um erro que não é sobre a nota (401, 429) numa nota `processando` não estraga o registro.
- Os campos chave, protocolo, código e motivo só são atualizados quando a transição é aceita.

```ts
// dominio/nota.ts (trecho)
// As situações do NOSSO registro (iguais às da NotaBig + enviando e recusada).
export type SituacaoDoRegistro =
  | 'enviando' | 'processando' | 'autorizada' | 'rejeitada' | 'denegada' | 'cancelada' | 'recusada'

// Situações em que um novo envio é um envio NOVO de verdade (vale regravar 'enviando').
const PODE_REENVIAR: ReadonlySet<SituacaoDoRegistro> = new Set(['enviando', 'recusada', 'rejeitada'])

// O que gravar antes de chamar a NotaBig. null = não mexer no registro.
export function situacaoAntesDeEnviar(atual: SituacaoDoRegistro | null): 'enviando' | null {
  if (atual === null) return 'enviando'                 // nota nova
  return PODE_REENVIAR.has(atual) ? 'enviando' : null   // autorizada & cia.: não rebaixa
}

// A tabela de transições da §6.1 vira um mapa "de → para permitidos".
const PERMITIDAS: Record<SituacaoDoRegistro, ReadonlySet<SituacaoDoRegistro>> = {
  enviando: new Set(['processando', 'autorizada', 'rejeitada', 'denegada', 'cancelada', 'recusada']),
  processando: new Set(['processando', 'autorizada', 'rejeitada', 'denegada', 'cancelada']),
  autorizada: new Set(['autorizada', 'cancelada']),
  rejeitada: new Set(['processando', 'autorizada', 'rejeitada', 'denegada']),
  denegada: new Set(['denegada']),
  cancelada: new Set(['cancelada']),
  recusada: new Set(['processando', 'autorizada', 'rejeitada', 'denegada', 'recusada']),
}

export function podeIrPara(de: SituacaoDoRegistro, para: SituacaoDoRegistro): boolean {
  return PERMITIDAS[de].has(para)
}
```

### 6.2. Porta `RegistroDeNotas` (`aplicacao/portas/registro-de-notas.ts`)

```ts
// O NOSSO registro das notas (E2). Quem sabe de Prisma e SQL é a infra.
export type RegistroDaNota = {
  id: string
  cnpjEmitente: string
  modelo: number
  ambiente: number
  ref: string
  serie: number
  numero: number
  situacao: SituacaoDoRegistro
  chave: string | null
  protocolo: string | null
  codigoSefaz: string | null
  motivo: string | null
  idDaRequisicao: string | null
  criadaEm: Date
  atualizadaEm: Date
}

export type NovoRegistro = Pick<RegistroDaNota, 'cnpjEmitente' | 'modelo' | 'ambiente' | 'ref' | 'serie' | 'numero' | 'idDaRequisicao'>

export type MudancasDoRegistro = Partial<Pick<RegistroDaNota,
  'situacao' | 'chave' | 'protocolo' | 'codigoSefaz' | 'motivo' | 'idDaRequisicao'>>

export interface RegistroDeNotas {
  buscar(p: { cnpj: string; ref: string }): Promise<RegistroDaNota | null>
  // Cria em 'enviando'. Se outra chamada criou a MESMA (cnpj, ref) ao mesmo tempo,
  // devolve null (perdeu a corrida) em vez de lançar erro do banco.
  criarEnviando(novo: NovoRegistro): Promise<RegistroDaNota | null>
  // Grava as mudanças (uma gravação atômica) e devolve o registro atualizado.
  atualizar(id: string, mudancas: MudancasDoRegistro): Promise<RegistroDaNota>
}
```

### 6.3. `EmissorFiscal` (acréscimos)

```ts
// A nota como a NotaBig devolve. Nomes iguais aos dela, de propósito (09 §1.1).
export type SituacaoNaNotabig = 'processando' | 'autorizada' | 'rejeitada' | 'denegada' | 'cancelada'

export type NotaDoProvedor = {
  ref: string
  situacao: SituacaoNaNotabig
  codigo_sefaz: string | null
  motivo: string | null
  chave: string | null
  serie: number
  numero: number
  protocolo: string | null   // nulo enquanto processando (E4, resolvida pelo OpenAPI)
  modelo: number
  ja_existia?: boolean       // só na emissão; é informação, não decide nada nosso
  [campoNovo: string]: unknown
}

export interface EmissorFiscal {
  conferir(p: Contexto & { pedido: PedidoDeNota }): Promise<Conferencia>  // FIS-03
  // 200 = autorizada (ou repetição), 202 = processando. Guardamos o status para repassar igual.
  emitir(p: Contexto & { pedido: PedidoDeNota }): Promise<{ statusHttp: 200 | 202; nota: NotaDoProvedor }>
  // O cnpj é obrigatório aqui: evita o 409 "a ref existe em mais de um CNPJ".
  consultar(p: Contexto & { cnpj: string; ref: string }): Promise<NotaDoProvedor>
}
```

### 6.4. Caso de uso `emitir-nota.ts`

Passo a passo (refina o `09` §4.3):

1. `exigirNotabigConfigurada(opcoes)`.
2. `exigirModeloLiberado` e `exigirAmbienteLiberado` (FIS-03 §6.1). Falhou → 422, **sem registro e sem chamada**.
3. `registro.buscar({ cnpj: pedido.emitente.cnpj, ref: pedido.ref })`.
4. Se existe e `numero`, `serie`, `modelo` ou `ambiente` são diferentes → 409 `REF_JA_USADA_COM_OUTRO_NUMERO` (`detalhes`: os valores do registro e do pedido), **sem chamar**.
5. Gravação **antes** da chamada (cada gravação é atômica e confirmada antes de ir à rede; não há transação aberta durante a chamada HTTP):
   - não existe → `criarEnviando(...)`; devolveu `null` (corrida perdida) → 409 `REF_EM_PROCESSAMENTO`, **sem chamar**;
   - existe → `situacaoAntesDeEnviar(atual)`; `'enviando'` → `atualizar(id, { situacao: 'enviando', idDaRequisicao })`; `null` → não grava.
6. `emissor.emitir({ ...contexto, pedido })`.
7. Sucesso → `confirmarNota.aplicar(registro, { nota, idDaRequisicao })`; devolve `{ statusHttp, nota, registro? }` (o controller repassa 200 ou 202).
8. `ErroDoProvedor` → `confirmarNota.aplicarErro(registro, erro)` e lança o `ErroDeNegocio` da tabela §4.3 (com `registro` em `detalhes` quando `anexarRegistro`).

> **Duas chamadas simultâneas com a mesma `ref` e registro novo:** a unicidade `(cnpj_emitente, ref)` deixa só uma criar; a outra recebe `null` no passo 5 e responde 409 sem chamar a NotaBig. Com registro **já existente** em `enviando` (reenvio duplo), as duas chamam a NotaBig, que devolve 409 a uma delas (`REF_EM_PROCESSAMENTO`).

### 6.5. Caso de uso `confirmar-nota.ts`

O "coração da E2": a **única** porta de entrada do resultado da NotaBig no registro. Usado pela emissão e pela consulta (e, no futuro, pela tarefa `conferir-pendentes`).

| Entrada | Efeito no registro |
|---------|--------------------|
| `NotaDoProvedor` | Se `podeIrPara(atual, nota.situacao)`: grava `situacao`, `chave`, `protocolo`, `codigo_sefaz` → `codigoSefaz`, `motivo`, `idDaRequisicao`. Senão: `warn` e nada muda |
| `ErroDoProvedor` `RECUSADO_PELA_SEFAZ` com a `nota` em `detalhes` | Como acima, com a situação da nota (`rejeitada` ou `denegada`) |
| `ErroDoProvedor` `RECUSADO_ANTES_DA_SEFAZ`, `CREDENCIAL_RECUSADA`, `NAO_ENCONTRADO`, `LIMITE_EXCEDIDO` | Se `podeIrPara(atual, 'recusada')`: `situacao: 'recusada'`, `motivo` = o texto da NotaBig (recusa da conferência) ou o nosso código (`NOTABIG_CREDENCIAL_RECUSADA`, `NOTABIG_LIMITE_DE_PEDIDOS`...) |
| `ErroDoProvedor` `INCERTO`, `EM_ANDAMENTO` | **Nada muda** (só o `idDaRequisicao` da última chamada) |
| Registro inexistente (consulta de nota emitida fora daqui) | Nada; devolve `null` |

A consulta repetida de uma nota já `autorizada` só muda `atualizadaEm` (o Prisma atualiza `@updatedAt` a cada gravação). Decisão D-5: o `confirmar-nota` grava mesmo sem mudança, para o `atualizadaEm` dizer "conferido pela última vez em", como o critério 4 da F4 do `09` §5.2 prevê.

### 6.6. Caso de uso `consultar-nota.ts`

1. `exigirNotabigConfigurada(opcoes)`.
2. `emissor.consultar({ ...contexto, cnpj, ref })`.
3. 404 (`NAO_ENCONTRADO`) → 404 `NOTA_NAO_ENCONTRADA` com `dica`; registro local **não** muda (decisão D-4: um 404 também pode ser chave errada, e marcar `recusada` uma nota que talvez exista seria pior).
4. Outros erros → tabela comum (`permissao: 'nfe:consultar'`); registro não muda.
5. Sucesso → `registro.buscar(...)`; existe → `confirmarNota.aplicar(...)`; não existe → **não cria**.
6. Devolve `{ nota, registro (ou null) }`; o controller só inclui `registro` com `anexarRegistro`.

### 6.7. Adaptador e mappers

- `EmissorNotabig.emitir`: `POST /nfe` com o pedido inteiro; 200 e 202 → `{ statusHttp, nota }` conferida pelo `mapper-resposta` (Zod "solto" com os campos da `NotaDoProvedor`); outro 2xx → `INCERTO`. `rotaParaOLog: '/nfe'`; `extrasDoLog: { cnpj, ref, numero, serie, situacao }`. **Sem retentativa** (`09` §1.3).
- `EmissorNotabig.consultar`: `GET /nfe/{encodeURIComponent(ref)}?cnpj={cnpj}`; `rotaParaOLog: '/nfe/{ref}'`.
- `mapper-erros.ts`, acréscimos do 422:

| Corpo do 422 | Desfecho | Observação |
|--------------|----------|------------|
| `camada: "sefaz"` | `RECUSADO_PELA_SEFAZ`, `detalhes.nota` = o corpo conferido como `NotaDoProvedor` | O `situacao` do corpo decide `rejeitada` ou `denegada` |
| sem `camada`, `message` com "número" e "usad" | `RECUSADO_ANTES_DA_SEFAZ`, `detalhes.motivoLocal = 'NUMERO_JA_USADO'` | Classificação **por texto** (N1). Comparação sem acento e sem maiúsculas |
| sem `camada`, `message` com "certificado" | idem, `motivoLocal = 'CERTIFICADO_NAO_ENCONTRADO'` | idem |
| sem `camada`, `message` com "produção" ou "producao" | idem, `motivoLocal = 'AMBIENTE_NAO_LIBERADO'` | idem |
| outro 422 | como na FIS-03 (`NOTA_RECUSADA_NA_CONFERENCIA`) | |

> **Os textos exatos não estão no repositório (DV-26).** O `09` diz que a classificação é "por status e por texto", mas não transcreve as frases. Os fragmentos acima são **premissa**: conferir nos exemplos do OpenAPI na implementação e ajustar **só** a tabela de fragmentos do `mapper-erros.ts`. Texto desconhecido cai em `NOTA_RECUSADA_NA_CONFERENCIA` com a mensagem da NotaBig: nada se perde, só o código fica menos específico.

### 6.8. Repositório Prisma (`infra/prisma/registro-de-notas-prisma.ts`)

- Usa o cliente da `plataforma/banco/prisma.ts` (FIS-01 §6.10.3). Só toca a tabela `fiscal.nota`.
- `criarEnviando`: `create`; erro do Prisma `P2002` (unicidade) na constraint `nota_cnpj_ref_unica` → devolve `null`. Qualquer outro erro sobe.
- `atualizar`: `update` por `id`; corta `motivo` em 500 caracteres.
- Converte o enum do Prisma para `SituacaoDoRegistro` (mesmos nomes).

### 6.9. HTTP (`http/nfe.controller.ts`)

```ts
@Post()
@RotaDoAdmin()
@RespostaV2(respostaDaNota, 'NotaEmitida', 200)
@RespostaV2(respostaDaNota, 'NotaEmProcessamento', 202)
async emitir(@Req() req: Request, @Body() corpo: PedidoDeEmissaoDto, @Res({ passthrough: true }) res: Response) {
  const resultado = await this.emitirNota.executar({
    idDaRequisicao: idParaANotabig(req.requisicaoId), // UUID que vai no X-Request-Id e fica no registro
    quem: req.admin?.userId ?? null,
    pedido: corpo,
  })
  // "passthrough" deixa a plataforma continuar cuidando do envelope { data }; só trocamos o status.
  res.status(resultado.statusHttp) // 200 (autorizada) ou 202 (processando), como a NotaBig respondeu
  return resultado.corpo           // a nota + "orientacao" no 202 + "registro" se FISCAL_ANEXAR_REGISTRO=true
}

@Get(':ref')
@RotaDoAdmin()
@RespostaV2(respostaDaNota, 'NotaConsultada')
consultar(@Req() req: Request, @Param() parametros: ParametroDaRefDto, @Query() consulta: ConsultaPorCnpjDto) {
  return this.consultarNota.executar({ idDaRequisicao: idParaANotabig(req.requisicaoId), quem: req.admin?.userId ?? null, ref: parametros.ref, cnpj: consulta.cnpj })
}
```

`registro` na resposta: objeto com os campos da §6.2 em `camelCase`, datas em ISO 8601. Com `FISCAL_ANEXAR_REGISTRO=false`, o campo **não aparece** (nem como `null`), sem mudar código (U5).

### 6.10. Logs

- Linha da chamada (FIS-01 §6.11): `rota`, `status`, `desfecho`, `requisicaoId`, `idNaNotabig`, `quem`, `cnpj` mascarado, `ref`, `numero`, `serie`, `situacao`.
- Pelo `Diario` (porta nova, D-11), escrito pelos casos de uso: `aviso` em transição recusada (§6.1); `erro` em `INCERTO` com o registro em `enviando` (é o caso que alguém precisa conferir), com `ref`, CNPJ mascarado e `idDaRequisicao`. Os `warn` de 401/403/404/429 já saem na linha da chamada (FIS-01 §6.11).
- **Nunca:** o corpo da nota, itens, destinatário, `xml`, token, chave de teste, CNPJ inteiro.

## 7. Decisões desta spec

| # | Decisão | Motivo | Alternativa descartada |
|---|---------|--------|------------------------|
| D-1 | **Sem** a unicidade de número no banco nesta fase | Número de nota `recusada` continua livre na NotaBig (DV-11). **Decisão pendente do usuário**, ligada à U2 | Unicidade total (falso conflito) ou parcial (SQL à mão) |
| D-2 | Reemissão não rebaixa `processando`/`autorizada`/`denegada`/`cancelada`; tabela de transições sem regressão | Lacuna do `09` (DV-13) | Gravar `enviando` sempre |
| D-3 | Corrida no `criarEnviando` → 409 `REF_EM_PROCESSAMENTO` local, sem chamar | Critério 10 do `09` §4.7 com resposta determinística | Deixar as duas chamarem a NotaBig |
| D-4 | 404 na consulta não altera o registro | 404 pode ser chave de teste errada (DV-22) | Marcar `recusada` |
| D-5 | `confirmar-nota` grava mesmo sem mudança (atualiza `atualizadaEm`) | Critério 4 da F4 do `09` | Não gravar (o `atualizadaEm` deixaria de dizer quando conferimos) |
| D-6 | Campo `orientacao` no 202 | O `09` pede "orientação" sem nome | Mensagem só no log |
| D-7 | Status 200/202 repassado (não 201) | Regra de ouro: repassar como a NotaBig (DV-05, **pendente**: a `api-contract` §3 pede 201 ao criar) | 201 sempre |
| D-8 | Compara também `ambiente` no 409 `REF_JA_USADA_COM_OUTRO_NUMERO` | A mesma `ref` em outro ambiente é outra nota; o `09` lista `numero`, `serie` e `modelo` | Ignorar o ambiente |
| D-9 | Fragmentos de texto para os 422 sem `camada` (§6.7) | Sem código estável (N1); premissa a conferir (DV-26) | Sempre `NOTA_RECUSADA_NA_CONFERENCIA` |
| D-10 | Tamanhos máximos e corte do `motivo` em 500 caracteres | Coluna sem limite aceitaria texto enorme da Sefaz | `TEXT` sem limite |
| D-11 | Porta `Diario` (+ `infra/diario-pino.ts`) para os avisos dos casos de uso | A camada `aplicacao` não pode importar o logger (regra de fronteira); o `10` §2 adiou o diário, mas sem ele a transição recusada e o `enviando` incerto ficam invisíveis. Mesmo padrão do backup | Logar só no controller (perde o contexto do registro) |

## 8. Ajustes em outras specs

- **[FIS-03](./SPEC-03-CONFERENCIA-FISCAL.md)** — nenhuma mudança de comportamento: o `nfe.controller.ts` e o `emissor-fiscal.ts` criados lá ganham métodos aqui.
- **Backup [SPEC-09](../backup/SPEC-09-SCHEMA-PROPRIO-BACKUP.md)** — a primeira migração do `apps/api` passa a ser a desta spec; a da BKP-09 entra depois dela na mesma pasta (a nota de revisão da FIS-01 §8 já cobre).

## 9. Critérios de aceite

Reaproveitam e refinam os do `09` §4.7 (F3) e §5.2 (F4).

**Emissão (F3)**

- [ ] 1. NotaBig 200: nossa rota responde **200**, registro `autorizada` com chave e protocolo; com `FISCAL_ANEXAR_REGISTRO=true` o `registro` vem na resposta; com `false`, o campo não existe.
- [ ] 2. NotaBig 202: registro `processando` e resposta **202** com `orientacao`.
- [ ] 3. Repetir a mesma `ref` e o mesmo corpo **não cria segundo registro** (atualiza o mesmo); repetir sobre `autorizada` **não** a rebaixa, nem quando a repetição esgota o tempo.
- [ ] 4. Mesma `ref` com outro `numero` (ou `serie`, `modelo`, `ambiente`): **409 `REF_JA_USADA_COM_OUTRO_NUMERO`**, sem chamar a NotaBig.
- [ ] 5. Rejeição da Sefaz: registro `rejeitada` com código e motivo, resposta 422 `NOTA_REJEITADA_PELA_SEFAZ`; o reenvio com a mesma `ref` e o mesmo número volta a ser aceito (registro passa por `enviando` e termina `autorizada`).
- [ ] 6. Denegação: registro `denegada`, 422 `NOTA_DENEGADA_PELA_SEFAZ`; nenhuma resposta posterior tira a nota de `denegada`.
- [ ] 7. Tempo esgotado: registro **continua `enviando`**, resposta 503 `NOTABIG_SEM_RESPOSTA` com a orientação; o reenvio seguinte atualiza o **mesmo** registro.
- [ ] 8. `ambiente: 1` (padrão) ou `modelo: 65`: 422 **sem chamar a NotaBig e sem criar registro**.
- [ ] 9. Os desfechos 401, 403, 429 e 409 geram os `codigo`, os status e a situação do registro da tabela §4.3; 401/429 numa nota `processando` não a mudam.
- [ ] 10. Nenhum log contém o token, a chave de teste, o corpo da nota, dados do destinatário ou o CNPJ inteiro.
- [ ] 11. Duas chamadas simultâneas com a mesma `ref` nova resultam em **um** registro e uma das respostas é 409 `REF_EM_PROCESSAMENTO` sem chamada à NotaBig (teste de integração com o banco descartável).
- [ ] 12. 422 de conferência, "número já usado", "sem certificado" e "produção não liberada" geram registro `recusada` e os códigos da §4.3 (com os fragmentos de texto da premissa).

**Consulta (F4)**

- [ ] 13. `processando` que virou `autorizada` na NotaBig: a consulta atualiza o registro.
- [ ] 14. Consulta sem `cnpj` (ou com CNPJ inválido): **422**, sem chamar.
- [ ] 15. `ref` inexistente: **404 `NOTA_NAO_ENCONTRADA`** e o registro local (se houver) não muda.
- [ ] 16. Consultar duas vezes a mesma nota autorizada não altera nada além de `atualizadaEm`.
- [ ] 17. Nota emitida fora desta plataforma: 200 com a nota e `registro: null` (com `FISCAL_ANEXAR_REGISTRO=true`); nenhum registro criado.

**Dados e gerais**

- [ ] 18. A migração aplica num banco descartável, cria só o schema `fiscal` (com a tabela, o enum e o índice único) e não toca o `public`; `prisma migrate status` em dia.
- [ ] 19. `registro-de-notas-prisma.integracao.test.ts` verde contra o banco descartável.
- [ ] 20. `openapi.json` com as rotas (200 e 202 documentados); `typecheck`, `fronteiras` e testes verdes.
- [ ] 21. **Teste real em homologação** (com o usuário; `ambiente: 2`; ref com o prefixo de teste; número que o usuário indicar): emitir → 200 ou 202; consultar até `autorizada`; repetir a emissão → `ja_existia: true` e o mesmo registro. Marcado para a skill `verify`. **Nunca** `ambiente: 1`.

## 10. Casos de teste

Sem banco e sem rede, exceto a §10.6.

### 10.1. `testes/nota.test.ts`

1. `situacaoAntesDeEnviar`: `null` → `enviando`; `enviando`, `recusada`, `rejeitada` → `enviando`; `processando`, `autorizada`, `denegada`, `cancelada` → `null`.
2. `podeIrPara`: as 49 combinações da tabela §6.1 (teste em tabela).

### 10.2. `testes/emitir-nota.test.ts` (portas em memória; todos os desfechos da §4.3)

1. 200 → `autorizada`, resposta 200, `registro` com e sem `anexarRegistro`.
2. 202 → `processando`, 202 com `orientacao`.
3. 422 `sefaz` rejeitada e denegada; 422 `conta`; 422 número usado; 422 sem certificado; 422 produção.
4. 409 da NotaBig → `REF_EM_PROCESSAMENTO`, registro inalterado.
5. 401, 403, 404, 429 com registro novo → `recusada` com o `motivo` = código; com registro `processando` → inalterado.
6. `INCERTO` → continua `enviando`, 503 com a orientação.
7. Mesma `ref`, outro número/série/modelo/ambiente → 409 sem chamada.
8. Modelo 65, ambiente 1, NotaBig não configurada → zero gravações e zero chamadas.
9. Reenvio após `rejeitada` → passa por `enviando` e termina `autorizada`.
10. Repetição sobre `autorizada` com `INCERTO` → continua `autorizada`.
11. `criarEnviando` devolve `null` → 409 `REF_EM_PROCESSAMENTO`, zero chamadas.

### 10.3. `testes/confirmar-nota.test.ts`

1. Cada linha da tabela §6.5.
2. Transição recusada → registro igual e um `aviso` no `Diario` em memória.
3. `motivo` com 600 caracteres → o repositório em memória recebe o texto e o Prisma corta (coberto em §10.6).

### 10.4. `testes/consultar-nota.test.ts`

1. `processando` → `autorizada` atualiza o registro.
2. Sem registro local → devolve a nota e `registro: null`, nada criado.
3. 404 → `NOTA_NAO_ENCONTRADA` com `dica`; registro igual.
4. Duas consultas de nota `autorizada` → só `atualizadaEm` muda.
5. 401, 403 (`nfe:consultar`), 429, `INCERTO` → tabela comum; registro igual.

### 10.5. `testes/emissor-notabig.test.ts`, `mapper-erros.test.ts`, `mapper-resposta.test.ts` (acréscimos; servidor HTTP falso)

1. `emitir`: 200 e 202 devolvem o `statusHttp` certo; 201 (inesperado) → `INCERTO`.
2. `consultar`: caminho `/nfe/teste%2F0001?cnpj=11222333000181` para a ref `teste/0001`.
3. 422 `sefaz` com `situacao` rejeitada e denegada → `RECUSADO_PELA_SEFAZ` com `detalhes.nota`.
4. Fragmentos de texto (com e sem acento, maiúsculas) → `motivoLocal` certo; texto desconhecido → recusa da conferência.
5. Resposta 200 sem `situacao` → `INCERTO` (resposta inesperada).
6. Uma chamada por emissão, inclusive no tempo esgotado (sem retentativa).

### 10.6. `testes/registro-de-notas-prisma.integracao.test.ts` (PostgreSQL descartável)

1. `criarEnviando` e `buscar` por (`cnpj`, `ref`).
2. Segunda criação da mesma (`cnpj`, `ref`) → `null`; mesma `ref` com outro CNPJ → cria.
3. Duas criações simultâneas (`Promise.all`) → uma devolve o registro, a outra `null`; uma linha na tabela.
4. `atualizar` muda os campos e o `atualizadaEm`; `motivo` de 600 caracteres → 500 gravados.
5. CNPJ `01234567000189` volta com o zero à esquerda.
6. A tabela está em `fiscal.nota` e nada foi criado no `public`.

### 10.7. `testes/rotas-v2.test.ts` (acréscimos)

1. `POST` com porta em memória respondendo 200 e 202 → mesmos status na nossa rota, envelope `{ data }`.
2. `POST` sem `ref` → 422 (obrigatória na emissão).
3. `GET` sem `cnpj` → 422; com → 200.
4. Sem token 401; não admin 403.
