// ============================================================================
// O "banco" das licenças em memória, para testar os casos de uso do ERP sem PostgreSQL (licença SPEC-06).
//
// Imita duas coisas do banco de verdade que os casos de uso dependem:
// - a TRANSAÇÃO: se o trabalho lançar um erro, tudo o que ele gravou é desfeito (rollback);
// - a TRAVA das vagas: quem chega junto espera a vez.
// ============================================================================
import type { UnidadeDeTrabalho } from '../../../../plataforma/banco/unidade-de-trabalho'
import type { LicencaDoErp, LicencasDoErp, MarcaDeAtividade } from '../../aplicacao/portas/licencas-do-erp'
import { cabe, sessaoViva } from '../../dominio/vagas'
import { umaLicenca } from './leitura-em-memoria'

// A licença e o que mais o banco guarda sobre ela (o que as rotas do ERP mudam).
export type LicencaGuardada = LicencaDoErp & { chave: string; dataAtivacao?: Date } & MarcaDeAtividade
export type SessaoGuardada = { licencaId: string; hwid: string; nomeComputador: string | null; ultimoHeartbeat: Date }

// Uma licença boa para o teste começar: ATIVA, 2 vagas, plano "Plano Pro". O teste muda o que precisa.
export const umaLicencaDoErp = (mudancas: Partial<LicencaGuardada> = {}): LicencaGuardada => ({
  ...umaLicenca({ limiteDeSessoes: 2 }), plano: 'Plano Pro', chave: 'CHAVE-1', ...mudancas,
})

export class LicencasDoErpEmMemoria implements LicencasDoErp, UnidadeDeTrabalho {
  transacoes = 0 //  quantas transações foram abertas (cada caso de uso deve abrir UMA)
  leituras = 0 //    quantas vezes uma licença foi procurada
  revogadas: { licencaId: string; hwid: string }[] = []
  sessoes: SessaoGuardada[] = []
  historico: { licencaId: string; tipo: string; chave: string }[] = [] // as linhas de licencas_historico (SPEC-09)
  private fila: Promise<unknown> = Promise.resolve() // a transação que está rodando agora (as outras esperam por ela)

  constructor(public licencas: LicencaGuardada[] = [umaLicencaDoErp()]) {}

  // ── A transação ────────────────────────────────────────────────────────────
  // Uma por vez, na ordem de chegada. Se o trabalho falhar, volta tudo ao que era antes dele.
  executar<T>(trabalho: () => Promise<T>): Promise<T> {
    this.transacoes++
    const minhaVez = this.fila.then(async () => {
      const antes = structuredClone({ licencas: this.licencas, sessoes: this.sessoes, historico: this.historico }) // uma cópia de tudo
      try {
        return await trabalho()
      } catch (erro) {
        Object.assign(this, antes) // rollback: põe a cópia de volta
        throw erro
      }
    })
    this.fila = minhaVez.catch(() => {}) // um erro não pode travar a fila para os próximos
    return minhaVez
  }

  // ── Leituras ───────────────────────────────────────────────────────────────
  // Devolvem uma CÓPIA, como o banco: o que for gravado depois não muda o que o caso de uso já leu.
  async porChave(chave: string) { this.leituras++; return structuredClone(this.licencas.find(l => l.chave === chave) ?? null) }
  async porId(licencaId: string) { this.leituras++; return structuredClone(this.licencas.find(l => l.licencaId === licencaId) ?? null) }
  async hwidRevogado(licencaId: string, hwid: string) { return this.revogadas.some(r => r.licencaId === licencaId && r.hwid === hwid) }
  async sessaoExiste(licencaId: string, hwid: string) { return this.sessao(licencaId, hwid) !== undefined }
  async contarSessoesVivas(licencaId: string, agora: Date) {
    return this.sessoes.filter(s => s.licencaId === licencaId && sessaoViva(s.ultimoHeartbeat, agora)).length
  }

  // ── Gravações ──────────────────────────────────────────────────────────────
  async ocuparVagaSeCouber(licencaId: string, hwid: string, limite: number, nomeComputador: string | null, agora: Date) {
    const sessao = this.sessao(licencaId, hwid)
    if (!cabe(await this.contarSessoesVivas(licencaId, agora), sessao !== undefined, limite)) return false
    if (sessao) Object.assign(sessao, { ultimoHeartbeat: agora, nomeComputador: nomeComputador ?? sessao.nomeComputador })
    else this.sessoes.push({ licencaId, hwid, nomeComputador, ultimoHeartbeat: agora })
    return true
  }
  async renovarSessao(licencaId: string, hwid: string, agora: Date) { this.sessao(licencaId, hwid)!.ultimoHeartbeat = agora }
  async encerrarSessao(licencaId: string, hwid: string) { this.sessoes = this.sessoes.filter(s => !(s.licencaId === licencaId && s.hwid === hwid)) }
  async marcarComoVencida(licencaId: string, agora: Date) {
    const { venceEm } = this.licenca(licencaId)
    if (venceEm !== null && venceEm < agora) this.licenca(licencaId).status = 'VENCIDA'
  }
  async ativar(licencaId: string, agora: Date) { Object.assign(this.licenca(licencaId), { status: 'ATIVA', dataAtivacao: agora }) }
  async registrarAtividade(licencaId: string, marca: MarcaDeAtividade) { Object.assign(this.licenca(licencaId), marca) }

  // ── Tarefas agendadas (SPEC-09) ────────────────────────────────────────────
  async marcarVencidasAte(agora: Date) {
    const vencidas = this.licencas.filter(l => ['ATIVA', 'AGUARDANDO'].includes(l.status) && l.venceEm !== null && l.venceEm < agora)
    for (const l of vencidas) {
      l.status = 'VENCIDA'
      this.historico.push({ licencaId: l.licencaId, tipo: 'VENCIMENTO', chave: l.chave })
    }
    return vencidas.length
  }
  async apagarSessoesMortas(agora: Date) {
    const mortas = this.sessoes.filter(s => !sessaoViva(s.ultimoHeartbeat, agora))
    this.sessoes = this.sessoes.filter(s => !mortas.includes(s))
    return { apagadas: mortas.length, licencas: [...new Set(mortas.map(s => s.licencaId))] }
  }
  async recalcularTotalUsuarios(licencas: string[]) { for (const id of licencas) this.licenca(id).totalUsuarios = this.maquinas(id).length }

  // ── Atalhos ────────────────────────────────────────────────────────────────
  licenca(licencaId = 'lic-1') { return this.licencas.find(l => l.licencaId === licencaId)! }
  maquinas(licencaId = 'lic-1') { return this.sessoes.filter(s => s.licencaId === licencaId).map(s => s.hwid) }
  // Põe uma máquina já conectada, com o último sinal de vida na hora escolhida.
  conectada(hwid: string, ultimoHeartbeat: Date, licencaId = 'lic-1') { this.sessoes.push({ licencaId, hwid, nomeComputador: null, ultimoHeartbeat }) }
  private sessao(licencaId: string, hwid: string) { return this.sessoes.find(s => s.licencaId === licencaId && s.hwid === hwid) }
}
