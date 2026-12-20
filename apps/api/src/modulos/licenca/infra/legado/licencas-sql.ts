// ============================================================================
// LeituraDaLicenca lendo as tabelas do LEGADO (schema "public").
//
// Enquanto o módulo licenca não migra (fase 5), os dados continuam nas tabelas
// do legado. Este arquivo é o único do módulo que conhece essas tabelas: quando
// a licença ganhar o schema próprio, só ele é trocado (regra backend-architecture §4.3).
// ============================================================================
// "import type" traz só o tipo (some quando o código roda): aqui, a classe que fala com o PostgreSQL.
import type { BancoDeDados } from '../../../../plataforma/banco/banco-de-dados'
// A interface que esta classe promete cumprir.
import type { LeituraDaLicenca } from '../../aplicacao/portas/leitura-da-licenca'

// "implements" faz o TypeScript conferir que a classe tem todos os métodos da interface.
export class LicencasSql implements LeituraDaLicenca {
  // O construtor recebe o banco pronto ("private readonly" já guarda em this.banco e impede trocar depois).
  constructor(private readonly banco: BancoDeDados) {}

  // A máquina foi revogada nesta licença?
  async hwidRevogado(licencaId: string, hwid: string): Promise<boolean> {
    // Procura UMA linha com esta licença e este hwid na tabela de revogados do legado.
    // "$1" e "$2" são trocados pelos valores da lista abaixo pelo próprio banco (evita SQL injection).
    const linhas = await this.banco.consultar(
      // SELECT 1 não traz coluna nenhuma de verdade: só queremos saber se a linha existe; LIMIT 1 para na primeira.
      `SELECT 1 FROM public.licencas_hwids_revogados WHERE "licencaId" = $1 AND hwid = $2 LIMIT 1`,
      // Os valores de $1 e $2, nesta ordem.
      [licencaId, hwid],
    )
    // Achou alguma linha → revogado (true); lista vazia → não revogado (false).
    return linhas.length > 0
  }
}
