# Fiscal 03 — Conferência da nota (`POST /v2/fiscal/nfe/conferir`)

| Campo        | Valor |
|--------------|-------|
| Status       | Backlog |
| Lugar        | Sistema novo (`apps/api/src/modulos/fiscal/`) |
| Fase         | 3 · Fiscal, construção antecipada (pré-requisito P-1 da [FIS-01](./SPEC-01-BASE-FISCAL.md) §2.1) |
| Dependências | [FIS-01](./SPEC-01-BASE-FISCAL.md) (configuração, cliente HTTP, erros). **Não** depende da base Prisma |
| Bloqueia     | [FIS-04](./SPEC-04-EMISSAO-CONSULTA-FISCAL.md) (reaproveita o formato do pedido, as regras de modelo e ambiente e a porta `EmissorFiscal`) |
| Referência   | Plano [`09`](../../../docs/fiscal-v2/09-plano-primeira-entrega-notabig.md) §1.1 (F2), §1.4 (E1), §1.5 ("por que a conferência vem antes"), §4.1, §4.2, §4.4 e §5.1; [`10`](../../../docs/fiscal-v2/10-pendencias-e-divergencias-notabig.md) §4 (N1, N8) e §5 (U1) |

## 1. Objetivo

Conferir uma NF-e na NotaBig **sem emitir**: a NotaBig refaz a conta centavo a centavo (camada **conta**) e monta o XML e confere as regras da Sefaz que dá para checar antes (camada **regras**). Não grava nada, não reserva número e não fala com a Sefaz. É o jeito mais seguro de testar o corpo da nota e a conexão antes da emissão (`09` §1.5).

Esta spec também define as peças que a emissão (FIS-04) reaproveita: o **formato do pedido de nota**, as regras de **modelo** e **ambiente** liberados, a regra da **`ref`** e a porta **`EmissorFiscal`** (com o método `conferir`).

## 2. Escopo

**Dentro do escopo**

- Rota `POST /v2/fiscal/nfe/conferir`, só admin.
- Schema Zod do pedido de nota (`PedidoDeNota`), com os campos obrigatórios do OpenAPI e as regras "texto, não número".
- `dominio/tipo-documento.ts`, `dominio/ambiente.ts`, `dominio/referencia.ts`.
- Porta `EmissorFiscal` só com `conferir`; adaptador `EmissorNotabig.conferir`; versão em memória.
- Classificação do 422 da conferência (camada `conta` ou `regras`) no `mapper-erros.ts`.

**Fora do escopo**

| Item | Onde |
|------|------|
| Gravar registro | Não existe na conferência (`09` §5.1: "a plataforma também não grava registro") |
| Chamar a conferência dentro da emissão | Descartado no `09` §4.2: a NotaBig já confere no `POST /nfe` e o pedido extra gastaria o limite de 30/min por CNPJ |
| NFC-e (`modelo: 65`) | Fase 2 do fiscal (E1: o núcleo já recebe `modelo`; aqui ele é recusado) |
| Refazer a conta ou validar o XML localmente | A fiscalização pesada é da NotaBig (`09` §4.2) |

## 3. Arquivos afetados

| Arquivo | Ação | O quê |
|---------|------|-------|
| `modulos/fiscal/dominio/tipo-documento.ts` | criar | NFE (55) e NFCE (65); "liberado nesta fase" = só 55 (§6.1) |
| `modulos/fiscal/dominio/ambiente.ts` | criar | 1 produção, 2 homologação; confere contra os liberados (§6.1) |
| `modulos/fiscal/dominio/referencia.ts` | criar | Regra da `ref` (§6.1) |
| `modulos/fiscal/dominio/erros.ts` | alterar | `modeloNaoLiberado`, `ambienteNaoLiberado`, `notaRecusadaNaConferencia` |
| `modulos/fiscal/aplicacao/portas/emissor-fiscal.ts` | criar | `PedidoDeNota`, `Conferencia`, `EmissorFiscal.conferir` (§6.2) |
| `modulos/fiscal/aplicacao/conferir-nota.ts` | criar | Caso de uso (§6.3) |
| `modulos/fiscal/infra/notabig/emissor-notabig.ts` | criar | `conferir` (§6.4) |
| `modulos/fiscal/infra/notabig/mapper-erros.ts` | alterar | 422 com `camada` `conta` ou `regras` (§6.4) |
| `modulos/fiscal/infra/notabig/mapper-resposta.ts` | alterar | Formato da `Conferencia` |
| `modulos/fiscal/http/nfe.controller.ts` | criar | Só a rota de conferir (a FIS-04 acrescenta emitir e consultar) |
| `modulos/fiscal/http/esquemas.ts` | alterar | `pedidoDeNota` (§6.5) e saída da conferência |
| `modulos/fiscal/fiscal.module.ts` | alterar | Porta, caso de uso, controller |
| `modulos/fiscal/testes/referencia.test.ts`, `tipo-documento.test.ts`, `ambiente.test.ts`, `conferir-nota.test.ts`, `emissor-notabig.test.ts`, `em-memoria/emissor-em-memoria.ts` | criar | §10 |
| `modulos/fiscal/testes/mapper-erros.test.ts`, `mapper-resposta.test.ts`, `rotas-v2.test.ts` | alterar | §10 |
| `apps/api/openapi.json` | alterar | Regerado no mesmo commit |

`tipo-documento.test.ts` e `ambiente.test.ts` não estão na lista de testes do `09` §2: são arquivos de apoio do próprio módulo (`AGENT.md` §7).

## 4. Contrato da API

### 4.1. `POST /v2/fiscal/nfe/conferir`

| Item | Valor |
|------|-------|
| Quem chama | Painel administrativo (ou teste) · `@RotaDoAdmin()` (U1) |
| NotaBig | `POST /nfe/conferir` (permissão `nfe:emitir`) |
| Corpo | O mesmo da emissão (§6.5), **repassado** à NotaBig; aqui a `ref` é **opcional** |
| Sucesso | **200** (não cria nada; ver DV-05 sobre o 201) |
| Efeitos | Nenhum: não grava, não reserva número, não vai à Sefaz. Pode repetir à vontade (respeitando 60 pedidos/min em teste) |

Exemplo de corpo (fictício e resumido; campos extras passam):

```json
{
  "ref": "teste-0001",
  "ambiente": 2,
  "modelo": 55,
  "numero": 1,
  "serie": 1,
  "natureza_operacao": "Venda de mercadoria",
  "consumidor_final": 1,
  "presenca_comprador": 1,
  "modalidade_frete": 9,
  "emitente": {
    "cnpj": "11222333000181",
    "razao_social": "EMPRESA EXEMPLO LTDA",
    "inscricao_estadual": "0012345678",
    "codigo_regime_tributario": 1,
    "endereco": { "logradouro": "Rua Exemplo", "numero": "100", "bairro": "Centro", "codigo_municipio": "3550308", "uf": "SP", "cep": "01001000" }
  },
  "destinatario": { "cnpj": "99888777000166", "nome": "CLIENTE EXEMPLO LTDA" },
  "items": [ { "...": "..." } ],
  "formas_pagamento": [ { "...": "..." } ]
}
```

Saída (`data` = a resposta da NotaBig, nomes dela, sem alteração):

```json
{ "data": { "confere": true, "modelo": 55, "itens": [ "..." ], "totais": { "...": "..." }, "chave": "<44 dígitos>", "xml": "<NFe>...sem assinatura...</NFe>" } }
```

- O `xml` é a nota **sem assinatura**; a `chave` muda a cada chamada (`09` §5.1).
- O `xml` vai na resposta ao admin (ele pediu), mas **nunca** no log.

### 4.2. Erros (acrescentam à [tabela comum da FIS-01 §4.2](./SPEC-01-BASE-FISCAL.md#42-tradução-comum-dos-erros-da-notabig-vale-para-todas-as-rotas-do-módulo))

| Situação | Status | `codigo` | `mensagem` | `detalhes` |
|----------|:------:|----------|------------|------------|
| Campo obrigatório faltando, tipo errado, CNPJ/IE/CEP/número do endereço como número, `ref` fora de 1 a 60 caracteres (**sem chamar a NotaBig**) | 422 | `ENTRADA_INVALIDA` | "Alguns campos estão inválidos." | Lista com **todos** os campos de uma vez: `[{ "campo": "emitente.cnpj", "mensagem": "O CNPJ deve ser enviado entre aspas." }, ...]` |
| `modelo` = 65 (**sem chamar**) | 422 | `MODELO_NAO_LIBERADO` | "Esta plataforma só emite NF-e (modelo 55) por enquanto." | `{ "modelo": 65 }` |
| `ambiente` fora de `FISCAL_AMBIENTES_LIBERADOS` (**sem chamar**) | 422 | `AMBIENTE_NAO_LIBERADO` | "Esta plataforma só emite em homologação por enquanto." | `{ "ambiente": 1, "liberados": [2] }` |
| NotaBig `422` com `camada: "conta"` ou `"regras"`, ou só `message`/`errors` | 422 | `NOTA_RECUSADA_NA_CONFERENCIA` | "A nota não passou na conferência da NotaBig." | §4.3 |
| NotaBig `404` | 503 | `NOTABIG_CONFIGURACAO_INVALIDA` | tabela comum (`POST` não procura recurso) | |
| NotaBig `403` | 503 | `NOTABIG_SEM_PERMISSAO` | tabela comum | `{ "permissao": "nfe:emitir", ... }` |
| 401, 429, tempo esgotado, resposta inesperada | tabela comum | | | |

### 4.3. `detalhes` da recusa na conferência

Nomes da NotaBig (regra de ouro, DV-03); só o conjunto da camada que falhou vem preenchido, os outros vêm vazios (`[]` ou `null`):

```json
{
  "erro": {
    "codigo": "NOTA_RECUSADA_NA_CONFERENCIA",
    "mensagem": "A nota não passou na conferência da NotaBig.",
    "detalhes": {
      "camada": "conta",
      "message": "<texto da NotaBig>",
      "campos": { "items.0.ncm": ["<texto>"] },
      "divergencias": [ { "...": "..." } ],
      "problemas": [],
      "totais": { "...": "..." },
      "id_da_requisicao": "<uuid>"
    }
  }
}
```

- `campos` é o `errors` da NotaBig com outro nome (como no `09` §5.1). 422 só com `errors` e sem `camada` → `camada: null`.
- `detalhes` é **objeto**, não a lista de campos que a regra [`api-contract`](../../rules/api-contract.md) §5 prevê para o 422: divergência DV-04, decisão pendente do usuário.

### 4.4. Tabela de status

| Status | Quando |
|:------:|--------|
| 200 | `confere: true` |
| 401 / 403 | Guard da plataforma |
| 422 | `ENTRADA_INVALIDA`, `MODELO_NAO_LIBERADO`, `AMBIENTE_NAO_LIBERADO`, `NOTA_RECUSADA_NA_CONFERENCIA` |
| 429 | `NOTABIG_LIMITE_DE_PEDIDOS` |
| 503 | `NOTABIG_*` da tabela comum |

> **E se a NotaBig responder 200 com `confere: false`?** O `09` só descreve `confere` verdadeiro no 200 e a recusa no 422. **Premissa:** repassar o 200 como veio (o admin vê `confere: false`). Conferir no OpenAPI na implementação (lacuna DV-32).

## 5. Dados e eventos

Nenhum. A conferência não grava registro (`09` §5.1).

## 6. Especificação técnica

### 6.1. Domínio

```ts
// dominio/tipo-documento.ts
// Os dois documentos que a NotaBig emite. NFS-e não existe neste contrato (10 §1.1, item 7).
export const MODELO = { NFE: 55, NFCE: 65 } as const
export type Modelo = (typeof MODELO)[keyof typeof MODELO] // 55 | 65

// Nesta fase só a NF-e. A NFC-e entra depois mudando ESTA linha (E1: o núcleo já recebe o modelo).
export const MODELOS_LIBERADOS: readonly Modelo[] = [MODELO.NFE]

export function exigirModeloLiberado(modelo: Modelo): void {
  if (!MODELOS_LIBERADOS.includes(modelo)) throw modeloNaoLiberado(modelo) // 422 MODELO_NAO_LIBERADO
}
```

```ts
// dominio/ambiente.ts
// 1 = produção (nota de verdade), 2 = homologação (teste). Vai em CADA pedido à NotaBig.
export type Ambiente = 1 | 2

// Os liberados vêm da configuração (FISCAL_AMBIENTES_LIBERADOS, padrão só 2).
// Segurança dupla: o servidor de teste da NotaBig já trava a produção; nós travamos antes de chamar.
export function exigirAmbienteLiberado(ambiente: Ambiente, liberados: readonly Ambiente[]): void {
  if (!liberados.includes(ambiente)) throw ambienteNaoLiberado(ambiente, liberados) // 422 AMBIENTE_NAO_LIBERADO
}
```

```ts
// dominio/referencia.ts
// A "ref" é o NOSSO identificador da nota na NotaBig: única por CNPJ. Repetir a mesma ref
// devolve a mesma nota (idempotência), sem ir de novo à Sefaz.
export const TAMANHO_MAXIMO_DA_REF = 60

export function ehReferenciaValida(ref: unknown): ref is string {
  return typeof ref === 'string' && ref.length >= 1 && ref.length <= TAMANHO_MAXIMO_DA_REF
}
```

> **Prefixo de `ref` em homologação (DV-20):** o `10` (P20) registra que a NotaBig definiu um **prefixo de `ref`** para o ambiente de teste, mas o `09` não diz qual. Esta spec **não** valida prefixo. Antes do teste real, conferir no OpenAPI e usar refs com o prefixo certo; se for obrigatório, a NotaBig recusa com 422.
>
> **Caracteres da `ref`:** o `09` só limita o tamanho. Nesta spec qualquer caractere passa; na rota `GET` da FIS-04 a `ref` vai no caminho e é codificada (`encodeURIComponent`).

### 6.2. Porta (`aplicacao/portas/emissor-fiscal.ts`)

```ts
// A ÚNICA porta de saída para a NotaBig na emissão. Hoje: conferir (esta spec);
// a FIS-04 acrescenta emitir e consultar; cancelar, inutilizar e carta de correção vêm depois (09 §6).
import type { Contexto } from './consulta-do-token'

// O pedido de nota como a NotaBig recebe. Só tipamos o que a plataforma confere;
// o resto passa adiante sem mexer (o OpenAPI diz que nada é descartado).
export type PedidoDeNota = {
  ref?: string               // obrigatória na emissão, opcional na conferência
  ambiente: 1 | 2
  modelo: 55 | 65
  numero: number
  serie: number
  emitente: { cnpj: string; [campo: string]: unknown }
  [campo: string]: unknown
}

// O resultado da conferência, nomes da NotaBig.
export type Conferencia = {
  confere: boolean
  modelo: number
  chave: string
  xml: string                // nota SEM assinatura; nunca vai para o log
  [campo: string]: unknown   // itens, totais e o que mais vier
}

export interface EmissorFiscal {
  // Não grava, não reserva número, não vai à Sefaz. Lança ErroDoProvedor se a NotaBig recusar.
  conferir(p: Contexto & { pedido: PedidoDeNota }): Promise<Conferencia>
}
```

### 6.3. Caso de uso (`aplicacao/conferir-nota.ts`)

Nesta ordem:

1. `exigirNotabigConfigurada(opcoes)`.
2. `exigirModeloLiberado(pedido.modelo)` → 422 sem chamar.
3. `exigirAmbienteLiberado(pedido.ambiente, opcoes.ambientesLiberados)` → 422 sem chamar (decisão D-1: o `09` não diz se a conferência confere o ambiente).
4. `emissor.conferir({ ...contexto, pedido })`.
5. Erro `ErroDoProvedor`:
   - `RECUSADO_ANTES_DA_SEFAZ` → `notaRecusadaNaConferencia(erro)` (§4.3);
   - `RECUSADO_PELA_SEFAZ` ou `EM_ANDAMENTO` (não deveriam vir na conferência) → `NOTABIG_RESPOSTA_INESPERADA` (503) e `error` no log;
   - demais → `traduzirErroDoProvedor(erro, { quando404: 'CONFIGURACAO_INVALIDA', permissao: 'nfe:emitir' })`.
6. Devolve a `Conferencia` como veio.

### 6.4. Adaptador e mappers

- `EmissorNotabig.conferir`: `POST /nfe/conferir` com o pedido **inteiro** (campos extras incluídos); `rotaParaOLog: '/nfe/conferir'`; `extrasDoLog: { cnpj: pedido.emitente.cnpj, ref, modelo, ambiente }` (CNPJ mascarado pelo cliente). Nunca o corpo nem o `xml`.
- `mapper-erros.ts`, acréscimo para o 422:

| Corpo do 422 | Desfecho | `detalhes` do `ErroDoProvedor` |
|--------------|----------|--------------------------------|
| `camada: "conta"` | `RECUSADO_ANTES_DA_SEFAZ` | `{ camada, message, errors, divergencias, totais }` |
| `camada: "regras"` | `RECUSADO_ANTES_DA_SEFAZ` | `{ camada, message, errors, problemas }` |
| sem `camada`, com `errors` | `RECUSADO_ANTES_DA_SEFAZ` | `{ camada: null, message, errors }` |
| `camada: "sefaz"` | `RECUSADO_PELA_SEFAZ` (tratado na FIS-04) | `{ camada, codigo_sefaz, motivo, nota }` |

- `mapper-resposta.ts`, formato da conferência:

```ts
// Mínimo que esperamos da conferência; o resto (itens, totais...) passa como veio.
const respostaDaConferencia = z.looseObject({
  confere: z.boolean(),
  modelo: z.number().int(),
  chave: z.string(),
  xml: z.string(),
})
```

### 6.5. Formato do pedido (`http/esquemas.ts`)

Objetivo: barrar localmente o que **com certeza** está errado, com **todos** os campos de uma vez, e deixar o resto para a NotaBig.

| Campo | Regra local |
|-------|-------------|
| `ref` | Opcional aqui (obrigatória na FIS-04); se vier, texto de 1 a 60 caracteres |
| `ambiente` | Obrigatório; inteiro `1` ou `2` (outro valor → `ENTRADA_INVALIDA`) |
| `modelo` | Obrigatório; inteiro `55` ou `65` (outro valor → `ENTRADA_INVALIDA`; `65` passa aqui e cai no `MODELO_NAO_LIBERADO` do caso de uso) |
| `numero`, `serie` | Obrigatórios; inteiros positivos (premissa DV-14: são o número e a série **da nota**, inteiros como na resposta `Nota` da NotaBig) |
| `natureza_operacao` | Obrigatório; texto não vazio |
| `consumidor_final`, `presenca_comprador`, `modalidade_frete` | Obrigatórios: **só presença** (diferente de `null`/ausente). O tipo fica com a NotaBig, porque o `09` não diz qual é (lacuna N8) |
| `emitente` | Obrigatório; objeto com `cnpj` (14 dígitos, **texto**), `razao_social` (texto), `inscricao_estadual` (**texto**), `codigo_regime_tributario` (presença) e `endereco` (objeto) |
| `emitente.endereco.cep`, `emitente.endereco.numero` | Se vierem, **texto** (número JSON perde o zero à esquerda) |
| `destinatario` | Obrigatório quando `modelo` = 55; objeto. Se trouxer `cnpj`, `cpf`, `inscricao_estadual`, `endereco.cep` ou `endereco.numero`, são **texto**; `cnpj` com 14 dígitos |
| `items` | Obrigatório; lista com ao menos 1 item (o conteúdo de cada item fica com a NotaBig) |
| `formas_pagamento` | Obrigatório; lista com ao menos 1 forma |
| Qualquer outro campo | Passa sem alteração (`z.looseObject` em todos os níveis) |

Mensagens:

- campo faltando: "Campo obrigatório.";
- número onde devia ser texto: "O CNPJ deve ser enviado entre aspas." (e "A inscrição estadual deve ser enviada entre aspas.", "O CEP deve ser enviado entre aspas.", "O número do endereço deve ser enviado entre aspas.");
- `ref`: "A ref deve ter de 1 a 60 caracteres.";
- `ambiente`: "O ambiente deve ser 1 (produção) ou 2 (homologação).";
- `modelo`: "O modelo deve ser 55 (NF-e) ou 65 (NFC-e).";
- listas vazias: "Informe ao menos um item." / "Informe ao menos uma forma de pagamento.".

```ts
// Texto que NÃO pode chegar como número: se vier 11222333000181 (número), a mensagem explica o porquê.
const textoNaoNumero = (mensagem: string) =>
  z.unknown().superRefine((valor, contexto) => {
    if (typeof valor !== 'string') contexto.addIssue({ code: 'custom', message: mensagem })
  }) as unknown as z.ZodType<string>

// Presença obrigatória, sem dizer o tipo (o tipo é da NotaBig: lacuna N8).
const presente = z.unknown().refine(valor => valor !== undefined && valor !== null, 'Campo obrigatório.')
```

O formato exato de cada esquema (aninhamento, `superRefine` para o `destinatario` condicional) segue esta tabela; os casos da §10.5 são a referência do comportamento.

## 7. Decisões desta spec

| # | Decisão | Motivo | Alternativa descartada |
|---|---------|--------|------------------------|
| D-1 | A conferência também recusa `modelo` 65 e `ambiente` não liberado, sem chamar | O `09` só lista essas travas na emissão (DV-21). Mesmas regras nas duas rotas: o que passa na conferência pode ser emitido | Deixar a NotaBig decidir na conferência (resultado diferente da emissão) |
| D-2 | `consumidor_final`, `presenca_comprador`, `modalidade_frete` e `codigo_regime_tributario` só têm presença conferida | O tipo não está no `09` e o OpenAPI não está no repositório (N8). Inventar o tipo poderia barrar nota válida | Exigir número inteiro |
| D-3 | `numero` e `serie` do topo são inteiros; "`numero` é texto" do `09` §4.2 vale para o **número do endereço** | A `Nota` da NotaBig devolve `numero: number` e a FIS-04 grava `Int` (DV-14). **Confirmar no OpenAPI** | Ler o `09` ao pé da letra (o número da nota viraria texto) |
| D-4 | 200 com `confere: false` é repassado | Premissa até conferir o OpenAPI (DV-32) | Transformar em 422 |
| D-5 | `detalhes` em objeto (§4.3) | Proposta do `09`; contraria a `api-contract` §5 (DV-04, pendente) | Achatar em lista de campos (perde `divergencias` e `totais`) |

## 8. Ajustes em outras specs

Nenhum.

## 9. Critérios de aceite

Reaproveitam e refinam os do `09` §5.1.

- [ ] 1. Corpo válido devolve **200** com `confere: true`, os campos da NotaBig (inclusive os extras) e **não cria registro** (a porta de registro nem existe nesta spec; na FIS-04, teste de regressão confere zero gravações).
- [ ] 2. Divergência de conta e problema de regra viram **422 `NOTA_RECUSADA_NA_CONFERENCIA`** com `camada` e o conjunto certo preenchido (§4.3); 422 só com `errors` vira `camada: null`.
- [ ] 3. Corpo sem `emitente` é barrado localmente com a **lista** de campos; corpo sem `emitente`, sem `items` e com `ambiente: 3` devolve **os três** problemas na mesma resposta; a NotaBig não é chamada.
- [ ] 4. `emitente.cnpj`, `emitente.inscricao_estadual`, `emitente.endereco.cep` ou `emitente.endereco.numero` como número JSON: 422 com a mensagem "entre aspas" do campo.
- [ ] 5. `modelo: 65` → 422 `MODELO_NAO_LIBERADO`; `ambiente: 1` com o padrão → 422 `AMBIENTE_NAO_LIBERADO`; os dois **sem chamar** a NotaBig. Com `FISCAL_AMBIENTES_LIBERADOS=1,2`, `ambiente: 1` chama.
- [ ] 6. `modelo: 55` sem `destinatario` → 422 `ENTRADA_INVALIDA` (campo `destinatario`).
- [ ] 7. O `xml`, o corpo da nota e os dados do destinatário **não** aparecem no log capturado; o CNPJ aparece só mascarado.
- [ ] 8. Contra o servidor HTTP falso: 401, 403 (`nfe:emitir`), 404 (configuração inválida), 429 e tempo esgotado → códigos da tabela comum; **uma** chamada só por pedido (sem retentativa).
- [ ] 9. Sem token 401; não admin 403; NotaBig não configurada 503 `NOTABIG_NAO_CONFIGURADA`.
- [ ] 10. `openapi.json` com a rota; `typecheck`, `fronteiras` e testes verdes.
- [ ] 11. **Teste real em homologação** (com o usuário, `ambiente: 2`, refs com o prefixo de teste): um corpo correto devolve `confere: true`; um corpo com total errado devolve `camada: "conta"`. Marcado para a skill `verify`.

## 10. Casos de teste

Sem banco e sem rede (servidor HTTP falso em `127.0.0.1`).

### 10.1. `testes/referencia.test.ts`

1. 1 e 60 caracteres → válida; vazia e 61 → inválida; número → inválida.

### 10.2. `testes/tipo-documento.test.ts` e `testes/ambiente.test.ts`

1. 55 liberado; 65 → `MODELO_NAO_LIBERADO` com `detalhes.modelo`.
2. Liberados `[2]`: 2 passa, 1 → `AMBIENTE_NAO_LIBERADO` com `liberados`; liberados `[1, 2]`: os dois passam.

### 10.3. `testes/conferir-nota.test.ts` (emissor em memória)

1. Sucesso → a `Conferencia` como a porta devolveu.
2. Modelo 65 e ambiente 1 → erro e **zero** chamadas à porta.
3. NotaBig não configurada → `NOTABIG_NAO_CONFIGURADA`, zero chamadas.
4. `ErroDoProvedor` `RECUSADO_ANTES_DA_SEFAZ` camada `conta` e `regras` → `NOTA_RECUSADA_NA_CONFERENCIA` com os `detalhes` da §4.3 e o `id_da_requisicao`.
5. `RECUSADO_PELA_SEFAZ` → `NOTABIG_RESPOSTA_INESPERADA`.
6. 401, 403 (`nfe:emitir`), 404, 429, `INCERTO` → tabela comum.

### 10.4. `testes/emissor-notabig.test.ts` (parte `conferir`; servidor HTTP falso)

1. O servidor recebe o pedido **inteiro**, com um campo extra inventado (`campo_futuro`) preservado.
2. 200 → `Conferencia`; 200 sem `xml` → `INCERTO` (resposta inesperada).
3. 422 `conta`, 422 `regras`, 422 só `errors` → desfechos e `detalhes` da tabela §6.4.
4. 401, 403, 404, 429, 500, tempo esgotado.
5. Log: `rota: '/nfe/conferir'`, CNPJ mascarado, sem `xml`, sem `items`, sem `destinatario`.

### 10.5. `testes/rotas-v2.test.ts` (acréscimos; formato do pedido)

1. Corpo do exemplo §4.1 → 200.
2. Cada linha da tabela §6.5 quebrada uma por vez → 422 com o `campo` e a mensagem certos.
3. Três erros ao mesmo tempo → três itens em `detalhes`.
4. `ref` ausente → passa (opcional na conferência).
5. Campo extra no topo, no `emitente` e dentro de um item → chegam à porta em memória.
6. Sem token 401; não admin 403.
