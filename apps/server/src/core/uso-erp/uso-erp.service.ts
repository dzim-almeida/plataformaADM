/**
 * ============================================================================
 * NOME DO ARQUIVO: uso-erp.service.ts
 * MÓDULO: USO DO ERP (pré-requisito 1 do plano de refatoração)
 * ============================================================================
 * O QUE ESTE ARQUIVO FAZ:
 * Conta, em memória, quem chama cada rota do ERP: qual rota, com qual versão
 * do ERP (cabeçalho `X-ERP-Versao`) e com que resultado (2xx, 4xx, 5xx).
 * Também guarda, por licença, quais versões do ERP ela usou.
 *
 * POR QUE EXISTE:
 * O plano de refatoração troca a API aos poucos e mantém as rotas antigas
 * (`/erp/*` e `/licenca/*`) vivas até nenhuma loja chamá-las. Sem esta
 * contagem não há como saber QUEM ainda usa cada rota, nem QUANDO é seguro
 * desligar alguma coisa.
 *
 * ONDE O RESULTADO APARECE:
 * - De hora em hora, uma linha JSON no log da API (`[UsoErp] {"evento":"uso_erp",...}`).
 * - Na hora, pela rota de admin `GET /uso-erp`.
 *
 * LIMITE CONHECIDO:
 * Os números ficam na memória do processo e zeram quando a API reinicia (todo
 * deploy). Cada linha de log traz o campo `desde`, que diz a partir de quando
 * aquela contagem vale. Guardar no banco fica para depois que o legado tiver
 * migrações (pré-requisito 4 do plano), para não criar tabela com `db push`.
 * ============================================================================
 */
import { Injectable, Logger } from '@nestjs/common'
import { Cron } from '@nestjs/schedule'

/// Valor gravado quando o ERP não manda o cabeçalho (todo ERP de hoje, até o
/// time do desktop publicar a versão que envia).
export const VERSAO_AUSENTE = 'ausente'

/// Valor gravado quando o cabeçalho vem com algo que não parece versão
/// (texto enorme, espaços, caracteres estranhos). Não guardamos o texto
/// recebido: ele iria cru para o log e poderia ser usado para sujá-lo.
export const VERSAO_INVALIDA = 'invalida'

/// Valor usado quando o contador de rotas já está cheio (ver `MAX_ENTRADAS`).
export const VERSAO_OUTRAS = 'outras'

/// Rota que o Express não reconheceu (404 de caminho inexistente). Todas caem
/// numa entrada só, senão um robô testando mil caminhos criaria mil entradas.
export const ROTA_INEXISTENTE = '(rota inexistente)'

/// Formato aceito para a versão: começa com letra ou número e tem no máximo
/// 32 caracteres entre letras, números, ponto, hífen, mais e sublinhado.
/// Exemplos válidos: '1.4.2', '2026.12.1', '1.5.0-beta+3'.
const FORMATO_VERSAO = /^[0-9A-Za-z][0-9A-Za-z._+-]{0,31}$/

/// Teto de combinações (método + rota + versão) guardadas. A memória do
/// processo não pode crescer sem limite só porque alguém mandou versões
/// inventadas. Passou do teto, a chamada é contada como versão 'outras'.
export const MAX_ENTRADAS = 1000

/// Teto de licenças acompanhadas. Muito acima do número de lojas de hoje; só
/// existe pelo mesmo motivo do teto acima.
export const MAX_LICENCAS = 20000

/// Uma chamada já terminada, do jeito que o middleware entrega.
export interface ChamadaErp {
  metodo:     string          // 'GET', 'POST'...
  rota:       string          // padrão da rota, ex.: '/erp/backup/url-upload'
  versao:     string          // já normalizada por `normalizarVersao`
  status:     number          // código HTTP da resposta, ex.: 200, 403
  licencaId?: string          // quando dá para saber qual loja chamou
}

/// O que guardamos para cada combinação método + rota + versão.
interface ContagemRota {
  metodo:    string
  rota:      string
  versao:    string
  chamadas:  number
  respostas: Record<string, number> // ex.: { '2xx': 10, '4xx': 1 }
  ultimaEm:  string                 // data/hora ISO da última chamada
}

/**
 * Transforma o valor bruto do cabeçalho `X-ERP-Versao` no texto que vai ser
 * contado. Fica fora da classe para poder ser testado sozinho.
 */
export function normalizarVersao(bruto: string | string[] | undefined): string {
  // Cabeçalho repetido chega como lista; usamos o primeiro valor.
  const valor = Array.isArray(bruto) ? bruto[0] : bruto
  // Sem cabeçalho (ou vazio): o ERP ainda não informa a versão.
  if (valor === undefined || valor.trim() === '') return VERSAO_AUSENTE
  // Tira espaços das pontas antes de conferir o formato.
  const limpo = valor.trim()
  // Só aceita o que tem cara de versão; o resto vira 'invalida'.
  return FORMATO_VERSAO.test(limpo) ? limpo : VERSAO_INVALIDA
}

@Injectable()
export class UsoErpService {
  // Logger do Nest com o nome 'UsoErp' — é o que aparece entre colchetes no log.
  private readonly logger = new Logger('UsoErp')

  // Momento em que a contagem começou (o boot da API).
  private desde = new Date()

  // Contagem por rota. A chave junta método, rota e versão num texto só.
  private readonly rotas = new Map<string, ContagemRota>()

  // Por licença: versão do ERP → data/hora da última chamada com ela.
  // Uma loja pode ter várias máquinas, cada uma numa versão.
  private readonly licencas = new Map<string, Map<string, string>>()

  /**
   * Soma uma chamada na contagem. Chamado pelo middleware quando a resposta
   * termina. O `agora` é parâmetro só para o teste poder fixar o relógio.
   */
  registrar(chamada: ChamadaErp, agora: Date = new Date()): void {
    // Data/hora em texto ISO, ex.: '2026-12-03T19:00:00.000Z'.
    const quando = agora.toISOString()

    // Se o teto estourou e esta combinação ainda não existe, ela vai para 'outras'.
    let versao = chamada.versao
    const chaveOriginal = `${chamada.metodo} ${chamada.rota} ${versao}`
    if (!this.rotas.has(chaveOriginal) && this.rotas.size >= MAX_ENTRADAS) {
      versao = VERSAO_OUTRAS
    }

    // Chave final (pode ter mudado para 'outras' na linha de cima).
    const chave = `${chamada.metodo} ${chamada.rota} ${versao}`

    // Busca a contagem existente ou cria uma zerada.
    let contagem = this.rotas.get(chave)
    if (!contagem) {
      contagem = { metodo: chamada.metodo, rota: chamada.rota, versao, chamadas: 0, respostas: {}, ultimaEm: quando }
      this.rotas.set(chave, contagem)
    }

    // Classe do status: 201 → '2xx', 403 → '4xx', 500 → '5xx'.
    const classe = `${Math.floor(chamada.status / 100)}xx`

    // Soma a chamada e o resultado dela.
    contagem.chamadas += 1
    contagem.respostas[classe] = (contagem.respostas[classe] ?? 0) + 1
    contagem.ultimaEm = quando

    // Sem licença conhecida, terminou aqui.
    if (!chamada.licencaId) return

    // Licença nova só entra se ainda houver espaço.
    let versoes = this.licencas.get(chamada.licencaId)
    if (!versoes) {
      if (this.licencas.size >= MAX_LICENCAS) return
      versoes = new Map()
      this.licencas.set(chamada.licencaId, versoes)
    }
    // Anota (ou atualiza) quando esta licença usou esta versão pela última vez.
    versoes.set(versao, quando)
  }

  /**
   * Foto da contagem neste momento, em formato pronto para JSON. É o que a rota
   * `GET /uso-erp` devolve e o que vai para o log de hora em hora.
   */
  retrato(agora: Date = new Date()) {
    // Lista de rotas em ordem alfabética de rota, depois método, depois versão,
    // para duas fotos seguidas poderem ser comparadas linha a linha.
    const rotas = [...this.rotas.values()]
      .map(c => ({ ...c, respostas: { ...c.respostas } }))
      .sort((a, b) =>
        a.rota.localeCompare(b.rota) || a.metodo.localeCompare(b.metodo) || a.versao.localeCompare(b.versao))

    // Resumo por versão: quantas chamadas e quantas licenças diferentes.
    const porVersao: Record<string, { chamadas: number; licencas: number }> = {}
    for (const c of rotas) {
      porVersao[c.versao] ??= { chamadas: 0, licencas: 0 }
      porVersao[c.versao].chamadas += c.chamadas
    }
    for (const versoes of this.licencas.values()) {
      for (const versao of versoes.keys()) {
        porVersao[versao] ??= { chamadas: 0, licencas: 0 }
        porVersao[versao].licencas += 1
      }
    }

    // Lista de licenças, cada uma com as versões que usou e quando.
    const licencas = [...this.licencas.entries()]
      .map(([licencaId, versoes]) => ({ licencaId, versoes: Object.fromEntries(versoes) }))
      .sort((a, b) => a.licencaId.localeCompare(b.licencaId))

    return {
      desde:    this.desde.toISOString(),
      geradoEm: agora.toISOString(),
      porVersao,
      rotas,
      licencas,
    }
  }

  /**
   * De hora em hora (minuto zero), escreve a foto no log como uma linha JSON.
   * A contagem NÃO zera: cada linha é o total desde `desde`. Para saber o uso
   * de hoje, basta a última linha do log.
   */
  @Cron('0 * * * *')
  escreverNoLog(): void {
    // Sem nenhuma chamada ainda, não polui o log.
    if (this.rotas.size === 0) return
    // Uma linha só, começando por "evento", para dar para achar com grep.
    this.logger.log(JSON.stringify({ evento: 'uso_erp', ...this.retrato() }))
  }
}
