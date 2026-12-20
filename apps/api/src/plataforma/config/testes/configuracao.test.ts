// Testes da leitura da configuração da PLATAFORMA (PLAT-01 §10.1) e da junção das partes dos módulos (decisão E-2).
// Cada teste monta um "ambiente" falso (um objeto como o process.env) e confere o resultado.
// As variáveis do backup e do fiscal têm os testes delas junto de cada esquema (modulos/*/testes/config.test.ts).
import { describe, it, expect } from 'vitest'
import { z } from 'zod' // para montar partes de configuração de mentira
import { lerConfiguracao, lerConfiguracaoCompleta, type ParteDaConfiguracao } from '../configuracao'
import { ambienteValido } from './apoio' // um ambiente da plataforma completo e válido

describe('lerConfiguracao', () => {
  it('1. ambiente completo usa a porta 3002', () => {
    const config = lerConfiguracao([], ambienteValido()) // sem partes de módulo: só a plataforma
    expect(config.PORT).toBe(3002)
  })

  it('2. sem DATABASE_URL a mensagem cita a variável', () => {
    const ambiente = ambienteValido()
    delete ambiente.DATABASE_URL
    expect(() => lerConfiguracao([], ambiente)).toThrow(/DATABASE_URL/)
  })

  it('3. sem JWT_SECRET e sem LICENCA_PUBLIC_KEY a mensagem cita as duas', () => {
    const ambiente = ambienteValido()
    delete ambiente.JWT_SECRET
    delete ambiente.LICENCA_PUBLIC_KEY
    expect(() => lerConfiguracao([], ambiente)).toThrow(/JWT_SECRET[\s\S]*LICENCA_PUBLIC_KEY/)
  })

  it('4. a mensagem de erro nunca mostra o valor de uma variável', () => {
    const ambiente = { ...ambienteValido(), JWT_SECRET: 'valor-secreto' } // curto demais: dá erro
    let mensagem = ''
    try {
      lerConfiguracao([], ambiente)
    } catch (erro) {
      mensagem = (erro as Error).message
    }
    expect(mensagem).toContain('JWT_SECRET')
    expect(mensagem).not.toContain('valor-secreto')
  })

  it('5. CORS_ORIGINS vira lista sem espaços; vazio vira lista vazia', () => {
    const comDuas = lerConfiguracao([], { ...ambienteValido(), CORS_ORIGINS: 'https://a.example.com, https://b.example.com' })
    expect(comDuas.CORS_ORIGINS).toEqual(['https://a.example.com', 'https://b.example.com'])
    const vazia = lerConfiguracao([], { ...ambienteValido(), CORS_ORIGINS: '' })
    expect(vazia.CORS_ORIGINS).toEqual([])
  })

  it('6. ERP_VERSAO_MINIMA precisa ter três partes', () => {
    expect(() => lerConfiguracao([], { ...ambienteValido(), ERP_VERSAO_MINIMA: '2.14' })).toThrow(/ERP_VERSAO_MINIMA/)
    expect(lerConfiguracao([], { ...ambienteValido(), ERP_VERSAO_MINIMA: '2.14.0' }).ERP_VERSAO_MINIMA).toBe('2.14.0')
  })

  it('8. a chave pública em base64 vira texto PEM', () => {
    const config = lerConfiguracao([], ambienteValido())
    expect(config.licencaChavePublicaPem.startsWith('-----BEGIN PUBLIC KEY-----')).toBe(true)
  })
})

// ── Junção das partes dos módulos (decisão E-2) ──────────────────────────────────
// Partes de mentira: a plataforma não pode importar os módulos de verdade (regra plataforma-nao-conhece-modulos).
describe('lerConfiguracao — partes dos módulos', () => {
  const TOKEN_A = Symbol('A') // o token da parte A
  const TOKEN_B = Symbol('B') // o token da parte B
  // Parte A: uma variável numérica com padrão e uma regra que cruza variáveis.
  const parteA: ParteDaConfiguracao<z.ZodObject<{ A_NUMERO: z.ZodDefault<z.ZodCoercedNumber> }>> = {
    token: TOKEN_A,
    esquema: z.object({ A_NUMERO: z.coerce.number({ error: 'A_NUMERO deve ser um número' }).default(1) }),
    conferir: dados => (dados.A_NUMERO > 10 ? 'A_NUMERO deve ser 10 ou menos' : undefined), // regra que só a parte conhece
  }
  // Parte B: um texto opcional, sem regra.
  const parteB: ParteDaConfiguracao = { token: TOKEN_B, esquema: z.object({ B_TEXTO: z.string().optional() }) }

  it('1. cada parte recebe SÓ as variáveis dela; a plataforma, só as dela', () => {
    const lida = lerConfiguracaoCompleta([parteA, parteB], { ...ambienteValido(), A_NUMERO: '7', B_TEXTO: 'oi' })
    expect(lida.daParte(parteA)).toEqual({ A_NUMERO: 7 }) // nada da plataforma nem da parte B
    expect(lida.daParte(parteB)).toEqual({ B_TEXTO: 'oi' })
    expect(lida.plataforma).not.toHaveProperty('A_NUMERO') // a plataforma não vê variável de módulo
    expect(lida.plataforma.DATABASE_URL).toBe('postgresql://teste@localhost:5432/teste')
  })

  it('2. variáveis erradas da plataforma e de módulos saem juntas, na ordem plataforma → partes', () => {
    const ambiente: NodeJS.ProcessEnv = { ...ambienteValido(), A_NUMERO: 'abc' } // erro no módulo
    delete ambiente.DATABASE_URL //                              e erro na plataforma
    expect(() => lerConfiguracao([parteA], ambiente)).toThrow('Configuração inválida — a API não sobe:\n- DATABASE_URL é obrigatória\n- A_NUMERO deve ser um número')
  })

  it('3. a regra que cruza variáveis da parte derruba o boot com o mesmo cabeçalho', () => {
    expect(() => lerConfiguracao([parteA], { ...ambienteValido(), A_NUMERO: '11' }))
      .toThrow('Configuração inválida — a API não sobe:\n- A_NUMERO deve ser 10 ou menos')
  })

  it('4. a mesma variável em duas partes (ou numa parte e na plataforma) é erro de programação', () => {
    const repetida: ParteDaConfiguracao = { token: Symbol('C'), esquema: z.object({ A_NUMERO: z.string() }) }
    expect(() => lerConfiguracao([parteA, repetida], ambienteValido())).toThrow(/A_NUMERO foi declarada em mais de uma parte/)
    const daPlataforma: ParteDaConfiguracao = { token: Symbol('D'), esquema: z.object({ PORT: z.string() }) }
    expect(() => lerConfiguracao([daPlataforma], ambienteValido())).toThrow(/PORT foi declarada em mais de uma parte/)
  })
})
