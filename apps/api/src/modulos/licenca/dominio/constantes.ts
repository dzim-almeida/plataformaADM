// ============================================================================
// Os números das regras da licença, num lugar só (licença SPEC-05 §3).
// Todos são os do legado (dispositivo.service.ts e licenca-sessao.repository.ts): mudar um deles muda o
// que as lojas veem.
// ============================================================================

// Sem sinal de vida por mais que isto, a máquina deixa de ocupar vaga (o ERP bate a cada 100 segundos).
export const MINUTOS_SESSAO_VIVA = 10
// O token da licença nunca vale mais que isto; é também o "gracePeriodDias" que o ERP recebe.
export const DIAS_MAXIMOS_DO_TOKEN = 7
// De quanto em quanto tempo o ERP deve pedir um token novo (se o vencimento não chegar antes).
export const HORAS_ATE_REVALIDAR = 24
// O token nunca vale menos que isto, para o ERP não ficar pedindo outro sem parar.
export const SEGUNDOS_MINIMOS_DO_TOKEN = 60
// Quantos computadores entram quando o plano não diz.
export const LIMITE_PADRAO = 1
