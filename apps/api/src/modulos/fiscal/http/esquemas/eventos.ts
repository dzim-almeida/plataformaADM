// ============================================================================
// Schemas Zod dos eventos da nota: cancelamento e carta de correção (fiscal FIS-05 §4 e §6.9).
// ============================================================================

// createZodDto: transforma um schema Zod numa classe que o NestJS usa para validar e documentar.
import { createZodDto } from 'nestjs-zod'
// z: a biblioteca Zod, que descreve o formato esperado de cada campo.
import { z } from 'zod'
// CORRECAO e JUSTIFICATIVA: os limites de tamanho dos textos, definidos no domínio.
import { CORRECAO, JUSTIFICATIVA } from '../../dominio/evento'
// cnpjDoCertificado e textoEntre: pedaços de schema compartilhados.
import { cnpjDoCertificado, textoEntre } from './comum'
// camposDaNota e registroDaNota: a nota e o nosso registro dela, que as respostas dos eventos repetem.
import { camposDaNota, registroDaNota } from './nota'

// POST /v2/fiscal/nfe/{ref}/cancelamento — o cnpj é obrigatório na nossa rota (D-1).
export class PedidoDeCancelamentoDto extends createZodDto(z.object({
  cnpj: cnpjDoCertificado,
  justificativa: textoEntre(JUSTIFICATIVA.minimo, JUSTIFICATIVA.maximo, 'A justificativa'),
})) {}

// POST /v2/fiscal/nfe/{ref}/carta-correcao — só NF-e; a carta mais recente substitui as anteriores.
export class PedidoDeCartaDto extends createZodDto(z.object({
  cnpj: cnpjDoCertificado,
  correcao: textoEntre(CORRECAO.minimo, CORRECAO.maximo, 'A correção'),
})) {}

// Código, motivo e protocolo DO EVENTO (diferentes dos da autorização, que ficam fora).
const dadosDoEvento = z.object({ codigoSefaz: z.string().nullable(), motivo: z.string().nullable(), protocolo: z.string().nullable() })

// O nosso registro do evento (só com FISCAL_ANEXAR_REGISTRO=true). O hashDoTexto NÃO sai (não serve ao admin).
export const registroDoEvento = z.object({
  id: z.string(), notaId: z.string().nullable(), cnpjEmitente: z.string(), ref: z.string(),
  tipo: z.enum(['CANCELAMENTO', 'CARTA_DE_CORRECAO']), ordem: z.number().int(), sequencia: z.number().int().nullable(),
  situacao: z.enum(['ENVIANDO', 'REGISTRADO', 'RECUSADO']), codigoSefaz: z.string().nullable(), motivo: z.string().nullable(),
  protocolo: z.string().nullable(), idDaRequisicao: z.string().nullable(), criadoEm: z.string(), atualizadoEm: z.string(),
})

// Saída do cancelamento: a nota (campos DA AUTORIZAÇÃO) + o cancelamento + os registros. Fechada (api-contract §8).
export const respostaDoCancelamento = camposDaNota.extend({
  jaEstavaCancelada: z.boolean().describe('true quando a nota já estava cancelada antes deste pedido'),
  cancelamento: dadosDoEvento.describe('Código, motivo e protocolo DO CANCELAMENTO (os de fora são da autorização)'),
  registro: registroDaNota.nullable().describe('O nosso registro da nota, com FISCAL_ANEXAR_REGISTRO=true; senão null'),
  evento: registroDoEvento.nullable().describe('O nosso registro do evento, com FISCAL_ANEXAR_REGISTRO=true; senão null'),
})

// Saída da carta: a nota + a carta (com a sequência, quando a NotaBig informa: DV-41).
export const respostaDaCarta = camposDaNota.extend({
  cartaDeCorrecao: dadosDoEvento.extend({
    sequencia: z.number().int().nullable().describe('Sequência da carta na Sefaz (1 a 20); null quando a NotaBig não informa'),
  }),
  registro: registroDaNota.nullable().describe('O nosso registro da nota, com FISCAL_ANEXAR_REGISTRO=true; senão null'),
  evento: registroDoEvento.nullable().describe('O nosso registro do evento, com FISCAL_ANEXAR_REGISTRO=true; senão null'),
})
