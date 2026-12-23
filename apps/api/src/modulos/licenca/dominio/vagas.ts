// ============================================================================
// As vagas da licença: quantos computadores podem estar conectados ao mesmo tempo (licença SPEC-05 §6.3).
//
// O limite vem pronto em DireitosDaLicenca.limiteDeSessoes (plano + usuários extras). A trava que impede
// duas máquinas de pegarem a última vaga juntas é do banco (SPEC-07); aqui fica só a regra.
// ============================================================================
import { MINUTOS_SESSAO_VIVA } from './constantes'

// A partir de que horas um sinal de vida ainda conta como "conectado agora".
export function inicioDaJanela(agora: Date): Date {
  return new Date(agora.getTime() - MINUTOS_SESSAO_VIVA * 60_000) // minutos → milissegundos
}

// A máquina deu sinal de vida dentro da janela? ">=": exatamente no limite ainda conta, como no legado.
export function sessaoViva(ultimoHeartbeat: Date, agora: Date): boolean {
  return ultimoHeartbeat >= inicioDaJanela(agora)
}

// Esta máquina pode ficar com uma vaga? Quem já tem a sua sempre pode: reconectar não conta duas vezes.
export function cabe(vivas: number, jaTem: boolean, limite: number): boolean {
  return jaTem || vivas < limite
}
