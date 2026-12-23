// ============================================================================
// LicencasDoFiscal: os fatos da licença + a ficha fiscal da loja (fiscal FIS-09 §5 e §6.B.2).
//
// Desde a SPEC-02 da licença, NADA aqui lê as tabelas da licença, dos planos ou dos
// módulos: status, vencimento e módulos liberados são pedidos ao módulo licenca, só
// pela porta da frente dele (modulos/licenca/index.ts).
//
// O único SQL que sobrou é o da ficha fiscal (empresas_fiscal_config), que é assunto do
// fiscal. Ela ainda mora no schema "public" do legado e muda de lugar na FIS-12.
//
// SÓ LEITURA: só há SELECT aqui. Nenhuma escrita no schema public.
// Datas: as colunas são "timestamp" SEM fuso, gravadas em UTC pelo Prisma. Lidas direto,
// o pg as trataria como hora local; por isso cada uma passa por AT TIME ZONE 'UTC'
// (aprendizado _shared/learn/2026-12-01-datas-do-prisma-no-pg-sem-fuso.md).
// ============================================================================
import type { BancoDeDados } from '../../../../plataforma/banco/banco-de-dados'
import type { LicencaFiscal } from '../../dominio/direito-fiscal'
import type { LicencasDoFiscal } from '../../aplicacao/portas/loja-no-legado'
// A leitura da licença vem do módulo licenca, SEMPRE pelo index.ts dele (o dependency-cruiser confere).
import type { LeituraDaLicenca } from '../../../licenca'

export class LicencasDoFiscalSql implements LicencasDoFiscal {
  constructor(
    private readonly banco: BancoDeDados, //                 o PostgreSQL (só para a ficha fiscal)
    private readonly leituraDaLicenca: LeituraDaLicenca, // a porta de leitura do módulo licenca
  ) {}

  async porId(licencaId: string): Promise<LicencaFiscal | null> {
    // 1. Os fatos da licença, lidos do banco pelo módulo dono a cada chamada (um bloqueio vale na hora).
    const direitos = await this.leituraDaLicenca.obterDireitos(licencaId)
    // null = a licença não existe.
    if (!direitos) return null

    // 2. A ficha fiscal do CLIENTE da licença (uma por cliente). Não lemos nenhum token nem segredo da ficha.
    const [ficha] = await this.banco.consultar<{ cnpj: string; ambiente: number; certificadoStatus: string; certificadoVenceEm: Date | null }>(
      `SELECT f.cnpj, f.ambiente, f."certificadoStatus", (f."certificadoVencimento" AT TIME ZONE 'UTC') AS "certificadoVenceEm"
         FROM public.empresas_fiscal_config f
        WHERE f."clienteId" = $1`,
      [direitos.clienteId],
    )

    // 3. Junta os dois no formato que o fiscal usa.
    return {
      id: direitos.licencaId,
      status: direitos.status,
      venceEm: direitos.venceEm,
      modulos: direitos.modulos, // módulos-base + do plano + extras vigentes (a regra é da licença)
      empresa: ficha ?? null,
    }
  }

  // Esta máquina (hwid) foi revogada para esta licença? (servidor trocado)
  hwidRevogado(licencaId: string, hwid: string): Promise<boolean> {
    // Só repassa a pergunta ao módulo licenca (dono da tabela): a resposta é a mesma de antes.
    return this.leituraDaLicenca.hwidRevogado(licencaId, hwid)
  }
}
