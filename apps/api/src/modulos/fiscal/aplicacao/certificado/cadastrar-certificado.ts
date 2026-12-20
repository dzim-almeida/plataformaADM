// ============================================================================
// Caso de uso: enviar o certificado A1 de um CNPJ para o cofre da NotaBig —
// POST /v2/fiscal/certificados (fiscal FIS-02 §6.3).
//
// O certificado e a senha chegam embrulhados em Segredo (o controller embrulha):
// daqui para frente ninguém vê o texto, a não ser o adaptador da NotaBig.
// ============================================================================
import { avisoDoCertificado } from '../../dominio/aviso-de-vencimento'
import { ehCnpjValido } from '../../dominio/pedido'
// Os erros de negócio do fiscal (dominio/erros/ tem um arquivo por assunto e um index.ts que reexporta tudo).
import { certificadoRecusado, cnpjInvalido } from '../../dominio/erros'
// ErroDoProvedor (e seus tipos): o erro que a infra lança quando a chamada ao provedor falha; mora nas portas.
import { ErroDoProvedor } from '../portas/erro-do-provedor'
// traduzirErroDoProvedor: traduz os desfechos comuns do provedor (403, 404, 429, sem resposta) para ErroDeNegocio.
import { traduzirErroDoProvedor } from '../erros-do-provedor'
import { exigirNotabigConfigurada, type OpcoesDoFiscal } from '../opcoes-do-fiscal'
// Contexto: o id da requisição e quem pediu, que toda chamada do fiscal leva junto (aplicacao/contexto.ts).
import type { Contexto } from '../contexto'
import type { CertificadoAtivo, CofreDeCertificados, Segredo } from '../portas/cofre-de-certificados'

// Armadilha do reenvio (FIS-02 §4.3): se o POST esgotar o tempo e a NotaBig tiver gravado,
// reenviar o mesmo .pfx volta como "recusado". Por isso a mensagem manda consultar antes.
const SEM_RESPOSTA_NO_ENVIO = 'Sem resposta da NotaBig. Antes de reenviar, consulte o certificado: ele pode ter sido cadastrado.'

export class CadastrarCertificado {
  constructor(
    private readonly cofre: CofreDeCertificados,
    private readonly opcoes: OpcoesDoFiscal,
  ) {}

  async executar(entrada: Contexto & { cnpj: string; certificado: Segredo; senha: Segredo }): Promise<CertificadoAtivo & { aviso: string | null }> {
    exigirNotabigConfigurada(this.opcoes) // 1. sem configuração → 503, sem chamar
    // 2. O schema da rota já conferiu tudo; o CNPJ é conferido de novo por defesa
    //    (este caso de uso pode ser chamado de outro lugar no futuro).
    if (!ehCnpjValido(entrada.cnpj)) throw cnpjInvalido()

    let certificado: CertificadoAtivo
    try {
      certificado = await this.cofre.cadastrar(entrada)
    } catch (erro) {
      if (!(erro instanceof ErroDoProvedor)) throw erro
      // 422 da NotaBig (senha errada, não é .pfx, vencido, já cadastrado...) → CERTIFICADO_RECUSADO.
      if (erro.desfecho === 'RECUSADO_ANTES_DA_SEFAZ') throw certificadoRecusado(erro)
      // O resto é a tabela comum. Um POST não procura recurso: 404 = configuração errada.
      throw traduzirErroDoProvedor(erro, { quando404: 'CONFIGURACAO_INVALIDA', permissao: 'certificados:gerir', mensagemSemResposta: SEM_RESPOSTA_NO_ENVIO })
    }
    // O "aviso" usa os dias que a própria NotaBig calculou.
    return { ...certificado, aviso: avisoDoCertificado(certificado.venceEmDias, this.opcoes.diasDeAviso) }
  }
}
