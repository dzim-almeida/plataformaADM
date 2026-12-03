/**
 * ============================================================================
 * NOME DO ARQUIVO: uso-erp.middleware.ts
 * MÓDULO: USO DO ERP (pré-requisito 1 do plano de refatoração)
 * ============================================================================
 * O QUE ESTE ARQUIVO FAZ:
 * Olha cada requisição que chega à API e, QUANDO A RESPOSTA TERMINA, avisa o
 * `UsoErpService` se ela veio do ERP.
 *
 * POR QUE NO FIM DA RESPOSTA E NÃO NO COMEÇO:
 * No começo ainda não sabemos o resultado. Esperando o evento 'finish' da
 * resposta, a contagem pega TUDO, inclusive as recusas dos guards (um 403 de
 * licença revogada, um 401 de token vencido) — e são justamente essas que
 * mostram uma loja com problema. Um interceptor do Nest não veria essas
 * recusas, porque ele roda depois dos guards.
 *
 * O QUE CONTA COMO CHAMADA DO ERP:
 * - caminho começando por `/erp` ou `/licenca`, que são as portas do ERP;
 * - E sem usuário do painel na requisição. O controller `/licenca` também tem
 *   rotas do painel (bloquear, revogar...); essas chegam com o token de admin
 *   (`req.user`) e ficam de fora.
 *
 * O QUE NUNCA É LIDO:
 * A chave de ativação e o token. Da requisição só saem: método, padrão da
 * rota, cabeçalho de versão, status da resposta e o `licencaId`.
 * ============================================================================
 */
import { Inject, Injectable, NestMiddleware } from '@nestjs/common'
import type { NextFunction, Request, Response } from 'express'
import { ROTA_INEXISTENTE, UsoErpService, normalizarVersao } from './uso-erp.service'

/// Prefixos de caminho que pertencem ao ERP.
const PREFIXOS_ERP = ['/erp', '/licenca']

/// Formato de um UUID (o `licencaId` é um). Serve para não aceitar qualquer
/// texto vindo do corpo como se fosse uma licença.
const FORMATO_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Diz se o caminho é de uma rota do ERP. `/erp` e `/erp/...` contam;
 * `/erpxyz` não (por isso a comparação com a barra).
 */
export function ehCaminhoDoErp(caminho: string): boolean {
  return PREFIXOS_ERP.some(p => caminho === p || caminho.startsWith(`${p}/`))
}

/**
 * Descobre qual licença fez a chamada, sem ler segredo nenhum.
 *
 * 1. Rotas com token de licença: o `ErpLicencaGuard` já conferiu a assinatura
 *    do token e deixou o conteúdo em `req.erp`. É a fonte confiável.
 * 2. Rotas públicas (heartbeat, desconectar): o ERP manda o `licencaId` no
 *    corpo. Esse valor não é conferido por assinatura, então só é aceito se
 *    tiver formato de UUID e se a API ACEITOU a chamada (status abaixo de 400).
 *    Assim um corpo inventado e recusado não vira "loja" na contagem.
 */
export function licencaDaRequisicao(req: Request, status: number): string | undefined {
  // `req.erp` não existe no tipo do Express; o guard é quem o cria.
  const doToken = (req as any).erp?.licencaId
  if (typeof doToken === 'string' && FORMATO_UUID.test(doToken)) return doToken

  // Chamada recusada: não confiamos no corpo.
  if (status >= 400) return undefined

  // `req.body` pode nem ser objeto (GET sem corpo); o `?.` evita erro.
  const doCorpo = (req.body as any)?.licencaId
  if (typeof doCorpo === 'string' && FORMATO_UUID.test(doCorpo)) return doCorpo

  return undefined
}

@Injectable()
export class UsoErpMiddleware implements NestMiddleware {
  // O `@Inject` explícito faz a injeção funcionar também nos testes (que rodam
  // com tsx, e o tsx não gera os metadados de tipo que o Nest usaria).
  constructor(@Inject(UsoErpService) private readonly uso: UsoErpService) {}

  use(req: Request, res: Response, next: NextFunction): void {
    // `originalUrl` é o caminho como chegou, com a query (?a=b). Cortamos a query.
    const caminho = req.originalUrl.split('?')[0]

    // Não é rota do ERP: segue sem registrar nada.
    if (!ehCaminhoDoErp(caminho)) return next()

    // 'finish' dispara quando a resposta acabou de ser enviada ao cliente.
    // `once` garante que o registro aconteça uma vez só.
    res.once('finish', () => {
      try {
        // Chamada do painel (token de admin): não é o ERP.
        if ((req as any).user) return

        this.uso.registrar({
          metodo:    req.method,
          // `req.route.path` é o PADRÃO da rota ('/licenca/:id/renovar'), não o
          // caminho com o ID real. Sem padrão = caminho que não existe (404).
          rota:      req.route?.path ?? ROTA_INEXISTENTE,
          // O Express guarda os nomes de cabeçalho em minúsculas.
          versao:    normalizarVersao(req.headers['x-erp-versao']),
          status:    res.statusCode,
          licencaId: licencaDaRequisicao(req, res.statusCode),
        })
      } catch {
        // Contagem é observação, não regra de negócio: um erro aqui nunca pode
        // atrapalhar a API. Engolimos de propósito.
      }
    })

    // Deixa a requisição seguir para os guards e o controller.
    next()
  }
}
