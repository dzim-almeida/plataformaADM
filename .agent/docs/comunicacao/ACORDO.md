# Acordo — `comunicacao` (fase 2 · série de migração do módulo)

> Escrito na skill `spec` §2.2. Decisões numeradas (`D-NN`) para as specs e os testes citarem. **Nenhuma spec da série é escrita antes de este acordo ser aprovado.**

**Status:** Rascunho (2026-12-03), aguardando revisão do usuário

## 1. Contexto

### 1.1. Material lido

- Plano de Refatoração (25/11/2026) e o resumo em [`_arquitetura/README.md`](../_arquitetura/README.md) e [`SUMMARY.md`](../_arquitetura/SUMMARY.md).
- [`comunicacao/README.md`](./README.md) (visão do módulo) e o [acordo da plataforma](../plataforma/ACORDO.md) (D-19: eventos e outbox entram na série da fase 2).
- Código do legado: `core/email/`, `common/notificacao/`, `features/email/`, os serviços que mandam e-mail e o `cron.service.ts`.
- O módulo `backup` (SUMMARY e acordo), por ser o primeiro a precisar de e-mail por evento.

### 1.2. Fatos do sistema que moldaram as decisões

| # | Fato | Onde |
|---|------|------|
| F1 | Existe **um** `EmailService` com 16 métodos (um por tipo de e-mail) e 665 linhas, e o layout HTML tem outras 176 | `apps/server/src/core/email/email.service.ts`, `email-layout.ts` |
| F2 | O envio é pelo Resend, e **cada envio grava o desfecho** em `emails_log` (ENVIADO ou FALHOU), inclusive o HTML. Se o Resend falha, **o erro estoura para quem chamou** | `email.service.ts:51-66` |
| F3 | Se gravar o histórico falha, só avisa no log: o histórico é auxiliar | `email.service.ts:72-86` |
| F4 | Há **12 tipos** de e-mail no histórico (`TipoEmail`) | `email.service.ts:13-17` |
| F5 | **6 serviços** chamam o `EmailService` direto, dentro da lógica de negócio: `cliente`, `cron`, `dispositivos`, `financeiro`, `fiscal-franquia` e `fiscal-excedente`. Nenhum espera o commit | grep em `apps/server/src` |
| F6 | Há um **segundo caminho de envio**: `erp-usuario.service.ts` cria o próprio cliente Resend e manda 3 e-mails **sem gravar histórico** | `features/erp/erp-usuario.service.ts:5-7, 102, 144, 176` |
| F7 | O push usa `web-push` com chaves VAPID e hoje só um disparo existe: `notificarPagamento` (chamado no `financeiro`) | `common/notificacao/notificacao.service.ts:212`, `financeiro.service.ts:317, 1076` |
| F8 | `emails_log` e `inscricoes_push` são tabelas do `public`; o painel lê o histórico por `GET /email/historico` e gerencia push por `/notificacao/*` | `schema.prisma` (`EmailLog`, `InscricaoPush`), controllers |
| F9 | O sistema novo **ainda não tem eventos, outbox nem ouvintes**: o acordo da plataforma adiou isso para esta série (D-19) | `plataforma/ACORDO.md` |
| F10 | O módulo `backup` do sistema novo **não publica eventos** (acordo do backup D-20). O e-mail de retenção continua sendo do legado (`cron.service.ts:256`) | `backup/ACORDO.md`, `cron.service.ts` |
| F11 | O legado está congelado: **não vai publicar eventos**. Só os módulos já migrados, no sistema novo, publicam | plano §4, regra `legacy-server` |

**A consequência de F5 + F11 é a decisão mais importante desta série:** a `comunicacao` só consegue reagir a eventos de módulos **que já estão no sistema novo**. Hoje só o `backup` está. Os outros e-mails (cobrança, fiscal, licença, cadastro) continuam sendo mandados pelo legado até o módulo que os dispara migrar (fases 3, 4, 5 e 6).

## 2. Decisões

### A. Arquitetura e modelo de dados

| ID | Decisão | Motivo | Alternativa descartada |
|----|---------|--------|------------------------|
| D-01 | A série constrói o **motor de eventos** em `plataforma/eventos`: tabela `outbox` gravada **na mesma transação** do fato (usa a unidade de trabalho que já existe), entrega pelo pg-boss, depois do commit | Cumpre o plano §6 e a D-19 da plataforma; nenhum e-mail sai sobre algo que não foi salvo | Chamar o `EmailService` direto de dentro do caso de uso (é o que o legado faz, e é o problema) |
| D-02 | Dois tipos de ouvinte: **síncrono** (roda dentro da transação, se falhar nada grava) e **assíncrono** (recebe pela outbox). A `comunicacao` só tem ouvintes **assíncronos** | Plano §6; e-mail e push não podem desfazer um pagamento | Ouvinte de e-mail síncrono |
| D-03 | Cada e-mail migra **junto do módulo que o dispara**. Na fase 2 a `comunicacao` assume o motor, o envio, o layout, o histórico e o push, e **um único** e-mail: o aviso de retenção do backup (F10). Os demais seguem no legado | F5 e F11: sem evento do legado, não há como reagir | Reimplementar todos os 12 tipos agora, disparados por quem? Ficariam sem uso e sem teste real |
| D-04 | `emails_log` e `inscricoes_push` **ficam no `public`** durante a série, lidas e gravadas por adaptadores SQL de `infra/legado/` (como o backup faz com `backups`). O schema `comunicacao` nasce numa spec final, depois que o legado parar de mandar e-mail | O legado ainda grava `emails_log` em todos os envios (F2): duas escritoras na mesma tabela | Mover agora: quebraria a tela de histórico do legado |
| D-05 | O **layout HTML** (`email-layout.ts`) é copiado para `comunicacao/infra/` sem mudar o visual. Cada e-mail novo é uma **função pura** (dados entram, HTML sai), testada por comparação do HTML | Reaproveitamento (plano §3); regra de negócio sem banco nem Resend | Reescrever o layout |
| D-06 | O envio vira uma **porta** (`EnviadorDeEmail`) com implementação Resend e uma em memória para testes. **Um único caminho** de saída: o `Resend` direto de `erp-usuario.service.ts` (F6) **não** é copiado | README do módulo §3 e §7 | Manter dois caminhos |
| D-07 | Falha de envio **não estoura** para quem publicou o evento. O pg-boss tenta de novo (3 tentativas, espera crescente) e o histórico grava `FALHOU` com o erro **na última tentativa** | Quem publica já terminou; o legado devolvia o erro ao chamador (F2), o que não faz sentido assíncrono | Perder o e-mail em silêncio |
| D-08 | Cada evento tem um **id único** e cada entrega é **idempotente** por (id do evento, ouvinte): se o pg-boss repetir, o segundo envio não acontece | Retentativa não pode mandar o mesmo e-mail duas vezes | Confiar em "talvez não repita" |
| D-09 | Os eventos são tipos com **schema Zod** exportados pelo `index.ts` do módulo que publica. A `comunicacao` importa **só** desse `index.ts` | Regra de fronteira do plano §6, verificada pelo dependency-cruiser | Evento como objeto solto |

### B. Regras de negócio

| ID | Decisão | Motivo | Alternativa descartada |
|----|---------|--------|------------------------|
| D-10 | O e-mail de retenção do backup **passa a sair por evento** (`RetencaoProxima`, publicado pelo `backup`). O texto e o momento ficam **iguais** ao legado (`enviarAvisoRetencaoBackup`, `cron.service.ts:256`) | Mudar o texto não é escopo; o suporte já conhece o e-mail | Reescrever o conteúdo |
| D-11 | O legado ganha uma chave `EMAIL_RETENCAO_NO_LEGADO` (padrão ligada) para desligar **só** esse envio, do mesmo jeito que o backup fez com `BACKUP_TAREFAS_NO_LEGADO` (BKP-06). **Nunca** os dois ligados na mesma janela | Evita e-mail em dobro na virada | Remover o envio do legado direto |
| D-12 | O push mantém o único disparo de hoje, o **pagamento** (F7), **mas só pelo legado** enquanto o `financeiro` não migrar. A `comunicacao` entrega a **capacidade** (inscrever, desinscrever, testar, enviar) e o ouvinte de `PagamentoConfirmado` fica pronto e testado, **sem receber evento real** até a fase 6 | F11 | Mexer no legado para publicar evento |

### C. Contrato da API

| ID | Decisão | Motivo | Alternativa descartada |
|----|---------|--------|------------------------|
| D-13 | Nenhuma rota do **ERP** é afetada: e-mail e push não têm rota `/erp/*`. Não há `legado-erp` nesta série | F8: só o painel as chama | Criar adaptador sem rota para adaptar |
| D-14 | As rotas do **painel** (`/email/historico`, `/notificacao/*`) ganham versão `/v2` com envelope `{ data }`, e o painel passa a usá-las **na virada**, não antes | Regra `api-contract`; o painel hoje fala com o legado | Mudar o painel junto da construção |

### D. Migração

| ID | Decisão | Motivo | Alternativa descartada |
|----|---------|--------|------------------------|
| D-15 | Como no backup (ADR-001 do backup): **construir antes da virada**. Toda a série pode ser feita e testada sem VPS; a virada fica numa spec final | Acesso à VPS indisponível (ADR-003 do backup) | Esperar a VPS para começar |
| D-16 | A virada **só acontece depois** da virada do backup e uma semana estável, porque o e-mail de retenção depende de o `backup` publicar eventos | A ordem do plano é do menor para o maior risco | Virar os dois juntos |

## 3. Consequências

- O `backup` **passa a publicar eventos** (hoje não publica, D-20 do backup). Isso exige uma spec curta no módulo dele, tratada como mudança **de outro módulo** dentro desta série.
- O legado muda **uma vez** (a chave D-11); depois disso só some código quando a spec de remoção rodar.
- Na fase 2 o sistema novo ainda **não manda** quase nenhum e-mail real. O valor entregue é o **motor** e o **padrão**, que as fases 3 a 6 reutilizam, e a eliminação de risco do e-mail antes do dinheiro.
- A tela de histórico do painel continua certa durante toda a série, porque as duas pontas gravam a mesma tabela.

## 4. Rotas e códigos de erro

| Método e rota | Quem chama · segurança | Códigos de erro |
|---------------|------------------------|-----------------|
| `GET /v2/emails` | Painel · admin | — |
| `GET /v2/emails/{id}` | Painel · admin | `EMAIL_INEXISTENTE` |
| `GET /v2/notificacoes/config` | Painel · admin | — |
| `GET /v2/notificacoes/aparelhos` | Painel · admin | — |
| `POST /v2/notificacoes/aparelhos` | Painel · admin | `INSCRICAO_INVALIDA` |
| `DELETE /v2/notificacoes/aparelhos` | Painel · admin | — |
| `POST /v2/notificacoes/teste` | Painel · admin | `PUSH_NAO_CONFIGURADO` |

## 5. Mapeamento das specs

| Ordem | Arquivo | Lugar | Conteúdo | Depende de |
|-------|---------|-------|----------|------------|
| 1 | `SPEC-01-EVENTOS-E-OUTBOX-COMUNICACAO.md` | Sistema novo (plataforma) | Outbox, publicação na transação, entrega pelo pg-boss, ouvintes, idempotência (D-01, D-02, D-08, D-09) | — |
| 2 | `SPEC-02-EMAIL-E-HISTORICO-COMUNICACAO.md` | Sistema novo | Porta de envio, Resend, layout, histórico sobre `emails_log`, retentativa (D-04 a D-07) | 01 |
| 3 | `SPEC-03-RETENCAO-DO-BACKUP-COMUNICACAO.md` | Sistema novo (backup + comunicação) + legado | `backup` publica `RetencaoProxima`; e-mail por evento; chave `EMAIL_RETENCAO_NO_LEGADO` (D-10, D-11) | 01, 02 |
| 4 | `SPEC-04-PUSH-COMUNICACAO.md` | Sistema novo | Inscrições, `web-push`, ouvinte de pagamento pronto (D-12) | 01 |
| 5 | `SPEC-05-ROTAS-DO-PAINEL-COMUNICACAO.md` | Sistema novo | Rotas `/v2` do histórico e do push (D-14) | 02, 04 |
| 6 | `SPEC-06-VIRADA-COMUNICACAO.md` | Infra (usuário) | Virada no nginx e no painel; observação | 03, 05; virada do backup; **VPS** |
| 7 | `SPEC-07-REMOCAO-LEGADO-COMUNICACAO.md` | Legado | Apaga só o que migrou (histórico, push, e-mail de retenção) | 06 |
| 8 | `SPEC-08-SCHEMA-PROPRIO-COMUNICACAO.md` | Sistema novo | Tabelas em `comunicacao.*`, depois que o legado parar de mandar e-mail (fase 6) | 07 |

## 6. Pontos pendentes

- **P-01 — Quantas specs de construção agora?** Recomendação: escrever **uma por vez**, na ordem acima, parando a cada aprovação (skill `spec` §0).
- **P-02 — O `backup` publicar evento pode ser uma spec do módulo `backup`?** Recomendação: sim, como **BKP-11**, na série do backup, para respeitar "uma branch por módulo"; a SPEC-03 daqui dependeria dela.
- **P-03 — Onde ficam as chaves VAPID e do Resend no sistema novo?** Recomendação: variáveis obrigatórias validadas no boot (`RESEND_API_KEY`, `EMAIL_FROM`, `VAPID_*`), como o plano manda para segredos; sem elas a API só desliga o envio, não cai.

## 7. Fora do escopo (registrado)

- Os 11 outros tipos de e-mail (cobrança, fiscal, licença, cadastro) — migram com seus módulos (fases 3, 4, 5 e 6).
- Remover o `Resend` solto de `erp-usuario.service.ts` (F6) — fase 4, junto da `identidade`.
- Novos canais (SMS, WhatsApp) e preferências por cliente — sem pedido hoje.
