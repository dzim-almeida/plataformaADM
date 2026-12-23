// ============================================================================
// A porta LeituraDaLicenca em memória e um relógio que o teste controla (licença SPEC-03).
// Implementa a MESMA interface da leitura SQL, mas sem banco.
// ============================================================================
import type { Relogio } from '../../../../plataforma/nucleo/relogio'
import type { DireitosDaLicenca, LeituraDaLicenca } from '../../aplicacao/portas/leitura-da-licenca'

// Uma licença boa (ativa, com o módulo NFE). Cada teste muda só o que precisa.
export function umaLicenca(mudancas: Partial<DireitosDaLicenca> = {}): DireitosDaLicenca {
  return {
    licencaId: 'lic-1', clienteId: 'cli-1', planoId: 'plano-1', status: 'ATIVA', isTrial: false,
    venceEm: null, carenciaAte: null, hwidServidor: 'HWID-1', limiteDeSessoes: 1, modulos: ['NFE'],
    ...mudancas, // o que o teste passou vence o padrão de cima
  }
}

export class LeituraEmMemoria implements LeituraDaLicenca {
  consultas = 0 // quantas vezes os direitos foram lidos: é como o teste vê se o cache funcionou
  // "public" no construtor já cria os campos: o teste pode trocar a lista no meio do caminho.
  constructor(public licencas: DireitosDaLicenca[] = [], public revogadas: { licencaId: string; hwid: string }[] = []) {}

  async hwidRevogado(licencaId: string, hwid: string) {
    return this.revogadas.some(r => r.licencaId === licencaId && r.hwid === hwid) // "some" = existe algum assim?
  }
  async obterDireitos(licencaId: string) {
    this.consultas++ // conta a leitura
    return this.licencas.find(l => l.licencaId === licencaId) ?? null // não achou = null, como no banco
  }
  // Os métodos abaixo existem só para cumprir a interface: a autorização não os usa.
  async statusDe() { return new Map() }
  async todosOsIds() { return this.licencas.map(l => l.licencaId) }
  async listarResumos() { return [] }
}

// Um relógio parado: a hora só muda quando o teste manda.
export class RelogioDeTeste implements Relogio {
  constructor(private hora: Date) {}
  agora() { return this.hora }
  async esperar() {} // ninguém espera de verdade no teste
  avancar(segundos: number) { this.hora = new Date(this.hora.getTime() + segundos * 1000) } // segundos → milissegundos
}
