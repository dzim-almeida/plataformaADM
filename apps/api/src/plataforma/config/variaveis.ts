// ============================================================================
// Peças prontas para descrever variáveis de ambiente com o Zod.
//
// A plataforma usa algumas no esquema dela (configuracao.ts) e os módulos usam
// as mesmas no esquema das variáveis deles (modulos/{módulo}/config.ts, decisão
// E-2 do dono). Assim, "true"/"false", linha vazia do .env e afins funcionam
// igual em todo lugar. Nada aqui lê o process.env: só descreve o formato.
// ============================================================================
import { z } from 'zod' // a biblioteca que confere o formato de cada valor

// Texto obrigatório: diz o NOME da variável que falta, nunca o valor dela.
export function obrigatoria(nome: string, tamanhoMinimo = 1) {
  // Com mínimo maior que 1, a mensagem também diz quantos caracteres são exigidos.
  const mensagem = tamanhoMinimo > 1
    ? `${nome} é obrigatória e precisa de ${tamanhoMinimo} caracteres ou mais`
    : `${nome} é obrigatória`
  // "error" vale para quando a variável nem existe; ".min" para quando existe mas é curta.
  return z.string({ error: mensagem }).min(tamanhoMinimo, mensagem)
}

// "a, b" vira ["a", "b"]; texto vazio vira [] (e não [""], que liberaria uma origem vazia).
export const listaSeparadaPorVirgula = z
  .string() //                                                                  a variável chega como texto
  .default('') //                                                                ausente conta como texto vazio
  .transform(texto => texto.split(',').map(item => item.trim()).filter(Boolean)) // corta nas vírgulas, tira espaços e itens vazios

// Variável de ambiente é sempre texto: "true"/"false" vira booleano de verdade.
export const booleano = z.enum(['true', 'false']).default('false').transform(valor => valor === 'true')

// A linha vazia do .env ("NOME=") vira "variável ausente", para valer o padrão (fiscal FIS-07).
// "preprocess" roda ANTES da conferência: o valor que segue para o schema já é undefined.
export const vazioViraAusente = (valor: unknown) => (valor === '' ? undefined : valor)

// Texto opcional em que a linha vazia do .env ("NOME=") conta como "não preenchido".
// O vazio é conferido PRIMEIRO: se viesse depois, o z.string() já aceitaria o "" como texto.
export const textoOpcional = z.literal('').transform(() => undefined).or(z.string().optional())
