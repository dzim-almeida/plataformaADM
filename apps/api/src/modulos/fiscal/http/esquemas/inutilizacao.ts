// ============================================================================
// Schemas Zod da inutilização (fiscal FIS-07 §4.4, parte b).
// Corpo em camelCase (D-7); a infra traduz para os nomes da NotaBig (numero_inicial...).
// ============================================================================

// createZodDto: transforma um schema Zod numa classe que o NestJS usa para validar e documentar.
import { createZodDto } from 'nestjs-zod'
// z: a biblioteca Zod, que descreve o formato esperado de cada campo.
import { z } from 'zod'
// JUSTIFICATIVA: os limites de tamanho do texto, definidos no domínio.
import { JUSTIFICATIVA } from '../../dominio/evento'
// Regras da faixa (ano, série, números, UFs) que moram no domínio da inutilização.
import { anoAtualEmSaoPaulo, MAXIMO_DE_NUMEROS_POR_FAIXA, NUMERO_MAXIMO_DA_FAIXA, PRIMEIRO_ANO, SERIE_MAXIMA, UFS } from '../../dominio/inutilizacao'
// Pedaços de schema compartilhados.
import { cnpjDoCertificado, inteiroEntre, textoEntre } from './comum'

const MENSAGEM_DA_UF = 'A UF deve ser uma das 27 siglas, em maiúsculas (ex.: CE).'
const MENSAGEM_DA_SERIE_INUTILIZACAO = `A série deve ser um número inteiro de 0 a ${SERIE_MAXIMA}.`
const MENSAGEM_DO_NUMERO_DA_FAIXA = `O número deve ser um inteiro de 1 a ${NUMERO_MAXIMO_DA_FAIXA}.`
const MENSAGEM_DO_ANO = 'O ano deve ser de 2006 até o ano atual.'

// POST /v2/fiscal/nfe/inutilizacao
export class PedidoDeInutilizacaoDto extends createZodDto(z.object({
  cnpj: cnpjDoCertificado,
  uf: z.enum(UFS, { error: MENSAGEM_DA_UF }),
  ambiente: z.literal([1, 2], { error: 'O ambiente deve ser 1 (produção) ou 2 (homologação).' }),
  modelo: z.literal([55, 65], { error: 'O modelo deve ser 55 (NF-e) ou 65 (NFC-e).' }).default(55), // padrão: NF-e
  serie: inteiroEntre(0, SERIE_MAXIMA, MENSAGEM_DA_SERIE_INUTILIZACAO),
  numeroInicial: inteiroEntre(1, NUMERO_MAXIMO_DA_FAIXA, MENSAGEM_DO_NUMERO_DA_FAIXA),
  numeroFinal: inteiroEntre(1, NUMERO_MAXIMO_DA_FAIXA, MENSAGEM_DO_NUMERO_DA_FAIXA),
  // Opcional: sem ele, o ano atual de São Paulo. Não pode ser do futuro (o caso de uso confere de novo com o relógio).
  ano: inteiroEntre(PRIMEIRO_ANO, 9999, MENSAGEM_DO_ANO)
    .refine(ano => ano <= anoAtualEmSaoPaulo(new Date()), MENSAGEM_DO_ANO)
    .optional(),
  justificativa: textoEntre(JUSTIFICATIVA.minimo, JUSTIFICATIVA.maximo, 'A justificativa'),
})
  // A faixa: o fim não vem antes do início e tem no máximo 1000 números (D-8). "when: () => true" roda
  // estas regras mesmo quando outro campo falhou: TODOS os problemas voltam na mesma resposta.
  .refine(p => !(typeof p.numeroInicial === 'number' && typeof p.numeroFinal === 'number') || p.numeroFinal >= p.numeroInicial, {
    message: 'O número final deve ser maior ou igual ao inicial.', path: ['numeroFinal'], when: () => true,
  })
  .refine(p => !(typeof p.numeroInicial === 'number' && typeof p.numeroFinal === 'number') || p.numeroFinal - p.numeroInicial + 1 <= MAXIMO_DE_NUMEROS_POR_FAIXA, {
    message: `A faixa pode ter no máximo ${MAXIMO_DE_NUMEROS_POR_FAIXA} números por pedido.`, path: ['numeroFinal'], when: () => true,
  })) {}

// O nosso registro da faixa (só com FISCAL_ANEXAR_REGISTRO=true). A justificativa não volta (o admin acabou de mandá-la).
const registroDaInutilizacao = z.object({
  id: z.string(), cnpjEmitente: z.string(), uf: z.string(), ambiente: z.number().int(), modelo: z.number().int(),
  serie: z.number().int(), ano: z.number().int(), numeroInicial: z.number().int(), numeroFinal: z.number().int(),
  situacao: z.enum(['ENVIANDO', 'INUTILIZADA', 'RECUSADA']), codigoSefaz: z.string().nullable(), motivo: z.string().nullable(),
  protocolo: z.string().nullable(), idDaRequisicao: z.string().nullable(), criadaEm: z.string(), atualizadaEm: z.string(),
})

export const respostaDaInutilizacao = z.object({
  cnpjEmitente: z.string(), ambiente: z.number().int(), modelo: z.number().int(), serie: z.number().int(), ano: z.number().int(),
  numeroInicial: z.number().int(), numeroFinal: z.number().int(),
  jaEstavaInutilizada: z.boolean().describe('true quando a faixa já estava inutilizada antes deste pedido'),
  codigoSefaz: z.string().nullable(), motivo: z.string().nullable(),
  protocolo: z.string().nullable().describe('null quando a Sefaz disse que a faixa já estava inutilizada (563/206)'),
  registro: registroDaInutilizacao.nullable().describe('O nosso registro da faixa, com FISCAL_ANEXAR_REGISTRO=true; senão null'),
})
