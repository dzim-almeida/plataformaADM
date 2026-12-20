// ============================================================================
// Simulação da rotina diária do backup (SPEC-04 §6.3).
//
//   npm run backup:simular --workspace=apps/api
//
// Sobe só o que o módulo de backup precisa (configuração, logs, banco), roda a
// rotina diária com simular: true e sai. NADA é apagado: o log mostra o que
// seria removido (REMOVERIA) e o que fica (MANTER). Usa o banco e o bucket do
// apps/api/.env — rode antes de ligar as tarefas no sistema novo, para conferir.
// Substitui o scripts/simular-limpeza-backup.ts do legado (que sai na SPEC-08).
// ============================================================================
import 'reflect-metadata' // precisa vir antes de qualquer decorator do Nest
import { Global, Module } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { AGENDADOR, type Agendador } from './plataforma/agendador/agendador'
import { BancoModule } from './plataforma/banco/banco.module'
import { ConfigModule } from './plataforma/config/config.module'
import { PARTES_DA_CONFIGURACAO } from './app.module' // as mesmas partes da configuração que a API confere no boot
import { LogsModule } from './plataforma/logs/logs.module'
import { BackupModule } from './modulos/backup/backup.module'
import { RotinaDiariaDoBackup } from './modulos/backup/aplicacao/tarefas/rotina-diaria'

// Agendador desligado: a simulação NÃO pode mexer nas agendas do pg-boss de verdade.
// (O módulo de backup pede um agendador para ligar/desligar as tarefas no boot; aqui ele não faz nada.)
const agendadorDesligado: Agendador = { registrar: async () => {}, remover: async () => {} }

@Global()
@Module({ providers: [{ provide: AGENDADOR, useValue: agendadorDesligado }], exports: [AGENDADOR] })
class SemAgendador {}

// "ConfigModule.com(...)": confere as variáveis como a API faz (plataforma + todos os módulos) e entrega ao backup só as dele.
@Module({ imports: [ConfigModule.com(PARTES_DA_CONFIGURACAO), LogsModule, BancoModule, SemAgendador, BackupModule] })
class ModuloDaSimulacao {}

async function simular() {
  // "Application context" = o Nest sem servidor HTTP: só os módulos e as dependências.
  const app = await NestFactory.createApplicationContext(ModuloDaSimulacao, { logger: false })
  try {
    await app.get(RotinaDiariaDoBackup).executar({ simular: true })
  } finally {
    await app.close() // fecha as conexões com o banco antes de sair
  }
}

simular().catch(erro => {
  console.error(erro instanceof Error ? erro.message : erro)
  process.exit(1)
})
