// ============================================================================
// O que as rotas antigas da licença fazem (licença SPEC-08).
//
// O legado tem cada rota em dois caminhos (/erp/conectar e /licenca/conectar) com o mesmo comportamento. Os
// dois controllers ficam finos e chamam esta classe, para não existirem duas cópias do mesmo código.
// Aqui não há regra de negócio: valida o corpo como o legado, chama o caso de uso e traduz o resultado.
// ============================================================================
import { Inject, Injectable } from '@nestjs/common'
import type { Request } from 'express'
import { ErroDeNegocio } from '../../../plataforma/erros/erro-de-negocio'
import { ErroNoFormatoLegado } from '../../../plataforma/http/formato-legado.decorator'
import type { Diario } from '../../../plataforma/nucleo/diario'
import {
  ConectarErp, DesconectarErp, LEITURA_DA_LICENCA, ObterChavePublica, RegistrarHeartbeat, ValidarLicenca, type LeituraDaLicenca,
} from '../../licenca'
import { ERRO_DA_LICENCA, validarComoOLegado } from '../comum/validar-como-o-legado'
import { conectarSchema, desconectarSchema, heartbeatSchema, validarSchema } from './esquemas-do-legado'
import {
  erroDoConectarAntigo, erroDoHeartbeatAntigo, respostaDoConectarAntigo, respostaDoDesconectarAntigo, respostaDoValidarAntigo, type ErroAntigo,
} from './traduzir-licenca'

// O nome pelo qual esta classe pede o diário (o log) ao Nest.
export const DIARIO_DA_LICENCA_LEGADA = Symbol('DiarioDaLicencaLegada')

@Injectable()
export class RotasAntigasDaLicenca {
  // As classes o Nest acha sozinho; as interfaces precisam do @Inject(nome).
  constructor(
    private readonly conectarErp: ConectarErp,
    private readonly validarLicenca: ValidarLicenca,
    private readonly registrarHeartbeat: RegistrarHeartbeat,
    private readonly desconectarErp: DesconectarErp,
    private readonly obterChavePublica: ObterChavePublica,
    @Inject(LEITURA_DA_LICENCA) private readonly leitura: LeituraDaLicenca,
    @Inject(DIARIO_DA_LICENCA_LEGADA) private readonly diario: Diario,
  ) {}

  async conectar(req: Request, corpo: unknown) {
    const dados = validarComoOLegado(conectarSchema, corpo, req.url, ERRO_DA_LICENCA)
    let licencaId: string | null = null // fica null se a conexão for recusada
    try {
      // "exigirHwid: false": só a rota antiga aceita sem a máquina. "|| null": nome vazio = não informado.
      const conexao = await this.conectarErp.executar({
        chave: dados.chave, hwid: dados.hwid ?? null, nomeComputador: dados.nomeComputador || null, exigirHwid: false,
      })
      licencaId = conexao.licencaId
      return respostaDoConectarAntigo(conexao)
    } catch (erro) {
      throw noFormatoAntigo(erro, erroDoConectarAntigo, req)
    } finally {
      this.anotarSemHwid(req, 'conectar', dados.hwid, licencaId) // "finally" roda nos dois casos: aceita ou recusada
    }
  }

  async validar(req: Request, corpo: unknown) {
    const dados = validarComoOLegado(validarSchema, corpo, req.url, ERRO_DA_LICENCA)
    const validacao = await this.validarLicenca.executar({ chave: dados.chave, hwid: dados.hwid ?? null })
    this.anotarSemHwid(req, 'validar', dados.hwid, validacao.licencaId)
    return respostaDoValidarAntigo(validacao)
  }

  async heartbeat(req: Request, corpo: unknown) {
    const doToken = req.erp ?? null // null = o app não mandou token (versão antiga)
    // 1. Token de máquina revogada: 401 antes de tudo, até do corpo inválido (no legado, quem faz isso é o guard).
    if (doToken?.hwid && (await this.leitura.hwidRevogado(doToken.licencaId, doToken.hwid)))
      throw erroAntigo({ status: 401, corpo: { message: 'Esta máquina não é mais o servidor desta licença.', codigo: 'LICENCA_HWID_REVOGADO' } }, req)

    // 2. O corpo e o caso de uso. O "totalUsuarios" do corpo é ignorado: quem conta é o servidor.
    const dados = validarComoOLegado(heartbeatSchema, corpo, req.url, ERRO_DA_LICENCA)
    try {
      return await this.registrarHeartbeat.executar({ licencaId: dados.licencaId, hwid: dados.hwid ?? null, doToken })
    } catch (erro) {
      throw noFormatoAntigo(erro, erroDoHeartbeatAntigo, req)
    }
  }

  async desconectar(req: Request, corpo: unknown) {
    const dados = validarComoOLegado(desconectarSchema, corpo, req.url, ERRO_DA_LICENCA)
    return respostaDoDesconectarAntigo(await this.desconectarErp.executar({ licenca: { chave: dados.chave }, hwid: dados.hwid ?? null }))
  }

  chavePublica() {
    return { publicKey: this.obterChavePublica.executar().chavePublicaPem } // o nome do campo é o do legado
  }

  // Uma linha de log por chamada sem a máquina (D-11). Quando ficar uma semana sem nenhuma, a rota antiga pode
  // passar a recusar. NUNCA escreve a chave de ativação. hwid vazio ('') conta como "sem".
  private anotarSemHwid(req: Request, rota: 'conectar' | 'validar', hwid: string | undefined, licencaId: string | null) {
    if (hwid) return
    const versaoErp = req.header('x-erp-versao')?.slice(0, 20) ?? null // cortada: é um texto que vem de fora
    this.diario.info('ERP chamou sem a identificação da máquina', { evento: 'licenca_sem_hwid', semHwid: true, rota, licencaId, versaoErp })
  }
}

// Monta o erro que a plataforma devolve sem mexer: { statusCode, path, message, codigo? }, como o filtro do legado.
const erroAntigo = ({ status, corpo }: ErroAntigo, req: Request) => new ErroNoFormatoLegado(status, { statusCode: status, path: req.url, ...corpo })

// Erro de negócio → traduzido. Qualquer outro (o banco caiu, por exemplo) segue como veio, e vira 500.
const noFormatoAntigo = (erro: unknown, traduzir: (erro: ErroDeNegocio) => ErroAntigo, req: Request) =>
  erro instanceof ErroDeNegocio ? erroAntigo(traduzir(erro), req) : erro
