# Plano pontual: fechar o backup sem VPS

**Objetivo:** deixar o backup pronto e sem ambiguidade no repositório, para virar quando houver acesso à VPS.

**Fora do plano:** nginx, variáveis de ambiente, módulo `comunicacao` e os módulos seguintes.

## Contexto (fatos novos)

| Fato | Efeito |
|---|---|
| `X-ERP-Versao` será colocado no ERP depois | O Portão A continua fechado; a virada espera. |
| LIC-05 não vai à produção (o repositório é um fork) | A BKP-07 não pode mais depender dela. |
| Sem acesso à VPS | Sem virada e sem teste ponta a ponta por enquanto. |

## Etapas

| # | Etapa | Arquivos | Pronto quando |
|---|---|---|---|
| 1 | **ADR do fork e da LIC-05.** Registra que o repositório é um fork, que a LIC-05 fica só na `develop` e que a virada acontece depois, quando houver VPS. | novo ADR em `.agent/docs/backup/adr/` (o ADR-002 existe; confirmar o próximo número) | Escrito no formato dos ADRs existentes, com status "Aceita". |
| 2 | **Reescrever a BKP-07.** A LIC-05 sai do checklist (§6.1) e do cabeçalho de dependências. "ERP enviando `X-ERP-Versao`" passa a ser condição da virada, não da construção. A spec ganha nota de revisão. | `SPEC-07-VIRADA-BACKUP.md`; `.agent/specs/backup/README.md` (grafo e tabela) | Nenhuma referência à LIC-05 como bloqueio; condição nova explícita. |
| 3 | **Atualizar os resumos.** Mostrar o PR #6 mergeado, a virada parada por falta de VPS e os bloqueios novos. | `.agent/docs/backup/SUMMARY.md`; `.agent/docs/_arquitetura/SUMMARY.md` | Um leitor novo entende o estado sem ler o histórico. |
| 4 | **Spec e implementação dos logs da restauração.** O legado grava "corrente com buraco" e "download emitido" no `url-download`; o sistema novo não grava. Criar a porta de log na aplicação, implementar e testar com registro em memória. | nova spec BKP-10; `aplicacao/`, `infra/`, `testes/` do módulo backup | Os dois eventos aparecem nos testes; tipos, fronteiras e os 307 testes continuam verdes. |
| 5 | **Verificação final.** Tipos, fronteiras, OpenAPI e testes com PostgreSQL descartável. | — | Tudo verde. |

## Como será entregue

- Branch nova a partir da `develop`, sem commitar direto na `develop`.
- Um commit por etapa (1, 2 e 3 juntos por serem só documentação; 4 separado).
- Código novo comentado em PT-BR, explicando as linhas.
- PR só quando você pedir.

## Decisões pendentes (suas)

1. **Etapa 4:** o log da restauração vai para a tabela `logs` (como o legado, ADR-002) ou só para o `diario-pino`?
   **Recomendação:** gravar na tabela `logs`, para o painel continuar mostrando o histórico igual.
2. **Etapa 2:** autoriza alterar a BKP-07 e o `README` das specs? É desvio de spec, por isso pergunto antes.
3. **Etapa 4:** quer decidir a pergunta 1 agora, ou prefere que eu leia o `url-download` do legado e traga a recomendação com o trecho exato?

## Fora do plano (para depois)

- Virada do backup (BKP-07), observação de uma semana e remoção do legado (BKP-08), quando houver VPS.
- Módulo `comunicacao` (fase 2).
- PLAT-12 (`npm audit` bloqueante), a partir de 09/12.
- Decidir onde ficam as decisões (`docs/decisoes/` ou `.agent/docs/*/adr`).
- Limite de 5 GB por envio (D-11).
