# Backup — Resumo da implementação

_Última atualização: 2026-12-01 (passagem para a sessão de implementação)_

## Onde o módulo está

**Pronto para implementar, ainda sem código.** O [acordo](./ACORDO.md) (D-01 a D-23), as ADR-001 e ADR-002 e as [9 specs](../../specs/backup/README.md) estão aprovados. A base do sistema novo (plataforma, PLAT-01 a PLAT-09) está pronta na branch `feat/plataforma`, em revisão no PR dzim-almeida/plataformaADM#2.

## O que está pronto

| Área | Entrega | Spec |
|------|---------|------|
| Planejamento | Acordo, ADRs, specs, índice e roteiro | — |

## Como retomar (sessão nova)

**Branch:** `feat/backup`, que nasceu da `feat/plataforma`. Um commit por spec concluída e, no fim, **um PR `feat/backup` → `develop`** (decisão do usuário: um PR por módulo). O usuário revisa no fim.

**Specs liberadas agora** (nenhuma pendência externa), na ordem do [roteiro](../../specs/backup/ROTEIRO-IMPLEMENTACAO.md):

1. **BKP-02** — domínio, portas e casos de uso (testes em memória)
2. **BKP-03** — infra (SQL sobre o `public`, R2, auditoria) e as 7 rotas `/v2`
3. **BKP-04** — tarefas no pg-boss, desligadas por padrão
4. **BKP-06** — chave `BACKUP_TAREFAS_NO_LEGADO` no cron do legado (independe das outras)

**Bloqueadas:** BKP-01 e BKP-05 esperam a LIC-05 na `develop` (PR dzim-almeida/plataformaADM#3); BKP-07 a 09 esperam o Portão A, a virada e a fase 2. Se a LIC-05 entrar na `develop` durante a sessão, **perguntar ao usuário** antes de seguir para a BKP-01.

**Onde está a regra a copiar:** o legado **com a LIC-05**, que ainda não está na `develop`:

```bash
git show origin/fix/licenca-seguranca:apps/server/src/features/erp/erp-backup.service.ts
```

O painel e as tarefas: `apps/server/src/features/backup/backup.service.ts` e `apps/server/src/features/cron/cron.service.ts`. Os textos exatos das mensagens estão na BKP-02 §6.3.

**O que a plataforma já oferece** (ver [`docs/plataforma/SUMMARY.md`](../plataforma/SUMMARY.md)): `ErroDeNegocio` (`plataforma/erros`), `UnidadeDeTrabalho` e `BancoDeDados` (`plataforma/banco`), `@RotaDoErp/@RotaDoAdmin/@RotaDoErpLegada/@RotaPublica` (`plataforma/seguranca`), `@FormatoLegado`/`ErroNoFormatoLegado` e `@RespostaV2` (`plataforma/http`), `Agendador` (`plataforma/agendador`), `Configuracao` com `BACKUP_*` (`plataforma/config`), ferramenta de contratos (`apps/api/testes/contrato/`).

**Ambiente (leia antes de instalar ou testar):**

- Instalar dependência com o **npm 11** (`npx -y npm@11.21.2 install ...`) e comparar o `package-lock.json` antes e depois: dependência nova **não** pode mudar versão de pacote que o legado usa sem perguntar ao usuário. Na plataforma isso foi resolvido fixando a mesma versão do legado (ex.: o `@aws-sdk/*` da BKP-03 é o 3.1095.0, o mesmo do legado).
- PostgreSQL de teste **fora** do scratchpad (`/var/lib/postgresql/...`) e `TESTE_DATABASE_URL` local. Aprendizados em [`docs/_shared/learn/`](../_shared/learn/README.md).
- Código do legado nos testes só por `importarDoLegado()` (o `strict` do `apps/api` não pode entrar no legado).

**Preferências do usuário:** programador iniciante; todo código comentado em PT-BR, linha a linha. Perguntas em **lotes pequenos, com 3 alternativas e uma recomendação**. Desvio de spec, dependência nova ou mudança no legado fora da spec → perguntar antes.

## Pendências conhecidas

- LIC-05 na `develop` (PR #3) para BKP-01 e BKP-05.
- Portão A (`X-ERP-Versao` no ERP desktop, PLAT-10, PLAT-11, PLAT-12) antes da virada (BKP-07).
