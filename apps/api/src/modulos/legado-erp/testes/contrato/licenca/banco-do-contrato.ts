// ============================================================================
// Semeadura dos cenários de contrato da licença (licença SPEC-04 §5): cria
// cliente, plano, módulos, licença, sessões e máquinas revogadas, só com dados
// FICTÍCIOS (@example.com, chaves "TESTE-...").
//
// Os ids são FIXOS (calculados pelo número do cenário), e não sorteados: eles
// aparecem na requisição gravada, e a gravação não pode mudar de uma rodada
// para outra. Dá para fixar porque o banco é só deste teste (criarBancoDoContrato).
// As datas são relativas a "agora": o legado lê o relógio de verdade.
// ============================================================================
import type { BancoDeTeste } from '../../../../../../testes/contrato/formato'
import { idFixo } from '../backup/semear' // o mesmo gerador de ids fixos dos cenários do backup

// ── Dados fictícios ──────────────────────────────────────────────────────────
export const MAQUINA = 'HWID-SERVIDOR-1' // a máquina que faz a chamada
export const OUTRA = 'HWID-CAIXA-2' //      outra máquina da mesma loja

// ── Tempo ────────────────────────────────────────────────────────────────────
const DIA_EM_MS = 86_400_000 // quantos milissegundos tem um dia
// "daqui a N dias" (N negativo = no passado). Contado de agora, então não depende da meia-noite.
export const emDias = (n: number) => new Date(Date.now() + n * DIA_EM_MS)
// "há N minutos".
export const minutosAtras = (n: number) => new Date(Date.now() - n * 60_000)

// ── Ids e chave do cenário ───────────────────────────────────────────────────
// Os grupos (1 = licença, 2 = cliente...) são os mesmos do backup; 8 = sessão e 9 = módulo.
export const idDaLicenca = (numero: number) => idFixo(1, numero)
// A chave que o ERP manda. É só um texto: o legado não confere o formato.
export const chaveDaLicenca = (numero: number) => `TESTE-CHAVE-${String(numero).padStart(4, '0')}`

// ── Catálogo de módulos ──────────────────────────────────────────────────────
// Criado UMA vez, antes de tudo: o legado guarda a lista dos módulos-base na memória por 60 segundos.
export async function semearCatalogo(banco: BancoDeTeste) {
  // [número do id, identificador, é módulo-base?, está ativo?]
  const modulos: [number, string, boolean, boolean][] = [
    [1, 'VENDAS', true, true], //        módulo-base: toda licença recebe
    [2, 'NFE', false, true], //          só quem tem no plano ou como extra
    [3, 'NFCE', false, true], //         idem
    [4, 'ANTIGO', false, false], //      desativado: não pode aparecer no token
  ]
  for (const [numero, identificador, base, ativo] of modulos)
    await banco.consultar('INSERT INTO public.modulos (id, identificador, nome, "incluidoPorPadrao", ativo) VALUES ($1, $2, $2, $3, $4)', [idFixo(9, numero), identificador, base, ativo])
}

// ── Licença ──────────────────────────────────────────────────────────────────
// O que cada cenário pode escolher. Tudo tem um padrão (licença ATIVA, no prazo, com 2 vagas).
export interface DadosDaLicenca {
  status?: string
  isTrial?: boolean
  venceEm?: Date | null //       null = sem vencimento
  carenciaAte?: Date | null
  limite?: number //             vagas do plano
  extras?: number //             vagas compradas além do plano
  modulosDoPlano?: number[] //   números do catálogo acima
  modulosExtras?: { numero: number; venceEm?: Date }[]
}

// Cria usuário, cliente, plano e licença do cenário "numero".
export async function semearLicenca(banco: BancoDeTeste, numero: number, dados: DadosDaLicenca = {}) {
  const [licencaId, clienteId, usuarioId, planoId] = [idDaLicenca(numero), idFixo(2, numero), idFixo(3, numero), idFixo(4, numero)]
  await banco.consultar('INSERT INTO public.usuarios (id, nome, email, senha) VALUES ($1, $2, $3, $4)', [usuarioId, 'Cliente Teste', `usuario${numero}@example.com`, 'hash-falso'])
  await banco.consultar('INSERT INTO public.clientes (id, email, "usuarioId", "dataAtualizacao") VALUES ($1, $2, $3, now())', [clienteId, `cliente${numero}@example.com`, usuarioId])
  await banco.consultar('INSERT INTO public.planos (id, nome, "precoMensal", "limiteUsuario") VALUES ($1, $2, 99.9, $3)', [planoId, `Plano Teste ${numero}`, dados.limite ?? 2])
  // As datas vão com AT TIME ZONE 'UTC', como o Prisma do legado grava (a coluna não guarda o fuso).
  await banco.consultar(
    `INSERT INTO public.licencas (id, "clienteId", "planoId", "chaveAtivacao", status, "isTrial", "dataVencimento", "carenciaAte", "usuariosExtras", "atualizadoEm")
     VALUES ($1, $2, $3, $4, $5::"StatusLicenca", $6, ($7::timestamptz AT TIME ZONE 'UTC'), ($8::timestamptz AT TIME ZONE 'UTC'), $9, now())`,
    [
      licencaId, clienteId, planoId, chaveDaLicenca(numero), dados.status ?? 'ATIVA', dados.isTrial ?? false,
      dados.venceEm === undefined ? emDias(30).toISOString() : dados.venceEm?.toISOString() ?? null, // padrão: vence em 30 dias
      dados.carenciaAte?.toISOString() ?? null, dados.extras ?? 0,
    ],
  )
  // Os módulos do plano e os contratados à parte.
  for (const modulo of dados.modulosDoPlano ?? [])
    await banco.consultar('INSERT INTO public.plano_modulos ("planoId", "moduloId") VALUES ($1, $2)', [planoId, idFixo(9, modulo)])
  for (const extra of dados.modulosExtras ?? [])
    await banco.consultar(
      `INSERT INTO public.licencas_modulos_extras ("licencaId", "moduloId", "dataVencimento") VALUES ($1, $2, ($3::timestamptz AT TIME ZONE 'UTC'))`,
      [licencaId, idFixo(9, extra.numero), extra.venceEm?.toISOString() ?? null],
    )
}

// ── Sessões e máquinas revogadas ─────────────────────────────────────────────
// Uma máquina já conectada, com o último sinal de vida na hora escolhida (padrão: há 1 minuto, viva).
export async function semearSessao(banco: BancoDeTeste, numero: number, hwid: string, ultimoHeartbeat = minutosAtras(1)) {
  await banco.consultar(
    `INSERT INTO public.licencas_sessoes (id, "licencaId", hwid, "ultimoHeartbeat") VALUES ($1, $2, $3, ($4::timestamptz AT TIME ZONE 'UTC'))`,
    [idFixo(8, numero), idDaLicenca(numero), hwid, ultimoHeartbeat.toISOString()],
  )
}

// Marca a máquina como servidor antigo de uma licença transferida (LIC-05 do legado).
export async function revogarMaquina(banco: BancoDeTeste, numero: number, hwid: string) {
  await banco.consultar('INSERT INTO public.licencas_hwids_revogados (id, "licencaId", hwid) VALUES ($1, $2, $3)', [idFixo(7, numero), idDaLicenca(numero), hwid])
}

// ── Leituras para conferir o que a rota gravou ───────────────────────────────
// A linha da licença, com o que as rotas do ERP mudam. As datas viram "tem ou não tem", que é o que importa.
export async function lerLicenca(banco: BancoDeTeste, numero: number) {
  const [linha] = await banco.consultar<{ status: string; totalUsuarios: number; ativou: boolean; bateu: boolean; sincronizou: boolean }>(
    `SELECT status::text AS status, "totalUsuarios", "dataAtivacao" IS NOT NULL AS ativou, "ultimoHeartbeat" IS NOT NULL AS bateu,
            "ultimaSincronizacao" IS NOT NULL AS sincronizou
       FROM public.licencas WHERE id = $1`,
    [idDaLicenca(numero)],
  )
  return linha!
}

// As máquinas conectadas da licença, em ordem alfabética.
export async function maquinasConectadas(banco: BancoDeTeste, numero: number): Promise<string[]> {
  const linhas = await banco.consultar<{ hwid: string }>('SELECT hwid FROM public.licencas_sessoes WHERE "licencaId" = $1 ORDER BY hwid', [idDaLicenca(numero)])
  return linhas.map(l => l.hwid)
}

// O último sinal de vida da máquina foi "agora" (nos últimos 30 segundos)? É assim que se vê a renovação.
export async function acabouDeBater(banco: BancoDeTeste, numero: number, hwid: string): Promise<boolean> {
  const [linha] = await banco.consultar<{ recente: boolean }>(
    `SELECT "ultimoHeartbeat" > (now() AT TIME ZONE 'UTC') - interval '30 seconds' AS recente FROM public.licencas_sessoes WHERE "licencaId" = $1 AND hwid = $2`,
    [idDaLicenca(numero), hwid],
  )
  return linha?.recente ?? false
}
