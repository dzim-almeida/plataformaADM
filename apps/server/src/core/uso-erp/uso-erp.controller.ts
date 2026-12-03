/**
 * ============================================================================
 * NOME DO ARQUIVO: uso-erp.controller.ts
 * MÓDULO: USO DO ERP (pré-requisito 1 do plano de refatoração)
 * ============================================================================
 * O QUE ESTE ARQUIVO FAZ:
 * Expõe a contagem de uso do ERP para o admin: `GET /uso-erp`.
 * Só leitura. Mostra o total desde o último reinício da API.
 * ============================================================================
 */
import { Controller, Get, Inject } from '@nestjs/common'
import { Roles } from '../decorators/roles.decorator'
import { UsoErpService } from './uso-erp.service'

/// Rota do PAINEL: exige token de admin (AuthGuard global + `@Roles`).
@Roles('ADMIN')
@Controller('uso-erp')
export class UsoErpController {
  // `@Inject` explícito pelo mesmo motivo do middleware (testes com tsx).
  constructor(@Inject(UsoErpService) private readonly uso: UsoErpService) {}

  /// Devolve a foto da contagem: por versão, por rota e por licença.
  @Get()
  retrato() {
    return this.uso.retrato()
  }
}
