// ============================================================================
// As portas do backup: tudo o que os casos de uso recebem de fora (SPEC-02 §6.6).
// Antes eram quatro arquivos em portas/ e o opcoes-do-backup.ts; agora ficam juntos,
// um por "Parte", porque todos têm o mesmo papel: o contrato com o mundo de fora.
//
// "Porta" é uma interface: diz O QUE o caso de uso precisa, sem dizer COMO.
// Quem implementa é a infra (SQL sobre public.backups, SPEC-03) e, nos testes,
// uma versão em memória (testes/em-memoria/). O caso de uso não sabe qual recebeu.
// ============================================================================
import type { LicencaNoPainel, RegistroDeBackup, SituacaoDaLicenca, TipoDeBackup } from '../dominio/tipos' // só tipos do domínio

// ----------------------------------------------------------------------------
// Parte 1. BackupRepositorio: a tabela do backup (antes em portas/backup-repositorio.ts).
// ----------------------------------------------------------------------------
// Porta: tudo o que o backup lê e grava na tabela DELE. Quem implementa é a infra
// (SQL sobre public.backups) e, nos testes, a versão em memória.
// Os dados de um envio novo (o id é gerado por quem grava).
export interface NovoRegistro {
  clienteId: string
  licencaId: string
  hwid: string | null
  tipo: TipoDeBackup
  ciclo: string
  sequencia: number
  chave: string
  origem: string
  tamanhoBytes: number
  codigoConteudo: string
  emitidoEm: Date //  vem do relógio do caso de uso
}

// Um ciclo antigo que já pode sair da nuvem, com as linhas e os arquivos dele.
export interface CicloSuperado {
  licencaId: string
  ciclo: string
  ids: string[]
  chaves: string[]
}

export interface BackupRepositorio {
  criar(dados: NovoRegistro): Promise<RegistroDeBackup>
  porId(id: string): Promise<RegistroDeBackup | null>
  marcarConfirmado(id: string, tamanhoRealBytes: number, quando: Date): Promise<void>
  marcarFalhou(id: string, mensagem: string): Promise<void>
  // Envios desde "inicio", sem contar os que FALHARAM (falha devolve a vaga da cota).
  contarEnviosDesde(licencaId: string, inicio: Date): Promise<number>
  // O último CONFIRMADO, de qualquer ciclo e tipo (referência do PULAR).
  ultimoConfirmado(licencaId: string): Promise<RegistroDeBackup | null>
  // O último FULL confirmado ou já removido pela rotação (referência do tamanho suspeito).
  ultimoFullConfirmadoOuRemovido(licencaId: string): Promise<RegistroDeBackup | null>
  fullConfirmadoDoCiclo(licencaId: string, ciclo: string): Promise<RegistroDeBackup | null>
  // Os CONFIRMADOS do ciclo, em ordem de sequência (a ordem de restauração).
  correnteDoCiclo(licencaId: string, ciclo: string): Promise<RegistroDeBackup[]>
  // O envio EMITIDO mais recente desde "desde" (o lock entre as máquinas).
  envioPendenteDesde(licencaId: string, desde: Date): Promise<RegistroDeBackup | null>
  // A maior sequência do ciclo (sem contar FALHOU) + 1; 0 se não houver nenhuma.
  proximaSequencia(licencaId: string, ciclo: string): Promise<number>
  // Os mais novos primeiro, no máximo "limite".
  recentes(licencaId: string, limite: number): Promise<RegistroDeBackup[]>
  // Para a tela do painel: o full confirmado mais recente de cada licença, os fragmentos
  // confirmados (ciclo desc, sequência asc) e quantas falhas cada licença teve desde "falhasDesde".
  paraOPainel(falhasDesde: Date): Promise<{ fulls: RegistroDeBackup[]; fragmentos: RegistroDeBackup[]; falhasPorLicenca: Map<string, number> }>

  // ── Usados pelas tarefas agendadas ─────────────────────────────────────────
  // EMITIDOS antes de "limite" (a URL já expirou e ninguém confirmou).
  pendentesEmitidosAntesDe(limite: Date): Promise<RegistroDeBackup[]>
  // Todos os CONFIRMADOS, por licença, ciclo e sequência.
  confirmadosParaVerificar(): Promise<RegistroDeBackup[]>
  // Ciclos anteriores ao do full confirmado mais novo de cada licença, menos os "manter" mais novos.
  ciclosSuperados(manter: number): Promise<CicloSuperado[]>
  marcarRemovidos(ids: string[]): Promise<void>
  // Uma linha por licença: o confirmado mais novo entre os emitidos antes de "limite".
  ultimoConfirmadoAntesDe(limite: Date): Promise<{ licencaId: string; clienteId: string; emitidoEm: Date }[]>
  apagarDaLicenca(licencaId: string): Promise<void>
  contarEventosAntesDe(limite: Date): Promise<number>
  podarEventosAntesDe(limite: Date): Promise<number>
}

// ----------------------------------------------------------------------------
// Parte 2. LicencasDoBackup: o que o backup lê da licença (antes em portas/licencas-do-backup.ts).
// ----------------------------------------------------------------------------
// ============================================================================
// Porta: o que o backup precisa saber da licença (acordo D-05).
//
// Quem implementa é infra/legado/licencas-do-backup-sql.ts: os fatos da licença e a
// gravação do servidor vêm do módulo licenca, pelo index.ts dele (licença SPEC-02); o nome
// e o e-mail do cliente, das tabelas do legado (até a fase 4).
// ============================================================================
export interface LicencasDoBackup {
  // Status, trial, vencimento, servidor e cliente; null se a licença não existe.
  porId(licencaId: string): Promise<SituacaoDaLicenca | null>
  // A máquina foi revogada (servidor antigo depois de uma troca)?
  hwidRevogado(licencaId: string, hwid: string): Promise<boolean>
  // Grava "hwid" como servidor SÓ se a licença ainda não tiver um, e devolve o servidor
  // que ficou gravado (pode ser o de outra máquina que chegou primeiro). Quem grava é o módulo licenca.
  assumirServidorSeVazio(licencaId: string, hwid: string): Promise<string | null>
  // Todas as licenças, as mais novas primeiro.
  paraOPainel(): Promise<LicencaNoPainel[]>
  todosOsIds(): Promise<string[]>
  // O status de cada licença pedida (as que não existem ficam de fora do mapa).
  statusDe(ids: string[]): Promise<Map<string, string>>
}

// ----------------------------------------------------------------------------
// Parte 3. ArmazenamentoNaNuvem: o bucket R2 (antes em portas/armazenamento-na-nuvem.ts).
// ----------------------------------------------------------------------------
// ============================================================================
// Porta: o bucket onde os arquivos de backup ficam (Cloudflare R2).
//
// O ERP nunca recebe a credencial do bucket: só URLs assinadas e com prazo.
// Implementada na SPEC-03 (infra/armazenamento-r2.ts) e em memória nos testes.
// ============================================================================

// Uma URL assinada e até quando ela vale.
export interface UrlAssinada {
  url: string
  expiraEm: Date
}

export interface ArmazenamentoNaNuvem {
  // Bucket, chave e segredo definidos? Sem eles, nada que use o bucket funciona.
  readonly configurado: boolean
  // URL de envio (PUT) com o tamanho travado na assinatura.
  gerarUrlDeEnvio(dados: { chave: string; tamanhoBytes: number }): Promise<UrlAssinada>
  // URL de download (GET); com nome, o navegador salva o arquivo com ele.
  gerarUrlDeDownload(chave: string, nomeArquivo?: string): Promise<UrlAssinada>
  // O arquivo existe? Com que tamanho? null = não existe.
  conferirObjeto(chave: string): Promise<{ tamanhoBytes: number } | null>
  // As "pastas" logo abaixo de um prefixo, só o nome (sem o prefixo e sem a barra).
  listarPastas(prefixo: string): Promise<string[]>
  // Apaga uma lista EXPLÍCITA de arquivos; devolve quantos foram pedidos.
  removerChaves(chaves: string[]): Promise<number>
  // Apaga tudo sob um prefixo; com simular, só conta. Devolve quantos (seriam) apagados.
  removerPrefixo(prefixo: string, opcoes: { simular?: boolean }): Promise<number>
}

// ----------------------------------------------------------------------------
// Parte 4. RegistroDeAuditoria: quem fez o quê (antes em portas/registro-de-auditoria.ts).
// ----------------------------------------------------------------------------
// ============================================================================
// Porta: registro de "quem fez o quê" (acordo D-06; ADR-002).
//
// Usada quando o suporte baixa o backup de um cliente: baixar o banco de uma
// empresa é acessar o cadastro, o financeiro e a carteira de clientes dela.
// Falha ao registrar NÃO impede o download (como o registrarLog do legado).
// ============================================================================
export interface EntradaDeAuditoria {
  usuarioId: string | null
  acao: string //          ex.: 'BACKUP_DOWNLOAD'
  entidadeNome: string //  ex.: 'Licenca'
  entidadeId: string
  descricao: string
  ip: string | null
}

export interface RegistroDeAuditoria {
  registrar(entrada: EntradaDeAuditoria): Promise<void>
}

// ----------------------------------------------------------------------------
// Parte 5. OpcoesDoBackup: os números da configuração que os casos de uso recebem (antes em opcoes-do-backup.ts).
// ----------------------------------------------------------------------------
// ============================================================================
// Opções do backup que vêm da configuração (BACKUP_LIMITE_DIARIO, padrão 4).
// O módulo Nest monta este objeto e entrega aos casos de uso (SPEC-03).
// ============================================================================
export interface OpcoesDoBackup {
  // Quantos envios por dia cada licença pode pedir (teto contra loop com bug).
  limiteDiario: number
}
