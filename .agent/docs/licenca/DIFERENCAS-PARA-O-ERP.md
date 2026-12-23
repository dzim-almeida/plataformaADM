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
| 1 | `/v2/erp/fiscal/*` e `/v2/erp/nfe*` (e também backup, que hoje responde `BACKUP_LICENCA_NAO_ENCONTRADA`) | Licença não existe | 404 `FISCAL_LICENCA_NAO_ENCONTRADA` ("Licença não encontrada."); backup: 404 `BACKUP_LICENCA_NAO_ENCONTRADA` | **Decidido (D1, 2026-12-23):** 404 `LICENCA_NAO_ENCONTRADA`, código único para fiscal e backup | Código nos dois módulos (status 404, não 401). **Falta combinar com o time do ERP antes de virar em produção** | Decidido internamente; aguarda o ERP |
| 2 | `/v2/erp/fiscal/*` e `/v2/erp/nfe*` | Status diferente de ATIVA (`LICENCA_<STATUS>`) | 403 `LICENCA_<STATUS>`, "Licença <status> — fiscal indisponível." | **Decidido (D2):** 403 `LICENCA_<STATUS>`, mensagem única da licença | Só a mensagem. Código igual | Decidido; aguarda o ERP confirmar se lê a mensagem |
| 3 | `/v2/erp/fiscal/*` e `/v2/erp/nfe*` | Vencida (ATIVA com data passada, sem carência) | 403 `LICENCA_VENCIDA`, "Licença vencida — fiscal indisponível até a renovação." | **Decidido (D2):** 403 `LICENCA_VENCIDA`, mensagem única da licença | Só a mensagem. Código igual | Decidido; aguarda o ERP confirmar se lê a mensagem |
| 4 | `/v2/erp/fiscal/*` e `/v2/erp/nfe*` | Módulo NFE não contratado | 403 `MODULO_FISCAL_NAO_CONTRATADO` | **Decidido (D3):** mantém `MODULO_FISCAL_NAO_CONTRATADO` | Nada | Decidido: sem mudança |
| 5 | `/v2/erp/fiscal/*` (rota de config) | Sem módulo NFE, mas ainda pode ler o motivo | Sem exigir módulo (`@SemModuloFiscal`) | Mesma regra, declarada como exceção na licença | Nada na resposta; muda onde a regra mora | Sem mudança prevista |
| 6 | `/v2/erp/fiscal/*` | Ficha fiscal não configurada | 409 `EMPRESA_FISCAL_NAO_CONFIGURADA` | Igual: continua no fiscal | Nada | Sem mudança prevista |
| 7 | `/v2/erp/backups/*` | Máquina revogada | 401 `LICENCA_HWID_REVOGADO` | 401 `LICENCA_HWID_REVOGADO` (mesma mensagem) | Nada na resposta; sai o guard do backup | Verificar o contrato do backup |
| 8 | `/v2/erp/backups/*` | Licença não existe ou status inválido | A verificar no código do backup | Mesma regra da licença | A confirmar | Aberta: levantar o que o backup responde hoje |
| 9 | Rotas antigas (`@RotaDoErpLegada`, 15 rotas do `legado-erp`, inclusive a ponte do fiscal, já em produção) | Licença suspensa, revogada etc. | Só o token e a máquina são conferidos (S2 aberto) | **Decidido (D4):** ficam **fora** da checagem até a SPEC-15 | Nada muda agora. **Exceção à regra "todas as rotas do ERP"**, a ser registrada no acordo | Decidido: exceção com prazo (SPEC-15) |
| 10 | Todas as rotas `/v2/erp/*` com token | Tempo até um bloqueio valer | Imediato no fiscal (lê o banco a cada chamada) | Até 30 s (cache de fatos) | Atraso de até 30 s para bloquear **e** para reativar | Decidido (D7): atraso aceito |

## 2. Respostas que não mudam

| Rota | Motivo |
|------|--------|
| `POST /v2/erp/conexoes`, `POST /v2/erp/validacoes`, `GET /v2/erp/chave-publica` | Públicas (`@RotaPublica`): não usam token de licença, a licença não é checada |
| Rotas antigas de `/erp/conectar`, `/erp/validar`, `/erp/chave-publica` | Públicas no legado |

## 3. Pontos a combinar com o time do ERP

- Como o ERP trata cada código: `LICENCA_NAO_ENCONTRADA` (401) e `FISCAL_LICENCA_NAO_ENCONTRADA` (404).
- Se o ERP lê a mensagem para mostrar ao usuário, ou só o código. Se só o código, as mudanças de mensagem (itens 2 e 3) não afetam o ERP.
- Se o ERP reconecta ao receber 401. Se sim, o item 1 precisa voltar a 404 ou ser combinado antes.
- Desconectar (`/v2/erp/conexoes/encerrar`): **decidido (D8):** a licença recusada consegue desconectar, para a loja sempre poder sair. Só falta o ERP saber que essa rota responde mesmo com a licença recusada.

## 4. Decisões que dependem desta lista

- **D-08** (cada consumidor tem a sua regra de acesso): revisar, porque a regra passa a ser da licença.
- **D-12** (guard com cache de 30 s e rotas antigas sem mudança): revisar, porque o guard passa a ser global e único.
- **D-15** (rotas antigas com contrato idêntico ao legado): decide o item 9.

## 5. Histórico

| Data | O que foi decidido |
|------|--------------------|
| 2026-12-23 | Licença é a única autorização do ERP; a plataforma mantém assinatura, versão e JWT do admin. Guards do fiscal e do backup saem. |
| 2026-12-23 | D6: máquina revogada antes de licença inexistente. D7: atraso de até 30 s aceito, também na reativação. D8: desconectar fica fora da checagem. D9: a regra "esta máquina é o servidor" fica no backup, lendo o fato pela licença. D10: o emitente é chamado no caso de uso do fiscal. |
| 2026-12-23 | D1: código único `LICENCA_NAO_ENCONTRADA`, status 404 (aguarda o ERP). D2: mensagem única da licença. D3: mantém `MODULO_FISCAL_NAO_CONTRATADO`. D4: rotas antigas ficam fora até a SPEC-15 (exceção). D5: padrão recusa tudo fora de `ATIVA`; carência só com `@PermiteCarencia()`. |
