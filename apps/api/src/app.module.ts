// Módulo raiz: junta a plataforma (infraestrutura) e, nas próximas specs, os módulos de negócio.
import { Module } from '@nestjs/common'
import { BancoModule } from './plataforma/banco/banco.module'
import { ConfigModule } from './plataforma/config/config.module'
import { LogsModule } from './plataforma/logs/logs.module'

@Module({
  imports: [ConfigModule, LogsModule, BancoModule],
})
export class AppModule {}
