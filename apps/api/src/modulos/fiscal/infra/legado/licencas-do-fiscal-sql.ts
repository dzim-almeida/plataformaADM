// ============================================================================
// LicencasDoFiscal lendo as tabelas do LEGADO (fiscal FIS-09 §5 e §6.B.2).
//
// ⚠ ESTE É O ÚNICO ARQUIVO DO FISCAL QUE CONHECE AS TABELAS DA LICENÇA.
// As tabelas licencas, planos, modulos, plano_modulos,
// licencas_modulos_extras e empresas_fiscal_config são de OUTROS módulos
// (licenca, catalogo, o próprio legado fiscal), que ainda não migraram.
// Na fase 5 este arquivo é trocado por licenca.obterDireitos (e a ficha, pelo
// novo módulo fiscal), e nenhum caso de uso muda.
//
// Fase 5 da refatoração: hwidRevogado já NÃO é SQL daqui; é pedido ao módulo
// licenca, só pela porta da frente dele (modulos/licenca/index.ts), do mesmo
// jeito que o backup faz. As outras consultas (licença, módulos e ficha) seguem
// aqui até o módulo licenca oferecer obterDireitos.
//
// SÓ LEITURA: só há SELECT aqui. Nenhuma escrita no schema public.
// Datas: as colunas são "timestamp" SEM fuso, gravadas em UTC pelo Prisma. Lidas direto,
// o pg as trataria como hora local; por isso cada uma passa por AT TIME ZONE 'UTC'
// (aprendizado _shared/learn/2026-12-01-datas-do-prisma-no-pg-sem-fuso.md).
// ============================================================================
import type { BancoDeDados } from '../../../../plataforma/banco/banco-de-dados'
import type { LicencaFiscal } from '../../dominio/direito-fiscal'
import type { LicencasDoFiscal } from '../../aplicacao/portas/licencas-do-fiscal'
// A leitura da licença vem do módulo licenca, SEMPRE pelo index.ts dele (o dependency-cruiser confere).
import type { LeituraDaLicenca } from '../../../licenca'

export class LicencasDoFiscalSql implements LicencasDoFiscal {
  // banco: para as leituras que ainda são do fiscal; leituraDaLicenca: o que já é do módulo licenca.
  constructor(
    private readonly banco: BancoDeDados, //                 o PostgreSQL (consultas da licença, dos módulos e da ficha)
    private readonly leituraDaLicenca: LeituraDaLicenca, // a porta de leitura do módulo licenca (hwid revogado)
  ) {}

  async porId(licencaId: string): Promise<LicencaFiscal | null> {
    // 1. A licença: status, vencimento, e os ids que ligam ao plano e ao cliente.
    const [licenca] = await this.banco.consultar<{ id: string; status: LicencaFiscal['status']; venceEm: Date | null; clienteId: string; planoId: string }>(
      `SELECT l.id, l.status, (l."dataVencimento" AT TIME ZONE 'UTC') AS "venceEm", l."clienteId", l."planoId"
         FROM public.licencas l
        WHERE l.id = $1`,
      [licencaId],
    )
    if (!licenca) return null

    // 2. Os módulos VIGENTES: os do plano + os extras que ainda valem (sem vencimento ou com vencimento no futuro).
    //    Módulo desativado no catálogo (ativo = false) não conta de jeito nenhum.
    //    "now() AT TIME ZONE 'UTC'" é a hora de agora no mesmo relógio das colunas sem fuso.
    const modulos = await this.banco.consultar<{ identificador: string }>(
      `SELECT m.identificador
         FROM public.modulos m
        WHERE m.ativo = true
          AND (
            m.id IN (SELECT pm."moduloId" FROM public.plano_modulos pm WHERE pm."planoId" = $1)
            OR m.id IN (
              SELECT e."moduloId" FROM public.licencas_modulos_extras e
               WHERE e."licencaId" = $2 AND (e."dataVencimento" IS NULL OR e."dataVencimento" > (now() AT TIME ZONE 'UTC'))
            )
          )
        ORDER BY m.identificador`,
      [licenca.planoId, licenca.id],
    )

    // 3. A ficha fiscal do CLIENTE da licença (uma por cliente). Não lemos nenhum token nem segredo da ficha.
    const [ficha] = await this.banco.consultar<{ cnpj: string; ambiente: number; certificadoStatus: string; certificadoVenceEm: Date | null }>(
      `SELECT f.cnpj, f.ambiente, f."certificadoStatus", (f."certificadoVencimento" AT TIME ZONE 'UTC') AS "certificadoVenceEm"
         FROM public.empresas_fiscal_config f
        WHERE f."clienteId" = $1`,
      [licenca.clienteId],
    )

    return {
      id: licenca.id,
      status: licenca.status,
      venceEm: licenca.venceEm,
      modulos: modulos.map(m => m.identificador),
      empresa: ficha ?? null,
    }
  }

  // Esta máquina (hwid) foi revogada para esta licença? (servidor trocado)
  hwidRevogado(licencaId: string, hwid: string): Promise<boolean> {
    // Só repassa a pergunta ao módulo licenca (dono da tabela): a resposta é a mesma de antes.
    return this.leituraDaLicenca.hwidRevogado(licencaId, hwid)
  }
}
