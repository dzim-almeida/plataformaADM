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
2. **O guard global da licença (S2) sobe para o bloco A (SPEC-03).** Ele precisa da SPEC-01 e da SPEC-02, e fecha o S2 para todas as rotas
   `/v2/erp/*` (backup, fiscal e as futuras da licença) antes de existir o conectar novo.
3. **As gravações de contrato vêm cedo (SPEC-04), não só antes da virada.** A ADR-004 permite gravar só antes da virada, mas a
   skill `strangler` grava primeiro: o domínio e os casos de uso são escritos olhando as respostas reais, e o `legado-erp`
   (SPEC-08) já nasce com a régua. Ela anda em paralelo com o domínio.
4. **O painel é um bloco separado (C).** As rotas do painel têm risco e janela diferentes das do ERP, e duas ações dependem de
   fases que não existem (e-mail e Stripe). Virar o ERP primeiro (SPEC-12) não precisa esperar o painel.
   **O dono decidiu (D-19, 2026-12-23) que o painel espera as fases 2 e 6 e vira de uma vez:** os passos 13 e 14 estão parados.

| Passo | Spec | Módulo (skill `doc`) | Lugar | Depende de | Skills |
|-------|------|----------------------|-------|------------|--------|
| 1 | SPEC-01 | licenca | Sistema novo | Embrião, ADR-001 aceita | `tdd` |
| 2 | SPEC-02 | licenca (afeta fiscal, backup) | Sistema novo | SPEC-01 | `tdd`, `strangler` (rodar contratos) |
| 3 | SPEC-03 | licenca (afeta fiscal, backup) | Sistema novo | SPEC-01, SPEC-02 | `tdd` |
| 4 | SPEC-04 | licenca | Sistema novo (testes) | LIC-05/06/09 do legado na `develop` | `strangler` §2 |
| 5 | SPEC-05 | licenca | Sistema novo | SPEC-01 | `tdd` |
| 6 | SPEC-06 | licenca | Sistema novo | SPEC-05 | `tdd` |
| 7 | SPEC-07 | licenca | Sistema novo | SPEC-03, SPEC-06 | `tdd` |
| 8 | SPEC-08 | licenca (afeta legado-erp) | Sistema novo | SPEC-04, SPEC-07 | `strangler` §4 |
| 9 | SPEC-09 | licenca | Sistema novo | SPEC-07 | `tdd` |
| 10 | SPEC-10 | licenca | Legado | — | `tdd` |
| 11 | SPEC-11 | licenca | Legado | SPEC-05 (formato da chave) | `tdd` |
| 12 | SPEC-12 | licenca | Infra (dono) | 08, 09, 10, Portão A, P-04, fiscal estável | `strangler` §5, `verify` |
| 13 (parado) | SPEC-13 | licenca | Sistema novo | SPEC-07, fases 2 e 6 | `tdd`, `strangler` |
| 14 (parado) | SPEC-14 | licenca | Infra (dono) | SPEC-13 | `strangler` §5, `verify` |
| 15 | SPEC-15 | licenca | Legado | Parte 1: 12 com 7 dias estáveis. Parte 2: 14 com 7 dias estáveis | `strangler` §6 |
| 16 | SPEC-16 | licenca | Sistema novo | SPEC-15, fases 4 e 6 | `migration` |

## 2. Pontos de atenção por passo

### Passo 1 — SPEC-01 (`obterDireitos`)
- A lista de módulos segue a regra do **token** (base + plano + extras), não a do SQL atual do fiscal (D-07). A diferença só
  aparece se um módulo-base for `NFE`; a SPEC-02 confere isso antes de trocar.
- Datas das colunas sem fuso: ler com `AT TIME ZONE 'UTC'` (aprendizado `_shared/learn/2026-12-01-datas-do-prisma-no-pg-sem-fuso.md`).
- **Perguntas antes:** nenhuma (D-01, D-04 e D-07 fechadas).
- **Pronto quando:** os 14 casos da §10 passam e o dependency-cruiser segue sem violação.

### Passo 2 — SPEC-02 (consumidores)
- O fiscal está em produção (informação do dono, D-23): rodar **antes** e **depois** os contratos do fiscal
  (`apps/api/testes/fiscal-legado-erp-contrato.test.ts`) e os 50 do backup. Nenhuma resposta pode mudar.
- O `assumirServidorSeVazio` sai do backup e vai para a licença: a exceção da ADR-002 do backup acaba (a nota na ADR fica para
  quando os docs do backup estiverem livres).
- **Perguntas antes:** nenhuma (P-02 e P-06 respondidas; a P-04 só trava as viradas).
- **Pronto quando:** os 12 casos passam, os contratos do fiscal e do backup seguem verdes e `grep -rn "public.licencas" apps/api/src/modulos/{fiscal,backup}` não acha nada.

### Passo 3 — SPEC-03 (guard global da licença)
- O guard mora no módulo licença e é registrado com `APP_GUARD`. A plataforma não muda e não tem porta para a licença: ela só confere
  assinatura, versão do ERP e JWT do admin.
- O cache guarda **fatos** por 30 s, nunca o resultado. Carência só com `@PermiteCarencia()`.
- As rotas antigas ficam fora até a SPEC-15 (D4): as gravações do fiscal e do backup precisam continuar iguais.
- **Cuidado:** a ponte `/erp/fiscal/*` está em produção e usa o `ErpFiscalGuard`. Os guards antigos saem só do `/v2` (P-07).
- **Perguntas antes:** nenhuma (P-07, P-08, P-09 e P-13 respondidas).
- **Pronto quando:** os 20 casos passam e os testes das rotas `/v2/erp/backups` e `/v2/erp/fiscal` continuam verdes.

### Passo 4 — SPEC-04 (gravações)
- O token muda a cada chamada: o coringa `<jwt-licenca>` confere as claims, não o texto (F19).
- As gravações são contra o legado da `develop` (com LIC-05/06/09 do legado). Ver D-22 antes da virada.
- **Pronto quando:** as gravações existem e o teste `legado-confere` passa contra o legado.

### Passos 5 e 6 — SPEC-05 e SPEC-06 (domínio e casos de uso)
- Copiar a ordem exata das checagens do legado (`dispositivo.service.ts:753-866`, `:897-953`, `:955-1034`); cada recusa tem
  o código e o status da rota antiga **e** o código do `/v2`.
- O `login` (modo `autenticado`/`servidor`) **não** entra (D-18, aceita).
- Os casos de uso leem o banco, sem o cache do guard.
- **Pronto quando:** os casos das duas specs passam sem banco.

### Passo 7 — SPEC-07 (infra e `/v2`)
- A trava das vagas é a **mesma linha** que o legado tranca (`SELECT id FROM public.licencas WHERE id = $1 FOR UPDATE`):
  durante a convivência, o login do legado e o conectar novo disputam a mesma vaga.
- `LICENCA_PRIVATE_KEY` igual à do legado (D-14): token de um sistema vale no outro.
- Heartbeat com `@PermiteCarencia()`; encerrar com `@SemVerificacaoDeLicenca()`. O teste `rotas-do-erp-padrao.test.ts` precisa mudar junto.
- **Pronto quando:** os casos passam com PostgreSQL real, incluindo a corrida de dois conectar ao mesmo tempo.

### Passo 8 — SPEC-08 (`legado-erp`)
- Três formatos de erro do legado (`{ codigo, message }`, `{ erro, detalhes }`, `message` do Nest) e o `valida: false` do
  validar. O adaptador traduz, nunca "melhora".
- **Pronto quando:** todas as gravações da SPEC-04 passam contra o adaptador.

### Passos 9 e 10 — tarefas
- As tarefas nascem desligadas. Ligar no sistema novo e desligar no legado é **na mesma janela** da virada.

### Passo 11 — SPEC-11 (chave forte no legado)
- **Pergunta antes:** nenhuma (P-01 respondida). Antes da produção, testar uma chave de 38 caracteres numa loja.

### Passos 12 e 14 — viradas
- Ver §4.
- **Antes:** Portão A, P-04 (o `rotas.conf` do repositório devolveria o fiscal ao legado se fosse publicado como está) e o código em produção
  pelo projeto `aalan-big`.

### Passo 13 — SPEC-13 (painel)
- **Parado** até as fases 2 e 6 (D-19). O painel inteiro continua no legado e vira de uma vez; a spec precisa de revisão antes de começar.
- Reativar continua sem trava, como no legado (§7, decisão 4).

### Passos 15 e 16
- A remoção é parcial (D-18). A parte 1 (ERP) não espera o painel; a parte 2, sim (D-19). A exceção das rotas antigas (D4) termina na parte 1, com o erro
  no formato antigo (P-10). O schema próprio fica bloqueado até as fases 4 e 6 (D-02).

## 3. Verificação final ponta a ponta (skill `verify`)

Com PostgreSQL descartável, legado (3001), sistema novo (3002) com `LICENCA_ROTAS_ATIVAS=true` e um nginx local apontando as
rotas da licença para o sistema novo:

| Fluxo | Resultado esperado |
|-------|--------------------|
| ERP antigo: `POST /erp/conectar` com chave e HWID | `201`, mesmo corpo do legado; token aceito pelo `GET /erp/backup/status` do legado e pelo `/v2/erp/backups/status` |
| Dois caixas conectando juntos numa licença de 1 vaga | Um entra, o outro recebe `400` com a mensagem de limite |
| Caixa sem heartbeat por 11 minutos | A vaga dele vale para outro caixa |
| Admin revoga a licença | Próximo `/erp/validar` → `valida: false`; `/v2/erp/*` → `403 LICENCA_REVOGADA` em até 30 s |
| Admin reativa a licença | `/v2/erp/conexoes` aceita na hora; as outras `/v2/erp/*` voltam em até 30 s |
| Loja com licença revogada encerra a conexão | `/v2/erp/conexoes/encerrar` → `200` |
| Servidor antigo depois da troca (login no legado) | `/erp/conectar` → `400 LICENCA_TRANSFERIDA`; `/v2/erp/*` → `401 LICENCA_HWID_REVOGADO` |
| Volta no nginx no meio do teste | ERPs conectados continuam: o token do sistema novo vale no legado |
| Painel: bloquear, reativar, cortesia (no legado, D-19) | Funciona como hoje; o sistema novo enxerga a mudança em até 30 s |

## 4. Virada e volta

| Janela | Rotas | Spec |
|--------|-------|------|
| 1 | `/erp/{conectar,validar,heartbeat,desconectar,chave-publica}` e `/licenca/{conectar,validar,heartbeat,desconectar,chave-publica}`; tarefas trocadas | SPEC-12 |
| 2 (parada) | Todas as rotas do painel da licença, de uma vez, depois das fases 2 e 6 (D-19) | SPEC-14 |

- **Sinais a observar por uma semana** (comparados com a semana anterior no legado): 5xx por rota; p95; chamadas por
  `X-ERP-Versao`; quantidade de `LIMITE_DISPOSITIVOS` e `LICENCA_TRANSFERIDA` por dia; conectar com `semHwid` (D-11);
  contagem de sessões vivas por licença (não pode passar do limite).
- **Como devolver ao legado:** trocar as linhas das rotas no `infra/nginx/rotas.conf` (roteiro em `infra/nginx/README.md`),
  `nginx -s reload` e religar as tarefas do legado (`LICENCA_TAREFAS_NO_LEGADO=true`). Os tokens continuam valendo (D-14).
- Nunca na mesma janela de outra virada de risco alto (D-21).

## 5. Branches e entrega

- Uma branch para a série: `feat/licenca` a partir da `develop`; um commit por spec concluída; um PR no fim, aberto pelo dono.
- O bloco A pode sair antes, num PR próprio, se o dono quiser levá-lo à produção (D-22: por PR ao projeto `aalan-big`, só com pedido explícito).
- Specs de legado (SPEC-10, SPEC-11, SPEC-15) e de infra (SPEC-12, SPEC-14) seguem na mesma branch; a execução na VPS é do dono.
