// ============================================================================
// Módulo legado-erp: atende as rotas ANTIGAS (/erp/*, /backups...) com os casos
// de uso dos módulos novos, respondendo exatamente como o legado. Nasce com o
// backup (BKP-05); o fiscal entra na FIS-13 e a licença na SPEC-08 dela. Cada fase acrescenta os controllers do seu assunto.
// Ninguém importa este módulo além do app.module.ts (regra de fronteira 6).
// ============================================================================
import { Module } from '@nestjs/common'
import { BackupModule } from '../backup'
import { FiscalModule } from '../fiscal'
import { LicencaDoErpModule, LicencaModule } from '../licenca'
import { LOGGER, DiarioPino } from '../../plataforma/logs/logger'
import type { Logger } from 'pino' // só o tipo do logger
import { BackupsLegadoController } from './backup/backups-legado.controller'
import { ErpBackupLegadoController } from './backup/erp-backup-legado.controller'
import { ArquivoLegadoController } from './fiscal/arquivo-legado.controller'
import { ConfigLegadoController } from './fiscal/config-legado.controller'
import { NaoSuportadoLegadoController } from './fiscal/nao-suportado-legado.controller'
import { NfeLegadoController } from './fiscal/nfe-legado.controller'
import { ErpLicencaLegadoController } from './licenca/erp-licenca-legado.controller'
import { LicencaErpLegadoController } from './licenca/licenca-erp-legado.controller'
import { DIARIO_DA_LICENCA_LEGADA, RotasAntigasDaLicenca } from './licenca/rotas-antigas-da-licenca'

@Module({
  imports: [
    BackupModule, // traz os casos de uso e o guard que o index.ts do backup exporta
    FiscalModule, // traz os casos de uso da ponte e o guard do fiscal (FIS-13)
    LicencaModule, LicencaDoErpModule, // a leitura da licença e os casos de uso do ERP (licença SPEC-08)
  ],
  controllers: [
    ErpBackupLegadoController, BackupsLegadoController,
    // Fiscal (FIS-13): as rotas antigas /erp/fiscal/*.
    NfeLegadoController, ConfigLegadoController, NaoSuportadoLegadoController, ArquivoLegadoController,
    // Licença (SPEC-08): /erp/{conectar,validar,heartbeat,desconectar,chave-publica} e as gêmeas em /licenca/*.
    ErpLicencaLegadoController, LicencaErpLegadoController,
  ],
  providers: [
    RotasAntigasDaLicenca, // o que os dois controllers da licença têm em comum
    { provide: DIARIO_DA_LICENCA_LEGADA, useFactory: (logger: Logger) => new DiarioPino(logger, 'licenca'), inject: [LOGGER] },
  ],
})
export class LegadoErpModule {}
