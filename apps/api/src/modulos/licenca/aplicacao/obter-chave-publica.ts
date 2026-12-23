// ============================================================================
// Caso de uso: a chave PÚBLICA que confere o token (licença SPEC-06 §3).
// O ERP a guarda e, com ela, confere o token mesmo sem internet. É pública: não revela nada.
// ============================================================================
import type { AssinadorDeToken } from './portas/assinador-de-token'

export class ObterChavePublica {
  constructor(private readonly assinador: AssinadorDeToken) {}

  executar(): { chavePublicaPem: string } {
    return { chavePublicaPem: this.assinador.chavePublicaPem() } // em texto PEM (o formato "-----BEGIN PUBLIC KEY-----")
  }
}
