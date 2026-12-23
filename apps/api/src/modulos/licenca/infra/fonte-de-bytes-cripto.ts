// FonteDeBytes com o gerador seguro do Node (licença SPEC-07): ninguém consegue prever o próximo sorteio.
// (O Math.random, ao contrário, é previsível: nunca serve para chave ou senha.)
import { randomBytes } from 'node:crypto'
import type { FonteDeBytes } from '../aplicacao/portas/fonte-de-bytes'

export class FonteDeBytesCripto implements FonteDeBytes {
  sortear(quantos: number): Uint8Array {
    return randomBytes(quantos)
  }
}
