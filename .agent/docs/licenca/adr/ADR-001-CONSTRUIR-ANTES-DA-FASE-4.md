# ADR-001 — Construir o módulo licença antes das fases 1 a 4 prontas

> **ADR** (*Architecture Decision Record*) é o registro de uma decisão que muda uma premissa do projeto: o que mudou,
> por quê, o que se perde e como voltar atrás.

- **Status:** Aceita (2026-12-23), pelo dono
- **Módulos afetados:** `licenca` (fase 5), `fiscal` e `backup` (consumidores), `plataforma` (guard do `/v2`)
- **Acordo:** [D-01](../ACORDO.md), D-02, D-05

## 1. Contexto

A regra `strangler-migration` §1 diz que a fase 5 (licença) só começa com a fase 4 (identidade e catálogo) pronta, e cada
fase só com a anterior pronta. Hoje (2026-12-23):

- a fase 0 está completa no repositório, mas o **Portão A** está fechado (o ERP ainda não manda `X-ERP-Versao`);
- a fase 1 (backup) está construída, **sem virada**;
- a fase 2 (comunicação) e a fase 4 (identidade e catálogo) **não começaram**;
- a fase 3 (fiscal) foi antecipada (ADR-001, 002 e 003 do fiscal) e, segundo o dono, **já roda em produção pela rota nova**.

O fiscal e o backup dependem da licença (status, vencimento, módulos, servidor atual, máquina revogada) e hoje leem as
tabelas dela por SQL próprio. O embrião da licença (2026-12-18) começou a tirar esse SQL deles, mas só com uma pergunta
(`hwidRevogado`). Esperar a fase 4 deixaria o acoplamento pelo banco (o problema 1 do plano, §2) parado por meses, justo
nos dois módulos que já existem no sistema novo.

## 2. Decisão

Construir a fase 5 agora, em blocos, sem pular portão nenhum de **virada**:

1. **Bloco A (SPEC-01 a SPEC-03):** leitura pública `obterDireitos`, troca nos adaptadores do fiscal e do backup e guard do
   `/v2` com a situação da licença. Pode ir para produção assim que estiver pronto: não muda rota antiga nenhuma.
2. **Blocos B e C (SPEC-04 a SPEC-11, SPEC-13):** domínio, casos de uso, rotas `/v2` e adaptador `legado-erp`, construídos e
   testados **sem tráfego** (rotas da licença desligadas por `LICENCA_ROTAS_ATIVAS`, tarefas desligadas).
3. **Viradas (SPEC-12 e SPEC-14):** só com Portão A atravessado, contratos da licença verdes, o fiscal estável em produção,
   e nunca na mesma janela de outra virada de risco alto.
4. Enquanto a fase 4 não acontece, a licença lê clientes, planos e módulos por `infra/legado/` (como o fiscal faz), e o
   login e o auto-cadastro continuam no legado.

> **Nota (2026-12-23) — D-19 respondida depois da aceitação desta ADR.** O bloco C (SPEC-13 e SPEC-14, o painel) **não** é construído agora:
> espera as fases 2 e 6 e vira de uma vez (acordo §2.1). O texto acima fica como registro; os blocos A, B e a virada da SPEC-12 não mudam.

## 3. Alternativas consideradas

| Alternativa | Por que foi descartada |
|-------------|------------------------|
| Esperar a fase 4 | O fiscal em produção continuaria com SQL na tabela da licença; o embrião ficaria parado |
| Construir e virar sem Portão A | Fere o portão: sem `X-ERP-Versao` não dá para medir quem chama as rotas antigas |
| Antecipar a fase 4 junto | Dobra o tamanho da série e mexe em login e cadastro, que mandam e-mail (fase 2 não existe) |

## 4. Consequências

- **Aceitas:** a licença conhece tabelas da `identidade` e do `catalogo` por um adaptador (`infra/legado/`), que será
  trocado na fase 4; o `DispositivoService.conectar` do legado continua vivo para o login (D-18); a remoção do legado da
  licença (SPEC-15) é parcial até a fase 4.
- **Efeitos em outros módulos, regras e skills:** a regra `strangler-migration` §1 ganha uma linha "Exceção aprovada
  (fase 5)" no mesmo formato das exceções do backup e do fiscal; o `_arquitetura/SUMMARY.md` passa a mostrar a fase 5
  "em construção". As duas mudanças ficam para depois da aceitação (essas pastas estão sendo corrigidas por outra sessão).

## 5. Como reverter

Parar depois de qualquer bloco. O bloco A volta atrás revertendo o commit da SPEC-02 (os adaptadores do fiscal e do backup
voltam ao SQL próprio). Os blocos B e C não recebem tráfego enquanto as rotas estiverem desligadas; depois da virada, a
volta é no nginx (SPEC-12 §6).
