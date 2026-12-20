// ============================================================================
// O fluxo COMUM de um evento da nota (fase 5 da refatoração, item 4): o que
// cancelar-nota.ts e corrigir-nota.ts faziam igual, linha por linha, depois
// de gravar o NOSSO registro do evento em ENVIANDO (fiscal FIS-05 §6.4 a §6.7):
//
// 1. chamar a NotaBig (sem retentativa);
// 2. se ela falhar com um ErroDoProvedor: traduzir para o nosso erro, gravar o
//    resultado no registro do EVENTO (a nota NÃO muda, D-5) e relançar;
// 3. se der certo: o evento vira REGISTRADO e a nota é atualizada (ConfirmarNota).
//
// A tradução (tabela §4.3 da FIS-05) também é comum: cada caso de uso só diz o
// que muda (o tipo do evento, a permissão da NotaBig, a mensagem "sem resposta",
// os motivos próprios do 422 e, no cancelamento, o 501 "fora do prazo").
//
// É uma FUNÇÃO (não uma classe do Nest): os casos de uso a chamam passando as
// peças que já têm, e os construtores deles não mudam.
// ============================================================================
import type { ErroDeNegocio } from '../../../../plataforma/erros/erro-de-negocio' // o erro com código que vira resposta HTTP
// As funções que montam os erros de negócio dos eventos (mensagens e códigos ficam no domínio, sem mudança).
import {
  emitenteSemCertificado, eventoRecusadoPelaNotabig, notaNaoAutorizada, notaNaoEncontrada, respostaInesperadaDaNotabig, traduzirRecusaDoEvento,
} from '../../dominio/erros'
import type { TipoDeEvento } from '../../dominio/evento' // 'CANCELAMENTO' ou 'CARTA_DE_CORRECAO'
import { traduzirErroDoProvedor } from '../erros-do-provedor' // os desfechos comuns (403, 429, sem resposta...)
import type { ConfirmarNota } from '../nota/confirmar-nota' // atualiza o NOSSO registro da nota no sucesso
import type { EventoDoProvedor, NotaDoProvedor } from '../portas/emissor-fiscal' // o que a NotaBig devolve
// ErroDoProvedor: o erro que a infra lança; MotivoLocal: a lista fechada dos motivos reconhecidos pelo texto.
import { ErroDoProvedor, type MotivoLocal } from '../portas/erro-do-provedor'
import type { RegistroDoEvento } from '../portas/registro-de-eventos' // a nossa linha do evento (tabela fiscal.evento_da_nota)
import type { RegistroDaNota } from '../portas/registro-de-notas' // a nossa linha da nota (tabela fiscal.nota)
import type { ResultadoDoEvento } from './resultado-do-evento' // aplica sucesso ou erro ao registro do evento

// O que MUDA na tradução do erro de um caso de uso para o outro.
export type RegrasDoEvento = {
  tipo: TipoDeEvento // decide a tabela de rejeições da Sefaz (REJEICOES_DE_EVENTO) usada na recusa da Sefaz
  permissao: string // a permissão do token que falta no 403 (ex.: 'nfe:cancelar')
  mensagemSemResposta: string // o texto do 503 quando a NotaBig não respondeu (o pedido pode ter chegado à Sefaz)
  // Motivos do 422 "sem camada" que valem SÓ para este evento (os comuns ficam abaixo, em MOTIVOS_COMUNS).
  // "Partial<Record<MotivoLocal, ...>>": as chaves só podem ser motivos da lista fechada; um nome errado não compila.
  motivosProprios?: Partial<Record<MotivoLocal, () => ErroDeNegocio>>
  // Recusa da Sefaz que o evento trata ANTES da tabela comum (ex.: o 501 "fora do prazo" do cancelamento).
  // Devolve o erro a lançar, ou null para seguir a tabela comum.
  antesDaTabelaDaSefaz?: (erro: ErroDoProvedor) => ErroDeNegocio | null
}

// Os motivos do 422 "sem camada" que valem para TODOS os eventos, nesta ordem (a mesma de antes).
// Recebem a ref e o CNPJ porque a mensagem da nota não autorizada cita os dois.
const MOTIVOS_COMUNS: Partial<Record<MotivoLocal, (ref: string, cnpj: string) => ErroDeNegocio>> = {
  NOTA_NAO_AUTORIZADA: (ref, cnpj) => notaNaoAutorizada(ref, cnpj), // a nota ainda não foi autorizada → 409
  EMITENTE_SEM_CERTIFICADO: () => emitenteSemCertificado(), //         a empresa não tem certificado na NotaBig → 409
}

// A tabela §4.3 da FIS-05: do erro da NotaBig para o nosso código, com o que é próprio de cada evento.
export function traduzirErroDoEvento(erro: ErroDoProvedor, ref: string, cnpj: string, regras: RegrasDoEvento): ErroDeNegocio {
  switch (erro.desfecho) {
    case 'RECUSADO_PELA_SEFAZ':
      // Primeiro o caso especial do evento (se houver); "??" segue para a tabela comum quando ele devolve null.
      return regras.antesDaTabelaDaSefaz?.(erro) ?? traduzirRecusaDoEvento(regras.tipo, {
        codigoSefaz: erro.extras.codigoSefaz ?? null, // o código da Sefaz (texto) ou null
        motivo: erro.extras.motivo ?? null, //           o motivo da Sefaz (texto) ou null
      })
    case 'RECUSADO_ANTES_DA_SEFAZ': {
      // Os 422 "sem camada" reconhecidos pelo texto (premissa D-9): primeiro os comuns, depois os do evento.
      const motivo = erro.extras.motivoLocal // um MotivoLocal ou undefined (texto não reconhecido)
      const comum = motivo ? MOTIVOS_COMUNS[motivo] : undefined // a função do motivo comum, se for um deles
      if (comum) return comum(ref, cnpj) // ex.: NOTA_NAO_AUTORIZADA
      const proprio = motivo ? regras.motivosProprios?.[motivo] : undefined // a função do motivo próprio deste evento
      if (proprio) return proprio() // ex.: LIMITE_DE_CARTAS_ATINGIDO, só na carta
      return eventoRecusadoPelaNotabig(erro) // texto desconhecido (ou motivo que não vale aqui): recusa genérica com o texto da NotaBig
    }
    case 'NAO_ENCONTRADO':
      return notaNaoEncontrada() // 404: a NotaBig não conhece esta ref neste CNPJ
    case 'EM_ANDAMENTO':
      return respostaInesperadaDaNotabig() // 409 "ref em mais de um CNPJ": não deveria acontecer (D-1)
    default:
      // 401/403, 429 e "sem resposta": a tradução comum de todo o fiscal, com a permissão e a mensagem do evento.
      return traduzirErroDoProvedor(erro, {
        quando404: notaNaoEncontrada(), //                  (não chega aqui: o 404 já foi tratado acima)
        permissao: regras.permissao, //                     a permissão citada no 403
        mensagemSemResposta: regras.mensagemSemResposta, // o texto do 503 sem resposta
      })
  }
}

// As peças que o fluxo usa: o caso de uso já as recebe no construtor e só as repassa.
export type PecasDoEvento = {
  resultado: ResultadoDoEvento // grava o resultado no registro do evento
  confirmar: ConfirmarNota //     atualiza o registro da nota no sucesso
}

// O pedido de envio de UM evento. "R" é o formato da resposta da NotaBig (NotaCancelada ou NotaCorrigida).
export type EnvioDoEvento<R extends { nota: NotaDoProvedor }> = {
  ref: string //                                          a referência da nota
  cnpj: string //                                         o CNPJ emitente
  idDaRequisicao: string //                               o id desta chamada (vai para o registro e para o log)
  evento: RegistroDoEvento //                             a NOSSA linha do evento, já gravada em ENVIANDO (ou REGISTRADO)
  nota: RegistroDaNota | null //                          a NOSSA linha da nota (null = nota emitida fora daqui, D-2)
  chamar: () => Promise<R> //                             a chamada à NotaBig (emissor.cancelar ou emissor.corrigir)
  eventoDaResposta: (resposta: R) => EventoDoProvedor //  onde está o evento na resposta ("cancelamento" ou "carta")
  regras: RegrasDoEvento //                               o que muda na tradução do erro
}

// O que volta ao caso de uso no sucesso: a resposta da NotaBig e os nossos dois registros atualizados.
export type EventoEnviado<R> = {
  resposta: R //                         a resposta da NotaBig, sem mudança
  evento: RegistroDoEvento //            o registro do evento depois do sucesso (REGISTRADO)
  registro: RegistroDaNota | null //     o registro da nota depois do sucesso (null se não temos registro)
}

// O fluxo comum: chama, trata o erro (traduz, grava, relança) ou aplica o sucesso.
export async function enviarEvento<R extends { nota: NotaDoProvedor }>(pecas: PecasDoEvento, envio: EnvioDoEvento<R>): Promise<EventoEnviado<R>> {
  const { ref, cnpj, idDaRequisicao, evento } = envio // os campos usados mais de uma vez
  let resposta: R // a resposta da NotaBig (só existe se a chamada deu certo)
  try {
    resposta = await envio.chamar() // a chamada à NotaBig, sem retentativa
  } catch (erro) {
    if (!(erro instanceof ErroDoProvedor)) throw erro // bug ou falha do banco: sobe como está (500)
    const traduzido = traduzirErroDoEvento(erro, ref, cnpj, envio.regras) // o nosso erro, pela tabela §4.3
    await pecas.resultado.erro(evento, erro, traduzido, idDaRequisicao) // grava no registro do EVENTO; a nota NÃO muda (D-5)
    throw traduzido // quem chamou recebe o nosso erro (o controller o transforma na resposta HTTP)
  }
  // Sucesso: o evento fica REGISTRADO com o que a Sefaz devolveu...
  const eventoFinal = await pecas.resultado.registrado(evento, envio.eventoDaResposta(resposta), idDaRequisicao)
  // ...e o registro da nota é atualizado com a nota da resposta (no cancelamento, ela vira CANCELADA).
  const registro = await pecas.confirmar.aplicar(envio.nota, resposta.nota, idDaRequisicao)
  return { resposta, evento: eventoFinal, registro } // o caso de uso monta a própria resposta a partir disto
}
