import { randomBytes } from 'node:crypto'

/**
 * Sorteia uma chave de ativação nova: `START-` + 32 hexadecimais (licença SPEC-11, achado S1).
 *
 * Por que 32 e não 8, como era: cada hexadecimal vale 4 bits. Com 8 (32 bits), um
 * robô que fica tentando acaba acertando a chave de alguma loja. Com 32 (128 bits),
 * adivinhar é impossível na prática.
 *
 * As chaves antigas, de 8, continuam valendo: nada no sistema confere o tamanho.
 * O sistema novo gera no mesmo formato (`formatarChaveNova`, em apps/api).
 */
export function gerarChaveDeAtivacao(): string {
  // randomBytes(16): 16 bytes sorteados pelo gerador seguro do Node (16 x 8 = 128 bits).
  // toString('hex'): cada byte vira dois caracteres, de 00 a ff (16 x 2 = 32 caracteres).
  return `START-${randomBytes(16).toString('hex').toUpperCase()}`
}
