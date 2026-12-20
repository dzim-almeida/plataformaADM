// ============================================================================
// Porta de entrada da pasta de erros do fiscal (fase 4 da refatoração).
//
// Antes, todos os erros moravam num arquivo só (dominio/erros.ts, com mais de
// 500 linhas). Agora há um arquivo por assunto, e este index.ts reexporta tudo:
// quem escrevia "from '../dominio/erros'" continua escrevendo igual, porque o
// TypeScript entende que importar uma PASTA é importar o index.ts dela.
//
// "export *" repassa tudo o que o arquivo exporta. O comum.ts NÃO entra aqui de
// propósito: ele só guarda pedaços de mensagem usados pelos outros arquivos.
// ============================================================================

// O erro que a infra da NotaBig lança e a tradução dos desfechos comuns (403, 404, 429, sem resposta).
export * from './provedor'
// Conferência, emissão e consulta da nota (rejeição da Sefaz, ref repetida, nota não encontrada...).
export * from './nota'
// Certificado digital e a regra do CNPJ que o caso de uso confere de novo.
export * from './certificado'
// Arquivos da nota (XML e PDF): sem arquivo autorizado, carta não encontrada, arquivo corrompido.
export * from './arquivos'
// Eventos da nota: cancelamento e carta de correção.
export * from './eventos'
// Inutilização de faixas de números.
export * from './inutilizacao'
// Numeração das notas (contador da série).
export * from './numeracao'
// Rotas do ERP: licença, emitente e a ponte das rotas antigas.
export * from './erp'
