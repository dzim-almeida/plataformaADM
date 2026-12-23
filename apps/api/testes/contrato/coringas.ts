// ============================================================================
// Coringas (PLAT-07 §6.2): campos que mudam a cada chamada (ids, datas, URLs)
// não são comparados letra por letra; basta terem o mesmo FORMATO.
//
// O coringa <jwt-licenca> (licença SPEC-04) é diferente dos outros: no lugar do
// token fica um objeto com o CONTEÚDO dele, { "<jwt-licenca>": { ...claims } }.
// ============================================================================
import jwt from 'jsonwebtoken' //                       confere a assinatura do token da licença
import { chavesDeTeste } from './chaves-de-teste' // a chave pública do legado de teste

// Cada coringa e o formato que ele aceita (uma expressão regular, sem as âncoras ^ e $).
const FORMATOS: Record<string, string> = {
  '<uuid>': '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}',
  '<data-iso>': '\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(\\.\\d+)?Z',
  '<url-assinada>': 'https?://\\S+',
  '<ciclo-corrente>': '\\d{4}-\\d{2}-\\d{2}',
  '<texto>': '[\\s\\S]*',
}

// Valores do momento do teste que trocam um coringa por um valor exato
// (ex.: { '<ciclo-corrente>': '2026-11-30' }). Sem eles, vale o formato.
export type ValoresDoMomento = Partial<Record<string, string>>

// Escapa os caracteres especiais de expressão regular de um texto literal.
function escapar(texto: string): string {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// O texto gravado tem algum coringa?
export function temCoringa(texto: string): boolean {
  return /<[a-z-]+>/.test(texto) || texto === '<numero>'
}

// Um valor gravado (que pode ter coringas no meio) casa com o valor recebido?
export function casaComCoringa(gravado: string, recebido: unknown, momento: ValoresDoMomento = {}): boolean {
  // "<numero>" sozinho casa com qualquer número.
  if (gravado === '<numero>') return typeof recebido === 'number'
  if (typeof recebido !== 'string') return false
  // Monta uma expressão: cada coringa vira o formato dele (ou o valor do momento); o resto é literal.
  const partes = gravado.split(/(<[a-z-]+>)/)
  const padrao = partes
    .map(parte => {
      if (momento[parte] !== undefined) return escapar(momento[parte]!)
      return FORMATOS[parte] ?? escapar(parte)
    })
    .join('')
  return new RegExp(`^${padrao}$`).test(recebido)
}

// O nome do coringa do token da licença (a única chave do objeto gravado).
export const CORINGA_DO_JWT = '<jwt-licenca>'

// Confere o texto com a chave PÚBLICA de teste e devolve o conteúdo do token (as "claims").
// Devolve null quando não é um token, quando venceu ou quando outra chave o assinou.
export function lerJwtDaLicenca(texto: unknown): Record<string, unknown> | null {
  if (typeof texto !== 'string') return null // número, null, objeto... não é token
  try {
    // "algorithms: ['RS256']": recusa um token assinado de outro jeito, como o legado faz.
    return jwt.verify(texto, chavesDeTeste.publicKey, { algorithms: ['RS256'] }) as Record<string, unknown>
  } catch {
    return null // a biblioteca lança erro quando a assinatura não confere
  }
}

// O valor gravado é o objeto { "<jwt-licenca>": {...} }? Então devolve as claims gravadas; senão, null.
export function claimsGravadas(gravado: object): Record<string, unknown> | null {
  // "in" pergunta se o objeto tem aquela chave.
  return CORINGA_DO_JWT in gravado ? ((gravado as Record<string, unknown>)[CORINGA_DO_JWT] as Record<string, unknown>) : null
}

// Ao gravar: troca automaticamente UUIDs, datas ISO, URLs e tokens da licença pelos coringas, em qualquer profundidade.
export function aplicarCoringasAutomaticos(valor: unknown): unknown {
  if (typeof valor === 'string') {
    // Token da licença: guarda o conteúdo, nunca o texto. "iat" e "exp" (emitido em / vence em) são
    // números de segundos que mudam a cada chamada: viram <numero>.
    const claims = lerJwtDaLicenca(valor)
    if (claims) return { [CORINGA_DO_JWT]: { ...(aplicarCoringasAutomaticos(claims) as object), iat: '<numero>', exp: '<numero>' } }
    if (new RegExp(`^${FORMATOS['<url-assinada>']}$`).test(valor)) return '<url-assinada>'
    if (new RegExp(`^${FORMATOS['<data-iso>']}$`).test(valor)) return '<data-iso>'
    return valor.replace(new RegExp(FORMATOS['<uuid>']!, 'g'), '<uuid>')
  }
  if (Array.isArray(valor)) return valor.map(aplicarCoringasAutomaticos)
  if (valor && typeof valor === 'object')
    return Object.fromEntries(Object.entries(valor).map(([chave, item]) => [chave, aplicarCoringasAutomaticos(item)]))
  return valor
}
