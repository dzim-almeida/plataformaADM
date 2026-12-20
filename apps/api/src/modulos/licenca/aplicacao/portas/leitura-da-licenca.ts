// ============================================================================
// Porta: o que OUTROS módulos podem LER da licença (fase 2 do plano de refatoração).
//
// É só leitura. Gravar na licença continua com quem já grava hoje até a fase 5,
// quando o módulo licenca migrar de verdade (schema próprio, casos de uso, rotas).
//
// Cada pergunta aqui tem que servir a MAIS DE UM módulo do mesmo jeito. Formatos
// próprios (a SituacaoDaLicenca do backup, a LicencaFiscal do fiscal) ficam nos
// módulos que os usam.
// ============================================================================

// "interface" descreve só o formato: quais métodos existem e o que devolvem (não tem código).
export interface LeituraDaLicenca {
  // Esta máquina (hwid) foi revogada nesta licença? Acontece com o servidor antigo depois de uma troca.
  // Devolve true se está na lista de revogados e false se não está.
  hwidRevogado(licencaId: string, hwid: string): Promise<boolean>
}
