// ============================================================================
// Schemas Zod dos arquivos dos eventos (fiscal FIS-06 parte B).
// ============================================================================

// createZodDto: transforma um schema Zod numa classe que o NestJS usa para validar e documentar.
import { createZodDto } from 'nestjs-zod'
// z: a biblioteca Zod, que descreve o formato esperado de cada campo.
import { z } from 'zod'
// TAMANHO_MAXIMO_DA_REF: quantos caracteres a ref pode ter (regra do domínio).
import { TAMANHO_MAXIMO_DA_REF } from '../../dominio/referencia'
// mensagemDaRef: o texto do erro da ref, o mesmo das outras rotas.
import { mensagemDaRef } from './comum'

const MENSAGEM_DA_SEQUENCIA = 'A sequência deve ser um número inteiro de 1 a 20.'

// GET /v2/fiscal/nfe/{ref}/carta-correcao/{sequencia}/xml|pdf — a ref e a sequência da carta.
// O caminho da URL é sempre TEXTO: "z.coerce.number()" converte "3" em 3 antes de conferir
// (e "abc" vira NaN, que falha). Só inteiros de 1 a 20 (a Sefaz aceita no máximo 20 cartas).
export class ParametroDaCartaDto extends createZodDto(z.object({
  ref: z.string().min(1, mensagemDaRef).max(TAMANHO_MAXIMO_DA_REF, mensagemDaRef),
  sequencia: z.coerce.number({ error: MENSAGEM_DA_SEQUENCIA }).int(MENSAGEM_DA_SEQUENCIA).min(1, MENSAGEM_DA_SEQUENCIA).max(20, MENSAGEM_DA_SEQUENCIA),
})) {}
