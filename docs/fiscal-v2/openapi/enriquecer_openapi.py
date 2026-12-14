#!/usr/bin/env python3
# ============================================================================
# Enriquece o openapi.json que a própria API gera (apps/api/openapi.json) e grava
# o contrato completo em YAML.
#
# Por que partir do arquivo gerado? Porque ele sai dos schemas Zod do código:
# os CORPOS e as RESPOSTAS são a verdade. O que o gerador não sabe, este script
# acrescenta: autenticação, formato de erro, resumos, exemplos e tabela de códigos.
#
# Uso: python3 enriquecer_openapi.py <openapi.json gerado> <saida.yaml>
# ============================================================================
import copy
import json
import sys

import yaml

entrada, saida = sys.argv[1], sys.argv[2]
doc = json.load(open(entrada, encoding="utf-8"))

# ---------------------------------------------------------------------------
# 1. Limpeza: o gerador põe limites de "inteiro seguro do JavaScript" em todo
#    integer. É ruído para quem lê o contrato; tiramos.
# ---------------------------------------------------------------------------
LIMITE = 9007199254740991


def limpar(no):
    if isinstance(no, dict):
        if no.get("minimum") == -LIMITE:
            del no["minimum"]
        if no.get("maximum") == LIMITE:
            del no["maximum"]
        for v in no.values():
            limpar(v)
    elif isinstance(no, list):
        for v in no:
            limpar(v)


limpar(doc)

# ---------------------------------------------------------------------------
# 2. Cabeçalho do documento
# ---------------------------------------------------------------------------
doc["openapi"] = "3.0.3"
doc["info"] = {
    "title": "plataformaADM · API v2 (sistema novo)",
    "version": doc["info"]["version"],
    "description": """\
Contrato das rotas `/v2` do sistema novo (`apps/api`): **backup** do ERP StartBIG, **saúde** e **fiscal (NF-e via NotaBig)**.
O legado (`apps/server`) não faz parte deste documento.

## Formato das respostas

* **Sucesso:** sempre `{ "data": ... }`. Exceção: os arquivos (XML e PDF) saem **sem** envelope.
* **Erro:** sempre `{ "erro": { "codigo", "mensagem", "detalhes" } }`. Decida pelo `codigo` (estável, em
  `MAIUSCULAS_COM_SUBLINHADO`), nunca pela `mensagem`. `detalhes` é `null` ou, em `ENTRADA_INVALIDA`,
  a lista `[{ campo, mensagem }]`.
* **Nomes:** `camelCase` em português nas respostas e nos pedidos da plataforma. **Exceção:** o corpo da nota (`PedidoDeEmissaoDto`, `PedidoDeConferenciaDto`) segue o formato da NotaBig, em `snake_case`. Situações em MAIÚSCULAS (`AUTORIZADA`, `CANCELADA`...).
* **`X-Request-Id`:** toda resposta traz esse cabeçalho. Se você enviar um, ele é devolvido; use-o para falar de um
  pedido com o suporte.

## Autenticação (dois tipos de token)

| Rotas | Esquema | Quem usa |
|-------|---------|----------|
| `/v2/erp/*` | `tokenDaLicenca` (JWT **RS256**) + cabeçalho `X-ERP-Versao` | o ERP StartBIG da loja |
| `/v2/backups/*`, `/v2/fiscal/*` | `tokenDoPainel` (JWT **HS256**, papel `ADMIN`) | o painel administrativo |
| `/v2/saude*` | nenhuma | monitoramento |

O token do painel vem do login do legado (`POST /auth/login` no `apps/server`, que **não** está neste documento).
Token válido de quem **não** é `ADMIN` recebe **403** `SEM_PERMISSAO`.

## Fiscal: regras que valem para todas as rotas

* **Só homologação por enquanto:** o corpo da nota é validado e pedidos com `ambiente: 1` (produção) são recusados
  (`AMBIENTE_NAO_LIBERADO`).
* **Idempotência:** emitir de novo a mesma `ref` com o mesmo número devolve **200** com a nota já registrada
  (`jaExistia: true`), sem emitir outra. A mesma `ref` com **outro** número é recusada (`REF_JA_USADA_COM_OUTRO_NUMERO`).
* **Número queimado:** rejeições da Sefaz 539 e 206 consomem o número. Use outra `ref` e outro número (ou série).
* **Cancelar, corrigir e inutilizar** exigem permissões no token da NotaBig (`nfe:cancelar`, `nfe:corrigir`,
  `nfe:inutilizar`); sem elas a resposta é **503** `NOTABIG_SEM_PERMISSAO`. Consulte as do token em `GET /v2/fiscal/eu`.
* **Cancelar e inutilizar são irreversíveis** para aquela nota/faixa.
* O CNPJ do emitente vai sempre **só com dígitos** (14).
""",
}
doc["servers"] = [
    {"url": "https://SEU-SISTEMA-NOVO.onrender.com", "description": "Render (teste). Troque pelo endereço do serviço api-nova."},
    {"url": "http://localhost:3002", "description": "Local (npm run dev:api)"},
]
doc["tags"] = [
    {"name": "Saude", "description": "Verificação de que o sistema está de pé. Sem autenticação."},
    {"name": "SaudeVersao", "description": "Teste do cabeçalho de versão do ERP. Sem autenticação."},
    {"name": "backup (ERP)", "description": "O ERP pede para enviar o backup, confirma o envio e pede links para restaurar. Token da licença."},
    {"name": "backup (painel)", "description": "O painel vê o estado dos backups de todas as licenças e baixa arquivos para o suporte. Token do admin."},
    {"name": "fiscal (painel)", "description": "NF-e pela NotaBig: certificado, conferência, emissão, consulta, arquivos, carta de correção, cancelamento, numeração e inutilização. Token do admin."},
]

# ---------------------------------------------------------------------------
# 3. Segurança, cabeçalhos e erro padrão
# ---------------------------------------------------------------------------
comp = doc.setdefault("components", {})
comp["securitySchemes"] = {
    "tokenDoPainel": {
        "type": "http", "scheme": "bearer", "bearerFormat": "JWT (HS256)",
        "description": "Token do login do legado (`POST /auth/login`), válido por 8 horas. Precisa ter `role = ADMIN`.",
    },
    "tokenDaLicenca": {
        "type": "http", "scheme": "bearer", "bearerFormat": "JWT (RS256)",
        "description": "Token da licença do ERP, assinado com a chave privada da plataforma e conferido com a chave pública. Traz `licencaId` e, se houver máquina, `hwid`.",
    },
}
comp["parameters"] = {
    "XErpVersao": {
        "name": "X-ERP-Versao", "in": "header", "required": True,
        "description": "Versão do ERP no formato `2.14.0`. Ausente: 400 `ERP_VERSAO_AUSENTE`. Abaixo da mínima: 426 `ERP_DESATUALIZADO`.",
        "schema": {"type": "string", "pattern": r"^\d+\.\d+\.\d+$", "example": "2.14.0"},
    },
}
comp["headers"] = {
    "XRequestId": {
        "description": "Identificador do pedido (devolvido o que você enviou, ou um gerado).",
        "schema": {"type": "string", "example": "6f0c2c1e-3b7a-4c55-9f4f-0d2f9d6c1a11"},
    },
}
sch = comp["schemas"]
sch["Erro"] = {
    "type": "object", "required": ["erro"],
    "properties": {"erro": {
        "type": "object", "required": ["codigo", "mensagem", "detalhes"],
        "properties": {
            "codigo": {"type": "string", "description": "Estável. Decida por ele.", "example": "NOTA_NAO_ENCONTRADA"},
            "mensagem": {"type": "string", "description": "Texto para humanos; pode mudar.", "example": "Nota não encontrada."},
            "detalhes": {
                "nullable": True, "description": "`null`, ou a lista de campos inválidos em `ENTRADA_INVALIDA`.",
                "type": "array", "items": {"type": "object", "required": ["campo", "mensagem"], "properties": {
                    "campo": {"type": "string", "example": "justificativa"},
                    "mensagem": {"type": "string", "example": "Mínimo de 15 caracteres."},
                }},
            },
        },
    }},
}

DESCRICAO_STATUS = {
    "400": "Pedido malformado ou cabeçalho obrigatório ausente.",
    "401": "Sem token ou token inválido. Código `NAO_AUTENTICADO`.",
    "403": "Token válido, mas quem chamou não é administrador (papel `ADMIN`). Código `SEM_PERMISSAO`.",
    "404": "Não encontrado.",
    "409": "O estado atual impede o pedido (regra de negócio).",
    "422": "Dados inválidos (`ENTRADA_INVALIDA`, com a lista de campos em `detalhes`) ou recusados.",
    "426": "ERP desatualizado (`ERP_DESATUALIZADO`).",
    "429": "Muitos pedidos. Código `NOTABIG_LIMITE_DE_PEDIDOS` (NotaBig) ou `LIMITE_EXCEDIDO` (plataforma).",
    "503": "NotaBig indisponível, sem configuração, sem permissão ou com resposta inesperada (códigos `NOTABIG_*`).",
}


def resposta_de_erro(status, texto=None):
    """Monta a resposta de erro apontando para o schema Erro."""
    return {
        "description": texto or DESCRICAO_STATUS[status],
        "headers": {"X-Request-Id": {"$ref": "#/components/headers/XRequestId"}},
        "content": {"application/json": {"schema": {"$ref": "#/components/schemas/Erro"}}},
    }


# ---------------------------------------------------------------------------
# 4. Resumo, descrição e erros extras por operação (chave = operationId)
#    "erros": status -> códigos que a rota pode devolver (os do código-fonte).
# ---------------------------------------------------------------------------
NOTABIG_503 = "`NOTABIG_NAO_CONFIGURADA`, `NOTABIG_CONFIGURACAO_INVALIDA`, `NOTABIG_SEM_RESPOSTA`, `NOTABIG_SEM_PERMISSAO`, `NOTABIG_CREDENCIAL_RECUSADA`, `NOTABIG_RESPOSTA_INESPERADA`"

OPS = {
    # ---- saúde
    "SaudeController_verificar": {"resumo": "Verifica se o sistema novo está de pé", "publica": True},
    "SaudeVersaoController_verificarVersao": {
        "resumo": "Testa o cabeçalho de versão do ERP", "publica": True,
        "desc": "Rota de teste: envie `X-Versao-Teste` (ex.: `2.14.0`). Sem ele: 400 `VERSAO_AUSENTE`; formato errado: 400 `VERSAO_INVALIDA`.",
    },
    # ---- backup do ERP
    "ErpBackupsController_status": {
        "resumo": "Estado do backup da licença", "erp": True,
        "desc": "Mostra ao ERP o estado do backup da licença (token da licença).",
    },
    "ErpBackupsController_pedirEnvio": {
        "resumo": "Pedir autorização para enviar um backup", "erp": True,
        "desc": "Devolve `acao`: `ENVIAR` (201, com a URL de upload), ou `PULAR`/`AGUARDANDO` (200, nada foi criado).",
    },
    "ErpBackupsController_confirmar": {
        "resumo": "Confirmar que o envio terminou (ou falhou)", "erp": True,
        "desc": "Depois de enviar o arquivo à URL recebida, o ERP avisa com `ok: true`; em falha, `ok: false` e `erro`.",
    },
    "ErpBackupsController_restaurar": {
        "resumo": "Pedir links para restaurar um ciclo", "erp": True,
        "desc": "Só gera links de download; nada é criado (por isso 200).",
    },
    # ---- backup do painel
    "BackupsController_painel": {"resumo": "Painel de backups de todas as licenças", "painel": True},
    "BackupsController_eventos": {"resumo": "Eventos de backup de uma licença", "painel": True},
    "BackupsController_baixar": {
        "resumo": "Gerar link de download para o suporte", "painel": True,
        "desc": "Gera o link de download de um backup da licença (opcionalmente `ciclo` e `sequencia`) para o suporte.",
    },
    # ---- fiscal
    "EuController_eu": {
        "resumo": "Quem é o token da NotaBig (permissões e vencimento)", "painel": True,
        "desc": "Devolve **todas** as permissões do token da NotaBig. Use antes de testar cancelar, corrigir ou inutilizar.",
        "erros": {"503": NOTABIG_503, "429": "`NOTABIG_LIMITE_DE_PEDIDOS`"},
    },
    "CertificadosController_enviar": {
        "resumo": "Enviar o certificado A1 de um emitente", "painel": True,
        "desc": "Envia o `.pfx` (em base64, campo `certificado`) e a senha para o cofre da NotaBig. Precisa da permissão `certificados:gerir` no token da NotaBig.",
        "erros": {"422": "`ENTRADA_INVALIDA`, `CERTIFICADO_RECUSADO`", "503": NOTABIG_503, "429": "`NOTABIG_LIMITE_DE_PEDIDOS`"},
    },
    "CertificadosController_consultar": {
        "resumo": "Consultar o certificado ativo de um CNPJ", "painel": True,
        "erros": {"404": "`CERTIFICADO_NAO_ENCONTRADO`", "422": "`ENTRADA_INVALIDA`", "503": NOTABIG_503, "429": "`NOTABIG_LIMITE_DE_PEDIDOS`"},
    },
    "NfeController_conferir": {
        "resumo": "Conferir uma nota antes de emitir (não grava nada)", "painel": True,
        "desc": "Valida o corpo e confere totais e regras na NotaBig. **Não** cria registro e **não** consome número. Aqui `numero` é obrigatório.",
        "erros": {"422": "`ENTRADA_INVALIDA`, `NOTA_RECUSADA_NA_CONFERENCIA`, `NOTA_RECUSADA_NAS_REGRAS`, `NOTA_RECUSADA_NA_CONTA`", "503": NOTABIG_503, "429": "`NOTABIG_LIMITE_DE_PEDIDOS`"},
    },
    "NfeController_emitir": {
        "resumo": "Emitir uma NF-e (homologação)", "painel": True,
        "desc": "Cria a nota e envia à NotaBig. **201** = registro criado agora; **200** = a `ref` já existia (repetição). "
                "Se `numero` for omitido, a plataforma aloca o próximo da série (a série precisa ter sido semeada em `PUT /v2/fiscal/numeracao/{cnpj}`). "
                "A situação pode vir `PROCESSANDO`: consulte depois em `GET /v2/fiscal/nfe/{ref}`.",
        "erros": {
            "409": "`REF_JA_USADA_COM_OUTRO_NUMERO`, `REF_EM_PROCESSAMENTO`, `NUMERO_JA_USADO` (Sefaz 539), `NUMERO_INUTILIZADO` (Sefaz 206), `NUMERACAO_ESGOTADA`, `NUMERACAO_NAO_INICIADA`, `AMBIENTE_NAO_LIBERADO`, `MODELO_NAO_LIBERADO`, `EMITENTE_SEM_CERTIFICADO`",
            "422": "`ENTRADA_INVALIDA`, `NOTA_RECUSADA_NAS_REGRAS`, `NOTA_RECUSADA_NA_CONFERENCIA`, `NOTA_RECUSADA_NA_CONTA`",
            "503": NOTABIG_503, "429": "`NOTABIG_LIMITE_DE_PEDIDOS`",
        },
    },
    "NfeController_consultar": {
        "resumo": "Consultar uma nota pela ref", "painel": True,
        "desc": "Atualiza a situação na NotaBig e no registro. Repita até `AUTORIZADA` quando estiver `PROCESSANDO`. `jaExistia` é sempre `null` aqui.",
        "erros": {"404": "`NOTA_NAO_ENCONTRADA`", "422": "`ENTRADA_INVALIDA`", "503": NOTABIG_503, "429": "`NOTABIG_LIMITE_DE_PEDIDOS`"},
    },
    "ArquivosController_xmlDaNota": {"resumo": "XML da nota autorizada (procNFe)", "painel": True},
    "ArquivosController_danfe": {"resumo": "DANFE da nota (PDF)", "painel": True, "desc": "Em homologação o PDF sai com a marca \"sem valor fiscal\"."},
    "ArquivosController_xmlDoCancelamento": {"resumo": "XML do evento de cancelamento", "painel": True},
    "ArquivosController_xmlDaCarta": {"resumo": "XML de uma carta de correção", "painel": True},
    "ArquivosController_pdfDaCarta": {"resumo": "PDF de uma carta de correção", "painel": True},
    "EventosController_cancelar": {
        "resumo": "Cancelar uma nota autorizada", "painel": True,
        "desc": "**Irreversível.** Repetir o pedido devolve **200** com `jaEstavaCancelada: true`, sem ir de novo à Sefaz. "
                "O prazo é o da Sefaz. Precisa da permissão `nfe:cancelar` no token da NotaBig.",
    },
    "EventosController_corrigir": {
        "resumo": "Emitir carta de correção (só NF-e 55)", "painel": True,
        "desc": "Até 20 cartas por nota. A nota continua `AUTORIZADA`. Precisa da permissão `nfe:corrigir` no token da NotaBig.",
    },
    "InutilizacaoController_inutilizar": {
        "resumo": "Inutilizar uma faixa de números", "painel": True,
        "desc": "**Irreversível** para a faixa. **201** = inutilização criada agora; **200** = a mesma já existia (`jaEstavaInutilizada: true`). "
                "Faixa com nota emitida é recusada **antes** de ir à Sefaz (`FAIXA_COM_NOTA_EMITIDA`). Máximo de 1000 números por faixa. "
                "Precisa da permissão `nfe:inutilizar` no token da NotaBig.",
    },
    "NumeracaoController_consultar": {
        "resumo": "Consultar o contador de numeração de uma série", "painel": True,
        "desc": "Mostra o próximo número e os números \"furados\" (sem registro, recusados ou rejeitados) que podem ser inutilizados.",
    },
    "NumeracaoController_semear": {
        "resumo": "Definir de onde a série começa (semente do contador)", "painel": True,
        "desc": "**201** cria o contador, **200** atualiza. O número **nunca pode voltar atrás** (`NUMERACAO_NAO_VOLTA`).",
    },
}

# ---------------------------------------------------------------------------
# 5. Exemplos de corpo (todos com dados FICTÍCIOS)
# ---------------------------------------------------------------------------
CNPJ = "11222333000181"
JUST = "Cancelamento de teste em homologacao"
EXEMPLOS = {
    "EnvioDeCertificadoDto": {"cnpj": CNPJ, "certificado": "<conteudo do .pfx em base64>", "senha": "<senha do .pfx>"},
    "PedidoDeCancelamentoDto": {"cnpj": CNPJ, "justificativa": JUST},
    "PedidoDeCartaDto": {"cnpj": CNPJ, "correcao": "Correcao do complemento do endereco do destinatario"},
    "PedidoDeInutilizacaoDto": {"cnpj": CNPJ, "uf": "CE", "ambiente": 2, "modelo": 55, "serie": 70, "numeroInicial": 1, "numeroFinal": 3, "justificativa": "Numeros pulados por falha no sistema"},
    "SementeDaNumeracaoDto": {"ambiente": 2, "modelo": 55, "serie": 80, "proximoNumero": 100},
}
for nome, exemplo in EXEMPLOS.items():
    if nome in sch:
        sch[nome]["example"] = exemplo

# ---------------------------------------------------------------------------
# 6. Aplica tudo, operação por operação
# ---------------------------------------------------------------------------
for caminho, metodos in doc["paths"].items():
    for metodo, op in metodos.items():
        info = OPS.get(op["operationId"], {})
        if info.get("resumo"):
            op["summary"] = info["resumo"]
        if info.get("desc"):
            op["description"] = info["desc"]

        # segurança
        if info.get("publica") or caminho.startswith("/v2/saude"):
            op["security"] = []
        elif info.get("erp") or caminho.startswith("/v2/erp/"):
            op["security"] = [{"tokenDaLicenca": []}]
            op.setdefault("parameters", []).insert(0, {"$ref": "#/components/parameters/XErpVersao"})
        else:
            op["security"] = [{"tokenDoPainel": []}]

        # respostas: acrescenta os erros comuns que faltam e liga todos ao schema Erro
        resp = op["responses"]
        privada = bool(op["security"])
        if privada:
            resp.setdefault("401", {"description": ""})
        if privada and "tokenDoPainel" in op["security"][0]:
            resp.setdefault("403", {"description": ""})
        if privada and "tokenDaLicenca" in op["security"][0]:
            resp.setdefault("426", {"description": ""})
            resp.setdefault("400", {"description": ""})
        if op.get("requestBody") or any(p.get("in") in ("query", "path") for p in op.get("parameters", []) if "in" in p):
            resp.setdefault("422", {"description": ""})
        for status, codigos in info.get("erros", {}).items():
            resp.setdefault(status, {"description": ""})
            base = DESCRICAO_STATUS.get(status, "")
            resp[status]["description"] = f"{base} Códigos: {codigos}."

        for status in list(resp.keys()):
            if status.startswith("2"):
                resp[status].setdefault("headers", {})["X-Request-Id"] = {"$ref": "#/components/headers/XRequestId"}
                if not resp[status].get("description"):
                    resp[status]["description"] = {"200": "OK", "201": "Criado"}.get(status, "OK")
                continue
            # Erro: usa a descrição existente, ou a padrão
            antigo = resp[status].get("description") or DESCRICAO_STATUS.get(status, "Erro.")
            resp[status] = resposta_de_erro(status, antigo)

        # a resposta 200 com os dois códigos 200/201 no mesmo caminho precisa de descrições distintas
        if "201" in resp and "200" in resp and resp["200"]["description"] == "OK":
            resp["200"]["description"] = "OK (já existia ou nada foi criado)"
            resp["201"]["description"] = "Criado agora"

# O XML e o PDF de cada rota de arquivo: o gerador já pôs application/xml; garante o PDF e a descrição.
for caminho, metodos in doc["paths"].items():
    if caminho.endswith("/danfe") or caminho.endswith("/pdf"):
        ok = metodos["get"]["responses"]["200"]
        ok["description"] = ok.get("description") or "PDF, sem envelope `{ data }`."
        ok["content"] = {"application/pdf": {"schema": {"type": "string", "format": "binary"}}}
    elif caminho.endswith("/xml"):
        ok = metodos["get"]["responses"]["200"]
        ok["description"] = ok.get("description") or "XML, sem envelope `{ data }`."
        ok["content"] = {"application/xml": {"schema": {"type": "string"}}}

# ---------------------------------------------------------------------------
# 7. Grava em YAML (ordem das chaves preservada)
# ---------------------------------------------------------------------------
with open(saida, "w", encoding="utf-8") as f:
    f.write("# Gerado a partir de apps/api/openapi.json (fonte da verdade: os schemas Zod do código).\n")
    f.write("# NÃO edite à mão: rode o script de enriquecimento (docs/fiscal-v2/openapi/README.md).\n")
    yaml.safe_dump(doc, f, allow_unicode=True, sort_keys=False, width=120)
print("gravado:", saida)
