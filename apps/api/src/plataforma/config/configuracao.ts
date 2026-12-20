// ============================================================================
// Configuração do sistema novo (acordo da plataforma D-04).
//
// Este é o ÚNICO arquivo do apps/api que lê process.env (regra backend-architecture §6).
// Ele confere cada variável com o Zod logo no boot: se faltar algo obrigatório,
// a API nem sobe — melhor falhar agora do que na primeira requisição.
//
// Decisão E-2 do dono (20/12/2026): aqui ficam SÓ as variáveis da plataforma.
// Cada módulo declara o esquema das variáveis dele (modulos/{módulo}/config.ts)
// numa "parte da configuração". Quem junta as partes é o app.module.ts (a
// plataforma não pode importar os módulos): ele as entrega a lerConfiguracao,
// que confere TUDO de uma vez e devolve a cada módulo só as variáveis dele.
//
// Nenhum segredo tem "valor de reserva" e nenhum valor é impresso no log (achado S3).
// ============================================================================
import { z } from 'zod' // a biblioteca que confere o formato de cada valor
// As peças prontas de variável (texto obrigatório, lista separada por vírgula), comuns à plataforma e aos módulos.
import { listaSeparadaPorVirgula, obrigatoria } from './variaveis'

// O formato esperado de cada variável DA PLATAFORMA. Os nomes são os mesmos do legado,
// para a VPS reaproveitar os valores que já existem.
export const esquemaDaPlataforma = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  // Porta HTTP: 3002 (o legado usa 3001 e o painel 3000) — acordo D-03.
  PORT: z.coerce.number().int().positive().default(3002),
  DATABASE_URL: obrigatoria('DATABASE_URL'),
  // Segredo do token do painel (HS256). Curto demais é fácil de adivinhar.
  JWT_SECRET: obrigatoria('JWT_SECRET', 16),
  // Chave PÚBLICA RSA em base64, para conferir o token do ERP. A privada nunca entra aqui.
  LICENCA_PUBLIC_KEY: obrigatoria('LICENCA_PUBLIC_KEY'),
  CORS_ORIGINS: listaSeparadaPorVirgula,
  LOG_NIVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug']).default('info'),
  // Versão mínima do ERP (PLAT-04). Vazio = sem mínimo.
  ERP_VERSAO_MINIMA: z
    .string()
    .regex(/^\d+\.\d+\.\d+$/, 'ERP_VERSAO_MINIMA deve ter o formato 2.14.0')
    .optional()
    .or(z.literal('').transform(() => undefined)),
})

// O tipo que o resto da PLATAFORMA usa no lugar de process.env.
export type Configuracao = z.infer<typeof esquemaDaPlataforma> & {
  // A chave pública já decodificada de base64 para texto PEM, pronta para o jsonwebtoken.
  licencaChavePublicaPem: string
}

// "Token" de injeção: o nome pelo qual os outros arquivos pedem a configuração da plataforma ao Nest.
export const CONFIGURACAO = Symbol('Configuracao')

// O que um módulo entrega para ter as variáveis dele conferidas no boot (decisão E-2).
// "Esquema extends z.ZodObject": o esquema é um objeto do Zod (uma chave por variável).
export type ParteDaConfiguracao<Esquema extends z.ZodObject = z.ZodObject> = {
  token: symbol // o nome pelo qual o módulo pede as variáveis DELE ao Nest (ex.: CONFIGURACAO_DO_BACKUP)
  esquema: Esquema // o formato de cada variável do módulo (nome, padrão e mensagem de erro)
  // As regras que cruzam variáveis do próprio módulo (ex.: idade mínima x tempo máximo do fiscal).
  // Recebe os valores já conferidos e devolve a mensagem do PRIMEIRO problema, ou undefined se está tudo certo.
  // Escrito como "método" (e não "conferir: (...) => ...") para o TypeScript aceitar partes de esquemas diferentes na mesma lista.
  conferir?(dados: z.infer<Esquema>): string | undefined
}

// O começo de toda mensagem de configuração inválida (o mesmo texto de sempre).
const CABECALHO_DO_ERRO = 'Configuração inválida — a API não sobe:'

// O resultado da leitura completa: as variáveis da plataforma e as de cada módulo, separadas.
export type ConfiguracaoLida = {
  plataforma: Configuracao // o que a plataforma usa (entregue pelo token CONFIGURACAO)
  // Devolve só as variáveis de UMA parte, com o tipo do esquema dela (entregue pelo token da parte).
  daParte<Esquema extends z.ZodObject>(parte: ParteDaConfiguracao<Esquema>): z.infer<Esquema>
}

// Lê e confere as variáveis da plataforma e de todas as partes de uma vez.
// Recebe o ambiente por parâmetro para os testes passarem um falso.
export function lerConfiguracaoCompleta(
  partes: readonly ParteDaConfiguracao[] = [], //           os esquemas dos módulos, na ordem em que o app.module.ts os lista
  ambiente: NodeJS.ProcessEnv = process.env, //             de onde vêm os valores (o process.env de verdade, por padrão)
): ConfiguracaoLida {
  // Junta todas as chaves num esquema só. Assim a conferência é UMA: se várias variáveis
  // estão erradas (de módulos diferentes), a mensagem lista todas, na mesma ordem de antes.
  const formatoCompleto: Record<string, z.ZodType> = { ...esquemaDaPlataforma.shape } // começa com as da plataforma
  for (const parte of partes) {
    for (const [nome, formato] of Object.entries(parte.esquema.shape)) { // cada variável declarada pelo módulo
      // Duas partes com a mesma variável é erro de programação (uma apagaria a regra da outra): falha logo.
      if (nome in formatoCompleto) throw new Error(`A variável ${nome} foi declarada em mais de uma parte da configuração`)
      formatoCompleto[nome] = formato as z.ZodType // acrescenta a variável ao esquema completo
    }
  }
  const resultado = z.object(formatoCompleto).safeParse(ambiente) // confere tudo; "safeParse" devolve o erro em vez de lançar

  if (!resultado.success) {
    // Uma linha por problema, com o nome da variável. As mensagens são as nossas (nos esquemas),
    // que nunca incluem o valor recebido.
    const problemas = resultado.error.issues.map(problema => {
      const nome = problema.path.join('.') // o nome da variável com problema
      return problema.message.includes(nome) ? problema.message : `${nome}: ${problema.message}` // garante que o nome aparece
    })
    throw new Error(`${CABECALHO_DO_ERRO}\n- ${problemas.join('\n- ')}`)
  }

  const dados = resultado.data as Record<string, unknown> // todos os valores já conferidos (e com os padrões aplicados)

  // Copia só as chaves de um esquema: é assim que cada um recebe SÓ as variáveis dele.
  const soAsChaves = (esquema: z.ZodObject) =>
    Object.fromEntries(Object.keys(esquema.shape).map(nome => [nome, dados[nome]])) // [nome, valor] de cada variável do esquema

  // As regras que cruzam variáveis, parte por parte (na ordem da lista). A primeira que falhar derruba o boot.
  for (const parte of partes) {
    const problema = parte.conferir?.(soAsChaves(parte.esquema)) // "?." = só chama se a parte tiver regras
    if (problema) throw new Error(`${CABECALHO_DO_ERRO}\n- ${problema}`) // a mensagem da parte cita só NOMES
  }

  // As variáveis da plataforma, com a chave pública já convertida de base64 para PEM.
  const daPlataforma = soAsChaves(esquemaDaPlataforma) as z.infer<typeof esquemaDaPlataforma>
  const plataforma: Configuracao = {
    ...daPlataforma, // as variáveis da plataforma
    licencaChavePublicaPem: Buffer.from(daPlataforma.LICENCA_PUBLIC_KEY, 'base64').toString('utf8'), // base64 → texto PEM
  }

  return {
    plataforma,
    // "as z.infer<Esquema>": os valores vieram do próprio esquema da parte, então têm o tipo dele.
    daParte: <Esquema extends z.ZodObject>(parte: ParteDaConfiguracao<Esquema>) => soAsChaves(parte.esquema) as z.infer<Esquema>,
  }
}

// Atalho para quem só precisa da configuração da plataforma (o main.ts, por exemplo).
// As partes vão junto mesmo assim: a API não pode subir com uma variável de módulo inválida.
export function lerConfiguracao(partes: readonly ParteDaConfiguracao[] = [], ambiente: NodeJS.ProcessEnv = process.env): Configuracao {
  return lerConfiguracaoCompleta(partes, ambiente).plataforma // confere tudo e devolve só a parte da plataforma
}
