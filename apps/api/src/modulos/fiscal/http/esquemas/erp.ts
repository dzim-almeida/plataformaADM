// ============================================================================
// Schemas Zod da interface do ERP (fiscal FIS-09 §4).
// As rotas /v2/erp/fiscal reaproveitam os esquemas de ENTRADA e de SAÍDA do painel. Só mudam duas
// coisas: o cancelamento e a carta NÃO têm o "cnpj" no corpo (o CNPJ é o da licença), e a "config" é nova.
// ============================================================================

// createZodDto: transforma um schema Zod numa classe que o NestJS usa para validar e documentar.
import { createZodDto } from 'nestjs-zod'
// z: a biblioteca Zod, que descreve o formato esperado de cada campo.
import { z } from 'zod'
// CORRECAO e JUSTIFICATIVA: os limites de tamanho dos textos, definidos no domínio.
import { CORRECAO, JUSTIFICATIVA } from '../../dominio/evento'
// textoEntre: texto com limite contado depois de tirar os espaços das pontas.
import { textoEntre } from './comum'

// POST /v2/erp/fiscal/nfe/{ref}/cancelamento: só a justificativa.
export class PedidoDeCancelamentoDoErpDto extends createZodDto(z.object({
  justificativa: textoEntre(JUSTIFICATIVA.minimo, JUSTIFICATIVA.maximo, 'A justificativa'),
})) {}

// POST /v2/erp/fiscal/nfe/{ref}/carta-correcao: só o texto da correção.
export class PedidoDeCartaDoErpDto extends createZodDto(z.object({
  correcao: textoEntre(CORRECAO.minimo, CORRECAO.maximo, 'A correção'),
})) {}

// GET /v2/erp/fiscal/config: o fiscal desta licença está pronto? Tudo vem da ficha local, sem chamar a NotaBig.
// Nunca leva certificado, senha nem token (saída fechada: só estes campos).
export const respostaDaConfigDoErp = z.object({
  cnpj: z.string().nullable().describe('CNPJ da ficha da licença, formatado (12.345.678/0001-95); null se não há ficha'),
  ambiente: z.number().int().nullable().describe('Ambiente da ficha: 1 = produção, 2 = homologação; null se não há ficha'),
  ambienteLiberado: z.boolean().describe('A plataforma deixa emitir neste ambiente hoje? (FISCAL_AMBIENTES_LIBERADOS)'),
  moduloNfe: z.boolean().describe('A licença tem o módulo NFE vigente (plano ou extra)?'),
  certificado: z.object({
    situacao: z.string().describe('Situação do certificado na ficha (ATIVO, VENCIDO ou AUSENTE)'),
    venceEm: z.string().nullable().describe('Vencimento do certificado na ficha, ISO 8601'),
  }).nullable().describe('Da ficha local (a NotaBig não é consultada); null se não há ficha'),
  pronto: z.boolean().describe('true só quando não há nenhuma pendência'),
  pendencias: z.array(z.enum(['LICENCA_NAO_ATIVA', 'MODULO_NFE_AUSENTE', 'EMPRESA_NAO_CONFIGURADA', 'CERTIFICADO_VENCIDO', 'AMBIENTE_NAO_LIBERADO']))
    .describe('O que impede de emitir, em ordem fixa'),
})
