// ============================================================================
// "As rotas da licença estão ligadas neste servidor?" (licença SPEC-07 §4 e §7).
//
// Um "interceptor" roda em volta da rota: depois dos guards (token e licença) e ANTES da validação do corpo e do
// controller. Com LICENCA_ROTAS_ATIVAS=false, nada da rota chega a rodar. Vai na CLASSE do controller, para uma
// rota nova não nascer sem a conferência.
// ============================================================================
import { Inject, Injectable, type CallHandler, type ExecutionContext, type NestInterceptor } from '@nestjs/common'
import { ErroDeNegocio } from '../../../plataforma/erros/erro-de-negocio'
import { CONFIGURACAO_DA_LICENCA, type ConfiguracaoDaLicenca } from '../config'

@Injectable()
export class RotasDaLicencaLigadas implements NestInterceptor {
  constructor(@Inject(CONFIGURACAO_DA_LICENCA) private readonly config: ConfiguracaoDaLicenca) {}

  intercept(_contexto: ExecutionContext, proximo: CallHandler) {
    // INDISPONIVEL vira 503: "este servidor não atende isto agora".
    if (!this.config.LICENCA_ROTAS_ATIVAS)
      throw new ErroDeNegocio('LICENCA_ROTAS_DESLIGADAS', 'Rotas de licença desligadas neste servidor.', 'INDISPONIVEL')
    return proximo.handle() // ligadas: segue para a rota
  }
}
