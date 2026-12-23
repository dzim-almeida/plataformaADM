// A cópia dos esquemas da licença (licenca/esquemas-do-legado.ts) responde IGUAL ao original do legado, em corpos
// válidos e inválidos (licença SPEC-08). Se alguém mudar o esquema no legado, este teste quebra.
import * as original from '@startbig/schemas' // só pode ser importado em teste: o apps/api compilado não o carrega
import { describe, expect, it } from 'vitest'
import { conectarSchema, desconectarSchema, heartbeatSchema, validarSchema } from '../licenca/esquemas-do-legado'

const UUID = '00000008-0000-4000-8000-000000000001'
// Os corpos das três rotas que recebem a chave: certo, com sobra, vazio, com tipo errado...
const comChave = [
  { chave: 'START-1A2B3C4D' }, { chave: 'X', hwid: 'PC-1', nomeComputador: '  Balcão  ', sobra: 1 }, { chave: 'X', hwid: '' },
  { chave: '' }, { hwid: 'PC-1' }, { chave: 1, hwid: 2, nomeComputador: 'x'.repeat(101) }, { chave: 'X', hwid: null }, {}, null, undefined, 'texto', [],
]
const pares = [
  ['conectar', conectarSchema, original.conectarSchema, comChave],
  ['desconectar', desconectarSchema, original.desconectarSchema, comChave],
  ['validar', validarSchema, original.validarSchema, comChave],
  ['heartbeat', heartbeatSchema, original.heartbeatSchema, [
    { licencaId: UUID }, { licencaId: UUID, hwid: 'PC-1', totalUsuarios: 3 }, { licencaId: 'nao-e-uuid' }, { licencaId: UUID, totalUsuarios: -1 }, { licencaId: UUID, totalUsuarios: 1.5 }, {}, null,
  ]],
] as const

describe('esquemas da licença copiados para o legado-erp', () => {
  it.each(pares)('%s responde igual ao original (dados e problemas do Zod)', (_nome, copia, doLegado, corpos) => {
    for (const corpo of corpos) {
      const [a, b] = [copia.safeParse(corpo), doLegado.safeParse(corpo)]
      // Compara o dado convertido ou, se foi recusado, a lista de problemas (que vira o "detalhes" do 400).
      expect(a.success ? a.data : a.error.issues, JSON.stringify(corpo)).toEqual(b.success ? b.data : b.error.issues)
    }
  })
})
