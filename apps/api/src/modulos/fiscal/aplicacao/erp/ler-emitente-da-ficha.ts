// ============================================================================
// Caso de uso: "quem é o emitente desta licença?" nas rotas /v2 do ERP (licença SPEC-03, D10).
//
// O ERP NÃO escolhe o emitente: a licença vem do token, e o CNPJ e o ambiente vêm da ficha
// fiscal do cliente dela. Aqui só se LÊ a ficha: máquina, status, vencimento e módulo já foram
// conferidos pelo guard global da licença, antes de o controller rodar.
// (As rotas antigas continuam com o ResolverEmitente, que confere tudo, até a licença SPEC-15.)
// ============================================================================
// O erro 404 da licença, pela porta da frente do módulo: o mesmo código e texto que o guard usa.
import { licencaNaoEncontrada } from '../../../licenca'
import type { LicencaFiscal } from '../../dominio/direito-fiscal'
import { empresaFiscalNaoConfigurada } from '../../dominio/erros'
import type { LicencasDoFiscal } from '../portas/loja-no-legado'

// O emitente pronto para usar: aqui o CNPJ e o ambiente estão SEMPRE preenchidos.
export type EmitenteDaFicha = { licencaId: string; cnpj: string; ambiente: number }

export class LerEmitenteDaFicha {
  // A porta chega pelo construtor: o caso de uso não sabe que por trás dela há SQL.
  constructor(private readonly licencas: LicencasDoFiscal) {}

  // As rotas de nota usam este: sem ficha não há CNPJ, então não há como emitir (409).
  async executar(licencaId: string): Promise<EmitenteDaFicha> {
    const { empresa } = await this.licencaDe(licencaId) // pega só o campo "empresa" (a ficha)
    if (empresa === null) throw empresaFiscalNaoConfigurada()
    return { licencaId, cnpj: empresa.cnpj, ambiente: empresa.ambiente }
  }

  // A rota de config usa este: devolve a licença com a ficha, ou com "empresa: null" se ela ainda não existe.
  async licencaDe(licencaId: string): Promise<LicencaFiscal> {
    const licenca = await this.licencas.porId(licencaId)
    // O guard já conferiu que ela existe, mas com fatos de até 30 segundos atrás: pode ter sido apagada nesse meio tempo.
    if (licenca === null) throw licencaNaoEncontrada()
    return licenca
  }
}
