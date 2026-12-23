// ============================================================================
// Porta: o que OUTROS módulos podem LER da licença (licença SPEC-01; acordo D-04).
//
// Uma PORTA é uma interface: diz O QUE dá para perguntar, sem dizer COMO a resposta é
// achada. Quem responde de verdade é infra/legado/licencas-sql.ts (com SQL); nos testes,
// entra uma versão em memória.
//
// É só leitura e só FATOS. Gravar na licença não passa por aqui, e a regra de quem pode
// entrar em cada rota é da própria licença, não de quem lê.
// ============================================================================
// Os formatos da resposta moram no domínio (a regra de acesso também vai usá-los).
import type { DireitosDaLicenca, ResumoDaLicenca, StatusDaLicenca } from '../../dominio/direitos-da-licenca'

// Reexporta os tipos: quem importa a porta acha tudo num lugar só.
export type { DireitosDaLicenca, ResumoDaLicenca, StatusDaLicenca } from '../../dominio/direitos-da-licenca'

// "interface" descreve só o formato: quais métodos existem e o que devolvem (não tem código).
export interface LeituraDaLicenca {
  // Esta máquina (hwid) foi revogada nesta licença? Acontece com o servidor antigo depois de uma troca.
  // Devolve true se está na lista de revogados e false se não está.
  hwidRevogado(licencaId: string, hwid: string): Promise<boolean>
  // O que esta licença pode fazer agora (status, vencimento, módulos, limite...); null se ela não existe.
  // Lê do banco a CADA chamada, sem guardar nada: um bloqueio vale já na próxima pergunta.
  obterDireitos(licencaId: string): Promise<DireitosDaLicenca | null>
  // O status de cada licença pedida, num mapa id → status. As que não existem ficam de fora do mapa.
  statusDe(ids: string[]): Promise<Map<string, StatusDaLicenca>>
  // Os ids de todas as licenças (as tarefas agendadas do backup percorrem todas).
  todosOsIds(): Promise<string[]>
  // Todas as licenças, resumidas, as mais novas primeiro (a ordem da tela do legado).
  listarResumos(): Promise<ResumoDaLicenca[]>
}
