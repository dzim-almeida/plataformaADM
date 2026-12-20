// ============================================================================
// Pedaços de schema Zod que mais de um arquivo de esquemas/ usa.
// Ficam FORA do index.ts: são detalhes de montagem, não schemas de rota.
// ============================================================================

// z: a biblioteca Zod, que descreve o formato esperado de cada campo.
import { z } from 'zod'
// PADRAO_DO_CNPJ: a regra do CNPJ (14 dígitos), num lugar só, no domínio.
import { PADRAO_DO_CNPJ } from '../../dominio/cnpj'
// MENSAGEM_DO_CNPJ: o texto do erro do CNPJ, o mesmo que o caso de uso usa ao conferir de novo.
import { MENSAGEM_DO_CNPJ } from '../../dominio/erros'
// TAMANHO_MAXIMO_DA_REF: quantos caracteres a ref pode ter (regra do domínio).
import { TAMANHO_MAXIMO_DA_REF } from '../../dominio/referencia'

// A mensagem de campo que faltou (ou veio null), igual em todas as rotas.
export const OBRIGATORIO = 'Campo obrigatório.'

// Escolhe a mensagem do erro: "Campo obrigatório." quando o valor nem veio (ou veio null);
// senão a mensagem do tipo errado. (O Zod chama esta função com o "problema" encontrado.)
export const seAusente = (mensagemDoTipo: string) => (problema: { input?: unknown }) =>
  problema.input === undefined || problema.input === null ? OBRIGATORIO : mensagemDoTipo

// Texto que NÃO pode chegar como número: 11222333000181 (número JSON) perde o zero à esquerda
// em outros casos (CEP, IE) e não é o formato da NotaBig. A mensagem explica o porquê.
export const texto = (mensagemSeNumero: string) => z.string({ error: seAusente(mensagemSeNumero) })

// Inteiro positivo (número e série DA NOTA; premissa DV-14: são inteiros, como na resposta da NotaBig).
export const inteiroPositivo = (mensagem: string) => z.number({ error: seAusente(mensagem) }).int(mensagem).positive(mensagem)

// A mensagem do erro da ref (tamanho de 1 até o máximo do domínio), igual em todas as rotas.
export const mensagemDaRef = `A ref deve ter de 1 a ${TAMANHO_MAXIMO_DA_REF} caracteres.`

// CNPJ: texto com 14 dígitos (no corpo do POST e no caminho do GET). A regra vem do domínio (PADRAO_DO_CNPJ).
export const cnpjDoCertificado = z.string({ error: MENSAGEM_DO_CNPJ }).regex(PADRAO_DO_CNPJ, MENSAGEM_DO_CNPJ)

// Texto com limite contado DEPOIS de tirar os espaços das pontas ("trim"). O texto que segue
// para o caso de uso já vem sem esses espaços.
export const textoEntre = (minimo: number, maximo: number, nome: string) => {
  const mensagem = `${nome} deve ter de ${minimo} a ${maximo} caracteres.`
  return z.string({ error: mensagem }).trim().min(minimo, mensagem).max(maximo, mensagem)
}

// Inteiro dentro de um intervalo, com a mesma mensagem para tipo errado e fora do intervalo.
export const inteiroEntre = (minimo: number, maximo: number, mensagem: string) =>
  z.number({ error: mensagem }).int(mensagem).min(minimo, mensagem).max(maximo, mensagem)
