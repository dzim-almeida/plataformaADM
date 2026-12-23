# Licença 12 — Virada das rotas do ERP para o sistema novo

| Campo        | Valor |
|--------------|-------|
| Status       | Backlog (revisada em 2026-12-23) |
| Lugar        | Infra (`infra/nginx/rotas.conf`, `infra/nginx/README.md`); execução na VPS **pelo dono** |
| Fase         | 5 · Licença (bloco B, fim) |
| Dependências | SPEC-08, SPEC-09, SPEC-10; Portão A; P-04 (nginx real versionado); fiscal estável pela rota nova |
| Bloqueia     | SPEC-15 |
| Referência   | [acordo](../../docs/licenca/ACORDO.md) D-14, D-15, D-21, D-22, D-23; [roteiro](./ROTEIRO-IMPLEMENTACAO.md) §4; `infra/nginx/README.md` ("Virar e voltar um assunto"); regra `strangler-migration` §6; exemplo: BKP-07 |

> **Revisão 1 (2026-12-23) — decisões vigentes e fiscal em produção.**
> 1. A ponte `/erp/fiscal/*` **já está em produção** no sistema novo e emite pela NotaBig. O processo `api-nova` deixou de ser um processo
>    sem tráfego: recarregá-lo nesta janela mexe com emissão de nota (§6, passo 5).
> 2. O `rotas.conf` deste repositório **não** é o da VPS (nele, `/erp/fiscal/` ainda vai para o legado). Publicá-lo como está **devolveria o
>    fiscal ao legado**. A virada só começa com a configuração real versionada (**P-04**).
> 3. O código chega à produção por PR ao projeto `aalan-big` (D-22, fechada). Esse PR só é aberto com pedido explícito do dono.
> 4. A §7, decisão 1, reabria o Portão A. A ADR-001, aceita, já responde: virada só com o Portão A atravessado.

**Pré-requisitos pendentes:**
- **Portão A** ainda não atravessado: o ERP não manda `X-ERP-Versao`. Bloqueia a virada (ADR-001 §2, item 3; ver §7, decisão 1).
- **P-04:** a configuração real do nginx da VPS versionada em `infra/nginx/`, com `/erp/fiscal/` no destino em que está hoje.
- **D-22:** as **LIC-05, 06 e 09 do legado** conferidas no projeto real `aalan-big/plataformaADM` (e não na `develop` deste fork), e as
  SPEC-01 a SPEC-10 em produção por PR àquele projeto. Sem isso, a semana de observação compara coisas diferentes.
- **D-21 e D-23:** fiscal estável em produção há pelo menos 7 dias, com a data da virada dele confirmada pelo dono, e a troca do
  adaptador do fiscal (SPEC-02) feita em **outra** janela, também há 7 dias.
- Fuso da VPS conferido (SPEC-09 §7).

> **Virada:** trocar, no nginx, quem responde uma rota: do legado (`http://legado`, porta 3001) para o sistema novo
> (`http://api_nova`, porta 3002). **Volta:** desfazer a troca. Nenhum dado muda de lugar: os dois lados leem e escrevem as
> mesmas tabelas do `public` (D-02), por isso a volta é segura.

## 1. Objetivo

Mandar as 10 rotas antigas do ERP que são da licença para o `legado-erp` do sistema novo (SPEC-08), trocar as tarefas de
lado (SPEC-09 e SPEC-10) e observar por **uma semana** antes de qualquer remoção.

## 2. Escopo

**Dentro do escopo**
- Um bloco novo `licenca (fase 5) — ERP` no `infra/nginx/rotas.conf`, com **`location =`** (igualdade exata) para cada rota:
  `/erp/conectar`, `/erp/validar`, `/erp/heartbeat`, `/erp/desconectar`, `/erp/chave-publica`, `/licenca/conectar`,
  `/licenca/validar`, `/licenca/heartbeat`, `/licenca/desconectar`, `/licenca/chave-publica`. O bloco entra no repositório
  apontando para `legado` (não muda nada até o dono trocar).
- Seção "Licença: virar e voltar as rotas do ERP (SPEC-12)" no `infra/nginx/README.md`, com o passo a passo da §6.
- Lista de sinais e o modelo da anotação diária da semana de observação.

**Fora do escopo**
- `/erp/auth/*`, `/erp/auto-cadastro*`, `/licenca/auto-cadastro`, `/erp/usuario/*`: ficam no legado (D-18, identidade).
- Rotas do painel: SPEC-14.
- Mexer no nginx de produção: é do dono.

## 3. Arquivos afetados

| Arquivo | Ação | O quê |
|---------|------|-------|
| `infra/nginx/rotas.conf` | alterar | Bloco da §2, apontando para `legado` |
| `infra/nginx/README.md` | alterar | Roteiro da §6 |
| `.agent/docs/licenca/CHANGELOG.md` | alterar | Data da virada e da volta, se houver |

## 4. Contrato da API

Nenhuma mudança para o ERP: as gravações da SPEC-04 garantem a mesma resposta. Diferenças **aceitas** (registradas na SPEC-08):
nenhuma de formato; só os ids e datas de cada resposta.

## 5. Dados e eventos

Nenhum. Depois da virada, quem escreve em `licencas_sessoes`, `licencas_hwids_revogados`, `licencas.status` e
`licencas."hwidServidor"` pelas rotas do ERP é o sistema novo. O login (`/erp/auth/login`, legado) continua escrevendo nas
mesmas tabelas pelo `DispositivoService.conectar` (D-18): os dois lados usam a mesma trava `FOR UPDATE` (SPEC-07 §6.1), então
não há corrida entre eles.

## 6. Especificação técnica

**Por que `location =`:** o prefixo `/licenca/` também tem rotas do painel (`/licenca/:id/bloquear`...), da renovação
(`/licenca/renovacao/*`) e do auto-cadastro. Um `location /licenca/` viraria tudo junto. Com `=`, só a rota exata vira.

**Antes (no dia anterior):**
0. Comparar o `rotas.conf` do repositório com o da VPS (`diff`). A única diferença aceita é o bloco novo da licença, ainda em `legado`.
   Qualquer outra diferença, principalmente em `/erp/fiscal/`, **para a virada**.
1. Deploy com `LICENCA_ROTAS_ATIVAS=true`, `LICENCA_PRIVATE_KEY` e `LICENCA_PUBLIC_KEY` **iguais às do legado** no
   `apps/api/.env` (sem isso, o token de um lado não vale no outro e a volta deixa de ser segura, D-14).
2. Conferir, com o `curl` do roteiro, que `GET /v2/erp/chave-publica` devolve a mesma chave do `GET /erp/chave-publica`.
3. Rodar um `conectar` e um `validar` de uma licença de teste direto na porta 3002 e conferir que o token é aceito pelo
   `GET /erp/backup/status` do legado.
4. Conferir o fuso da VPS (`timedatectl`) e anotar.

**Na janela (horário de pouco movimento, fora de dia de virada do fiscal ou da cobrança):**
5. `LICENCA_TAREFAS_NO_LEGADO=false` no `apps/server/.env` e `LICENCA_TAREFAS_ATIVAS=true` no `apps/api/.env`;
   `pm2 reload infra/pm2.config.js --update-env`. **Atenção:** o `api-nova` roda em um processo só e atende a emissão de nota em
   produção; o `reload` o reinicia, com uma parada curta. Por isso a janela é fora do horário de emissão das lojas. Logo depois,
   conferir que `GET /erp/fiscal/config` de uma loja responde como antes.
6. No bloco da licença do `rotas.conf`, trocar `legado` por `api_nova` nas 10 linhas; `sudo nginx -t`;
   `sudo systemctl reload nginx`.
7. Nos primeiros 15 minutos: acompanhar os logs do `api-nova` (5xx, `LIMITE_DISPOSITIVOS`, `LICENCA_TRANSFERIDA`, `semHwid`).

**Volta (a qualquer momento, menos de um minuto):**
8. Desfazer o passo 6 (`api_nova` → `legado`), `nginx -t`, `reload`.
9. Desfazer o passo 5 (as tarefas voltam ao legado). Vale o mesmo cuidado com a emissão de nota. O bloco `/erp/fiscal/` **não** é tocado
   na volta da licença.
10. Os ERPs conectados continuam: o token do sistema novo vale no legado (mesma chave, D-14).

**Semana de observação** (sinais do [roteiro](./ROTEIRO-IMPLEMENTACAO.md) §4, anotados uma vez por dia no CHANGELOG):
5xx por rota (inclusive `/erp/fiscal/*`, que divide o processo); p95; chamadas por `X-ERP-Versao`; `LIMITE_DISPOSITIVOS` e `LICENCA_TRANSFERIDA` por
dia comparados com a semana anterior; `conectar` com `semHwid`; nenhuma licença com mais sessões vivas que o limite
(consulta SQL do roteiro). **Critério de volta:** 5xx acima do legado na semana anterior, qualquer licença acima do limite de
vagas, ou reclamação de loja que o legado não teria.

## 7. Decisões desta spec

1. A virada **espera o Portão A**, como a ADR-001 (aceita em 2026-12-23) diz: sem `X-ERP-Versao` não dá para medir quem chama as rotas
   antigas. A versão anterior desta spec deixava a escolha em aberto; a ADR vence.
2. Virar as 10 rotas juntas, não uma por uma: o ERP chama `conectar` → `heartbeat` → `validar` em sequência e as respostas
   dependem do mesmo estado; dividir não reduz risco.

## 8. Ajustes em outras specs

- SPEC-15: a parte 1 (ERP) só começa depois de 7 dias estáveis desta virada; a parte 2 (painel) espera a SPEC-14.

## 9. Critérios de aceite

- [ ] O bloco do `rotas.conf` existe no repositório apontando para `legado`, com as 10 rotas `location =`.
- [ ] O `nginx -t` passa com o arquivo (num nginx local).
- [ ] O roteiro do `README.md` tem os passos 0 a 10.
- [ ] O `rotas.conf` versionado bate com o da VPS, fora o bloco novo (P-04 respondida).
- [ ] Depois da virada (dono): 7 dias sem critério de volta, anotados no CHANGELOG.

## 10. Casos de teste

Feitos num nginx local antes de entregar, com os dois processos rodando (verificação do [roteiro](./ROTEIRO-IMPLEMENTACAO.md) §3):
1. Com o bloco em `api_nova`, `POST /licenca/conectar` chega no 3002; `PATCH /licenca/<id>/bloquear` continua no 3001.
2. `POST /licenca/renovacao/planos` e `POST /licenca/auto-cadastro` continuam no 3001.
3. Volta no meio de um teste: o ERP conectado pelo 3002 faz heartbeat no 3001 com o mesmo token e recebe `200`.
4. Com o bloco virado e desvirado, `/erp/fiscal/config` continua no 3002 (o destino de produção).
5. Tarefas: com as duas chaves trocadas, só o sistema novo apaga sessões mortas (contar linhas apagadas em cada log).
