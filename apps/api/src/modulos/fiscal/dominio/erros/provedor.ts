// ============================================================================
// Erros do fiscal ligados à resposta do provedor (hoje a NotaBig).
//
// O ErroDoProvedor e a tradução dos desfechos comuns saíram daqui na fase 4 da
// refatoração (foram para aplicacao/portas/erro-do-provedor.ts e
// aplicacao/erros-do-provedor.ts): o domínio não conhece a infra. Ficaram só
// o que é regra pura: o 503 "resposta inesperada" e o FORMATO mínimo de uma
// recusa, que as funções de erro de cada assunto leem.
// ============================================================================
// ErroDeNegocio: o erro com código que a plataforma transforma em resposta HTTP.
import { ErroDeNegocio } from '../../../../plataforma/erros/erro-de-negocio'

// O que uma função de erro do domínio precisa ler de uma recusa do provedor. É só o
// "formato" (tipo estrutural): o ErroDoProvedor da aplicação já tem estes três campos,
// então pode ser passado direto, sem o domínio precisar importar a classe dele.
export interface RecusaDoProvedor {
  readonly message: string //                                                   o texto do provedor, sem alterar
  readonly camposRecusados: readonly { campo: string; mensagem: string }[] //  os campos que ele apontou
  // Dos extras, o domínio só lê a "camada" (o tipo completo, ExtrasDoErro, mora na aplicação e cabe aqui).
  readonly extras: { readonly camada?: string | null } //                        a camada da recusa ('conta', 'regras', 'sefaz' ou null)
}

// 503: a NotaBig respondeu algo que esta rota não espera (formato estranho, ou um desfecho
// que não deveria acontecer aqui). Problema para o suporte técnico olhar.
export function respostaInesperadaDaNotabig(): ErroDeNegocio {
  return new ErroDeNegocio('NOTABIG_RESPOSTA_INESPERADA', 'A NotaBig respondeu num formato inesperado. Avise o suporte técnico.', 'INDISPONIVEL')
}
