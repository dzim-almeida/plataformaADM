// Testes da validação comum das rotas antigas do ERP (legado-erp/comum/validar-como-o-legado.ts).
// Sem banco e sem Nest: chamamos a função e conferimos o JSON do erro, texto por texto.
// Conferir o texto (JSON.stringify) e não só o objeto pega também a ORDEM das chaves,
// que precisa ser a do legado para a resposta sair byte a byte igual.
import { describe, it, expect } from 'vitest' // ferramentas do Vitest
import { z } from 'zod' // para montar schemas pequenos de teste
import { ErroNoFormatoLegado } from '../../../plataforma/http/formato-legado.decorator' // o erro que a função lança
import { ERRO_DO_BACKUP, ERRO_DO_FISCAL, validarComoOLegado } from '../comum/validar-como-o-legado' // a peça testada

// Um schema pequeno, com um campo dentro de outro (para ver o "campo" com ponto no fiscal).
const schema = z.object({ emitente: z.object({ cnpj: z.string() }) })

// Roda a validação esperando erro e devolve o erro lançado (falha o teste se nada for lançado).
function erroDe(valor: unknown, formato: typeof ERRO_DO_BACKUP): ErroNoFormatoLegado {
  try {
    validarComoOLegado(schema, valor, '/erp/x?y=1', formato) // '/erp/x?y=1' faz o papel do req.url
  } catch (erro) {
    if (erro instanceof ErroNoFormatoLegado) return erro // é o erro esperado: devolve para o teste conferir
    throw erro // qualquer outro erro é falha de verdade
  }
  throw new Error('a validação deveria ter falhado') // chegou aqui = nada foi lançado
}

describe('validarComoOLegado', () => {
  it('1. valor válido → devolve o valor convertido pelo schema, sem lançar', () => {
    const valor = { emitente: { cnpj: '123' } } // formato certo
    expect(validarComoOLegado(schema, valor, '/erp/x', ERRO_DO_BACKUP)).toEqual(valor) // devolve o mesmo conteúdo
  })

  it('2. formato do BACKUP → 400, código BACKUP_DADOS_INVALIDOS e os problemas do Zod inteiros, nesta ordem', () => {
    const erro = erroDe({ emitente: { cnpj: 5 } }, ERRO_DO_BACKUP) // cnpj com número no lugar de texto
    const problemas = schema.safeParse({ emitente: { cnpj: 5 } }).error!.issues // o que o Zod diz do mesmo valor
    expect(erro.status).toBe(400) // status do legado
    // O texto exato: statusCode, path, message, codigo, detalhes (a ordem do parseBody do legado).
    expect(JSON.stringify(erro.corpo)).toBe(JSON.stringify({
      statusCode: 400, path: '/erp/x?y=1', message: 'Dados inválidos', codigo: 'BACKUP_DADOS_INVALIDOS', detalhes: problemas,
    }))
  })

  it('3. formato do FISCAL → 400, sem código e só { campo, mensagem }, nunca o valor recebido', () => {
    const erro = erroDe({ emitente: { cnpj: 'senha-secreta'.length } }, ERRO_DO_FISCAL) // valor errado que não pode vazar
    expect(erro.status).toBe(400) // status do legado
    // O texto exato: statusCode, path, message, detalhes (a ordem da classe-base do FiscalController do legado).
    expect(JSON.stringify(erro.corpo)).toBe(JSON.stringify({
      statusCode: 400, path: '/erp/x?y=1', message: 'Estrutura JSON inválida',
      detalhes: [{ campo: 'emitente.cnpj', mensagem: 'Invalid input: expected string, received number' }],
    }))
    expect('codigo' in erro.corpo).toBe(false) // o fiscal do legado não manda "codigo"
  })

  it('4. formato do FISCAL com o próprio valor errado → "campo" vazio', () => {
    const erro = erroDe('não é objeto', ERRO_DO_FISCAL) // o valor inteiro está errado, não um campo dele
    expect((erro.corpo.detalhes as { campo: string }[])[0]!.campo).toBe('') // caminho vazio vira texto vazio
  })
})
