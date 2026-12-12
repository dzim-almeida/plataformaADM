# Fiscal 02 — Certificado A1: enviar (`POST /v2/fiscal/certificados`) e conferir (`GET /v2/fiscal/certificados/{cnpj}`)

| Campo        | Valor |
|--------------|-------|
| Status       | Backlog |
| Lugar        | Sistema novo (`apps/api/src/modulos/fiscal/`) |
| Fase         | 3 · Fiscal, construção antecipada (mesmo pré-requisito P-1 da [FIS-01](./SPEC-01-BASE-FISCAL.md) §2.1) |
| Dependências | [FIS-01](./SPEC-01-BASE-FISCAL.md) (configuração, cliente HTTP, erros); para o **teste real**: token com `certificados:gerir` (N3) e um `.pfx` de teste que ainda não esteja no cofre (N10) |
| Bloqueia     | — (a [FIS-04](./SPEC-04-EMISSAO-CONSULTA-FISCAL.md) precisa de certificado no cofre para emitir, mas não depende do código desta spec) |
| Referência   | Plano [`09`](../../../docs/fiscal-v2/09-plano-primeira-entrega-notabig.md) §1.1 (F1), §1.4 (E3, D4), §3 inteira; [`10`](../../../docs/fiscal-v2/10-pendencias-e-divergencias-notabig.md) §4 (N1, N3, N9, N10) e §5 (U7) |

## 1. Objetivo

Enviar o certificado A1 de um CNPJ para o **cofre da NotaBig** e conferir o certificado **ativo** de um CNPJ, seguindo a arquitetura do módulo: **rota → caso de uso → porta `CofreDeCertificados` → adaptador da NotaBig**. A resposta sai com **os mesmos campos da NotaBig** e um `aviso` nosso quando o certificado está perto de vencer.

## 2. Escopo

**Dentro do escopo**

- `POST /v2/fiscal/certificados` (enviar) e `GET /v2/fiscal/certificados/{cnpj}` (conferir), só admin.
- Validação de **formato** antes de chamar a NotaBig: CNPJ, base64, tamanho e senha (D4: **não** abrimos o `.pfx`).
- Classe `Segredo`, que esconde o certificado e a senha de logs e de `console.log`.
- `aviso` de vencimento do certificado (E3: a NotaBig decide se vale; nós só montamos o texto).

**Fora do escopo**

| Item | Onde |
|------|------|
| `DELETE /certificados/{cnpj}` (revogar) | `09` §6: irreversível (o mesmo `.pfx` não entra de novo); plano futuro, com confirmação explícita |
| Guardar o certificado, a senha ou uma tabela de certificados | Não existe: o cofre é da NotaBig (`09` §3.4). A trilha é o log |
| Ler a validade do `.pfx` localmente | Descartado (D4) |
| Tela do painel | Fora da série |

## 3. Arquivos afetados

| Arquivo | Ação | O quê |
|---------|------|-------|
| `modulos/fiscal/dominio/cnpj.ts` | criar | Regra do CNPJ (§6.1) |
| `modulos/fiscal/dominio/aviso-de-vencimento.ts` | alterar | Acrescenta `avisoDoCertificado` (§6.4) |
| `modulos/fiscal/dominio/erros.ts` | alterar | `certificadoRecusado`, `certificadoNaoEncontrado` (§4.3) |
| `modulos/fiscal/aplicacao/portas/cofre-de-certificados.ts` | criar | `Segredo`, `CertificadoAtivo`, `CofreDeCertificados` (§6.2) |
| `modulos/fiscal/aplicacao/certificado/cadastrar-certificado.ts` | criar | Enviar (§6.3) |
| `modulos/fiscal/aplicacao/certificado/conferir-certificado.ts` | criar | Conferir (§6.3) |
| `modulos/fiscal/infra/notabig/cofre-notabig.ts` | criar | Implementa a porta (§6.5) |
| `modulos/fiscal/infra/notabig/mapper-resposta.ts` | alterar | Formato do certificado (§6.5) |
| `modulos/fiscal/http/certificados.controller.ts` | criar | As duas rotas (§6.6) |
| `modulos/fiscal/http/esquemas.ts` | alterar | Entrada e saída das duas rotas (§6.6) |
| `modulos/fiscal/fiscal.module.ts` | alterar | Registrar porta, casos de uso e controller |
| `modulos/fiscal/testes/cnpj.test.ts`, `cadastrar-certificado.test.ts`, `conferir-certificado.test.ts`, `cofre-notabig.test.ts`, `em-memoria/cofre-em-memoria.ts` | criar | §10 |
| `modulos/fiscal/testes/aviso-de-vencimento.test.ts`, `mapper-resposta.test.ts`, `rotas-v2.test.ts` | alterar | §10 |
| `apps/api/openapi.json` | alterar | Regerado no mesmo commit |

Todos dentro do módulo, menos o `openapi.json` (gerado).

## 4. Contrato da API

### 4.1. `POST /v2/fiscal/certificados` (enviar)

| Item | Valor |
|------|-------|
| Quem chama | Painel administrativo (ou teste) · `@RotaDoAdmin()` |
| NotaBig | `POST /certificados` (permissão `certificados:gerir`) |
| Sucesso | **201** |

Entrada (mesmos nomes do `CadastroCertificado` da NotaBig):

```json
{ "cnpj": "11222333000181", "certificado": "<conteúdo do .pfx em base64>", "senha": "<senha do A1>" }
```

| Campo | Regra local (antes de chamar a NotaBig) | Mensagem em `detalhes[].mensagem` |
|-------|------------------------------------------|-----------------------------------|
| `cnpj` | Texto (entre aspas) com exatamente 14 dígitos | "O CNPJ deve ter 14 dígitos e ser enviado entre aspas." |
| `certificado` | Base64 válido (alfabeto `A-Z a-z 0-9 + /`, `=` só no fim, tamanho múltiplo de 4, não vazio) | "O certificado deve ser o arquivo .pfx em base64." |
| `certificado` | Decodificado, **no máximo 51.200 bytes** (50 KB, premissa N9) | "O arquivo do certificado passa de 50 KB." |
| `senha` | Texto com 1 a 256 caracteres | "Informe a senha do certificado." |

Saída (`data` = a resposta da NotaBig, sem alteração; o arquivo e a senha **nunca** voltam), mais o `aviso`:

```json
{
  "data": {
    "cnpj": "11222333000181",
    "titular": "EMPRESA EXEMPLO LTDA:11222333000181",
    "numero_serie": "0a1b2c3d4e5f",
    "impressao_digital": "<sha256 em 64 caracteres hexadecimais>",
    "valido_de": "2026-01-10T00:00:00-03:00",
    "valido_ate": "2027-01-10T23:59:59-03:00",
    "vence_em_dias": 29,
    "aviso": "O certificado vence em 29 dias. Providencie a renovação."
  }
}
```

### 4.2. `GET /v2/fiscal/certificados/{cnpj}` (conferir)

| Item | Valor |
|------|-------|
| Quem chama | Admin · `@RotaDoAdmin()` |
| NotaBig | `GET /certificados/{cnpj}` (`certificados:gerir`) |
| Entrada | `cnpj` no caminho: 14 dígitos (mesma regra e mensagem do `POST`) |
| Sucesso | **200**, mesmo formato do `POST` |

### 4.3. Erros (acrescentam à tabela comum da [FIS-01 §4.2](./SPEC-01-BASE-FISCAL.md#42-tradução-comum-dos-erros-da-notabig-vale-para-todas-as-rotas-do-módulo))

| Situação | Rota | Status | `codigo` | `mensagem` | `detalhes` |
|----------|------|:------:|----------|------------|------------|
| Formato inválido (tabela 4.1), **sem chamar a NotaBig** | as duas | 422 | `ENTRADA_INVALIDA` | "Alguns campos estão inválidos." (pipe Zod da plataforma) | `[{ "campo": "certificado", "mensagem": "O arquivo do certificado passa de 50 KB." }]` |
| NotaBig `422` (senha errada, não é `.pfx`, CNPJ diferente, vencido, ainda não vale, já cadastrado, acima de 50 KB) | `POST` | 422 | `CERTIFICADO_RECUSADO` | O **texto da NotaBig** (`message`), sem tradução (N1: não há código estável) | `{ "message": "<texto>", "errors": { ... } \| null, "id_da_requisicao": "<uuid>" }` |
| NotaBig `404` | `POST` | 503 | `NOTABIG_CONFIGURACAO_INVALIDA` | tabela comum | tabela comum |
| NotaBig `404` | `GET` | 404 | `CERTIFICADO_NAO_ENCONTRADO` | "Não há certificado ativo para este CNPJ." | `{ "id_da_requisicao": "<uuid>", "dica": "Se GET /v2/fiscal/eu também responder NOTABIG_CONFIGURACAO_INVALIDA, o problema é a chave de teste." }` |
| NotaBig `403` | as duas | 503 | `NOTABIG_SEM_PERMISSAO` | tabela comum | `{ "permissao": "certificados:gerir", ... }` |
| Tempo esgotado, rede ou `5xx` | `POST` | 503 | `NOTABIG_SEM_RESPOSTA` | "Sem resposta da NotaBig. **Antes de reenviar, consulte o certificado**: ele pode ter sido cadastrado." | tabela comum |
| Tempo esgotado, rede ou `5xx` | `GET` | 503 | `NOTABIG_SEM_RESPOSTA` | texto padrão da tabela comum | tabela comum |
| 401, 429, resposta inesperada | as duas | tabela comum | | | |

> **Armadilha (`09` §3.3):** a NotaBig recusa o mesmo `.pfx` pela segunda vez ("já cadastrado antes", mesmo revogado). Se o `POST` esgotar o tempo e a NotaBig tiver gravado, o reenvio volta como `422` **sem distinguir** de "senha errada". Por isso a mensagem do tempo esgotado manda **consultar antes**. A solução definitiva é a NotaBig mandar um código por causa (N1).

### 4.4. Tabela de status das duas rotas

| Status | `POST` | `GET` |
|:------:|--------|-------|
| 200 | — | Certificado ativo |
| 201 | Certificado aceito | — |
| 401 / 403 | Guard da plataforma (sem token / não admin) | idem |
| 404 | — | `CERTIFICADO_NAO_ENCONTRADO` |
| 422 | `ENTRADA_INVALIDA`, `CERTIFICADO_RECUSADO` | `ENTRADA_INVALIDA` |
| 429 | `NOTABIG_LIMITE_DE_PEDIDOS` | idem |
| 503 | `NOTABIG_*` da tabela comum | idem |

## 5. Dados e eventos

Nenhuma tabela (o cofre é da NotaBig) e nenhum evento. A trilha de auditoria é a linha de log da chamada (§6.7).

## 6. Especificação técnica

### 6.1. `dominio/cnpj.ts`

```ts
// Regra do CNPJ nesta fase: 14 DÍGITOS, sempre como TEXTO.
// Por que texto: como número JSON, "01234567000189" perde o zero da frente e vira outro CNPJ.
// Não conferimos os dígitos verificadores (D4: quem valida de verdade é a NotaBig).
export const PADRAO_DO_CNPJ = /^\d{14}$/

export function ehCnpjValido(valor: unknown): valor is string {
  return typeof valor === 'string' && PADRAO_DO_CNPJ.test(valor)
}
```

> **CNPJ alfanumérico (DV-23):** a Receita Federal passou a emitir CNPJ com letras nas 12 primeiras posições a partir de julho de 2026 (conferir a norma vigente antes de implementar). A regra acima recusa esse formato. **Premissa:** manter "14 dígitos" nesta fase (como o `09`) e perguntar à NotaBig se ela aceita o formato novo. Trocar a regra depois é mexer só neste arquivo.

### 6.2. Porta (`aplicacao/portas/cofre-de-certificados.ts`)

Correção em relação ao trecho do `09` §3.2 (DV-08): no Node, `console.log(objeto)` **não** chama `toString()` nem `toJSON()`; ele usa o `util.inspect`, que mostraria o campo `valor`. A versão abaixo guarda o valor num **campo privado de verdade** (`#valor`, que o `inspect` não mostra) e ainda define o `inspect` personalizado.

```ts
// aplicacao/portas/cofre-de-certificados.ts
// Contrato para guardar e consultar certificados A1. Quem sabe falar com a NotaBig é a infra.
import type { Contexto } from './consulta-do-token'

// Símbolo que o Node procura para saber "como mostrar este objeto no console.log".
const MOSTRAR_NO_CONSOLE = Symbol.for('nodejs.util.inspect.custom')

// Um "segredo" nunca aparece: nem em JSON.stringify, nem em console.log, nem em `${texto}`.
export class Segredo {
  // "#" = campo privado de verdade: nem o console.log consegue enxergar.
  readonly #valor: string
  constructor(valor: string) { this.#valor = valor }
  revelar(): string { return this.#valor } // só o adaptador da NotaBig chama, ao montar o JSON do pedido
  toJSON() { return '[oculto]' }           // JSON.stringify(segredo) → "[oculto]"
  toString() { return '[oculto]' }         // `${segredo}` → "[oculto]"
  [MOSTRAR_NO_CONSOLE]() { return '[oculto]' } // console.log(segredo) → [oculto]
}

// O certificado como a NotaBig descreve. Nomes iguais aos dela, de propósito (09 §1.1).
export type CertificadoAtivo = {
  cnpj: string
  titular: string
  numero_serie: string
  impressao_digital: string
  valido_de: string        // ISO 8601
  valido_ate: string       // ISO 8601
  vence_em_dias: number    // calculado pela NotaBig; pode ser negativo? (N9, em aberto)
  [campoNovo: string]: unknown // campos que a NotaBig acrescentar passam adiante
}

export interface CofreDeCertificados {
  // Envia (ou troca, numa renovação). Lança ErroDoProvedor se a NotaBig recusar.
  cadastrar(p: Contexto & { cnpj: string; certificado: Segredo; senha: Segredo }): Promise<CertificadoAtivo>
  // Devolve null quando a NotaBig responde 404 (não há certificado ativo para o CNPJ).
  buscarAtivo(p: Contexto & { cnpj: string }): Promise<CertificadoAtivo | null>
}
```

### 6.3. Casos de uso (`aplicacao/certificado/`)

**`cadastrar-certificado.ts`**, nesta ordem (refina o `09` §3.2):

1. `exigirNotabigConfigurada(opcoes)` (FIS-01 §6.2).
2. O formato já foi validado pelo Zod do controller (§6.6); o caso de uso confere de novo **só** o CNPJ com `ehCnpjValido` (defesa: o caso de uso pode ser chamado por outro lugar no futuro).
3. Embrulha `certificado` e `senha` em `Segredo` (se ainda não vierem embrulhados).
4. Chama `cofre.cadastrar(...)`.
5. Erro `ErroDoProvedor`:
   - `RECUSADO_ANTES_DA_SEFAZ` (422) → `certificadoRecusado(erro)`: 422 `CERTIFICADO_RECUSADO` com o texto da NotaBig;
   - demais → `traduzirErroDoProvedor(erro, { quando404: 'CONFIGURACAO_INVALIDA', permissao: 'certificados:gerir', mensagemSemResposta: 'Sem resposta da NotaBig. Antes de reenviar, consulte o certificado: ele pode ter sido cadastrado.' })`.
6. Devolve o certificado com o `aviso` (§6.4), quando houver.

**`conferir-certificado.ts`**:

1. `exigirNotabigConfigurada(opcoes)`.
2. `cofre.buscarAtivo(...)`. `null` → 404 `CERTIFICADO_NAO_ENCONTRADO` (com a `dica` da tabela 4.3).
3. Erro → `traduzirErroDoProvedor(erro, { quando404: certificadoNaoEncontrado(id), permissao: 'certificados:gerir' })` (o adaptador já transforma 404 em `null`; a linha cobre o caso de o desfecho chegar mesmo assim).
4. Devolve o certificado com o `aviso`, quando houver.

### 6.4. Aviso do certificado (`dominio/aviso-de-vencimento.ts`)

Usa o `vence_em_dias` **da NotaBig** (não precisa de relógio). Limite: `FISCAL_AVISO_VENCIMENTO_DIAS` (padrão 30, U7).

| `vence_em_dias` | `aviso` |
|-----------------|---------|
| maior que o limite | ausente |
| de 2 até o limite | "O certificado vence em N dias. Providencie a renovação." |
| 1 | "O certificado vence em 1 dia. Providencie a renovação." |
| 0 | "O certificado vence hoje. Providencie a renovação." |
| negativo (premissa N9: a NotaBig devolveria 200 com valor negativo) | "O certificado venceu há N dias. Envie um certificado novo." (N sem sinal; 1 → "há 1 dia") |

### 6.5. Adaptador (`infra/notabig/cofre-notabig.ts`) e formato da resposta

- `cadastrar`: `POST /certificados` com `{ cnpj, certificado: certificado.revelar(), senha: senha.revelar() }`; `rotaParaOLog: '/certificados'`; `extrasDoLog: { cnpj }` (mascarado pelo cliente) e, no sucesso, `valido_ate`.
- `buscarAtivo`: `GET /certificados/{cnpj}`; `rotaParaOLog: '/certificados/{cnpj}'`; status 404 → `null`.
- Status não 2xx → `mapper-erros` (FIS-01 §6.5): o 422 do certificado é `RECUSADO_ANTES_DA_SEFAZ`.
- Resposta 2xx conferida por `mapper-resposta.ts`:

```ts
// O formato mínimo do certificado que a NotaBig devolve. Campos novos passam ("loose").
const respostaDoCertificado = z.looseObject({
  cnpj: z.string(),
  titular: z.string(),
  numero_serie: z.string(),
  impressao_digital: z.string(),
  valido_de: z.iso.datetime({ offset: true }),
  valido_ate: z.iso.datetime({ offset: true }),
  vence_em_dias: z.number().int(),
})
```

- **Defesa extra:** antes de devolver, o adaptador apaga as chaves `certificado` e `senha` do objeto, se a NotaBig um dia as devolver (o schema "solto" deixaria passar).

### 6.6. HTTP (`http/certificados.controller.ts` e `esquemas.ts`)

```ts
@ApiTags('fiscal (painel)')
@Controller('v2/fiscal/certificados')
export class CertificadosController {
  constructor(
    private readonly cadastrar: CadastrarCertificado,
    private readonly conferir: ConferirCertificado,
  ) {}

  @Post()
  @RotaDoAdmin()
  @RespostaV2(respostaDoCertificado, 'CertificadoAtivo', 201) // POST que cria → 201
  enviar(@Req() req: Request, @Body() corpo: EnvioDeCertificadoDto) {
    // O pipe Zod já recusou CNPJ, base64, tamanho e senha inválidos (422) — a NotaBig nem foi chamada.
    return this.cadastrar.executar({
      idDaRequisicao: idParaANotabig(req.requisicaoId), // UUID para o X-Request-Id
      quem: req.admin?.userId ?? null,                  // quem enviou, para a trilha no log
      cnpj: corpo.cnpj,
      certificado: new Segredo(corpo.certificado),      // embrulha JÁ no controller: nada depois daqui vê o texto
      senha: new Segredo(corpo.senha),
    })
  }

  @Get(':cnpj')
  @RotaDoAdmin()
  @RespostaV2(respostaDoCertificado, 'CertificadoAtivo')
  consultar(@Req() req: Request, @Param() parametros: ParametroDoCnpjDto) {
    return this.conferir.executar({ idDaRequisicao: idParaANotabig(req.requisicaoId), quem: req.admin?.userId ?? null, cnpj: parametros.cnpj })
  }
}
```

Esquema de entrada (trecho):

```ts
// Base64 "de verdade": só o alfabeto do base64, "=" só no fim e tamanho múltiplo de 4.
const BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/
const LIMITE_DO_PFX = 51_200 // 50 KB do ARQUIVO (premissa N9)

// Quantos bytes o base64 vira, sem decodificar (3 bytes a cada 4 letras, menos o "=" do fim).
const bytesDecodificados = (b64: string) => (b64.length / 4) * 3 - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0)

export const envioDeCertificado = z.object({
  cnpj: z.string({ error: 'O CNPJ deve ter 14 dígitos e ser enviado entre aspas.' })
    .regex(PADRAO_DO_CNPJ, 'O CNPJ deve ter 14 dígitos e ser enviado entre aspas.'),
  certificado: z.string({ error: 'O certificado deve ser o arquivo .pfx em base64.' })
    .min(4, 'O certificado deve ser o arquivo .pfx em base64.')
    .regex(BASE64, 'O certificado deve ser o arquivo .pfx em base64.')
    .refine(b64 => bytesDecodificados(b64) <= LIMITE_DO_PFX, 'O arquivo do certificado passa de 50 KB.'),
  senha: z.string({ error: 'Informe a senha do certificado.' })
    .min(1, 'Informe a senha do certificado.').max(256, 'Informe a senha do certificado.'),
})
```

**Limite de corpo:** o Express do Nest aceita até **100 KB** de JSON por padrão. Um `.pfx` de 51.200 bytes vira 68.268 caracteres em base64; com CNPJ e senha, o corpo fica perto de 68,5 KB e **cabe** (`09` §3.4 pedia conferir). Não há mudança no `main.ts`. Um corpo acima de 100 KB é recusado pela plataforma antes do Zod (status 413), sem chamar a NotaBig.

### 6.7. Logs

- A linha de log da chamada (FIS-01 §6.11) leva: `rota`, `status`, `desfecho`, `requisicaoId`, `idNaNotabig`, `quem` (o admin), `cnpj` **mascarado** e, no sucesso, `valido_ate`. É a trilha de auditoria (`09` §3.4: quem, quando, CNPJ, resultado).
- **Nunca:** `certificado`, `senha`, o corpo do pedido, o token. O `09` §3.2 pede o CNPJ no log: vai mascarado (DV-07).

## 7. Decisões desta spec

| # | Decisão | Motivo | Alternativa descartada |
|---|---------|--------|------------------------|
| D-1 | "50 KB" = 51.200 bytes do **arquivo** decodificado | Premissa até a resposta da N9. Se a NotaBig medir o base64, ela recusa com 422 `CERTIFICADO_RECUSADO` e ajustamos | Medir o base64 (68% menor de arquivo aceito) |
| D-2 | `senha` de 1 a 256 caracteres | O `09` só diz "preenchida"; 256 evita corpo abusivo sem limitar senha real | Sem máximo |
| D-3 | `Segredo` com campo privado `#` e `inspect` personalizado | O trecho do `09` vazaria no `console.log` (DV-08) | Só `toJSON`/`toString` |
| D-4 | O controller embrulha em `Segredo` | O texto do certificado não passa por nenhuma camada como `string` solta | Embrulhar no caso de uso |
| D-5 | Mensagem do tempo esgotado diferente no `POST` ("consulte antes") e no `GET` | Armadilha do reenvio (§4.3) | Uma mensagem só |
| D-6 | `GET` 404 com `dica` em `detalhes` | O 404 do `GET` também pode ser chave de teste errada (`09` §3.3); a dica aponta o `/eu` | Mensagem genérica |
| D-7 | CNPJ só com dígitos (premissa DV-23) | Igual ao `09`; formato alfanumérico a confirmar com a NotaBig | Aceitar letras sem saber se a NotaBig aceita |

## 8. Ajustes em outras specs

Nenhum.

## 9. Critérios de aceite

Reaproveitam e refinam os do `09` §3.5.

- [ ] 1. Com a porta em memória, um envio válido devolve **201** com os campos da NotaBig e **sem** `certificado` nem `senha` (nem quando a porta falsa devolve essas chaves de propósito).
- [ ] 2. Base64 inválido, CNPJ de 13 dígitos, CNPJ como número JSON (`11222333000181` sem aspas), arquivo de 51.201 bytes e senha vazia: **422 `ENTRADA_INVALIDA`** apontando o campo, **sem chamar a NotaBig** (a porta em memória registra zero chamadas). Arquivo de exatamente 51.200 bytes passa.
- [ ] 3. Contra o servidor HTTP falso: `422`, `401`, `403`, `404`, `429` e tempo esgotado geram o `codigo` e o status da tabela 4.3, nas duas rotas; o 422 repete o `message` da NotaBig em `mensagem`.
- [ ] 4. Nenhum log capturado no teste contém o conteúdo de `certificado`, da `senha`, o token ou o CNPJ inteiro (teste que varre o log); `console.log(new Segredo('x'))`, `JSON.stringify` e `${}` mostram `[oculto]`.
- [ ] 5. `GET` de CNPJ sem certificado: **404 `CERTIFICADO_NAO_ENCONTRADO`**, com a `dica`.
- [ ] 6. `vence_em_dias` menor ou igual ao limite: `aviso` presente com o texto da §6.4; acima: ausente; 0 e negativo com os textos próprios.
- [ ] 7. Sem a NotaBig configurada: 503 `NOTABIG_NAO_CONFIGURADA` nas duas rotas.
- [ ] 8. Sem token: 401; não admin: 403.
- [ ] 9. `openapi.json` tem as duas rotas com os schemas de entrada e saída; `typecheck`, `fronteiras` e testes verdes.
- [ ] 10. **Teste real em homologação** (com o usuário, depois de N3 e N10; nunca o CNPJ de teste da NotaBig para revogar): `GET` do CNPJ de teste devolve o certificado ativo; `POST` com o `.pfx` de teste novo devolve 201. Marcado para a skill `verify`.

## 10. Casos de teste

Sem banco e sem rede (o servidor HTTP falso roda em `127.0.0.1`).

### 10.1. `testes/cnpj.test.ts`

1. `"11222333000181"` válido; `"01234567000189"` válido (zero à frente preservado).
2. 13 e 15 dígitos, com pontuação (`11.222.333/0001-81`), número `11222333000181`, `null`, letras → inválidos.

### 10.2. `testes/aviso-de-vencimento.test.ts` (acréscimos)

1. `avisoDoCertificado` com limite 30: 31 → sem aviso; 30, 29, 2, 1, 0, -1, -15 → textos da §6.4.
2. Limite 0: só 0 e negativos ganham aviso.

### 10.3. `testes/cadastrar-certificado.test.ts` (porta em memória)

1. Sucesso → certificado com `aviso` quando `vence_em_dias` = 29.
2. Porta devolve objeto com `certificado` e `senha` → o caso de uso entrega sem essas chaves (a defesa está no adaptador; aqui confere que o tipo devolvido não as tem).
3. NotaBig não configurada → `NOTABIG_NAO_CONFIGURADA`, zero chamadas.
4. `ErroDoProvedor` 422 → `CERTIFICADO_RECUSADO` com o texto da NotaBig e o `id_da_requisicao`.
5. 401, 403 (detalhe `certificados:gerir`), 404 (configuração inválida), 429, `INCERTO` (mensagem "consulte antes").
6. O `Segredo` chega à porta embrulhado (a porta em memória confere `instanceof Segredo`).

### 10.4. `testes/conferir-certificado.test.ts`

1. Ativo → 200 com `aviso` conforme os dias.
2. Porta devolve `null` → `CERTIFICADO_NAO_ENCONTRADO` com `dica`.
3. 401, 403, 429, `INCERTO` → tabela comum (mensagem padrão do "sem resposta").

### 10.5. `testes/cofre-notabig.test.ts` (servidor HTTP falso)

1. `cadastrar`: o corpo recebido pelo servidor falso tem `cnpj`, `certificado` e `senha` **revelados**; cabeçalhos da FIS-01.
2. `buscarAtivo`: `GET /certificados/11222333000181`; 404 → `null`.
3. Respostas 422, 401, 403, 429, 500 e tempo esgotado → desfechos certos.
4. 200 com resposta sem `valido_ate` → `INCERTO` (resposta inesperada).
5. 200 com `certificado` e `senha` na resposta → removidos.
6. Log: linha com `rota: '/certificados'`, `cnpj: '11**********81'`, `valido_ate` no sucesso; o texto do log não contém o base64, a senha nem o token.

### 10.6. `testes/rotas-v2.test.ts` (acréscimos; Nest de teste com portas em memória)

1. `POST` válido → 201 `{ data }`; `GET` → 200 `{ data }`.
2. Cada caso de formato inválido do critério 2 → 422 com `detalhes[].campo` certo.
3. Corpo de 68,5 KB (arquivo de 51.200 bytes) passa pelo limite de corpo da plataforma.
4. Sem token 401; não admin 403.
