// ============================================================================
// LicencasDoBackup: os fatos da licença + o nome e o e-mail do cliente (acordo D-05; SPEC-03 §6.2).
//
// Desde a SPEC-02 da licença, NADA aqui lê nem grava as tabelas da licença: tudo é
// pedido ao módulo licenca, só pela porta da frente dele (modulos/licenca/index.ts).
// Até a gravação do servidor da loja, que era uma exceção registrada na ADR-002 do
// backup, passou para lá.
//
// O único SQL que sobrou é o do cliente (clientes, clientes_pf e clientes_pj): essas
// tabelas são do módulo identidade, que só migra na fase 4.
// ============================================================================
import type { BancoDeDados } from '../../../../plataforma/banco/banco-de-dados'
import type { LicencaNoPainel, SituacaoDaLicenca } from '../../dominio/tipos'
import type { LicencasDoBackup } from '../../aplicacao/portas'
// As portas da licença vêm SEMPRE do index.ts do módulo dela (o dependency-cruiser confere).
import type { LeituraDaLicenca, ServidorDaLicenca } from '../../../licenca'

// O contato de um cliente, como o backup precisa.
type Contato = { clienteId: string; email: string; nomeCliente: string }

export class LicencasDoBackupSql implements LicencasDoBackup {
  constructor(
    private readonly banco: BancoDeDados, //                     o PostgreSQL (só para o nome e o e-mail do cliente)
    private readonly leituraDaLicenca: LeituraDaLicenca, //     o que dá para LER da licença
    private readonly servidorDaLicenca: ServidorDaLicenca, //  a única gravação: qual máquina é o servidor da loja
  ) {}

  async porId(licencaId: string): Promise<SituacaoDaLicenca | null> {
    // 1. Os fatos da licença, lidos do banco pelo módulo dono.
    const direitos = await this.leituraDaLicenca.obterDireitos(licencaId)
    if (!direitos) return null // a licença não existe
    // 2. O nome e o e-mail do cliente dela.
    const contato = (await this.contatosDe([direitos.clienteId])).get(direitos.clienteId)
    // Toda licença tem cliente (o banco obriga). Só falta se ele foi apagado entre as duas consultas: aí a
    // licença também foi (em cascata), então a resposta certa é "não existe".
    if (!contato) return null
    // 3. Junta os dois no formato que o backup usa.
    return {
      id: direitos.licencaId,
      clienteId: direitos.clienteId,
      status: direitos.status,
      isTrial: direitos.isTrial,
      dataVencimento: direitos.venceEm,
      hwidServidor: direitos.hwidServidor,
      email: contato.email,
      nomeCliente: contato.nomeCliente,
    }
  }

  // Os métodos abaixo só repassam a pergunta ao módulo licenca (dono das tabelas).
  hwidRevogado(licencaId: string, hwid: string): Promise<boolean> {
    return this.leituraDaLicenca.hwidRevogado(licencaId, hwid)
  }

  assumirServidorSeVazio(licencaId: string, hwid: string): Promise<string | null> {
    return this.servidorDaLicenca.assumirSeVazio(licencaId, hwid)
  }

  todosOsIds(): Promise<string[]> {
    return this.leituraDaLicenca.todosOsIds()
  }

  statusDe(ids: string[]): Promise<Map<string, string>> {
    return this.leituraDaLicenca.statusDe(ids)
  }

  async paraOPainel(): Promise<LicencaNoPainel[]> {
    // 1. Todas as licenças, as mais novas primeiro (a mesma ordem da tela do legado).
    const resumos = await this.leituraDaLicenca.listarResumos()
    // 2. Os contatos de todos os clientes delas, numa consulta só.
    const contatos = await this.contatosDe(resumos.map(r => r.clienteId))
    // 3. Junta, na ordem dos resumos. "flatMap" permite pular um item: [] não acrescenta nada à lista.
    return resumos.flatMap(r => {
      const contato = contatos.get(r.clienteId)
      if (!contato) return [] // cliente apagado entre as duas consultas: a licença também foi
      return [{
        id: r.licencaId,
        clienteId: r.clienteId,
        status: r.status,
        isTrial: r.isTrial,
        dataVencimento: r.venceEm,
        nomeDispositivo: r.nomeDispositivo,
        email: contato.email,
        nomeCliente: contato.nomeCliente,
        plano: r.plano,
      }]
    })
  }

  // O nome e o e-mail de cada cliente pedido, num mapa pelo id do cliente.
  private async contatosDe(clienteIds: string[]): Promise<Map<string, Contato>> {
    // O nome como o legado monta: nome da pessoa, razão social ou, na falta dos dois, o e-mail. COALESCE pega o
    // primeiro que não é nulo (com LEFT JOIN, o cliente sem PF ou PJ vem com a coluna nula).
    const linhas = await this.banco.consultar<Contato>(
      `SELECT c.id AS "clienteId", c.email, COALESCE(pf."nomeCompleto", pj."razaoSocial", c.email) AS "nomeCliente"
         FROM public.clientes c
         LEFT JOIN public.clientes_pf pf ON pf."clienteId" = c.id
         LEFT JOIN public.clientes_pj pj ON pj."clienteId" = c.id
        WHERE c.id = ANY($1::text[])`,
      [clienteIds],
    )
    // Cada linha vira um par [id, contato].
    return new Map(linhas.map(l => [l.clienteId, l]))
  }
}
