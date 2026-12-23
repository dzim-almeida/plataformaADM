# Licença 02 — Fiscal e backup perguntam à licença (sem SQL nas tabelas dela)

| Campo        | Valor |
|--------------|-------|
| Status       | Backlog |
| Lugar        | Sistema novo: `modulos/licenca/` e os adaptadores `infra/legado/` do `fiscal` e do `backup` |
| Fase         | 5 · Licença (bloco A) |
| Dependências | SPEC-01 |
| Bloqueia     | SPEC-15 (o legado só sai quando ninguém mais lê a tabela por fora) |
| Referência   | [acordo](../../docs/licenca/ACORDO.md) D-04, D-05, D-07, D-23, F2 a F6; [ADR-002 do backup](../../docs/backup/adr/ADR-002-GRAVACOES-EM-TABELAS-DE-OUTROS-MODULOS.md); regra `backend-architecture` §2 regra 4 e §4.3 |

**Pré-requisitos pendentes:**
- **Fiscal em produção pela rota nova** (informação do dono de 2026-12-23, ainda não refletida no `_arquitetura/SUMMARY.md`): a
  spec mexe no adaptador de uma rota que emite nota. Entra em produção numa janela própria (D-23).
- **P-02:** o dono confere se algum módulo-base é `NFE` em produção (D-07).
- Decisão D-05 (a troca é feita por esta série, não por specs FIS e BKP).

## 1. Objetivo

Tirar do fiscal e do backup todo SQL nas tabelas da licença (`public.licencas*`). Eles passam a perguntar ao módulo licença,
só pelo `index.ts` dela. **Nenhuma resposta de rota muda** (fiscal e backup, rotas novas e antigas).

## 2. Escopo

**Dentro do escopo**
- Licença: três leituras novas na `LeituraDaLicenca` (`statusDe`, `todosOsIds`, `listarResumos`) e uma porta de escrita nova,
  `ServidorDaLicenca.assumirSeVazio` (D-04).
- Fiscal: `licencas-do-fiscal-sql.ts` e `ficha-fiscal-sql.ts` usam `obterDireitos` para status, vencimento, módulos e `clienteId`.
- Backup: `licencas-do-backup-sql.ts` usa a licença para tudo que é da licença; continua lendo `clientes`, `clientes_pf` e
  `clientes_pj` (nome e e-mail são da `identidade`) e `planos.nome` passa a vir do resumo da licença.

**Fora do escopo**
- Casos de uso, portas e rotas do fiscal e do backup: não mudam.
- A ficha fiscal (`public.empresas_fiscal_config`): é do fiscal (exceção da ADR-003 do fiscal), continua lá.
- Os docs do fiscal e do backup (outra sessão está corrigindo): as notas de revisão na ADR-002 do backup e no `SUMMARY.md` dos dois
  ficam listadas na §8 para quando as pastas estiverem livres.

## 3. Arquivos afetados

| Arquivo | Ação | O quê |
|---------|------|-------|
| `licenca/aplicacao/portas/leitura-da-licenca.ts` | alterar | `statusDe(ids)`, `todosOsIds()`, `listarResumos()` e o tipo `ResumoDaLicenca` |
| `licenca/aplicacao/portas/servidor-da-licenca.ts` | criar | Porta `ServidorDaLicenca { assumirSeVazio(licencaId, hwid) }` |
| `licenca/infra/legado/licencas-sql.ts` | alterar | Implementa as três leituras |
| `licenca/infra/legado/servidor-da-licenca-sql.ts` | criar | O `UPDATE` condicional que hoje está no backup (cópia exata) |
| `licenca/licenca.module.ts` | alterar | Token `SERVIDOR_DA_LICENCA` |
| `licenca/index.ts` | alterar | Exporta `SERVIDOR_DA_LICENCA`, `ServidorDaLicenca`, `ResumoDaLicenca` |
| `fiscal/infra/legado/licencas-do-fiscal-sql.ts` | alterar | `porId` monta a `LicencaFiscal` com `obterDireitos` + o SQL da ficha por `clienteId` |
| `fiscal/infra/legado/ficha-fiscal-sql.ts` | alterar | `porLicenca` e `criar` acham o `clienteId` por `obterDireitos` |
| `fiscal/fiscal.module.ts` | alterar | Injeta `LEITURA_DA_LICENCA` também no `FichaFiscalSql` |
| `backup/infra/legado/licencas-do-backup-sql.ts` | alterar | `porId`, `paraOPainel`, `todosOsIds`, `statusDe` e `assumirServidorSeVazio` pela licença |
| `backup/backup.module.ts` | alterar | Injeta `SERVIDOR_DA_LICENCA` |
| `licenca/testes/licencas-sql.integracao.test.ts` | alterar | Casos das leituras novas |
| `licenca/testes/servidor-da-licenca-sql.integracao.test.ts` | criar | Casos da escrita (inclui corrida) |
| `fiscal/testes/...` e `backup/testes/...` existentes | rodar | Sem alteração: são a prova de que nada mudou |

## 4. Contrato da API

Nenhuma rota nova nem alterada. Prova: os contratos do fiscal (`apps/api/testes/fiscal-legado-erp-contrato.test.ts`) e os 50 do
backup (`modulos/legado-erp/testes/contrato/backup/`) verdes antes e depois.

## 5. Dados e eventos

- Leituras no `public` pela licença (D-02). A única escrita é a de hoje, `UPDATE public.licencas SET "hwidServidor"` condicional,
  que **muda de dono**: sai do backup (exceção da ADR-002 do backup) e vai para a licença, dona da coluna.
- Sem migração, sem evento.

## 6. Especificação técnica

### 6.1. Leituras e escrita novas na licença

```ts
// Uma licença resumida, para listas (a tela de backups do painel usa).
export interface ResumoDaLicenca {
  licencaId: string
  clienteId: string
  status: StatusDaLicenca
  isTrial: boolean
  venceEm: Date | null
  nomeDispositivo: string | null
  plano: string | null //  nome do plano (a licença lê do catálogo por enquanto, acordo D-03)
}

export interface LeituraDaLicenca {
  // ... hwidRevogado e obterDireitos (SPEC-01)
  statusDe(ids: string[]): Promise<Map<string, StatusDaLicenca>> // lista vazia → mapa vazio, sem ir ao banco
  todosOsIds(): Promise<string[]>
  listarResumos(): Promise<ResumoDaLicenca[]> //                    as mais novas primeiro (ordem da tela do legado)
}

// Porta de ESCRITA, separada da leitura de propósito: quem só lê não recebe o poder de gravar.
export interface ServidorDaLicenca {
  // Grava o hwid como servidor SÓ se a licença ainda não tem um; devolve o servidor que ficou gravado.
  assumirSeVazio(licencaId: string, hwid: string): Promise<string | null>
}
```

### 6.2. Fiscal

- `LicencasDoFiscalSql.porId`: `obterDireitos(id)` → `null` vira `null`; senão `{ id, status, venceEm, modulos }` dos direitos e a
  ficha pelo SQL atual, trocando `WHERE f."clienteId" = $1` pelo `clienteId` dos direitos.
- `FichaFiscalSql.porLicenca` e `criar`: o `clienteId` vem de `obterDireitos`; o SQL fica só na `empresas_fiscal_config`.
- Antes de trocar, um teste de integração novo compara, para o mesmo banco semeado, a `LicencaFiscal` do SQL antigo e a do novo
  (caso 8). Diferença só é aceita se P-02 disser que nenhum módulo-base é `NFE`; caso contrário, **pare e pergunte** (D-07).

### 6.3. Backup

- `porId`: direitos da licença + nome e e-mail do cliente (SQL nas tabelas de cliente, até a fase 4).
- `paraOPainel`: `listarResumos()` + nome e e-mail por `clienteId` (uma consulta só, `WHERE c.id = ANY($1)`), mantendo a ordem.
- `todosOsIds`, `statusDe`, `assumirServidorSeVazio`: só repassam.

## 7. Decisões desta spec

1. A comparação "SQL antigo × novo" (caso 8) entra no commit desta spec e é apagada na SPEC-15 (junto com o SQL antigo que ela compara, copiado para dentro do teste): ela prova a troca, não é regra.
2. `statusDe` devolve só os ids que existem (como hoje).

## 8. Ajustes em outras specs e docs (a fazer quando as pastas estiverem livres)

- **ADR-002 do backup:** nota de revisão "a escrita em `licencas.hwidServidor` passou para o módulo licença (SPEC-02 da licença)".
- **`docs/backup/SUMMARY.md` e `docs/fiscal/SUMMARY.md`:** "lê a licença pelo `index.ts`; nenhum SQL em `public.licencas*`".
- **`docs/licenca/SUMMARY.md`:** seção "Quem usa" reescrita.

## 9. Critérios de aceite

- [ ] `grep -rn "public.licencas" apps/api/src/modulos/fiscal apps/api/src/modulos/backup` não acha nada.
- [ ] Contratos do fiscal e do backup verdes **antes** e **depois** (saída das duas rodadas no relatório).
- [ ] Testes de unidade e integração do fiscal e do backup verdes sem alteração.
- [ ] Caso 8 (antigo × novo) sem diferença, ou diferença aprovada pelo dono.
- [ ] `fronteiras` sem violação (fiscal e backup importam só `../licenca`, o `index.ts`).

## 10. Casos de teste

**`licenca/testes/licencas-sql.integracao.test.ts`**
1. `statusDe([])` → mapa vazio.
2. `statusDe([a, b, inexistente])` → só `a` e `b`, com o status certo.
3. `todosOsIds()` contém as licenças semeadas.
4. `listarResumos()` traz o nome do plano e vem da mais nova para a mais antiga.

**`licenca/testes/servidor-da-licenca-sql.integracao.test.ts`**
5. Licença sem servidor → grava e devolve o hwid.
6. Licença com servidor `A`; pedido com `B` → não grava, devolve `A`.
7. Duas chamadas ao mesmo tempo (`Promise.all`) com hwids diferentes → só um grava; as duas devolvem o mesmo servidor.

**Equivalência (temporário, `fiscal/testes/`)**
8. Para 4 licenças semeadas (ativa com módulos, suspensa, vencida, sem ficha), `LicencaFiscal` antiga = nova.

**Rodadas existentes (sem mudar nada)**
9. `licencas-do-fiscal-sql` e `ficha-fiscal-sql` (integração do fiscal).
10. `licencas-do-backup-sql` (integração do backup).
11. Contratos do fiscal (`fiscal-legado-erp-contrato.test.ts`).
12. Contratos do backup (`adaptador-confere.integracao.test.ts`).
