// ============================================================================
// Valida o corpo, o cabeçalho ou a query de uma rota ANTIGA do ERP exatamente
// como o legado validava, para a resposta de erro sair byte a byte igual.
//
// Antes havia duas cópias quase iguais (backup/validar-como-o-legado.ts e
// fiscal/validar-fiscal-como-o-legado.ts). O que muda de um assunto para o
// outro é só o FORMATO do erro, então ele chega como parâmetro:
//
//   validarComoOLegado(schema, corpo, req.url, ERRO_DO_BACKUP)
//   validarComoOLegado(schema, corpo, req.url, ERRO_DO_FISCAL)
//   validarComoOLegado(schema, corpo, req.url, ERRO_DA_LICENCA)
//
// O resto é comum: status 400 e o "path" com o req.url (como o filtro do legado).
// ============================================================================
import type { z } from 'zod' // só os tipos do Zod (a validação em si vem do schema que chega por parâmetro)
import { ErroNoFormatoLegado } from '../../../plataforma/http/formato-legado.decorator' // o erro que a plataforma devolve sem mexer no corpo

// A lista de problemas que o Zod achou (campo, mensagem, código do problema...).
type ProblemasDoZod = z.core.$ZodIssue[]

// O pedaço do corpo do erro que muda de assunto para assunto: a mensagem, o código (opcional) e os detalhes.
// A ORDEM das chaves que a função devolve é a ordem em que elas saem no JSON da resposta.
export type FormatoDoErroDoLegado = (problemas: ProblemasDoZod) => { message: string; codigo?: string; detalhes: unknown }

// Formato do BACKUP (parseBody do erp-backup.service.ts do legado): código BACKUP_DADOS_INVALIDOS
// e os problemas do Zod sem tradução (o legado manda em inglês, do jeito que o Zod escreve).
export const ERRO_DO_BACKUP: FormatoDoErroDoLegado = problemas => ({
  message: 'Dados inválidos', //          a mensagem fixa do legado
  codigo: 'BACKUP_DADOS_INVALIDOS', //    o código que o ERP lê
  detalhes: problemas, //                 os problemas do Zod, inteiros
})

// Formato do FISCAL (parse da classe-base do FiscalController do legado): sem código e uma lista
// de { campo, mensagem }. Nunca devolve o VALOR recebido: o que entra pode ser segredo
// (senha do certificado, .pfx).
export const ERRO_DO_FISCAL: FormatoDoErroDoLegado = problemas => ({
  message: 'Estrutura JSON inválida', //  a mensagem fixa do legado
  detalhes: problemas.map(problema => ({
    campo: problema.path.join('.'), //    "emitente.cnpj"; vazio quando o próprio valor é o problema
    mensagem: problema.message, //        o texto do Zod, sem o valor recebido
  })),
})

// Formato da LICENÇA (parseBody do dispositivo.service.ts do legado): sem código, com os problemas do Zod inteiros.
export const ERRO_DA_LICENCA: FormatoDoErroDoLegado = problemas => ({ message: 'Dados inválidos', detalhes: problemas })

// "<Schema extends z.ZodType>": a função aceita qualquer schema do Zod e devolve o tipo que ele produz.
export function validarComoOLegado<Schema extends z.ZodType>(
  schema: Schema, //                       o formato esperado (vem de esquemas-do-legado.ts de cada assunto)
  valor: unknown, //                       o que chegou: corpo, cabeçalho ou query
  caminho: string, //                      req.url, que o filtro do legado põe em "path"
  formato: FormatoDoErroDoLegado, //       ERRO_DO_BACKUP, ERRO_DO_FISCAL ou ERRO_DA_LICENCA
): z.output<Schema> {
  // safeParse não lança: devolve { success: true, data } ou { success: false, error }.
  const resultado = schema.safeParse(valor)
  if (resultado.success) return resultado.data // válido: devolve o valor já convertido pelo schema
  // Inválido: 400 com statusCode e path primeiro e, depois, o pedaço próprio de cada assunto.
  throw new ErroNoFormatoLegado(400, { statusCode: 400, path: caminho, ...formato(resultado.error.issues) })
}
