// Módulo raiz: junta a plataforma (infraestrutura) e os módulos de negócio.
import { Module } from '@nestjs/common'
import { BackupModule, configuracaoDoBackup } from './modulos/backup'
import { FiscalModule, configuracaoDoFiscal } from './modulos/fiscal'
import { LegadoErpModule } from './modulos/legado-erp'
// O módulo licenca: os dados da licença (ainda nas tabelas do legado) e o guard global das rotas /v2 do ERP.
// O LicencaDoErpModule tem as rotas do próprio ERP (conectar, validar, heartbeat), desligadas por padrão.
import { LicencaDoErpModule, LicencaModule, configuracaoDaLicenca } from './modulos/licenca'
import { AgendadorModule } from './plataforma/agendador/agendador'
import { BancoModule } from './plataforma/banco/banco.module'
import { ConfigModule } from './plataforma/config/config.module'
import type { ParteDaConfiguracao } from './plataforma/config/configuracao' // o tipo de uma parte da configuração
import { HttpModule } from './plataforma/http/http.module'
import { LogsModule } from './plataforma/logs/logs.module'
import { SaudeModule } from './plataforma/saude/saude.module'
import { SegurancaModule } from './plataforma/seguranca/seguranca.module'

// As variáveis de ambiente de cada módulo (decisão E-2 do dono): cada módulo declara o esquema dele,
// e é AQUI, fora da plataforma, que as partes se juntam. A ordem é a das mensagens de erro no boot
// (primeiro as da plataforma, depois backup, fiscal e licença).
// O main.ts e a simulação do backup usam esta mesma lista, para conferir tudo igual.
export const PARTES_DA_CONFIGURACAO: readonly ParteDaConfiguracao[] = [configuracaoDoBackup, configuracaoDoFiscal, configuracaoDaLicenca]

@Module({
  // A ORDEM importa: os guards globais rodam na ordem desta lista. O SegurancaModule (token e versão do ERP) vem antes
  // do LicencaModule, porque o guard da licença precisa saber quem está chamando (req.erp). Um teste confere isso.
  // "ConfigModule.com(...)": a plataforma confere tudo no boot e entrega a cada módulo só as variáveis dele.
  imports: [ConfigModule.com(PARTES_DA_CONFIGURACAO), LogsModule, BancoModule, AgendadorModule, HttpModule, SegurancaModule, SaudeModule, LicencaModule, LicencaDoErpModule, BackupModule, FiscalModule, LegadoErpModule],
})
export class AppModule {}
