// ============================================================================
// Leitura da resposta da NotaBig: corpo JSON, bytes de arquivo e cabeçalhos.
// Funções puras ou quase (só leem a resposta); quem decide o que fazer é o cliente.
// ============================================================================

// Retry-After em segundos inteiros; ausente ou em outro formato (data, texto) → null.
export function lerRetryAfter(valor: string | null): number | null {
  // Só aceita dígitos (ex.: "30"); o resto não sabemos interpretar.
  return valor !== null && /^\d+$/.test(valor.trim()) ? Number(valor.trim()) : null
}

// O motivo de um erro do fetch, sem copiar a mensagem original (ela pode ter a URL).
// "TimeoutError" = o tempo máximo acabou (vale também no meio da leitura do corpo).
export function motivoDaFalha(erro: unknown): string {
  // Tempo esgotado tem nome próprio; DNS, conexão recusada e afins viram "falha de rede".
  return erro instanceof Error && erro.name === 'TimeoutError' ? 'tempo esgotado' : 'falha de rede'
}

// O que o texto do corpo virou: o JSON lido, "VAZIO" (sem nada) ou "NAO_EH_JSON" (texto que não é JSON).
// Quem chama decide o que cada caso significa (num 2xx é resposta estranha; num 4xx é "sem mensagem").
export type CorpoLido = { json: unknown } | 'VAZIO' | 'NAO_EH_JSON'

// Lê o texto do corpo como JSON.
export function lerJson(texto: string): CorpoLido {
  // Corpo vazio (ou só espaços) pode acontecer num 404, por exemplo.
  if (texto.trim() === '') return 'VAZIO'
  try {
    // JSON.parse transforma o texto em objeto; lança erro se o texto não for JSON.
    return { json: JSON.parse(texto) }
  } catch {
    // Não é JSON: devolve a marca, sem o texto (ele não vai para o log).
    return 'NAO_EH_JSON'
  }
}

// O nome do arquivo que a NotaBig sugere no cabeçalho Content-Disposition
// (ex.: 'attachment; filename="X.xml"'); null quando não vem. O nome ainda passa pela
// regra de nome seguro (dominio/arquivo.ts) antes de ir para a nossa resposta.
export function lerNomeSugerido(cabecalho: string | null): string | null {
  // Sem o cabeçalho, não há nome sugerido.
  if (!cabecalho) return null
  // Aceita com ou sem aspas: filename="X.xml" ou filename=X.xml
  const achado = /filename="([^"]*)"|filename=([^;\s]+)/i.exec(cabecalho)
  // Pega o pedaço que casou (com aspas ou sem) e tira os espaços das pontas.
  const nome = achado ? (achado[1] ?? achado[2] ?? '').trim() : ''
  // Nome vazio é o mesmo que nenhum nome.
  return nome === '' ? null : nome
}

// Lê o corpo como BYTES, contando o tamanho. Passou do limite: cancela a leitura e desiste
// ANTES de juntar tudo na memória. ("resposta.body" é um "stream": os bytes chegam aos pedaços.)
export async function lerBytesComLimite(resposta: Response, limite: number): Promise<Buffer | 'GRANDE_DEMAIS'> {
  // Atalho: se a NotaBig já disse o tamanho (Content-Length) e ele passa do limite, nem começa a ler.
  const declarado = Number(resposta.headers.get('content-length') ?? NaN)
  if (Number.isFinite(declarado) && declarado > limite) {
    await resposta.body?.cancel() // fecha a conexão sem baixar
    return 'GRANDE_DEMAIS'
  }
  const leitor = resposta.body?.getReader() // o "leitor" entrega os pedaços um a um
  if (!leitor) return Buffer.alloc(0) // sem corpo: quem chama trata "vazio" como resposta estranha
  const pedacos: Uint8Array[] = [] //     os pedaços recebidos até agora
  let total = 0 //                        quantos bytes já chegaram
  for (;;) {
    const { done, value } = await leitor.read() // espera o próximo pedaço
    if (done) break //                             acabou o arquivo
    total += value.byteLength //                   soma o tamanho do pedaço
    if (total > limite) {
      await leitor.cancel() // para de receber: o resto nem chega
      return 'GRANDE_DEMAIS'
    }
    pedacos.push(value) //                         guarda o pedaço
  }
  // Junta os pedaços SEM converter para texto (converter estragaria um PDF).
  return Buffer.concat(pedacos, total)
}
