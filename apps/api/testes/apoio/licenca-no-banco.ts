// ============================================================================
// Apoio dos testes de integração do fiscal e do backup (licença SPEC-02): entrega a leitura e a
// escrita DE VERDADE do módulo licenca, falando com o banco descartável do teste.
//
// As classes SQL da licença são internas dela: outro módulo não pode importá-las, nem em teste (o
// dependency-cruiser confere). Então pedimos as portas ao Nest, pelo LicencaModule, que é público.
// ============================================================================
import { Test } from '@nestjs/testing'
import { BancoDeDados } from '../../src/plataforma/banco/banco-de-dados'
import { LEITURA_DA_LICENCA, LicencaModule, SERVIDOR_DA_LICENCA, type LeituraDaLicenca, type ServidorDaLicenca } from '../../src/modulos/licenca'

// Um módulo Nest vazio, só para carregar o banco do teste (na API de verdade, quem faz isso é o BancoModule).
class BancoDoTeste {}

// Recebe o banco já aberto pelo teste e devolve as duas portas da licença prontas para usar.
export async function licencaNoBanco(banco: BancoDeDados): Promise<{ leitura: LeituraDaLicenca; servidor: ServidorDaLicenca }> {
  const app = await Test.createTestingModule({
    imports: [
      // "global: true" deixa o LicencaModule enxergar o banco sem importar este módulo.
      { module: BancoDoTeste, global: true, providers: [{ provide: BancoDeDados, useValue: banco }], exports: [BancoDeDados] },
      LicencaModule,
    ],
  }).compile()
  // "strict: false" procura a peça em todos os módulos, não só no de cima.
  return { leitura: app.get(LEITURA_DA_LICENCA, { strict: false }), servidor: app.get(SERVIDOR_DA_LICENCA, { strict: false }) }
}
