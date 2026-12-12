# Fiscal — Histórico de alterações

> Acumulado, mais recente no topo. Uma entrada por spec concluída (ou por mudança de comportamento na trilha leve). Skill `doc` §7.2.

## 2026-12-12 — FIS-01 Base do módulo fiscal (NotaBig) e base Prisma do `apps/api`

**Módulos afetados:** fiscal (nasce aqui), plataforma (config, banco), backup (divide a base Prisma)
**Onde:** apps/api, `.github/workflows/api.yml`, `infra/deploy.sh`, `CLAUDE.md`

### Adicionado
- Módulo `apps/api/src/modulos/fiscal/` com `GET /v2/fiscal/eu` (só admin): de quem é o token da NotaBig, **todas** as permissões, `tokenVenceEm` e `aviso` (texto quando faltam 30 dias ou menos; senão `null`). Resposta em `camelCase`, schema fechado.
- Configuração `NOTABIG_URL_BASE`, `NOTABIG_TOKEN`, `NOTABIG_CHAVE_TESTE`, `NOTABIG_TIMEOUT_MS` (30000), `FISCAL_AMBIENTES_LIBERADOS` (`2`), `FISCAL_AVISO_VENCIMENTO_DIAS` (30) e `FISCAL_ANEXAR_REGISTRO` (`false`). Sem URL e token, as rotas respondem 503 `NOTABIG_NAO_CONFIGURADA`; só um dos dois derruba o boot.
- Cliente HTTP da NotaBig (`fetch` do Node): cabeçalhos, `X-Request-Id` em UUID (o `$request_id` do nginx ganha os hífens), tempo máximo, 429 com `Retry-After`, **sem retentativa**, uma linha de log por chamada (sem token, chave, corpo nem CNPJ inteiro).
- Tradução comum dos erros: `NOTABIG_CREDENCIAL_RECUSADA`, `NOTABIG_SEM_PERMISSAO`, `NOTABIG_CONFIGURACAO_INVALIDA`, `NOTABIG_LIMITE_DE_PEDIDOS`, `NOTABIG_SEM_RESPOSTA` e `NOTABIG_RESPOSTA_INESPERADA`, todos com `detalhes: null`.
- Base Prisma do `apps/api`: `prisma`, `@prisma/client` e `@prisma/adapter-pg` 7.8.0; `prisma.config.ts` (só `DATABASE_URL`; tabela de migrações no schema `api_migracoes`); `schema.prisma` com o schema `fiscal` e sem model; `ClienteDoPrisma` (pool próprio de 5 conexões); scripts `prisma:gerar` e `prisma:migrar`; passo no CI; `prisma:migrar` no `deploy.sh`; migrações do `apps/api` no banco descartável dos testes; regra de fronteira `prisma-so-na-infra`.

### Decisões
- Ajustes da implementação (nenhum muda o escopo) na Revisão 3 da spec: `importFileExtension = "js"` no gerador, `requisicaoId` no `Contexto`, regra `prisma-so-na-infra` só para código de produção, client gerado fora da varredura de ciclos.
- DV-35: o guard de admin do `/v2` não confere papel; o 403 "não admin" do critério 14 ficou não verificado e é decisão do usuário (a plataforma não foi alterada).
