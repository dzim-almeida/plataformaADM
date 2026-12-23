# Licença 02 — Fiscal e backup acessam a licença só pelo módulo licença

| Campo        | Valor |
|--------------|-------|
| Status       | Concluída (2026-12-23) |
| Lugar        | Sistema novo: `modulos/licenca/` e os adaptadores `infra/legado/` do `fiscal` e do `backup` |
| Fase         | 5 · Licença (bloco A) |
| Dependências | SPEC-01 (`obterDireitos`) |
| Bloqueia     | SPEC-03 revisada (a segurança do ERP passa a ser só da licença); SPEC-15 |
| Referência   | [acordo](../../../docs/licenca/ACORDO.md) D-02, D-03, D-04, D-05, D-07, D-23, F2 a F6, F23; [DIFERENCAS-PARA-O-ERP](../../../docs/licenca/DIFERENCAS-PARA-O-ERP.md); [ADR-002 do backup](../../../docs/backup/adr/ADR-002-GRAVACOES-EM-TABELAS-DE-OUTROS-MODULOS.md); regra `backend-architecture` §2 regra 4 e §4.3 |

> **Revisão 1 (2026-12-23).** Três fatos mudaram o escopo:
> 1. **A licença é a única autorização do ERP** (decisão do dono). Por isso, quem consome a licença só pode falar com ela pelo
>    `index.ts`. Nenhum módulo lê nem grava as tabelas da licença.
> 2. **A ponte `/erp/fiscal/*` está em produção** e é o caminho da emissão de nota pela NotaBig (F23). Qualquer troca no
>    adaptador do fiscal muda o que chega à loja.
> 3. Por isso esta spec cuida **só de dados**: nenhuma resposta muda. A parte de **segurança** (quem recusa o acesso e com qual
>    código) sai desta spec e vai para a SPEC-03 revisada, que depende das decisões do arquivo `DIFERENCAS-PARA-O-ERP.md`.

**Pré-requisitos pendentes:**
- **ADR-001 aceita** (feito em 2026-12-23).
- **P-02:** respondida. O `NFE` não é módulo-base em produção: só a licença com plano fiscal o recebe.
- **Janela própria** para a troca do adaptador do fiscal, fora de qualquer virada (D-23).
- **P-06:** respondida (cerca de 50 notas emitidas pelo sistema novo). **P-04:** não trava esta spec, que não mexe no nginx.

## 1. Objetivo

Tirar do fiscal e do backup todo SQL nas tabelas da licença (`public.licencas`, `planos`, `modulos`, `plano_modulos`,
`licencas_modulos_extras`, `licencas_hwids_revogados`). Eles passam a pedir os fatos da licença ao módulo licença, só pelo
`index.ts`. **Nenhuma resposta de rota muda.**

## 2. Escopo

**Dentro do escopo**
- Licença: três leituras novas (`statusDe`, `todosOsIds`, `listarResumos`) e uma porta de escrita nova
  (`ServidorDaLicenca.assumirSeVazio`), que assume a gravação do servidor da loja hoje feita pelo backup.
- Fiscal: `licencas-do-fiscal-sql.ts` e `ficha-fiscal-sql.ts` passam a pedir os fatos ao `obterDireitos`. A ficha fiscal
  (`empresas_fiscal_config`) continua no fiscal, só com o `clienteId` vindo da licença.
- Backup: `licencas-do-backup-sql.ts` pede à licença tudo que é da licença. Nome e e-mail do cliente continuam em `clientes*`,
  porque são da `identidade` (fase 4).

**Fora do escopo (vai para a SPEC-03 revisada)**
- As checagens de acesso que hoje ficam dentro do fiscal (`exigirDireitoFiscal`: status, vencimento, módulo NFE) e o guard do
  backup (máquina revogada). Elas mudam de lugar junto com as decisões de código de erro de `DIFERENCAS-PARA-O-ERP.md`.
- Casos de uso, portas e rotas do fiscal e do backup: não mudam.
- Os docs do fiscal e do backup: ficam para a §8, quando as pastas estiverem livres.

## 3. Arquivos afetados

| Arquivo | Ação | O quê |
|---------|------|-------|
| `licenca/aplicacao/portas/leitura-da-licenca.ts` | alterar | `statusDe(ids)`, `todosOsIds()`, `listarResumos()` e o tipo `ResumoDaLicenca` |
| `licenca/aplicacao/portas/servidor-da-licenca.ts` | criar | Porta `ServidorDaLicenca { assumirSeVazio(licencaId, hwid) }` |
| `licenca/infra/legado/licencas-sql.ts` | alterar | Implementa as três leituras novas |
| `licenca/infra/legado/servidor-da-licenca-sql.ts` | criar | O `UPDATE` condicional que hoje está no backup (cópia exata) |
| `licenca/licenca.module.ts` | alterar | Token `SERVIDOR_DA_LICENCA` |
| `licenca/index.ts` | alterar | Exporta `SERVIDOR_DA_LICENCA`, `ServidorDaLicenca`, `ResumoDaLicenca` |
| `fiscal/infra/legado/licencas-do-fiscal-sql.ts` | alterar | `porId` monta a `LicencaFiscal` a partir de `obterDireitos` |
| `fiscal/infra/legado/ficha-fiscal-sql.ts` | alterar | `porLicenca` e `criar` acham o `clienteId` por `obterDireitos` |
| `fiscal/fiscal.module.ts` | alterar | Injeta `LEITURA_DA_LICENCA` também no `FichaFiscalSql` |
| `backup/infra/legado/licencas-do-backup-sql.ts` | alterar | `porId`, `paraOPainel`, `todosOsIds`, `statusDe` e `assumirServidorSeVazio` pela licença |
| `backup/backup.module.ts` | alterar | Injeta `SERVIDOR_DA_LICENCA` |
| `licenca/testes/licencas-sql.integracao.test.ts` | alterar | Casos das leituras novas |
| `licenca/testes/servidor-da-licenca-sql.integracao.test.ts` | criar | Casos da escrita (inclui corrida) |
| `fiscal/testes/equivalencia-licenca.integracao.test.ts` | criar | Caso 8 (temporário, §7) |
| `fiscal/testes/...` e `backup/testes/...` existentes | rodar | Sem alteração: são a prova de que nada mudou |

## 4. Contrato da API

Nenhuma rota nova nem alterada. Prova: os contratos do fiscal (`apps/api/testes/fiscal-legado-erp-contrato.test.ts`) e os 50 do
backup (`modulos/legado-erp/testes/contrato/backup/`) verdes antes e depois, **na mesma janela**.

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

- `LicencasDoFiscalSql.porId`: chama `obterDireitos(id)`. Se vier `null`, devolve `null`. Senão, monta a `LicencaFiscal`
  (`id`, `status`, `venceEm`, `modulos`) com os fatos da licença e a ficha pelo SQL atual, usando o `clienteId` dos direitos.
- `FichaFiscalSql.porLicenca` e `criar`: o `clienteId` vem de `obterDireitos`. O SQL fica só na `empresas_fiscal_config`.
- **Atenção à regra dos módulos (D-07):** o `obterDireitos` usa a regra do token (base + plano + extras). O fiscal hoje usa só
  plano + extras, com `ativo = true`. Por isso o caso 8 precisa de uma licença com **NFE como módulo-base**, para provar que a
  diferença aparece e é tratada. Em produção não há NFE-base (P-02). Se um aparecer antes do
  deploy, **pare e pergunte**.

### 6.3. Backup

- `porId`: fatos da licença por `obterDireitos` + nome e e-mail do cliente (SQL nas tabelas de cliente, até a fase 4).
- `paraOPainel`: `listarResumos()` + nome e e-mail por `clienteId` (uma consulta só, `WHERE c.id = ANY($1)`), mantendo a ordem.
- `todosOsIds`, `statusDe`, `assumirServidorSeVazio`: só repassam para a licença.

## 7. Decisões desta spec

1. **Só dados.** Esta spec não muda nenhuma recusa de acesso. Quem recusa continua sendo o fiscal e o backup até a SPEC-03
   revisada. Assim a troca do adaptador pode ser testada sem mudar resposta de produção.
2. A comparação "SQL antigo × novo" (caso 8) entra no commit desta spec e é apagada na SPEC-15, junto com o SQL antigo que ela
   copia para dentro do teste. Ela prova a troca, não é regra.
3. `statusDe` devolve só os ids que existem (como hoje).
4. Depois desta spec, o fiscal e o backup **não leem mais** `planos`, `modulos`, `plano_modulos` nem `licencas_modulos_extras`.
   Quem lê esses dados é só a licença.
5. Produção: a troca do adaptador do fiscal entra em janela própria. Plano de volta: reverter o commit e publicar de novo, com os
   contratos rodados depois da volta.

## 8. Ajustes em outras specs e docs (a fazer quando as pastas estiverem livres)

- **ADR-002 do backup:** nota de revisão "a escrita em `licencas.hwidServidor` passou para o módulo licença (SPEC-02 da licença)".
- **`docs/backup/SUMMARY.md` e `docs/fiscal/SUMMARY.md`:** "lê a licença pelo `index.ts`; nenhum SQL em `public.licencas*`".
- **`docs/licenca/SUMMARY.md`:** seção "Quem usa" reescrita.
- **`DIFERENCAS-PARA-O-ERP.md`:** esta spec não entra na tabela (não muda resposta). As mudanças de segurança entram na SPEC-03
  revisada.

## 9. Critérios de aceite

- [x] `grep -rn "public.licencas\|licencas_modulos_extras\|plano_modulos" apps/api/src/modulos/fiscal apps/api/src/modulos/backup`
      não acha nada fora de `testes/` (a `empresas_fiscal_config` é do fiscal e fica de fora da busca).
- [x] Contratos do fiscal e do backup verdes **antes** e **depois** (saída das duas rodadas no relatório).
- [x] Testes de unidade e integração do fiscal e do backup verdes, alterados só como a §11 descreve (aprovado pelo dono, P-14).
- [x] Caso 8 (antigo × novo) sem diferença, incluindo a licença com NFE-base, ou diferença aprovada pelo dono.
- [x] `fronteiras` sem violação: fiscal e backup importam só o `index.ts` da licença.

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

**Equivalência (temporário, `fiscal/testes/equivalencia-licenca.integracao.test.ts`)**
8. Para as licenças semeadas (ativa com módulos, suspensa, vencida, sem ficha, **ativa com NFE-base**, NFE-base inativo), a
   `LicencaFiscal` do SQL antigo é igual à do novo. A única diferença aceita é a do NFE-base, que não existe em
   produção (P-02): o teste a mostra por escrito.

**Rodadas existentes (sem mudar nada)**
9. `licencas-do-fiscal-sql` e `ficha-fiscal-sql` (integração do fiscal).
10. `licencas-do-backup-sql` (integração do backup).
11. Contratos do fiscal (`fiscal-legado-erp-contrato.test.ts`).
12. Contratos do backup (`adaptador-confere.integracao.test.ts`).

## 11. Notas de revisão (2026-12-23)

1. **"Sem alteração" nos testes era impossível** (P-14 do acordo, respondida pelo dono). O caso 14 de `licencas-do-fiscal-sql` afirmava que
   módulo-base não conta, o contrário da D-07: passou a esperar o módulo-base. Os três testes dos adaptadores recebem a licença no
   construtor, e os apps de teste sem banco trocam também a porta `SERVIDOR_DA_LICENCA`. **Nenhuma gravação de contrato mudou.**
2. **Módulo-base inativo também conta** (a base não olha `ativo`, como no token). O caso 8 mostra isso por escrito.
3. **Apoio novo** `apps/api/testes/apoio/licenca-no-banco.ts`: entrega aos testes do fiscal e do backup as portas de verdade da licença
   sem importar arquivo interno dela.
4. **Mais consultas por chamada:** o `obterDireitos` faz 3 consultas (2 ao mesmo tempo). O fiscal passa de 3 para 4 na licença e de 1 para 4
   na ficha; o backup, de 1 para 4. São buscas por chave primária ou por vínculo; se pesar, o cache é assunto da SPEC-03.
5. **Docs do fiscal e do backup (§8)** atualizados nesta spec: só as linhas que citavam o SQL da licença.

**Contratos antes e depois** (mesmos números): backup e demais rotas antigas do `legado-erp` 163/163 e 163/163; `apps/api/testes/` com a
ponte do fiscal 168/168 e 168/168. Unidade 800/800; integração de `src/` (sem o `legado-erp`) 108 → 123 (15 casos novos).
