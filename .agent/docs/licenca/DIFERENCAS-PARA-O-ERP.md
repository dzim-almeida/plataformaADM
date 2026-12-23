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
| 1 | `/v2/erp/fiscal/*` e `/v2/erp/fiscal/nfe*` | Licença não existe | 404 `FISCAL_LICENCA_NAO_ENCONTRADA` ("Licença não encontrada.") | 401 `LICENCA_NAO_ENCONTRADA` (a definir) | Código e status. **401 costuma pedir reconexão**: o ERP pode reagir de forma errada | Aberta: alinhar o código |
| 2 | `/v2/erp/fiscal/*` e `/v2/erp/nfe*` | Status diferente de ATIVA (`LICENCA_<STATUS>`) | 403 `LICENCA_<STATUS>`, "Licença <status> — fiscal indisponível." | 403 `LICENCA_<STATUS>`, mensagem da licença | Só a mensagem. Código igual | Aberta: confirmar a mensagem |
| 3 | `/v2/erp/fiscal/*` e `/v2/erp/nfe*` | Vencida (ATIVA com data passada, sem carência) | 403 `LICENCA_VENCIDA`, "Licença vencida — fiscal indisponível até a renovação." | 403 `LICENCA_VENCIDA`, mensagem da licença | Só a mensagem. Código igual | Aberta: confirmar a mensagem |
| 4 | `/v2/erp/fiscal/*` e `/v2/erp/nfe*` | Módulo NFE não contratado | 403 `MODULO_FISCAL_NAO_CONTRATADO` | Código a definir: manter o atual ou usar um genérico (`MODULO_NAO_CONTRATADO`) | Código, se trocar | Aberta: decidir o código |
| 5 | `/v2/erp/fiscal/*` (rota de config) | Sem módulo NFE, mas ainda pode ler o motivo | Sem exigir módulo (`@SemModuloFiscal`) | Mesma regra, declarada como exceção na licença | Nada na resposta; muda onde a regra mora | Sem mudança prevista |
| 6 | `/v2/erp/fiscal/*` | Ficha fiscal não configurada | 409 `EMPRESA_FISCAL_NAO_CONFIGURADA` | Igual: continua no fiscal | Nada | Sem mudança prevista |
| 7 | `/v2/erp/backups/*` | Máquina revogada | 401 `LICENCA_HWID_REVOGADO` | 401 `LICENCA_HWID_REVOGADO` (mesma mensagem) | Nada na resposta; sai o guard do backup | Verificar o contrato do backup |
| 8 | `/v2/erp/backups/*` | Licença não existe ou status inválido | A verificar no código do backup | Mesma regra da licença | A confirmar | Aberta: levantar o que o backup responde hoje |
| 9 | Rotas antigas (`@RotaDoErpLegada`, 15 rotas do `legado-erp`) | Licença suspensa, revogada etc. | Só o token e a máquina são conferidos (S2 aberto) | Depende da decisão sobre rotas antigas (contrato congelado, D-15) | Possível código novo, que o ERP não conhece | Aberta: decidir se entram |
| 10 | Todas as rotas `/v2/erp/*` com token | Tempo até um bloqueio valer | Imediato no fiscal (lê o banco a cada chamada) | Até 30 s (cache só das aprovações) | Atraso de até 30 s para bloquear | Aberta: aceitar o atraso |

## 2. Respostas que não mudam

| Rota | Motivo |
|------|--------|
| `POST /v2/erp/conexoes`, `POST /v2/erp/validacoes`, `GET /v2/erp/chave-publica` | Públicas (`@RotaPublica`): não usam token de licença, a licença não é checada |
| Rotas antigas de `/erp/conectar`, `/erp/validar`, `/erp/chave-publica` | Públicas no legado |

## 3. Pontos a combinar com o time do ERP

- Como o ERP trata cada código: `LICENCA_NAO_ENCONTRADA` (401) e `FISCAL_LICENCA_NAO_ENCONTRADA` (404).
- Se o ERP lê a mensagem para mostrar ao usuário, ou só o código. Se só o código, as mudanças de mensagem (itens 2 e 3) não afetam o ERP.
- Se o ERP reconecta ao receber 401. Se sim, o item 1 precisa voltar a 404 ou ser combinado antes.
- Desconectar (`/v2/erp/conexoes/encerrar`): a licença revogada deve conseguir desconectar? A decisão precisa ser registrada.

## 4. Decisões que dependem desta lista

- **D-08** (cada consumidor tem a sua regra de acesso): revisar, porque a regra passa a ser da licença.
- **D-12** (guard com cache de 30 s e rotas antigas sem mudança): revisar, porque o guard passa a ser global e único.
- **D-15** (rotas antigas com contrato idêntico ao legado): decide o item 9.

## 5. Histórico

| Data | O que foi decidido |
|------|--------------------|
| 2026-12-23 | Licença é a única autorização do ERP; a plataforma mantém assinatura, versão e JWT do admin. Guards do fiscal e do backup saem. |
