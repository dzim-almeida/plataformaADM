// ============================================================================
// Erros do fiscal: numeração das notas (fiscal FIS-07 §4.5, parte a).
// ============================================================================

// ErroDeNegocio: o erro com código que a plataforma transforma em resposta HTTP.
import { ErroDeNegocio } from '../../../../plataforma/erros/erro-de-negocio'

// A série que a mensagem descreve.
type SerieDoErro = { cnpj: string; ambiente: number; modelo: number; serie: number }

// 409 na emissão (sem número e sem contador) e 404 no GET da numeração: o contador não foi semeado.
export function numeracaoNaoIniciada(s: SerieDoErro, tipo: 'CONFLITO' | 'NAO_ENCONTRADO'): ErroDeNegocio {
  return new ErroDeNegocio('NUMERACAO_NAO_INICIADA',
    `A numeração da série ${s.serie} (modelo ${s.modelo}, ambiente ${s.ambiente}) deste CNPJ ainda não foi iniciada. `
    + `Defina o próximo número com PUT /v2/fiscal/numeracao/${s.cnpj} ou informe o campo numero.`, tipo)
}

// 409: o número informado (abaixo do próximo) já foi dado a outra nota ou está numa faixa inutilizada.
// O código já existia (a rejeição 539 da Sefaz); esta mensagem é a da conferência LOCAL.
export function numeroOcupado(numero: number, serie: number, refQueUsa: string | null): ErroDeNegocio {
  const quem = refQueUsa === null ? 'já foi dado a outra nota ou está numa faixa inutilizada' : `já foi dado a outra nota (ref ${refQueUsa}) ou está numa faixa inutilizada`
  return new ErroDeNegocio('NUMERO_JA_USADO',
    `O número ${numero} da série ${serie} ${quem}. Envie sem o campo numero para usar o próximo.`, 'CONFLITO')
}

// 409: o contador passou do último número que a Sefaz aceita.
export function numeracaoEsgotada(serie: number): ErroDeNegocio {
  return new ErroDeNegocio('NUMERACAO_ESGOTADA', `A série ${serie} chegou ao último número permitido. Use outra série.`, 'CONFLITO')
}

// 409: o PUT tentou voltar o contador.
export function numeracaoNaoVolta(atual: number): ErroDeNegocio {
  return new ErroDeNegocio('NUMERACAO_NAO_VOLTA',
    `O próximo número desta série já é ${atual}. A numeração não volta para trás: números já dados podem ter virado nota. `
    + 'Para usar um número sem nota, informe-o no campo numero da emissão.', 'CONFLITO')
}
