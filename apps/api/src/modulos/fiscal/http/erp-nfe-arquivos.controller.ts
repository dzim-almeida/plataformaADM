// ============================================================================
// Arquivos da nota pelo ERP (fiscal FIS-09 §4.1): XML, DANFE e os arquivos dos eventos.
//
// Como no painel (FIS-06), a plataforma é um "proxy autenticado": pede o arquivo à NotaBig com o
// token dela (que nunca sai do servidor) e repassa os BYTES, sem o envelope { data }. Cada método
// recebe o Response do Express com @Res() SEM "passthrough": quem escreve a resposta é o
// enviarArquivo(). Se o caso de uso lançar erro, nada foi escrito e o filtro da plataforma
// responde { erro } normalmente. O CNPJ é o da licença (nunca vem da URL).
// ============================================================================
import { Controller, Get, Param, Req, Res } from '@nestjs/common'
import { ApiProduces, ApiResponse, ApiTags } from '@nestjs/swagger'
import type { Request, Response } from 'express'
import { LicencaDoErp, RotaDoErp, type LicencaDoToken } from '../../../plataforma/seguranca/decorators'
import { ExigeModulo } from '../../licenca' // o carimbo lido pelo guard global da licença
import { LerEmitenteDaFicha } from '../aplicacao/erp/ler-emitente-da-ficha'
import { BaixarArquivo } from '../aplicacao/arquivos/baixar-arquivo'
import type { QualArquivo } from '../dominio/arquivo'
import { contextoDoErp } from './emitente-do-erp'
import { enviarArquivo } from './enviar-arquivo'
import { ParametroDaCartaDto, ParametroDaRefDto } from './esquemas'
import { ErrosDaRota } from './respostas-de-erro'

// Como o 200 aparece no OpenAPI: o corpo é o próprio arquivo (texto XML ou PDF binário).
const XML = { 'application/xml': { schema: { type: 'string' as const } } }
const PDF = { 'application/pdf': { schema: { type: 'string' as const, format: 'binary' } } }

// Os erros comuns das rotas de arquivo da NOTA (XML e DANFE).
const ERROS_DA_NOTA = {
  401: 'LICENCA_HWID_REVOGADO',
  403: 'LICENCA_<STATUS>, MODULO_FISCAL_NAO_CONTRATADO',
  404: 'LICENCA_NAO_ENCONTRADA, NOTA_NAO_ENCONTRADA',
  409: 'EMPRESA_FISCAL_NAO_CONFIGURADA, NOTA_SEM_ARQUIVO_AUTORIZADO',
  422: 'ENTRADA_INVALIDA',
  429: null,
  503: 'NOTABIG_NAO_CONFIGURADA, NOTABIG_SEM_RESPOSTA, NOTABIG_RESPOSTA_INESPERADA, NOTABIG_ARQUIVO_CORROMPIDO, NOTABIG_SEM_PERMISSAO, NOTABIG_CREDENCIAL_RECUSADA',
}
// Nos arquivos de EVENTO o 404 e o 409 mudam de sentido (como no painel).
const ERROS_DO_CANCELAMENTO = { ...ERROS_DA_NOTA, 404: 'LICENCA_NAO_ENCONTRADA, CANCELAMENTO_NAO_ENCONTRADO', 409: 'EMPRESA_FISCAL_NAO_CONFIGURADA, EVENTO_SEM_COMPROVANTE' }
const ERROS_DA_CARTA = { ...ERROS_DA_NOTA, 404: 'LICENCA_NAO_ENCONTRADA, CARTA_NAO_ENCONTRADA', 409: 'EMPRESA_FISCAL_NAO_CONFIGURADA, EVENTO_SEM_COMPROVANTE' }

@ApiTags('fiscal (ERP)')
@Controller('v2/erp/fiscal/nfe')
@ExigeModulo('NFE') // vale para todas as rotas da classe: o guard global da licença recusa quem não tem o módulo
export class ErpNfeArquivosController {
  constructor(
    private readonly lerEmitente: LerEmitenteDaFicha,
    private readonly baixarArquivo: BaixarArquivo,
  ) {}

  // Baixa o arquivo pedido e escreve na resposta (a parte comum de todas as rotas).
  private async entregar(req: Request, res: Response, licenca: LicencaDoToken, ref: string, qual: QualArquivo) {
    // O CNPJ e o ambiente vêm da ficha da licença do token. A licença já foi conferida pelo guard global dela.
    const emitente = await this.lerEmitente.executar(licenca.licencaId)
    const arquivo = await this.baixarArquivo.executar({ ...contextoDoErp(req, emitente), ref, cnpj: emitente.cnpj, qual })
    enviarArquivo(res, arquivo)
  }

  // O XML autorizado da NF-e (procNFe: nota assinada + protocolo).
  @Get(':ref/xml')
  @RotaDoErp()
  @ApiProduces('application/xml')
  @ApiResponse({ status: 200, description: 'procNFe (nota assinada + protocolo), como a NotaBig guarda. Sem envelope { data }.', content: XML })
  @ErrosDaRota(ERROS_DA_NOTA)
  async xmlDaNota(@Req() req: Request, @LicencaDoErp() licenca: LicencaDoToken, @Param() p: ParametroDaRefDto, @Res() res: Response) {
    await this.entregar(req, res, licenca, p.ref, { tipo: 'XML_DA_NOTA' })
  }

  // O DANFE em PDF. Em homologação sai com "SEM VALOR FISCAL" (a marca é da NotaBig).
  @Get(':ref/danfe')
  @RotaDoErp()
  @ApiProduces('application/pdf')
  @ApiResponse({ status: 200, description: 'DANFE em PDF (A4), como a NotaBig gera. Sem envelope { data }.', content: PDF })
  @ErrosDaRota(ERROS_DA_NOTA)
  async danfe(@Req() req: Request, @LicencaDoErp() licenca: LicencaDoToken, @Param() p: ParametroDaRefDto, @Res() res: Response) {
    await this.entregar(req, res, licenca, p.ref, { tipo: 'DANFE' })
  }

  // O XML do cancelamento (procEventoNFe).
  @Get(':ref/cancelamento/xml')
  @RotaDoErp()
  @ApiProduces('application/xml')
  @ApiResponse({ status: 200, description: 'procEventoNFe do cancelamento, como a NotaBig guarda. Sem envelope { data }.', content: XML })
  @ErrosDaRota(ERROS_DO_CANCELAMENTO)
  async xmlDoCancelamento(@Req() req: Request, @LicencaDoErp() licenca: LicencaDoToken, @Param() p: ParametroDaRefDto, @Res() res: Response) {
    await this.entregar(req, res, licenca, p.ref, { tipo: 'XML_DO_CANCELAMENTO' })
  }

  // O XML de uma carta de correção. A sequência (1 a 20) vem do caminho.
  @Get(':ref/carta-correcao/:sequencia/xml')
  @RotaDoErp()
  @ApiProduces('application/xml')
  @ApiResponse({ status: 200, description: 'procEventoNFe da carta de correção, como a NotaBig guarda. Sem envelope { data }.', content: XML })
  @ErrosDaRota(ERROS_DA_CARTA)
  async xmlDaCarta(@Req() req: Request, @LicencaDoErp() licenca: LicencaDoToken, @Param() p: ParametroDaCartaDto, @Res() res: Response) {
    await this.entregar(req, res, licenca, p.ref, { tipo: 'XML_DA_CARTA', sequencia: p.sequencia })
  }

  // O PDF de uma carta de correção (A4).
  @Get(':ref/carta-correcao/:sequencia/pdf')
  @RotaDoErp()
  @ApiProduces('application/pdf')
  @ApiResponse({ status: 200, description: 'PDF da carta de correção (A4), como a NotaBig gera. Sem envelope { data }.', content: PDF })
  @ErrosDaRota(ERROS_DA_CARTA)
  async pdfDaCarta(@Req() req: Request, @LicencaDoErp() licenca: LicencaDoToken, @Param() p: ParametroDaCartaDto, @Res() res: Response) {
    await this.entregar(req, res, licenca, p.ref, { tipo: 'PDF_DA_CARTA', sequencia: p.sequencia })
  }
}
