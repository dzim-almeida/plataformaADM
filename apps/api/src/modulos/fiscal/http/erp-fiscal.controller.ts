// ============================================================================
// GET /v2/erp/fiscal/config (fiscal FIS-09 §4.2): "o fiscal desta loja está pronto?".
//
// Rota BARATA: lê só a ficha local da licença (sem chamar a NotaBig), então o ERP pode
// chamá-la sempre que abre a tela. NÃO exige o módulo NFE (por isso não tem @ExigeModulo): quem ainda
// não emite é quem mais precisa saber por quê (como o /consumo do legado). Máquina revogada, status e
// vencimento são conferidos pelo guard global da licença (licença SPEC-03).
// ============================================================================
import { Controller, Get } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { RespostaV2 } from '../../../plataforma/http/openapi'
import { LicencaDoErp, RotaDoErp, type LicencaDoToken } from '../../../plataforma/seguranca/decorators'
import { ConsultarConfigFiscal } from '../aplicacao/erp/consultar-config-fiscal'
import { LerEmitenteDaFicha } from '../aplicacao/erp/ler-emitente-da-ficha'
import { respostaDaConfigDoErp } from './esquemas'
import { ErrosDaRota } from './respostas-de-erro'

@ApiTags('fiscal (ERP)')
@Controller('v2/erp/fiscal')
export class ErpFiscalController {
  constructor(
    private readonly lerEmitente: LerEmitenteDaFicha,
    private readonly consultarConfig: ConsultarConfigFiscal,
  ) {}

  @Get('config')
  @RotaDoErp() // token RS256 da licença + X-ERP-Versao
  @RespostaV2(respostaDaConfigDoErp, 'ConfigFiscalDoErp')
  @ErrosDaRota({ 401: 'LICENCA_HWID_REVOGADO', 404: 'LICENCA_NAO_ENCONTRADA' })
  async config(@LicencaDoErp() licenca: LicencaDoToken) {
    // Lê a licença com a ficha (que pode não existir ainda) e deixa o caso de uso montar a resposta com as pendências.
    return this.consultarConfig.executar({ licenca: await this.lerEmitente.licencaDe(licenca.licencaId) })
  }
}
