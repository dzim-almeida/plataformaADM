// ============================================================================
// O que o fiscal lê (e as poucas gravações permitidas) nas tabelas do LEGADO sobre a
// loja: a ficha fiscal e a licença. As duas portas somem quando os módulos donos
// dessas tabelas migrarem (FIS-12 e fase 5).
// ============================================================================
import type { LicencaFiscal } from '../../dominio/direito-fiscal'

// ----------------------------------------------------------------------------
// Parte 1. FichaFiscal: a ficha fiscal da loja (antes em ficha-fiscal.ts).
// ----------------------------------------------------------------------------
// Porta: a ficha fiscal da loja (fiscal FIS-13 §5.3).
//
// A ficha é do LEGADO (public.empresas_fiscal_config). Esta porta lê e faz as ÚNICAS gravações
// que a ADR-003 (decisão 4) permite: o estado do certificado e a criação da linha na ativação.
// A implementação (infra/legado/ficha-fiscal-sql.ts) é o único arquivo que faz isso e some na FIS-12.
export type FichaDaLoja = {
  clienteId: string
  cnpj: string
  razaoSocial: string
  inscricaoEstadual: string | null
  ambiente: number //                       1 produção, 2 homologação
  certificadoStatus: string //               ATIVO | VENCIDO | AUSENTE
  certificadoVenceEm: Date | null
  cscConfigurado: boolean
}

export type NovaFicha = { licencaId: string; cnpj: string; razaoSocial: string; inscricaoEstadual: string | null }

export interface FichaFiscal {
  porLicenca(licencaId: string): Promise<FichaDaLoja | null>
  // Grava SÓ certificadoStatus, certificadoVencimento e cscConfigurado=false.
  atualizarCertificado(clienteId: string, certificado: { status: 'ATIVO'; venceEm: Date | null }): Promise<void>
  // Cria a linha da ficha (ambiente padrão 1, certificado AUSENTE) para o cliente da licença.
  // CNPJ_DE_OUTRO_CLIENTE: o CNPJ já está numa ficha de outro cliente (nada é gravado).
  criar(nova: NovaFicha): Promise<'CRIADA' | 'CNPJ_DE_OUTRO_CLIENTE'>
}

// ----------------------------------------------------------------------------
// Parte 2. LicencasDoFiscal: o que o fiscal lê da licença (antes em licencas-do-fiscal.ts).
// ----------------------------------------------------------------------------
// ============================================================================
// Porta: "o que o fiscal precisa saber da licença" (fiscal FIS-09 §6.B.2).
//
// Uma PORTA é uma interface: o caso de uso diz o que precisa, e a infra
// (infra/legado/licencas-do-fiscal-sql.ts) implementa lendo as tabelas do legado.
// Nos testes entra uma versão em memória. Na fase 5 (módulo licenca) a implementação
// vira uma chamada a licenca.obterDireitos, e os casos de uso não mudam.
// ============================================================================
export interface LicencasDoFiscal {
  // A licença com status, vencimento, módulos vigentes e ficha fiscal; null se não existir.
  porId(licencaId: string): Promise<LicencaFiscal | null>
  // Esta máquina (hwid) foi revogada para esta licença? (servidor trocado)
  hwidRevogado(licencaId: string, hwid: string): Promise<boolean>
}
