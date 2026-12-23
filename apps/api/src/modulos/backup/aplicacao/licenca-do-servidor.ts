// ============================================================================
// Passos repetidos por ConsultarStatus, SolicitarEnvio e SolicitarRestauracao
// (legado com LIC-05: carregarLicenca + exigirServidorAtual + trialJaTemFull).
// Ficam aqui para a ordem das checagens ser escrita uma vez só.
// ============================================================================
import { conferirMaquina } from '../dominio/direito-ao-backup'
import { licencaNaoEncontrada, maquinaRevogadaNoToken, naoEhOServidor } from '../dominio/erros'
import type { SituacaoDaLicenca } from '../dominio/tipos'
import type { BackupRepositorio, LicencasDoBackup } from './portas'

// ----------------------------------------------------------------------------
// Parte 1. Carregar a licença e exigir que a máquina seja o servidor atual.
// ----------------------------------------------------------------------------
// Carrega a licença (404 se não existe) e exige que a máquina seja o servidor atual.
// Licença antiga sem servidor ganha esta máquina como servidor (quem grava é o módulo licenca).
export async function carregarLicencaDoServidor(
  licencas: LicencasDoBackup,
  entrada: { licencaId: string; hwidDoToken: string | null; hwidDoCorpo?: string },
): Promise<SituacaoDaLicenca> {
  const licenca = await licencas.porId(entrada.licencaId)
  if (!licenca) throw licencaNaoEncontrada()

  const resultado = conferirMaquina({ ...entrada, servidorRegistrado: licenca.hwidServidor })
  if (resultado === 'ASSUMIR') {
    // Grava só se ainda estiver vazio. Se outra máquina chegou primeiro, o banco devolve
    // o hwid DELA, e esta máquina recebe "não é o servidor".
    // (O "!" é seguro: conferirMaquina já lançou erro se o token não tinha hwid.)
    const gravado = await licencas.assumirServidorSeVazio(licenca.id, entrada.hwidDoToken!)
    if (gravado !== entrada.hwidDoToken) throw naoEhOServidor()
    licenca.hwidServidor = gravado
  }
  return licenca
}

// Trial que já tem um full (confirmado ou removido). Para licença paga, nem consulta o banco.
export async function trialJaTemFull(repositorio: BackupRepositorio, licenca: SituacaoDaLicenca): Promise<boolean> {
  if (!licenca.isTrial) return false
  return Boolean(await repositorio.ultimoFullConfirmadoOuRemovido(licenca.id))
}

// ----------------------------------------------------------------------------
// Parte 2. ConferirMaquina: recusar a máquina revogada (antes em conferir-maquina.ts).
// ----------------------------------------------------------------------------
// ============================================================================
// Caso de uso: recusar a máquina revogada (acordo D-07; LIC-05, guard do ERP).
//
// Roda ANTES de tudo nas rotas do ERP (pelo guard do módulo, SPEC-03), como o
// guard do legado: uma máquina trocada recebe 401 mesmo que o corpo esteja errado.
// ============================================================================
export class ConferirMaquina {
  // As portas chegam pelo construtor: o caso de uso não cria nada sozinho.
  constructor(private readonly licencas: LicencasDoBackup) {}

  async executar(entrada: { licencaId: string; hwid: string | null }): Promise<void> {
    // Token sem hwid não é revogação: a regra do backup recusa depois (BACKUP_HWID_AUSENTE).
    if (entrada.hwid && (await this.licencas.hwidRevogado(entrada.licencaId, entrada.hwid))) throw maquinaRevogadaNoToken()
  }
}
