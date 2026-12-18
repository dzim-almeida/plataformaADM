// Módulo raiz: junta a plataforma (infraestrutura) e os módulos de negócio.
import { Module } from '@nestjs/common'
import { BackupModule } from './modulos/backup'
import { FiscalModule } from './modulos/fiscal'
import { LegadoErpModule } from './modulos/legado-erp'
// O módulo licenca (embrião da fase 2: por enquanto só leitura das tabelas do legado).
import { LicencaModule } from './modulos/licenca'
import { AgendadorModule } from './plataforma/agendador/agendador.module'
import { BancoModule } from './plataforma/banco/banco.module'
import { ConfigModule } from './plataforma/config/config.module'
import { HttpModule } from './plataforma/http/http.module'
import { LogsModule } from './plataforma/logs/logs.module'
import { SaudeModule } from './plataforma/saude/saude.module'
import { SegurancaModule } from './plataforma/seguranca/seguranca.module'

@Module({
  imports: [ConfigModule, LogsModule, BancoModule, AgendadorModule, HttpModule, SegurancaModule, SaudeModule, LicencaModule, BackupModule, FiscalModule, LegadoErpModule],
})
export class AppModule {}
