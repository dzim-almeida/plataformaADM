# Licença 03 — Guard do `/v2/erp/*` confere a situação da licença (S2)

| Campo        | Valor |
|--------------|-------|
| Status       | Backlog |
| Lugar        | Sistema novo: `plataforma/seguranca/` (a porta e o guard) e `modulos/licenca/` (a implementação) |
| Fase         | 5 · Licença (bloco A) |
| Dependências | SPEC-01 |
| Bloqueia     | SPEC-07 |
| Referência   | [acordo](../../docs/licenca/ACORDO.md) D-12, F9, F14; plano §6.1 (S2); regra `backend-architecture` §2 regra 5 e §6 ("O guard da licença consulta `obterDireitos` com cache curto") |

**Pré-requisitos pendentes:** decisão D-12 (escopo e cache de 30 s). Nenhum de outro módulo: as rotas `/v2/erp/*` ainda não têm
tráfego do ERP, então mudar a recusa delas não afeta loja nenhuma.

> **Guard** é o código que roda antes de cada rota e decide se a chamada pode passar. **S2** é o achado "licença revogada continua
> valendo por até 7 dias": o token do ERP vale até 7 dias, e quem só confere a assinatura dele não percebe que a licença foi
> revogada, suspensa ou bloqueada nesse meio tempo.

## 1. Objetivo

Fechar o S2 em **todas** as rotas `/v2/erp/*`: além da assinatura do token, o guard pergunta à licença se ela pode usar o ERP
agora e se a máquina do token não foi revogada. A resposta fica guardada por 30 segundos por licença e máquina.

## 2. Escopo

**Dentro do escopo**
- Porta `AcessoDoErp` em `plataforma/seguranca/` (a plataforma não importa módulos; ela só declara o que precisa).
- Implementação no módulo licença: caso de uso `VerificarAcessoDoErp` + regra pura `motivoDeRecusaDoErp` (domínio).
- O guard global fica assíncrono e, no caso `erp` (rotas `/v2`), chama a porta.
- Cache em memória de 30 s, dentro da implementação da licença.

**Fora do escopo**
- Rotas `erp-legado` (as antigas atendidas pelo `legado-erp`): **não mudam** (D-12). Elas já conferem no caso de uso (fiscal,
  backup) e a licença confere nas dela (SPEC-06).
- O guard do legado (`core/guards/erp-licenca.guard.ts`): fica como a LIC-05 do legado deixou. O S2 residual nas rotas
  `/erp/usuario/*` do legado fica até a `identidade` migrar (D-12, registrado no acordo).

## 3. Arquivos afetados

| Arquivo | Ação | O quê |
|---------|------|-------|
| `plataforma/seguranca/acesso-do-erp.ts` | criar | Interface `AcessoDoErp` e token `ACESSO_DO_ERP` |
| `plataforma/seguranca/guarda-de-rotas.ts` | alterar | `canActivate` assíncrono; no caso `erp`, chama `AcessoDoErp.conferir` |
| `plataforma/seguranca/seguranca.module.ts` | alterar | Recebe o `ACESSO_DO_ERP` (opcional: sem ele, o boot falha se existir rota `@RotaDoErp()`) |
| `licenca/dominio/acesso-do-erp.ts` | criar | `motivoDeRecusaDoErp(direitos, hwidRevogado, agora)` |
| `licenca/aplicacao/verificar-acesso-do-erp.ts` | criar | Caso de uso com o cache de 30 s |
| `licenca/licenca.module.ts` | alterar | Fornece `ACESSO_DO_ERP` com `useClass: VerificarAcessoDoErp` |
| `app.module.ts` | alterar | Liga o `ACESSO_DO_ERP` da licença à segurança (sem a plataforma importar a licença) |
| `licenca/testes/acesso-do-erp.test.ts` | criar | Domínio |
| `licenca/testes/verificar-acesso-do-erp.test.ts` | criar | Caso de uso com a leitura em memória e o relógio parado |
| `apps/api/testes/guarda-com-licenca.integracao.test.ts` | criar | Sobe a segurança e a licença juntas (fora de `src/plataforma/`: aprendizado `_shared/learn/2026-12-14-teste-que-sobe-modulos-fica-fora-do-src.md`) |
| `plataforma/seguranca/testes/guarda-de-rotas.test.ts` | alterar | O caso `erp` passa a usar uma `AcessoDoErp` falsa |

## 4. Contrato da API

Respostas novas das rotas `/v2/erp/*` (todas no formato `{ erro: { codigo, mensagem, detalhes: null } }`):

| Situação | Status | `codigo` | `mensagem` |
|----------|--------|----------|------------|
| Licença do token não existe mais | 401 | `LICENCA_NAO_ENCONTRADA` | "Licença não encontrada. Conecte o sistema de novo." |
| Máquina do token revogada | 401 | `LICENCA_HWID_REVOGADO` | "Esta máquina não é mais o servidor desta licença." (texto do legado) |
| `SUSPENSA`, `REVOGADA`, `BLOQUEADA`, `AGUARDANDO` | 403 | `LICENCA_<STATUS>` | "Licença <status em minúsculas>. Fale com o suporte." |
| Vencida (status `VENCIDA`, ou `ATIVA` com vencimento passado) **sem** carência | 403 | `LICENCA_VENCIDA` | "Sua licença está vencida. Renove a assinatura para continuar." |

`VENCIDA` com `carenciaAte` no futuro **passa** (mesma regra do conectar do legado, F7). Quem precisa de regra mais dura
(o fiscal) continua aplicando a sua depois do guard.

Os códigos `LICENCA_SUSPENSA`, `LICENCA_REVOGADA`, `LICENCA_VENCIDA` já são usados pelo fiscal no `/v2/erp/fiscal/*` com o
mesmo status `403`: o ERP lê o mesmo código venha a recusa do guard ou do fiscal.

## 5. Dados e eventos

Nenhum dado novo. Leitura por `obterDireitos` e `hwidRevogado` (SPEC-01). Cache só em memória do processo.

## 6. Especificação técnica

### 6.1. A porta na plataforma

```ts
// plataforma/seguranca/acesso-do-erp.ts
// A plataforma não conhece a licença (regra: plataforma/ não importa modulos/). Ela só diz o que precisa
// perguntar; quem responde é o módulo licença, ligado no app.module.ts.

// Quem está chamando, já tirado do token conferido.
export type ChamadaDoErp = { licencaId: string; hwid: string | null }

export interface AcessoDoErp {
  // Termina sem erro se pode passar; lança ErroDeNegocio (401 ou 403) se não pode.
  conferir(chamada: ChamadaDoErp): Promise<void>
}

// O "nome" pelo qual o Nest entrega a implementação (interfaces somem quando o código roda).
export const ACESSO_DO_ERP = Symbol('AcessoDoErp')
```

### 6.2. A regra (domínio da licença)

Ordem, igual à do legado (máquina revogada vem antes de qualquer status, `dispositivo.service.ts:761`):

1. `direitos === null` → `LICENCA_NAO_ENCONTRADA`.
2. `hwidRevogado` → `LICENCA_HWID_REVOGADO`.
3. `status === 'VENCIDA'` e sem carência vigente → `LICENCA_VENCIDA`.
4. `status` diferente de `ATIVA` e de `VENCIDA` → `LICENCA_<STATUS>`.
5. `ATIVA` com `venceEm < agora` e sem carência → `LICENCA_VENCIDA`.
6. Senão, passa.

"Carência vigente" = `carenciaAte !== null && carenciaAte > agora` (`dispositivo.service.ts:206`).

### 6.3. O cache

- Chave: `licencaId + '|' + (hwid ?? '')`. Guarda o **resultado** (passou ou o erro) por 30 s, contados pelo `Relogio`.
- Até 10 000 entradas; acima disso, apaga a mais antiga. Nada de biblioteca nova.

## 7. Decisões desta spec

1. A recusa da máquina revogada no `/v2` passa a ser do guard (401), antes da regra do módulo. O fiscal continua tendo a dele
   (`maquinaRevogadaNoToken`), que deixa de ser alcançada no `/v2` mas segue valendo no `erp-legado`.
2. Sem `ACESSO_DO_ERP` registrado e com alguma rota `@RotaDoErp()`, o boot falha (mesma ideia do "rota sem carimbo").

## 8. Ajustes em outras specs

- Testes `/v2/erp/fiscal/*` e `/v2/erp/backups/*` que montam o app precisam registrar uma `AcessoDoErp` (a falsa "sempre passa"
  ou a real com a licença semeada). Listar no commit cada arquivo de teste tocado.

## 9. Critérios de aceite

- [ ] Rota `@RotaDoErp()` com token de licença revogada → `403 LICENCA_REVOGADA` (teste de integração).
- [ ] Rota `@RotaDoErpLegada()` com o mesmo token → comportamento de antes (o guard não pergunta à licença).
- [ ] Contratos do fiscal e do backup verdes.
- [ ] `fronteiras`: nenhum import de `modulos/` dentro de `plataforma/`.
- [ ] Testes de `/v2/erp/backups` e `/v2/erp/fiscal` verdes.

## 10. Casos de teste

**`licenca/testes/acesso-do-erp.test.ts`**
1. Licença inexistente → `LICENCA_NAO_ENCONTRADA`.
2. Máquina revogada numa licença `SUSPENSA` → `LICENCA_HWID_REVOGADO` (a máquina vem antes).
3. `SUSPENSA`, `REVOGADA`, `BLOQUEADA`, `AGUARDANDO` → `LICENCA_<STATUS>` (4 casos em tabela).
4. `VENCIDA` sem carência → `LICENCA_VENCIDA`; com carência até amanhã → passa.
5. `ATIVA` vencida ontem sem carência → `LICENCA_VENCIDA`; vencendo daqui a 1 minuto → passa.
6. `hwid` nulo no token → não pergunta por revogação e passa se a licença estiver ativa.

**`licenca/testes/verificar-acesso-do-erp.test.ts`**
7. Segunda chamada em 10 s não lê o banco de novo (leitura em memória conta as chamadas).
8. Chamada 31 s depois lê de novo; revogada nesse meio tempo → recusa.
9. Erro também fica no cache (não martela o banco com uma licença recusada).

**`apps/api/testes/guarda-com-licenca.integracao.test.ts`**
10. Token bom, licença `ATIVA` no `public` → `200` numa rota `@RotaDoErp()` de teste.
11. Mesmo token, licença `REVOGADA` → `403 LICENCA_REVOGADA`; em rota `@RotaDoErpLegada()` → `200`.
