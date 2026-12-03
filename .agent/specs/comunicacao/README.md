# Specs da Comunicação (`comunicacao`) — plataformaADM

Migração dos e-mails e das notificações push do legado (`core/email/`, `common/notificacao/`, `features/email/`) para `apps/api/src/modulos/comunicacao/`. Fase **2 · Comunicação**.

> **Estado (2026-12-03):** só o [acordo](../../docs/comunicacao/ACORDO.md) existe, em **Rascunho**. **Nenhuma spec foi escrita.** Elas são escritas uma de cada vez, depois que o usuário aprovar o acordo.

## 1. Mapa das specs

| Spec | Arquivo (a criar) | Lugar | Situação | O que entrega |
|------|-------------------|-------|----------|---------------|
| COM-01 | `SPEC-01-EVENTOS-E-OUTBOX-COMUNICACAO.md` | Sistema novo (plataforma) | A escrever | Outbox e ouvintes, entrega pelo pg-boss, idempotência |
| COM-02 | `SPEC-02-EMAIL-E-HISTORICO-COMUNICACAO.md` | Sistema novo | A escrever | Envio pelo Resend, layout, histórico, retentativa |
| COM-03 | `SPEC-03-RETENCAO-DO-BACKUP-COMUNICACAO.md` | Sistema novo + legado | A escrever | Retenção do backup por evento; chave no legado |
| COM-04 | `SPEC-04-PUSH-COMUNICACAO.md` | Sistema novo | A escrever | Inscrições e envio de push |
| COM-05 | `SPEC-05-ROTAS-DO-PAINEL-COMUNICACAO.md` | Sistema novo | A escrever | Rotas `/v2` do histórico e do push |
| COM-06 | `SPEC-06-VIRADA-COMUNICACAO.md` | Infra (usuário) | A escrever | Virada e observação (precisa de VPS) |
| COM-07 | `SPEC-07-REMOCAO-LEGADO-COMUNICACAO.md` | Legado | A escrever | Remove do legado só o que migrou |
| COM-08 | `SPEC-08-SCHEMA-PROPRIO-COMUNICACAO.md` | Sistema novo | A escrever | Tabelas em `comunicacao.*` |

## 2. Dependências

```mermaid
graph TD
    S01[01 · Eventos e outbox] --> S02[02 · E-mail e histórico]
    S01 --> S04[04 · Push]
    S02 --> S03[03 · Retenção do backup]
    BKP11([BKP-11 · backup publica evento]) --> S03
    S02 --> S05[05 · Rotas do painel]
    S04 --> S05
    S03 --> S06[06 · Virada]
    S05 --> S06
    VPS([VPS + virada do backup]) --> S06
    S06 -->|7 dias estáveis| S07[07 · Remoção do legado]
    S07 --> S08[08 · Schema próprio]
```

A construção (01 a 05) **não precisa de VPS**. A virada (06) precisa.

## 3. Roteamento por tarefa

| Preciso... | Onde |
|------------|------|
| Entender por que só um e-mail migra agora | Acordo, D-03 e F11 |
| Saber como o e-mail não sai antes do commit | Acordo, D-01 e D-02 |
| Evitar e-mail em dobro na virada | Acordo, D-11 e D-16 |
| Ver quais e-mails ficam no legado | Acordo, §7 |
