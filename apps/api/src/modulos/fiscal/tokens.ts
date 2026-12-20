// ============================================================================
// Os tokens das portas do fiscal (fase 4 da refatoração: antes ficavam no
// fiscal.module.ts, e o DIARIO em infra/tarefas-agendadas.ts).
//
// O que é um token: interfaces do TypeScript somem quando o código roda, então o
// Nest não consegue achar "a implementação de RegistroDeNotas" pelo tipo. Damos a
// cada porta um nome único (um Symbol) e pedimos a implementação por esse nome.
// Os testes usam os mesmos nomes para trocar a implementação de verdade por uma
// em memória.
//
// Este arquivo não importa nada: assim qualquer peça do módulo (o fiscal.module.ts,
// a infra das tarefas, os testes) pode importá-lo sem criar ciclo de import.
// ============================================================================

// Que horas são (a porta Relogio); nos testes, um relógio parado.
export const RELOGIO = Symbol('RelogioDoFiscal')
// As opções que os casos de uso podem ver (eles não leem a configuração direto).
export const OPCOES_DO_FISCAL = Symbol('OpcoesDoFiscal')
// O único cliente HTTP da NotaBig, dividido por todos os adaptadores.
export const CLIENTE_NOTABIG = Symbol('ClienteHttpNotabig')
// "Quem é este token?" (o GET /eu da NotaBig).
export const CONSULTA_DO_TOKEN = Symbol('ConsultaDoToken')
// Emissão, consulta e eventos da nota na NotaBig.
export const EMISSOR_FISCAL = Symbol('EmissorFiscal')
// O cadastro do certificado A1 na NotaBig.
export const COFRE_DE_CERTIFICADOS = Symbol('CofreDeCertificados')
// O nosso registro das notas (tabela fiscal.nota).
export const REGISTRO_DE_NOTAS = Symbol('RegistroDeNotas')
// O diário dos casos de uso (escreve no log da API).
export const DIARIO = Symbol('DiarioDoFiscal')
// FIS-06: XML e PDF da nota.
export const ARQUIVOS_FISCAIS = Symbol('ArquivosFiscais')
// FIS-05: o nosso registro do cancelamento e das cartas.
export const REGISTRO_DE_EVENTOS = Symbol('RegistroDeEventos')
// FIS-07 parte b: o nosso registro das faixas inutilizadas.
export const REGISTRO_DE_INUTILIZACOES = Symbol('RegistroDeInutilizacoes')
// FIS-07 parte a: o contador de cada série.
export const NUMERACAO = Symbol('Numeracao')
// FIS-09: a licença e a ficha fiscal, lidas do legado.
export const LICENCAS_DO_FISCAL = Symbol('LicencasDoFiscal')
// FIS-13 (ponte das rotas antigas do ERP): respostas já dadas a cada chave de idempotência.
export const IDEMPOTENCIA_DO_ERP = Symbol('IdempotenciaDoErp')
// FIS-13: a "impressão digital" do conteúdo de cada nota, para achar duplicidade.
export const ASSINATURAS_DAS_NOTAS = Symbol('AssinaturasDasNotas')
// FIS-13: a ficha fiscal do legado (lê e, na exceção da ADR-003, grava).
export const FICHA_FISCAL = Symbol('FichaFiscal')
// FIS-13: o segredo que assina os links de arquivo da nota.
export const SEGREDO_DA_URL_ASSINADA = Symbol('SegredoDaUrlAssinada')
