# Fiscal — Resumo da implementação

> Reescrito (não acumulado) ao concluir uma spec avulsa ou a última spec de uma série (skill `doc` §7.1).

_Última atualização: 2026-12-23 (o dono informou que o fiscal já roda pela rota nova; a janela de homologação da NotaBig até 2026-12-19 já passou). Antes: 2026-12-20 (fase 5 da refatoração: peças comuns da plataforma, licença pelo index.ts, ExtrasDoErro e fluxo comum dos eventos)_

## Onde o módulo está

Em `apps/api` (construção antecipada, [ADR-001 do fiscal](./adr/ADR-001-CONSTRUIR-ANTES-DAS-FASES-1-E-2.md)), falando com a **NotaBig**. Em 2026-12-23 o dono informou que o fiscal já roda pela rota nova, **em produção** (a confirmar). Antes disso, a NotaBig era usada só em **homologação**. A primeira série (FIS-01 a FIS-04) foi testada à mão no Render; a segunda (FIS-05 a FIS-07) está pronta e testada **sem rede** (NotaBig falsa, portas em memória e PostgreSQL local descartável), com a verificação real a confirmar pelo dono. As rotas `/v2/erp/fiscal/*` (FIS-09) e a **ponte das rotas antigas `/erp/fiscal/*` (FIS-13)** estão construídas e testadas, **sem uso até a virada**. Em 2026-12-23 o dono informou que o fiscal já roda pela rota nova, em produção (a confirmar: data e detalhes da virada). **A FIS-11 deixou a produção pronta no código** (liga pela configuração `FISCAL_AMBIENTES_LIBERADOS=1`; a API nova roda na mesma VPS da NotaBig). Os portões do roteiro (roteiro em `infra/nginx/README.md` §"Fiscal"; revistos em 2026-12-15, ADR-003 Revisão 1: verificação depois do deploy, primeira nota controlada, ERP com a `uf`, contratos verdes) não têm confirmação escrita nos docs: **a confirmar pelo dono**. As **cotas estão arquivadas** (FIS-10).

## O que está pronto

| Área | Entrega | Spec |
|------|---------|------|
| API /v2 | `GET /v2/fiscal/eu`: permissões e vencimento do token da NotaBig, com `aviso` | 01 |
| API /v2 | `POST /v2/fiscal/certificados` (201) e `GET /v2/fiscal/certificados/{cnpj}`: certificado A1 no cofre da NotaBig | 02 |
| API /v2 | `POST /v2/fiscal/nfe/conferir`: confere a NF-e sem emitir | 03 |
| API /v2 | `POST /v2/fiscal/nfe` (201/200; `numero` opcional desde a 07) e `GET /v2/fiscal/nfe/{ref}?cnpj=`: emite e consulta a NF-e | 04, 07 |
| API /v2 | `POST /v2/fiscal/nfe/{ref}/cancelamento` e `/carta-correcao` (200): eventos da nota | 05 |
| API /v2 | `GET .../xml`, `.../danfe`, `.../cancelamento/xml`, `.../carta-correcao/{n}/xml` e `/pdf`: arquivos por proxy (bytes sem alteração, sem envelope) | 06 |
| API /v2 | `GET` e `PUT /v2/fiscal/numeracao/{cnpj}`: contador por série e números para inutilizar; `POST /v2/fiscal/nfe/inutilizacao` | 07 |
| API /v2 (ERP) | 12 rotas `/v2/erp/fiscal/*`: `config`, conferir, emitir, consultar, cancelar, carta, inutilizar e arquivos; CNPJ da licença, direitos conferidos a cada chamada | 09 |
| Plataforma | `@LicencaDoErp()` e teste de conformidade das rotas `/v2/erp/*` (`apps/api/testes/`); `docs/erp-v2-padrao.md` | 09 |
| Ponte (legado-erp) | Todo `/erp/fiscal/*` no formato antigo: 5 rotas de NF-e, `config`, `certificado`, `ativacao`; `csc`, NFC-e e NFS-e em 501; link assinado de arquivo. **Desligada** até a virada | 13 |
| Tarefa | `fiscal.reconciliar-notas-pendentes` (pg-boss, a cada 10 min, **desligada por padrão**) | 07 |
| Tarefa | `fiscal.vigiar-token-da-notabig` (pg-boss, todo dia às 08h15, **liga sozinha** com a NotaBig configurada): vencimento do token e permissões, no log | 11 |
| Produção | `FISCAL_AMBIENTES_LIBERADOS=1` (só produção); trava de boot contra a chave de teste em produção; 409 com a mensagem da lista liberada | 11 |
| Banco | `fiscal.nota`, `fiscal.evento_da_nota`, `fiscal.numeracao`, `fiscal.inutilizacao`, `fiscal.idempotencia_do_erp`, `fiscal.assinatura_da_nota` (4 migrações do `apps/api`) | 04, 05, 07, 13 |
| Plataforma | Base Prisma do `apps/api`; variáveis `FISCAL_*` e `NOTABIG_*` na configuração | 01, 07 |

As rotas `/v2/fiscal/*` são **só do admin** (`@RotaDoAdmin()`: 401 sem token, 403 `SEM_PERMISSAO` sem papel `ADMIN`), respondem no formato da `api-contract` e, sem `NOTABIG_URL_BASE` e `NOTABIG_TOKEN`, as que chamam a NotaBig respondem 503 `NOTABIG_NAO_CONFIGURADA`.

## Arquivos principais

- `infra/notabig/cliente-http/` — o único lugar que fala HTTP com a NotaBig (`cliente.ts`: `enviar` para JSON, `baixar` para bytes; `montar-pedido.ts`: cabeçalhos, URL, tempo máximo e a regra do 5xx com `statusDevolvidos`; `ler-resposta.ts`; `linha-de-log.ts`: log sem segredo; sem retentativa)
- `infra/notabig/mapper-erros.ts` e `mapper-resposta.ts` — os únicos que conhecem os nomes da NotaBig
- `dominio/nota.ts`, `evento.ts`, `inutilizacao.ts`, `numeracao.ts`, `arquivo.ts` — regras puras (situações sem regressão, alocação do número, buracos, nome de arquivo seguro)
- `dominio/erros/` — todos os códigos, um arquivo por assunto (`nota`, `eventos`, `inutilizacao`, `numeracao`, `certificado`, `arquivos`, `erp`, `provedor`), e as tabelas de rejeição da Sefaz (`REJEICOES_COM_NUMERO_QUEIMADO`, `REJEICOES_DE_EVENTO`, `REJEICOES_DA_INUTILIZACAO`)
- `aplicacao/portas/erro-do-provedor.ts` (`ErroDoProvedor`, o que a infra lança, com os extras tipados em `ExtrasDoErro` e o `MotivoLocal` fechado) e `aplicacao/erros-do-provedor.ts` (`traduzirErroDoProvedor`)
- `aplicacao/eventos/enviar-evento.ts` — o fluxo comum do cancelamento e da carta (chamar, traduzir, gravar o resultado, relançar)
- `tokens.ts` — os tokens (Symbol) de todas as portas; os testes trocam as implementações por eles
- `aplicacao/nota/emitir-nota.ts`, `confirmar-nota.ts` — "registrar antes, confirmar depois" (E2) com gravação condicional (D-12 da 07)
- `aplicacao/eventos/*`, `inutilizacao/*`, `arquivos/*`, `numeracao/*`, `certificado/*`, `token/*`, `tarefas/*`; `aplicacao/erp/*` reúne o que só existe para o ERP (rotas `/v2/erp/fiscal` e a ponte das rotas antigas)
- `infra/legado/licencas-do-fiscal-sql.ts` — pede os fatos da licença ao módulo `licenca` (`obterDireitos` e `hwidRevogado`, pelo `index.ts`) e lê a ficha fiscal; nenhum SQL em `public.licencas*`
- `aplicacao/erp/ler-emitente-da-ficha.ts` — o emitente nas rotas `/v2` do ERP (a licença é conferida pelo guard global dela: SPEC-03 da licença)
- `http/erp-fiscal.guard.ts`, `http/emitente-do-erp.ts`, `aplicacao/erp/resolver-emitente.ts` — quem é o emitente nas rotas **antigas** do ERP
- `http/esquemas/` — os schemas Zod, um arquivo por recurso (o `index.ts` lista os nomes que os controllers usam)
- `infra/prisma/*` — os repositórios (alocação com `SELECT ... FOR UPDATE` em `registro-de-notas-prisma.ts`)
- `infra/tarefas-agendadas.ts` — liga/remove as agendas da reconciliação e da vigia do token no boot (estende `TarefasAgendadasNoBoot` da plataforma); relógio, diário e `casoDeUso` também vêm de `plataforma/`

## Como usar / integrar

- `index.ts` exporta o `FiscalModule` e, para o `legado-erp`, os casos de uso da ponte (`EmitirParaOErpAntigo`, `InutilizarParaOErpAntigo`, `CorrigirParaOErpAntigo`, `ConsultarConfigDoErpAntigo`, `EnviarCertificadoDoErp`, `AtivarEmissaoDoErp`, `AssinarUrlDeArquivo`), os de FIS-04 a 06 e o guard. Rotas do ERP: ver [`docs/erp-v2-padrao.md`](../../../docs/erp-v2-padrao.md). Nenhum evento publicado nem escutado.
- Ligar em homologação: preencher no `.env` do `apps/api` (ou nas variáveis do Render) o bloco "Fiscal (NotaBig)" do `.env.example`. Reconciliação: `FISCAL_RECONCILIACAO_ATIVA=true` (e a idade mínima, se quiser) só depois de conferir; `false` + recarregar remove a agenda.
- Numeração: semear cada série com `PUT /v2/fiscal/numeracao/{cnpj}` antes de emitir sem `numero`; números pulados aparecem no `GET` para inutilizar.
- `FISCAL_ANEXAR_REGISTRO=true` mostra os nossos registros nas respostas (modo teste).

## Pendências conhecidas

- **Verificação real em homologação da segunda série** ([ROTEIRO](../../specs/fiscal/ROTEIRO-IMPLEMENTACAO.md) §7.7): do usuário. Depende da **N3** (`nfe:cancelar`, `nfe:corrigir`, `nfe:inutilizar` no token de teste) e da janela de teste até **2026-12-19** (N10), que **já passou** (hoje é 2026-12-23). Não há registro escrito de que a verificação foi feita nela: **a confirmar pelo dono**. Cancelamento, carta e inutilização são irreversíveis.
- Perguntas à NotaBig N11 a N18 (501 do cancelamento, sequência da carta, corpo do 422 de evento, 500 do sha256, tamanho dos arquivos, repetição da inutilização) — hoje tratadas como premissa. Se já foram respondidas: **a confirmar pelo dono**.
- Código 204 da Sefaz (duplicidade com a mesma chave) ainda sem tratamento próprio.
- **Verificação real da FIS-09** (usuário): `GET /v2/erp/fiscal/config` e uma emissão em homologação com token RS256 de uma licença de teste, até 2026-12-19 (a janela já passou; **a confirmar pelo dono**).
- Diferenças conhecidas da FIS-09: módulos-base (`incluidoPorPadrao`) **passaram a contar** para o NFE em 2026-12-23 (SPEC-02 da licença, como no token); a `orientacao` de nota PROCESSANDO ainda cita a URL do painel; cancelar uma `ref` inexistente grava uma linha de evento antes do 404 (a FIS-13 não tratou: pendente para a FIS-10; vale também para o cancelamento e a carta pelas rotas antigas).
- **FIS-13 (usuário):** teste real com a NotaBig em homologação (emissão, cancelamento, carta, inutilização) e a virada (**a confirmar pelo dono**). **Avisos:** `FISCAL_URL_ASSINADA_SEGREDO` (≥ 32 caracteres) é obrigatório com a NotaBig configurada; o ERP precisa mandar a `uf` na inutilização; notas da Focus ficam "não encontradas" depois da virada; `ativacao` não atualiza razão social nem inscrição de uma ficha existente.
- **FIS-11 (usuário):** deploy com as variáveis de produção e a verificação do roteiro (`GET /v2/fiscal/eu` com as 6 permissões, numeração e certificados de 2 ou 3 lojas, nenhuma ficha real em homologação, primeira nota real controlada); depois, a virada. **A confirmar pelo dono** (em 2026-12-23 o dono informou que o fiscal já roda pela rota nova).
- Planejadas, não escritas: FIS-08 NFC-e; FIS-10 franquia/cota (**arquivada por enquanto**: franquia e consumo em 503, excedente não cobrado); FIS-12 (só o que sobrou: remover o legado fiscal e cancelar a Focus).
- N2 (como gerar o token novo na NotaBig) não tem resposta registrada nos docs (**a confirmar pelo dono**): a troca é manual (roteiro no `infra/nginx/README.md`).
- Limite conhecido: a `UnidadeDeTrabalho` (pg) e o Prisma não dividem transação; decidir quando a cota entrar.
