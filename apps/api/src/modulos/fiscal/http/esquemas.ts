// ============================================================================
// Schemas Zod das rotas /v2/fiscal (fiscal FIS-01 §6.9; FIS-02 a FIS-04
// acrescentam os seus).
//
// ENTRADA: o pipe global da plataforma confere o corpo com estes schemas; o que
// estiver fora vira 422 ENTRADA_INVALIDA com a lista de TODOS os campos de uma vez.
//
// SAÍDA: documentam a resposta no OpenAPI. São FECHADOS e com os NOSSOS nomes
// (camelCase, PT-BR): um campo novo que a NotaBig criar não aparece até ser
// acrescentado aqui (regra api-contract §8).
// ============================================================================
import { createZodDto } from 'nestjs-zod'
import { z } from 'zod'
import { TAMANHO_MAXIMO_DA_REF } from '../dominio/referencia'

// GET /v2/fiscal/eu — de quem é o token da plataforma na NotaBig e quando vence.
export const respostaDoEu = z.object({
  id: z.number().int(),
  nome: z.string(),
  permissoes: z.array(z.string()).describe('TODAS as permissões do token, na ordem da NotaBig (ex.: nfe:emitir)'),
  tokenVenceEm: z.string().describe('Vencimento do token, ISO 8601'),
  aviso: z.string().nullable().describe('Texto quando o token vence em FISCAL_AVISO_VENCIMENTO_DIAS dias ou menos; senão null'),
})

// ── Pedido de nota (fiscal FIS-03 §6.5) ───────────────────────────────────────────
// A ENTRADA segue os nomes da NotaBig (snake_case): o corpo tem dezenas de campos e a
// lista completa ainda foi pedida à NotaBig (N8). Aqui só barramos o que com CERTEZA está
// errado; o resto passa sem alteração ("looseObject" em todos os níveis) e a NotaBig confere.

const OBRIGATORIO = 'Campo obrigatório.'

// Escolhe a mensagem do erro: "Campo obrigatório." quando o valor nem veio (ou veio null);
// senão a mensagem do tipo errado. (O Zod chama esta função com o "problema" encontrado.)
const seAusente = (mensagemDoTipo: string) => (problema: { input?: unknown }) =>
  problema.input === undefined || problema.input === null ? OBRIGATORIO : mensagemDoTipo

// Texto que NÃO pode chegar como número: 11222333000181 (número JSON) perde o zero à esquerda
// em outros casos (CEP, IE) e não é o formato da NotaBig. A mensagem explica o porquê.
const texto = (mensagemSeNumero: string) => z.string({ error: seAusente(mensagemSeNumero) })

// CNPJ: texto com 14 dígitos (premissa DV-23: só dígitos; o alfanumérico está perguntado à NotaBig).
const cnpj = texto('O CNPJ deve ser enviado entre aspas.').regex(/^\d{14}$/, 'O CNPJ deve ter 14 dígitos.')

// Presença obrigatória, sem dizer o tipo (o tipo é da NotaBig: lacuna N8, decisão D-2).
const presente = z.unknown().refine(valor => valor !== undefined && valor !== null, OBRIGATORIO)

// Endereço: se CEP e número vierem, são texto (número JSON perde o zero à esquerda).
const endereco = z.looseObject({
  cep: texto('O CEP deve ser enviado entre aspas.').optional(),
  numero: texto('O número do endereço deve ser enviado entre aspas.').optional(),
}, { error: seAusente('O endereço deve ser um objeto.') })

const emitente = z.looseObject({
  cnpj,
  razao_social: texto('A razão social deve ser um texto.'),
  inscricao_estadual: texto('A inscrição estadual deve ser enviada entre aspas.'),
  codigo_regime_tributario: presente,
  endereco,
}, { error: seAusente('O emitente deve ser um objeto.') })

const destinatario = z.looseObject({
  cnpj: cnpj.optional(),
  cpf: texto('O CPF deve ser enviado entre aspas.').optional(),
  inscricao_estadual: texto('A inscrição estadual deve ser enviada entre aspas.').optional(),
  endereco: endereco.optional(),
}, { error: seAusente('O destinatário deve ser um objeto.') })

// Inteiro positivo (número e série DA NOTA; premissa DV-14: são inteiros, como na resposta da NotaBig).
const inteiroPositivo = (mensagem: string) => z.number({ error: seAusente(mensagem) }).int(mensagem).positive(mensagem)

const mensagemDaRef = `A ref deve ter de 1 a ${TAMANHO_MAXIMO_DA_REF} caracteres.`

// O schema do pedido. "refObrigatoria": false na conferência (esta spec), true na emissão (FIS-04).
export function esquemaDoPedidoDeNota(refObrigatoria: boolean) {
  const ref = z.string({ error: seAusente(mensagemDaRef) }).min(1, mensagemDaRef).max(TAMANHO_MAXIMO_DA_REF, mensagemDaRef)
  return z
    .looseObject({
      ref: refObrigatoria ? ref : ref.optional(),
      ambiente: z.literal([1, 2], { error: seAusente('O ambiente deve ser 1 (produção) ou 2 (homologação).') }),
      modelo: z.literal([55, 65], { error: seAusente('O modelo deve ser 55 (NF-e) ou 65 (NFC-e).') }),
      numero: inteiroPositivo('O número da nota deve ser um inteiro positivo.'),
      serie: inteiroPositivo('A série da nota deve ser um inteiro positivo.'),
      natureza_operacao: texto('A natureza da operação deve ser um texto.').refine(valor => valor.trim() !== '', OBRIGATORIO),
      consumidor_final: presente,
      presenca_comprador: presente,
      modalidade_frete: presente,
      emitente,
      destinatario: destinatario.optional(), // obrigatório só na NF-e: conferido logo abaixo
      items: z.array(z.unknown(), { error: seAusente('Os itens devem ser uma lista.') }).min(1, 'Informe ao menos um item.'),
      formas_pagamento: z.array(z.unknown(), { error: seAusente('As formas de pagamento devem ser uma lista.') })
        .min(1, 'Informe ao menos uma forma de pagamento.'),
    })
    // NF-e (modelo 55) sempre tem destinatário. "when: () => true" faz esta regra rodar mesmo
    // quando outro campo já falhou: assim TODOS os problemas voltam na mesma resposta.
    .refine(pedido => pedido.modelo !== 55 || pedido.destinatario !== undefined, {
      message: OBRIGATORIO, path: ['destinatario'], when: () => true,
    })
}

// O corpo do POST /v2/fiscal/nfe/conferir (a ref é opcional aqui).
export class PedidoDeConferenciaDto extends createZodDto(esquemaDoPedidoDeNota(false)) {}

// POST /v2/fiscal/nfe/conferir — o resultado da conferência, nos nossos nomes.
export const respostaDaConferencia = z.object({
  confere: z.boolean(),
  modelo: z.number().int(),
  chave: z.string().describe('Chave de acesso de 44 dígitos (muda a cada conferência)'),
  xml: z.string().describe('A nota montada, SEM assinatura'),
  itens: z.array(z.unknown()).describe('Itens calculados pela NotaBig, com as chaves em camelCase'),
  totais: z.record(z.string(), z.unknown()).describe('Totais calculados pela NotaBig, com as chaves em camelCase'),
})
