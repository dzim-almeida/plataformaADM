# Specs do Fiscal (`fiscal`) — plataformaADM

Primeira entrega fiscal no sistema novo, pela **NotaBig**: certificado A1, conferência e emissão/consulta de NF-e (modelo 55), sempre em **homologação**, chamadas só pelo admin (`/v2/fiscal/...`). O código nasce em `apps/api/src/modulos/fiscal/`, com a tabela de notas no schema `fiscal` (Prisma). Fase **3 · Fiscal**, em **construção antecipada** ([ADR-001 do fiscal](../../docs/fiscal/adr/ADR-001-CONSTRUIR-ANTES-DAS-FASES-1-E-2.md), aceita em 2026-12-12). Fonte: [`docs/fiscal-v2/09-plano-primeira-entrega-notabig.md`](../../../docs/fiscal-v2/09-plano-primeira-entrega-notabig.md).

> **Revisão 1 (2026-12-12) — série escrita de uma vez (pedido do usuário):** as 4 specs foram escritas juntas, para revisão no fim, em vez de uma aprovada por vez (skill `spec` §2.5), como no backup. Todas em **Backlog**. Nenhuma foi ativada.
>
> **Proposta não aplicada (aguarda o usuário):** separar a base Prisma da FIS-01 (ver a nota no topo da [FIS-01](./SPEC-01-BASE-FISCAL.md) e a DV-02). A divisão em 4 specs do `09` §1.5 foi mantida.
>
> **Revisão 2 (2026-12-12) — pré-requisitos cumpridos (usuário):** ADR-001 do fiscal aceita e dependência Prisma 7.8.0 aprovada. A DV-02 perde o motivo principal (a espera pela aprovação).

## 1. Mapa das specs

| Spec | Arquivo | Lugar | Situação | O que entrega |
|------|---------|-------|----------|---------------|
| FIS-01 | [`SPEC-01-BASE-FISCAL.md`](./SPEC-01-BASE-FISCAL.md) | Sistema novo (+ plataforma, CI, deploy) | Backlog | Configuração e cliente da NotaBig, tradução de erros, `GET /v2/fiscal/eu` e a base Prisma do `apps/api` (Spec A do `09`) |
| FIS-02 | [`SPEC-02-CERTIFICADO-FISCAL.md`](./SPEC-02-CERTIFICADO-FISCAL.md) | Sistema novo | Backlog | Enviar e conferir o certificado A1 (Spec B) |
| FIS-03 | [`SPEC-03-CONFERENCIA-FISCAL.md`](./SPEC-03-CONFERENCIA-FISCAL.md) | Sistema novo | Backlog | Conferir a nota sem emitir; formato do pedido; porta `EmissorFiscal` (Spec C) |
| FIS-04 | [`SPEC-04-EMISSAO-CONSULTA-FISCAL.md`](./SPEC-04-EMISSAO-CONSULTA-FISCAL.md) | Sistema novo (+ migração) | Backlog | Emitir e consultar NF-e; tabela `fiscal.nota`; situações e `confirmar-nota` (Spec D) |

> Spec concluída: o link passa a ser `./completed/SPEC-NN-....md` e a situação, `Concluída (AAAA-MM-DD)`.

## 2. Dependências

```mermaid
graph TD
    PLAT1[Plataforma PLAT-01..07 · concluídas] --> S01
    ADR([ADR-001 do fiscal · aceita]) --> S01
    PRISMA([Dependência Prisma 7.8.0 · aprovada]) --> S01P
    S01[01 · Base: config, cliente NotaBig, erros, /eu] --> S02[02 · Certificado]
    S01 --> S03[03 · Conferência]
    S01P[01 · parte Prisma] --> S04
    S01 --- S01P
    S03 --> S04[04 · Emissão e consulta]
    BKP09[backup SPEC-09 · também cria a base Prisma] -.quem vier primeiro cria; o outro reaproveita.- S01P
    N3([NotaBig: token com certificados:gerir · N3]) -.teste real.-> S02
    N10([NotaBig: .pfx de teste novo · N10]) -.teste real.-> S02
```

Ordem recomendada: **01 (sem Prisma) → 03 → 02 → 01 (parte Prisma) → 04**. A conferência vem antes da emissão porque não grava nada nem vai à Sefaz (`09` §1.5). A 02 pode ir em paralelo à 03; o teste **real** dela depende da NotaBig (N3 e N10). Detalhes e prazos no [`ROTEIRO-IMPLEMENTACAO.md`](./ROTEIRO-IMPLEMENTACAO.md).

Dependência **entre módulos**: só a base Prisma, dividida com a [backup SPEC-09](../backup/SPEC-09-SCHEMA-PROPRIO-BACKUP.md) (FIS-01 §6.10.1). O fiscal não chama outro módulo nesta série (licença, cota e franquia ficam para a ponte do ERP).

## 3. Roteamento por tarefa

| Preciso... | Spec | Seção |
|------------|------|-------|
| Saber quais variáveis de ambiente o fiscal usa e os padrões | 01 | §6.1 |
| Entender um erro `NOTABIG_*` (401, 403, 404, 429, tempo esgotado) | 01 | §4.2 |
| Mexer nos cabeçalhos, no tempo máximo ou no 429 da NotaBig | 01 | §6.4 |
| Entender o `X-Request-Id` que vai à NotaBig | 01 | §6.4.2 |
| Ver as permissões e o vencimento do token | 01 | §4.1 e §6.8 |
| Mexer no Prisma do `apps/api` (config, scripts, CI, deploy) | 01 | §6.10 |
| Mudar a validação do certificado (CNPJ, base64, 50 KB, senha) | 02 | §4.1 e §6.6 |
| Mudar o texto do aviso de vencimento | 01 §6.8 (token), 02 §6.4 (certificado) | |
| Esconder um segredo dos logs | 02 | §6.2 (`Segredo`) |
| Mudar o que a plataforma confere no corpo da nota | 03 | §6.5 |
| Liberar a NFC-e ou a produção | 03 | §6.1 (`MODELOS_LIBERADOS`; `FISCAL_AMBIENTES_LIBERADOS`) |
| Entender a recusa da conferência (`camada`) | 03 | §4.3 |
| Entender o que acontece com o registro em cada resposta da emissão | 04 | §4.3 e §6.5 |
| Mudar as situações ou as transições da nota | 04 | §6.1 |
| Mexer na tabela `fiscal.nota` | 04 | §5 |
| Reclassificar um 422 da NotaBig pelo texto | 04 | §6.7 |

## 4. Roteamento por arquivo

| Arquivo | Spec que o define ou altera |
|---------|------------------------------|
| `apps/api/src/plataforma/config/configuracao.ts`, `apps/api/.env.example` | 01 |
| `apps/api/prisma.config.ts`, `apps/api/src/plataforma/banco/prisma.ts`, `.dependency-cruiser.cjs`, `.github/workflows/api.yml`, `infra/deploy.sh`, `testes/apoio/banco-descartavel.ts` | 01 |
| `apps/api/prisma/schema.prisma` | 01 (base), 04 (model `Nota`) |
| `apps/api/prisma/migrations/` | 04 (primeira migração) |
| `modulos/fiscal/index.ts`, `fiscal.module.ts` | 01 (cria); 02, 03, 04 (registram as peças) |
| `modulos/fiscal/dominio/erros.ts` | 01 (comum); 02, 03, 04 (códigos de cada rota) |
| `modulos/fiscal/dominio/aviso-de-vencimento.ts` | 01 (token), 02 (certificado) |
| `modulos/fiscal/dominio/cnpj.ts` | 02 |
| `modulos/fiscal/dominio/tipo-documento.ts`, `ambiente.ts`, `referencia.ts` | 03 |
| `modulos/fiscal/dominio/nota.ts` | 04 |
| `modulos/fiscal/aplicacao/opcoes-do-fiscal.ts`, `portas/relogio.ts`, `portas/consulta-do-token.ts`, `consultar-token.ts` | 01 |
| `modulos/fiscal/aplicacao/portas/cofre-de-certificados.ts`, `certificado/*` | 02 |
| `modulos/fiscal/aplicacao/portas/emissor-fiscal.ts` | 03 (`conferir`), 04 (`emitir`, `consultar`) |
| `modulos/fiscal/aplicacao/conferir-nota.ts` | 03 |
| `modulos/fiscal/aplicacao/portas/registro-de-notas.ts`, `portas/diario.ts`, `emitir-nota.ts`, `confirmar-nota.ts`, `consultar-nota.ts` | 04 |
| `modulos/fiscal/infra/notabig/cliente-http.ts`, `token-notabig.ts`, `infra/relogio-do-sistema.ts` | 01 |
| `modulos/fiscal/infra/notabig/mapper-erros.ts`, `mapper-resposta.ts` | 01 (comum); 02, 03, 04 (acréscimos) |
| `modulos/fiscal/infra/notabig/cofre-notabig.ts` | 02 |
| `modulos/fiscal/infra/notabig/emissor-notabig.ts` | 03 (`conferir`), 04 (`emitir`, `consultar`) |
| `modulos/fiscal/infra/prisma/registro-de-notas-prisma.ts`, `infra/diario-pino.ts` | 04 |
| `modulos/fiscal/http/id-da-requisicao.ts`, `eu.controller.ts` | 01 |
| `modulos/fiscal/http/certificados.controller.ts` | 02 |
| `modulos/fiscal/http/nfe.controller.ts` | 03 (conferir), 04 (emitir, consultar) |
| `modulos/fiscal/http/esquemas.ts` | 01, 02, 03, 04 |
| `modulos/fiscal/testes/` | a seção 10 de cada spec |

## 5. Rotas

| Método e rota | Quem chama · segurança | NotaBig (permissão) | Spec |
|---------------|------------------------|---------------------|------|
| `GET /v2/fiscal/eu` | Painel/teste · admin | `GET /eu` (nenhuma) | 01 §4.1 |
| `POST /v2/fiscal/certificados` | Painel/teste · admin | `POST /certificados` (`certificados:gerir`) | 02 §4.1 |
| `GET /v2/fiscal/certificados/{cnpj}` | Painel/teste · admin | `GET /certificados/{cnpj}` (`certificados:gerir`) | 02 §4.2 |
| `POST /v2/fiscal/nfe/conferir` | Painel/teste · admin | `POST /nfe/conferir` (`nfe:emitir`) | 03 §4.1 |
| `POST /v2/fiscal/nfe` | Painel/teste · admin | `POST /nfe` (`nfe:emitir`) | 04 §4.1 |
| `GET /v2/fiscal/nfe/{ref}?cnpj=` | Painel/teste · admin | `GET /nfe/{ref}` (`nfe:consultar`) | 04 §4.2 |

Nenhuma rota antiga (`/erp/fiscal/*`) muda nesta série: o legado continua atendendo o ERP pela Focus. Sem teste de contrato nem `legado-erp` aqui (skill `strangler`: isso vem com a ponte, `09` §6).

### Telas do painel

Nenhuma nesta série. O admin usa as rotas pela API ou por teste.

## 6. Referências

- Plano (faz o papel do acordo de decisões): [`09-plano-primeira-entrega-notabig.md`](../../../docs/fiscal-v2/09-plano-primeira-entrega-notabig.md)
- Pendências e recomendações usadas como premissa: [`10-pendencias-e-divergencias-notabig.md`](../../../docs/fiscal-v2/10-pendencias-e-divergencias-notabig.md) §5
- Contexto: [`06-estrutura-consolidada.md`](../../../docs/fiscal-v2/06-estrutura-consolidada.md), [`08-emissao-nfe.md`](../../../docs/fiscal-v2/08-emissao-nfe.md) (E1 a E6). Os documentos `05` e `07` estão superados
- Visão do módulo: [`docs/fiscal/README.md`](../../docs/fiscal/README.md)
- Exceção de fase: [ADR-001 do fiscal](../../docs/fiscal/adr/ADR-001-CONSTRUIR-ANTES-DAS-FASES-1-E-2.md) (aceita em 2026-12-12)
- Plano de Refatoração: [`docs/_arquitetura/README.md`](../../docs/_arquitetura/README.md); fase atual em [`SUMMARY.md`](../../docs/_arquitetura/SUMMARY.md)
- Base Prisma compartilhada: [backup SPEC-09](../backup/SPEC-09-SCHEMA-PROPRIO-BACKUP.md)

## 7. Divergências e lacunas encontradas

Encontradas ao escrever as specs, em 2026-12-12. **Nenhuma foi corrigida em silêncio** no planejamento: cada uma ficou registrada aqui e tratada na spec indicada, como premissa ou como decisão pendente do usuário.

| # | O quê | Fonte | Como as specs tratam | Situação |
|---|-------|-------|----------------------|----------|
| DV-01 | O fiscal é a fase 3; a fase 1 está em construção e a fase 2 nem começou. A regra `strangler-migration` §1 exige **ADR** para pular fase (a V1, "a escrever" no `08` PE9) | Regra × `09` | Pré-requisito P-1 da FIS-01; nenhuma spec pode ser ativada sem a ADR. Escrita em 2026-12-12: [ADR-001 do fiscal](../../docs/fiscal/adr/ADR-001-CONSTRUIR-ANTES-DAS-FASES-1-E-2.md) (**aceita em 2026-12-12**) | Resolvido |
| DV-02 | A base Prisma na FIS-01 faz a FIS-02 e a FIS-03 esperarem a aprovação da dependência sem precisar de banco, com a janela de teste fechando em 2026-12-19 | `09` §1.5 | Proposta de divisão registrada (não aplicada); ordem interna da FIS-01 §6.0. Com o Prisma aprovado em 2026-12-12, a divisão deixa de ser necessária | **Decisão do usuário** (recomendação agora: manter as 4 specs do `09`) |
| DV-03 | "Regra de ouro": campos da NotaBig (`snake_case`) dentro de `data`; a regra `api-contract` §4 pede `camelCase` em PT-BR | `09` §1.1 × regra | Specs seguem o `09`; nota de revisão na regra se aprovado (FIS-01 §8) | **Decisão do usuário** |
| DV-04 | `detalhes` como **objeto** nos 422 da conferência e da Sefaz; a `api-contract` §5 prevê lista de campos | `09` §4.5 e §5.1 × regra | Specs seguem o `09` (FIS-03 §4.3, FIS-04 §4.3) | **Decisão do usuário** |
| DV-05 | `POST /v2/fiscal/nfe` responde 200/202 (repasse); a `api-contract` §3 pede 201 ao criar | `09` §4.3 × regra | FIS-04 D-7 | **Decisão do usuário** |
| DV-06 | `/v2/fiscal/nfe` e `/v2/fiscal/eu` não seguem o "recurso no plural" da `api-contract` §2 | `09` × regra | Mantidos como no `09` (siglas e espelho da NotaBig) | Observação |
| DV-07 | O `09` §3.2 pede o CNPJ no log; a `backend-architecture` §6 proíbe CNPJ inteiro | `09` × regra | CNPJ **mascarado** (`11**********81`) | Resolvido na spec |
| DV-08 | O `Segredo` do `09` §3.2 vazaria no `console.log` (o Node usa `util.inspect`) | `09` | Campo privado `#` + `inspect` personalizado (FIS-02 §6.2) | Resolvido na spec |
| DV-09 | "Redigir certificado e senha no pino" exigiria mexer em `plataforma/logs` | `09` §3.4 | Não mexer; o módulo nunca loga corpo; teste varre o log (FIS-01 D-6) | Resolvido na spec |
| DV-10 | `idDaRequisicao @db.Uuid`, mas o `$request_id` do nginx tem 32 hexadecimais sem hífen e o cliente pode mandar qualquer texto | `09` §4.5 × `infra/nginx` | Normalização para UUID (FIS-01 §6.4.2) | Resolvido na spec |
| DV-11 | A segunda unicidade `(cnpj, ambiente, modelo, serie, numero)` bloquearia o número de uma nota `recusada` que nunca chegou à NotaBig | `09` §4.5 | Não criada nesta fase (FIS-04 D-1) | **Decisão do usuário** (junto da U2) |
| DV-12 | O teste `registro-de-notas-prisma.test.ts` precisa do sufixo `.integracao.test.ts` para rodar com banco | `09` §2 × `vitest.config.ts` | Nome corrigido na FIS-04 | Resolvido na spec |
| DV-13 | "Gravar `enviando`" a cada emissão rebaixaria uma nota já `autorizada` na repetição | `09` §4.3 | Tabela de transições sem regressão (FIS-04 §6.1) | Resolvido na spec |
| DV-14 | O `09` §4.2 lista `numero` entre os campos-texto, mas o número da nota é inteiro (`Nota` da NotaBig e o Prisma) | `09` | Premissa: é o **número do endereço** (FIS-03 D-3); confirmar no OpenAPI | Premissa |
| DV-15 | Arquivos fora do módulo que o `09` §2 não lista: CI, `deploy.sh`, banco descartável, `.gitignore`, `prisma.config.ts`, `plataforma/banco/prisma.ts`, `.dependency-cruiser.cjs`, `CLAUDE.md` | `09` §2 | Listados na FIS-01 §3 | Resolvido na spec |
| DV-16 | Legado e `apps/api` dividiriam a tabela `_prisma_migrations` do `public` | Lacuna (`09`, BKP-09) | Schema próprio `api_migracoes` (FIS-01 D-7); conferir com teste descartável | **Decisão do usuário** |
| DV-17 | Resposta 2xx fora do formato esperado não tem código | Lacuna `09` | `NOTABIG_RESPOSTA_INESPERADA` 503 (FIS-01 §4.2) | Resolvido na spec |
| DV-18 | Variáveis da NotaBig ausentes não têm comportamento definido | Lacuna `09` | Opcionais; 503 `NOTABIG_NAO_CONFIGURADA` (FIS-01 D-1) | Resolvido na spec |
| DV-19 | `NOTABIG_TIMEOUT_MS` sem valor e sem recomendação no `10` §5 (N6) | `09` §1.3 | Premissa 30000 ms (FIS-01 D-3) | **Decisão do usuário** |
| DV-20 | O `10` (P20) cita um **prefixo de `ref`** em homologação que o `09` não descreve | `10` × `09` | Sem validação local; conferir antes do teste real (FIS-03 §6.1) | Premissa |
| DV-21 | O `09` não diz se a conferência trava `modelo` e `ambiente` | Lacuna `09` §5.1 | Trava igual à emissão (FIS-03 D-1) | Premissa |
| DV-22 | O 404 do `GET /nfe/{ref}` também pode ser chave de teste errada (como no certificado) | Lacuna `09` §5.2 | `dica` no erro; registro não muda (FIS-04 D-4) | Resolvido na spec |
| DV-23 | CNPJ alfanumérico (Receita Federal, a partir de julho/2026) × regra "14 dígitos" | `09` §3.2 | Premissa: só dígitos; perguntar à NotaBig (FIS-02 §6.1) | Premissa (pergunta nova à NotaBig) |
| DV-24 | O exemplo do `09` §4.5 usa uma `ref` com um nome de pessoa | `09` §4.5 | Specs usam `teste-0001` | Resolvido na spec |
| DV-25 | `CERTIFICADO_NAO_ENCONTRADO` é 404 no certificado e 422 na emissão | `09` §3.3 e §4.3 | Mantido; registrado (FIS-04 §4.3) | Observação |
| DV-26 | Os 422 sem `camada` são classificados por texto, mas as frases da NotaBig não estão no repositório | `09` §4.4 (N1) | Fragmentos como premissa (FIS-04 §6.7) | Premissa |
| DV-27 | Todos os 422 fiscais usam o tipo `ENTRADA_INVALIDA` (não há tipo melhor na plataforma) | Plataforma | Sem tipo novo (FIS-04 §4.4) | Observação |
| DV-28 | A skill `spec` pede `docs/fiscal/ACORDO.md` antes das specs e `docs/fiscal/` completo (SUMMARY, CHANGELOG, learn) | Skill §2.2 e §2.6 | O `09` faz o papel do acordo; `docs/fiscal/` só tem o `README.md` | Pendente (criar ao ativar a FIS-01) |
| DV-29 | A skill `spec` pede uma spec por vez | Skill §0 | Escritas juntas a pedido (Revisão 1) | Registrado |
| DV-30 | Texto do aviso quando `vence_em_dias` ≤ 0 (N9: não se sabe se a NotaBig devolve negativo) | Lacuna `09` §3.1 | Textos próprios para 0 e negativo (FIS-02 §6.4) | Premissa |
| DV-31 | O Express aceita até 100 KB de JSON: uma NF-e com muitos itens pode passar disso (413) | Lacuna `09` | Sem mudança no `main.ts` nesta fase; o certificado cabe (FIS-02 §6.6) | Observação |
| DV-32 | O `09` não diz o que fazer com 200 e `confere: false` | Lacuna `09` §5.1 | Repassar como veio (FIS-03 D-4); conferir no OpenAPI | Premissa |
| DV-33 | Arquivos novos em relação à árvore do `09` §2: `opcoes-do-fiscal.ts`, `aviso-de-vencimento.ts`, `http/id-da-requisicao.ts`, `portas/diario.ts` e `infra/diario-pino.ts` (o `10` §2 adiou o diário) | `09` §2 e `10` §2 | Cada um justificado na spec (FIS-01 §3, FIS-04 D-11) | **Decisão do usuário** (aprovar na revisão) |

### 7.1. Recomendações do `10` §5 assumidas como premissa

| Item | Premissa usada | Onde |
|------|----------------|------|
| U1 | Só o admin chama; `ambiente: 2` forçado por `FISCAL_AMBIENTES_LIBERADOS=2` | Todas |
| U2 | Quem chama informa `numero` e `serie`; a plataforma não aloca | FIS-04 §2 |
| U4 | Rota `/eu` incluída (já decidida em 2026-12-12) | FIS-01 |
| U5 | `registro` na resposta controlado por `FISCAL_ANEXAR_REGISTRO` | FIS-04 §6.9 |
| U7 | Aviso de vencimento com 30 dias | FIS-01 §6.1, FIS-02 §6.4 |
| N9 | "50 KB" = arquivo decodificado | FIS-02 D-1 |
