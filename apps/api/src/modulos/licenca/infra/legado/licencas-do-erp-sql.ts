// ============================================================================
// LicencasDoErp nas tabelas do LEGADO (schema "public"; licença SPEC-07 §6.1; acordo D-02).
//
// O legado e este sistema gravam nas mesmas tabelas ao mesmo tempo. Por isso:
// - a trava das vagas é a MESMA linha que o legado tranca (licenca-sessao.repository.ts, ocuparVagaSeCouber);
// - as datas são gravadas em UTC numa coluna sem fuso, como o Prisma do legado grava:
//   "($n::timestamptz AT TIME ZONE 'UTC')" (aprendizado 2026-12-01-datas-do-prisma-no-pg-sem-fuso);
// - todo UPDATE em licencas grava "atualizadoEm", que no legado o Prisma preenche sozinho.
//
// Quem abre a transação é o caso de uso (UnidadeDeTrabalho); o BancoDeDados usa a conexão dela sozinho.
//
// ORDEM DAS TRAVAS: quem mexe em licencas_sessoes tranca ANTES a linha da licença. Se um método fizesse o
// contrário, duas chamadas da mesma máquina poderiam ficar uma esperando a outra para sempre ("deadlock").
// ============================================================================
import { randomUUID } from 'node:crypto'
import type { BancoDeDados } from '../../../../plataforma/banco/banco-de-dados'
import type { LeituraDaLicenca } from '../../aplicacao/portas/leitura-da-licenca'
import type { LicencaDoErp, LicencasDoErp, MarcaDeAtividade } from '../../aplicacao/portas/licencas-do-erp'
import { cabe, inicioDaJanela } from '../../dominio/vagas'

export class LicencasDoErpSql implements LicencasDoErp {
  constructor(
    private readonly banco: BancoDeDados,
    private readonly leitura: LeituraDaLicenca, // a consulta dos direitos já existe (SPEC-01): reaproveitamos
  ) {}

  // ── Leituras (sempre do banco, nunca de cache) ─────────────────────────────
  porChave(chave: string): Promise<LicencaDoErp | null> {
    return this.procurar(`l."chaveAtivacao" = $1`, chave)
  }
  porId(licencaId: string): Promise<LicencaDoErp | null> {
    return this.procurar('l.id = $1', licencaId)
  }
  hwidRevogado(licencaId: string, hwid: string): Promise<boolean> {
    return this.leitura.hwidRevogado(licencaId, hwid)
  }

  async sessaoExiste(licencaId: string, hwid: string): Promise<boolean> {
    const linhas = await this.banco.consultar(`SELECT 1 FROM public.licencas_sessoes WHERE "licencaId" = $1 AND hwid = $2`, [licencaId, hwid])
    return linhas.length > 0
  }

  async contarSessoesVivas(licencaId: string, agora: Date): Promise<number> {
    const [linha] = await this.banco.consultar<{ vivas: number }>(
      // "::int" porque o count do PostgreSQL chega como texto no Node.
      `SELECT count(*)::int AS vivas FROM public.licencas_sessoes
        WHERE "licencaId" = $1 AND "ultimoHeartbeat" >= ($2::timestamptz AT TIME ZONE 'UTC')`,
      [licencaId, inicioDaJanela(agora).toISOString()],
    )
    return linha?.vivas ?? 0
  }

  // ── Vagas ──────────────────────────────────────────────────────────────────
  async ocuparVagaSeCouber(licencaId: string, hwid: string, limite: number, nomeComputador: string | null, agora: Date): Promise<boolean> {
    // 1. Tranca a licença: quem chegar depois (aqui OU no legado) espera esta transação terminar.
    await this.trancar(licencaId)
    // 2 e 3. Já com a trava: esta máquina tem vaga? Quantas estão vivas?
    const jaTem = await this.sessaoExiste(licencaId, hwid)
    const vivas = await this.contarSessoesVivas(licencaId, agora)
    // 4. Quem decide é o domínio; aqui só obedecemos.
    if (!cabe(vivas, jaTem, limite)) return false
    // 5. Cria a sessão ou, se já existe (ON CONFLICT), renova. COALESCE = sem nome novo, mantém o que estava.
    await this.banco.consultar(
      `INSERT INTO public.licencas_sessoes (id, "licencaId", hwid, "nomeComputador", "ultimoHeartbeat")
       VALUES ($1, $2, $3, $4, ($5::timestamptz AT TIME ZONE 'UTC'))
       ON CONFLICT ("licencaId", hwid) DO UPDATE
         SET "ultimoHeartbeat" = EXCLUDED."ultimoHeartbeat",
             "nomeComputador" = COALESCE(EXCLUDED."nomeComputador", public.licencas_sessoes."nomeComputador")`,
      [randomUUID(), licencaId, hwid, nomeComputador, agora.toISOString()],
    )
    return true
  }

  async renovarSessao(licencaId: string, hwid: string, agora: Date): Promise<void> {
    await this.trancar(licencaId)
    await this.banco.consultar(
      `UPDATE public.licencas_sessoes SET "ultimoHeartbeat" = ($3::timestamptz AT TIME ZONE 'UTC') WHERE "licencaId" = $1 AND hwid = $2`,
      [licencaId, hwid, agora.toISOString()],
    )
  }

  async encerrarSessao(licencaId: string, hwid: string): Promise<void> {
    await this.trancar(licencaId)
    await this.banco.consultar(`DELETE FROM public.licencas_sessoes WHERE "licencaId" = $1 AND hwid = $2`, [licencaId, hwid])
  }

  // ── Marcas na licença ──────────────────────────────────────────────────────
  async marcarComoVencida(licencaId: string, agora: Date): Promise<void> {
    // A data é conferida de novo AQUI: se um pagamento renovou a licença neste instante, não marcamos.
    await this.banco.consultar(
      `UPDATE public.licencas SET status = 'VENCIDA', "atualizadoEm" = (now() AT TIME ZONE 'UTC')
        WHERE id = $1 AND "dataVencimento" < ($2::timestamptz AT TIME ZONE 'UTC')`,
      [licencaId, agora.toISOString()],
    )
  }

  async ativar(licencaId: string, agora: Date): Promise<void> {
    // Só quem ainda está AGUARDANDO (ou acabou de ser marcada VENCIDA nesta mesma transação, em carência, como no
    // legado): uma licença suspensa neste instante pelo painel não pode voltar a ATIVA.
    await this.banco.consultar(
      `UPDATE public.licencas SET status = 'ATIVA', "dataAtivacao" = ($2::timestamptz AT TIME ZONE 'UTC'), "atualizadoEm" = (now() AT TIME ZONE 'UTC')
        WHERE id = $1 AND status IN ('AGUARDANDO', 'VENCIDA')`,
      [licencaId, agora.toISOString()],
    )
  }

  async registrarAtividade(licencaId: string, { ultimoHeartbeat, ultimaSincronizacao, totalUsuarios }: MarcaDeAtividade): Promise<void> {
    // COALESCE(novo, atual) = grava o valor novo ou, se não veio (null), deixa o que já estava.
    await this.banco.consultar(
      `UPDATE public.licencas
          SET "ultimoHeartbeat" = COALESCE($2::timestamptz AT TIME ZONE 'UTC', "ultimoHeartbeat"),
              "ultimaSincronizacao" = COALESCE($3::timestamptz AT TIME ZONE 'UTC', "ultimaSincronizacao"),
              "totalUsuarios" = COALESCE($4::int, "totalUsuarios"),
              "atualizadoEm" = (now() AT TIME ZONE 'UTC')
        WHERE id = $1`,
      [licencaId, ultimoHeartbeat?.toISOString() ?? null, ultimaSincronizacao?.toISOString() ?? null, totalUsuarios ?? null],
    )
  }

  // ── Peças internas ─────────────────────────────────────────────────────────
  // Acha o id e o nome do plano, e pede o resto à leitura da SPEC-01.
  // "condicao" é sempre um texto fixo deste arquivo (nunca vem de fora); o valor vai separado, em $1.
  private async procurar(condicao: string, valor: string): Promise<LicencaDoErp | null> {
    const [achada] = await this.banco.consultar<{ id: string; plano: string | null }>(
      `SELECT l.id, p.nome AS plano FROM public.licencas l JOIN public.planos p ON p.id = l."planoId" WHERE ${condicao}`,
      [valor],
    )
    if (!achada) return null
    const direitos = await this.leitura.obterDireitos(achada.id)
    return direitos && { ...direitos, plano: achada.plano } // null se a licença foi apagada entre as duas consultas
  }

  // Tranca a linha da licença até o fim da transação ("FOR UPDATE").
  private async trancar(licencaId: string): Promise<void> {
    await this.banco.consultar(`SELECT id FROM public.licencas WHERE id = $1 FOR UPDATE`, [licencaId])
  }
}
