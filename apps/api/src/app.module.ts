// Módulo raiz: junta a plataforma (infraestrutura) e, nas próximas specs, os módulos de negócio.
import { Module } from '@nestjs/common'
import { AgendadorModule } from './plataforma/agendador/agendador.module'
import { BancoModule } from './plataforma/banco/banco.module'
import { ConfigModule } from './plataforma/config/config.module'
import { HttpModule } from './plataforma/http/http.module'
import { LogsModule } from './plataforma/logs/logs.module'
import { SaudeModule } from './plataforma/saude/saude.module'
import { SegurancaModule } from './plataforma/seguranca/seguranca.module'

@Module({
  imports: [ConfigModule, LogsModule, BancoModule, AgendadorModule, HttpModule, SegurancaModule, SaudeModule],
})
export class AppModule {}
