// Testes do diário em pino (ADR-007 da arquitetura).
// O logger escreve numa lista em memória (em vez da tela) para o teste ler cada linha.
import { describe, it, expect, beforeEach, expectTypeOf } from 'vitest' // ferramentas do Vitest
import { Writable } from 'node:stream' // um "destino" de escrita que o pino aceita
import { DiarioPino } from '../diario-pino' // a peça testada
import { criarLogger } from '../logger' // o mesmo logger que a API usa
import type { Diario } from '../../nucleo/diario' // a porta que o DiarioPino implementa

// Cada linha que o pino escrever vai parar aqui, já convertida de JSON para objeto.
const linhas: Record<string, unknown>[] = []
// O destino em memória: a cada pedaço escrito, converte o JSON e guarda na lista.
const destinoEmMemoria = new Writable({
  write(pedaco, _codificacao, terminou) {
    linhas.push(JSON.parse(pedaco.toString())) // uma linha do pino = um objeto JSON
    terminou() // avisa o Node que terminou de escrever
  },
})
// O logger da API escrevendo na lista (nível "info": info, warn e error aparecem).
const logger = criarLogger({ LOG_NIVEL: 'info' }, destinoEmMemoria)

// Antes de cada teste, esvazia a lista (um teste não vê as linhas do outro).
beforeEach(() => {
  linhas.length = 0 // apagar o tamanho apaga o conteúdo
})

// O pino escreve de forma assíncrona: espera uma "volta" do Node antes de ler a lista.
const esperarEscrita = () => new Promise(pronto => setImmediate(pronto))

describe('DiarioPino', () => {
  it('1. cumpre a porta Diario do nucleo', () => {
    // Conferência de TIPO: se faltar info, aviso ou erro, o typecheck quebra aqui.
    expectTypeOf<DiarioPino>().toMatchTypeOf<Diario>()
  })

  it('2. carimba toda linha com o nome do módulo recebido no construtor', async () => {
    new DiarioPino(logger, 'backup').info('olá do backup') // diário do backup
    new DiarioPino(logger, 'fiscal').info('olá do fiscal') // diário do fiscal, mesmo logger
    await esperarEscrita() // deixa o pino terminar de escrever
    expect(linhas.map(linha => [linha.modulo, linha.msg])).toEqual([
      ['backup', 'olá do backup'], // cada linha com o módulo certo
      ['fiscal', 'olá do fiscal'],
    ])
  })

  it('3. info, aviso e erro viram os níveis info (30), warn (40) e error (50) do pino', async () => {
    const diario = new DiarioPino(logger, 'fiscal') // um diário qualquer
    diario.info('i') // nível info
    diario.aviso('a') // nível warn
    diario.erro('e') // nível error
    await esperarEscrita() // deixa o pino terminar de escrever
    expect(linhas.map(linha => [linha.level, linha.msg])).toEqual([[30, 'i'], [40, 'a'], [50, 'e']]) // os números são os níveis do pino
  })

  it('4. os "dados" viram campos da linha; sem "dados" a linha sai só com a mensagem', async () => {
    const diario = new DiarioPino(logger, 'fiscal') // um diário qualquer
    diario.aviso('transição recusada', { notaId: 'n-1', de: 'ENVIANDO' }) // com dados extras
    diario.erro('sem dados') // sem dados (o jeito do backup)
    await esperarEscrita() // deixa o pino terminar de escrever
    expect(linhas[0]).toMatchObject({ modulo: 'fiscal', msg: 'transição recusada', notaId: 'n-1', de: 'ENVIANDO' }) // dados como campos
    expect(Object.keys(linhas[1]!).sort()).toEqual(['level', 'modulo', 'msg', 'servico', 'time']) // nada além do padrão
  })
})
