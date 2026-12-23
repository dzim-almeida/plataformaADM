# Licença 03 — A licença é a única autorização do ERP (guard global)

| Campo        | Valor |
|--------------|-------|
| Status       | Concluída (2026-12-23) |
| Lugar        | Sistema novo: `modulos/licenca/` (guard, regra e caso de uso), `modulos/fiscal/` e `modulos/backup/` (saem os guards próprios), `app.module.ts` (ordem dos guards) |
| Fase         | 5 · Licença (bloco A) |
| Dependências | SPEC-01 (`obterDireitos`), SPEC-02 (dados pelo `index.ts`) |
| Bloqueia     | SPEC-07 |
| Referência   | [acordo](../../../docs/licenca/ACORDO.md) D-08, D-12, F9, F14, F7, F23; [DIFERENCAS-PARA-O-ERP](../../../docs/licenca/DIFERENCAS-PARA-O-ERP.md); [CHANGELOG](../../../docs/licenca/CHANGELOG.md) (decisões de 2026-12-23); regra `backend-architecture` §2 regra 5 |

> **Revisão 1 (2026-12-23).** A versão anterior criava uma porta `AcessoDoErp` na plataforma e só cobria as rotas `/v2` com
> cache de resultado. Duas coisas a tornaram errada:
> 1. **Decisão do dono:** a licença é a única autorização do ERP. Não existe porta na plataforma: a plataforma só confere
>    assinatura, versão e JWT do admin. O guard fica no módulo licença, registrado globalmente.
> 2. **Dois erros de desenho da versão anterior:** (a) ela deixava `VENCIDA` com carência passar, mas o fiscal e o backup
>    recusam tudo que não é `ATIVA` hoje; (b) o cache guardava o resultado por licença e máquina, mas as rotas exigem coisas
>    diferentes (um módulo, ou só status), então a mesma licença poderia passar numa rota e ser recusada em outra.

> **Revisão 2 (2026-12-23) — respostas do dono às P-07, P-08, P-09 e P-13 (acordo §6.1).**
> 1. **P-07:** os guards do fiscal e do backup saem **só das rotas `/v2`**. Nas rotas antigas eles continuam até a SPEC-15, porque são a
>    proteção da ponte `/erp/fiscal/*`, que está em produção.
> 2. **P-08:** o guard global lê o carimbo da plataforma e só age quando ele é `'erp'`.
> 3. **P-09:** `status` e `confirmar` do backup no `/v2` continuam respondendo com licença suspensa ou vencida, mas recusam máquina revogada.
>    Para isso nasce o carimbo `@SemConferirSituacao(motivo)` (§6.2).
> 4. **P-13:** o teste 10 passa a aceitar o atraso de até 30 s (D7).

> **Guard** é o porteiro que roda antes da rota. **Carimbo** é um marcador colocado na rota (ex.: `@ExigeModulo('NFE')`) que
> diz ao guard o que conferir. **Fato** é um dado da licença (status, vencimento, módulos, máquina revogada).

## 0. Decisões que travam esta spec

Esta spec não pode ser implementada antes de cada item abaixo ter resposta. Os itens 1 a 3 e 9 mudam o que o ERP recebe em
produção; por isso estão ligados a `DIFERENCAS-PARA-O-ERP.md`.

| # | Decisão | Opções | Recomendação |
|---|---------|--------|--------------|
| D1 | Código quando a licença não existe | Hoje há três: o fiscal responde 404 `FISCAL_LICENCA_NAO_ENCONTRADA`; o backup, 404 `BACKUP_LICENCA_NAO_ENCONTRADA`; e a proposta, 401 `LICENCA_NAO_ENCONTRADA`. 401 pede reconexão ao ERP | Um só código para todos, com status 404 (não 401). Precisa combinar com o time do ERP |
| D2 | Mensagens de recusa | Manter as do fiscal e do backup, ou as da licença | Uma única mensagem por código, escrita na licença. Só se o ERP não lê a mensagem |
| D3 | Código quando o módulo NFE não está contratado | Manter `MODULO_FISCAL_NAO_CONTRATADO` ou usar `MODULO_NAO_CONTRATADO` | Manter o atual até o ERP ser avisado |
| D4 | Rotas antigas (`@RotaDoErpLegada`, 15 rotas) entram na checagem? | Sim (muda resposta de rota em produção, inclusive a ponte do fiscal); não, até a SPEC-15 | Não, até a SPEC-15. Mas é uma exceção a "todas as rotas do ERP" e precisa de decisão sua |
| D5 | Regra padrão para status diferente de `ATIVA` | Padrão recusa tudo (como fiscal e backup hoje); padrão aceita carência (como o conectar do legado) | Padrão recusa tudo. A rota que precisa de carência declara `@PermiteCarencia()` (ex.: heartbeat) |
| D6 | Ordem: máquina revogada antes ou depois de licença inexistente | — | Máquina antes, igual ao fiscal e ao backup |
| D7 | O cache de fatos atrasa a reativação em até 30 s | Aceitar o atraso; ou não cachear | Aceitar. O atraso de bloqueio também existe (item 10 do DIFERENCAS). Confirmar |
| D8 | Desconectar (`/v2/erp/conexoes/encerrar`) fica fora da checagem? | Sim, para a loja poder sair sempre; não | Sim, com `@SemVerificacaoDeLicenca()` e motivo escrito |
| D9 | A regra "esta máquina é o servidor da loja" do backup (`carregarLicencaDoServidor`, com `ASSUMIR` e `naoEhOServidor`) sai do caso de uso e vai para a licença? | Sair (usa `hwidDoCorpo` em algumas rotas, então precisa de cuidado); ficar no backup como regra de negócio | Ficar no backup, lendo o fato `hwidServidor` pela licença. O guard só cuida da máquina revogada |
| D10 | Como o emitente (CNPJ e ambiente da ficha) chega às rotas do fiscal sem o guard do fiscal | Chamada explícita no controller; parâmetro de decorator | Chamada explícita no caso de uso, como já é o `ResolverEmitente` |

> **Decisões de 2026-12-23 (D1 a D5):** D1 código único `LICENCA_NAO_ENCONTRADA`, 404 (falta combinar com o ERP);
> D2 mensagem única da licença; D3 mantém `MODULO_FISCAL_NAO_CONTRATADO`; D4 rotas antigas (`@RotaDoErpLegada`) fora até a
> SPEC-15 (exceção a "todas as rotas do ERP"); D5 padrão recusa tudo fora de `ATIVA`, carência só com `@PermiteCarencia()`.
> **Decisões de 2026-12-23 (D6 a D10):** D6 máquina revogada antes de licença inexistente; D7 aceita o atraso de até 30 s
> na reativação (cache de fatos); D8 desconectar fica fora da checagem (`@SemVerificacaoDeLicenca()`); D9 a regra "esta
> máquina é o servidor da loja" continua no backup, lendo o fato `hwidServidor` pela licença, e o guard só cuida da máquina
> revogada; D10 o emitente é chamado explicitamente no caso de uso do fiscal. **Todas as decisões da §0 estão fechadas.**

## 1. Objetivo

Em toda rota que usa o token do ERP, o **guard global da licença** confere, nesta ordem:
1. a máquina do token não foi revogada;
2. a licença existe;
3. o status permite a rota (regra D5);
4. o vencimento não passou, sem carência vigente (quando a rota não permite carência);
5. o módulo que a rota exige está liberado (`@ExigeModulo`).

A plataforma continua verificando assinatura, versão do ERP e JWT do admin. No `/v2`, nenhum módulo tem guard próprio para isso; as
rotas antigas mantêm os guards atuais até a SPEC-15 (P-07).

## 2. Escopo

**Dentro do escopo**
- Guard global na licença, registrado com `APP_GUARD` no `LicencaModule`.
- Regra pura `motivoDeRecusaDoErp` e caso de uso `VerificarAutorizacaoDoErp`, ambos dentro de `modulos/licenca/`.
- Carimbos publicados pelo `index.ts`: `@ExigeModulo(id)`, `@PermiteCarencia()`, `@SemConferirSituacao(motivo)`, `@SemVerificacaoDeLicenca(motivo)`.
- Cache de **fatos** por 30 s (licença, máquina), e não de resultado (ver §6.3).
- Retirada do `ErpFiscalGuard` e do `MaquinaNaoRevogadaGuard` dos controllers do `/v2`. As classes, o `ResolverEmitente` e o
  `exigirDireitoFiscal` ficam, sem mudança, só para as rotas antigas (P-07).

**Fora do escopo**
- Plataforma: assinatura, versão do ERP e JWT do admin não mudam.
- Ficha fiscal (CNPJ, ambiente), emitente e regras de cota: continuam nos casos de uso do fiscal (D10).
- Rotas `@RotaDoErpLegada` (D4): sem checagem até a SPEC-15, salvo decisão contrária.
- O guard do legado (`core/guards/erp-licenca.guard.ts`): fica como a LIC-05 do legado deixou.
- Rotas do admin (`@RotaDoAdmin`): não passam pela licença.

## 3. Arquivos afetados

| Arquivo | Ação | O quê |
|---------|------|-------|
| `licenca/dominio/autorizacao-do-erp.ts` | criar | `motivoDeRecusaDoErp(fatos, exigencias, agora)`, regra pura |
| `licenca/aplicacao/verificar-autorizacao-do-erp.ts` | criar | Caso de uso com o cache de fatos de 30 s |
| `licenca/http/autorizacao-do-erp.guard.ts` | criar | Guard global: lê os carimbos e chama o caso de uso |
| `licenca/http/carimbos.ts` | criar | `ExigeModulo`, `PermiteCarencia`, `SemConferirSituacao`, `SemVerificacaoDeLicenca` |
| `licenca/licenca.module.ts` | alterar | `APP_GUARD` com o guard da licença |
| `licenca/index.ts` | alterar | Exporta os quatro carimbos |
| `app.module.ts` | alterar | Ordem de importação: `SegurancaModule` antes de `LicencaModule` (o guard da licença precisa do `req.erp`) |
| `fiscal/http/erp-fiscal.guard.ts` | não muda | Continua só nas rotas antigas até a SPEC-15 (P-07) |
| `fiscal/http/erp-nfe*.controller.ts` e `erp-fiscal.controller.ts` | alterar | Tira `@UseGuards(ErpFiscalGuard)`; põe `@ExigeModulo('NFE')` nas rotas que emitem; a rota de config não declara o módulo |
| `fiscal/aplicacao/erp/ler-emitente-da-ficha.ts` | criar | Usado pelo `/v2` (D10): lê a ficha, responde `EMPRESA_FISCAL_NAO_CONFIGURADA` e devolve o emitente. Não confere a licença |
| `fiscal/aplicacao/erp/resolver-emitente.ts` | não muda | Confere tudo; usado só pelo `ErpFiscalGuard` das rotas antigas (P-07) |
| `fiscal/dominio/direito-fiscal.ts` | não muda | `exigirDireitoFiscal` fica só para as rotas antigas; sai na SPEC-15 |
| `backup/http/maquina-nao-revogada.guard.ts` | não muda | Continua só nas rotas antigas até a SPEC-15 (P-07) |
| `backup/http/erp-backups.controller.ts` | alterar | Tira `@UseGuards(MaquinaNaoRevogadaGuard)`; põe `@SemConferirSituacao(motivo)` em `status` e `confirmar` (P-09) |
| `backup/aplicacao/licenca-do-servidor.ts` | não muda | `carregarLicencaDoServidor` fica (D9); `ConferirMaquina` fica para o guard das rotas antigas |
| `plataforma/seguranca/*` | não muda | Só confere assinatura, versão e JWT |
| `licenca/testes/autorizacao-do-erp.test.ts` | criar | Regra pura |
| `licenca/testes/verificar-autorizacao-do-erp.test.ts` | criar | Caso de uso com leitura em memória e relógio parado |
| `apps/api/testes/guarda-global-da-licenca.integracao.test.ts` | criar | Sobe o app inteiro e confere as rotas `/v2` |
| `fiscal/testes/*` e `backup/testes/*` | alterar | Testes que montavam o guard próprio passam a depender do global |

## 4. Contrato da API

As respostas que mudam dependem de D1, D2 e D3. Até lá, a tabela mostra a **proposta** (e não o que está em produção hoje):

| Situação | Hoje | Proposta | Depende de |
|----------|------|----------|------------|
| Máquina revogada | 401 `LICENCA_HWID_REVOGADO` | Igual | — |
| Licença não existe | 404 `FISCAL_LICENCA_NAO_ENCONTRADA` (fiscal) ou 404 `BACKUP_LICENCA_NAO_ENCONTRADA` (backup) | 404 com um código único (D1) | D1 |
| Status diferente de `ATIVA`, ou vencida, no fiscal | 403 `LICENCA_<STATUS>` | 403 `LICENCA_<STATUS>` (D5) | D2 (mensagem) |
| O mesmo, em `envios` e `restauracoes` do backup | 403 `BACKUP_PLANO_INATIVO` | 403 `LICENCA_<STATUS>` | P-09 (fechada) |
| O mesmo, em `status` e `confirmar` do backup | 200 (o `status` explica o motivo) | Igual | P-09 (fechada) |
| Vencida | 403 `LICENCA_VENCIDA` | 403 `LICENCA_VENCIDA` | D2 (mensagem) |
| Módulo NFE não contratado | 403 `MODULO_FISCAL_NAO_CONTRATADO` | Igual, se D3 for mantido | D3 |
| Ficha fiscal não configurada | 409 `EMPRESA_FISCAL_NAO_CONFIGURADA` | Igual (continua no fiscal) | — |

Tudo continua no formato `{ erro: { codigo, mensagem, detalhes: null } }`. As respostas que mudam entram em
`DIFERENCAS-PARA-O-ERP.md` antes da implementação.

## 5. Dados e eventos

Nenhum dado novo. Leitura por `obterDireitos` e `hwidRevogado` (SPEC-01, SPEC-02). Cache só em memória do processo.

## 6. Especificação técnica

### 6.1. A regra pura (domínio da licença)

```ts
// Exigências de uma rota, lidas dos carimbos. Quem chama só preenche o que a rota pediu.
export type ExigenciasDaRota = {
  modulo: string | null     //  módulo que a rota exige (ex.: 'NFE'), ou null
  permiteCarencia: boolean  //  true quando a rota aceita licença vencida dentro da carência
  semSituacao: boolean      //  true = confere só a máquina e se a licença existe (P-09)
}

// Recebe fatos já lidos e devolve o código da recusa, ou null se pode passar.
export function motivoDeRecusaDoErp(
  fatos: { direitos: DireitosDaLicenca | null; hwidRevogado: boolean },
  exigencias: ExigenciasDaRota,
  agora: Date,
): string | null {
  if (fatos.hwidRevogado) return 'LICENCA_HWID_REVOGADO' //     máquina antes de tudo (D6)
  const d = fatos.direitos
  if (d === null) return 'LICENCA_NAO_ENCONTRADA'            //     código ainda em aberto (D1)
  // Rota que precisa responder mesmo com a licença recusada (ex.: o status do backup, que explica o motivo): para aqui.
  if (exigencias.semSituacao) return null
  const carenciaVale = d.carenciaAte !== null && d.carenciaAte > agora
  // Status: só ATIVA passa, salvo VENCIDA com carência quando a rota permite (D5).
  if (d.status === 'VENCIDA' && exigencias.permiteCarencia && carenciaVale) return null
  if (d.status !== 'ATIVA') return `LICENCA_${d.status}`
  // Vencimento: ATIVA com data passada e sem carência vale recusa (o instante exato ainda vale).
  if (d.venceEm !== null && d.venceEm < agora && !(exigencias.permiteCarencia && carenciaVale)) return 'LICENCA_VENCIDA'
  // Módulo exigido pela rota.
  if (exigencias.modulo !== null && !d.modulos.includes(exigencias.modulo)) return 'MODULO_FISCAL_NAO_CONTRATADO' // D3
  return null
}
```

### 6.2. O guard global

```ts
@Injectable()
export class AutorizacaoDoErpGuard implements CanActivate {
  constructor(
    private readonly verificar: VerificarAutorizacaoDoErp, // o caso de uso que tem o cache
    private readonly reflector: Reflector,                  // lê os carimbos da rota
  ) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    // O carimbo da plataforma diz quem pode chamar a rota. Só 'erp' (o /v2) é assunto deste guard (P-08): rota pública, do admin
    // e as antigas ('erp-legado') passam direto. As antigas têm os guards delas até a SPEC-15.
    const quem = this.reflector.getAllAndOverride<QuemPodeChamar | undefined>(QUEM_PODE_CHAMAR, [contexto.getHandler(), contexto.getClass()])
    if (quem !== 'erp') return true
    // Lê se a rota (ou o controller) pediu para ser deixada de fora.
    const dispensa = this.reflector.getAllAndOverride<boolean>(SEM_VERIFICACAO, [contexto.getHandler(), contexto.getClass()])
    if (dispensa) return true
    const req = contexto.switchToHttp().getRequest()
    // Rota 'erp' sem req.erp só acontece se a ordem dos guards estiver errada: falha alto, em vez de deixar passar sem conferir.
    if (!req.erp) throw new Error('Guard da licença rodou antes do guard da plataforma.')
    // Lê os carimbos de módulo e de carência da mesma forma.
    const exigencias: ExigenciasDaRota = {
      modulo: this.reflector.getAllAndOverride<string | null>(EXIGE_MODULO, [contexto.getHandler(), contexto.getClass()]) ?? null,
      permiteCarencia: this.reflector.getAllAndOverride<boolean>(PERMITE_CARENCIA, [contexto.getHandler(), contexto.getClass()]) ?? false,
      semSituacao: this.reflector.getAllAndOverride<boolean>(SEM_CONFERIR_SITUACAO, [contexto.getHandler(), contexto.getClass()]) ?? false,
    }
    await this.verificar.executar({ licencaId: req.erp.licencaId, hwid: req.erp.hwid }, exigencias)
    return true
  }
}
```

**Os dois carimbos de dispensa:** `@SemVerificacaoDeLicenca(motivo)` não confere nada (só o encerrar, D8). `@SemConferirSituacao(motivo)`
ainda confere a máquina revogada e se a licença existe, e pula status, vencimento e módulo (só `status` e `confirmar` do backup, P-09).

### 6.3. O cache de fatos

- Chave: `licencaId + '|' + (hwid ?? '')`. **Não inclui as exigências**, porque a regra roda a cada chamada, em cima dos fatos.
- Guarda `{ direitos, hwidRevogado }` por 30 s, contados pelo `Relogio`. Nunca guarda uma recusa, só fatos.
- Até 10 000 entradas; acima disso, apaga a mais antiga.
- Consequência (D7): uma licença reativada pode continuar recusada por até 30 s, porque os fatos antigos ainda estão no cache.

### 6.4. Ordem dos guards

O guard da licença precisa do `req.erp`, preenchido pelo guard da plataforma. Os `APP_GUARD` rodam na ordem em que os módulos são
importados. O `app.module.ts` importa `SegurancaModule` antes de `LicencaModule`. Um teste de integração confere essa ordem.

## 7. Decisões desta spec

1. Não há porta na plataforma. O guard fica no módulo licença, e a plataforma não conhece a licença.
2. No `/v2`, a regra vive num único lugar. Os guards do fiscal e do backup sobrevivem só nas rotas antigas, até a SPEC-15 (P-07).
3. O cache guarda fatos, e não resultados (ver §6.3).
4. A regra padrão recusa quando o status não é `ATIVA` (D5). Carência é uma exceção declarada na rota.
5. Desconectar fica fora da checagem (D8), porque a loja precisa poder sair mesmo com a licença recusada.

## 8. Ajustes em outras specs e docs

- `DIFERENCAS-PARA-O-ERP.md`: marcar os itens 1 a 4, 8 e 10 com a decisão e o status da SPEC-03.
- `ACORDO.md`: revisar D-08 (regra de acesso passa a ser da licença), D-12 (guard global, cache de fatos) e D-15 (rotas antigas, D4).
- Testes de `/v2/erp/fiscal/*` e `/v2/erp/backups/*` que montavam o guard próprio: listar cada arquivo tocado no commit.

## 9. Critérios de aceite

- [x] Toda rota `@RotaDoErp()` passa pelo guard global, ou tem um carimbo de dispensa com motivo.
- [x] `grep -rn "UseGuards(ErpFiscalGuard\|UseGuards(MaquinaNaoRevogadaGuard" apps/api/src` só acha arquivos de `legado-erp/`.
- [x] As rotas antigas do fiscal e do backup continuam recusando máquina revogada e licença suspensa, com os contratos verdes **sem alteração**.
- [x] Uma rota de módulo NFE com licença sem NFE → 403 (código de D3).
- [x] Licença `VENCIDA` com carência, numa rota sem `@PermiteCarencia()` → 403 `LICENCA_VENCIDA`.
- [x] Mesma licença em duas rotas com exigências diferentes → cada uma recebe a própria resposta (o cache não mistura).
- [x] Ordem dos guards conferida por teste de integração (plataforma antes da licença).
- [x] Contratos do fiscal e do backup verdes, com as diferenças de `DIFERENCAS-PARA-O-ERP.md` aprovadas e registradas.
- [x] `fronteiras` sem violação: `plataforma/` não importa `modulos/`.

## 10. Casos de teste

**`licenca/testes/autorizacao-do-erp.test.ts`** (regra pura)
1. Máquina revogada com licença inexistente → `LICENCA_HWID_REVOGADO` (D6).
2. Licença inexistente → `LICENCA_NAO_ENCONTRADA` (código sujeito a D1).
3. `SUSPENSA`, `REVOGADA`, `BLOQUEADA`, `AGUARDANDO` → `LICENCA_<STATUS>`, em tabela.
4. `VENCIDA` com carência até amanhã, rota sem `@PermiteCarencia()` → `LICENCA_VENCIDA`; com `@PermiteCarencia()` → passa.
5. `ATIVA` vencida ontem sem carência → `LICENCA_VENCIDA`; vencendo daqui a 1 minuto → passa.
6. Rota com `modulo = 'NFE'` e licença sem NFE → código de D3; com NFE → passa.
7. Rota sem exigência de módulo e licença sem NFE → passa.

**`licenca/testes/verificar-autorizacao-do-erp.test.ts`** (caso de uso, leitura em memória)
8. Duas chamadas em 10 s leem o banco uma vez só.
9. Chamada 31 s depois lê de novo; licença revogada nesse meio tempo → recusa (D7: atraso aceito, o teste documenta o caso).
10. Licença recusada e reativada em seguida: 10 s depois ainda é recusada (fatos no cache, D7); 31 s depois, passa.
11. Mesma licença, duas rotas com exigências diferentes → cada uma recebe a própria resposta.

**`apps/api/testes/guarda-global-da-licenca.integracao.test.ts`** (app completo)
12. Token bom, licença `ATIVA` → `200` numa rota `@RotaDoErp()` de teste.
13. Mesmo token, licença `REVOGADA` → `403 LICENCA_REVOGADA`.
14. Rota `@SemVerificacaoDeLicenca()` com licença `REVOGADA` → `200`.
15. Rota pública (`@RotaPublica()`) sem token → `200`, sem consulta à licença.
16. Ordem dos guards: a licença recebe `req.erp` preenchido (plataforma antes).
17. Rota `@RotaDoErpLegada()` com licença `REVOGADA` → o guard global não age (P-08).
18. `POST /erp/fiscal/nfe/emitir` (rota antiga) com licença suspensa, e com máquina revogada → recusada como hoje (P-07).
19. `GET /v2/erp/backups/status` com licença `SUSPENSA` → `200` com `planoPermiteBackup: false`; com máquina revogada → `401`.
20. `POST /v2/erp/backups/envios/{uploadId}/confirmar` com licença `SUSPENSA` → confirma; `envios` → `403 LICENCA_SUSPENSA`.

## 11. Notas de revisão (2026-12-23)

1. **Carência não perdoa a falta do módulo.** O trecho da §6.1 deixava a licença `VENCIDA` em carência passar **antes** de conferir o módulo, o
   contrário da ordem da §1 (item 5). O código segue a §1 (caso 6b). Nenhuma rota de hoje junta os dois carimbos.
2. **Nome do caso de uso do fiscal:** `LerEmitenteDaFicha` tem `executar` (rotas de nota: exige a ficha, 409) e `licencaDe` (rota de config:
   aceita sem ficha). Se a licença sumir dentro dos 30 s do cache, responde o mesmo `404 LICENCA_NAO_ENCONTRADA` do guard.
3. **Ordem dos erros que mudou no `/v2`:** no fiscal, o `422` do corpo vem antes do `409 EMPRESA_FISCAL_NAO_CONFIGURADA` (P-15). Em `envios`
   e `restauracoes` do backup, a situação da licença vem antes do corpo e das regras do backup. Itens 17 e 18 do DIFERENCAS.
4. **`@ExigeModulo` só aceita `'NFE'`:** o código e o texto da recusa são os do fiscal (D3). Outro módulo pede antes o código dele.
5. **Além dos arquivos da §3:** `licenca/dominio/erros.ts` (os textos da P-12, que a SPEC-05 vai completar), `fiscal/dominio/erros/erp.ts`
   (função do 409), `fiscal/index.ts` (saiu o `LicencaFiscalDoErp`, que só a rota de config usava) e comentários.
6. **Testes tocados:** `fiscal/testes/rotas-v2-erp.test.ts` (casos 20, 20a e 20b), `backup/testes/rotas-v2.test.ts` (casos 2b a 2d) e
   `fiscal/testes/apoio/app-do-fiscal.ts`. Apoio novo: `apps/api/testes/apoio/licenca-em-memoria.ts`.
7. **Para a SPEC-15:** um comentário de `legado-erp/backup/erp-backup-legado.controller.ts` ainda diz "o mesmo guard do /v2". O arquivo está
   fora desta spec e não foi tocado.

**Contratos antes e depois:** rotas antigas do `legado-erp` 163/163 e 163/163; ponte do fiscal e demais testes de `apps/api/testes/` 168/168 e
179/179 (11 casos novos). Nenhuma gravação alterada. Unidade 800 → 839; integração de `src/` 123/123.
