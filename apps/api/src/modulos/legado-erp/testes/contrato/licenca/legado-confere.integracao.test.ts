// ============================================================================
// Contrato da licença: o LEGADO responde igual às gravações (licença SPEC-04 §10).
// É também o teste que GRAVA o gabarito:
//
//   GRAVAR_CONTRATOS=1 npx vitest run --project integracao src/modulos/legado-erp/testes/contrato/licenca
//
// Gravar só quando o legado mudar DE PROPÓSITO, com aprovação do usuário.
// ============================================================================
import '../../../../../../testes/contrato/chaves-de-teste' // 1º: as chaves de teste entram no ambiente antes do legado carregar
import { describe, it, expect, beforeAll, afterAll, inject } from 'vitest'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { INestApplication } from '@nestjs/common'
import { chavesDeTeste } from '../../../../../../testes/contrato/chaves-de-teste'
import { importarDoLegado, subirLegadoEmMemoria } from '../../../../../../testes/contrato/subir-legado'
import { abrirBancoDeTeste, gravando, verificarCenario } from '../../../../../../testes/contrato/gravar'
import { criarBancoDoContrato, prepararPrismaDoLegado } from '../backup/banco-do-contrato'
import { semearCatalogo } from './banco-do-contrato'
import { CORINGA_DA_CHAVE_PUBLICA, MOMENTO, montarCenarios } from './cenarios'
import { emailFalso, loginFalso, stripeFalso } from './servicos-falsos'

// O cliente de e-mail do legado exige uma chave só para o arquivo carregar. FALSA: nada é enviado.
process.env.RESEND_API_KEY = 're_teste_nao_envia'

const cenarios = montarCenarios()

let app: INestApplication
let url: string
let banco: ReturnType<typeof abrirBancoDeTeste>
let apagarBanco: () => Promise<void>
let fecharPrisma: () => Promise<void>

beforeAll(async () => {
  // Um banco só destes cenários. O Prisma do legado lê DATABASE_URL quando é carregado: por isso a
  // variável muda ANTES de qualquer import do legado (todos abaixo são dinâmicos).
  const criado = await criarBancoDoContrato(inject('urlDoBancoDeTeste'))
  apagarBanco = criado.apagar
  process.env.DATABASE_URL = criado.url
  fecharPrisma = (await prepararPrismaDoLegado(criado.url)).fechar
  banco = abrirBancoDeTeste(criado.url)
  await semearCatalogo(banco) // antes da primeira chamada: o legado guarda os módulos-base na memória

  const { ErpLicencaController } = await importarDoLegado('features/erp/erp-licenca.controller')
  const { DispositivoController } = await importarDoLegado('features/dispositivos/dispositivo.controller')
  const { DispositivoService } = await importarDoLegado('features/dispositivos/dispositivo.service')
  const { ErpAuthService } = await importarDoLegado('features/erp/erp-auth.service')
  const { EmailService } = await importarDoLegado('core/email/email.service')
  const { StripeService } = await importarDoLegado('common/stripe/stripe.service')
  // O serviço da licença é o DE VERDADE, então o guard opcional do heartbeat também é: nada é trocado.
  ;({ app, url } = await subirLegadoEmMemoria({
    controllers: [ErpLicencaController, DispositivoController],
    providers: [
      DispositivoService,
      { provide: EmailService, useValue: emailFalso },
      { provide: StripeService, useValue: stripeFalso },
      { provide: ErpAuthService, useValue: loginFalso },
    ],
  }))
}, 120_000)

afterAll(async () => {
  await app?.close()
  await banco?.fechar()
  await fecharPrisma?.() // fecha as conexões do legado antes de apagar o banco
  await apagarBanco?.()
})

describe('contrato da licença: o legado responde igual às gravações', () => {
  it('são 49 cenários (40 em /erp/* e 9 gêmeas em /licenca/*), com nomes de arquivo únicos', () => {
    expect(cenarios.filter(c => c.requisicao.caminho.startsWith('/erp/'))).toHaveLength(40)
    expect(cenarios.filter(c => c.requisicao.caminho.startsWith('/licenca/'))).toHaveLength(9)
    expect(new Set(cenarios.map(c => c.arquivo)).size).toBe(49)
  })

  // it.each: um teste por cenário.
  it.each(cenarios.map(c => [c.arquivo, c] as const))('legado responde igual à gravação %s', async (_nome, cenario) => {
    const diferencas = await verificarCenario({ url, banco, pasta: __dirname, cenario, momento: MOMENTO })
    if (gravando()) {
      // A chave pública (sorteada a cada rodada) vira coringa no arquivo recém-gravado.
      // JSON.stringify(...).slice(1, -1): a chave do jeito que ela aparece dentro do JSON (com "\n" escrito).
      const arquivo = join(__dirname, `${cenario.arquivo}.json`)
      const chaveNoJson = JSON.stringify(chavesDeTeste.publicKey).slice(1, -1)
      writeFileSync(arquivo, readFileSync(arquivo, 'utf8').replaceAll(chaveNoJson, CORINGA_DA_CHAVE_PUBLICA))
    }
    expect(diferencas).toEqual([]) // lista vazia = respondeu igual (ou acabou de gravar)
  })
})
