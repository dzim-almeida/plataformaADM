# Licença 01 — Leitura pública `obterDireitos(licencaId)`

| Campo        | Valor |
|--------------|-------|
| Status       | Concluída (2026-12-23) |
| Lugar        | Sistema novo (`apps/api/src/modulos/licenca/`) |
| Fase         | 5 · Licença (bloco A) |
| Dependências | Embrião da licença (2026-12-18); [ADR-001 da licença](../../../docs/licenca/adr/ADR-001-CONSTRUIR-ANTES-DA-FASE-4.md) aceita |
| Bloqueia     | SPEC-02, SPEC-03, SPEC-05 |
| Referência   | [acordo](../../../docs/licenca/ACORDO.md) D-02, D-03, D-04, D-07, D-08, F1, F3, F6; regra `backend-architecture` §2.1 e §4.3; plano §4.3 |

**Pré-requisitos pendentes:** nenhum (a ADR-001 está aceita).

## 1. Objetivo

Dar aos outros módulos **uma** pergunta para saber o que uma licença pode fazer agora: `obterDireitos(licencaId)`. A resposta
traz os **fatos** da licença (status, vencimento, carência, trial, servidor atual, limite de computadores e módulos liberados),
lidos das tabelas do legado. É o passo que permite ao fiscal e ao backup pararem de fazer SQL na tabela da licença (SPEC-02).

## 2. Escopo

**Dentro do escopo**
- O tipo `DireitosDaLicenca` e o método `obterDireitos` na porta `LeituraDaLicenca` do embrião.
- A regra pura `modulosVigentes` (base + plano + extras), igual à do token do legado.
- O SQL em `infra/legado/licencas-sql.ts`, lendo `public.licencas`, `planos`, `modulos`, `plano_modulos` e `licencas_modulos_extras`.
- Exportar os tipos novos pelo `index.ts`.

**Fora do escopo**
- Trocar o SQL do fiscal e do backup: SPEC-02.
- Regra de acesso (quem pode conectar, usar o fiscal): é só da licença (acordo §2.1, que substituiu a D-08) e nasce na SPEC-03 e na SPEC-05. Até a SPEC-03, o fiscal e o
  backup seguem com as checagens atuais.
- Cotas por módulo: sem consumidor hoje (acordo §7).
- Nome e e-mail do cliente: são da `identidade` (fase 4).
- Cache: `obterDireitos` lê do banco a cada chamada. O cache curto fica só no guard (SPEC-03).

## 3. Arquivos afetados

Todos em `apps/api/src/modulos/licenca/`.

| Arquivo | Ação | O quê |
|---------|------|-------|
| `aplicacao/portas/leitura-da-licenca.ts` | alterar | Tipos `StatusDaLicenca` e `DireitosDaLicenca`; método `obterDireitos` |
| `dominio/modulos-vigentes.ts` | criar | Função pura `modulosVigentes(entrada, agora)` |
| `infra/legado/licencas-sql.ts` | alterar | `obterDireitos` com três consultas; recebe o relógio |
| `tokens.ts` | criar | `RELOGIO` da licença (mesmo padrão de `backup/tokens.ts` e `fiscal/tokens.ts`) |
| `licenca.module.ts` | alterar | Fornece o relógio (`RelogioDoSistema`) e o injeta no `LicencasSql` |
| `index.ts` | alterar | `export type { DireitosDaLicenca, StatusDaLicenca }` |
| `testes/modulos-vigentes.test.ts` | criar | Unidade, sem banco |
| `testes/licencas-sql.integracao.test.ts` | alterar | Casos de `obterDireitos` com PostgreSQL real |

## 4. Contrato da API

Nenhuma rota. O "contrato" é o `index.ts`:

```ts
// modulos/licenca/index.ts (trecho novo)
// Os tipos da resposta de obterDireitos: quem importa a licença usa só estes nomes.
export type { DireitosDaLicenca, StatusDaLicenca } from './aplicacao/portas/leitura-da-licenca'
```

## 5. Dados e eventos

- Só leitura no `public` (D-02). Nenhuma migração. Nenhum evento (D-06).
- Colunas lidas: `licencas` (`id`, `clienteId`, `planoId`, `status`, `isTrial`, `dataVencimento`, `carenciaAte`, `hwidServidor`,
  `usuariosExtras`); `planos.limiteUsuario`; `modulos` (`identificador`, `ativo`, `incluidoPorPadrao`); `plano_modulos.moduloId`;
  `licencas_modulos_extras` (`moduloId`, `dataVencimento`).

## 6. Especificação técnica

### 6.1. A porta (`aplicacao/portas/leitura-da-licenca.ts`)

```ts
// Os seis estados que uma licença pode ter (o mesmo enum "StatusLicenca" do banco do legado).
export type StatusDaLicenca = 'AGUARDANDO' | 'ATIVA' | 'SUSPENSA' | 'REVOGADA' | 'BLOQUEADA' | 'VENCIDA'

// O que a licença pode fazer agora: só FATOS. A regra de quem pode entrar fica no guard da licença (SPEC-03).
export interface DireitosDaLicenca {
  licencaId: string
  clienteId: string //            de quem é a licença (a ficha fiscal e o nome do cliente se acham por ele)
  planoId: string
  status: StatusDaLicenca
  isTrial: boolean //             licença de teste
  venceEm: Date | null //         null = sem data de vencimento
  carenciaAte: Date | null //     até quando vale mesmo vencida (só quando o cartão falhou)
  hwidServidor: string | null //  a máquina que é o servidor da loja (LIC-05 do legado)
  limiteDeSessoes: number //      quantos computadores ao mesmo tempo: limite do plano (padrão 1) + extras
  modulos: string[] //            identificadores liberados AGORA, em ordem alfabética, sem repetição
}

export interface LeituraDaLicenca {
  // (já existe) Esta máquina foi revogada nesta licença?
  hwidRevogado(licencaId: string, hwid: string): Promise<boolean>
  // Os direitos da licença; null se ela não existe.
  obterDireitos(licencaId: string): Promise<DireitosDaLicenca | null>
}
```

### 6.2. A regra dos módulos (`dominio/modulos-vigentes.ts`)

Cópia fiel de `modulosDaLicenca` (`packages/database/src/repositories/licenca.repository.ts:50`) e de `modulosBase`
(`modulo.repository.ts:54`), acordo D-07:

| Origem | Entra quando |
|--------|--------------|
| Base (`modulos.incluidoPorPadrao = true`) | Sempre (o legado **não** filtra `ativo` aqui; mantido) |
| Do plano (`plano_modulos`) | `modulo.ativo = true` |
| Extra (`licencas_modulos_extras`) | `modulo.ativo = true` **e** (`dataVencimento` nulo **ou** `dataVencimento > agora`) |

```ts
// Entrada já lida do banco; a função não sabe de onde veio.
export type OrigensDosModulos = {
  base: string[] //                                                         identificadores dos módulos-base
  doPlano: { identificador: string; ativo: boolean }[]
  extras: { identificador: string; ativo: boolean; venceEm: Date | null }[]
}

// Junta as três origens, tira repetidos e ordena. "agora" vem de fora (o domínio não lê o relógio sozinho).
export function modulosVigentes(origens: OrigensDosModulos, agora: Date): string[] {
  // Do plano: só os ativos no catálogo.
  const doPlano = origens.doPlano.filter(m => m.ativo).map(m => m.identificador)
  // Extras: ativos e ainda não vencidos ("maior que" agora: no instante exato do vencimento já não vale, como no legado).
  const extras = origens.extras.filter(e => e.ativo && (e.venceEm === null || e.venceEm > agora)).map(e => e.identificador)
  // new Set tira os repetidos; sort() deixa em ordem alfabética, como o token do legado.
  return Array.from(new Set([...origens.base, ...doPlano, ...extras])).sort()
}
```

### 6.3. O SQL (`infra/legado/licencas-sql.ts`)

1. Licença + limite do plano numa consulta (`JOIN public.planos`), datas com `AT TIME ZONE 'UTC'`. Não achou → `null`.
2. Módulos do plano e extras numa consulta (`UNION ALL` com uma coluna `origem`), sem filtrar `ativo` no SQL (a regra fica no domínio).
3. Módulos-base (`WHERE "incluidoPorPadrao" = true`).
4. `limiteDeSessoes = (limiteUsuario ?? 1) + usuariosExtras` (igual a `limiteDe`, `dispositivo.service.ts:358`).
5. `modulos = modulosVigentes(..., this.relogio.agora())`.

## 7. Decisões desta spec

1. Estender a porta `LeituraDaLicenca` do embrião (em vez de criar `ConsultaDeLicenca`, nome do exemplo da regra): evita
   renomear o que backup e fiscal já importam.
2. Sem cache no `obterDireitos`: o fiscal lê a licença a cada emissão hoje; pôr cache mudaria quando um bloqueio passa a valer.
3. `limiteDeSessoes` entra aqui (e não só no domínio da SPEC-05) porque o backup e o painel também o mostram.

## 8. Ajustes em outras specs

- `docs/licenca/SUMMARY.md` §"Regras": a frase "só entra aqui uma leitura que sirva a mais de um módulo" muda conforme D-04
  (fazer ao concluir a spec).

## 9. Critérios de aceite

- [x] `obterDireitos` devolve os 10 campos da §6.1 para uma licença existente e `null` para uma inexistente.
- [x] A regra dos módulos é a da §6.2, coberta pelos testes de unidade.
- [x] `index.ts` exporta só os tipos novos (nenhuma classe interna).
- [x] `npm run fronteiras --workspace=apps/api` sem violação; `npm run typecheck --workspace=apps/api` ok.
- [x] Os testes atuais do embrião, do backup e do fiscal continuam verdes (nada mudou para eles).

## 10. Casos de teste

**`testes/modulos-vigentes.test.ts`** (unidade)
1. Só base → devolve a base em ordem alfabética.
2. Módulo do plano inativo não entra.
3. Extra sem vencimento entra.
4. Extra com vencimento amanhã entra; vencido ontem não entra.
5. Extra vencendo **exatamente** agora não entra (`>`).
6. Extra de módulo inativo não entra, mesmo sem vencimento.
7. Módulo que está na base e no plano aparece uma vez só.
8. Base com módulo inativo continua entrando (comportamento do legado, registrado no teste).

**`testes/licencas-sql.integracao.test.ts`** (PostgreSQL real)
9. Licença ativa com plano de `limiteUsuario = 3` e `usuariosExtras = 2` → `limiteDeSessoes = 5`.
10. Plano com `limiteUsuario` nulo e sem extras → `limiteDeSessoes = 1`.
11. Datas: `venceEm` e `carenciaAte` voltam iguais ao gravado (sem deslocar o fuso).
12. `hwidServidor` e `isTrial` voltam como gravados; `null` quando vazios.
13. Módulos: base + plano (um ativo, um inativo) + extras (vigente, vencido) → só os que valem.
14. Licença inexistente → `null`.

## 11. Notas de revisão (2026-12-23)

O que saiu diferente do texto da spec, e por quê:

1. **Os tipos moram em `dominio/direitos-da-licenca.ts`** (arquivo fora da §3), e a porta só os reexporta. A regra de acesso
   (SPEC-03 e SPEC-05) é do domínio e precisa deles, e o dependency-cruiser proíbe o domínio de importar `aplicacao/`. Para quem usa o
   `index.ts`, nada muda.
2. **Caso 10:** a coluna `planos.limiteUsuario` é obrigatória com padrão 1, então o "nulo" não existe no banco. O teste usa um plano
   criado sem informar o limite. O `?? 1` do código ficou, igual ao legado.
3. **Dois testes de outros módulos** (`licencas-do-fiscal-sql` e `licencas-do-backup-sql`) ganharam o método `obterDireitos` na leitura
   de mentira, só para o TypeScript aceitar a porta nova. Nenhuma conferência deles mudou.

**Verificado:** unidade 800/800; integração 439/439 (inclui os contratos do fiscal e do backup); tipos e fronteiras sem erro. Três defeitos
colocados de propósito (fuso, usuários extras, extra de outra licença) foram pegos pelos testes.
