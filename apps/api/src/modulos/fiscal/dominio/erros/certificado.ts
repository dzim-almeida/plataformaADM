// ============================================================================
// Erros do fiscal: certificado digital e CNPJ (fiscal FIS-02 §4.3).
// ============================================================================

// ErroDeNegocio: o erro com código que a plataforma transforma em resposta HTTP.
import { ErroDeNegocio } from '../../../../plataforma/erros/erro-de-negocio'
// RecusaDoProvedor: o formato mínimo de uma recusa do provedor (o ErroDoProvedor da aplicação cabe nele).
import type { RecusaDoProvedor } from './provedor'

// A NotaBig recusou o certificado (senha errada, não é .pfx, CNPJ diferente, vencido, já
// cadastrado...). A mensagem é o TEXTO DA NOTABIG, sem tradução: ela ainda não manda um
// código por causa (N1). Os "errors" dela viram a lista de campos.
export function certificadoRecusado(erro: RecusaDoProvedor): ErroDeNegocio { // recebe o formato da recusa (não a classe da infra)
  const detalhes = erro.camposRecusados.length > 0 ? erro.camposRecusados : null
  return new ErroDeNegocio('CERTIFICADO_RECUSADO', erro.message, 'ENTRADA_INVALIDA', detalhes)
}

export function certificadoNaoEncontrado(): ErroDeNegocio {
  return new ErroDeNegocio('CERTIFICADO_NAO_ENCONTRADO', 'Não há certificado ativo para este CNPJ.', 'NAO_ENCONTRADO')
}

// A mesma mensagem do schema da rota (FIS-02 §4.1), para quando o caso de uso confere o CNPJ de novo.
export const MENSAGEM_DO_CNPJ = 'O CNPJ deve ter 14 dígitos e ser enviado entre aspas.'

// 422 no formato do pipe Zod da plataforma (ENTRADA_INVALIDA com a lista de campos).
export function cnpjInvalido(): ErroDeNegocio {
  return new ErroDeNegocio('ENTRADA_INVALIDA', 'Alguns campos estão inválidos.', 'ENTRADA_INVALIDA', [{ campo: 'cnpj', mensagem: MENSAGEM_DO_CNPJ }])
}
