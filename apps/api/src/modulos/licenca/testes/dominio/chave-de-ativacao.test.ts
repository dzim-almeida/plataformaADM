// Testes da chave de ativação (licença SPEC-05 §10, casos 11 a 13; plano S1).
import { describe, expect, it } from 'vitest'
import { formatarChaveNova, tipoDaChave } from '../../dominio/chave-de-ativacao'

// 16 bytes conhecidos: 0, 1, 2... 15. O 0 e o 1 provam que o zero à esquerda não se perde.
const BYTES = Uint8Array.from({ length: 16 }, (_, indice) => indice)

describe('formatarChaveNova', () => {
  it('11. 16 bytes conhecidos → START- e 32 hexadecimais maiúsculos (38 caracteres)', () => {
    const chave = formatarChaveNova(BYTES)
    expect(chave).toBe('START-000102030405060708090A0B0C0D0E0F')
    expect(chave).toHaveLength(38)
  })
  it('12. 15 ou 17 bytes → erro (nunca gera chave fraca por engano)', () => {
    expect(() => formatarChaveNova(new Uint8Array(15))).toThrow('16 bytes')
    expect(() => formatarChaveNova(new Uint8Array(17))).toThrow('16 bytes')
  })
})

describe('tipoDaChave', () => {
  it('13. reconhece a antiga e a nova; o resto é INVALIDA', () => {
    expect(tipoDaChave('START-1A2B3C4D')).toBe('ANTIGA')
    expect(tipoDaChave(formatarChaveNova(BYTES))).toBe('NOVA')
    for (const texto of ['', 'start-1a2b3c4d', 'OUTRA-1A2B3C4D', 'START-1A2B3C4', 'START-1A2B3C4DE', 'START-1A2B3C4G', ' START-1A2B3C4D'])
      expect(tipoDaChave(texto), texto).toBe('INVALIDA')
  })
})
