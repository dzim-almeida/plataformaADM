// ============================================================================
// O que uma licença pode fazer AGORA: só FATOS (licença SPEC-01 §6.1; acordo D-04).
//
// "Fato" é um dado lido do banco (status, vencimento, módulos...). A REGRA de quem pode
// entrar em cada rota não fica aqui: ela usa estes fatos para decidir.
//
// Os tipos moram no domínio, e não na porta, porque a regra de acesso (que também é do
// domínio) precisa deles, e o domínio não pode importar nada da camada "aplicacao"
// (regra "dominio-puro" do dependency-cruiser). A porta os reexporta.
// ============================================================================

// Os seis estados que uma licença pode ter (o mesmo enum "StatusLicenca" do banco do legado).
// O "|" quer dizer "ou": o valor tem que ser um destes textos, e mais nenhum.
export type StatusDaLicenca = 'AGUARDANDO' | 'ATIVA' | 'SUSPENSA' | 'REVOGADA' | 'BLOQUEADA' | 'VENCIDA'

// A resposta de obterDireitos. "interface" só descreve o formato do objeto; não tem código.
export interface DireitosDaLicenca {
  licencaId: string //            o id da licença perguntada
  clienteId: string //            de quem é a licença (a ficha fiscal e o nome do cliente se acham por ele)
  planoId: string //              o plano contratado
  status: StatusDaLicenca //      em que situação ela está gravada no banco
  isTrial: boolean //             true = licença de teste
  venceEm: Date | null //         null = sem data de vencimento
  carenciaAte: Date | null //     até quando vale mesmo vencida (só é preenchido quando o cartão falhou)
  hwidServidor: string | null //  a máquina que é o servidor da loja; null = ainda não tem
  limiteDeSessoes: number //      quantos computadores ao mesmo tempo: limite do plano + usuários extras
  modulos: string[] //            identificadores liberados AGORA, em ordem alfabética, sem repetição
}

// Uma licença RESUMIDA, para listas com todas elas (a tela de backups do painel usa).
export interface ResumoDaLicenca {
  licencaId: string
  clienteId: string
  status: StatusDaLicenca
  isTrial: boolean
  venceEm: Date | null
  nomeDispositivo: string | null // o nome que o servidor informou ao se conectar
  plano: string | null //            o nome do plano (a licença lê do catálogo por enquanto: acordo D-03)
}
