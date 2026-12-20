// Entrega a configuração (já conferida) a quem pedir: a da plataforma pelo token CONFIGURACAO
// e a de cada módulo pelo token da parte dele (decisão E-2 do dono).
import { Global, Module, type DynamicModule, type Provider } from '@nestjs/common'
import { CONFIGURACAO, lerConfiguracaoCompleta, type ConfiguracaoLida, type ParteDaConfiguracao } from './configuracao'

// Token interno: guarda o resultado da leitura completa, para ler o ambiente UMA vez só.
const LEITURA_DA_CONFIGURACAO = Symbol('LeituraDaConfiguracao')

// @Global: qualquer módulo pode pedir a configuração sem importar este módulo.
@Global()
@Module({})
export class ConfigModule {
  // "DynamicModule": um módulo montado na hora, com as partes que o app.module.ts escolheu.
  // A plataforma não conhece os módulos; quem chama ConfigModule.com([...]) entrega as partes deles.
  static com(partes: readonly ParteDaConfiguracao[]): DynamicModule {
    // Um provedor por parte: o token da parte entrega SÓ as variáveis do esquema dela.
    const dosModulos: Provider[] = partes.map(parte => ({
      provide: parte.token, //                                                   o nome pedido pelo módulo
      useFactory: (leitura: ConfiguracaoLida) => leitura.daParte(parte), //      só as chaves do esquema da parte
      inject: [LEITURA_DA_CONFIGURACAO], //                                      reaproveita a leitura já feita
    }))
    return {
      module: ConfigModule, // a classe deste módulo
      global: true, //         vale para o app inteiro, como antes
      providers: [
        // Lê e confere tudo (plataforma + partes). Variável inválida → erro aqui, e o app não sobe.
        { provide: LEITURA_DA_CONFIGURACAO, useFactory: () => lerConfiguracaoCompleta(partes) },
        // A configuração da plataforma, pelo mesmo token de sempre.
        { provide: CONFIGURACAO, useFactory: (leitura: ConfiguracaoLida) => leitura.plataforma, inject: [LEITURA_DA_CONFIGURACAO] },
        ...dosModulos, // "..." espalha os provedores dos módulos nesta lista
      ],
      exports: [CONFIGURACAO, ...partes.map(parte => parte.token)], // o que os outros módulos podem pedir
    }
  }
}
