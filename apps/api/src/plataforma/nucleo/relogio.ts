// ============================================================================
// Porta comum: o relógio (acordo D-08; ADR-007 da arquitetura).
//
// Os casos de uso pedem a hora por aqui em vez de chamar new Date(). Nos testes
// entra um relógio parado numa data escolhida: ciclos, prazos e avisos ficam
// previsíveis.
//
// Esta pasta (plataforma/nucleo/) só guarda interfaces e funções puras: nada de
// Nest, banco, pacotes ou outro arquivo de fora dela (regra "nucleo-puro" do
// dependency-cruiser). Por isso a camada "aplicacao" dos módulos pode importá-la.
//
// Cobre o que backup e fiscal usam hoje (modulos/*/aplicacao/portas/relogio.ts):
// "agora" (os dois) e "esperar" (só o fiscal).
// ============================================================================

// "export interface" descreve o formato de um objeto, sem dizer como ele funciona por dentro.
export interface Relogio {
  // Devolve a data e a hora de agora (no relógio de verdade, a hora do servidor).
  agora(): Date
  // Espera "ms" milissegundos e só então termina a Promise (ex.: a pausa entre consultas
  // da reconciliação do fiscal). Nos testes, o relógio parado só anota a espera, sem esperar de verdade.
  esperar(ms: number): Promise<void>
}
