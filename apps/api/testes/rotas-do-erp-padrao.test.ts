// ============================================================================
// Teste de CONFORMIDADE do padrão das rotas do ERP (fiscal FIS-09 §6.A.4, casos P4 e P5).
//
// O padrão "toda rota /v2/erp/* é do ERP" deixa de ser um combinado e vira verificação:
//   (a) toda rota cujo caminho começa com `v2/erp/` tem o carimbo `erp` (@RotaDoErp()), menos as três
//       que rodam antes de existir um token (SEM_TOKEN, abaixo; licença SPEC-07);
//   (b) todo método com o carimbo `erp` está debaixo de `v2/erp/`.
// Se alguém criar uma rota do ERP fora do padrão, este teste quebra o CI.
//
// ONDE MORA (Revisão 7 da spec): fica em apps/api/testes/ e NÃO em plataforma/seguranca/testes/
// porque ele importa módulos (backup e fiscal), e a regra de fronteira `plataforma-nao-conhece-modulos`
// proíbe qualquer arquivo de src/plataforma/ (testes inclusive) de importar src/modulos/.
// Esta pasta fica fora do src/, que é o que o dependency-cruiser lê.
// ============================================================================
import { describe, it, expect } from 'vitest'
import { Controller, Get, Global, Module, Post, RequestMethod } from '@nestjs/common'
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants'
import { DiscoveryModule, DiscoveryService, MetadataScanner, Reflector } from '@nestjs/core'
import { Test } from '@nestjs/testing'
import { AGENDADOR } from '../src/plataforma/agendador/agendador'
import { CONFIGURACAO } from '../src/plataforma/config/configuracao'
import { CONFIGURACAO_DO_BACKUP } from '../src/modulos/backup/config' // o token das variáveis do backup (decisão E-2)
import { CONFIGURACAO_DO_FISCAL } from '../src/modulos/fiscal/config' // o token das variáveis do fiscal (decisão E-2)
import { LOGGER } from '../src/plataforma/logs/logger'
import { QUEM_PODE_CHAMAR, RotaDoAdmin, RotaDoErp, RotaDoErpSemToken } from '../src/plataforma/seguranca/decorators'
import { configuracaoDeTeste } from '../src/plataforma/seguranca/testes/apoio'
import { BackupModule } from '../src/modulos/backup/backup.module' // o módulo Nest do backup
// Os tokens das portas do backup que o teste troca por versões falsas (agora em tokens.ts).
import { ARMAZENAMENTO_NA_NUVEM, BACKUP_REPOSITORIO, LICENCAS_DO_BACKUP, REGISTRO_DE_AUDITORIA } from '../src/modulos/backup/tokens'
// O token da leitura da licença: o backup importa o módulo licenca (fase 2), que pediria o banco de verdade.
import { LEITURA_DA_LICENCA, LicencaDoErpModule, SERVIDOR_DA_LICENCA, configuracaoDaLicenca } from '../src/modulos/licenca'
import { LICENCAS_DO_ERP } from '../src/modulos/licenca/tokens'
import { UNIDADE_DE_TRABALHO } from '../src/plataforma/banco/unidade-de-trabalho'
import { FiscalModule } from '../src/modulos/fiscal/fiscal.module'
// Os tokens (nomes únicos) das portas do fiscal, para trocar as implementações nos testes.
import {
  ASSINATURAS_DAS_NOTAS, FICHA_FISCAL, IDEMPOTENCIA_DO_ERP, LICENCAS_DO_FISCAL, NUMERACAO, REGISTRO_DE_EVENTOS,
  REGISTRO_DE_INUTILIZACOES, REGISTRO_DE_NOTAS,
} from '../src/modulos/fiscal/tokens'

// As ÚNICAS rotas do ERP sem token (@RotaDoErpSemToken): as que entregam o token e a chave que o confere.
// Uma rota nova aqui precisa ser uma decisão, e não um esquecimento: por isso a lista é pelo nome.
const SEM_TOKEN = ['POST v2/erp/conexoes', 'POST v2/erp/validacoes', 'GET v2/erp/chave-publica']

// Uma rota achada nos controllers: o caminho completo, o carimbo de segurança e onde ela está no código.
type RotaAchada = { verbo: string; caminho: string; carimbo: unknown; onde: string }

// Lista TODAS as rotas de TODOS os controllers que o Nest conhece (o "DiscoveryService" é quem sabe).
// É o mesmo caminho que o conferirRotasNoBoot da plataforma usa para achar rotas sem carimbo.
function listarRotas(descoberta: DiscoveryService): RotaAchada[] {
  const scanner = new MetadataScanner() // lista os métodos de uma classe
  const reflector = new Reflector() //     lê os "carimbos" (metadados) gravados pelos decorators
  const rotas: RotaAchada[] = []

  for (const controller of descoberta.getControllers()) {
    const classe = controller.metatype as (new (...args: never[]) => unknown) | undefined
    if (!classe) continue
    const prefixo = String(Reflect.getMetadata(PATH_METADATA, classe) ?? '')

    for (const nomeDoMetodo of scanner.getAllMethodNames(classe.prototype)) {
      const metodo = (classe.prototype as Record<string, unknown>)[nomeDoMetodo] as (...args: unknown[]) => unknown
      const caminho = Reflect.getMetadata(PATH_METADATA, metodo) as string | undefined
      if (caminho === undefined) continue // método comum, não é rota
      rotas.push({
        verbo: RequestMethod[Reflect.getMetadata(METHOD_METADATA, metodo) as RequestMethod] ?? '?',
        caminho: [prefixo, caminho].map(p => p.replace(/^\/|\/$/g, '')).filter(Boolean).join('/'),
        // O carimbo vale no método; se não houver, na classe (como no guard global).
        carimbo: reflector.getAllAndOverride(QUEM_PODE_CHAMAR, [metodo, classe]),
        onde: `${classe.name}.${nomeDoMetodo}`,
      })
    }
  }
  return rotas
}

// A regra do padrão: devolve a lista (vazia = tudo certo) do que foge dela.
function violacoesDoPadrao(rotas: RotaAchada[]): string[] {
  const problemas: string[] = []
  for (const r of rotas) {
    const descricao = `${r.verbo} /${r.caminho} (${r.onde})`
    const sobOErp = r.caminho === 'v2/erp' || r.caminho.startsWith('v2/erp/')
    // O carimbo que se espera desta rota: 'erp', ou 'erp-sem-token' se ela está na lista de cima.
    const esperado = SEM_TOKEN.includes(`${r.verbo} ${r.caminho}`) ? 'erp-sem-token' : 'erp'
    if (sobOErp && r.carimbo !== esperado) problemas.push(`${descricao}: está sob v2/erp/ mas não é @RotaDoErp() (carimbo: ${String(r.carimbo)})`)
    if (!sobOErp && (r.carimbo === 'erp' || r.carimbo === 'erp-sem-token')) problemas.push(`${descricao}: é @RotaDoErp() mas não está sob v2/erp/`)
  }
  return problemas
}

// Sobe só a "fiação" do Nest (sem abrir porta) com os módulos de verdade, trocando por objetos
// vazios as portas que falariam com banco, R2 ou NotaBig. Nenhuma rota é chamada: só LISTADA.
async function descobrirRotasDosModulos() {
  // Base global: a configuração, o logger e um agendador que não faz nada (o que o app real fornece).
  @Global()
  @Module({
    providers: [
      { provide: CONFIGURACAO, useValue: configuracaoDeTeste }, //                                a configuração da plataforma
      { provide: CONFIGURACAO_DO_BACKUP, useValue: { BACKUP_LIMITE_DIARIO: 4 } }, //               as variáveis do backup
      { provide: CONFIGURACAO_DO_FISCAL, useValue: { FISCAL_AMBIENTES_LIBERADOS: [2] } }, //       as variáveis do fiscal
      { provide: configuracaoDaLicenca.token, useValue: { LICENCA_ROTAS_ATIVAS: false } }, //    as variáveis da licença
      { provide: UNIDADE_DE_TRABALHO, useValue: {} }, //                                          a transação do banco (não há banco aqui)
      { provide: LOGGER, useValue: { child: () => ({ info() {}, warn() {}, error() {}, debug() {} }), info() {}, warn() {}, error() {}, debug() {} } },
      { provide: AGENDADOR, useValue: { registrar: async () => {}, remover: async () => {} } },
    ],
    exports: [CONFIGURACAO, CONFIGURACAO_DO_BACKUP, CONFIGURACAO_DO_FISCAL, configuracaoDaLicenca.token, UNIDADE_DE_TRABALHO, LOGGER, AGENDADOR],
  })
  class BaseDeTeste {}

  const modulo = await Test.createTestingModule({ imports: [BaseDeTeste, DiscoveryModule, BackupModule, FiscalModule, LicencaDoErpModule] })
    // Backup: banco (SQL) e R2 trocados por objetos vazios.
    .overrideProvider(BACKUP_REPOSITORIO).useValue({})
    .overrideProvider(LICENCAS_DO_BACKUP).useValue({})
    .overrideProvider(ARMAZENAMENTO_NA_NUVEM).useValue({})
    .overrideProvider(REGISTRO_DE_AUDITORIA).useValue({})
    // Licença (o backup a importa desde a fase 2): a leitura também vira objeto vazio.
    .overrideProvider(LEITURA_DA_LICENCA).useValue({})
    .overrideProvider(SERVIDOR_DA_LICENCA).useValue({}) // a gravação do servidor da loja (licença SPEC-02), idem
    .overrideProvider(LICENCAS_DO_ERP).useValue({}) // as leituras e gravações das rotas do ERP (licença SPEC-07), idem
    // Fiscal: as tabelas do Prisma (registros e numeração) idem.
    .overrideProvider(REGISTRO_DE_NOTAS).useValue({})
    .overrideProvider(REGISTRO_DE_EVENTOS).useValue({})
    .overrideProvider(REGISTRO_DE_INUTILIZACOES).useValue({})
    .overrideProvider(NUMERACAO).useValue({})
    .overrideProvider(LICENCAS_DO_FISCAL).useValue({}) // a leitura da licença (SQL do legado)
    // FIS-13: as peças da ponte das rotas antigas (tabelas novas e a ficha do legado) também ficam vazias.
    .overrideProvider(IDEMPOTENCIA_DO_ERP).useValue({})
    .overrideProvider(ASSINATURAS_DAS_NOTAS).useValue({})
    .overrideProvider(FICHA_FISCAL).useValue({})
    .compile()
  return listarRotas(modulo.get(DiscoveryService))
}

describe('padrão das rotas do ERP (/v2/erp/*)', () => {
  it('P4. toda rota v2/erp/* do app (backup, fiscal e licença) tem o carimbo certo, e há rotas do ERP nos três módulos', async () => {
    const rotas = await descobrirRotasDosModulos()
    const doErp = rotas.filter(r => r.caminho.startsWith('v2/erp/'))

    // Sanidade: o teste enxerga as rotas de verdade (se listasse zero, passaria sem provar nada).
    expect(doErp.some(r => r.caminho.startsWith('v2/erp/backups/'))).toBe(true)
    expect(doErp.filter(r => r.caminho.startsWith('v2/erp/fiscal/'))).toHaveLength(12) // as 12 rotas da FIS-09

    // As três sem token existem mesmo (se uma mudasse de caminho, a exceção ficaria sobrando na lista).
    expect(doErp.filter(r => r.carimbo === 'erp-sem-token').map(r => `${r.verbo} ${r.caminho}`).sort()).toEqual([...SEM_TOKEN].sort())

    // O que importa: nenhuma rota fora do padrão. Se falhar, a mensagem lista cada rota.
    expect(violacoesDoPadrao(rotas)).toEqual([])
  })

  it('P5. a regra pega o erro: rota sob v2/erp/ sem @RotaDoErp, e @RotaDoErp fora de v2/erp/', async () => {
    // Dois controllers FORA do padrão, só para provar que a verificação funciona.
    @Controller('v2/erp/teste-ruim')
    class ErpSemCarimbo {
      @Get('a') @RotaDoAdmin() deAdminSobOErp() { return {} } // sob v2/erp/, mas do admin
      @Get('b') @RotaDoErpSemToken() semTokenForaDaLista() { return {} } // sem token, e não está na lista
    }
    @Controller('v2/admin/teste-ruim')
    class ErpForaDoCaminho {
      @Post('b') @RotaDoErp() doErpForaDoLugar() { return {} } // @RotaDoErp fora de v2/erp/
    }
    @Module({ imports: [DiscoveryModule], controllers: [ErpSemCarimbo, ErpForaDoCaminho] })
    class ModuloRuim {}

    const modulo = await Test.createTestingModule({ imports: [ModuloRuim] }).compile()
    const problemas = violacoesDoPadrao(listarRotas(modulo.get(DiscoveryService)))

    expect(problemas).toHaveLength(3)
    expect(problemas.join('\n')).toMatch(/ErpSemCarimbo\.deAdminSobOErp.*não é @RotaDoErp/)
    expect(problemas.join('\n')).toMatch(/ErpSemCarimbo\.semTokenForaDaLista.*carimbo: erp-sem-token/)
    expect(problemas.join('\n')).toMatch(/ErpForaDoCaminho\.doErpForaDoLugar.*não está sob v2\/erp/)
  })
})
