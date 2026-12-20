// ============================================================================
// Caso de uso: conferir o certificado ATIVO de um CNPJ no cofre da NotaBig —
// GET /v2/fiscal/certificados/{cnpj} (fiscal FIS-02 §6.3).
// ============================================================================
import { avisoDoCertificado } from '../../dominio/aviso-de-vencimento'
// Os erros de negócio do fiscal (dominio/erros/ tem um arquivo por assunto e um index.ts que reexporta tudo).
import { certificadoNaoEncontrado } from '../../dominio/erros'
// ErroDoProvedor (e seus tipos): o erro que a infra lança quando a chamada ao provedor falha; mora nas portas.
import { ErroDoProvedor } from '../portas/erro-do-provedor'
// traduzirErroDoProvedor: traduz os desfechos comuns do provedor (403, 404, 429, sem resposta) para ErroDeNegocio.
import { traduzirErroDoProvedor } from '../erros-do-provedor'
import { exigirNotabigConfigurada, type OpcoesDoFiscal } from '../opcoes-do-fiscal'
// Contexto: o id da requisição e quem pediu, que toda chamada do fiscal leva junto (aplicacao/contexto.ts).
import type { Contexto } from '../contexto'
import type { CertificadoAtivo, CofreDeCertificados } from '../portas/cofre-de-certificados'

export class ConferirCertificado {
  constructor(
    private readonly cofre: CofreDeCertificados,
    private readonly opcoes: OpcoesDoFiscal,
  ) {}

  async executar(entrada: Contexto & { cnpj: string }): Promise<CertificadoAtivo & { aviso: string | null }> {
    exigirNotabigConfigurada(this.opcoes) // sem configuração → 503, sem chamar

    let certificado: CertificadoAtivo | null
    try {
      certificado = await this.cofre.buscarAtivo(entrada)
    } catch (erro) {
      if (!(erro instanceof ErroDoProvedor)) throw erro
      // O adaptador já transforma o 404 em null; esta linha cobre o caso de o 404 chegar mesmo assim.
      throw traduzirErroDoProvedor(erro, { quando404: certificadoNaoEncontrado(), permissao: 'certificados:gerir' })
    }
    if (certificado === null) throw certificadoNaoEncontrado() // 404: não há certificado ativo
    return { ...certificado, aviso: avisoDoCertificado(certificado.venceEmDias, this.opcoes.diasDeAviso) }
  }
}
