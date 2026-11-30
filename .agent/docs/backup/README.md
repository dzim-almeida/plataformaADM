# Backup (`backup`) — Visão geral

> Descreve **o que existe hoje** (commit `981fa71`, levantado em 2026-11-30) e o **destino no Plano de Refatoração**. Mantido pelo time: o agente só propõe mudanças.

## 1. O que é

O ERP de cada loja envia o **banco** e as **imagens** para o **Cloudflare R2**. A API nunca entrega as credenciais do R2 ao ERP: ela gera **URLs assinadas** de poucos minutos para enviar e baixar. O admin acompanha os backups e os eventos de cada licença no painel; avisos de atraso e de retenção saem por e-mail.

## 2. Lugar no plano

| Campo | Valor |
|-------|-------|
| Camada | **Negócio** |
| Fase da migração | **1 · Backup** — o **módulo modelo** do time (isolado e sem dinheiro) |
| Tabelas que são dele | backup |
| Publica (eventos) | `BackupAtrasado`, `RetencaoProxima` |
| Escuta | — |
| Pode chamar (`index.ts`) | `licenca` (direitos e servidor atual), `identidade`, `catalogo` |

Por ser o primeiro módulo, ele **define o padrão** que os outros copiam: estrutura de pastas, portas, testes em memória, testes de contrato, adaptador `legado-erp` e virada no nginx. Documente bem as decisões dele (`ACORDO.md`, `learn/`).

## 3. Onde está o código

| Parte | Hoje (legado) | Alvo |
|-------|---------------|------|
| Rotas do ERP | `features/erp/erp-backup.controller.ts` + `erp-backup.service.ts` (`/erp/backup/*`) | `modulos/backup/http/` (`/v2/erp/backups...`) + `legado-erp` |
| Painel | `features/backup/` (`/backups/*`) | `modulos/backup/http/` |
| R2 | `common/storage/storage.service.ts` | `modulos/backup/infra/` (porta de armazenamento) |
| Tarefas | trechos do `features/cron` (pendentes expirados, verificação dos confirmados, backups de licenças mortas, poda de eventos) | tarefas do módulo (pg-boss) |
| Banco | model `Backup` no `prisma/schema.prisma` | schema `backup` |
| Painel (telas) | `apps/web/src/app/backups/`; laboratório em `app/debug/_temas/TemaBackup.tsx` e `api/debug/backup-upload` | `(painel)/backups/`; laboratório removido (S4) |

## 4. Rotas atuais

| Rota | Quem chama |
|------|------------|
| `POST /erp/backup/url-upload` | ERP (pede URL assinada para enviar) |
| `POST /erp/backup/confirmar` | ERP (avisa que o envio terminou) |
| `GET /erp/backup/status` | ERP |
| `POST /erp/backup/url-download` | ERP (restaurar) |
| `GET /backups`, `GET /backups/:licencaId/eventos`, `POST /backups/:licencaId/url-download` | Painel |

Contratos: `docs/erp-backup-contrato.md`, `docs/backup-contrato-resposta-v2.md`, `docs/erp-portas-de-entrada-backup.md`, `docs/backup-plano-cadeia.md`, `docs/backup-plano-manifesto.md`.

## 5. Conceitos e vocabulário

| Termo | Significado |
|-------|-------------|
| **URL assinada** | Endereço temporário que permite enviar ou baixar um arquivo do R2 sem ter a senha do R2 |
| **banco.zip / imagens.zip** | Os dois arquivos de cada licença, sobrescritos a cada backup |
| **Retenção** | Por quanto tempo o backup fica guardado; aviso antes de apagar |
| **Servidor atual** | Só o servidor da loja (não os caixas) deve enviar backup — regra trazida pelo branch `fix/licenca-seguranca`, ainda fora do `main` |

## 6. Fluxos principais

1. ERP pede URL de envio → API confere a licença (e, com o branch `fix/licenca-seguranca`, o servidor atual) → devolve URL assinada → ERP envia direto ao R2 → ERP confirma.
2. Tarefa agendada → backup atrasado ou retenção perto do fim → (alvo) `BackupAtrasado` / `RetencaoProxima` → comunicação avisa.
3. Admin baixa um backup pelo painel (URL assinada).

## 7. Achados do code review ligados ao módulo

- **S4** `/api/debug/backup-upload` só confere se existe um cookie `token`, sem validá-lo.
- Uma única tarefa agendada mexe em backup junto com outros quatro assuntos.
- Ponto forte: o backup já usa URL assinada e as credenciais ficam só na API.

## 8. Referências

Contratos acima · `scripts/testar-backup-r2.ts`, `simular-limpeza-backup.ts`, `checar-elos-backup.ts`, `sincronizar-inventario-backup.ts` · Plano §5 (fase 1).
