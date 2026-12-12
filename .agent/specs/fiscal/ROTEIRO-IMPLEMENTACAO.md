# Roteiro de implementação — Fiscal (primeira entrega na NotaBig)

> Skill `spec` §2.7. Série de 4 specs do módulo `fiscal` ([README](./README.md)), a partir do plano [`09`](../../../docs/fiscal-v2/09-plano-primeira-entrega-notabig.md). Escrito em 2026-12-12; **nenhuma spec ativada**.

## 0. Antes de começar (portões)

| # | Portão | Quem | Bloqueia |
|---|--------|------|----------|
| 0.1 | **ADR de exceção de fase** do fiscal: [ADR-001 do fiscal](../../docs/fiscal/adr/ADR-001-CONSTRUIR-ANTES-DAS-FASES-1-E-2.md), escrita em 2026-12-12 no padrão da [ADR-001 do backup](../../docs/backup/adr/ADR-001-CONSTRUIR-ANTES-DO-PORTAO-A.md) (Proposta) | **Usuário aprova** o texto | Todas as specs |
| 0.2 | **Aprovação da dependência Prisma** (`prisma`, `@prisma/client`, `@prisma/adapter-pg` 7.8.0, com `npx -y npm@11.21.2 install`) | Usuário | Parte Prisma da FIS-01 e a FIS-04 |
| 0.3 | Respostas às decisões pendentes da §5 (pelo menos as marcadas "antes de") | Usuário | A spec indicada em cada uma |
| 0.4 | Pedidos à NotaBig: **N3** (`certificados:gerir` no token de teste), **N10** (renovar o teste e um `.pfx` novo de teste), prefixo de `ref` (P20) e CNPJ alfanumérico (DV-23) | Usuário (canal oficial da NotaBig) | Teste real da FIS-02; teste real em geral depois de 19/12 |

## 1. Passos

| # | Spec | Módulo (skill `doc`) | Lugar | Depende de | Skills |
|---|------|----------------------|-------|------------|--------|
| 1 | FIS-01, §6.0 passos 1 a 4 (config, erros, cliente, `/eu`) | `fiscal` | Sistema novo + `plataforma/config` | 0.1 | `tdd` |
| 2 | FIS-03 (conferência) | `fiscal` | Sistema novo | 1 | `tdd` |
| 3 | FIS-02 (certificado) | `fiscal` | Sistema novo | 1 (pode ir em paralelo ao 2) | `tdd` |
| 4 | FIS-01, §6.0 passo 5 (base Prisma) | `fiscal` (+ `plataforma`) | Sistema novo, CI, `deploy.sh` | 1, 0.2 | `migration`, `tdd` |
| 5 | FIS-04 (emissão, consulta, `fiscal.nota`) | `fiscal` | Sistema novo + migração | 2, 4 | `migration`, `tdd` |
| 6 | Verificação real em homologação (§3) | `fiscal` | Local, contra a NotaBig de teste | 1 a 5, 0.4 | `verify` |

> Os passos 1 e 4 são a **mesma spec** (FIS-01) em duas partes, para o passo 2 e o 3 não esperarem a aprovação do Prisma (ver a proposta de divisão no topo da FIS-01). Se o usuário preferir a ordem do `09` sem partir a spec, os passos viram 1+4 → 2 → 3 → 5.

## 2. Pontos de atenção por passo

1. **FIS-01 (sem Prisma)** — a configuração é o único lugar que lê `process.env`; nenhum segredo com valor de reserva nem no log. Conferir o primeiro `GET /v2/fiscal/eu` real **com o usuário** (é o primeiro contato com a NotaBig: mostra as permissões e o vencimento do token). **Pronto quando:** os casos das §10.1 a §10.7 passam, o `openapi.json` tem a rota e a varredura do log não acha token nem chave.
2. **FIS-03** — o formato do pedido (FIS-03 §6.5) é reaproveitado pela emissão: errar aqui é errar duas vezes. Antes de implementar, **abrir o OpenAPI** (fora do repositório) e confirmar: o tipo de `numero`/`serie` (DV-14), a resposta 200 com `confere: false` (DV-32) e o prefixo de `ref` (DV-20). **Pronto quando:** as §10.1 a §10.5 passam e um teste de rota recebe os três erros de uma vez.
3. **FIS-02** — o certificado e a senha só existem como `Segredo` depois do controller. Nunca usar o CNPJ de teste da NotaBig para nada que revogue (o `DELETE` está fora). **Pronto quando:** as §10.1 a §10.6 passam e a varredura do log não acha base64, senha, token nem CNPJ inteiro.
4. **FIS-01 (Prisma)** — **antes de escrever o `prisma.config.ts`**, um teste descartável no scratchpad para conferir: onde fica a `_prisma_migrations` com a D-7, o gerador `prisma-client` com `moduleFormat = "cjs"`, o `process.loadEnvFile` e o `PrismaPg` com pool próprio (checklist da skill `spec`: comportamento de biblioteca). Coordenar com a backup SPEC-09 (quem vier primeiro cria). Atualizar o `CLAUDE.md`. **Limite conhecido:** a `UnidadeDeTrabalho` (pg) e o Prisma não dividem transação; quando a cota entrar (ponte do ERP), isso pede decisão. **Pronto quando:** a §10.8 passa, o CI fica verde com o passo novo e o `deploy.sh` foi relido.
5. **FIS-04** — gravar `enviando` **antes** da chamada e nunca segurar transação aberta durante o HTTP. Revisar o SQL da primeira migração (skill `migration` §2.3: nada no `public`). Os fragmentos de texto dos 422 (§6.7) são premissa: conferir nos exemplos do OpenAPI. **Pronto quando:** as §10.1 a §10.7 passam, inclusive a corrida da mesma `ref` com o banco descartável.
6. **Verificação real** — só `ambiente: 2`; números e refs combinados com o usuário; respeitar 60 pedidos/min. Toda chamada real precisa da confirmação do usuário na hora.

### 2.1. Prazo: janela de teste da NotaBig

- O acesso de teste da NotaBig vale **só até 2026-12-19** (`10` §1.1 item 6 e §6). Hoje (2026-12-12) restam **7 dias**.
- Para caber: portão 0.1 e a FIS-01 sem Prisma nos primeiros dias; `/eu` real logo em seguida (confirma token e chave); FIS-03 e FIS-02 em paralelo; FIS-04 só se a aprovação do Prisma (0.2) sair cedo.
- **Se não couber:** pedir a renovação (N10) **antes** de 19/12. Depois dessa data, tudo continua testável **sem rede** (portas em memória e servidor HTTP falso), mas os critérios "teste real em homologação" das specs ficam "não verificados" até a renovação.

## 3. Verificação final ponta a ponta (skill `verify`)

Ambiente local: PostgreSQL descartável, `apps/api` com as variáveis da NotaBig de **homologação** (o usuário preenche o `apps/api/.env`; o agente não lê nem imprime), `FISCAL_AMBIENTES_LIBERADOS=2`, `FISCAL_ANEXAR_REGISTRO=true`. Chamadas com o token de admin, como o painel faria.

| Fluxo | Resultado esperado |
|-------|--------------------|
| `GET /v2/fiscal/eu` | 200 com **todas** as permissões e `token_vence_em`; `aviso` se faltar 30 dias ou menos |
| `GET /v2/fiscal/certificados/{CNPJ de teste}` | 200 com `valido_ate` e `vence_em_dias` |
| `POST /v2/fiscal/certificados` com o `.pfx` novo de teste (só depois de N3 e N10) | 201 sem `certificado` nem `senha` na resposta |
| `POST /v2/fiscal/nfe/conferir` com um corpo correto | 200 `confere: true`, nenhuma linha em `fiscal.nota` |
| O mesmo corpo com o total errado | 422 `NOTA_RECUSADA_NA_CONFERENCIA`, `camada: "conta"` |
| `POST /v2/fiscal/nfe` com o corpo correto | 200 (ou 202) e uma linha em `fiscal.nota` com a situação certa |
| `GET /v2/fiscal/nfe/{ref}?cnpj=` até `autorizada` | 200; o registro acompanha |
| Repetir o `POST` da mesma nota | `ja_existia: true`, a **mesma** linha em `fiscal.nota` |
| Mesmo `POST` com `ambiente: 1` | 422 `AMBIENTE_NAO_LIBERADO`, nenhuma chamada nem linha nova |
| Log da sessão inteira | Nenhum token, chave de teste, base64, senha, XML, dado de destinatário ou CNPJ inteiro |

## 4. Virada e volta

- **Não há virada no nginx:** as rotas são novas e o nginx já manda `/v2/` para o sistema novo (`infra/nginx/`). Nenhuma rota antiga (`/erp/fiscal/*`) muda: o ERP continua na Focus pelo legado.
- **Desligar** o fiscal novo: apagar `NOTABIG_URL_BASE` e `NOTABIG_TOKEN` do `apps/api/.env` e recarregar o `api-nova` (pelo usuário). As rotas passam a responder 503 `NOTABIG_NAO_CONFIGURADA`.
- **Banco:** a tabela `fiscal.nota` não é lida por ninguém fora do módulo. Não apagar (histórico); se for preciso desfazer, nova migração, nunca editar a commitada.
- **Produção (`ambiente: 1`)** está fora desta série: depende do caminho de rede até a NotaBig (U3, N4) e da confirmação do usuário.

## 5. Decisões que ficam com o usuário

| # | Decisão | Recomendação | Antes de |
|---|---------|--------------|----------|
| 1 | Aprovar a [ADR-001 do fiscal](../../docs/fiscal/adr/ADR-001-CONSTRUIR-ANTES-DAS-FASES-1-E-2.md) (DV-01) | Aprovar: construir agora; ligar o ERP só na ordem das fases | Ativar a FIS-01 |
| 2 | Aprovar o Prisma 7.8.0 no `apps/api` (P-2) | Aprovar (mesma versão do legado) | Passo 4 |
| 3 | Dividir a FIS-01 (DV-02) | Separar a base Prisma | Ativar a FIS-01 |
| 4 | Regra de ouro (`snake_case` em `data`), `detalhes` em objeto e 200/202 (DV-03, 04, 05) | Aceitar e registrar nota de revisão na `api-contract` | Ativar a FIS-01 |
| 5 | Onde fica a `_prisma_migrations` do `apps/api` (DV-16) | Schema `api_migracoes` | Passo 4 |
| 6 | Unicidade do número da nota no banco (DV-11) | Sem unicidade agora; decidir com a U2 | Passo 5 |
| 7 | `NOTABIG_TIMEOUT_MS` (DV-19) | 30000 ms até a resposta da N6 | Passo 1 |
| 8 | Arquivos novos fora da árvore do `09` (DV-33) | Aprovar | Ativar cada spec |
| 9 | Criar `docs/fiscal/` completo (SUMMARY, CHANGELOG, learn) e o `ACORDO.md` (DV-28) | Criar o SUMMARY e o CHANGELOG ao ativar a FIS-01; o `09` vale como acordo | Ativar a FIS-01 |

## 6. Branches e entrega

Uma branch para a série (`AGENT.md` §7): **`feat/fiscal`**, criada a partir da `feat/plataforma`. Um commit por spec concluída e um PR no fim, aberto **só quando o usuário pedir**.
