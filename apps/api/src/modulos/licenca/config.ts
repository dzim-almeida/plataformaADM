// ============================================================================
// Variáveis de ambiente do módulo licença (licença SPEC-07 §6.3 e SPEC-09; decisão E-2 do dono).
//
// O módulo só DECLARA o formato. Quem lê o process.env é a plataforma, quando o app.module.ts lhe entrega
// esta "parte". Sem nenhuma destas variáveis a API sobe normalmente, com as rotas da licença desligadas.
// ============================================================================
import { z } from 'zod' // a biblioteca que confere o formato de cada valor
import type { ParteDaConfiguracao } from '../../plataforma/config/configuracao'
import { booleano, textoOpcional, vazioViraAusente } from '../../plataforma/config/variaveis'

export const esquemaDaLicenca = z.object({
  // Liga as rotas do ERP deste módulo. Desligadas (o padrão), elas respondem 503 LICENCA_ROTAS_DESLIGADAS.
  // "preprocess" faz a linha vazia do .env ("NOME=") contar como ausente.
  LICENCA_ROTAS_ATIVAS: z.preprocess(vazioViraAusente, booleano),
  // Chave PRIVADA RSA em base64, que assina o token da licença: a MESMA do legado (D-14). É segredo.
  LICENCA_PRIVATE_KEY: textoOpcional,
  // Liga as duas tarefas agendadas (marcar vencidas e limpar sessões; SPEC-09). Só na virada, quando o legado desligar
  // as dele (LICENCA_TAREFAS_NO_LEGADO=false, SPEC-10).
  LICENCA_TAREFAS_ATIVAS: z.preprocess(vazioViraAusente, booleano),
})

// O tipo das variáveis já conferidas (o que o token CONFIGURACAO_DA_LICENCA entrega).
export type ConfiguracaoDaLicenca = z.infer<typeof esquemaDaLicenca>

// O nome pelo qual as peças da licença pedem as variáveis dela ao Nest.
export const CONFIGURACAO_DA_LICENCA = Symbol('ConfiguracaoDaLicenca')

// A parte que o app.module.ts entrega à plataforma.
export const configuracaoDaLicenca: ParteDaConfiguracao<typeof esquemaDaLicenca> = {
  token: CONFIGURACAO_DA_LICENCA,
  esquema: esquemaDaLicenca,
  // Com as rotas ligadas, a chave é obrigatória: melhor não subir do que falhar no primeiro caixa que conectar (S3).
  conferir(dados) {
    if (dados.LICENCA_ROTAS_ATIVAS && !dados.LICENCA_PRIVATE_KEY) return 'LICENCA_PRIVATE_KEY é obrigatória com LICENCA_ROTAS_ATIVAS=true.'
    return undefined // tudo certo
  },
}
