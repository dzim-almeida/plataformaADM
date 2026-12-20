// ============================================================================
// As duas travas do ERP gravadas com o Prisma (fiscal FIS-13): idempotência e
// assinatura da venda. As portas que elas cumprem estão em aplicacao/portas/travas-do-erp.ts.
// ============================================================================
import { Injectable } from '@nestjs/common'
import { ClienteDoPrisma } from '../../../../plataforma/banco/prisma'
import type { AssinaturaDaNota, AssinaturasDasNotas, IdempotenciaDoErp, OperacaoIdempotente, RespostaGravada } from '../../aplicacao/portas/travas-do-erp'

// ----------------------------------------------------------------------------
// Parte 1. IdempotenciaDoErpPrisma (antes em idempotencia-do-erp-prisma.ts).
// ----------------------------------------------------------------------------
// A porta IdempotenciaDoErp com o Prisma (fiscal FIS-13): tabela fiscal.idempotencia_do_erp,
// do próprio módulo. A chave primária (licença + chave) é o que garante que, se duas chamadas com a
// mesma chave chegarem juntas, só a primeira grava; a outra relê e devolve o que a primeira gravou.
const paraResposta = (linha: { licencaId: string; chave: string; operacao: string; ref: string; resultado: unknown }): RespostaGravada => ({
  licencaId: linha.licencaId, chave: linha.chave, operacao: linha.operacao as OperacaoIdempotente, ref: linha.ref, resultado: linha.resultado,
})

@Injectable()
export class IdempotenciaDoErpPrisma implements IdempotenciaDoErp {
  constructor(private readonly prisma: ClienteDoPrisma) {}

  async buscar(licencaId: string, chave: string): Promise<RespostaGravada | null> {
    const linha = await this.prisma.idempotenciaDoErp.findUnique({ where: { licencaId_chave: { licencaId, chave } } })
    return linha ? paraResposta(linha) : null
  }

  async gravar(resposta: RespostaGravada): Promise<RespostaGravada> {
    try {
      await this.prisma.idempotenciaDoErp.create({
        data: { licencaId: resposta.licencaId, chave: resposta.chave, operacao: resposta.operacao, ref: resposta.ref, resultado: resposta.resultado as object },
      })
      return resposta
    } catch (erro) {
      // "P2002" = violou a chave primária: outra chamada gravou esta chave agora. Vale a dela.
      if (typeof erro === 'object' && erro !== null && (erro as { code?: unknown }).code === 'P2002') {
        const existente = await this.buscar(resposta.licencaId, resposta.chave)
        if (existente) return existente
      }
      throw erro
    }
  }
}

// ----------------------------------------------------------------------------
// Parte 2. AssinaturasDasNotasPrisma (antes em assinaturas-das-notas-prisma.ts).
// ----------------------------------------------------------------------------
// ============================================================================
// A porta AssinaturasDasNotas com o Prisma (fiscal FIS-13): tabela fiscal.assinatura_da_nota.
// A busca usa o índice assinatura_da_nota_busca_idx (licença, assinatura, data).
// ============================================================================
@Injectable()
export class AssinaturasDasNotasPrisma implements AssinaturasDasNotas {
  constructor(private readonly prisma: ClienteDoPrisma) {}

  async buscarRecente(f: { licencaId: string; assinatura: string; ambiente: number; refDiferenteDe: string; desde: Date }): Promise<AssinaturaDaNota | null> {
    const linha = await this.prisma.assinaturaDaNota.findFirst({
      where: { licencaId: f.licencaId, assinatura: f.assinatura, ambiente: f.ambiente, ref: { not: f.refDiferenteDe }, criadaEm: { gte: f.desde } },
      orderBy: { criadaEm: 'desc' },
    })
    return linha ? { licencaId: linha.licencaId, assinatura: linha.assinatura, ref: linha.ref, ambiente: linha.ambiente, criadaEm: linha.criadaEm } : null
  }

  async gravar(a: AssinaturaDaNota): Promise<void> {
    await this.prisma.assinaturaDaNota.create({ data: { licencaId: a.licencaId, assinatura: a.assinatura, ref: a.ref, ambiente: a.ambiente, criadaEm: a.criadaEm } })
  }
}
