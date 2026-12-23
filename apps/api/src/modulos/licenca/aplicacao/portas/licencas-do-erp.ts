// ============================================================================
// Porta: o que as rotas do ERP leem e gravam na licença (licença SPEC-06 §6.1).
//
// Uma PORTA é só uma lista de métodos: diz O QUE dá para fazer, sem dizer COMO. Quem faz de verdade é
// infra/legado/licencas-do-erp-sql.ts (SPEC-07); nos testes, uma versão em memória.
//
// Fica separada da LeituraDaLicenca, que é a porta dos OUTROS módulos: esta aqui grava, e não sai do módulo.
// Nada aqui usa cache: contar vagas com dado guardado deixaria passar do limite.
// ============================================================================
import type { DireitosDaLicenca } from '../../dominio/direitos-da-licenca'

// Uma licença como o ERP precisa: os direitos (SPEC-01) + o nome do plano, que vai dentro do token.
export type LicencaDoErp = DireitosDaLicenca & { plano: string | null }

// O que pode ser anotado no registro da licença. Só os campos passados são gravados ("?" = opcional).
export interface MarcaDeAtividade {
  ultimoHeartbeat?: Date //     alguma máquina deu sinal de vida
  ultimaSincronizacao?: Date // o ERP validou a licença
  totalUsuarios?: number //     quantas máquinas estão conectadas (o painel mostra)
}

export interface LicencasDoErp {
  // Procura pela chave de ativação (o que a loja digita) ou pelo id (o que vem no token). null = não existe.
  porChave(chave: string): Promise<LicencaDoErp | null>
  porId(licencaId: string): Promise<LicencaDoErp | null>
  // A máquina é o servidor antigo de uma licença que foi para outro computador?
  hwidRevogado(licencaId: string, hwid: string): Promise<boolean>
  // Há uma linha de sessão desta máquina? (viva ou não: a morta ainda não foi limpa)
  sessaoExiste(licencaId: string, hwid: string): Promise<boolean>
  // Tranca a licença, conta as vivas e grava a vaga SÓ se couber. true = ficou com a vaga.
  // nomeComputador null = não informado: mantém o nome que já estava gravado.
  ocuparVagaSeCouber(licencaId: string, hwid: string, limite: number, nomeComputador: string | null, agora: Date): Promise<boolean>
  renovarSessao(licencaId: string, hwid: string, agora: Date): Promise<void>
  encerrarSessao(licencaId: string, hwid: string): Promise<void>
  contarSessoesVivas(licencaId: string, agora: Date): Promise<number>
  // Marcas no registro da licença (as mesmas colunas que o legado atualiza).
  // Só marca se a data gravada AINDA está vencida: uma renovação que entrou agora mesmo não pode ser atropelada.
  marcarComoVencida(licencaId: string, agora: Date): Promise<void>
  ativar(licencaId: string, agora: Date): Promise<void> // AGUARDANDO → ATIVA, com a data de ativação
  registrarAtividade(licencaId: string, marca: MarcaDeAtividade): Promise<void>

  // ── Das tarefas agendadas (SPEC-09): mexem em VÁRIAS licenças de uma vez ──
  // ATIVA e AGUARDANDO com a data vencida viram VENCIDA, com uma linha no histórico. Devolve quantas.
  marcarVencidasAte(agora: Date): Promise<number>
  // Apaga as sessões sem sinal de vida dentro da janela. Devolve quantas e de quais licenças (sem repetir).
  apagarSessoesMortas(agora: Date): Promise<{ apagadas: number; licencas: string[] }>
  // Reconta as sessões que sobraram em cada licença e grava em totalUsuarios.
  recalcularTotalUsuarios(licencas: string[]): Promise<void>
}
