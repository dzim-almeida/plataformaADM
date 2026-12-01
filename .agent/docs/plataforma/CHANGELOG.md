# Plataforma — Histórico de alterações

## 2026-12-01 — PLAT-01 Esqueleto do `apps/api`, configuração e logs

**Módulos afetados:** plataforma
**Onde:** apps/api (novo), `package.json` e `package-lock.json` da raiz, `CLAUDE.md`

### Adicionado
- Workspace `apps/api` (`@startbig/api`): TypeScript `strict`, build para `dist/`, porta 3002.
- `plataforma/config`: configuração validada com Zod no boot; sem `DATABASE_URL`, `JWT_SECRET` ou `LICENCA_PUBLIC_KEY` a API não sobe.
- `plataforma/logs`: pino em JSON e uma linha `tipo: "chamada"` por requisição (rota-padrão, status, duração, licença, versão do ERP).
- Vitest com os projetos `unidade` e `integracao`; scripts `dev:api` e `test:api` na raiz.

### Decisões
- `@types/express` acrescentado (aprovado pelo usuário); `supertest` trocado pelo `fetch` do Node e `@swc/core` fixado na versão do legado, para não mudar versões que o legado usa (revisão 1 da spec).
- Dependências instaladas com o npm 11 (o npm 10.9.9 quebra com o Vitest).

## 2026-12-01 — Planejamento da série

**Módulos afetados:** plataforma
**Onde:** `.agent/` (só documentação)

### Adicionado
- Acordo de decisões (`ACORDO.md`), 11 specs no backlog, índice e roteiro de implementação.
