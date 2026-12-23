// ============================================================================
// O guard GLOBAL da licença (licença SPEC-03 §6.2; acordo D-12).
//
// "Guard" é o porteiro que roda antes da rota. Este vale para o app inteiro (APP_GUARD, no
// licenca.module.ts) e roda DEPOIS do guard da plataforma, que já conferiu o token e a versão
// do ERP e gravou quem está chamando em req.erp. Roda ANTES da validação do corpo: máquina
// revogada recebe 401 mesmo mandando um corpo errado.
// Aqui não há regra: só lê os carimbos da rota e chama o caso de uso.
// ============================================================================
import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import type { Request } from 'express'
import { QUEM_PODE_CHAMAR, type QuemPodeChamar } from '../../../plataforma/seguranca/decorators'
import { VerificarAutorizacaoDoErp } from '../aplicacao/verificar-autorizacao-do-erp'
import { EXIGE_MODULO, PERMITE_CARENCIA, SEM_CONFERIR_SITUACAO, SEM_VERIFICACAO } from './carimbos'

@Injectable() // deixa o Nest criar o guard e entregar o que o construtor pede
export class AutorizacaoDoErpGuard implements CanActivate {
  constructor(
    private readonly verificar: VerificarAutorizacaoDoErp, // o caso de uso (que tem o cache)
    private readonly reflector: Reflector, //                 o leitor de carimbos do Nest
  ) {}

  // O Nest chama este método a cada requisição: true = passa; erro lançado = recusada.
  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    // Lê um carimbo: primeiro no método da rota; se não houver, na classe do controller.
    const carimbo = <T>(nome: string) => this.reflector.getAllAndOverride<T | undefined>(nome, [contexto.getHandler(), contexto.getClass()])

    // Só a rota do ERP no /v2 (carimbo 'erp') é assunto deste guard (P-08). A pública, a do painel e as antigas
    // ('erp-legado') passam direto: as antigas têm os guards delas até a SPEC-15.
    if (carimbo<QuemPodeChamar>(QUEM_PODE_CHAMAR) !== 'erp') return true
    // A rota pediu para ficar de fora (e escreveu o motivo).
    if (carimbo<string>(SEM_VERIFICACAO) !== undefined) return true

    const req = contexto.switchToHttp().getRequest<Request>()
    // Rota do ERP sem req.erp só acontece se a ordem dos guards estiver errada. É erro de PROGRAMAÇÃO:
    // melhor falhar alto do que deixar passar sem conferir.
    if (!req.erp) throw new Error('Guard da licença rodou antes do guard da plataforma.')

    await this.verificar.executar(
      { licencaId: req.erp.licencaId, hwid: req.erp.hwid },
      {
        modulo: carimbo<string>(EXIGE_MODULO) ?? null, //                    sem carimbo = não exige módulo
        permiteCarencia: carimbo<boolean>(PERMITE_CARENCIA) ?? false, //     sem carimbo = não aceita vencida
        semSituacao: carimbo<string>(SEM_CONFERIR_SITUACAO) !== undefined, // tem o carimbo = pula a situação
      },
    )
    return true // o caso de uso não lançou erro: pode passar
  }
}
