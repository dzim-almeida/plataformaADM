# Diferenças de resposta para o ERP — licença

> **Para que serve:** anotar, à medida que as decisões são tomadas, cada resposta que o ERP recebe e que vai mudar
> com a refatoração da licença. Quando o sistema for atualizado, o time do ERP usa esta lista para ajustar o tratamento
> dos códigos e das mensagens.
>
> **Como ler:** "Hoje" é o que o fiscal e o backup respondem agora (código do repositório da `develop`). "Proposta" é o que a
> nova arquitetura responderia. Uma linha só vira "Aprovada" quando o dono confirmar; "Combinada com o ERP" quando o time do
> ERP confirmar o tratamento.
>
> **Regra de ouro (decisão confirmada em 2026-12-23):** a licença é a **única autorização** do ERP. A plataforma continua
> verificando a assinatura do token, a versão do ERP e o JWT do admin (identidade, não licença).

## 1. Respostas que mudam

| # | Rota ou módulo | Situação | Hoje | Proposta | O que muda | Status |
|---|----------------|----------|------|----------|------------|--------|
| 1 | `/v2/erp/fiscal/*` e `/v2/erp/nfe*` (e também backup, que hoje responde `BACKUP_LICENCA_NAO_ENCONTRADA`) | Licença não existe | 404 `FISCAL_LICENCA_NAO_ENCONTRADA` ("Licença não encontrada."); backup: 404 `BACKUP_LICENCA_NAO_ENCONTRADA` | **Decidido (D1, 2026-12-23):** 404 `LICENCA_NAO_ENCONTRADA`, código único para fiscal e backup | Código nos dois módulos (status 404, não 401). **Falta combinar com o time do ERP antes de virar em produção** | Decidido internamente; aguarda o ERP. **Implementado na SPEC-03 (2026-12-23)** |
| 2 | `/v2/erp/fiscal/*` e `/v2/erp/nfe*` | Status diferente de ATIVA (`LICENCA_<STATUS>`) | 403 `LICENCA_<STATUS>`, "Licença <status> — fiscal indisponível." | **Decidido (D2):** 403 `LICENCA_<STATUS>`, mensagem única da licença | Só a mensagem. Código igual | Decidido; aguarda o ERP confirmar se lê a mensagem. **Implementado na SPEC-03 (2026-12-23)** |
| 3 | `/v2/erp/fiscal/*` e `/v2/erp/nfe*` | Vencida (ATIVA com data passada, sem carência) | 403 `LICENCA_VENCIDA`, "Licença vencida — fiscal indisponível até a renovação." | **Decidido (D2):** 403 `LICENCA_VENCIDA`, mensagem única da licença | Só a mensagem. Código igual | Decidido; aguarda o ERP confirmar se lê a mensagem. **Implementado na SPEC-03 (2026-12-23)** |
| 4 | `/v2/erp/fiscal/*` e `/v2/erp/nfe*` | Módulo NFE não contratado | 403 `MODULO_FISCAL_NAO_CONTRATADO` | **Decidido (D3):** mantém `MODULO_FISCAL_NAO_CONTRATADO` | Nada | Decidido: sem mudança. **Implementado na SPEC-03 (2026-12-23)** |
| 5 | `/v2/erp/fiscal/*` (rota de config) | Sem módulo NFE, mas ainda pode ler o motivo | Sem exigir módulo (`@SemModuloFiscal`) | Mesma regra, declarada como exceção na licença | Nada na resposta; muda onde a regra mora | Sem mudança prevista. **Implementado na SPEC-03 (2026-12-23)** |
| 6 | `/v2/erp/fiscal/*` | Ficha fiscal não configurada | 409 `EMPRESA_FISCAL_NAO_CONFIGURADA` | Igual: continua no fiscal | Nada | Sem mudança prevista. **Implementado na SPEC-03 (2026-12-23)** |
| 7 | `/v2/erp/backups/*` | Máquina revogada | 401 `LICENCA_HWID_REVOGADO` | 401 `LICENCA_HWID_REVOGADO` (mesma mensagem) | Nada na resposta; sai o guard do backup | Verificar o contrato do backup. **Implementado na SPEC-03 (2026-12-23)** |
| 8 | `/v2/erp/backups/*` | Licença não existe ou status inválido | **Levantado em 2026-12-23.** Não existe: 404 `BACKUP_LICENCA_NAO_ENCONTRADA`. Status inválido: depende da rota (itens 11 a 13) | Não existe: item 1. Status inválido: itens 11 a 13 | Ver os itens 11 a 13 | Levantado e decidido (P-09). **Implementado na SPEC-03 (2026-12-23)** |
| 9 | Rotas antigas (`@RotaDoErpLegada`, 15 rotas do `legado-erp`, inclusive a ponte do fiscal, já em produção) | Licença suspensa, revogada etc. | **Corrigido em 2026-12-23:** o fiscal confere tudo, pelo guard dele (máquina, status, vencimento, NFE, ficha), menos em NFC-e, NFS-e, franquia e consumo, que só respondem 501 ou 503; o backup confere a máquina no guard e o status no caso de uso (menos no `confirmar`) | **Decidido (D4):** ficam **fora** da checagem até a SPEC-15 | Nada muda agora. **Exceção à regra "todas as rotas do ERP"**, a ser registrada no acordo | Decidido: exceção com prazo (SPEC-15). Os guards atuais continuam nas rotas antigas até lá (P-07, decidida). Na SPEC-15 elas passam a usar a regra da licença com o erro no formato antigo: a resposta não muda (P-10, decidida) |
| 10 | Todas as rotas `/v2/erp/*` com token | Tempo até um bloqueio valer | Imediato no fiscal (lê o banco a cada chamada) | Até 30 s (cache de fatos) | Atraso de até 30 s para bloquear **e** para reativar | Decidido (D7): atraso aceito. **Implementado na SPEC-03 (2026-12-23)** |
| 11 | `POST /v2/erp/backups/envios` e `/restauracoes` | Status diferente de `ATIVA`, ou vencida | 403 `BACKUP_PLANO_INATIVO`, "Licença <status> — backup em nuvem indisponível." | 403 `LICENCA_<STATUS>` ou `LICENCA_VENCIDA`, mensagem única da licença | **Código** e mensagem | Decidido (P-09); aguarda o ERP. **Implementado na SPEC-03 (2026-12-23)** |
| 12 | `GET /v2/erp/backups/status` | Status diferente de `ATIVA`, ou vencida | **200** com `planoPermiteBackup: false`, `motivoBloqueio` e `codigoBloqueio` | Igual: 200 com o motivo | Nada | Decidido (P-09): sem mudança. **Implementado na SPEC-03 (2026-12-23)** |
| 13 | `POST /v2/erp/backups/envios/{uploadId}/confirmar` | Licença recusada depois de o arquivo já ter subido | Confirma normalmente (a licença não é conferida) | Igual: confirma | Nada | Decidido (P-09): sem mudança. **Implementado na SPEC-03 (2026-12-23)** |
| 14 | `POST /v2/erp/heartbeats` (rota nova) | `ATIVA` com a data vencida e sem carência | Rota antiga: 201 `{ ok: true }` até a rotina da madrugada marcar `VENCIDA` | 403 `LICENCA_VENCIDA` | Só para quem passar a usar o `/v2`: o caixa para no vencimento, e não na madrugada seguinte | Consequência da D5; avisar o ERP. **Implementado na SPEC-07 (2026-12-23), com as rotas desligadas** |
| 15 | `POST /v2/erp/heartbeats` (rota nova) | Máquina revogada | Rota antiga: 401 `LICENCA_HWID_REVOGADO` com token; 400 `LICENCA_TRANSFERIDA` sem token | Sempre 401 `LICENCA_HWID_REVOGADO` | Só para quem bate heartbeat sem token hoje: o código e o status mudam ao passar para o `/v2` | Decidido (P-11); avisar o ERP. **Implementado na SPEC-07 (2026-12-23), com as rotas desligadas** |
| 16 | `POST /v2/erp/conexoes/encerrar` (rota nova) | Licença não existe | Rota antiga: 201 `{ msg: 'OK' }` | 404 `LICENCA_NAO_ENCONTRADA`. Com licença recusada: 200 (D8) | Só para quem passar a usar o `/v2` | Avisar o ERP. **Implementado na SPEC-07 (2026-12-23), com as rotas desligadas** |
| 17 | `POST /v2/erp/fiscal/nfe*` | Loja **sem ficha fiscal** que também manda um corpo inválido | 409 `EMPRESA_FISCAL_NAO_CONFIGURADA` (a ficha vinha antes do corpo) | 422 `ENTRADA_INVALIDA`; com o corpo certo, o mesmo 409 | Só a ordem dos dois erros | Decidido (P-15). **Implementado na SPEC-03 (2026-12-23)** |
| 18 | `POST /v2/erp/backups/envios` e `/restauracoes` | Licença recusada que também tem outro problema (corpo inválido, trial, não é o servidor) | O erro do outro problema podia vir primeiro | `LICENCA_<STATUS>`, `LICENCA_VENCIDA` ou `LICENCA_NAO_ENCONTRADA` vem sempre primeiro | Só a ordem | Consequência do guard global (item 11). **Implementado na SPEC-03 (2026-12-23)** |

> Os itens 11 a 18 são do `/v2`. "Implementado" quer dizer pronto no código da `develop`: **falta combinar com o ERP** o que a coluna pede. As rotas antigas, que o ERP instalado usa, não mudam (D4 e D-15).

## 2. Respostas que não mudam

| Rota | Motivo |
|------|--------|
| `POST /v2/erp/conexoes`, `POST /v2/erp/validacoes`, `GET /v2/erp/chave-publica` | Sem token de licença (`@RotaDoErpSemToken`, SPEC-07; exigem só o `X-ERP-Versao`): o guard da licença não age. Quem confere a licença no conectar e no validar é o caso de uso |
| Rotas antigas de `/erp/conectar`, `/erp/validar`, `/erp/chave-publica` | Públicas no legado |

## 3. Pontos a combinar com o time do ERP

- Como o ERP trata o código novo `LICENCA_NAO_ENCONTRADA` (404, decidido na D1), no lugar de `FISCAL_LICENCA_NAO_ENCONTRADA` e `BACKUP_LICENCA_NAO_ENCONTRADA` (404).
- Se o ERP decide algo pelo código `BACKUP_PLANO_INATIVO` (item 11) e se usa o `200` do status do backup para mostrar o motivo (item 12).
- Se o ERP lê a mensagem para mostrar ao usuário, ou só o código. Se só o código, as mudanças de mensagem (itens 2 e 3) não afetam o ERP.
- Se o ERP reconecta ao receber 401. O item 1 já ficou em 404 (D1); a pergunta vale para a máquina revogada (item 15).
- Desconectar (`/v2/erp/conexoes/encerrar`): **decidido (D8):** a licença recusada consegue desconectar, para a loja sempre poder sair. Só falta o ERP saber que essa rota responde mesmo com a licença recusada.

## 4. Decisões que dependem desta lista

- **D-08** e **D-12**: já substituídas (acordo §2.1).
- **D-15** (rotas antigas com contrato idêntico ao legado): decide o item 9; a P-10 (respondida) segue a mesma regra.
- **P-11 e P-12**: respondidas. Os textos únicos (itens 2, 3 e 11) estão na SPEC-05 §6.6.

## 5. Histórico

| Data | O que foi decidido |
|------|--------------------|
| 2026-12-23 | SPEC-07 implementada: itens 14 a 16 valem no código do `/v2`, com as rotas desligadas (`LICENCA_ROTAS_ATIVAS=false`). |
| 2026-12-23 | SPEC-03 implementada: itens 1 a 8 e 10 a 13 valem no código do `/v2`. Itens 17 e 18 novos (ordem dos erros; P-15). |
| 2026-12-23 | P-10, P-11 e P-12 respondidas: itens 9 e 15 fechados e textos únicos aprovados. |
| 2026-12-23 | P-07, P-08, P-09 e P-13 respondidas: itens 8, 9, 11, 12 e 13 fechados. |
| 2026-12-23 | Revisão das SPEC-04 a 16: item 8 levantado no código, item 9 corrigido, itens 11 a 16 novos. **Nada decidido:** as propostas esperam as perguntas do acordo §6.1. |
| 2026-12-23 | Licença é a única autorização do ERP; a plataforma mantém assinatura, versão e JWT do admin. Guards do fiscal e do backup saem. |
| 2026-12-23 | D6: máquina revogada antes de licença inexistente. D7: atraso de até 30 s aceito, também na reativação. D8: desconectar fica fora da checagem. D9: a regra "esta máquina é o servidor" fica no backup, lendo o fato pela licença. D10: o emitente é chamado no caso de uso do fiscal. |
| 2026-12-23 | D1: código único `LICENCA_NAO_ENCONTRADA`, status 404 (aguarda o ERP). D2: mensagem única da licença. D3: mantém `MODULO_FISCAL_NAO_CONTRATADO`. D4: rotas antigas ficam fora até a SPEC-15 (exceção). D5: padrão recusa tudo fora de `ATIVA`; carência só com `@PermiteCarencia()`. |
