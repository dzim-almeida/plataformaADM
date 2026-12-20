// ============================================================================
// Variáveis de ambiente do módulo fiscal (decisão E-2 do dono, 20/12/2026).
//
// O módulo só DECLARA o formato das variáveis dele e as regras que cruzam
// essas variáveis. Quem lê o process.env é a plataforma
// (plataforma/config/configuracao.ts), quando o app.module.ts lhe entrega esta
// "parte". No boot, o fiscal recebe SÓ estas variáveis, pelo token
// CONFIGURACAO_DO_FISCAL. Nomes, padrões e mensagens são os de antes.
// ============================================================================
import { z } from 'zod' // a biblioteca que confere o formato de cada valor
// O tipo da "parte da configuração" (o que a plataforma sabe conferir).
import type { ParteDaConfiguracao } from '../../plataforma/config/configuracao'
// As mesmas peças de variável que a plataforma usa: booleano em texto, "vazio = ausente" e texto opcional.
import { booleano, textoOpcional, vazioViraAusente } from '../../plataforma/config/variaveis'

// O formato esperado de cada variável do fiscal (NotaBig) — fiscal FIS-01 §6.1.
export const esquemaDoFiscal = z.object({
  // Opcionais: sem URL e token, a API sobe normalmente e as rotas /v2/fiscal respondem
  // 503 NOTABIG_NAO_CONFIGURADA (o mesmo jeito do backup sem bucket).
  // URL base da NotaBig, COM o /api/v1 no fim. Nesta fase, só o endereço de homologação.
  // ".or(z.literal(''))": a linha "NOTABIG_URL_BASE=" vazia do .env conta como "não preenchida".
  NOTABIG_URL_BASE: z.string().url('NOTABIG_URL_BASE deve ser uma URL').optional()
    .or(z.literal('').transform(() => undefined)),
  // Token da PLATAFORMA na NotaBig. Segredo: nunca vai para log nem para resposta.
  NOTABIG_TOKEN: textoOpcional,
  // Chave do ambiente de teste (cabeçalho X-Chave-Teste). Segredo. Vazia em produção.
  NOTABIG_CHAVE_TESTE: textoOpcional,
  // Tempo máximo de espera por chamada à NotaBig, em milissegundos (30000 aceito em 2026-12-12).
  NOTABIG_TIMEOUT_MS: z.coerce
    .number({ error: 'NOTABIG_TIMEOUT_MS deve ser um número inteiro positivo' })
    .int('NOTABIG_TIMEOUT_MS deve ser um número inteiro positivo')
    .positive('NOTABIG_TIMEOUT_MS deve ser um número inteiro positivo')
    .default(30000),
  // Ambientes fiscais que a plataforma aceita: "2" (só homologação, o padrão), "1" (só produção,
  // fiscal FIS-11) ou "1,2" (os dois). Qualquer outro valor derruba o boot (liberar produção sem querer seria grave).
  FISCAL_AMBIENTES_LIBERADOS: z.string().default('2').transform((texto, contexto) => {
    // "1, 2" vira [1, 2]; itens vazios são ignorados.
    const itens = texto.split(',').map(item => item.trim()).filter(Boolean)
    const ambientes = itens.map(Number)
    // Só existem 1 (produção) e 2 (homologação); lista vazia também é erro (nenhum ambiente liberado).
    if (ambientes.length === 0 || ambientes.some(ambiente => ambiente !== 1 && ambiente !== 2)) {
      contexto.addIssue({ code: 'custom', message: 'FISCAL_AMBIENTES_LIBERADOS deve ser "2", "1" ou "1,2"' })
      return z.NEVER // "z.NEVER" avisa ao Zod que este caminho já registrou o erro
    }
    // "new Set" tira os repetidos ("2,2" vira [2]).
    return [...new Set(ambientes)] as (1 | 2)[]
  }),
  // Quantos dias antes do vencimento (do token e do certificado) a resposta ganha o "aviso". Padrão 30.
  FISCAL_AVISO_VENCIMENTO_DIAS: z.coerce
    .number({ error: 'FISCAL_AVISO_VENCIMENTO_DIAS deve ser um número inteiro de 0 ou mais' })
    .int('FISCAL_AVISO_VENCIMENTO_DIAS deve ser um número inteiro de 0 ou mais')
    .min(0, 'FISCAL_AVISO_VENCIMENTO_DIAS deve ser um número inteiro de 0 ou mais')
    .default(30),
  // "true" preenche o campo "registro" das respostas de emissão e consulta (só em teste). Padrão false.
  FISCAL_ANEXAR_REGISTRO: booleano,
  // Segredo das URLs assinadas dos arquivos da nota nas rotas antigas do ERP (fiscal FIS-13 §6.6).
  // Mínimo de 32 caracteres; obrigatório quando a NotaBig está configurada (conferido em "conferir", logo abaixo).
  FISCAL_URL_ASSINADA_SEGREDO: textoOpcional,
  // Liga a tarefa que fecha notas paradas em ENVIANDO/PROCESSANDO (fiscal FIS-07 parte c). Nasce
  // DESLIGADA (padrão false), como as tarefas do backup. A linha vazia do .env também conta como false.
  FISCAL_RECONCILIACAO_ATIVA: z.preprocess(vazioViraAusente, booleano),
  // Só notas paradas há MAIS que estes minutos entram na tarefa (padrão 15, mínimo 5). Garante que uma
  // emissão em andamento nunca é mexida. Conferido também contra o NOTABIG_TIMEOUT_MS (em "conferir").
  FISCAL_RECONCILIACAO_IDADE_MINIMA_MINUTOS: z.preprocess(vazioViraAusente, z.coerce
    .number({ error: 'FISCAL_RECONCILIACAO_IDADE_MINIMA_MINUTOS deve ser um número inteiro de 5 ou mais' })
    .int('FISCAL_RECONCILIACAO_IDADE_MINIMA_MINUTOS deve ser um número inteiro de 5 ou mais')
    .min(5, 'FISCAL_RECONCILIACAO_IDADE_MINIMA_MINUTOS deve ser um número inteiro de 5 ou mais')
    .default(15)),
})

// O tipo das variáveis do fiscal, já conferidas (o que o token CONFIGURACAO_DO_FISCAL entrega).
export type ConfiguracaoDoFiscal = z.infer<typeof esquemaDoFiscal>

// O nome pelo qual as peças do fiscal pedem as variáveis dele ao Nest.
export const CONFIGURACAO_DO_FISCAL = Symbol('ConfiguracaoDoFiscal')

// As regras que cruzam variáveis do fiscal, NESTA ordem (a mesma de antes). Devolve a mensagem do
// primeiro problema (a plataforma acrescenta o "Configuração inválida — a API não sobe:"), ou undefined.
// As mensagens citam só os NOMES das variáveis, nunca os valores.
function conferirRegrasDoFiscal(dados: ConfiguracaoDoFiscal): string | undefined {
  // URL e token da NotaBig andam juntos (FIS-01 D-2). Só um dos dois preenchido
  // é erro de digitação, não escolha.
  if (Boolean(dados.NOTABIG_URL_BASE) !== Boolean(dados.NOTABIG_TOKEN))
    return 'NOTABIG_URL_BASE e NOTABIG_TOKEN devem ser preenchidas juntas'

  // FIS-13 §5.2: com a NotaBig ligada, as rotas antigas do ERP devolvem URLs assinadas de arquivo;
  // sem o segredo (ou com um segredo curto) a nota sairia SEM PDF e XML. Por isso a API não sobe.
  if (dados.NOTABIG_URL_BASE && (dados.FISCAL_URL_ASSINADA_SEGREDO ?? '').length < 32)
    return 'FISCAL_URL_ASSINADA_SEGREDO é obrigatória (mínimo 32 caracteres) quando a NotaBig está configurada'

  // FIS-11 §6.2: a chave do ambiente de TESTE da NotaBig só existe no servidor de teste.
  // Produção liberada (1 na lista) com essa chave preenchida é configuração misturada: a API apontaria
  // para o servidor errado. Melhor não subir do que emitir no lugar errado.
  if (dados.FISCAL_AMBIENTES_LIBERADOS.includes(1) && dados.NOTABIG_CHAVE_TESTE)
    return 'NOTABIG_CHAVE_TESTE deve ficar vazia quando FISCAL_AMBIENTES_LIBERADOS libera a produção (1)'

  // FIS-07 §6.3.2: a idade mínima da reconciliação tem de passar do tempo máximo de uma
  // chamada à NotaBig. Senão a tarefa poderia consultar uma nota que ainda está sendo emitida agora.
  if (dados.FISCAL_RECONCILIACAO_IDADE_MINIMA_MINUTOS * 60_000 <= dados.NOTABIG_TIMEOUT_MS)
    return 'FISCAL_RECONCILIACAO_IDADE_MINIMA_MINUTOS (em minutos) deve ser maior que NOTABIG_TIMEOUT_MS (em milissegundos)'

  return undefined // nenhuma regra quebrada: a configuração do fiscal está certa
}

// A parte que o app.module.ts entrega à plataforma: o token, o esquema e as regras que cruzam variáveis.
export const configuracaoDoFiscal: ParteDaConfiguracao<typeof esquemaDoFiscal> = {
  token: CONFIGURACAO_DO_FISCAL, //       onde as variáveis serão entregues
  esquema: esquemaDoFiscal, //            o formato delas
  conferir: conferirRegrasDoFiscal, //    as quatro regras que cruzam variáveis
}
