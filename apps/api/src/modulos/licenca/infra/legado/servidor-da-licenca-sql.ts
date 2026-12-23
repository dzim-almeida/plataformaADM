// ============================================================================
// ServidorDaLicenca gravando na tabela do LEGADO (licença SPEC-02 §6.1).
//
// É o mesmo comando que ficava no backup (exceção da ADR-002 do backup), copiado sem
// mudar nada: agora quem grava em licencas."hwidServidor" é o módulo dono da coluna.
// ============================================================================
// Só o tipo da classe que fala com o PostgreSQL.
import type { BancoDeDados } from '../../../../plataforma/banco/banco-de-dados'
// A interface que esta classe promete cumprir.
import type { ServidorDaLicenca } from '../../aplicacao/portas/servidor-da-licenca'

export class ServidorDaLicencaSql implements ServidorDaLicenca {
  // Recebe o banco pronto ("private readonly" já guarda em this.banco).
  constructor(private readonly banco: BancoDeDados) {}

  async assumirSeVazio(licencaId: string, hwid: string): Promise<string | null> {
    // Grava SÓ se estiver vazio, num comando só. Se duas máquinas chegarem juntas, o banco
    // tranca a linha: a segunda espera a primeira terminar, vê que já não está vazio e não grava.
    await this.banco.consultar(
      `UPDATE public.licencas SET "hwidServidor" = $2 WHERE id = $1 AND ("hwidServidor" IS NULL OR "hwidServidor" = '')`,
      [licencaId, hwid],
    )
    // Lê o que ficou gravado (o desta máquina ou o de quem chegou antes), como o legado.
    const [linha] = await this.banco.consultar<{ hwidServidor: string | null }>(`SELECT "hwidServidor" FROM public.licencas WHERE id = $1`, [licencaId])
    // "?." evita erro quando a licença não existe; "?? null" troca o "não achei" (undefined) por null.
    return linha?.hwidServidor ?? null
  }
}
