// ============================================================================
// Rotas /v2/erp da licença (licença SPEC-07 §4): conectar, validar, heartbeat, encerrar e chave pública.
//
// O controller só recebe a requisição e entrega a UM caso de uso. A plataforma embrulha a resposta em { data }
// e transforma os erros em { erro }. Desligadas por padrão (LICENCA_ROTAS_ATIVAS).
// ============================================================================
import { Body, Controller, Get, HttpCode, Post, UseInterceptors } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { ErroDeNegocio } from '../../../plataforma/erros/erro-de-negocio'
import { RespostaV2 } from '../../../plataforma/http/openapi'
import { LicencaDoErp, RotaDoErp, RotaDoErpSemToken, type LicencaDoToken } from '../../../plataforma/seguranca/decorators'
import { ConectarErp } from '../aplicacao/conectar-erp'
import { DesconectarErp } from '../aplicacao/desconectar-erp'
import { ObterChavePublica } from '../aplicacao/obter-chave-publica'
import { RegistrarHeartbeat } from '../aplicacao/registrar-heartbeat'
import { ValidarLicenca } from '../aplicacao/validar-licenca'
import { erroDaValidacao, licencaNaoEncontrada, recusaDoErp } from '../dominio/erros'
import type { ValidadeDoToken } from '../dominio/token'
import { PermiteCarencia, SemVerificacaoDeLicenca } from './carimbos'
import {
  PedidoDeConexaoDto, PedidoDeValidacaoDto, respostaDaChavePublica, respostaDaConexao, respostaDaValidacao, respostaDoEncerramento, respostaDoHeartbeat,
} from './esquemas'
import { RotasDaLicencaLigadas } from './rotas-ligadas.interceptor'

// 20 tentativas por minuto por IP nas rotas que recebem a chave: quem tenta adivinhar chaves para aqui (S6).
const LIMITE_POR_IP = { default: { limit: 20, ttl: 60_000 } } // "ttl" = a janela, em milissegundos

// O que o conectar e o validar respondem em comum (os nomes são os do esquema em esquemas.ts).
const comToken = (r: { licencaId: string; limite: number; venceEm: Date | null; token: string; validade: ValidadeDoToken }) => ({
  licencaId: r.licencaId, limite: r.limite, venceEm: r.venceEm, token: r.token,
  proximaValidacaoEm: r.validade.proximaValidacaoEm, gracePeriodDias: r.validade.gracePeriodDias, emCarencia: r.validade.emCarencia,
  dataLimiteCarencia: r.validade.dataLimiteCarencia, diasRestantes: r.validade.diasRestantes, diasRestantesCarencia: r.validade.diasRestantesCarencia,
})

// No /v2, "detalhes" só existe no 422 (regra api-contract §5). O "motivo" e o "limite" que os casos de uso põem
// ali são para a tradução das rotas antigas: aqui saem.
const semDetalhes = (erro: unknown) => (erro instanceof ErroDeNegocio ? new ErroDeNegocio(erro.codigo, erro.mensagem, erro.tipo) : erro)

@ApiTags('licença (ERP)') // agrupa as rotas na documentação OpenAPI
@Controller('v2/erp')
@UseInterceptors(RotasDaLicencaLigadas) // vale para todas as rotas daqui: desligadas → 503
export class ErpLicencaController {
  // O Nest entrega os casos de uso já montados (licenca-do-erp.module.ts).
  constructor(
    private readonly conectarErp: ConectarErp,
    private readonly validarLicenca: ValidarLicenca,
    private readonly registrarHeartbeat: RegistrarHeartbeat,
    private readonly desconectarErp: DesconectarErp,
    private readonly obterChavePublica: ObterChavePublica,
  ) {}

  @Post('conexoes') // 201: cria a conexão desta máquina
  @RotaDoErpSemToken() // é esta rota que entrega o token
  @Throttle(LIMITE_POR_IP)
  @RespostaV2(respostaDaConexao, 'Conexao', 201)
  async conectar(@Body() corpo: PedidoDeConexaoDto) {
    // "|| null": nome vazio conta como não informado, para não apagar o que já estava gravado.
    const pedido = { chave: corpo.chave, hwid: corpo.hwid, nomeComputador: corpo.nomeComputador || null, exigirHwid: true }
    const conexao = await this.conectarErp.executar(pedido).catch(erro => { throw semDetalhes(erro) })
    return { ...comToken(conexao), reconexao: conexao.reconexao }
  }

  @Post('validacoes')
  @HttpCode(200) // POST responde 201 por padrão; validar não cria nada
  @RotaDoErpSemToken() // o token do caixa pode já ter vencido: quem prova a licença aqui é a chave
  @Throttle(LIMITE_POR_IP)
  @RespostaV2(respostaDaValidacao, 'Validacao')
  async validar(@Body() corpo: PedidoDeValidacaoDto) {
    const validacao = await this.validarLicenca.executar({ chave: corpo.chave, hwid: corpo.hwid })
    // O caso de uso responde "não é válida"; no /v2 isso é um erro com código (na rota antiga, continua resposta).
    if (!validacao.valida) throw semDetalhes(erroDaValidacao(validacao.motivo))
    return { ...comToken(validacao), status: validacao.status, isTrial: validacao.isTrial }
  }

  @Post('heartbeats')
  @HttpCode(200) // nada é criado para quem chama
  @RotaDoErp() // a plataforma confere a assinatura do token e a versão do ERP
  @PermiteCarencia() // o guard da licença aceita a vencida que ainda está na carência
  @RespostaV2(respostaDoHeartbeat, 'Heartbeat')
  heartbeat(@LicencaDoErp() licenca: LicencaDoToken) {
    // A licença e a máquina vêm do token assinado, nunca do corpo: ninguém bate heartbeat por outra loja.
    return this.registrarHeartbeat.executar({ licencaId: licenca.licencaId, hwid: licenca.hwid, doToken: licenca }).catch(erro => {
      // O guard guarda os fatos por até 30 s. Se a máquina foi revogada nesse meio-tempo, quem recusa é o caso de
      // uso, com outro código: trocamos pelo do guard, para o ERP ver sempre o mesmo 401 (P-11).
      if (erro instanceof ErroDeNegocio && erro.codigo === 'LICENCA_TRANSFERIDA') throw recusaDoErp('LICENCA_HWID_REVOGADO')
      throw semDetalhes(erro)
    })
  }

  @Post('conexoes/encerrar')
  @HttpCode(200) // encerrar não cria nada
  @RotaDoErp() // o token continua obrigatório: só a própria loja encerra a própria sessão
  @SemVerificacaoDeLicenca('A loja precisa poder sair mesmo com a licença recusada.') // dispensa o guard da licença (D8)
  @RespostaV2(respostaDoEncerramento, 'Encerramento')
  async encerrar(@LicencaDoErp() licenca: LicencaDoToken) {
    const { encontrada } = await this.desconectarErp.executar({ licenca: { licencaId: licenca.licencaId }, hwid: licenca.hwid })
    if (!encontrada) throw licencaNaoEncontrada() // 404
    return { encerrada: true }
  }

  @Get('chave-publica')
  @RotaDoErpSemToken() // é pública de verdade: só confere tokens, não cria
  @RespostaV2(respostaDaChavePublica, 'ChavePublica')
  chavePublica() {
    return this.obterChavePublica.executar()
  }
}
