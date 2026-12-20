// ============================================================================
// Caso de uso: carta de correção (CC-e) — POST /v2/fiscal/nfe/{ref}/carta-correcao
// (fiscal FIS-05 §6.5). Só NF-e (modelo 55); no máximo 20 por nota; a carta
// mais recente substitui as anteriores.
//
// A NotaBig NÃO é idempotente na carta (DV-43): cada pedido aceito gasta uma
// sequência e não há Idempotency-Key. Por isso a regra local (D-4):
// - a carta anterior ficou ENVIANDO (sem resposta confiável) e o texto é o MESMO
//   → é reenvio: usa a mesma linha;
// - ficou ENVIANDO e o texto é OUTRO → 409, sem chamar (duas cartas "no escuro"
//   deixariam incerto qual ficou valendo);
// - nos outros casos → carta nova, com a próxima "ordem".
//
// A chamada à NotaBig, a tradução do erro e a gravação do resultado são a peça
// comum enviar-evento.ts (fase 5 da refatoração): aqui fica o que é próprio da
// carta (cupom, limite de 20, escolha da linha, permissão e mensagem).
// ============================================================================
// Os erros de negócio que a carta usa (os comuns aos eventos estão em enviar-evento.ts).
import { cartaAnteriorSemResposta, cartaNaoPermitidaNoCupom, eventoEmProcessamento, limiteDeCartasAtingido } from '../../dominio/erros'
import { MAXIMO_DE_CARTAS } from '../../dominio/evento'
import { MODELO } from '../../dominio/tipo-documento'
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

// O que é próprio da carta na tradução do erro (tabela §4.3 da FIS-05).
const REGRAS_DA_CARTA: RegrasDoEvento = {
  tipo: 'CARTA_DE_CORRECAO', // 784 (cupom) vira 409 pela tabela REJEICOES_DE_EVENTO; os outros, 422 CARTA_RECUSADA_PELA_SEFAZ
  permissao: 'nfe:corrigir', // a permissão citada no 403
  mensagemSemResposta: 'A carta pode ter sido registrada na Sefaz. Repita o pedido com o MESMO texto para confirmar.',
  // Os motivos do 422 "sem camada" que só valem na carta (depois dos comuns: não autorizada e sem certificado).
  motivosProprios: {
    LIMITE_DE_CARTAS_ATINGIDO: () => limiteDeCartasAtingido(), //      já há 20 cartas → 409
    CARTA_NAO_PERMITIDA_NO_CUPOM: () => cartaNaoPermitidaNoCupom(), // NFC-e não aceita carta → 409
  },
}

// O que a carta devolve ao controller.
export type ResultadoDaCarta = {
  nota: NotaDoProvedor
  carta: EventoDoProvedor //          sequência (se a NotaBig mandar), código, motivo e protocolo do evento
  registro: RegistroDaNota | null //  só com FISCAL_ANEXAR_REGISTRO=true
  evento: RegistroDoEvento | null //  só com FISCAL_ANEXAR_REGISTRO=true
}

export class CorrigirNota {
  constructor(
    private readonly emissor: EmissorFiscal,
    private readonly registros: RegistroDeNotas,
    private readonly eventos: RegistroDeEventos,
    private readonly confirmar: ConfirmarNota,
    private readonly resultado: ResultadoDoEvento,
    private readonly opcoes: OpcoesDoFiscal,
  ) {}

  async executar(entrada: Contexto & { cnpj: string; ref: string; correcao: string }): Promise<ResultadoDaCarta> {
    const { cnpj, ref, idDaRequisicao } = entrada
    exigirNotabigConfigurada(this.opcoes)

    // 1. O cupom (modelo 65) não aceita carta: recusa sem gravar nem chamar.
    const nota = await this.registros.buscar({ cnpj, ref })
    if (nota?.modelo === MODELO.NFCE) throw cartaNaoPermitidaNoCupom()

    // 2. As cartas desta nota, da mais recente para a mais antiga.
    const hash = hashDoTexto(entrada.correcao)
    const cartas = await this.eventos.listarCartas({ cnpj, ref })
    const ultima = cartas[0] ?? null

    // 3. Já temos 20 cartas registradas com sequência conhecida: o limite da Sefaz.
    const registradas = cartas.filter(carta => carta.situacao === 'REGISTRADO' && carta.sequencia !== null).length
    if (registradas >= MAXIMO_DE_CARTAS) throw limiteDeCartasAtingido()

    // 4. Escolha da linha (D-4).
    let evento: RegistroDoEvento | null
    if (ultima?.situacao === 'ENVIANDO') {
      // Mesmo texto: reenvio da carta que ficou sem resposta. Outro texto: 409 sem chamar.
      if (ultima.hashDoTexto !== hash) throw cartaAnteriorSemResposta()
      evento = await this.eventos.atualizar(ultima.id, { situacao: 'ENVIANDO', idDaRequisicao })
    } else {
      // Carta nova, com a próxima ordem. Duas cartas ao mesmo tempo disputam a MESMA ordem no banco:
      // só uma grava; a outra recebe null e o 409, sem chamar a NotaBig.
      evento = await this.eventos.criarEnviando({
        notaId: nota?.id ?? null, cnpjEmitente: cnpj, ref, tipo: 'CARTA_DE_CORRECAO', hashDoTexto: hash, idDaRequisicao,
        ordem: (ultima?.ordem ?? 0) + 1,
      })
      if (evento === null) throw eventoEmProcessamento()
    }

    // 5. Chama a NotaBig pela peça comum: no erro ela traduz, grava na carta e relança (a nota NÃO muda, D-5).
    // 6. No sucesso: carta REGISTRADA (com a sequência, se veio) e a nota continua AUTORIZADA (só atualiza).
    const pecas = { resultado: this.resultado, confirmar: this.confirmar } // as duas peças que o fluxo comum usa
    const enviado = await enviarEvento(pecas, {
      ref, cnpj, idDaRequisicao, evento, nota, //                  quem é e os nossos dois registros
      chamar: () => this.emissor.corrigir({ ...entrada, cnpj, ref }), // a chamada à NotaBig
      eventoDaResposta: resposta => resposta.carta, //             o evento está no campo "carta" da resposta
      regras: REGRAS_DA_CARTA, //                                  o que muda na tradução do erro
    })
    return {
      nota: enviado.resposta.nota, //                                  a nota como a NotaBig devolveu
      carta: enviado.resposta.carta, //                                sequência, código, motivo e protocolo da carta
      registro: this.opcoes.anexarRegistro ? enviado.registro : null, // só com FISCAL_ANEXAR_REGISTRO=true
      evento: this.opcoes.anexarRegistro ? enviado.evento : null, //    idem
    }
  }
}
