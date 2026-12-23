// ============================================================================
// Porta: gravar qual máquina é o SERVIDOR da loja (licença SPEC-02 §6.1).
//
// Fica separada da LeituraDaLicenca de propósito: quem só precisa ler não recebe, sem
// querer, o poder de gravar. É a única escrita que a licença oferece aos outros módulos
// por enquanto (antes ela morava no backup: ADR-002 do backup).
// ============================================================================
export interface ServidorDaLicenca {
  // Grava o hwid como servidor SÓ se a licença ainda não tem um. Devolve o servidor que ficou gravado:
  // o desta máquina, ou o de outra que chegou antes. null = a licença não existe.
  assumirSeVazio(licencaId: string, hwid: string): Promise<string | null>
}
