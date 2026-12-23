// Testes do caso de uso VerificarAutorizacaoDoErp e do cache de FATOS dele (licença SPEC-03 §10, casos 8 a 11).
import { describe, expect, it } from 'vitest'
import { VerificarAutorizacaoDoErp } from '../aplicacao/verificar-autorizacao-do-erp'
import { LeituraEmMemoria, RelogioDeTeste, umaLicenca } from './em-memoria/leitura-em-memoria'

const semExigencia = { modulo: null, permiteCarencia: false, semSituacao: false } // rota sem carimbo
const exigeNfe = { ...semExigencia, modulo: 'NFE' } //                               rota com @ExigeModulo('NFE')
const quem = { licencaId: 'lic-1', hwid: 'HWID-1' } //                               o que vem do token

// Monta o caso de uso com a leitura em memória e o relógio parado.
function montar(leitura = new LeituraEmMemoria([umaLicenca()])) {
  const relogio = new RelogioDeTeste(new Date('2026-12-23T12:00:00Z'))
  return { leitura, relogio, verificar: new VerificarAutorizacaoDoErp(leitura, relogio) }
}

describe('VerificarAutorizacaoDoErp', () => {
  it('8. duas chamadas em 10 segundos leem o banco uma vez só', async () => {
    const { leitura, relogio, verificar } = montar()
    await verificar.executar(quem, semExigencia)
    relogio.avancar(10)
    await verificar.executar(quem, semExigencia)
    expect(leitura.consultas).toBe(1)
  })

  it('9. 31 segundos depois lê de novo: a licença revogada nesse meio tempo passa a ser recusada', async () => {
    const { leitura, relogio, verificar } = montar()
    await verificar.executar(quem, semExigencia)
    leitura.licencas = [umaLicenca({ status: 'REVOGADA' })]
    relogio.avancar(10)
    await expect(verificar.executar(quem, semExigencia)).resolves.toBeUndefined() // o atraso aceito na D7
    relogio.avancar(21) // 31 segundos desde a primeira leitura
    await expect(verificar.executar(quem, semExigencia)).rejects.toMatchObject({ codigo: 'LICENCA_REVOGADA', tipo: 'PROIBIDO' })
    expect(leitura.consultas).toBe(2)
  })

  it('10. licença reativada: 10 segundos depois ainda é recusada (D7); 31 segundos depois, passa', async () => {
    const { leitura, relogio, verificar } = montar(new LeituraEmMemoria([umaLicenca({ status: 'SUSPENSA' })]))
    await expect(verificar.executar(quem, semExigencia)).rejects.toMatchObject({ codigo: 'LICENCA_SUSPENSA' })
    leitura.licencas = [umaLicenca()]
    relogio.avancar(10)
    await expect(verificar.executar(quem, semExigencia)).rejects.toMatchObject({ codigo: 'LICENCA_SUSPENSA' })
    relogio.avancar(21)
    await expect(verificar.executar(quem, semExigencia)).resolves.toBeUndefined()
  })

  it('10b. o vencimento é conferido com a hora de AGORA, mesmo com os fatos vindos do cache', async () => {
    // A licença vence 5 segundos depois da primeira chamada: a segunda (10 s) já é recusada, sem ler o banco.
    const { leitura, relogio, verificar } = montar(new LeituraEmMemoria([umaLicenca({ venceEm: new Date('2026-12-23T12:00:05Z') })]))
    await verificar.executar(quem, semExigencia)
    relogio.avancar(10)
    await expect(verificar.executar(quem, semExigencia)).rejects.toMatchObject({ codigo: 'LICENCA_VENCIDA' })
    expect(leitura.consultas).toBe(1)
  })

  it('11. a mesma licença em rotas com exigências diferentes: cada uma recebe a própria resposta', async () => {
    const { leitura, verificar } = montar(new LeituraEmMemoria([umaLicenca({ modulos: [] })]))
    await expect(verificar.executar(quem, exigeNfe)).rejects.toMatchObject({ codigo: 'MODULO_FISCAL_NAO_CONTRATADO' })
    await expect(verificar.executar(quem, semExigencia)).resolves.toBeUndefined()
    await expect(verificar.executar(quem, exigeNfe)).rejects.toMatchObject({ codigo: 'MODULO_FISCAL_NAO_CONTRATADO' })
    expect(leitura.consultas).toBe(1) // os FATOS são os mesmos: uma leitura serviu às três
  })

  it('11b. cada máquina tem os próprios fatos: a revogada é recusada e a outra passa', async () => {
    const { verificar } = montar(new LeituraEmMemoria([umaLicenca()], [{ licencaId: 'lic-1', hwid: 'HWID-VELHO' }]))
    await expect(verificar.executar(quem, semExigencia)).resolves.toBeUndefined()
    await expect(verificar.executar({ ...quem, hwid: 'HWID-VELHO' }, semExigencia)).rejects.toMatchObject({ codigo: 'LICENCA_HWID_REVOGADO', tipo: 'NAO_AUTENTICADO' })
  })

  it('token sem hwid não é máquina revogada: segue para as outras conferências', async () => {
    const { verificar } = montar(new LeituraEmMemoria([umaLicenca()], [{ licencaId: 'lic-1', hwid: '' }]))
    await expect(verificar.executar({ licencaId: 'lic-1', hwid: null }, semExigencia)).resolves.toBeUndefined()
  })

  it('erro do banco sobe para quem chamou e não fica guardado', async () => {
    const { leitura, verificar } = montar()
    const certo = leitura.obterDireitos.bind(leitura) // guarda o método bom para devolver depois
    leitura.obterDireitos = async () => { throw new Error('banco fora do ar') }
    await expect(verificar.executar(quem, semExigencia)).rejects.toThrow('banco fora do ar')
    leitura.obterDireitos = certo
    await expect(verificar.executar(quem, semExigencia)).resolves.toBeUndefined() // a próxima chamada já lê de novo
  })

  it('o cache guarda no máximo 10 000 entradas: acima disso, sai a mais antiga', async () => {
    const { leitura, verificar } = montar(new LeituraEmMemoria(Array.from({ length: 10_001 }, (_v, i) => umaLicenca({ licencaId: `lic-${i}` }))))
    for (let i = 0; i <= 10_000; i++) await verificar.executar({ licencaId: `lic-${i}`, hwid: null }, semExigencia)
    expect(leitura.consultas).toBe(10_001)
    await verificar.executar({ licencaId: 'lic-10000', hwid: null }, semExigencia) // a mais nova ainda está guardada
    expect(leitura.consultas).toBe(10_001)
    await verificar.executar({ licencaId: 'lic-0', hwid: null }, semExigencia) // a mais antiga saiu: lê de novo
    expect(leitura.consultas).toBe(10_002)
  })
})
