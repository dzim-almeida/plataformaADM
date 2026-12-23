// ============================================================================
// LeituraDaLicenca lendo as tabelas do LEGADO (schema "public").
//
// Os dados da licença continuam nas tabelas do legado durante a fase 5 (acordo D-02). O
// plano e os módulos são do catálogo, que só migra na fase 4; até lá, quem os lê para
// todo mundo é este arquivo (acordo D-03). Quando os donos migrarem, só ele é trocado
// (regra backend-architecture §4.3).
//
// SÓ LEITURA: aqui só há SELECT.
// Datas: as colunas são "timestamp" SEM fuso, gravadas em UTC pelo Prisma. Lidas direto, o pg as
// trataria como hora local; por isso cada uma passa por AT TIME ZONE 'UTC'
// (aprendizado _shared/learn/2026-12-01-datas-do-prisma-no-pg-sem-fuso.md).
// ============================================================================
// "import type" traz só o tipo (some quando o código roda): aqui, a classe que fala com o PostgreSQL.
import type { BancoDeDados } from '../../../../plataforma/banco/banco-de-dados'
// A porta comum do relógio: a hora de "agora" vem dela, para os testes poderem pará-la.
import type { Relogio } from '../../../../plataforma/nucleo/relogio'
// A interface que esta classe promete cumprir e os formatos das respostas.
import type { DireitosDaLicenca, LeituraDaLicenca, ResumoDaLicenca, StatusDaLicenca } from '../../aplicacao/portas/leitura-da-licenca'
// O número de computadores quando o plano não diz.
import { LIMITE_PADRAO } from '../../dominio/constantes'
// A regra pura "quais módulos valem agora" (base + plano + extras).
import { modulosVigentes } from '../../dominio/modulos-vigentes'

// A primeira consulta devolve quase todos os direitos. "Omit" = o mesmo formato, menos os campos citados;
// no lugar deles vêm os dois números que formam o limite.
type LinhaDaLicenca = Omit<DireitosDaLicenca, 'limiteDeSessoes' | 'modulos'> & { limiteUsuario: number | null; usuariosExtras: number }
// Uma linha da consulta de módulos: "origem" diz se veio do plano, se é um extra ou se é módulo-base.
type LinhaDeModulo = { origem: 'PLANO' | 'EXTRA' | 'BASE'; identificador: string; ativo: boolean; venceEm: Date | null }

// "implements" faz o TypeScript conferir que a classe tem todos os métodos da interface.
export class LicencasSql implements LeituraDaLicenca {
  // O construtor recebe as peças prontas ("private readonly" já guarda em this.banco e impede trocar depois).
  constructor(
    private readonly banco: BancoDeDados, // o PostgreSQL
    private readonly relogio: Relogio, //    que horas são (para saber quais extras já venceram)
  ) {}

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

  // O que esta licença pode fazer agora?
  async obterDireitos(licencaId: string): Promise<DireitosDaLicenca | null> {
    // 1. A licença e o limite do plano dela, numa consulta só. O JOIN junta a linha do plano à da licença
    //    (toda licença tem plano: a coluna é obrigatória no banco). "AS" dá à coluna o nome que usamos aqui.
    const [licenca] = await this.banco.consultar<LinhaDaLicenca>(
      `SELECT l.id AS "licencaId", l."clienteId", l."planoId", l.status, l."isTrial",
              (l."dataVencimento" AT TIME ZONE 'UTC') AS "venceEm",
              (l."carenciaAte" AT TIME ZONE 'UTC') AS "carenciaAte",
              l."hwidServidor", l."usuariosExtras", p."limiteUsuario"
         FROM public.licencas l
         JOIN public.planos p ON p.id = l."planoId"
        WHERE l.id = $1`,
      [licencaId],
    )
    // Nenhuma linha = a licença não existe.
    if (!licenca) return null

    // 2. Os módulos do plano, os extras e os módulos-base (que valem para toda licença), numa consulta só
    //    (UNION ALL empilha os três resultados). Uma só, e não duas ao mesmo tempo, porque os casos de uso do ERP
    //    leem dentro de uma TRANSAÇÃO, que tem uma conexão só: o pg não aceita duas consultas juntas nela.
    //    Não filtramos "ativo" nem vencimento aqui: essa regra é do domínio (modulosVigentes).
    const modulos = await this.banco.consultar<LinhaDeModulo>(
      `SELECT 'PLANO' AS origem, m.identificador, m.ativo, NULL::timestamptz AS "venceEm"
         FROM public.plano_modulos pm
         JOIN public.modulos m ON m.id = pm."moduloId"
        WHERE pm."planoId" = $1
       UNION ALL
       SELECT 'EXTRA' AS origem, m.identificador, m.ativo, (e."dataVencimento" AT TIME ZONE 'UTC') AS "venceEm"
         FROM public.licencas_modulos_extras e
         JOIN public.modulos m ON m.id = e."moduloId"
        WHERE e."licencaId" = $2
       UNION ALL
       SELECT 'BASE' AS origem, identificador, ativo, NULL::timestamptz AS "venceEm"
         FROM public.modulos
        WHERE "incluidoPorPadrao" = true`,
      [licenca.planoId, licenca.licencaId],
    )

    // Separa os dois números do limite do resto: "...fatos" fica com todos os outros campos da linha.
    const { limiteUsuario, usuariosExtras, ...fatos } = licenca
    return {
      ...fatos,
      // Limite do plano + usuários extras contratados. "??" = sem limite no plano, vale o padrão, 1 (a mesma conta do
      // legado, dispositivo.service.ts, limiteDe).
      limiteDeSessoes: (limiteUsuario ?? LIMITE_PADRAO) + usuariosExtras,
      // A regra do domínio decide quais módulos valem neste instante.
      modulos: modulosVigentes(
        {
          base: modulos.filter(m => m.origem === 'BASE').map(m => m.identificador),
          doPlano: modulos.filter(m => m.origem === 'PLANO'),
          extras: modulos.filter(m => m.origem === 'EXTRA'),
        },
        this.relogio.agora(),
      ),
    }
  }

  // Qual o status de cada uma destas licenças?
  async statusDe(ids: string[]): Promise<Map<string, StatusDaLicenca>> {
    if (ids.length === 0) return new Map() // nada a perguntar: nem vai ao banco
    // "= ANY($1)" é "o id está nesta lista": uma consulta só, não uma por licença.
    const linhas = await this.banco.consultar<{ id: string; status: StatusDaLicenca }>(`SELECT id, status FROM public.licencas WHERE id = ANY($1::text[])`, [ids])
    // Cada linha vira um par [id, status], e o Map guarda os pares para achar pelo id.
    return new Map(linhas.map(l => [l.id, l.status]))
  }

  // Os ids de todas as licenças.
  async todosOsIds(): Promise<string[]> {
    // O banco devolve [{ id: 'a' }, { id: 'b' }]; o "map" fica só com os textos: ['a', 'b'].
    return (await this.banco.consultar<{ id: string }>(`SELECT id FROM public.licencas`)).map(l => l.id)
  }

  // Todas as licenças, resumidas, as mais novas primeiro.
  listarResumos(): Promise<ResumoDaLicenca[]> {
    // Os nomes depois do "AS" já são os do ResumoDaLicenca: a linha do banco sai pronta.
    return this.banco.consultar<ResumoDaLicenca>(
      `SELECT l.id AS "licencaId", l."clienteId", l.status, l."isTrial",
              (l."dataVencimento" AT TIME ZONE 'UTC') AS "venceEm", l."nomeDispositivo", p.nome AS plano
         FROM public.licencas l
         LEFT JOIN public.planos p ON p.id = l."planoId"
        ORDER BY l."criadoEm" DESC`,
    )
  }
}
