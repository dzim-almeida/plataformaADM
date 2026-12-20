// ============================================================================
// Caso de uso: cancelar uma NF-e autorizada — POST /v2/fiscal/nfe/{ref}/cancelamento
// (fiscal FIS-05 §6.4). Mesmo cuidado da emissão ("registrar antes, confirmar depois"):
//
// 1. Grava o NOSSO registro do evento em ENVIANDO ANTES de chamar a NotaBig
//    (cada gravação é atômica; nenhuma transação fica aberta durante o HTTP).
// 2. Chama a NotaBig (sem retentativa). Pedir de novo devolve o mesmo
//    cancelamento: repetir é seguro.
// 3. Sucesso: evento REGISTRADO e a nota passa a CANCELADA (pelo ConfirmarNota).
//    Erro: só o evento muda; a nota NÃO (D-5).
//
// Os passos 2 e 3 (e a tradução do erro) são a peça comum enviar-evento.ts
// (fase 5 da refatoração): aqui ficam só a gravação ANTES e o que é próprio
// do cancelamento (o 501 "fora do prazo", a permissão e a mensagem).
// ============================================================================
// Os erros de negócio que só o cancelamento usa (os comuns aos eventos estão em enviar-evento.ts).
import { eventoEmProcessamento, prazoDeCancelamentoEncerrado } from '../../dominio/erros'
import { situacaoAntesDeEnviarOEvento } from '../../dominio/evento'
import type { ConfirmarNota } from '../nota/confirmar-nota'
// A peça comum dos eventos: chamar a NotaBig, traduzir o erro, gravar o resultado e relançar.
import { enviarEvento, type RegrasDoEvento } from './enviar-evento'
import { hashDoTexto } from './hash-do-texto'
import { exigirNotabigConfigurada, type OpcoesDoFiscal } from '../opcoes-do-fiscal'
// Contexto: o id da requisição e quem pediu, que toda chamada do fiscal leva junto (aplicacao/contexto.ts).
import type { Contexto } from '../contexto'
import type { EmissorFiscal, EventoDoProvedor, NotaDoProvedor } from '../portas/emissor-fiscal'
import type { RegistroDeEventos, RegistroDoEvento } from '../portas/registro-de-eventos'
import type { RegistroDaNota, RegistroDeNotas } from '../portas/registro-de-notas'
import type { ResultadoDoEvento } from './resultado-do-evento'

// O que é próprio do cancelamento na tradução do erro (tabela §4.3 da FIS-05).
const REGRAS_DO_CANCELAMENTO: RegrasDoEvento = {
  tipo: 'CANCELAMENTO', //       a tabela de rejeições da Sefaz do cancelamento
  permissao: 'nfe:cancelar', //  a permissão citada no 403
  mensagemSemResposta: 'O cancelamento pode ter sido registrado na Sefaz. Repita o MESMO pedido: se ele já foi registrado, a NotaBig devolve o cancelamento.',
  // HTTP 501 da NotaBig (sem código nem motivo da Sefaz) → mensagem curta; senão (null), a tabela comum.
  antesDaTabelaDaSefaz: erro => (erro.extras.prazoEncerrado === true ? prazoDeCancelamentoEncerrado(null) : null),
  // Sem motivos próprios: os de carta (limite, cupom) NÃO valem aqui e caem na recusa genérica.
}

// O que o cancelamento devolve ao controller.
export type ResultadoDoCancelamento = {
  nota: NotaDoProvedor //               campos DA AUTORIZAÇÃO (é o que a NotaBig devolve fora do "cancelamento")
  jaEstavaCancelada: boolean
  cancelamento: EventoDoProvedor //     código, motivo e protocolo DO EVENTO
  registro: RegistroDaNota | null //    só com FISCAL_ANEXAR_REGISTRO=true (e se a nota tem registro nosso)
  evento: RegistroDoEvento | null //    só com FISCAL_ANEXAR_REGISTRO=true
}

export class CancelarNota {
  constructor(
    private readonly emissor: EmissorFiscal,
    private readonly registros: RegistroDeNotas,
    private readonly eventos: RegistroDeEventos,
    private readonly confirmar: ConfirmarNota,
    private readonly resultado: ResultadoDoEvento,
    private readonly opcoes: OpcoesDoFiscal,
  ) {}

  async executar(entrada: Contexto & { cnpj: string; ref: string; justificativa: string }): Promise<ResultadoDoCancelamento> {
    const { cnpj, ref, idDaRequisicao } = entrada
    exigirNotabigConfigurada(this.opcoes) // sem configuração → 503, sem gravar nem chamar

    // O registro da nota pode não existir: a nota pode ter sido emitida fora desta plataforma (D-2).
    const nota = await this.registros.buscar({ cnpj, ref })
    const hash = hashDoTexto(entrada.justificativa) // só o hash vai para o banco (D-3)

    // Gravação ANTES da chamada. O cancelamento de uma nota é UMA linha (ordem 1).
    let evento = await this.eventos.buscarCancelamento({ cnpj, ref })
    if (evento === null) {
      evento = await this.eventos.criarEnviando({
        notaId: nota?.id ?? null, cnpjEmitente: cnpj, ref, tipo: 'CANCELAMENTO', hashDoTexto: hash, idDaRequisicao, ordem: 1,
      })
      // null = outra chamada criou o mesmo cancelamento neste instante: ela é quem chama a NotaBig.
      if (evento === null) throw eventoEmProcessamento()
    } else if (situacaoAntesDeEnviarOEvento(evento.situacao) === 'ENVIANDO') {
      // Reenvio de verdade (depois de falha ou recusa).
      evento = await this.eventos.atualizar(evento.id, { situacao: 'ENVIANDO', hashDoTexto: hash, idDaRequisicao })
    } // REGISTRADO: não grava; a NotaBig devolve o mesmo cancelamento (jaEstavaCancelada: true).

    // Chama a NotaBig pela peça comum: no erro ela traduz, grava no evento e relança; no sucesso,
    // o evento fica REGISTRADO e a nota vira CANCELADA (AUTORIZADA → CANCELADA é permitido).
    const pecas = { resultado: this.resultado, confirmar: this.confirmar } // as duas peças que o fluxo comum usa
    const enviado = await enviarEvento(pecas, {
      ref, cnpj, idDaRequisicao, evento, nota, //                  quem é e os nossos dois registros
      chamar: () => this.emissor.cancelar({ ...entrada, cnpj, ref }), // a chamada à NotaBig
      eventoDaResposta: resposta => resposta.cancelamento, //      o evento está no campo "cancelamento" da resposta
      regras: REGRAS_DO_CANCELAMENTO, //                           o que muda na tradução do erro
    })
    return {
      nota: enviado.resposta.nota, //                                  a nota como a NotaBig devolveu
      jaEstavaCancelada: enviado.resposta.jaEstavaCancelada, //        true quando o pedido foi repetido
      cancelamento: enviado.resposta.cancelamento, //                  código, motivo e protocolo do evento
      registro: this.opcoes.anexarRegistro ? enviado.registro : null, // só com FISCAL_ANEXAR_REGISTRO=true
      evento: this.opcoes.anexarRegistro ? enviado.evento : null, //    idem
    }
  }
}
