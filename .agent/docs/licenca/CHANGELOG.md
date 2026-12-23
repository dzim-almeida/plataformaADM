# Licença — Histórico de alterações

## 2026-12-23 — Decisões D1 a D5 da SPEC-03 (só documentação)

**Módulos afetados:** licenca (regra de autorização do ERP); fiscal e backup (códigos de erro, sem código alterado ainda)

### Decidido
- **D1:** código único `LICENCA_NAO_ENCONTRADA`, status 404, para fiscal e backup. Falta combinar com o time do ERP antes da produção.
- **D2:** mensagem única de recusa, escrita na licença.
- **D3:** mantém `MODULO_FISCAL_NAO_CONTRATADO`.
- **D4:** rotas antigas (`@RotaDoErpLegada`) ficam fora da checagem até a SPEC-15. **Exceção** a "todas as rotas do ERP com token".
- **D5:** o padrão recusa qualquer status diferente de `ATIVA`. Carência só nas rotas com `@PermiteCarencia()`.

### Decidido (D6 a D10)
- **D6:** máquina revogada é checada antes de licença inexistente, como no fiscal e no backup hoje.
- **D7:** o cache de fatos por 30 s atrasa bloqueio e reativação em até 30 s. Aceito.
- **D8:** desconectar fica fora da checagem, com `@SemVerificacaoDeLicenca()` e motivo registrado.
- **D9:** a regra "esta máquina é o servidor da loja" fica no backup. O guard da licença cuida só da máquina revogada. É o ponto que mais se afasta de "a licença é o único segurança"; fica registrado para revisão quando a regra de servidor for tratada.
- **D10:** o emitente é chamado explicitamente no caso de uso do fiscal, e não mais pelo guard.

### Confirmação
O dono aceitou expressamente as recomendações de D1 a D5 ("D1 a D5 aceito a recomendação"). Não há código alterado nesta entrada.

## 2026-12-23 — Decisões do dono e aceite da ADR-001 (só documentação)

**Módulos afetados:** licenca (decisões); fiscal e backup (consumidores, sem mudança de código nesta entrada)

### Decidido pelo dono
- **ADR-001 aceita:** construir a fase 5 antes da fase 4 (blocos A, B e C, com as viradas condicionadas aos portões).
- **Licença é a única autorização do ERP.** A plataforma continua com a verificação da assinatura do token, da versão
  do ERP e do JWT do admin (identidade, não licença). Os guards próprios do fiscal e do backup saem.
- **Verificação de licença modularizada**, acessada só pelo `index.ts` do módulo.
- **Checagem global:** todas as rotas que usam o token do ERP passam pela licença, sem carimbo por rota.

### Ainda em aberto (registrado em `docs/licenca/DIFERENCAS-PARA-O-ERP.md`)
- Código de erro quando a licença não existe no fiscal (404 hoje, 401 na proposta).
- Mensagens de licença suspensa e vencida no fiscal.
- Código do módulo NFE não contratado.
- Rotas antigas (`@RotaDoErpLegada`, 15 rotas): entram na checagem ou não.
- Atraso de até 30 s para um bloqueio valer (cache só das aprovações).
- Revisar D-08, D-12 e D-15 do acordo conforme as decisões acima.

### Arquivos trazidos da branch `docs/plano-licenca`
- `specs/licenca/` (16 specs e roteiro), `docs/licenca/ACORDO.md`, `docs/licenca/CHANGELOG.md` e
  `docs/licenca/adr/ADR-001`. O `SUMMARY.md` da `develop` ficou como está.

## 2026-12-23 — Plano da fase 5 em specs (só documentação)

**Módulos afetados:** licenca (plano); cita fiscal, backup, `legado-erp` e plataforma, sem mudar código deles
**Onde:** `.agent/specs/licenca/`, `.agent/docs/licenca/`

### Adicionado
- `specs/licenca/README.md` e `ROTEIRO-IMPLEMENTACAO.md`: mapa, dependências, pré-requisitos de outros módulos, ordem e virada.
- 16 specs (`SPEC-01` a `SPEC-16`), todas em Backlog. Onde cada achado é resolvido:
  - **S1** (chave fraca e conectar sem HWID): SPEC-05 §6.4 e SPEC-07 (sistema novo); SPEC-11 (legado, espera a P-01); SPEC-08 (log `semHwid` na rota antiga).
  - **S2** (token aceito depois de licença bloqueada ou revogada): SPEC-03 (guard do `/v2`, cache de 30 s).
  - **S3** (chave privada no log e opcional): SPEC-07 §6.2 (no sistema novo, obrigatória com as rotas ligadas e nunca escrita no log).
  - **S6** (sem limite de tentativas no conectar e no validar): SPEC-07 §6.4 (20 por minuto por IP no `/v2`).
  - **Vagas** (corrida e sessões mortas): já corrigido no legado pela LIC-09 do legado; copiado na SPEC-05 §6.3 e na SPEC-07 §6.1 (`FOR UPDATE`).
- `docs/licenca/ACORDO.md` (fatos F1–F22, decisões D-01–D-23, perguntas P-01–P-03) e `docs/licenca/adr/ADR-001-CONSTRUIR-ANTES-DA-FASE-4.md` (Proposta).

### Alterado
- `SUMMARY.md`: o fiscal já usa o `hwidRevogado` do embrião (commit `e1cfd36`); aponta para o plano.
- `specs/README.md`: linha do módulo `licenca`.

### Verificação
- Só documentação: nenhum arquivo em `apps/`, `infra/`, `.github/` ou `prisma/` mudou. Links e caminhos citados conferidos
  com `ls` e `grep` no dia.
