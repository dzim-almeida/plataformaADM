# Fiscal — Histórico de alterações

> Acumulado, mais recente no topo. Uma entrada por spec concluída (ou por mudança de comportamento na trilha leve). Skill `doc` §7.2.

## 2026-12-12 — FIS-02 Certificado A1 (enviar e conferir)

**Módulos afetados:** fiscal
**Onde:** apps/api

### Adicionado
- `POST /v2/fiscal/certificados` (201) e `GET /v2/fiscal/certificados/{cnpj}` (200), só admin: enviam o `.pfx` ao cofre da NotaBig e conferem o certificado ativo. Resposta em `camelCase` (`validoAte`, `venceEmDias`...) com `aviso` de vencimento; o arquivo e a senha nunca voltam.
- Validação antes de chamar a NotaBig: CNPJ de 14 dígitos em texto, base64 válido, arquivo de até 51.200 bytes, senha de 1 a 256 caracteres.
- Erros próprios: 422 `CERTIFICADO_RECUSADO` (texto da NotaBig e os `errors` dela em `detalhes`) e 404 `CERTIFICADO_NAO_ENCONTRADO`. Tempo esgotado no envio manda consultar antes de reenviar.
- Classe `Segredo` (o certificado e a senha nunca aparecem em `console.log`, `JSON.stringify` nem em texto); porta `CofreDeCertificados`, adaptador `CofreNotabig` e versão em memória.

### Alterado
- Cliente HTTP da NotaBig: campo opcional `extrasDaResposta` para a linha de log levar `validoAte` no sucesso e `possivelChaveDeTeste` num 404.

### Decisões
- Revisão 2 da spec. Critério 10 (teste real) depende de N3 e N10.

## 2026-12-12 — FIS-03 Conferência da nota (`POST /v2/fiscal/nfe/conferir`)

**Módulos afetados:** fiscal
**Onde:** apps/api

### Adicionado
- `POST /v2/fiscal/nfe/conferir` (só admin, 200): a NotaBig confere a NF-e **sem emitir** (não grava, não reserva número, não vai à Sefaz). Resposta em `camelCase`, inclusive as chaves de `itens` e `totais`.
- Formato do pedido de nota (entrada no formato da NotaBig), com todos os problemas na mesma resposta 422 `ENTRADA_INVALIDA`: CNPJ, IE, CEP e número do endereço como **texto**, `ambiente` 1/2, `modelo` 55/65, `numero`/`serie` inteiros, presença dos campos obrigatórios, destinatário obrigatório na NF-e. Campos extras passam sem alteração.
- Travas antes de chamar a NotaBig: 409 `MODELO_NAO_LIBERADO` (NFC-e ainda não) e 409 `AMBIENTE_NAO_LIBERADO` (fora de `FISCAL_AMBIENTES_LIBERADOS`).
- Recusa da NotaBig em três códigos (422): `NOTA_RECUSADA_NA_CONTA`, `NOTA_RECUSADA_NAS_REGRAS` e `NOTA_RECUSADA_NA_CONFERENCIA`, com a lista de campos em `detalhes`.
- Porta `EmissorFiscal` (`conferir`), adaptador `EmissorNotabig` e versão em memória.

### Decisões
- Revisão 2 da spec: mensagens não fixadas pela §6.5, schema como função para a FIS-04, sem linha extra de `error` no log da conferência. Premissas DV-14, 20, 32 e 34 seguem abertas até o teste real.

## 2026-12-12 — FIS-01 Base do módulo fiscal (NotaBig) e base Prisma do `apps/api`

**Módulos afetados:** fiscal (nasce aqui), plataforma (config, banco), backup (divide a base Prisma)
**Onde:** apps/api, `.github/workflows/api.yml`, `infra/deploy.sh`, `CLAUDE.md`

### Adicionado
- Módulo `apps/api/src/modulos/fiscal/` com `GET /v2/fiscal/eu` (só admin): de quem é o token da NotaBig, **todas** as permissões, `tokenVenceEm` e `aviso` (texto quando faltam 30 dias ou menos; senão `null`). Resposta em `camelCase`, schema fechado.
- Configuração `NOTABIG_URL_BASE`, `NOTABIG_TOKEN`, `NOTABIG_CHAVE_TESTE`, `NOTABIG_TIMEOUT_MS` (30000), `FISCAL_AMBIENTES_LIBERADOS` (`2`), `FISCAL_AVISO_VENCIMENTO_DIAS` (30) e `FISCAL_ANEXAR_REGISTRO` (`false`). Sem URL e token, as rotas respondem 503 `NOTABIG_NAO_CONFIGURADA`; só um dos dois derruba o boot.
- Cliente HTTP da NotaBig (`fetch` do Node): cabeçalhos, `X-Request-Id` em UUID (o `$request_id` do nginx ganha os hífens), tempo máximo, 429 com `Retry-After`, **sem retentativa**, uma linha de log por chamada (sem token, chave, corpo nem CNPJ inteiro).
- Tradução comum dos erros: `NOTABIG_CREDENCIAL_RECUSADA`, `NOTABIG_SEM_PERMISSAO`, `NOTABIG_CONFIGURACAO_INVALIDA`, `NOTABIG_LIMITE_DE_PEDIDOS`, `NOTABIG_SEM_RESPOSTA` e `NOTABIG_RESPOSTA_INESPERADA`, todos com `detalhes: null`.
- Base Prisma do `apps/api`: `prisma`, `@prisma/client` e `@prisma/adapter-pg` 7.8.0; `prisma.config.ts` (só `DATABASE_URL`; tabela de migrações no schema `api_migracoes`); `schema.prisma` com o schema `fiscal` e sem model; `ClienteDoPrisma` (pool próprio de 5 conexões); scripts `prisma:gerar` e `prisma:migrar`; passo no CI; `prisma:migrar` no `deploy.sh`; migrações do `apps/api` no banco descartável dos testes; regra de fronteira `prisma-so-na-infra`.

### Decisões
- Ajustes da implementação (nenhum muda o escopo) na Revisão 3 da spec: `importFileExtension = "js"` no gerador, `requisicaoId` no `Contexto`, regra `prisma-so-na-infra` só para código de produção, client gerado fora da varredura de ciclos.
- DV-35: o guard de admin do `/v2` não confere papel; o 403 "não admin" do critério 14 ficou não verificado e é decisão do usuário (a plataforma não foi alterada).
