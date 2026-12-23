# Licença 15 — Remoção parcial da licença do legado

| Campo        | Valor |
|--------------|-------|
| Status       | Backlog (revisada em 2026-12-23) |
| Lugar        | Legado (`apps/server/src/features/dispositivos`, `features/erp`, `features/modulo`, `features/cron`, `packages/database`, `packages/schemas`) |
| Fase         | 5 · Licença (bloco D) |
| Dependências | SPEC-12 e SPEC-14 viradas e estáveis por 7 dias cada |
| Bloqueia     | SPEC-16 |
| Referência   | [acordo](../../docs/licenca/ACORDO.md) D-18, D-19, F15, F22; regra `strangler-migration` (remover só depois da observação); exemplo: BKP-08 |

> **Revisão 1 (2026-12-23) — a exceção das rotas antigas termina aqui (SPEC-03, D4).** As rotas `@RotaDoErpLegada` ficam fora do guard global
> da licença "até a SPEC-15", mas a versão anterior desta spec não dizia nada sobre isso. O **como** encosta no contrato idêntico das
> rotas antigas (D-15) e está na pergunta **P-10**. Sem a resposta, a parte da §2 marcada com P-10 não começa; o resto pode andar.
> A tabela "Fica no legado" segue as recomendações da D-18 e da D-19, ainda **abertas**.

**Pré-requisitos pendentes:** as duas viradas estáveis; D-18 e D-19 respondidas; **P-10** para o fim da exceção das rotas antigas. A remoção é **parcial**: o que a `identidade` (fase 4), a
`comunicacao` (fase 2) e a `cobranca` (fase 6) ainda usam fica.

> **Remoção parcial:** apagar do legado só o código que nenhuma rota do legado usa mais depois das viradas. Apagar demais
> derruba o login do ERP, que ainda roda no legado e chama o `conectar` (F15).

## 1. Objetivo

Tirar do legado o código da licença que passou para o sistema novo, para não haver duas versões da mesma regra, e deixar
escrito o que fica e por quê.

## 2. Escopo

**Sai do legado**

| Onde | O quê |
|------|-------|
| `features/erp/erp-licenca.controller.ts` | Rotas `chave-publica`, `conectar`, `desconectar`, `heartbeat`, `validar` (ficam `auto-cadastro` e `auto-cadastro/confirmar`, D-18) |
| `features/dispositivos/dispositivo.controller.ts` | Rotas `chave-publica`, `conectar`, `desconectar`, `heartbeat`, `validar` e as do painel da SPEC-13 §2 |
| `features/dispositivos/dispositivo.service.ts` | `validar`, `heartbeat`, `desconectar` e os métodos das ações da SPEC-13 que nenhuma rota restante chama |
| `features/modulo/modulo.controller.ts` | `GET licenca/:licencaId` |
| `features/cron/cron.service.ts` | GC das sessões, marcar vencidas e a chave `LICENCA_TAREFAS_NO_LEGADO` (SPEC-10) |
| `packages/schemas/src/licenca/licenca.schema.ts` | Schemas de `validar`, `heartbeat` e `desconectar`, se o painel não os importar (conferir com `grep` em `apps/web`) |
| `packages/database/src/repositories/*` | Funções que ficaram sem chamador (lista gerada pelo `tsc` + `grep` na implementação) |

**Fica no legado (com o motivo)**

| O quê | Quem usa | Sai quando |
|-------|----------|------------|
| `DispositivoService.conectar`, `assumirServidor`, `assinarToken`, `carregarChaves`, `getPublicKey` (os guards do legado usam, `erp-licenca.guard.ts:70` e `:98`), regras de vaga e carência que eles usam | `/erp/auth/login` (F15, D-18) | Fase 4 (`identidade` chama a licença pelo `index.ts`) |
| `criarLicenca`, `renovar` (e-mail) | Painel | Fase 2 |
| `trocarPlano`, módulos extras do `modulo.controller` (Stripe) | Painel | Fase 6 |
| `listarPlanos`, `/modulo` | Painel | Fase 4 (catálogo) |
| `ErpLicencaGuard` e `ErpLicencaGuardOpcional` | Rotas do fiscal, backup e usuário que ainda estiverem no legado | Quando a última delas virar |
| Alerta de vencimento por e-mail no cron | — | Fase 2 |

**Fim da exceção D4, no sistema novo (espera a P-10)**

| Rotas antigas no `legado-erp` | Hoje | Depois |
|-------------------------------|------|--------|
| 11 do fiscal (`/erp/fiscal/*`, **em produção**) | Fora do guard global | Conforme a P-10 |
| 4 do backup (`/erp/backup/*`) | Fora do guard global | Conforme a P-10 |
| Heartbeat (`/erp/heartbeat` e `/licenca/heartbeat`) | Fora do guard global | Conforme a P-10 |

Com a exceção encerrada, saem também o `ErpFiscalGuard`, o `MaquinaNaoRevogadaGuard`, o `ConferirMaquina`, o `ResolverEmitente` e o
`exigirDireitoFiscal`, que a SPEC-03 manteve só para estas rotas (P-07). **Nunca antes:** eles protegem a emissão em produção.

**Fora do escopo:** tabelas e dados (SPEC-16).

## 3. Arquivos afetados

Os da tabela "Sai do legado", mais `apps/server/.env.example` (tira `LICENCA_TAREFAS_NO_LEGADO`) e os testes do legado que
cobriam **só** o código removido (conferidos um a um: ex. `test/licenca/heartbeat-autenticado.test.ts`, `test/licenca/sessoes.test.ts`
na parte do heartbeat, `test/cron/cron-licenca.test.ts`): apagados junto, nunca pulados. Os que cobrem o login e a troca de
servidor (`test/erp/login-bloqueio.test.ts`, `test/licenca/licenca-troca-servidor.test.ts`) ficam.

## 4. Contrato da API

As rotas removidas já não chegam ao legado (o nginx as manda para o sistema novo). Nenhuma mudança para o ERP ou o painel **pela remoção**.
O fim da exceção D4 pode mudar respostas das rotas antigas: depende da P-10 e, se mudar, entra antes no `DIFERENCAS-PARA-O-ERP.md`.

## 5. Dados e eventos

Nenhum.

## 6. Especificação técnica

1. Antes de apagar: conferir nos logs do nginx (dono) que nenhuma das rotas removidas chegou ao legado na semana de observação.
2. Apagar em commits pequenos, um por linha da tabela, cada um com `tsc --noEmit -p apps/server/tsconfig.json` e
   `npm test --workspace=apps/server` verdes.
3. O `conectar` que fica ganha um comentário no topo: "Usado só pelo login do ERP (D-18). A regra igual vive em
   `apps/api/src/modulos/licenca/`; qualquer mudança aqui vale lá também, até a fase 4."
4. Atualizar `.agent/docs/licenca/SUMMARY.md` e o `README.md` do legado que listam os arquivos.

## 7. Decisões desta spec

1. Manter o `conectar` duplicado até a fase 4 (D-18). Alternativa: o login do legado chamar o `/v2/erp/conexoes` por HTTP;
   recusada: o legado passaria a depender do sistema novo estar de pé, e a volta da SPEC-12 deixaria de ser simples.

## 8. Ajustes em outras specs

- SPEC-02 §10, caso 8 (teste de equivalência com o legado): apagado aqui, porque o código comparado sai.

## 9. Critérios de aceite

- [ ] Nenhuma rota da tabela "Sai do legado" existe no `apps/server`.
- [ ] Login do ERP (`/erp/auth/login`) continua funcionando (teste do legado e verificação manual).
- [ ] `tsc` do legado e `npm test --workspace=apps/server` verdes; `npm run test:api` verde.
- [ ] SUMMARY da licença atualizado.
- [ ] A exceção D4 encerrada como a P-10 decidir, com os contratos do fiscal e do backup verdes, ou adiada com registro no acordo.

## 10. Casos de teste

1. Os testes do legado que sobram passam sem mudança, exceto os apagados junto com o código.
2. `test/erp/login-bloqueio.test.ts` e `test/licenca/licenca-troca-servidor.test.ts` passam sem mudança.
3. `grep -rn "deletarSessoesInativas\|marcarLicencasVencidasBatch" apps/server/src` não acha nada.
4. Busca no código: nenhum import quebrado (`tsc`).
