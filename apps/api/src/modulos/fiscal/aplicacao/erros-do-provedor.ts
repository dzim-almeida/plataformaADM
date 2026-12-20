// ============================================================================
// Tradução dos desfechos COMUNS do ErroDoProvedor para ErroDeNegocio (fiscal FIS-01
// §6.3, tabela 4.2). Os casos de uso chamam esta função antes de o erro chegar ao controller.
//
// Mora na aplicação (e não no domínio) porque recebe o ErroDoProvedor, que é parte do
// contrato da porta com a infra (aplicacao/portas/erro-do-provedor.ts).
// (Fase 4 da refatoração: o conteúdo veio de dominio/erros.ts sem mudança.)
// ============================================================================
// ErroDeNegocio: o erro com código que a plataforma transforma em resposta HTTP.
import { ErroDeNegocio } from '../../../plataforma/erros/erro-de-negocio'
// O 503 "resposta inesperada" continua no domínio: ele não depende do provedor para existir.
import { respostaInesperadaDaNotabig } from '../dominio/erros'
// O erro que a infra lança; aqui só lemos os campos dele (por isso "import type").
import type { ErroDoProvedor } from './portas/erro-do-provedor'

// O que o caso de uso informa para a tradução: o que um 404 significa NESTA rota,
// qual permissão a rota exige (vai na mensagem do 403) e o texto do "sem resposta".
export interface ComoTraduzir {
  quando404: 'CONFIGURACAO_INVALIDA' | ErroDeNegocio // rota sem recurso → configuração; com recurso → o erro dado
  permissao: string //                                  ex.: 'certificados:gerir'
  mensagemSemResposta?: string //                       padrão: "Sem resposta da NotaBig. Tente de novo em instantes."
}

// Traduz os desfechos COMUNS (tabela 4.2 da FIS-01). Todos com detalhes = null (api-contract §5).
// Os desfechos de recusa (RECUSADO_*, EM_ANDAMENTO) são traduzidos pela spec de cada rota.
export function traduzirErroDoProvedor(erro: ErroDoProvedor, como: ComoTraduzir): ErroDeNegocio {
  switch (erro.desfecho) {
    case 'CREDENCIAL_RECUSADA':
      // 403 = o token existe, mas não tem a permissão desta rota; 401 = o token foi recusado.
      return erro.statusHttp === 403
        ? new ErroDeNegocio('NOTABIG_SEM_PERMISSAO',
            `O token da plataforma não tem a permissão ${como.permissao} na NotaBig. Avise o suporte técnico.`, 'INDISPONIVEL')
        : new ErroDeNegocio('NOTABIG_CREDENCIAL_RECUSADA',
            'A plataforma não conseguiu se autenticar na NotaBig. Avise o suporte técnico.', 'INDISPONIVEL')
    case 'NAO_ENCONTRADO':
      return como.quando404 === 'CONFIGURACAO_INVALIDA'
        ? new ErroDeNegocio('NOTABIG_CONFIGURACAO_INVALIDA', 'A plataforma está sem acesso ao ambiente de teste da NotaBig.', 'INDISPONIVEL')
        : como.quando404
    case 'LIMITE_EXCEDIDO': {
      // Sem o cabeçalho Retry-After, não sabemos quanto esperar: "em instantes".
      const segundos = erro.segundosParaEsperar
      return new ErroDeNegocio('NOTABIG_LIMITE_DE_PEDIDOS',
        segundos === null ? 'Muitos pedidos à NotaBig. Tente de novo em instantes.' : `Muitos pedidos à NotaBig. Tente de novo em ${segundos} segundos.`,
        'LIMITE_EXCEDIDO')
    }
    case 'INCERTO':
      // "Resposta estranha" (veio 2xx, mas fora do formato) tem código próprio; o resto é "sem resposta".
      return erro.statusHttp !== null && erro.statusHttp < 300
        ? respostaInesperadaDaNotabig()
        : new ErroDeNegocio('NOTABIG_SEM_RESPOSTA', como.mensagemSemResposta ?? 'Sem resposta da NotaBig. Tente de novo em instantes.', 'INDISPONIVEL')
    default:
      // Um desfecho de recusa chegou aqui: a spec da rota esqueceu de tratar. É bug: vira 500 no filtro.
      throw new Error(`desfecho ${erro.desfecho} sem tradução nesta rota`)
  }
}
