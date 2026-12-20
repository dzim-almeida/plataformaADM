// Testes das variáveis de ambiente do backup (PLAT-01 §10.1; decisão E-2: o esquema mora no módulo).
// Cada teste monta um "ambiente" falso (um objeto como o process.env) e confere o que o backup recebe.
import { describe, it, expect } from 'vitest'
import { lerConfiguracao, lerConfiguracaoCompleta } from '../../../plataforma/config/configuracao'
import { ambienteValido } from '../../../plataforma/config/testes/apoio' // um ambiente da plataforma completo e válido
import { configuracaoDoBackup } from '../config'

// Lê o ambiente como o boot faz (plataforma + backup) e devolve só as variáveis do backup.
const lerBackup = (ambiente: NodeJS.ProcessEnv) => lerConfiguracaoCompleta([configuracaoDoBackup], ambiente).daParte(configuracaoDoBackup)

describe('configuração do backup', () => {
  it('1. sem variáveis do backup: tarefas desligadas, limite 4, região auto', () => {
    const config = lerBackup(ambienteValido())
    expect(config.BACKUP_TAREFAS_ATIVAS).toBe(false)
    expect(config.BACKUP_LIMITE_DIARIO).toBe(4)
    expect(config.BACKUP_S3_REGION).toBe('auto')
  })

  it('2. BACKUP_LIMITE_DIARIO inválido derruba; ausente vale 4', () => {
    expect(() => lerConfiguracao([configuracaoDoBackup], { ...ambienteValido(), BACKUP_LIMITE_DIARIO: 'abc' })).toThrow(/BACKUP_LIMITE_DIARIO/)
    expect(lerBackup(ambienteValido()).BACKUP_LIMITE_DIARIO).toBe(4)
  })

  it('3. o backup recebe só as variáveis dele (nada da plataforma)', () => {
    expect(Object.keys(lerBackup(ambienteValido())).sort()).toEqual([
      'BACKUP_LIMITE_DIARIO', 'BACKUP_S3_ACCESS_KEY_ID', 'BACKUP_S3_BUCKET', 'BACKUP_S3_ENDPOINT',
      'BACKUP_S3_PATH_STYLE', 'BACKUP_S3_REGION', 'BACKUP_S3_SECRET_ACCESS_KEY', 'BACKUP_TAREFAS_ATIVAS',
    ])
  })
})
