// ============================================================================
// Schemas Zod da nota: pedido, conferência, emissão e consulta (fiscal FIS-03 §6.5 e FIS-04).
//
// ENTRADA: o pipe global da plataforma confere o corpo com estes schemas; o que
// estiver fora vira 422 ENTRADA_INVALIDA com a lista de TODOS os campos de uma vez.
//
// SAÍDA: documentam a resposta no OpenAPI. São FECHADOS e com os NOSSOS nomes
// (camelCase, PT-BR): um campo novo que a NotaBig criar não aparece até ser
// acrescentado aqui (regra api-contract §8).
// ============================================================================

// createZodDto: transforma um schema Zod numa classe que o NestJS usa para validar e documentar.
import { createZodDto } from 'nestjs-zod'
// z: a biblioteca Zod, que descreve o formato esperado de cada campo.
import { z } from 'zod'
// PADRAO_DO_CNPJ: a regra do CNPJ (14 dígitos), num lugar só, no domínio.
import { PADRAO_DO_CNPJ } from '../../dominio/cnpj'
// TAMANHO_MAXIMO_DA_REF: quantos caracteres a ref pode ter (regra do domínio).
import { TAMANHO_MAXIMO_DA_REF } from '../../dominio/referencia'
// Ajudantes compartilhados entre os arquivos de esquemas/ (mensagens e pedaços de schema).
import { cnpjDoCertificado, inteiroPositivo, mensagemDaRef, OBRIGATORIO, seAusente, texto } from './comum'

// ── Pedido de nota (fiscal FIS-03 §6.5) ───────────────────────────────────────────
// A ENTRADA segue os nomes da NotaBig (snake_case): o corpo tem dezenas de campos e a
// lista completa ainda foi pedida à NotaBig (N8). Aqui só barramos o que com CERTEZA está
// errado; o resto passa sem alteração ("looseObject" em todos os níveis) e a NotaBig confere.

// CNPJ: texto com 14 dígitos (premissa DV-23: só dígitos; o alfanumérico está perguntado à NotaBig).
const cnpj = texto('O CNPJ deve ser enviado entre aspas.').regex(PADRAO_DO_CNPJ, 'O CNPJ deve ter 14 dígitos.') // a regra vem do domínio (mesma de antes)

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

// O schema do pedido. "refObrigatoria": false na conferência (esta spec), true na emissão (FIS-04).
// "numeroObrigatorio" (FIS-07): true na conferência (ela não aloca número, DV-54); false na emissão,
// onde, sem o número, a plataforma usa o próximo do contador da série.
export function esquemaDoPedidoDeNota(refObrigatoria: boolean, numeroObrigatorio = true) {
  const numero = inteiroPositivo('O número da nota deve ser um inteiro positivo.')
  const ref = z.string({ error: seAusente(mensagemDaRef) }).min(1, mensagemDaRef).max(TAMANHO_MAXIMO_DA_REF, mensagemDaRef)
  return z
    .looseObject({
      ref: refObrigatoria ? ref : ref.optional(),
      ambiente: z.literal([1, 2], { error: seAusente('O ambiente deve ser 1 (produção) ou 2 (homologação).') }),
      modelo: z.literal([55, 65], { error: seAusente('O modelo deve ser 55 (NF-e) ou 65 (NFC-e).') }),
      numero: numeroObrigatorio ? numero : numero.optional(),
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

// ── Emissão e consulta (fiscal FIS-04 §4.1, §4.2 e §6.9) ────────────────────────

// POST /v2/fiscal/nfe — o mesmo pedido da conferência, com a ref OBRIGATÓRIA.
// FIS-07: o "numero" é opcional na emissão (sem ele, a plataforma aloca o próximo da série).
export class PedidoDeEmissaoDto extends createZodDto(esquemaDoPedidoDeNota(true, false)) {}

// GET /v2/fiscal/nfe/{ref}?cnpj= — a ref no caminho e o CNPJ na query (obrigatório na nossa rota,
// para evitar o 409 "a ref existe em mais de um CNPJ" da NotaBig).
export class ParametroDaRefDto extends createZodDto(
  z.object({ ref: z.string().min(1, mensagemDaRef).max(TAMANHO_MAXIMO_DA_REF, mensagemDaRef) }),
) {}
export class ConsultaPorCnpjDto extends createZodDto(z.object({ cnpj: cnpjDoCertificado })) {}

// As situações do nosso registro (maiúsculas).
const situacao = z.enum(['ENVIANDO', 'PROCESSANDO', 'AUTORIZADA', 'REJEITADA', 'DENEGADA', 'CANCELADA', 'RECUSADA'])

// O nosso registro da nota (só com FISCAL_ANEXAR_REGISTRO=true). Datas em ISO 8601.
export const registroDaNota = z.object({
  id: z.string(), cnpjEmitente: z.string(), modelo: z.number().int(), ambiente: z.number().int(),
  ref: z.string(), serie: z.number().int(), numero: z.number().int(), situacao,
  chave: z.string().nullable(), protocolo: z.string().nullable(), codigoSefaz: z.string().nullable(),
  motivo: z.string().nullable(), idDaRequisicao: z.string().nullable(),
  criadaEm: z.string(), atualizadaEm: z.string(),
})

// Os 9 campos da nota como a NotaBig descreve, nos nossos nomes. Recorte comum da emissão, da
// consulta (FIS-04) e dos eventos (FIS-05); extrair não muda a resposta da emissão nem da consulta.
export const camposDaNota = z.object({
  ref: z.string(),
  situacao: situacao.exclude(['ENVIANDO', 'RECUSADA']).describe('Só as situações que a NotaBig devolve'),
  codigoSefaz: z.string().nullable(),
  motivo: z.string().nullable(),
  chave: z.string().nullable(),
  serie: z.number().int(),
  numero: z.number().int(),
  protocolo: z.string().nullable().describe('null enquanto PROCESSANDO'),
  modelo: z.number().int(),
})

// Saída da emissão e da consulta, nos nossos nomes.
export const respostaDaNota = camposDaNota.extend({
  jaExistia: z.boolean().nullable().describe('Só a emissão traz; null na consulta'),
  orientacao: z.string().nullable().describe('Com PROCESSANDO: como consultar de novo; senão null'),
  registro: registroDaNota.nullable().describe('O nosso registro, com FISCAL_ANEXAR_REGISTRO=true; senão null'),
})
