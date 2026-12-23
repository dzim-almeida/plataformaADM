# Roteiro de implementação — Licença (fase 5)

> Ordem, pontos de atenção, perguntas a responder antes de cada passo, verificação final e virada. Skill `spec` §2.7.
> Termos usados aqui, explicados uma vez:
> - **Porta:** uma interface (lista de métodos) que o caso de uso usa sem saber quem a implementa (banco, teste em memória).
> - **Caso de uso:** uma classe com um método `executar`, uma por ação (conectar, validar...).
> - **Guard:** código que roda antes da rota e decide se a chamada pode passar.
> - **Outbox:** tabela onde o evento é gravado junto com a transação e enviado depois do commit (ainda não existe no sistema novo).
> - **Virada:** trocar no nginx quem responde uma rota (do legado para o sistema novo). **Volta:** trocar de novo.
> - **Gravação de contrato:** pedido e resposta reais do legado, salvos em arquivo, que viram teste para o sistema novo responder igual.

## 1. A ordem, e por que ela mudou em relação à sugestão

Sugestão do dono: (1) `obterDireitos`, (2) domínio puro, (3) casos de uso, (4) virada com contratos gravados antes,
(5) remoção do legado. A série mantém a espinha e faz quatro ajustes:

1. **A leitura vira duas specs (SPEC-01 e SPEC-02).** Criar `obterDireitos` é assunto da licença; trocar o SQL dentro do fiscal
   e do backup mexe em módulos que estão (ou vão estar) em produção. Separadas, a SPEC-01 vai sem risco e a SPEC-02 entra
   numa janela própria, com os contratos do fiscal e do backup rodando antes e depois.
2. **O guard do `/v2` (S2) sobe para o bloco A (SPEC-03).** Ele só precisa da SPEC-01, e fecha o S2 para todas as rotas
   `/v2/erp/*` (backup, fiscal e as futuras da licença) antes de existir o conectar novo.
3. **As gravações de contrato vêm cedo (SPEC-04), não só antes da virada.** A ADR-004 permite gravar só antes da virada, mas a
   skill `strangler` grava primeiro: o domínio e os casos de uso são escritos olhando as respostas reais, e o `legado-erp`
   (SPEC-08) já nasce com a régua. Ela anda em paralelo com o domínio.
4. **O painel é um bloco separado (C).** As rotas do painel têm risco e janela diferentes das do ERP, e duas ações dependem de
   fases que não existem (e-mail e Stripe). Virar o ERP primeiro (SPEC-12) não precisa esperar o painel.

| Passo | Spec | Módulo (skill `doc`) | Lugar | Depende de | Skills |
|-------|------|----------------------|-------|------------|--------|
| 1 | SPEC-01 | licenca | Sistema novo | Embrião, ADR-001 aceita | `tdd` |
| 2 | SPEC-02 | licenca (afeta fiscal, backup) | Sistema novo | SPEC-01 | `tdd`, `strangler` (rodar contratos) |
| 3 | SPEC-03 | licenca (afeta plataforma) | Sistema novo | SPEC-01 | `tdd` |
| 4 | SPEC-04 | licenca | Sistema novo (testes) | LIC-05/06/09 do legado na `develop` | `strangler` §2 |
| 5 | SPEC-05 | licenca | Sistema novo | SPEC-01 | `tdd` |
| 6 | SPEC-06 | licenca | Sistema novo | SPEC-05 | `tdd` |
| 7 | SPEC-07 | licenca | Sistema novo | SPEC-03, SPEC-06 | `tdd` |
| 8 | SPEC-08 | licenca (afeta legado-erp) | Sistema novo | SPEC-04, SPEC-07 | `strangler` §4 |
| 9 | SPEC-09 | licenca | Sistema novo | SPEC-07 | `tdd` |
| 10 | SPEC-10 | licenca | Legado | — | `tdd` |
| 11 | SPEC-11 | licenca | Legado | P-01 respondida | `tdd` |
| 12 | SPEC-12 | licenca | Infra (dono) | 08, 09, 10, Portão A, fiscal estável | `strangler` §5, `verify` |
| 13 | SPEC-13 | licenca | Sistema novo | SPEC-07 | `tdd`, `strangler` |
| 14 | SPEC-14 | licenca | Infra (dono) | SPEC-13 | `strangler` §5, `verify` |
| 15 | SPEC-15 | licenca | Legado | 12 e 14 com 7 dias estáveis | `strangler` §6 |
| 16 | SPEC-16 | licenca | Sistema novo | SPEC-15, fases 4 e 6 | `migration` |

## 2. Pontos de atenção por passo

### Passo 1 — SPEC-01 (`obterDireitos`)
- A lista de módulos segue a regra do **token** (base + plano + extras), não a do SQL atual do fiscal (D-07). A diferença só
  aparece se um módulo-base for `NFE`; a SPEC-02 confere isso antes de trocar.
- Datas das colunas sem fuso: ler com `AT TIME ZONE 'UTC'` (aprendizado `_shared/learn/2026-12-01-datas-do-prisma-no-pg-sem-fuso.md`).
- **Perguntas antes:** D-01 (ADR-001), D-04 e D-07.
- **Pronto quando:** os 14 casos da §10 passam e o dependency-cruiser segue sem violação.

### Passo 2 — SPEC-02 (consumidores)
- O fiscal está em produção (informação do dono, D-23): rodar **antes** e **depois** os contratos do fiscal
  (`apps/api/testes/fiscal-legado-erp-contrato.test.ts`) e os 50 do backup. Nenhuma resposta pode mudar.
- O `assumirServidorSeVazio` sai do backup e vai para a licença: a exceção da ADR-002 do backup acaba (a nota na ADR fica para
  quando os docs do backup estiverem livres).
- **Perguntas antes:** D-05, D-23, P-02.
- **Pronto quando:** os 12 casos passam, os contratos do fiscal e do backup seguem verdes e `grep -rn "public.licencas" apps/api/src/modulos/{fiscal,backup}` não acha nada.

### Passo 3 — SPEC-03 (guard do `/v2`)
- O guard fica assíncrono só no caso `erp` (rotas `/v2`). O caso `erp-legado` **não muda** (D-12): as gravações do fiscal e do
  backup precisam continuar iguais.
- A plataforma não importa módulo: ela declara a porta e a licença a implementa (regra `backend-architecture` §2, regra 5).
- **Perguntas antes:** D-12 (cache de 30 s).
- **Pronto quando:** os 11 casos passam e os testes das rotas `/v2/erp/backups` e `/v2/erp/fiscal` continuam verdes.

### Passo 4 — SPEC-04 (gravações)
- O token muda a cada chamada: o coringa `<jwt-licenca>` confere as claims, não o texto (F19).
- As gravações são contra o legado da `develop` (com LIC-05/06/09 do legado). Ver D-22 antes da virada.
- **Pronto quando:** as gravações existem e o teste `legado-confere` passa contra o legado.

### Passos 5 e 6 — SPEC-05 e SPEC-06 (domínio e casos de uso)
- Copiar a ordem exata das checagens do legado (`dispositivo.service.ts:753-866`, `:897-953`, `:955-1034`); cada recusa tem
  o código e o status da rota antiga **e** o código do `/v2`.
- O `login` (modo `autenticado`/`servidor`) **não** entra (D-18).
- **Pronto quando:** os casos das duas specs passam sem banco.

### Passo 7 — SPEC-07 (infra e `/v2`)
- A trava das vagas é a **mesma linha** que o legado tranca (`SELECT id FROM public.licencas WHERE id = $1 FOR UPDATE`):
  durante a convivência, o login do legado e o conectar novo disputam a mesma vaga.
- `LICENCA_PRIVATE_KEY` igual à do legado (D-14): token de um sistema vale no outro.
- **Pronto quando:** os casos passam com PostgreSQL real, incluindo a corrida de dois conectar ao mesmo tempo.

### Passo 8 — SPEC-08 (`legado-erp`)
- Três formatos de erro do legado (`{ codigo, message }`, `{ erro, detalhes }`, `message` do Nest) e o `valida: false` do
  validar. O adaptador traduz, nunca "melhora".
- **Pronto quando:** todas as gravações da SPEC-04 passam contra o adaptador.

### Passos 9 e 10 — tarefas
- As tarefas nascem desligadas. Ligar no sistema novo e desligar no legado é **na mesma janela** da virada.

### Passo 11 — SPEC-11 (chave forte no legado)
- **Pergunta antes:** P-01 (o ERP aceita 38 caracteres?). Sem resposta, a spec não começa.

### Passos 12 e 14 — viradas
- Ver §4.

### Passo 13 — SPEC-13 (painel)
- `criar`, `renovar`, `trocar-plano` e conceder ou retirar módulo extra ficam no legado (D-19, F22): o nginx vira rota por rota.
- **Perguntas antes:** D-19.

### Passos 15 e 16
- A remoção é parcial (D-18). O schema próprio fica bloqueado até as fases 4 e 6 (D-02).

## 3. Verificação final ponta a ponta (skill `verify`)

Com PostgreSQL descartável, legado (3001), sistema novo (3002) com `LICENCA_ROTAS_ATIVAS=true` e um nginx local apontando as
rotas da licença para o sistema novo:

| Fluxo | Resultado esperado |
|-------|--------------------|
| ERP antigo: `POST /erp/conectar` com chave e HWID | `201`, mesmo corpo do legado; token aceito pelo `GET /erp/backup/status` do legado e pelo `/v2/erp/backups/status` |
| Dois caixas conectando juntos numa licença de 1 vaga | Um entra, o outro recebe `400` com a mensagem de limite |
| Caixa sem heartbeat por 11 minutos | A vaga dele vale para outro caixa |
| Admin revoga a licença | Próximo `/erp/validar` → `valida: false`; `/v2/erp/*` → `403 LICENCA_REVOGADA` em até 30 s |
| Servidor antigo depois da troca (login no legado) | `/erp/conectar` → `400 LICENCA_TRANSFERIDA`; `/v2/erp/*` → `401 LICENCA_HWID_REVOGADO` |
| Volta no nginx no meio do teste | ERPs conectados continuam: o token do sistema novo vale no legado |
| Painel: bloquear, reativar, cortesia | Mesma resposta do legado; histórico gravado |

## 4. Virada e volta

| Janela | Rotas | Spec |
|--------|-------|------|
| 1 | `/erp/{conectar,validar,heartbeat,desconectar,chave-publica}` e `/licenca/{conectar,validar,heartbeat,desconectar,chave-publica}`; tarefas trocadas | SPEC-12 |
| 2 | Rotas do painel da SPEC-13 (sem `criar`, `renovar`, `trocar-plano` e módulos extras) | SPEC-14 |

- **Sinais a observar por uma semana** (comparados com a semana anterior no legado): 5xx por rota; p95; chamadas por
  `X-ERP-Versao`; quantidade de `LIMITE_DISPOSITIVOS` e `LICENCA_TRANSFERIDA` por dia; conectar com `semHwid` (D-11);
  contagem de sessões vivas por licença (não pode passar do limite).
- **Como devolver ao legado:** trocar as linhas das rotas no `infra/nginx/rotas.conf` (roteiro em `infra/nginx/README.md`),
  `nginx -s reload` e religar as tarefas do legado (`LICENCA_TAREFAS_NO_LEGADO=true`). Os tokens continuam valendo (D-14).
- Nunca na mesma janela de outra virada de risco alto (D-21).

## 5. Branches e entrega

- Uma branch para a série: `feat/licenca` a partir da `develop`; um commit por spec concluída; um PR no fim, aberto pelo dono.
- O bloco A pode sair antes, num PR próprio, se o dono quiser levá-lo à produção (premissa D-22).
- Specs de legado (SPEC-10, SPEC-11, SPEC-15) e de infra (SPEC-12, SPEC-14) seguem na mesma branch; a execução na VPS é do dono.
