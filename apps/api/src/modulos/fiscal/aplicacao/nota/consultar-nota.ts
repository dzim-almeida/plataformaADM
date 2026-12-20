// ============================================================================
// Caso de uso: consultar uma NF-e na NotaBig — GET /v2/fiscal/nfe/{ref}?cnpj=
// (fiscal FIS-04 §6.6). A NotaBig devolve a nota como está (não fala com a
// Sefaz aqui). Se a nota tem registro nosso, ele é atualizado pelo
// ConfirmarNota; se não tem (emitida fora daqui), nada é criado.
// ============================================================================
import { notaNaoEncontrada } from '../../dominio/erros'
// ErroDoProvedor (e seus tipos): o erro que a infra lança quando a chamada ao provedor falha; mora nas portas.
import { ErroDoProvedor } from '../portas/erro-do-provedor'
// traduzirErroDoProvedor: traduz os desfechos comuns do provedor (403, 404, 429, sem resposta) para ErroDeNegocio.
import { traduzirErroDoProvedor } from '../erros-do-provedor'
import type { ConfirmarNota } from './confirmar-nota'
import { orientacaoDa, type ResultadoDaNota } from './emitir-nota'
import { exigirNotabigConfigurada, type OpcoesDoFiscal } from '../opcoes-do-fiscal'
// Contexto: o id da requisição e quem pediu, que toda chamada do fiscal leva junto (aplicacao/contexto.ts).
import type { Contexto } from '../contexto'
import type { EmissorFiscal, NotaDoProvedor } from '../portas/emissor-fiscal'
import type { RegistroDeNotas } from '../portas/registro-de-notas'

export class ConsultarNota {
  constructor(
    private readonly emissor: EmissorFiscal,
    private readonly registros: RegistroDeNotas,
    private readonly confirmar: ConfirmarNota,
    private readonly opcoes: OpcoesDoFiscal,
  ) {}

  async executar(entrada: Contexto & { cnpj: string; ref: string }): Promise<ResultadoDaNota> {
    exigirNotabigConfigurada(this.opcoes) // sem configuração → 503, sem chamar

    let nota: NotaDoProvedor
    try {
      nota = await this.emissor.consultar(entrada)
    } catch (erro) {
      if (!(erro instanceof ErroDoProvedor)) throw erro
      // 404 → NOTA_NAO_ENCONTRADA. O registro NÃO muda (D-4): o 404 também pode ser a
      // chave de teste errada, e marcar RECUSADA uma nota que talvez exista seria pior.
      // Nenhum erro da consulta mexe no registro.
      throw traduzirErroDoProvedor(erro, { quando404: notaNaoEncontrada(), permissao: 'nfe:consultar' })
    }

    // Só atualiza o registro que já existe; a consulta nunca cria registro.
    const registro = await this.registros.buscar({ cnpj: entrada.cnpj, ref: entrada.ref })
    const atualizado = await this.confirmar.aplicar(registro, nota, entrada.idDaRequisicao)
    return {
      nota,
      orientacao: orientacaoDa(nota, entrada.cnpj),
      registro: this.opcoes.anexarRegistro ? atualizado : null,
    }
  }
}
