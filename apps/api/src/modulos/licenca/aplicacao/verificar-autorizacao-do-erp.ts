// ============================================================================
// Caso de uso: conferir se a chamada do ERP pode passar (licença SPEC-03 §6.3).
//
// Lê os fatos da licença (com um cache de 30 segundos) e aplica a regra pura do domínio.
// Pode passar → termina sem devolver nada. Não pode → lança o erro de negócio.
//
// "Cache" = guardar na memória o que acabou de ser lido, para não perguntar ao banco a cada
// chamada. O cache guarda os FATOS, nunca o RESULTADO: rotas diferentes exigem coisas
// diferentes, então a regra roda de novo a cada chamada, em cima dos mesmos fatos.
// Consequência aceita (D7): bloquear ou reativar uma licença leva até 30 segundos para valer.
// ============================================================================
import type { Relogio } from '../../../plataforma/nucleo/relogio'
import { motivoDeRecusaDoErp, type ExigenciasDaRota, type FatosDaLicenca } from '../dominio/autorizacao-do-erp'
import { recusaDoErp } from '../dominio/erros'
import type { LeituraDaLicenca } from './portas/leitura-da-licenca'

const VALIDADE_EM_MS = 30_000 //    30 segundos (o "_" só facilita a leitura do número)
const MAXIMO_DE_ENTRADAS = 10_000 // para a memória do servidor não crescer sem fim

export class VerificarAutorizacaoDoErp {
  // O cache: um mapa "licença|máquina" → os fatos e a hora em que foram lidos.
  private readonly cache = new Map<string, { fatos: FatosDaLicenca; lidoEm: number }>()

  // As portas chegam pelo construtor: o caso de uso não cria nada sozinho.
  constructor(
    private readonly leitura: LeituraDaLicenca, // pergunta os fatos ao banco
    private readonly relogio: Relogio, //          que horas são (no teste, um relógio parado)
  ) {}

  // "quem" vem do token (já conferido pela plataforma); "exigencias" vêm dos carimbos da rota.
  async executar(quem: { licencaId: string; hwid: string | null }, exigencias: ExigenciasDaRota): Promise<void> {
    const fatos = await this.fatosDe(quem.licencaId, quem.hwid)
    // A hora é lida DEPOIS dos fatos e a cada chamada: o vencimento vale na hora certa mesmo com fatos do cache.
    const motivo = motivoDeRecusaDoErp(fatos, exigencias, this.relogio.agora())
    if (motivo !== null) throw recusaDoErp(motivo)
  }

  // Devolve os fatos do cache, se ainda valem; senão lê do banco e guarda.
  private async fatosDe(licencaId: string, hwid: string | null): Promise<FatosDaLicenca> {
    const chave = `${licencaId}|${hwid ?? ''}` // "??" = se o hwid for null, usa o texto vazio
    const agora = this.relogio.agora().getTime() // a hora em milissegundos, fácil de comparar
    const guardado = this.cache.get(chave)
    if (guardado && agora - guardado.lidoEm < VALIDADE_EM_MS) return guardado.fatos

    // "Promise.all" faz as duas perguntas ao mesmo tempo e espera as duas respostas.
    const [direitos, hwidRevogado] = await Promise.all([
      this.leitura.obterDireitos(licencaId),
      // Token sem a identificação da máquina não é "máquina revogada": nem pergunta ao banco.
      hwid ? this.leitura.hwidRevogado(licencaId, hwid) : false,
    ])
    const fatos: FatosDaLicenca = { direitos, hwidRevogado }
    this.guardar(chave, fatos, agora) // se o banco der erro, a linha de cima já parou: erro nunca é guardado
    return fatos
  }

  // Guarda os fatos e, se passou do limite, apaga a entrada mais antiga.
  private guardar(chave: string, fatos: FatosDaLicenca, lidoEm: number): void {
    // O Map lembra a ordem de chegada. Apagar antes de pôr de novo manda a chave para o fim da fila (a mais nova).
    this.cache.delete(chave)
    this.cache.set(chave, { fatos, lidoEm })
    if (this.cache.size > MAXIMO_DE_ENTRADAS) {
      const maisAntiga = this.cache.keys().next().value // a primeira chave da fila
      if (maisAntiga !== undefined) this.cache.delete(maisAntiga)
    }
  }
}
