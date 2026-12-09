# Fiscal v2 · 02. Planejamento e MVP de NF-e

| Campo | Valor |
|-------|-------|
| Tipo | Proposta para decisão. Nenhum código foi alterado |
| Data | 2026-12-09 |
| Base | `feat/plataforma`, commit `b7aa5fa` |
| Insumos | Especificação NotaBig (REQ-01 a REQ-15, D1 a D5), Plano de Refatoração (25/11/2026), [`01-rotas-por-documento.md`](./01-rotas-por-documento.md) |
| Status | **Aguardando decisões da seção 5** |

---

## 0. Resumo

1. **Os três documentos são parecidos no ciclo de vida da nota e diferentes no conteúdo.** A recomendação é um **núcleo compartilhado** (idempotência, cota, consulta, cancelamento, registro) com **tradução separada por tipo** (payload, carta, CSC, município). Não recomendo um serviço único para os três.
2. **A arquitetura cabe no plano**: um módulo `fiscal` no monólito modular, com as camadas `dominio/aplicacao/portas/infra/http`, mais um adaptador `legado-erp` para as rotas de NF-e e as compartilhadas.
3. **O MVP de NF-e tem 8 etapas (M0 a M7).** O primeiro gargalo não é código: são as respostas da NotaBig (D1 a D4) e a decisão sobre a ordem. O código começa só depois de M0 e M1.
4. **Três pontos não estão no plano atual e pedem decisão formal (ADR):** troca de provedor (Focus → NotaBig), a fase do fiscal (o plano diz "por último", o harness diz fase 3) e o formato de erro (o plano e a NotaBig divergem).
5. **Risco novo que o plano não previa:** o rollback no nginx não desfaz a troca de provedor. Uma nota emitida na NotaBig não pode ser consultada pelo legado, que só conhece a Focus. Seção 2.4.

---

## 1. Módulos compartilhados × específicos (passo 2)

### 1.1 Matriz

| Componente | NF-e | NFC-e | NFS-e | Veredito |
|------------|:----:|:-----:|:-----:|----------|
| Configuração da empresa (`EmpresaFiscalConfig`, ambiente, CNPJ) | ✔ | ✔ | ✔ | **Compartilhar** |
| Cadastro da empresa no provedor (criar, consultar, atualizar) | ✔ | ✔ | ✔ | **Compartilhar** (porta `CadastroDeEmpresa`) |
| Certificado A1 | ✔ | ✔ | ✔ | **Compartilhar** |
| CSC | — | ✔ | — | Só NFC-e |
| Rota da NFS-e (nacional ou municipal) | — | — | ✔ | Só NFS-e |
| Município e exigências | — | — | ✔ | Só NFS-e |
| Tradução do payload | ✔ | ✔ | ✔ (outro formato) | **Separar** (um mapper por tipo) |
| Idempotência por `ref` | ✔ | ✔ | ✔ | **Compartilhar** |
| Idempotência por `X-Idempotency-Key` | ✔ | ✔ | ✔ | **Compartilhar** |
| Duplicidade (hash da venda) | ✔ | ✔ | ✔ | **Compartilhar** |
| Cota e franquia (`ConsumoFiscal` por `tipoDocumento`) | ✔ | ✔ | ✔ | **Compartilhar a lógica**, contador separado por tipo |
| Consulta e `ResultadoNota` | ✔ | ✔ | ✔ | **Compartilhar** |
| Cancelamento (justificativa de 15 caracteres) | ✔ | ✔ | ✔ | **Compartilhar o fluxo**; verbo e rota por tipo |
| Carta de correção | ✔ | — | — | Só NF-e |
| Inutilização | ✔ | ✔ | — | NF-e e NFC-e (mesma forma, rota por tipo) |
| Registro de evento (`EmissaoLog`) | ✔ | ✔ | ✔ | **Compartilhar** |
| Habilitação por tipo (REQ-14) | ✔ | ✔ | ✔ | **Compartilhar**, com resultado por tipo |
| Links de XML e PDF | ✔ | ✔ | ✔ (PDF) | **Compartilhar** |

**Resultado:** 11 componentes compartilhados, 4 específicos e 1 separado por tipo (tradução).

### 1.2 Por que não unificar tudo

- **Os payloads são de natureza diferente.** A NF-e tem `items`, impostos e pagamentos. A NFS-e tem um serviço, um código de tributação e um município. Um serviço genérico acabaria com `if (tipo === ...)` espalhado, e é exatamente o erro que o código atual evita com o mapa `RECURSO_FOCUS`.
- **As regras de cancelamento e de prazo são fiscais, não técnicas.** Mantê-las separadas evita que uma mudança da NFS-e municipal afete a NF-e.
- **Mas o núcleo não pode ser duplicado.** Três cópias de idempotência e de cota produzem exatamente o risco R6 do plano (nota perdida ou duplicada). Por isso o compartilhamento do núcleo é obrigatório.

### 1.3 Por que não três módulos separados

O plano diz "um dono por dado". Com três módulos, `consumo_fiscal` e `emissao_log` teriam três donos, ou um dono com três sub-módulos brigando pela mesma tabela. O correto é **um módulo `fiscal`** com um núcleo e subpastas por documento.

---

## 2. Arquitetura (passo 3)

### 2.1 Opções avaliadas

| Opção | Descrição | Cabe no plano? | Risco R6 | Veredito |
|-------|-----------|----------------|----------|----------|
| **A. Núcleo + tradução por tipo** | Um módulo `fiscal` com núcleo compartilhado, portas, e um mapper por tipo | Sim (monólito modular, um dono por tabela) | Baixo | **Recomendada** |
| B. Três módulos independentes | `fiscal-nfe`, `fiscal-nfce`, `fiscal-nfse` | Não: três donos de `consumo_fiscal` | Alto (idempotência duplicada) | Rejeitada |
| C. Serviço genérico com `switch` | Um `EmissorFiscal` com `if` por tipo | Parcial | Médio (bug de tipo errado, como o `'nfce'` escrito à mão que o `RECURSO_FOCUS` evita) | Rejeitada |
| D. Microsserviço separado | Processo próprio para o fiscal | Não: o plano pede monólito; a VPS tem risco R8 | Baixo | Adiada |
| E. Fila com pg-boss (complemento) | Emissão grava `processando`; um job consulta as pendentes | Sim (plano §3, pg-boss) | Baixo, se houver consulta de pendentes | **Usar junto com A** |

**Recomendação:** A + E. A NotaBig é **assíncrona** (REQ-01: a resposta inicial é `processando_autorizacao`), e a fila com consulta de pendentes é o que cobre a "nota em processando sem desfecho" (indicador do plano §10).

### 2.2 Estrutura proposta

```
apps/api/src/modulos/fiscal/
├── index.ts                    API pública (só o que outros módulos importam)
├── dominio/                    regras puras, sem NestJS, Prisma nem HTTP
│   ├── tipo-documento.ts       NFE | NFCE | NFSE_NACIONAL | NFSE_MUNICIPAL (um só mapa)
│   ├── nota.ts                 estados e transições (ver 2.3)
│   ├── referencia.ts           até 60 caracteres, única por tipo
│   ├── cota.ts                 competência em America/Sao_Paulo, teto e cota extra
│   └── erros.ts                códigos próprios (prazo vencido, empresa não habilitada, certificado vencido)
├── aplicacao/                  um arquivo por ação
│   ├── portas/                 interfaces que a infraestrutura implementa (ver 2.4)
│   ├── emitir-nota.ts          NÚCLEO: usado por NF-e, NFC-e e NFS-e
│   ├── consultar-nota.ts       NÚCLEO
│   ├── cancelar-nota.ts        NÚCLEO
│   ├── consumo-mensal.ts       NÚCLEO
│   ├── ativar-emissao.ts       CONFIGURAÇÃO
│   ├── nfe/
│   │   ├── inutilizar-faixa.ts
│   │   └── carta-de-correcao.ts
│   └── tarefas/
│       └── conferir-pendentes.ts   consulta as notas em "processando"
├── infra/
│   ├── notabig/                cliente HTTP + mappers por tipo (única pasta que conhece a NotaBig)
│   ├── prisma/                 repositórios do schema `fiscal`
│   ├── legado/                 leitura da licença enquanto o módulo `licenca` não existe (ver 2.5)
│   └── agendador/              pg-boss
├── http/                       rotas /v2/fiscal/* (para o painel e para o ERP novo)
└── testes/
```

Adaptador de compatibilidade, fora do módulo, como no backup:

```
apps/api/src/modulos/legado-erp/fiscal/
└── fiscal-legado.controller.ts  mantém /erp/fiscal/nfe/* com o formato que o ERP lê hoje
```

### 2.3 Estados da nota (domínio)

Os nomes são os da especificação. A tabela mostra o que o **ERP recebe** em `status` (normalizado) e em `status_focus` (cru).

| Estado NotaBig (cru) | `status` que o ERP recebe | Terminal? | Transição permitida |
|----------------------|---------------------------|-----------|---------------------|
| `processando_autorizacao` | `processando` | Não | → `autorizado`, `erro_autorizacao`, `denegado` |
| `autorizado` | `autorizado` | Não | → `cancelado` |
| `erro_autorizacao` | `erro` | Sim, para a tentativa | Nova `ref` para reenviar |
| `denegado` | `erro` | Sim | Nenhuma (a SEFAZ registrou a recusa) |
| `cancelado` | `cancelado` | Sim | Nenhuma |

**Atenção:** o `denegado` não está na especificação. O código já o trata (comentário em `fiscal-comum.ts`), e sem ele o ERP não separa "reenviar" de "não reenviar". Ver divergência D5.

### 2.4 Provedor por empresa e por tipo

Esta é a decisão de arquitetura mais importante do MVP.

- **Problema 1 (mistura de provedores):** uma loja pode ter NF-e na NotaBig e NFC-e e NFS-e na Focus. O cadastro da empresa, o certificado e o CSC existiriam nos dois provedores. Ver §5, decisão 3.
- **Problema 2 (consulta de nota antiga):** uma nota emitida na Focus precisa ser consultada na Focus, mesmo depois da troca. Uma nota emitida na NotaBig precisa ser consultada na NotaBig.
- **Problema 3 (rollback):** se o nginx voltar a rota `/erp/fiscal/nfe/*` para o legado, o legado **não sabe falar com a NotaBig**. As notas da NotaBig ficariam sem consulta nem cancelamento até a rota voltar.

**Proposta:**

1. O provedor fica **na ficha, por tipo**: `provedorNfe`, `provedorNfce`, `provedorNfse` (novos campos em `EmpresaFiscalConfig`, schema `fiscal`). Padrão: `focus`.
2. **Cada nota guarda o provedor que a emitiu** (campo `provedor` em `EmissaoLog` ou no registro da nota). Consulta, cancelamento e carta usam o provedor gravado na nota, e não o da ficha.
3. **Rollback:** a rota `/erp/fiscal/nfe/consultar` e `/cancelar` ficam no `apps/api` **mesmo depois de um rollback de emissão**, ou o legado ganha um cliente NotaBig só de leitura. A segunda opção fere a regra "legado congelado", e por isso precisa de decisão formal (ADR).

### 2.5 Dependências entre módulos

| Precisa de | Módulo dono | Situação | Solução provisória |
|------------|-------------|----------|--------------------|
| Direitos da licença (`obterDireitos`: status, módulos, cotas) | `licenca` (fase 5) | Não existe no `apps/api` | Porta `DireitosDaLicenca` com adaptador que lê a tabela `licenca` do schema `public`, pela regra da §5 do plano ("ler tabelas antigas por adaptador") |
| Direitos do usuário do painel | `identidade` (fase 4) | Não existe | Guard já existente em `plataforma/seguranca` |
| Cobrança do excedente | `cobranca` (fase 6) | Não existe | Evento `ExcedenteFechado`, que a cobrança ouvirá depois. Hoje o fiscal ainda cobra direto (achado do plano) |

**Ponto a observar:** o plano diz que o fiscal **não pode ler a tabela de licença direto** (achado nº 1: 8 lugares). O adaptador provisório é exatamente a forma de cumprir isso sem esperar a fase 5. Ele precisa ficar em **um** arquivo (`infra/legado/`), para ser trocado depois sem mexer no domínio.

---

## 3. MVP de NF-e (passo 4)

### 3.1 Escopo

**Dentro:**

| REQ | Descrição | Rotas do ERP | Obs. |
|-----|-----------|--------------|------|
| REQ-01 | Emissão de NF-e | N1 | Idempotência nativa da NotaBig (REQ-01) |
| REQ-03 | Consulta de nota | N2 | Com XML e PDF |
| REQ-04 | Cancelamento de NF-e | N3 | |
| REQ-05 | Carta de correção | N5 | Só NF-e |
| REQ-06 | Inutilização de NF-e | N4 | Com a proteção de D2 |
| REQ-10 | Cadastro de empresa (só o necessário para NF-e) | X4 | |
| REQ-11 | Certificado A1 | X3 | Com validade na resposta |
| REQ-14 | Habilitação de NF-e | **nova** (gap) | Hoje não existe rota para o ERP |
| REQ-15 | Arquivos da nota | N2 | URL absoluta |
| — | Cota e consumo de NF-e | N6, X1, X2 | Continuam na plataforma |

**Fora:** NFC-e (REQ-02, REQ-12), NFS-e (REQ-07 a REQ-09, REQ-13), webhook (D5), mudanças no painel, cobrança de excedente.

### 3.2 Pré-condições (bloqueantes)

| # | Condição | Quem resolve |
|---|----------|--------------|
| P1 | Respostas de D1 (autenticação), D2 (inutilização), D3 (ambiente) e D4 (cancelamento) **por escrito** | NotaBig |
| P2 | Exemplo anexo ou OpenAPI da NotaBig (campos e nomes) | NotaBig |
| P3 | Ambiente de **homologação** da NotaBig com credenciais | NotaBig e usuário |
| P4 | Confirmação de como o ERP trata `status = processando` e `erro` (o código do ERP não está aqui) | Time do ERP |
| P5 | ADRs: troca de provedor, ordem da fase, formato de erro (§5) | Usuário |

### 3.3 Etapas

Os tamanhos são relativos (P, M, G). Não estimei datas: não tenho base para isso sem as respostas de P1 a P4.

| Etapa | O que faz | Saída (critério de saída) | Tamanho |
|-------|-----------|---------------------------|---------|
| **M0. Insumos e decisões** | Fechar P1 a P5 | ADRs aceitas; D1 a D4 respondidos; spec do MVP aprovada (skill `spec`, pasta `.agent/specs/fiscal/`) | Depende de terceiros |
| **M1. Gravar o contrato atual** | Gravar com a ferramenta de contrato (PLAT-07) as rotas N1 a N5, N6, X1 a X4 do legado. A Focus é **simulada** nos testes | Gravações conferidas pelo próprio legado (a ferramenta exige isso) | P |
| **M2. Núcleo em TDD** | Domínio (`nota`, `referencia`, `cota`), casos de uso, portas em memória, sem NotaBig real | Testes de unidade verdes; cobertura dos estados da §2.3 | M |
| **M3. Adaptador NotaBig NF-e** | `infra/notabig/`: cliente HTTP, mapper NF-e, mapper de status, tratamento de timeout (como o `focus-nfe.service` faz) | Testes com servidor HTTP falso; o mapper reaproveita os casos do `focus-payload.mapper.test.ts` quando forem compatíveis | M |
| **M4. Adaptador `legado-erp`** | `/erp/fiscal/nfe/*` servido pelo `apps/api` com o formato antigo | Testes de contrato (M1) **verdes contra o adaptador**. Sem isso, a rota não vira (regra do plano) | G (é a etapa mais sensível) |
| **M5. Fila de pendentes** | Job pg-boss que consulta notas em `processando` e registra o desfecho | Nenhuma nota fica em `processando` sem consulta por mais de um intervalo definido | M |
| **M6. Homologação ponta a ponta** | Os critérios de aceite da especificação, para NF-e, contra a NotaBig em homologação | Ver §3.4 | M |
| **M7. Piloto** | Uma empresa de homologação, depois uma loja real, com a ficha em `provedorNfe = notabig` | Decisão do usuário. Virar a rota no nginx é do usuário (regra do harness) | — |

### 3.4 Critérios de aceite (NF-e)

Copiados da seção 8 da especificação e restritos a NF-e:

- [ ] Emitir, consultar, cancelar NF-e em homologação, com XML e PDF baixados
- [ ] Reenviar a mesma `ref` não cria segunda nota e devolve a existente
- [ ] Os estados da §2.3 são devolvidos com o significado da especificação
- [ ] Certificado e CSC **nunca** aparecem em resposta, nem em log
- [ ] Inutilização: a primeira chamada inutiliza; repetir com a mesma chave não gera efeito novo
- [ ] Inutilização sem chave: repetir a mesma faixa **não** gera efeito novo (regra de reserva, D2 (b))
- [ ] Erro de validação devolve o campo que falhou (formato da §5 do plano, ou o acordado em D5)
- [ ] Contrato do ERP: M1 verde para todas as rotas N e X do MVP
- [ ] Nenhuma chamada à NotaBig de produção em teste (ver §4, D6)

### 3.5 Riscos do MVP

| # | Risco | Sinal | Prevenção | Volta atrás |
|---|-------|-------|-----------|-------------|
| M-R1 | Rota de consulta e cancelamento da NotaBig sem provedor no legado após rollback | Notas da NotaBig com erro ao consultar | Consulta e cancelamento ficam no `apps/api` (2.4, item 3) | Não precisa: a consulta nunca sai do `apps/api` |
| M-R2 | ERP recebe `processando` e não sabe lidar | Relatos de loja com nota "pendente" | P4 antes do M4; M5 fecha o ciclo | Flag por empresa (`provedorNfe`) |
| M-R3 | Mistura de provedores na mesma empresa (certificado e cadastro em dois lugares) | Certificado vencido em um provedor só | Só empresas que emitem apenas NF-e entram no MVP (decisão 3) | Voltar `provedorNfe` para `focus` |
| M-R4 | Emissão real durante teste | Nota de produção com `ref` de teste | Ambiente explícito em todo teste; padrão da ficha é **produção** (ver D6) | — |
| M-R5 | Cota errada na troca de provedor (nota contada duas vezes) | Consumo divergente do `EmissaoLog` | `refJaAceita` e `ConsumoFiscal` continuam na plataforma (núcleo) | Conferir o consumo antes do piloto |
| M-R6 | Módulo `licenca` ainda não existe | Acesso direto à tabela | Adaptador provisório em `infra/legado/` (2.5) | Trocar o adaptador na fase 5 |

---

## 4. Divergências encontradas (passo 1 e 2)

Cada uma foi conferida no texto ou no código. Nenhuma foi corrigida em silêncio.

| # | Fonte A | Fonte B | Divergência | Impacto | Sugestão |
|---|---------|---------|-------------|---------|----------|
| D1 | Plano §4 e §5 ("cobrança e fiscal migram por último") | SUMMARY: fiscal é **fase 3** | O plano contradiz a própria ordem | Ordem das fases | ADR de exceção, ou mover o fiscal para depois da fase 5 |
| D2 | Plano §1 e §4 ("Focus NFe") | Especificação NotaBig | **Troca de provedor não está no plano** | Escopo, riscos | ADR de troca de provedor (P5) |
| D3 | Plano §8: erro `{ erro: { codigo, mensagem, detalhes } }` | Especificação §4: erro achatado, com `codigo`, `mensagem` e `detalhes` no mesmo nível | Formatos diferentes | Contrato `/v2` | Escolher um. Recomendo o do plano, com o adaptador convertendo a NotaBig |
| D4 | Especificação D4: DELETE é "igual ao que o ERP já chama" | Código: o ERP chama `POST /erp/fiscal/nfse/cancelar`. O `DELETE` é o verbo que a plataforma usa **na Focus** (`focus-nfe.service.ts:225` e `:264`) | Justificativa do D4 está errada | O ERP não muda, qualquer que seja o verbo da NotaBig | Corrigir o texto do D4 antes de assinar. A escolha é interna |
| D5 | Especificação §5: 4 estados | Código: também existe `denegado` (e `erro_cancelamento` na NFS-e nacional) | Estado faltando na especificação | Ramo "não reenviar" do ERP | Incluir `denegado` na especificação |
| D6 | Plano e `CLAUDE.md`: ambiente padrão | Código: a ficha nasce em **produção** (`ambiente @default(1)`, desde 06/10/2026) | Teste pode emitir nota real se não for explícito | Segurança fiscal | Todo teste de integração força homologação; nunca usar credencial de produção no `apps/api` |
| D7 | Especificação REQ-01: idempotência nativa da NotaBig | Código: faz uma **consulta prévia** na Focus antes de emitir (`fiscal-emissao.service.ts:99`) | Trabalho e uma chamada a mais | Desempenho | Com a NotaBig, a consulta prévia sai. A franquia de reenvio (`refJaAceita`) continua |
| D8 | Especificação D2 (b): chave derivada da faixa quando a chave não vier | Código: sem `X-Idempotency-Key`, a inutilização **não tem proteção** (`fiscal-emissao.service.ts:~476`, e o log avisa) | Lacuna fiscal existente hoje | Repetição chega inteira à SEFAZ | Implementar a regra de reserva (já no MVP, §3.4) |
| D9 | Especificação REQ-14 (habilitação por tipo) | Código: só NFS-e tem `/erp/fiscal/nfse/habilitacao` | NF-e não tem rota de habilitação para o ERP | Gap no MVP | Criar `GET /erp/fiscal/nfe/habilitacao` (nova rota, ERP ignora se não conhecer) |
| D10 | Especificação Q1: "exemplo anexo" | Envio do usuário | O anexo não veio | Mapper não pode ser conferido | Pedir (P2) |

---

## 5. Decisões que dependem de você

**Bloqueantes para começar o código:**

1. **Ordem (D1):** manter o fiscal na fase 3 com um ADR de exceção, ou adiá-lo para depois da licença (fase 5)? Minha recomendação: **manter a fase 3 com ADR**, porque a NF-e é urgente e o núcleo do fiscal não depende da licença nova (usa o adaptador da §2.5). Mas o plano diz "por último", então a decisão é sua.
2. **Troca de provedor (D2):** confirmar que a NotaBig substitui a Focus para NF-e e que isso entra no plano, com ADR.
3. **Mistura de provedores:** o MVP atende **só empresas que emitem apenas NF-e**? Recomendo sim, porque evita a mistura do problema 1 (§2.4). Para saber quantas são, precisamos rodar `scripts/censo-fiscal.ts` contra o banco. **Não rodei**: o harness exige confirmação para scripts que tocam dados. Confirme se posso rodá-lo em modo leitura.

**Podem ser resolvidas com a sua aprovação das recomendações:**

4. **Rollback (2.4):** aceitar a recomendação de manter consulta e cancelamento da NotaBig no `apps/api` mesmo depois de um rollback.
5. **Formato de erro (D3):** adotar o do plano (`{ erro: { codigo, mensagem, detalhes } }`).
6. **Respostas da NotaBig (P1):** enviar à NotaBig as correções D4, D5 e D8, e pedir o OpenAPI (P2).

---

## 6. Melhorias no processo

Para que a próxima sessão renda mais:

1. **Separe a sessão em três.** (a) Decisões: fechar P1 a P5 e os ADRs. (b) Spec: `.agent/specs/fiscal/` com a skill `spec`, que é o que o harness exige antes de código. (c) Código: TDD, uma spec por vez. Esta sessão fez (a) em parte e (b) como rascunho.
2. **Peça o insumo externo antes de planejar o adaptador.** Sem o OpenAPI ou o exemplo da NotaBig, o mapper vira suposição. O próprio código da Focus mostra o custo disso: campos lidos com nomes que não existiam e devolvendo `null` sem aviso.
3. **Traga o lado do ERP.** O repositório do ERP não está acessível aqui (o acesso GitHub cobre só `dzim-almeida/plataformaadm`). Quem tem o código do ERP precisa confirmar P4 e o tratamento de erro. Se preferir, pode me passar o trecho do ERP que trata `status`.
4. **Grave o contrato antes de escrever código.** É a regra do plano, e o M1 é a etapa mais barata que mais evita dano em loja.
5. **Mantenha a separação "verificado × não verificado"** em todo documento, como o `focus-rotas-mapeamento.md` faz.
6. **Use o censo antes de decidir o escopo.** Os números de loja por tipo mudam a decisão 3.
7. **Registre cada divergência no lugar onde ela nasce.** O plano (`.agent/docs/_arquitetura/`) deve ganhar um ADR novo, em vez de receber texto escondido em outra pasta.
8. **Fixe o ambiente nos testes.** Um teste de integração sem ambiente explícito é o caminho mais curto para uma nota real (D6).

---

## 7. Próximo passo proposto

Se as decisões 1 a 3 forem aprovadas:

1. Abrir o ADR de troca de provedor e o ADR de exceção de fase (M0).
2. Escrever a spec do MVP com a skill `spec`, em `.agent/specs/fiscal/`.
3. Enviar à NotaBig as correções D4, D5 e D8 e o pedido de P2.
4. Começar M1 (gravação de contratos), que não depende da NotaBig.
