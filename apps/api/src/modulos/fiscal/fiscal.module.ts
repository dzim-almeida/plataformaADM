// ============================================================================
// Módulo Nest do fiscal (fiscal FIS-01; FIS-02 a FIS-04 registram as peças
// delas aqui): liga cada porta à implementação de verdade e monta os casos de uso.
//
// Os casos de uso são classes comuns (sem decorators do Nest): aqui eles são
// criados com "useFactory", recebendo as portas pelo "token" de cada uma.
// Um token é só um nome único (Symbol) pelo qual se pede uma interface ao Nest,
// já que interfaces do TypeScript não existem quando o código roda.
// ============================================================================
import { Module, type Provider } from '@nestjs/common'
import type { Logger } from 'pino'
import { CONFIGURACAO, type Configuracao } from '../../plataforma/config/configuracao'
import { LOGGER } from '../../plataforma/logs/logger'
import { CadastrarCertificado } from './aplicacao/certificado/cadastrar-certificado'
import { ConferirCertificado } from './aplicacao/certificado/conferir-certificado'
import { ConferirNota } from './aplicacao/conferir-nota'
import { ConsultarToken } from './aplicacao/consultar-token'
import type { OpcoesDoFiscal } from './aplicacao/opcoes-do-fiscal'
import { CertificadosController } from './http/certificados.controller'
import { EuController } from './http/eu.controller'
import { NfeController } from './http/nfe.controller'
import { ClienteHttpNotabig } from './infra/notabig/cliente-http'
import { CofreNotabig } from './infra/notabig/cofre-notabig'
import { EmissorNotabig } from './infra/notabig/emissor-notabig'
import { TokenNotabig } from './infra/notabig/token-notabig'
import { RelogioDoSistema } from './infra/relogio-do-sistema'

// Os tokens das portas do fiscal (os testes trocam as implementações por estes nomes).
export const RELOGIO = Symbol('RelogioDoFiscal')
export const OPCOES_DO_FISCAL = Symbol('OpcoesDoFiscal')
export const CLIENTE_NOTABIG = Symbol('ClienteHttpNotabig')
export const CONSULTA_DO_TOKEN = Symbol('ConsultaDoToken')
export const EMISSOR_FISCAL = Symbol('EmissorFiscal')
export const COFRE_DE_CERTIFICADOS = Symbol('CofreDeCertificados')

// Atalho: "para criar <Classe>, chame new Classe(...) com estas dependências, nesta ordem".
function casoDeUso<T>(Classe: new (...args: never[]) => T, dependencias: (symbol | Function)[]): Provider {
  return { provide: Classe, useFactory: (...portas: never[]) => new Classe(...portas), inject: dependencias }
}

// As portas → implementações de verdade.
const portas: Provider[] = [
  { provide: RELOGIO, useClass: RelogioDoSistema },
  {
    // As opções que os casos de uso podem ver (eles não leem a configuração direto).
    provide: OPCOES_DO_FISCAL,
    useFactory: (config: Configuracao): OpcoesDoFiscal => ({
      notabigConfigurada: Boolean(config.NOTABIG_URL_BASE && config.NOTABIG_TOKEN),
      ambientesLiberados: config.FISCAL_AMBIENTES_LIBERADOS,
      diasDeAviso: config.FISCAL_AVISO_VENCIMENTO_DIAS,
      anexarRegistro: config.FISCAL_ANEXAR_REGISTRO,
    }),
    inject: [CONFIGURACAO],
  },
  // Um único cliente HTTP da NotaBig, dividido por todos os adaptadores.
  {
    provide: CLIENTE_NOTABIG,
    useFactory: (config: Configuracao, logger: Logger) => new ClienteHttpNotabig(config, logger.child({ modulo: 'fiscal' })),
    inject: [CONFIGURACAO, LOGGER],
  },
  { provide: CONSULTA_DO_TOKEN, useFactory: (cliente: ClienteHttpNotabig) => new TokenNotabig(cliente), inject: [CLIENTE_NOTABIG] },
  { provide: EMISSOR_FISCAL, useFactory: (cliente: ClienteHttpNotabig) => new EmissorNotabig(cliente), inject: [CLIENTE_NOTABIG] },
  { provide: COFRE_DE_CERTIFICADOS, useFactory: (cliente: ClienteHttpNotabig) => new CofreNotabig(cliente), inject: [CLIENTE_NOTABIG] },
]

// Os casos de uso, cada um com as portas que o construtor dele pede (na mesma ordem).
const casosDeUso: Provider[] = [
  casoDeUso(ConsultarToken, [CONSULTA_DO_TOKEN, RELOGIO, OPCOES_DO_FISCAL]),
  casoDeUso(ConferirNota, [EMISSOR_FISCAL, OPCOES_DO_FISCAL]),
  casoDeUso(CadastrarCertificado, [COFRE_DE_CERTIFICADOS, OPCOES_DO_FISCAL]),
  casoDeUso(ConferirCertificado, [COFRE_DE_CERTIFICADOS, OPCOES_DO_FISCAL]),
]

@Module({
  controllers: [EuController, CertificadosController, NfeController],
  providers: [...portas, ...casosDeUso],
})
export class FiscalModule {}
