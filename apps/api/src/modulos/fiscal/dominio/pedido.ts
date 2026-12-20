// ============================================================================
// Os campos básicos de todo pedido fiscal à NotaBig (fiscal FIS-02 e FIS-03 §6.1):
// o ambiente, o modelo do documento, a ref da nota e o CNPJ do emitente.
//
// Antes eram quatro arquivos pequenos (ambiente.ts, tipo-documento.ts, referencia.ts
// e cnpj.ts). Cada um continua numa "Parte" própria, com o texto que já tinha.
// ============================================================================
import { ambienteNaoLiberado, modeloNaoLiberado } from './erros'

// ----------------------------------------------------------------------------
// Parte 1. Ambiente fiscal (antes em ambiente.ts).
// ----------------------------------------------------------------------------
// Ambiente fiscal (fiscal FIS-03 §6.1): 1 = produção (nota de verdade),
// 2 = homologação (teste). Vai em CADA pedido à NotaBig.
export type Ambiente = 1 | 2

// Os liberados vêm da configuração (FISCAL_AMBIENTES_LIBERADOS, padrão só 2).
// Segurança dupla: o servidor de teste da NotaBig já trava a produção; nós travamos antes de chamar.
export function exigirAmbienteLiberado(ambiente: Ambiente, liberados: readonly Ambiente[]): void {
  // Passa o pedido e a lista para a mensagem dizer o que está liberado (FIS-11).
  if (!liberados.includes(ambiente)) throw ambienteNaoLiberado(ambiente, liberados)
}

// ----------------------------------------------------------------------------
// Parte 2. Modelo do documento (antes em tipo-documento.ts).
// ----------------------------------------------------------------------------
// ============================================================================
// Os documentos que a NotaBig emite (fiscal FIS-03 §6.1). NFS-e não existe
// neste contrato.
// ============================================================================
// "as const" fixa os valores (55 e 65), em vez de "qualquer número".
export const MODELO = { NFE: 55, NFCE: 65 } as const
export type Modelo = (typeof MODELO)[keyof typeof MODELO] // 55 | 65

// Nesta fase só a NF-e. A NFC-e entra depois mudando ESTA linha (o núcleo já recebe o modelo).
export const MODELOS_LIBERADOS: readonly Modelo[] = [MODELO.NFE]

// Recusa (409) um modelo ainda não liberado, ANTES de chamar a NotaBig.
export function exigirModeloLiberado(modelo: Modelo): void {
  if (!MODELOS_LIBERADOS.includes(modelo)) throw modeloNaoLiberado()
}

// ----------------------------------------------------------------------------
// Parte 3. A ref da nota (antes em referencia.ts).
// ----------------------------------------------------------------------------
// ============================================================================
// A "ref" da nota (fiscal FIS-03 §6.1).
//
// A ref é o NOSSO identificador da nota na NotaBig: única por CNPJ. Repetir a
// mesma ref devolve a mesma nota (idempotência), sem ir de novo à Sefaz.
// Obrigatória na emissão (FIS-04), opcional na conferência.
// ============================================================================
export const TAMANHO_MAXIMO_DA_REF = 60

// "ref is string" avisa ao TypeScript: quando a função devolve true, a ref é um texto.
export function ehReferenciaValida(ref: unknown): ref is string {
  return typeof ref === 'string' && ref.length >= 1 && ref.length <= TAMANHO_MAXIMO_DA_REF
}

// ----------------------------------------------------------------------------
// Parte 4. O CNPJ do emitente (antes em cnpj.ts).
// ----------------------------------------------------------------------------
// ============================================================================
// Regra do CNPJ nesta fase (fiscal FIS-02 §6.1): 14 DÍGITOS, sempre como TEXTO.
//
// Por que texto: como número JSON, "01234567000189" perde o zero da frente e
// vira outro CNPJ. Não conferimos os dígitos verificadores (quem valida de
// verdade é a NotaBig).
//
// Premissa DV-23: o CNPJ alfanumérico (letras nas 12 primeiras posições) ainda
// é recusado aqui; foi perguntado à NotaBig se ela aceita. Trocar a regra
// depois é mexer só neste arquivo.
// ============================================================================
export const PADRAO_DO_CNPJ = /^\d{14}$/

export function ehCnpjValido(valor: unknown): valor is string {
  return typeof valor === 'string' && PADRAO_DO_CNPJ.test(valor)
}

// CNPJ no log só mascarado (regra backend-architecture §6): 11222333000181 → 11**********81.
export function mascararCnpj(cnpj: string): string {
  if (cnpj.length < 5) return '*'.repeat(cnpj.length)
  return `${cnpj.slice(0, 2)}${'*'.repeat(cnpj.length - 4)}${cnpj.slice(-2)}`
}
