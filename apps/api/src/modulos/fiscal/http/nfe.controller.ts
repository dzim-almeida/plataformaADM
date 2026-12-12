// ============================================================================
// Rotas /v2/fiscal/nfe (fiscal FIS-03: conferir; a FIS-04 acrescenta emitir e
// consultar). Só o admin chama, só em homologação nesta fase.
//
// O controller só recebe a requisição e entrega a UM caso de uso. O pipe global
// já conferiu o corpo; a plataforma embrulha a resposta em { data }.
// ============================================================================
import { Body, Controller, HttpCode, Post, Req } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import type { Request } from 'express'
import { RespostaV2 } from '../../../plataforma/http/openapi'
import { RotaDoAdmin } from '../../../plataforma/seguranca/decorators'
import { ConferirNota } from '../aplicacao/conferir-nota'
import type { PedidoDeNota } from '../aplicacao/portas/emissor-fiscal'
import { PedidoDeConferenciaDto, respostaDaConferencia } from './esquemas'
import { contextoDaRequisicao } from './id-da-requisicao'

@ApiTags('fiscal (painel)')
@Controller('v2/fiscal/nfe')
export class NfeController {
  constructor(private readonly conferirNota: ConferirNota) {}

  // Confere a nota na NotaBig SEM emitir: não grava nada, então responde 200 (não 201).
  @Post('conferir')
  @HttpCode(200) // POST responde 201 por padrão; conferir não cria nada
  @RotaDoAdmin()
  @RespostaV2(respostaDaConferencia, 'ConferenciaDaNota')
  conferir(@Req() req: Request, @Body() corpo: PedidoDeConferenciaDto) {
    // O corpo vai INTEIRO para a NotaBig (campos extras incluídos), no formato dela.
    return this.conferirNota.executar({ ...contextoDaRequisicao(req), pedido: corpo as PedidoDeNota })
  }
}
