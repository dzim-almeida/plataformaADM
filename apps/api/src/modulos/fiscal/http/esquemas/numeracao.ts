// ============================================================================
// Schemas Zod da numeração (fiscal FIS-07 §4.2 e §4.3, parte a).
// ============================================================================

// createZodDto: transforma um schema Zod numa classe que o NestJS usa para validar e documentar.
import { createZodDto } from 'nestjs-zod'
// z: a biblioteca Zod, que descreve o formato esperado de cada campo.
import { z } from 'zod'
// SERIE_MAXIMA e NUMERO_MAXIMO_DA_FAIXA: os limites que a Sefaz aceita, definidos no domínio.
import { NUMERO_MAXIMO_DA_FAIXA, SERIE_MAXIMA } from '../../dominio/inutilizacao'
// inteiroEntre: inteiro dentro de um intervalo, com a mesma mensagem para os dois erros.
import { inteiroEntre } from './comum'

const MENSAGEM_DA_SERIE_DA_NOTA = `A série deve ser um número inteiro de 1 a ${SERIE_MAXIMA}.`
const MENSAGEM_DO_PROXIMO = `O próximo número deve ser um inteiro de 1 a ${NUMERO_MAXIMO_DA_FAIXA}.`

// A série na QUERY do GET: tudo chega como texto, por isso "z.coerce" (converte "2" em 2).
export class ConsultaDaNumeracaoDto extends createZodDto(z.object({
  ambiente: z.coerce.number({ error: 'O ambiente deve ser 1 ou 2.' }).pipe(z.literal([1, 2], { error: 'O ambiente deve ser 1 ou 2.' })),
  modelo: z.coerce.number({ error: 'O modelo deve ser 55 ou 65.' }).pipe(z.literal([55, 65], { error: 'O modelo deve ser 55 ou 65.' })),
  serie: z.coerce.number({ error: MENSAGEM_DA_SERIE_DA_NOTA }).int(MENSAGEM_DA_SERIE_DA_NOTA).min(1, MENSAGEM_DA_SERIE_DA_NOTA).max(SERIE_MAXIMA, MENSAGEM_DA_SERIE_DA_NOTA),
})) {}

// PUT /v2/fiscal/numeracao/{cnpj} — semear ou avançar o contador da série (JSON: números de verdade).
export class SementeDaNumeracaoDto extends createZodDto(z.object({
  ambiente: z.literal([1, 2], { error: 'O ambiente deve ser 1 ou 2.' }),
  modelo: z.literal([55, 65], { error: 'O modelo deve ser 55 ou 65.' }),
  serie: inteiroEntre(1, SERIE_MAXIMA, MENSAGEM_DA_SERIE_DA_NOTA),
  proximoNumero: inteiroEntre(1, NUMERO_MAXIMO_DA_FAIXA, MENSAGEM_DO_PROXIMO),
})) {}

// Saída do GET e do PUT: o contador e os números que ficaram sem nota (até 200).
export const respostaDaNumeracao = z.object({
  cnpjEmitente: z.string(), ambiente: z.number().int(), modelo: z.number().int(), serie: z.number().int(),
  numeroInicial: z.number().int().describe('A semente: daqui para baixo a plataforma não sabe nada'),
  proximoNumero: z.number().int().describe('O próximo número que a plataforma vai dar'),
  numerosParaInutilizar: z.array(z.object({
    numero: z.number().int(),
    situacao: z.enum(['SEM_REGISTRO', 'RECUSADA', 'REJEITADA']),
    ref: z.string().nullable(),
  })).describe('Números sem nota (até 200, em ordem crescente): inutilize ou reaproveite'),
  haMaisNumeros: z.boolean().describe('true quando há mais de 200 números sem nota'),
  atualizadaEm: z.string(),
})
