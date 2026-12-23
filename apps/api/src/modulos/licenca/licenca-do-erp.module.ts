// ============================================================================
// Módulo Nest das rotas do ERP na licença: conectar, validar, heartbeat e encerrar (licença SPEC-07), e das duas
// tarefas agendadas (SPEC-09).
//
// Fica separado do licenca.module.ts de propósito. O fiscal e o backup importam aquele só para LER a licença; se
// tudo morasse lá, eles passariam a depender da chave privada e das variáveis novas. Assim, com as rotas
// desligadas, a emissão de nota sobe exatamente como antes.
// ============================================================================
import { Module, type Provider } from '@nestjs/common'
import type { Logger } from 'pino' // só o tipo do logger
import { BancoDeDados } from '../../plataforma/banco/banco-de-dados'
import { UNIDADE_DE_TRABALHO } from '../../plataforma/banco/unidade-de-trabalho'
import { CONFIGURACAO, type Configuracao } from '../../plataforma/config/configuracao'
import { DiarioPino, LOGGER } from '../../plataforma/logs/logger'
import { casoDeUso } from '../../plataforma/montagem/caso-de-uso'
import { ConectarErp } from './aplicacao/conectar-erp'
import { DesconectarErp } from './aplicacao/desconectar-erp'
import { ObterChavePublica } from './aplicacao/obter-chave-publica'
import type { LeituraDaLicenca } from './aplicacao/portas/leitura-da-licenca'
import { RegistrarHeartbeat } from './aplicacao/registrar-heartbeat'
import { LimparSessoesMortas } from './aplicacao/tarefas/limpar-sessoes-mortas'
import { MarcarLicencasVencidas } from './aplicacao/tarefas/marcar-licencas-vencidas'
import { ValidarLicenca } from './aplicacao/validar-licenca'
import { CONFIGURACAO_DA_LICENCA, type ConfiguracaoDaLicenca } from './config'
import { ErpLicencaController } from './http/erp-licenca.controller'
import { RotasDaLicencaLigadas } from './http/rotas-ligadas.interceptor'
import { AssinadorRs256 } from './infra/assinador-rs256'
import { FonteDeBytesCripto } from './infra/fonte-de-bytes-cripto'
import { LicencasDoErpSql } from './infra/legado/licencas-do-erp-sql'
import { TarefasAgendadasDaLicenca } from './infra/tarefas-agendadas'
import { LEITURA_DA_LICENCA, LicencaModule } from './licenca.module'
import { ASSINADOR_DE_TOKEN, DIARIO, FONTE_DE_BYTES, LICENCAS_DO_ERP, RELOGIO } from './tokens'

// As portas: quem pedir o token (à esquerda) recebe a implementação (à direita).
const portas: Provider[] = [
  { provide: LICENCAS_DO_ERP, useFactory: (banco: BancoDeDados, leitura: LeituraDaLicenca) => new LicencasDoErpSql(banco, leitura), inject: [BancoDeDados, LEITURA_DA_LICENCA] },
  {
    provide: ASSINADOR_DE_TOKEN,
    // Rotas desligadas → nem olha a chave privada (null): uma chave errada no .env não derruba a API à toa.
    useFactory: (config: ConfiguracaoDaLicenca, plataforma: Pick<Configuracao, 'licencaChavePublicaPem'>) =>
      new AssinadorRs256(config.LICENCA_ROTAS_ATIVAS ? (config.LICENCA_PRIVATE_KEY ?? null) : null, plataforma.licencaChavePublicaPem),
    inject: [CONFIGURACAO_DA_LICENCA, CONFIGURACAO],
  },
  { provide: FONTE_DE_BYTES, useClass: FonteDeBytesCripto },
  { provide: DIARIO, useFactory: (logger: Logger) => new DiarioPino(logger, 'licenca'), inject: [LOGGER] },
]

// Os casos de uso, cada um com as portas que o construtor dele pede (a ordem importa).
const casosDeUso: Provider[] = [
  casoDeUso(ConectarErp, [LICENCAS_DO_ERP, ASSINADOR_DE_TOKEN, RELOGIO, UNIDADE_DE_TRABALHO]),
  casoDeUso(ValidarLicenca, [LICENCAS_DO_ERP, ASSINADOR_DE_TOKEN, RELOGIO, UNIDADE_DE_TRABALHO]),
  casoDeUso(RegistrarHeartbeat, [LICENCAS_DO_ERP, RELOGIO, UNIDADE_DE_TRABALHO]),
  casoDeUso(DesconectarErp, [LICENCAS_DO_ERP, RELOGIO, UNIDADE_DE_TRABALHO]),
  casoDeUso(ObterChavePublica, [ASSINADOR_DE_TOKEN]),
  casoDeUso(MarcarLicencasVencidas, [LICENCAS_DO_ERP, RELOGIO, UNIDADE_DE_TRABALHO, DIARIO]),
  casoDeUso(LimparSessoesMortas, [LICENCAS_DO_ERP, RELOGIO, UNIDADE_DE_TRABALHO, DIARIO]),
]

@Module({
  imports: [LicencaModule], // entrega a leitura da licença e o relógio
  controllers: [ErpLicencaController],
  providers: [...portas, ...casosDeUso, RotasDaLicencaLigadas, TarefasAgendadasDaLicenca],
  // O legado-erp atende as rotas ANTIGAS com estes mesmos casos de uso (SPEC-08).
  exports: [ConectarErp, ValidarLicenca, RegistrarHeartbeat, DesconectarErp, ObterChavePublica],
})
export class LicencaDoErpModule {}
