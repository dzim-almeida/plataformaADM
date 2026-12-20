// ============================================================================
// Pedaços de mensagem que mais de um arquivo de erro do fiscal usa.
// Fica FORA do index.ts desta pasta: é detalhe interno dos erros, não erro.
// ============================================================================

// O que a mensagem da Sefaz precisa: o código e o motivo (podem não vir).
export type RespostaDaSefaz = { codigoSefaz: string | null; motivo: string | null }
// Monta o trecho "código 539: motivo" (com um texto padrão quando a Sefaz não mandou o código ou o motivo).
export const daSefaz = (nota: RespostaDaSefaz) => `código ${nota.codigoSefaz ?? 'não informado'}: ${nota.motivo ?? 'sem motivo informado'}`

// Onde o admin consulta a situação da nota (a ref vai codificada porque fica no caminho da URL).
export const consultaDaNota = (ref: string, cnpj: string) => `GET /v2/fiscal/nfe/${encodeURIComponent(ref)}?cnpj=${cnpj}`
