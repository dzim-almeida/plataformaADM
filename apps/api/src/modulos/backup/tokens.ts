// ============================================================================
// Os "tokens" das portas do backup, todos num lugar só (fase 3 da refatoração).
//
// Um token é só um nome único (Symbol) pelo qual se pede uma interface ao Nest:
// as interfaces do TypeScript somem quando o código roda, então o Nest precisa
// de outro "nome" para saber o que entregar.
//
// Antes eles moravam em backup.module.ts (e o DIARIO em infra/tarefas-agendadas.ts).
// Separados aqui, a infra e os testes importam o token sem puxar o módulo Nest
// inteiro (e sem import circular entre o módulo e a infra).
// ============================================================================

// O repositório dos envios de backup (tabela "backup" do legado).
export const BACKUP_REPOSITORIO = Symbol('BackupRepositorio')
// A leitura das licenças que o backup usa (situação, servidor, máquinas revogadas).
export const LICENCAS_DO_BACKUP = Symbol('LicencasDoBackup')
// O bucket na nuvem (Cloudflare R2): gera links de envio e de download e apaga arquivos.
export const ARMAZENAMENTO_NA_NUVEM = Symbol('ArmazenamentoNaNuvem')
// O registro de auditoria (quem baixou o backup pelo suporte, e quando).
export const REGISTRO_DE_AUDITORIA = Symbol('RegistroDeAuditoria')
// O relógio (porta Relogio de plataforma/nucleo/): nos testes entra um relógio parado.
export const RELOGIO = Symbol('Relogio')
// As opções do backup lidas da configuração (ex.: o limite diário de envios).
export const OPCOES_DO_BACKUP = Symbol('OpcoesDoBackup')
// O diário (porta Diario de plataforma/nucleo/): o log das tarefas e dos casos de uso.
export const DIARIO = Symbol('Diario')
