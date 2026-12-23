# Licença 14 — Virada das rotas do painel para o sistema novo

| Campo        | Valor |
|--------------|-------|
| Status       | Backlog (**parada**: espera a SPEC-13, D-19) |
| Lugar        | Infra (`infra/nginx/rotas.conf`, `infra/nginx/upstreams.conf`, `infra/nginx/README.md`); execução na VPS **pelo dono** |
| Fase         | 5 · Licença (bloco C, fim) |
| Dependências | SPEC-13; SPEC-12 estável há 7 dias |
| Bloqueia     | SPEC-15, parte 2 |
| Referência   | [acordo](../../docs/licenca/ACORDO.md) D-19, D-21, F22; SPEC-13 §2; `infra/nginx/README.md`; exemplo: SPEC-12 |

> **Revisão 1 (2026-12-23) — decisões vigentes.** Mesmos cuidados da SPEC-12: Portão A atravessado (ADR-001), nginx real versionado (**P-04**) e
> código em produção por PR ao `aalan-big` (D-22). Aqui há um arquivo a mais que precisa bater com a VPS: o `upstreams.conf`.
>
> **Revisão 2 (2026-12-23) — D-19 respondida.** O painel vira de uma vez, depois das fases 2 e 6. Esta spec fica **parada** com a SPEC-13. Ao
> desbloquear, revisar a §2: com `criar` e `renovar` também no sistema novo, o `map` por método pode deixar de ser necessário.

**Pré-requisitos pendentes:** SPEC-12 virada e estável; Portão A; SPEC-13 desbloqueada (fases 2 e 6, D-19); **P-04** (o `rotas.conf` e o
`upstreams.conf` do repositório iguais aos da VPS); SPEC-13 em produção pelo projeto `aalan-big`.

> **`map` do nginx:** uma tabela que escolhe um valor a partir de outro. Aqui escolhe o destino (`legado` ou `api_nova`) a
> partir do **método** da requisição, porque `GET /licenca` (listar) vira e `POST /licenca` (criar, manda e-mail) fica.

## 1. Objetivo

Mandar para o `legado-erp` do sistema novo as rotas do painel que a SPEC-13 implementou, deixando no legado as que mandam
e-mail ou falam com o Stripe, e observar por uma semana.

## 2. Escopo

**Dentro do escopo**
- No `upstreams.conf` (bloco `http { }`): `map $request_method $licenca_raiz { POST legado; default api_nova; }`, com
  comentário. Entra apontando os dois lados para `legado` (`default legado;`) até a virada.
- No `rotas.conf`, bloco `licenca (fase 5) — painel`:
  - `location = /licenca` → `proxy_pass http://$licenca_raiz;` (GET vira, POST fica);
  - `location = /licenca/alertas`;
  - `location ~ ^/licenca/cliente/[^/]+$`;
  - `location ~ ^/licenca/[0-9a-f-]{36}$` (GET detalhe e DELETE apagar: os dois viram);
  - `location ~ ^/licenca/[0-9a-f-]{36}/(cortesia|resetar-usuarios|adicionar-extra|remover-extra|bloquear|suspender|revogar|reativar|trocar-dispositivo)$`;
  - `location ~ ^/modulo/licenca/[0-9a-f-]{36}$` (só a leitura; `/extra` fica).
- Roteiro "Licença: virar e voltar o painel (SPEC-14)" no `infra/nginx/README.md`.

**Fora do escopo:** `/licenca/:id/renovar`, `/licenca/:id/trocar-plano`, `/licenca/planos`, `/licenca/renovacao/*`,
`/licenca/auto-cadastro`, `/modulo/licenca/:id/extra*`, `/modulo` (SPEC-13 §2). Nenhuma delas casa com as expressões acima:
o caso de teste 2 confere.

## 3. Arquivos afetados

| Arquivo | Ação | O quê |
|---------|------|-------|
| `infra/nginx/upstreams.conf` | alterar | O `map` |
| `infra/nginx/rotas.conf` | alterar | O bloco da §2 |
| `infra/nginx/README.md` | alterar | Roteiro de virar e voltar |
| `.agent/docs/licenca/CHANGELOG.md` | alterar | Datas e observação |

## 4. Contrato da API

Nenhuma mudança para o painel (gravações P1–P14 da SPEC-13).

## 5. Dados e eventos

Nenhum. As ações passam a ser gravadas pelo sistema novo nas mesmas tabelas.

## 6. Especificação técnica

**Por que expressões e não prefixo:** `/licenca/` mistura rotas do ERP (SPEC-12), do painel, da renovação e do auto-cadastro.
Os ids de licença são UUID (`@default(uuid())`), então `[0-9a-f-]{36}` não casa com `planos`, `alertas`, `renovacao` etc.

**Prioridade no nginx:** os `location =` vencem tudo; as expressões (`~`) são testadas na ordem do arquivo e vencem o
`location /` do fim. Não há `location /licenca/` de prefixo com `^~` que as anule (conferir no teste 1).

**Antes de virar (dono):** `diff` dos dois arquivos com os da VPS, como no passo 0 da SPEC-12. Só o bloco novo e o `map` podem diferir.

**Virar (dono):** no `rotas.conf`, trocar `legado` por `api_nova` nas linhas do bloco; no `upstreams.conf`, trocar
`default legado;` por `default api_nova;`; `sudo nginx -t`; `sudo systemctl reload nginx`.
**Voltar:** desfazer as duas trocas, `nginx -t`, `reload`. Nenhuma chave de ambiente muda.

**Semana de observação:** 5xx por rota do painel; ações do admin por dia (comparar com o histórico gravado na semana anterior);
reclamação do time de suporte. **Critério de volta:** 5xx acima do legado ou ação do admin com resultado diferente.

## 7. Decisões desta spec

1. Separar por método só no `/licenca` raiz; o resto separa por caminho. Motivo: é o único caminho com dois donos.
2. Pode ser na mesma semana da observação da SPEC-12? **Não**: começa depois dos 7 dias da SPEC-12 (D-21, uma virada de cada vez).

## 8. Ajustes em outras specs

Nenhum.

## 9. Critérios de aceite

- [ ] Bloco e `map` no repositório apontando para `legado`; `nginx -t` passa num nginx local.
- [ ] Roteiro no `README.md`.
- [ ] Depois da virada (dono): 7 dias sem critério de volta, anotados no CHANGELOG.

## 10. Casos de teste (nginx local com os dois processos)

1. Com o bloco virado: `GET /licenca` → 3002; `POST /licenca` → 3001; `GET /licenca/<uuid>` e `DELETE /licenca/<uuid>` → 3002.
2. Continuam no 3001: `POST /licenca/<uuid>/renovar`, `PATCH /licenca/<uuid>/trocar-plano`, `GET /licenca/planos`,
   `POST /licenca/renovacao/planos`, `POST /licenca/auto-cadastro`, `POST /modulo/licenca/<uuid>/extra`, `GET /modulo`.
3. Rotas do ERP da SPEC-12 continuam no destino delas (as `location =` não são afetadas).
4. Volta: com as trocas desfeitas, todas as rotas do teste 1 vão para o 3001.
5. `/erp/fiscal/config` continua no 3002 antes, durante e depois (o fiscal em produção não é tocado).
