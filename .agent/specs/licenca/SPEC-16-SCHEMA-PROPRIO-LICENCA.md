# Licença 16 — Tabelas da licença no schema próprio (`licenca`)

| Campo        | Valor |
|--------------|-------|
| Status       | Backlog (revisada em 2026-12-23; **bloqueada**) |
| Lugar        | Sistema novo (`apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/`, `modulos/licenca/infra/`) |
| Fase         | 5 · Licença (bloco D) — só executável depois das fases 4 e 6 |
| Dependências | SPEC-15; fase 4 (`identidade` e catálogo fora do legado); fase 6 (`cobranca` fora do legado) |
| Bloqueia     | Nada nesta série |
| Referência   | [acordo](../../docs/licenca/ACORDO.md) D-02, D-03; `prisma/schema.prisma:297-349` (`Licenca` e as 14 relações), `:353` (`licencas_historico`), `:438` (`licencas_sessoes`), `:462` (`licencas_hwids_revogados`), `:1032` (`licencas_modulos_extras`); `apps/api/prisma/schema.prisma:17` (`schemas = ["fiscal"]`); regra `backend-architecture` §4 |

> **Revisão 1 (2026-12-23) — conferida contra o acordo §2.1.** A D-02 está fechada e confirma o bloqueio até as fases 4 e 6. Quando
> desbloquear, o guard global e o `obterDireitos` não mudam: eles falam com as portas, e só o `infra/` troca de tabela.

**Pré-requisitos pendentes (todos abertos em 2026-12-23):**
- Fase 4: `clientes`, `planos`, `modulos` e `plano_modulos` com dono novo (a licença aponta para eles).
- Fase 6: `pagamentos`, `transacoes_historico`, `comissoes_parceiro`, `cobrancas_renovacao` com dono novo (apontam para a licença).
- Fiscal e backup com tabelas próprias que guardem `licencaId` **sem** chave estrangeira para o `public` (hoje
  `consumo_fiscal`, `emissao_log`, `idempotencia_fiscal`, `faturas_excedente_fiscal`, `avisos_fiscais` e `backups` têm).
- Login (`identidade`) fora do legado: enquanto o legado escrever em `licencas_sessoes` pelo `conectar` (D-18), a tabela não
  pode mudar de lugar.

> **Schema (no PostgreSQL):** uma "pasta" de tabelas dentro do banco. O legado usa o `public`; cada módulo novo tem o seu
> (`fiscal`, `backup`). **Migração:** arquivo SQL versionado que cria ou muda tabelas, aplicado pelo `prisma migrate deploy`.

## 1. Objetivo

Registrar o fim do caminho: as tabelas da licença saem do `public` para o schema `licenca`, com o módulo como único dono, e
o `infra/legado/` da licença é trocado por `infra/banco/`. **Esta spec não é para executar agora**: ela existe para deixar
claro por que a série para na SPEC-15 e o que falta para continuar.

## 2. Escopo

**Dentro do escopo (quando desbloquear)**
- Schema `licenca` no `apps/api/prisma/schema.prisma` com: `licencas`, `historico`, `sessoes`, `hwids_revogados`,
  `modulos_extras`.
- Migração com cópia dos dados do `public` em janela, e verificação de contagem linha a linha.
- `infra/banco/` substituindo `infra/legado/` nos adaptadores da licença; as portas não mudam.

**Fora do escopo:** desenhar agora as colunas, a janela e a cópia. Ficam para a revisão desta spec quando os pré-requisitos
fecharem: o desenho de hoje ficaria velho antes de ser usado.

## 3. Arquivos afetados

`apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/<data>_licenca_*`, `modulos/licenca/infra/banco/*`,
`modulos/licenca/licenca.module.ts`. Nada é criado nesta revisão (pedido do dono: sem schema e sem migração).

## 4. Contrato da API

Nenhuma mudança.

## 5. Dados e eventos

Mudança de lugar das 5 tabelas. As 10 tabelas de outros assuntos que hoje têm chave estrangeira para `licencas` precisam
ter saído do `public` ou perdido a chave antes (pré-requisitos).

## 6. Especificação técnica

A definir na revisão da spec, quando desbloquear. Pontos já sabidos:
- A trava das vagas (`SELECT ... FOR UPDATE` na linha da licença, SPEC-07 §6.1) tem que continuar numa linha só por licença.
- `chaveAtivacao` única; antigas (14 caracteres) e novas (38) convivem.

## 7. Decisões desta spec

1. Ficar bloqueada em vez de copiar as tabelas agora com sincronização nos dois sentidos. Motivo: duas cópias vivas da mesma
   licença, escritas por dois sistemas, é o risco que a regra D-02 existe para evitar.

## 8. Ajustes em outras specs

Nenhum.

## 9. Critérios de aceite

- [ ] (Desta revisão) Os pré-requisitos estão listados e cada um aponta para a fase dona.
- [ ] (Quando desbloquear) Spec revista com colunas, migração, janela e volta, aprovada pelo dono antes de começar.

## 10. Casos de teste

Definidos na revisão. Mínimo já sabido: contagem e soma de verificação por tabela antes e depois da cópia; os testes de
integração da licença passando contra o schema novo; as gravações das SPEC-04 e SPEC-13 verdes.
