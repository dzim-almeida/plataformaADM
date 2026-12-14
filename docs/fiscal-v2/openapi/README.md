# OpenAPI da plataforma v2 (sistema novo)

| Arquivo | O que é |
|---------|---------|
| `openapi-plataforma-v2.yaml` | Contrato completo das rotas `/v2` (saúde, backup do ERP e do painel, fiscal NF-e). OpenAPI 3.0.3, validado. |
| `enriquecer_openapi.py` | Script que gera o YAML a partir do `apps/api/openapi.json` da branch `feat/fiscal`. |

## De onde vem

A **fonte da verdade** é o `apps/api/openapi.json`, que a própria API gera dos schemas Zod (`npm run openapi --workspace=apps/api`).
O CI confere que ele está em dia (`openapi:conferir`). O script só **acrescenta** o que o gerador não sabe:
autenticação (`tokenDoPainel` e `tokenDaLicenca`), o formato de erro `{ erro }`, resumos, descrições, códigos de erro por rota,
cabeçalho `X-Request-Id` e exemplos. Não edite o YAML à mão: mude o código ou o script e gere de novo.

```bash
git show origin/feat/fiscal:apps/api/openapi.json > /tmp/openapi-gerado.json
```
```bash
python3 docs/fiscal-v2/openapi/enriquecer_openapi.py /tmp/openapi-gerado.json docs/fiscal-v2/openapi/openapi-plataforma-v2.yaml
```

## Como usar

* **Postman:** *Import* → o YAML vira uma coleção (a coleção `../postman/` já tem testes prontos; este arquivo serve de referência).
* **Swagger Editor / Redoc:** abra o YAML para ler com interface.
* **Gerar cliente ou tipos:** `openapi-typescript` (painel) ou `openapi-python-client` (ERP).

## Limites conhecidos

* O corpo da nota (`PedidoDeEmissaoDto`) tem alguns campos sem tipo definido (`{}`), porque o schema Zod aceita mais de um formato; veja o exemplo oficial da NotaBig em `../notabig-openapi-referencia.yml`.
* Documenta só o que existe na `feat/fiscal` **hoje**. NFC-e, ponte `/erp/fiscal/*` e franquia (FIS-08 a FIS-12) ainda não estão aqui.
* Os endereços em `servers` são exemplos: troque pelo do seu serviço.
