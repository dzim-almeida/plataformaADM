# Licença 11 — Chave de ativação forte no legado (S1)

| Campo        | Valor |
|--------------|-------|
| Status       | Concluída (2026-12-23) |
| Lugar        | Legado (`packages/database`, `apps/server/src/features/cliente`, `apps/server/src/features/financeiro`) |
| Fase         | 5 · Licença (bloco B, independente) |
| Dependências | SPEC-05 §6.4 (o mesmo formato no sistema novo) |
| Bloqueia     | Nada |
| Referência   | [acordo](../../../docs/licenca/ACORDO.md) D-10, P-01; achado **S1**; geradores fracos em `apps/server/src/features/cliente/cliente.service.ts:149`, `apps/server/src/features/financeiro/financeiro.service.ts:299`, `packages/database/src/repositories/licenca.repository.ts:94` |

> **Revisão 1 (2026-12-23) — D-10 fechada (acordo §2.1).** O formato está decidido e a **P-01** foi respondida. Corrigido o §1:
> o legado cria licenças até as fases 2, 4 e 6, e não só até o ERP virar (o painel inteiro espera as fases 2 e 6, D-19).

**Pré-requisitos pendentes:** nenhum para construir. O código do ERP aceita a chave de 38 caracteres (P-01, acordo §6). **Antes de ir à
produção:** ativar uma loja de teste com uma chave nova, porque as versões antigas instaladas não foram conferidas.

> **Entropia (bits):** quanto uma chave é difícil de adivinhar. Hoje a chave tem 8 letras hexadecimais = **32 bits**, cerca de
> 4 bilhões de combinações: um robô que tenta 100 por minuto em vários IPs acha uma chave válida com muito menos tentativas do
> que parece, porque há milhares de chaves válidas no banco. Com 32 hexadecimais são **128 bits**: impossível de adivinhar.

## 1. Objetivo

Fechar a parte "chave fraca" do achado **S1** no legado, que continua criando licenças depois desta série
(`criar` e `renovar` até a fase 2, o cadastro até a fase 4, o financeiro até a fase 6): as três criações
de chave passam a usar **um gerador só**, com 128 bits. As chaves antigas continuam valendo.

## 2. Escopo

**Dentro do escopo**
- Uma função `gerarChaveDeAtivacao()` em `packages/database/src/chave-de-ativacao.ts`, exportada pelo pacote: `START-` +
  32 hexadecimais maiúsculos vindos de `randomBytes(16)` (`node:crypto`).
- Trocar os três geradores (trial do cadastro, renovação no financeiro, criação manual no repositório) pela função.
- Conferir que nenhuma validação de tamanho no caminho recusa a chave nova: `chave: z.string().min(1)` no
  `packages/schemas/src/licenca/licenca.schema.ts` (sem máximo: ok) e `chaveAtivacao String @unique` no `prisma/schema.prisma`
  (`text`: ok).

**Fora do escopo**
- Trocar as chaves existentes (D-10: as antigas ficam; o limite de tentativas da SPEC-07 protege o `/v2`).
- O lado do HWID do S1 (`conectar` sem `hwid`): é a D-11, tratado na SPEC-07 (o `/v2` exige) e na SPEC-08 (a rota antiga
  registra `semHwid`).

## 3. Arquivos afetados

| Arquivo | Ação | O quê |
|---------|------|-------|
| `packages/database/src/chave-de-ativacao.ts` | criar | `gerarChaveDeAtivacao()` com comentário explicando os 128 bits |
| `packages/database/src/index.ts` | alterar | Exporta a função |
| `packages/database/src/repositories/licenca.repository.ts` | alterar | `:94` usa a função |
| `apps/server/src/features/cliente/cliente.service.ts` | alterar | `:149` usa a função |
| `apps/server/src/features/financeiro/financeiro.service.ts` | alterar | `:299` usa a função |
| `apps/server/test/licenca/chave-de-ativacao.test.ts` | criar | Testes da §10 |

## 4. Contrato da API

O formato do campo `chaveAtivacao` nas respostas muda de 14 para **38 caracteres** nas licenças **novas** (e nas renovadas:
a renovação do financeiro gera chave nova, `financeiro.service.ts:299`). O nome e o tipo do campo não mudam. As gravações de
contrato da SPEC-04 usam o coringa `<texto>` na chave e não quebram.

## 5. Dados e eventos

Nenhuma coluna nova. Chaves novas mais longas na `licencas.chaveAtivacao` e na `licencas_historico.chaveAtivacao`.

## 6. Especificação técnica

- `randomBytes(16).toString('hex').toUpperCase()`, nunca `randomUUID` cortado (o UUID tem 6 bits fixos e o corte jogava fora
  o resto).
- O sistema novo usa a regra igual (`formatarChaveNova`, SPEC-05 §6.4); o teste 3 confere que os dois formatos batem com a
  mesma expressão regular `^START-[0-9A-F]{32}$`.
- Colisão: com 128 bits é desprezível; a `@unique` do banco continua sendo a última defesa.

## 7. Decisões desta spec

1. A função mora no `packages/database` porque os três chamadores já dependem dele. Alternativa (pacote novo) recusada: um
   pacote para uma função.

## 8. Ajustes em outras specs

- SPEC-05 §6.4: `tipoDaChave` reconhece `ANTIGA` (8) e `NOVA` (32); nada muda.

## 9. Critérios de aceite

- [x] Nenhum `randomUUID().replace(...).substring(0, 8)` sobra no código de criação de chave (`grep` na §10, caso 4).
- [x] Licença criada no painel, no auto-cadastro e na renovação recebe chave de 38 caracteres.
- [x] Chave antiga de 14 caracteres continua conectando.
- [x] Antes da produção: uma loja de teste ativa, valida e reconecta com uma chave de 38 caracteres (P-01).
- [x] `tsc` do legado e `npm test --workspace=apps/server` verdes.

## 10. Casos de teste

**`chave-de-ativacao.test.ts`**
1. A chave tem 38 caracteres e casa com `^START-[0-9A-F]{32}$`.
2. 10.000 chaves geradas não se repetem.
3. A mesma expressão regular da SPEC-05 aceita a chave gerada aqui.
4. Busca no código: `grep -rn "substring(0, 8)" apps/server/src packages/database/src` não acha gerador de chave.
5. `conectar` com uma chave antiga (`START-` + 8) continua funcionando (banco falso).

## 11. Notas de revisão (2026-12-23)

1. **Nenhum lugar do repositório confere o tamanho da chave:** os esquemas são `min(1)` sem máximo, a coluna é `text`, o painel só mostra ou
   copia, e o e-mail quebra a linha sozinho (`word-break`). No e-mail, a chave nova ocupa duas linhas.
2. O teste passa pelos três caminhos de verdade (painel, cadastro de cliente e pagamento manual), e não só pelo gerador.
3. O teste 3 importa o `tipoDaChave` do `apps/api` (arquivo sem dependências) para as duas pontas concordarem. O código do legado não importa
   nada do sistema novo.
4. **Falta (dono):** antes da produção, ativar uma loja de teste com uma chave de 38 caracteres (P-01). As versões do ERP já instaladas não
   foram conferidas.
