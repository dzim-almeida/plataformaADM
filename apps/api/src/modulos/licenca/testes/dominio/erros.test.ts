// Testes dos erros da licença no /v2 (licença SPEC-05 §10, caso 21; textos aprovados pelo dono, P-12).
import { describe, expect, it } from 'vitest'
import type { Motivo } from '../../dominio/acesso'
import {
  licencaDoTokenDivergente, licencaNaoEncontrada, limiteDeDispositivos, recusaDeAcesso, recusaDoErp, sessaoInexistente,
} from '../../dominio/erros'
import type { ErroDeNegocio } from '../../../../plataforma/erros/erro-de-negocio'

// Só o que interessa do erro: o tipo é o que a plataforma traduz em status (PROIBIDO = 403, CONFLITO = 409...).
const resumo = (erro: ErroDeNegocio) => [erro.codigo, erro.tipo, erro.mensagem]

describe('erros da licença', () => {
  // [motivo do domínio, código, tipo, mensagem]
  it.each<[Motivo, string, string]>([
    ['TRANSFERIDA', 'LICENCA_TRANSFERIDA', 'Licença transferida para outro computador.'],
    ['VENCIDA', 'LICENCA_VENCIDA', 'Licença vencida. Renove a assinatura para continuar.'],
    ['STATUS_VENCIDA', 'LICENCA_VENCIDA', 'Licença vencida. Renove a assinatura para continuar.'],
    ['STATUS_SUSPENSA', 'LICENCA_SUSPENSA', 'Licença suspensa. Acesso negado.'],
    ['STATUS_REVOGADA', 'LICENCA_REVOGADA', 'Licença revogada. Acesso negado.'],
    ['STATUS_BLOQUEADA', 'LICENCA_BLOQUEADA', 'Licença bloqueada. Acesso negado.'],
    ['STATUS_AGUARDANDO', 'LICENCA_AGUARDANDO', 'Licença aguardando. Acesso negado.'],
  ])('21. motivo %s → %s, 403, e o motivo vai nos detalhes', (motivo, codigo, mensagem) => {
    const erro = recusaDeAcesso(motivo)
    expect(resumo(erro)).toEqual([codigo, 'PROIBIDO', mensagem])
    expect(erro.detalhes).toEqual({ motivo })
  })

  it('21b. o guard global e os casos de uso dizem o mesmo texto para o mesmo código', () => {
    expect(resumo(recusaDeAcesso('STATUS_SUSPENSA'))).toEqual(resumo(recusaDoErp('LICENCA_SUSPENSA')))
    expect(resumo(recusaDeAcesso('VENCIDA'))).toEqual(resumo(recusaDoErp('LICENCA_VENCIDA')))
  })

  it('21c. os outros erros', () => {
    expect(resumo(licencaNaoEncontrada())).toEqual(['LICENCA_NAO_ENCONTRADA', 'NAO_ENCONTRADO', 'Licença não encontrada.']) // 404, nunca 401 (D1)
    expect(resumo(limiteDeDispositivos(3))).toEqual([
      'LIMITE_DISPOSITIVOS', 'CONFLITO', 'Limite de 3 dispositivo(s) simultâneo(s) atingido. Encerre outra sessão e tente novamente.',
    ])
    expect(limiteDeDispositivos(3).detalhes).toEqual({ limite: 3 })
    expect(resumo(sessaoInexistente())).toEqual(['SESSAO_INEXISTENTE', 'NAO_ENCONTRADO', 'Sessão não encontrada. Conecte o caixa de novo.'])
    expect(resumo(licencaDoTokenDivergente())).toEqual(['HEARTBEAT_LICENCA_DIVERGENTE', 'PROIBIDO', 'O token não é desta licença.'])
  })
})
