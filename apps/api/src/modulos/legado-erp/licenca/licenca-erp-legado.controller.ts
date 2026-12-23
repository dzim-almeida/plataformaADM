// ============================================================================
// As GÊMEAS das rotas antigas da licença: /licenca/conectar, /licenca/validar... (licença SPEC-08).
// Mesmo comportamento de /erp/*; existem porque versões antigas do app usam este caminho. As rotas do PAINEL em
// /licenca/* (listar, renovar...) continuam no legado (SPEC-13).
// Os POST respondem 201, como no legado (por isso não há @HttpCode).
// ============================================================================
import { Body, Controller, Get, Post, Req, UseInterceptors } from '@nestjs/common'
import type { Request } from 'express'
import { FormatoLegado } from '../../../plataforma/http/formato-legado.decorator'
import { RotaDoErpLegadaTokenOpcional, RotaPublica } from '../../../plataforma/seguranca/decorators'
import { RotasDaLicencaLigadas } from '../../licenca'
import { RotasAntigasDaLicenca } from './rotas-antigas-da-licenca'

@Controller('licenca')
@FormatoLegado() //                       sem { data } e erro em { statusCode, path, message, codigo? }
@UseInterceptors(RotasDaLicencaLigadas) // LICENCA_ROTAS_ATIVAS=false → 503 (quem atende é o legado)
export class LicencaErpLegadoController {
  constructor(private readonly rotas: RotasAntigasDaLicenca) {}

  // @RotaPublica: sem token, como no legado. Quem prova a licença é a chave, no corpo.
  @Post('conectar') @RotaPublica()
  conectar(@Req() req: Request, @Body() corpo: unknown) { return this.rotas.conectar(req, corpo) }

  @Post('validar') @RotaPublica()
  validar(@Req() req: Request, @Body() corpo: unknown) { return this.rotas.validar(req, corpo) }

  // Token opcional: as versões instaladas do app ainda não mandam. Este carimbo também deixa a rota fora do guard
  // global da licença até a SPEC-15 (P-08): a recusa sai no formato e com o status antigos.
  @Post('heartbeat') @RotaDoErpLegadaTokenOpcional()
  heartbeat(@Req() req: Request, @Body() corpo: unknown) { return this.rotas.heartbeat(req, corpo) }

  @Post('desconectar') @RotaPublica()
  desconectar(@Req() req: Request, @Body() corpo: unknown) { return this.rotas.desconectar(req, corpo) }

  @Get('chave-publica') @RotaPublica()
  chavePublica() { return this.rotas.chavePublica() }
}
