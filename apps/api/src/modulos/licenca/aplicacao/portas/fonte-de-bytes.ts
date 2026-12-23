// ============================================================================
// Porta: sorteio de bytes (licença SPEC-06 §2), para criar chaves de ativação novas (dominio/chave-de-ativacao.ts).
// O domínio não sorteia nada sozinho; assim, no teste, o "sorteio" é um valor conhecido.
// Ninguém a usa ainda no sistema novo: quem cria licença hoje é o legado (SPEC-11); aqui, a partir da SPEC-13.
// ============================================================================
export interface FonteDeBytes {
  // Sorteia esta quantidade de bytes, de um jeito que ninguém consiga prever.
  sortear(quantos: number): Uint8Array
}
