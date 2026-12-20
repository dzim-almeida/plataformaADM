// ============================================================================
// Schemas Zod do certificado A1 (fiscal FIS-02 §4.1 e §6.6).
// ============================================================================

// createZodDto: transforma um schema Zod numa classe que o NestJS usa para validar e documentar.
import { createZodDto } from 'nestjs-zod'
// z: a biblioteca Zod, que descreve o formato esperado de cada campo.
import { z } from 'zod'
// cnpjDoCertificado: o CNPJ como texto de 14 dígitos (regra do domínio), com a mensagem de sempre.
import { cnpjDoCertificado } from './comum'

// ── Certificado A1 (fiscal FIS-02 §4.1 e §6.6) ───────────────────────────────────

// Base64 "de verdade": só o alfabeto do base64, "=" só no fim e tamanho múltiplo de 4.
const BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/
// 50 KB do ARQUIVO .pfx decodificado (premissa N9, decisão D-1).
export const LIMITE_DO_PFX = 51_200
const MENSAGEM_DO_BASE64 = 'O certificado deve ser o arquivo .pfx em base64.'
const MENSAGEM_DA_SENHA = 'Informe a senha do certificado.'

// Quantos bytes o base64 vira, SEM decodificar: cada 4 letras viram 3 bytes, menos o "=" do fim.
const bytesDecodificados = (b64: string) => (b64.length / 4) * 3 - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0)


// POST /v2/fiscal/certificados — os mesmos nomes do cadastro da NotaBig (já em PT-BR, uma palavra).
export class EnvioDeCertificadoDto extends createZodDto(
  z.object({
    cnpj: cnpjDoCertificado,
    certificado: z.string({ error: MENSAGEM_DO_BASE64 })
      .min(4, MENSAGEM_DO_BASE64) //            vazio não é certificado
      .regex(BASE64, MENSAGEM_DO_BASE64)
      .refine(b64 => bytesDecodificados(b64) <= LIMITE_DO_PFX, 'O arquivo do certificado passa de 50 KB.'),
    senha: z.string({ error: MENSAGEM_DA_SENHA }).min(1, MENSAGEM_DA_SENHA).max(256, MENSAGEM_DA_SENHA), // D-2
  }),
) {}

// GET /v2/fiscal/certificados/{cnpj} — o parâmetro do caminho também passa pelo pipe (422 se inválido).
export class ParametroDoCnpjDto extends createZodDto(z.object({ cnpj: cnpjDoCertificado })) {}

// Saída das duas rotas: o certificado ativo, nos nossos nomes. O arquivo e a senha NUNCA voltam.
export const respostaDoCertificado = z.object({
  cnpj: z.string(),
  titular: z.string(),
  numeroSerie: z.string(),
  impressaoDigital: z.string().describe('SHA-256 do certificado, em hexadecimal'),
  validoDe: z.string().describe('ISO 8601'),
  validoAte: z.string().describe('ISO 8601'),
  venceEmDias: z.number().int().describe('Calculado pela NotaBig'),
  aviso: z.string().nullable().describe('Texto quando faltam FISCAL_AVISO_VENCIMENTO_DIAS dias ou menos; senão null'),
})
