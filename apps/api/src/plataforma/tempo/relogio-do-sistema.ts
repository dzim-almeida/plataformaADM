// ============================================================================
// O relógio de verdade (porta Relogio de plataforma/nucleo/relogio.ts).
//
// É a implementação ÚNICA para todos os módulos (antes havia uma cópia em
// backup/infra e outra em fiscal/infra). É o único lugar que lê a hora do
// sistema; nos testes entra um relógio parado no lugar dele.
// ============================================================================
import type { Relogio } from '../nucleo/relogio' // só o tipo: este arquivo não depende de nada em tempo de execução

// "implements Relogio" faz o compilador conferir que a classe tem tudo o que a interface pede.
export class RelogioDoSistema implements Relogio {
  // Devolve a data e a hora atuais do servidor.
  agora(): Date {
    return new Date() // "new Date()" sem parâmetro = agora
  }

  // Espera "ms" milissegundos antes de terminar.
  esperar(ms: number): Promise<void> {
    // "setTimeout" chama a função "pronto" depois de "ms" milissegundos; a Promise termina nessa hora.
    return new Promise(pronto => setTimeout(pronto, ms))
  }
}
