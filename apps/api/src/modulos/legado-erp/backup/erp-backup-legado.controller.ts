// ============================================================================
// As rotas ANTIGAS do backup chamadas pelo ERP instalado nas lojas (BKP-05 §6.1):
//   POST /erp/backup/url-upload · POST /erp/backup/confirmar
//   GET  /erp/backup/status     · POST /erp/backup/url-download
//
// Não tem regra de negócio: valida o corpo como o legado, chama o caso de uso do
// backup (pelo index.ts dele) e devolve a resposta no formato antigo.
// A ordem é a do legado: token (guard global) → máquina revogada (guard do backup)
// → corpo (aqui) → regra (caso de uso).
// ============================================================================
import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common'
import type { Request } from 'express'
import { FormatoLegado } from '../../../plataforma/http/formato-legado.decorator'
import { RotaDoErpLegada } from '../../../plataforma/seguranca/decorators'
// @LicencaDoErp(): o decorator comum que entrega { licencaId, hwid } lidos do token pelo guard global (o mesmo do /v2).
import { LicencaDoErp, type LicencaDoToken } from '../../../plataforma/seguranca/licenca-do-erp.decorator'
import { ConfirmarEnvio, ConsultarStatus, MaquinaNaoRevogadaGuard, SolicitarEnvio, SolicitarRestauracao } from '../../backup'
import { confirmarBackupSchema, urlDownloadBackupSchema, urlUploadBackupSchema } from './esquemas-do-legado'
// A validação comum das rotas antigas e o formato de erro do backup (BACKUP_DADOS_INVALIDOS + problemas do Zod).
import { ERRO_DO_BACKUP, validarComoOLegado } from '../comum/validar-como-o-legado'

// Os casos de uso do backup chamam o hwid do token de "hwidDoToken": esta conversão só troca esse nome
// (igual à do /v2 em backup/http/erp-backups.controller.ts). Quem é a licença vem SEMPRE do token, nunca do corpo.
const entradaDa = (licenca: LicencaDoToken) => ({ licencaId: licenca.licencaId, hwidDoToken: licenca.hwid })

@Controller('erp/backup')
@FormatoLegado() //                  sem { data } e erro no formato antigo { statusCode, path, message, codigo? }
@UseGuards(MaquinaNaoRevogadaGuard) // o mesmo guard do /v2: máquina revogada → 401 antes de olhar o corpo
export class ErpBackupLegadoController {
  constructor(
    private readonly solicitarEnvio: SolicitarEnvio,
    private readonly confirmarEnvio: ConfirmarEnvio,
    private readonly consultarStatus: ConsultarStatus,
    private readonly solicitarRestauracao: SolicitarRestauracao,
  ) {}

  // POST sem @HttpCode responde 201, como no legado (inclusive PULAR e AGUARDANDO).
  @Post('url-upload')
  @RotaDoErpLegada() // token RS256; X-ERP-Versao opcional (o ERP antigo não manda)
  // "req" continua aqui só para o req.url, que o erro no formato antigo põe em "path".
  urlUpload(@LicencaDoErp() licenca: LicencaDoToken, @Req() req: Request, @Body() corpo: unknown) {
    const dados = validarComoOLegado(urlUploadBackupSchema, corpo, req.url, ERRO_DO_BACKUP) // erro no formato antigo do backup
    return this.solicitarEnvio.executar({
      ...entradaDa(licenca), // licencaId e hwidDoToken, lidos do token
      hwidDoCorpo: dados.hwid, // nas rotas antigas o corpo traz o hwid, e ele tem de ser o do token
      tipo: dados.tipo === 'full' ? 'FULL' : 'FRAGMENTO', // o ERP manda em minúsculas; o domínio usa o nome do banco
      ciclo: dados.ciclo,
      tamanhoBytes: dados.tamanhoBytes,
      codigoConteudo: dados.codigoConteudo,
      origem: dados.origem,
    })
  }

  @Post('confirmar')
  @RotaDoErpLegada()
  confirmar(@LicencaDoErp() licenca: LicencaDoToken, @Req() req: Request, @Body() corpo: unknown) { // licença do token; req só para o req.url
    const dados = validarComoOLegado(confirmarBackupSchema, corpo, req.url, ERRO_DO_BACKUP) // erro no formato antigo do backup
    // Como no legado, a confirmação não confere o servidor: só se o envio é desta licença.
    return this.confirmarEnvio.executar({ licencaId: licenca.licencaId, uploadId: dados.uploadId, ok: dados.ok, erro: dados.erro })
  }

  @Get('status')
  @RotaDoErpLegada()
  status(@LicencaDoErp() licenca: LicencaDoToken) { // sem corpo: basta saber a licença e a máquina do token
    return this.consultarStatus.executar(entradaDa(licenca)) // devolve a situação do backup no formato antigo
  }

  @Post('url-download')
  @RotaDoErpLegada()
  urlDownload(@LicencaDoErp() licenca: LicencaDoToken, @Req() req: Request, @Body() corpo: unknown) { // licença do token; req só para o req.url
    const dados = validarComoOLegado(urlDownloadBackupSchema, corpo, req.url, ERRO_DO_BACKUP) // erro no formato antigo do backup
    return this.solicitarRestauracao.executar({ ...entradaDa(licenca), hwidDoCorpo: dados.hwid, ciclo: dados.ciclo })
  }
}
