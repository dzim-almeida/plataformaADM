// ============================================================================
// Variáveis de ambiente do módulo de backup (decisão E-2 do dono, 20/12/2026).
//
// O módulo só DECLARA o formato das variáveis dele. Quem lê o process.env é a
// plataforma (plataforma/config/configuracao.ts), quando o app.module.ts lhe
// entrega esta "parte". No boot, o backup recebe SÓ estas variáveis, pelo
// token CONFIGURACAO_DO_BACKUP. Nomes, padrões e mensagens são os de antes.
// ============================================================================
import { z } from 'zod' // a biblioteca que confere o formato de cada valor
// O tipo da "parte da configuração" (o que a plataforma sabe conferir).
import type { ParteDaConfiguracao } from '../../plataforma/config/configuracao'
// "true"/"false" em texto → booleano de verdade (a mesma peça que a plataforma usa).
import { booleano } from '../../plataforma/config/variaveis'

// O formato esperado de cada variável do backup.
export const esquemaDoBackup = z.object({
  // Bucket do backup. Opcionais: sem eles, as rotas de backup respondem BACKUP_NAO_CONFIGURADO.
  BACKUP_S3_BUCKET: z.string().optional(),
  BACKUP_S3_ACCESS_KEY_ID: z.string().optional(),
  BACKUP_S3_SECRET_ACCESS_KEY: z.string().optional(),
  BACKUP_S3_ENDPOINT: z.string().optional(),
  BACKUP_S3_REGION: z.string().default('auto'),
  BACKUP_S3_PATH_STYLE: z.enum(['true', 'false', '']).optional(),
  // Tarefas agendadas do backup: desligadas até a virada (acordo do backup D-18).
  BACKUP_TAREFAS_ATIVAS: booleano,
  // Envios por dia por licença. Valor inválido derruba o boot (PLAT-01 §7 decisão 2).
  BACKUP_LIMITE_DIARIO: z.coerce
    .number({ error: 'BACKUP_LIMITE_DIARIO deve ser um número inteiro positivo' })
    .int('BACKUP_LIMITE_DIARIO deve ser um número inteiro positivo')
    .positive('BACKUP_LIMITE_DIARIO deve ser um número inteiro positivo')
    .default(4),
})

// O tipo das variáveis do backup, já conferidas (o que o token CONFIGURACAO_DO_BACKUP entrega).
export type ConfiguracaoDoBackup = z.infer<typeof esquemaDoBackup>

// O nome pelo qual as peças do backup pedem as variáveis dele ao Nest.
export const CONFIGURACAO_DO_BACKUP = Symbol('ConfiguracaoDoBackup')

// A parte que o app.module.ts entrega à plataforma: o token e o esquema (o backup não cruza variáveis).
export const configuracaoDoBackup: ParteDaConfiguracao<typeof esquemaDoBackup> = {
  token: CONFIGURACAO_DO_BACKUP, // onde as variáveis serão entregues
  esquema: esquemaDoBackup, //     o formato delas
}
