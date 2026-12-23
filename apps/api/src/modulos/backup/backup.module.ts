// ============================================================================
// Módulo Nest do backup (SPEC-03 §6.6 e SPEC-04): liga cada porta à
// implementação de verdade e monta os casos de uso e as tarefas agendadas.
//
// Os casos de uso são classes comuns (sem decorators do Nest): aqui eles são
// criados com "useFactory", recebendo as portas pelo "token" de cada uma.
// Um token é só um nome único (Symbol) pelo qual se pede uma interface ao Nest,
// já que interfaces do TypeScript não existem quando o código roda.
// ============================================================================
import { Module, type Provider } from '@nestjs/common'
import type { Logger } from 'pino'
import { BancoDeDados } from '../../plataforma/banco/banco-de-dados'
import { DiarioPino, LOGGER } from '../../plataforma/logs/logger' // o logger da API e o diário comum (pino), que recebe o nome do módulo (ADR-007)
import { casoDeUso } from '../../plataforma/montagem/caso-de-uso' // o atalho comum para registrar um caso de uso (ADR-007)
import type { Relogio } from '../../plataforma/nucleo/relogio' // a porta comum do relógio (ADR-007)
import { RelogioDoSistema } from '../../plataforma/tempo/relogio-do-sistema' // o relógio de verdade, único para todos os módulos (ADR-007)
// O módulo licenca (só pela porta da frente): de lá vem a leitura das licenças que o backup usa.
import { LEITURA_DA_LICENCA, LicencaModule, SERVIDOR_DA_LICENCA, type LeituraDaLicenca, type ServidorDaLicenca } from '../licenca'
import { BaixarPeloSuporte } from './aplicacao/baixar-pelo-suporte'
import { ConferirMaquina } from './aplicacao/licenca-do-servidor'
import { ConfirmarEnvio } from './aplicacao/confirmar-envio'
import { ConsultarStatus } from './aplicacao/consultar-status'
import { ListarEventos } from './aplicacao/listar-eventos'
import { MontarPainel } from './aplicacao/montar-painel'
import type { OpcoesDoBackup } from './aplicacao/portas'
// As variáveis de ambiente do backup (e só elas), entregues pela plataforma com este token (decisão E-2).
import { CONFIGURACAO_DO_BACKUP, type ConfiguracaoDoBackup } from './config'
import { SolicitarEnvio } from './aplicacao/solicitar-envio'
import { SolicitarRestauracao } from './aplicacao/solicitar-restauracao'
import { AplicarRetencao } from './aplicacao/tarefas/aplicar-retencao'
import { FecharEnviosPendurados } from './aplicacao/tarefas/fechar-envios-pendurados'
import { RemoverOrfaos } from './aplicacao/tarefas/remover-orfaos'
import { RotacionarCiclos } from './aplicacao/tarefas/rotacionar-ciclos'
import { RotinaDiariaDoBackup } from './aplicacao/tarefas/rotina-diaria'
import { VerificarIntegridade } from './aplicacao/tarefas/verificar-integridade'
import { BackupsController } from './http/backups.controller'
import { ErpBackupsController } from './http/erp-backups.controller'
import { MaquinaNaoRevogadaGuard } from './http/maquina-nao-revogada.guard'
import { ArmazenamentoR2 } from './infra/armazenamento-r2'
import { BackupRepositorioSql } from './infra/legado/backup-repositorio-sql'
import { LicencasDoBackupSql } from './infra/legado/licencas-do-backup-sql'
import { RegistroDeAuditoriaSql } from './infra/legado/registro-de-auditoria-sql'
import { TarefasAgendadasDoBackup } from './infra/tarefas-agendadas'
// Os tokens das portas do backup (um Symbol por porta), todos em tokens.ts.
import {
  ARMAZENAMENTO_NA_NUVEM, BACKUP_REPOSITORIO, DIARIO, LICENCAS_DO_BACKUP, OPCOES_DO_BACKUP, REGISTRO_DE_AUDITORIA, RELOGIO,
} from './tokens'

// As portas → implementações de verdade (os testes trocam estas por versões em memória).
const portas: Provider[] = [
  { provide: RELOGIO, useClass: RelogioDoSistema },
  { provide: BACKUP_REPOSITORIO, useFactory: (banco: BancoDeDados) => new BackupRepositorioSql(banco), inject: [BancoDeDados] },
  // As licenças do backup: os fatos e a gravação do servidor vêm do módulo licenca (licença SPEC-02);
  // o banco serve só para o nome e o e-mail do cliente.
  {
    provide: LICENCAS_DO_BACKUP,
    useFactory: (banco: BancoDeDados, leitura: LeituraDaLicenca, servidor: ServidorDaLicenca) => new LicencasDoBackupSql(banco, leitura, servidor),
    inject: [BancoDeDados, LEITURA_DA_LICENCA, SERVIDOR_DA_LICENCA],
  },
  {
    provide: REGISTRO_DE_AUDITORIA,
    useFactory: (banco: BancoDeDados, relogio: Relogio, logger: Logger) => new RegistroDeAuditoriaSql(banco, relogio, logger),
    inject: [BancoDeDados, RELOGIO, LOGGER],
  },
  {
    provide: ARMAZENAMENTO_NA_NUVEM,
    useFactory: (config: ConfiguracaoDoBackup, logger: Logger, relogio: Relogio) => new ArmazenamentoR2(config, logger, relogio), // o bucket vem das variáveis do backup
    inject: [CONFIGURACAO_DO_BACKUP, LOGGER, RELOGIO], // só as variáveis do backup, não a configuração inteira
  },
  // O diário das tarefas escreve no log da API (pino).
  // "'backup'" é o nome do módulo que o DiarioPino carimba em toda linha ({ modulo: 'backup' }, como antes).
  { provide: DIARIO, useFactory: (logger: Logger) => new DiarioPino(logger, 'backup'), inject: [LOGGER] },
  {
    provide: OPCOES_DO_BACKUP,
    useFactory: (config: ConfiguracaoDoBackup): OpcoesDoBackup => ({ limiteDiario: config.BACKUP_LIMITE_DIARIO }), // o limite de envios por dia
    inject: [CONFIGURACAO_DO_BACKUP], // só as variáveis do backup
  },
]

// Os casos de uso, cada um com as portas que o construtor dele pede.
const casosDeUso: Provider[] = [
  casoDeUso(ConferirMaquina, [LICENCAS_DO_BACKUP]),
  casoDeUso(ConsultarStatus, [LICENCAS_DO_BACKUP, BACKUP_REPOSITORIO, RELOGIO, OPCOES_DO_BACKUP]),
  casoDeUso(SolicitarEnvio, [LICENCAS_DO_BACKUP, BACKUP_REPOSITORIO, ARMAZENAMENTO_NA_NUVEM, RELOGIO, OPCOES_DO_BACKUP]),
  casoDeUso(ConfirmarEnvio, [BACKUP_REPOSITORIO, ARMAZENAMENTO_NA_NUVEM, RELOGIO]),
  casoDeUso(SolicitarRestauracao, [LICENCAS_DO_BACKUP, BACKUP_REPOSITORIO, ARMAZENAMENTO_NA_NUVEM, RELOGIO, DIARIO]),
  casoDeUso(MontarPainel, [LICENCAS_DO_BACKUP, BACKUP_REPOSITORIO, RELOGIO]),
  casoDeUso(ListarEventos, [LICENCAS_DO_BACKUP, BACKUP_REPOSITORIO]),
  casoDeUso(BaixarPeloSuporte, [LICENCAS_DO_BACKUP, BACKUP_REPOSITORIO, ARMAZENAMENTO_NA_NUVEM, REGISTRO_DE_AUDITORIA, RELOGIO]),
]

// As tarefas de manutenção (SPEC-04): as 5 limpezas, a rotina diária que roda 4 delas em ordem,
// e quem liga ou desliga as agendas no boot.
const tarefas: Provider[] = [
  casoDeUso(FecharEnviosPendurados, [BACKUP_REPOSITORIO, RELOGIO, DIARIO]),
  casoDeUso(VerificarIntegridade, [BACKUP_REPOSITORIO, ARMAZENAMENTO_NA_NUVEM, DIARIO]),
  casoDeUso(RotacionarCiclos, [BACKUP_REPOSITORIO, ARMAZENAMENTO_NA_NUVEM, RELOGIO, DIARIO]),
  casoDeUso(AplicarRetencao, [BACKUP_REPOSITORIO, LICENCAS_DO_BACKUP, ARMAZENAMENTO_NA_NUVEM, RELOGIO, DIARIO]),
  casoDeUso(RemoverOrfaos, [LICENCAS_DO_BACKUP, ARMAZENAMENTO_NA_NUVEM, DIARIO]),
  casoDeUso(RotinaDiariaDoBackup, [VerificarIntegridade, RotacionarCiclos, AplicarRetencao, RemoverOrfaos, DIARIO]),
  TarefasAgendadasDoBackup,
]

// O que outros módulos (o legado-erp, na SPEC-05) podem pedir ao Nest.
const exportados = [ConferirMaquina, ConsultarStatus, SolicitarEnvio, ConfirmarEnvio, SolicitarRestauracao, MontarPainel, ListarEventos, BaixarPeloSuporte, MaquinaNaoRevogadaGuard]

@Module({
  // O LicencaModule entrega o LEITURA_DA_LICENCA pedido acima.
  imports: [LicencaModule],
  controllers: [ErpBackupsController, BackupsController],
  providers: [...portas, ...casosDeUso, ...tarefas, MaquinaNaoRevogadaGuard],
  exports: exportados,
})
export class BackupModule {}
