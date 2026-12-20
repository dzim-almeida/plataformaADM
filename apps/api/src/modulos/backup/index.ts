// ============================================================================
// A porta da frente do módulo backup (SPEC-03 §6.6).
// Só o que outros módulos (e o legado-erp) podem usar. Entidades, portas,
// repositórios e controllers NÃO saem daqui.
// ============================================================================

// O módulo Nest, para o app.module.ts registrar.
export { BackupModule } from './backup.module'
// A parte da configuração do backup: o app.module.ts a entrega à plataforma, que confere as variáveis no boot (decisão E-2).
export { configuracaoDoBackup } from './config'
// Casos de uso que o legado-erp chama para atender as rotas antigas (SPEC-05), e os tipos das respostas.
export {
  ConsultarStatus, SolicitarEnvio, ConfirmarEnvio, SolicitarRestauracao, MontarPainel, ListarEventos, BaixarPeloSuporte,
  type StatusDoBackup, type PedidoDeEnvio, type RespostaDoEnvio, type RespostaDaConfirmacao, type RespostaDaRestauracao,
  type PainelDeBackups, type EventosDoBackup, type DownloadDoSuporte,
} from './aplicacao'
// O guard da máquina revogada, para as rotas antigas do ERP.
export { MaquinaNaoRevogadaGuard } from './http/maquina-nao-revogada.guard'
