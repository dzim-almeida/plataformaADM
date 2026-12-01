# CLAUDE.md

Este arquivo orienta o Claude Code (claude.ai/code) ao trabalhar neste repositório.

## Harness do agente (leia primeiro)

Antes de qualquer tarefa, leia **`.agent/AGENT.md`**. Ele é o ponto de entrada do Harness do agente:
trilhas de trabalho (completa e leve), a arquitetura-alvo do **Plano de Refatoração** (`.agent/docs/_arquitetura/`),
regras (`.agent/rules/`), skills (`.agent/skills/`), specs (`.agent/specs/`), docs por módulo (`.agent/docs/`)
e cenários de avaliação (`.agent/evals/`).
Este `CLAUDE.md` continua sendo a fonte dos **comandos, portas, variáveis de ambiente e deploy**.

## Next.js deste projeto

@AGENTS.md

## Visão do projeto

Plataforma web que sustenta o ERP desktop StartBIG das lojas: licenças, cobrança (Stripe e Asaas), fiscal (Focus NFe),
backup (Cloudflare R2) e o painel administrativo. Monorepo com npm workspaces, Node 22, PostgreSQL.

| Pasta | O que é |
|-------|---------|
| `apps/server` | API NestJS 11 **legada** (congelada: só bug e segurança). Porta `PORT`, padrão **3001** |
| `apps/web` | Painel Next.js 16 e páginas públicas. Porta **3000** |
| `apps/api` | Sistema novo (monólito modular), em construção na fase 0. Porta `PORT`, padrão **3002**; processo PM2 `api-nova` |
| `packages/database` | Prisma Client e repositórios do legado |
| `packages/schemas` | Schemas Zod compartilhados entre API e painel |
| `packages/ui` | Sem uso (achado do code review) |
| `prisma/` | `schema.prisma` do legado (schema `public`), migrações (a partir da base de 2026-12-01; as antigas em `migracoes-arquivadas/`) e seed |
| `scripts/` | Scripts de operação e diagnóstico (falam com Stripe, Asaas, R2, Focus ou alteram dados) |
| `docs/` | Contratos com o ERP (`erp-*.md`, `backup-*.md`, `renovacao-*.md`) e guias de operação |

## Comandos de desenvolvimento

Todos na raiz do repositório.

```bash
npm install                 # instala todos os workspaces e roda "prisma generate" (postinstall)
```
```bash
npm run dev                 # painel Next.js na porta 3000 (NÃO sobe a API)
```
```bash
npm run dev:server          # API legada com nodemon, porta 3001
```
```bash
npm run dev:api             # sistema novo: compila e sobe o dist/ na porta 3002 (lê apps/api/.env)
```
```bash
npm test --workspace=apps/server   # testes da API legada (node:test + banco falso, sem PostgreSQL)
```
```bash
npm run test:api            # testes do sistema novo (Vitest: unidade + integração)
                            # a integração precisa de TESTE_DATABASE_URL apontando para um PostgreSQL LOCAL
                            # (ex.: postgresql://postgres@localhost:5432/postgres): cria e apaga um banco teste_api_*
```
```bash
npm run typecheck --workspace=apps/api   # checagem de tipos do sistema novo (strict)
```
```bash
npx tsc --noEmit -p apps/server/tsconfig.json   # checagem de tipos do legado (o start NÃO checa)
```
```bash
npm run db:generate         # regenera o Prisma Client
```
```bash
npm run db:migrar           # aplica as migrações do legado (prisma migrate deploy); substitui o db:push em produção
```

Comandos que mexem em banco, build ou produção (`npm run db:push`, `npm run db:seed`, `npm run build`, `npm run deploy`)
seguem a classificação do `.agent/AGENT.md` §6: o agente só roda com confirmação, e o `deploy` nunca.

## Variáveis de ambiente

- **API:** `apps/server/.env` (copie de `apps/server/.env.example`; os comentários de lá explicam cada variável).
  Nunca versione nem leia o `.env` real.
- **Sistema novo:** `apps/api/.env` (copie de `apps/api/.env.example`). Lido pelo próprio Node (`--env-file-if-exists`):
  aqui, ao contrário do legado, a variável exportada no terminal **vence** o arquivo.
- **Painel:** `SERVER_URL` (onde está a API; padrão `http://localhost:3001`), `COOKIE_SECURE` (cookie `secure`),
  `NEXT_PUBLIC_API_URL` (usada pela página de confirmação de e-mail e pelo laboratório `/debug`).

### Armadilhas de ambiente

- **`dotenv.config({ override: true })`** em `apps/server/src/main.ts`: o `apps/server/.env` **vence** as variáveis
  exportadas no terminal. Exportar `DATABASE_URL` não muda o banco da API legada.
- **`prisma.config.ts`** carrega `apps/server/.env` e usa **`DIRECT_URL` antes de `DATABASE_URL`**. Para apontar o
  Prisma para outro banco, exporte as duas.
- **Laboratório `/debug`:** sem `NEXT_PUBLIC_API_URL`, as páginas de `apps/web/src/app/debug/` chamam
  `https://api.startbig.com.br` (**produção**).
- **`ts-node --transpile-only`:** a API legada sobe mesmo com erro de tipo. Rode o `tsc --noEmit`.
- **Lint do painel quebrado:** `eslint` e `eslint-config-next` não estão no `package.json` de `apps/web` (achado B4).
- **Instalar ou mudar dependências usa o npm 11:** o npm 10.9.9 (o que vem com o Node 22 do ambiente) quebra com
  `Cannot read properties of null (reading 'edgesOut')` ao resolver o Vitest. Use `npx -y npm@11.21.2 install ...`.
  O `npm ci` (CI e VPS) funciona com o npm 10. Detalhes em `.agent/docs/_shared/learn/`.
- **Chave do Asaas começa com `$`:** scripts rodados com `dotenv -e` a transformam em texto vazio (ver `.env.example`).

## Deploy (hoje)

Feito **pelo usuário** na VPS, com `npm run deploy` (`git pull` + `npm install` + `db push` + build + `pm2 restart api web`).
Há CI só para o sistema novo (`.github/workflows/api.yml`: tipos, fronteiras, OpenAPI, testes com PostgreSQL, build e `npm audit`
como aviso até a PLAT-12); o legado e o painel ainda não têm. O plano troca isso por CI verde + `npm ci` + `prisma migrate deploy` (`.agent/docs/_arquitetura/README.md` §5).

## Idioma

Código, comentários, nomes, mensagens de API e documentação em **português (PT-BR)**. O usuário é programador
iniciante: todo código novo leva comentários explicando o que faz e por quê (`.agent/AGENT.md` §7).
