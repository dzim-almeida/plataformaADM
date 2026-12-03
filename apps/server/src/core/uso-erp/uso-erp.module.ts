/**
 * ============================================================================
 * NOME DO ARQUIVO: uso-erp.module.ts
 * MÓDULO: USO DO ERP (pré-requisito 1 do plano de refatoração)
 * ============================================================================
 * O QUE ESTE ARQUIVO FAZ:
 * Junta as três peças (service, middleware e controller) e liga o middleware
 * em TODAS as rotas. O próprio middleware decide o que é do ERP; assim, uma
 * rota nova em `/erp/...` é contada sem ninguém lembrar de registrá-la aqui.
 * ============================================================================
 */
import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common'
import { UsoErpController } from './uso-erp.controller'
import { UsoErpMiddleware } from './uso-erp.middleware'
import { UsoErpService } from './uso-erp.service'

@Module({
  controllers: [UsoErpController],
  providers:   [UsoErpService],
})
export class UsoErpModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    // '*' = todas as rotas da API.
    consumer.apply(UsoErpMiddleware).forRoutes('*')
  }
}
