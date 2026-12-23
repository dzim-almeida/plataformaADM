// ============================================================================
// Quais módulos a licença pode usar agora (licença SPEC-01 §6.2; acordo D-07).
//
// É a MESMA regra do token do legado: módulos-base + os do plano + os extras que ainda valem.
// Cópia fiel de "modulosDaLicenca" e de "modulosBase" (packages/database/src/repositories/).
//
// Função PURA: não lê banco nem relógio. Recebe tudo por parâmetro e devolve a lista;
// por isso dá para testar sem PostgreSQL.
// ============================================================================

// As três origens dos módulos, já lidas do banco. A função não sabe de onde vieram.
export type OrigensDosModulos = {
  base: string[] //                                                         identificadores dos módulos-base (de toda licença)
  doPlano: { identificador: string; ativo: boolean }[] //                   os que vêm com o plano contratado
  extras: { identificador: string; ativo: boolean; venceEm: Date | null }[] // contratados à parte (venceEm null = sem prazo)
}

// Junta as três origens, tira os repetidos e ordena. "agora" vem de fora: o domínio não lê o relógio sozinho.
export function modulosVigentes(origens: OrigensDosModulos, agora: Date): string[] {
  // Do plano: "filter" deixa passar só os ativos no catálogo; "map" fica só com o identificador (o texto).
  const doPlano = origens.doPlano.filter(m => m.ativo).map(m => m.identificador)
  // Extras: ativos E ainda não vencidos. É "maior que" (>): no instante exato do vencimento já não vale, como no legado.
  const extras = origens.extras.filter(e => e.ativo && (e.venceEm === null || e.venceEm > agora)).map(e => e.identificador)
  // A base entra inteira, sem olhar "ativo" (o legado também não olha: desativar um módulo-base por engano
  // não pode tirar o acesso de todas as lojas de uma vez).
  // "new Set" guarda cada texto uma vez só; "Array.from" volta a ser lista; "sort" põe em ordem alfabética.
  return Array.from(new Set([...origens.base, ...doPlano, ...extras])).sort()
}
