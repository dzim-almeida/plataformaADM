// ============================================================================
// Os cenários de contrato das 10 rotas antigas da licença (licença SPEC-04 §6.2).
//
// Cada cenário: semeia o banco, monta a requisição, diz o nome do arquivo da
// gravação e, quando a rota grava algo, confere a linha no banco depois (§7.1).
// O mesmo conjunto confere o LEGADO (SPEC-04) e o adaptador do legado-erp
// (SPEC-08): por isso fica num arquivo só.
//
// "Esperado" aqui é o que o legado responde HOJE, inclusive o que é estranho:
// quem decide é a gravação.
// ============================================================================
import { expect } from 'vitest'
import jwt from 'jsonwebtoken' // só para LER o token da resposta (a assinatura quem confere é o coringa <jwt-licenca>)
import { chavesDeTeste } from '../../../../../../testes/contrato/chaves-de-teste'
import type { ValoresDoMomento } from '../../../../../../testes/contrato/coringas'
import type { BancoDeTeste, CenarioDeContrato, RespostaHttp } from '../../../../../../testes/contrato/formato'
import {
  MAQUINA, OUTRA, acabouDeBater, chaveDaLicenca, emDias, idDaLicenca, lerLicenca, maquinasConectadas, minutosAtras,
  revogarMaquina, semearLicenca, semearSessao, type DadosDaLicenca,
} from './banco-do-contrato'

// A chave pública é sorteada a cada rodada: na gravação vai este coringa, e na conferência vale a chave exata.
export const CORINGA_DA_CHAVE_PUBLICA = '<chave-publica>'
export const MOMENTO: ValoresDoMomento = { [CORINGA_DA_CHAVE_PUBLICA]: chavesDeTeste.publicKey }

// Um cenário escrito de forma curta.
interface Definicao {
  // O número do cenário: dá os ids fixos e a chave de ativação da licença dele.
  numero: number
  id: string //        o ID da tabela da spec (C1, V2, H3...)
  nome: string //      o fim do nome do arquivo
  descricao: string
  rota: 'conectar' | 'validar' | 'heartbeat' | 'desconectar' | 'chave-publica'
  // Como é a licença. null = não cria licença nenhuma (chave inexistente).
  licenca?: DadosDaLicenca | null
  // O que mais semear depois da licença (sessões, máquina revogada).
  preparar?: (banco: BancoDeTeste) => Promise<void>
  // Token do ERP. Ausente = pedido sem token, como as versões instaladas do app.
  token?: { licencaId?: string; hwid?: string | null; defeito?: 'vencido' | 'outra-chave' }
  corpo?: Record<string, unknown>
  // O que conferir no banco (e no token) depois da resposta.
  conferir?: (banco: BancoDeTeste, resposta: RespostaHttp) => Promise<void>
  // true = grava também a gêmea /licenca/* (mesmo serviço; prova o caminho e a segurança).
  gemea?: boolean
}

// Quantos segundos o token da resposta vale (exp - iat).
function validadeDoToken(resposta: RespostaHttp): number {
  const { token } = resposta.corpo as { token: string }
  const claims = jwt.decode(token) as { iat: number; exp: number }
  return claims.exp - claims.iat
}
// Confere a validade com 5 segundos de tolerância (§7.2): o teste demora um pouco entre semear e chamar.
function esperarValidade(resposta: RespostaHttp, segundos: number) {
  expect(Math.abs(validadeDoToken(resposta) - segundos)).toBeLessThanOrEqual(5)
}
const DIA_EM_SEGUNDOS = 86_400

// ── POST conectar ────────────────────────────────────────────────────────────
// O corpo mais comum: a chave da licença do cenário e a máquina que chama.
const comChave = (numero: number, hwid: string | undefined = MAQUINA) => ({ chave: chaveDaLicenca(numero), hwid })

const conectar: Definicao[] = [
  {
    numero: 1, id: 'C1', nome: 'conexao-nova', rota: 'conectar', gemea: true,
    descricao: 'licença ativa, 2 vagas, máquina nova: conecta e recebe o token',
    // Módulos de todo tipo: base, plano, plano desativado, extra e extra vencido (não pode aparecer).
    licenca: { limite: 1, extras: 1, modulosDoPlano: [2, 4], modulosExtras: [{ numero: 3, venceEm: emDias(-1) }] },
    corpo: { ...comChave(1), nomeComputador: 'PC do Balcão' },
    conferir: async (banco, resposta) => {
      esperarValidade(resposta, 7 * DIA_EM_SEGUNDOS) // vence em 30 dias: vale o máximo, 7 dias
      expect(await maquinasConectadas(banco, 1)).toEqual([MAQUINA])
      expect(await lerLicenca(banco, 1)).toMatchObject({ status: 'ATIVA', totalUsuarios: 1, bateu: true })
    },
  },
  {
    numero: 2, id: 'C2', nome: 'reconexao', rota: 'conectar', descricao: 'a mesma máquina já estava conectada: reconexão', licenca: {}, corpo: comChave(2),
    preparar: banco => semearSessao(banco, 2, MAQUINA, minutosAtras(5)),
    conferir: async banco => {
      expect(await maquinasConectadas(banco, 2)).toEqual([MAQUINA]) // não duplicou
      expect(await acabouDeBater(banco, 2, MAQUINA)).toBe(true)
    },
  },
  {
    numero: 3, id: 'C3', nome: 'sem-hwid', rota: 'conectar', descricao: 'sem hwid: devolve o token e não ocupa vaga (S1, registrado)', licenca: {},
    corpo: { chave: chaveDaLicenca(3) },
    conferir: async banco => {
      expect(await maquinasConectadas(banco, 3)).toEqual([]) // nenhuma sessão gravada
      expect((await lerLicenca(banco, 3)).bateu).toBe(true)
    },
  },
  {
    numero: 4, id: 'C4', nome: 'limite-atingido', rota: 'conectar', gemea: true, descricao: 'uma vaga só, ocupada por outra máquina viva', licenca: { limite: 1 }, corpo: comChave(4),
    preparar: banco => semearSessao(banco, 4, OUTRA),
    conferir: async banco => { expect(await maquinasConectadas(banco, 4)).toEqual([OUTRA]) },
  },
  {
    numero: 5, id: 'C5', nome: 'vaga-de-sessao-morta', rota: 'conectar', descricao: 'uma vaga só, ocupada por máquina sem sinal há 11 minutos: a vaga conta como livre', licenca: { limite: 1 }, corpo: comChave(5),
    preparar: banco => semearSessao(banco, 5, OUTRA, minutosAtras(11)),
    conferir: async banco => { expect((await lerLicenca(banco, 5)).totalUsuarios).toBe(1) }, // só a viva conta
  },
  {
    numero: 6, id: 'C6', nome: 'vencida-em-carencia', rota: 'conectar', descricao: 'vencida, com carência até amanhã: conecta', corpo: comChave(6),
    licenca: { status: 'VENCIDA', venceEm: emDias(-3), carenciaAte: emDias(1) },
    conferir: async (_banco, resposta) => { esperarValidade(resposta, DIA_EM_SEGUNDOS) }, // o token vale só até o fim da carência
  },
  { numero: 7, id: 'C7', nome: 'vencida', rota: 'conectar', descricao: 'vencida e sem carência: 402', licenca: { status: 'VENCIDA', venceEm: emDias(-3) }, corpo: comChave(7) },
  {
    numero: 8, id: 'C8', nome: 'ativa-com-data-passada', rota: 'conectar', descricao: 'ainda ATIVA, mas venceu ontem: 402 e a licença é marcada VENCIDA', licenca: { venceEm: emDias(-1) }, corpo: comChave(8),
    conferir: async banco => { expect((await lerLicenca(banco, 8)).status).toBe('VENCIDA') },
  },
  { numero: 9, id: 'C9', nome: 'suspensa', rota: 'conectar', descricao: 'licença suspensa', licenca: { status: 'SUSPENSA' }, corpo: comChave(9) },
  {
    numero: 10, id: 'C10', nome: 'maquina-revogada', rota: 'conectar', gemea: true, descricao: 'a máquina é o servidor antigo de uma licença transferida', licenca: {}, corpo: comChave(10),
    preparar: banco => revogarMaquina(banco, 10, MAQUINA),
    conferir: async banco => { expect(await maquinasConectadas(banco, 10)).toEqual([]) },
  },
  { numero: 11, id: 'C11', nome: 'chave-inexistente', rota: 'conectar', descricao: 'chave que não existe', licenca: null, corpo: comChave(11) },
  { numero: 12, id: 'C12', nome: 'corpo-sem-chave', rota: 'conectar', descricao: 'corpo sem a chave: lista de problemas do Zod', licenca: null, corpo: { hwid: MAQUINA } },
  {
    numero: 13, id: 'C13', nome: 'hwid-vazio', rota: 'conectar', descricao: 'hwid como texto vazio: vale como sem hwid, mas o token leva o texto vazio', licenca: {}, corpo: comChave(13, ''),
    conferir: async banco => { expect(await maquinasConectadas(banco, 13)).toEqual([]) },
  },
]

// ── POST validar ─────────────────────────────────────────────────────────────
// As três situações que o validar recusa na hora (V3): uma gravação para cada.
const recusadas = ([[23, 'BLOQUEADA'], [24, 'SUSPENSA'], [25, 'REVOGADA']] as const).map(([numero, status]): Definicao => ({
  numero, id: 'V3', nome: status.toLowerCase(), rota: 'validar', descricao: `licença ${status}: valida = false, com o motivo`, licenca: { status }, corpo: comChave(numero),
  gemea: status === 'BLOQUEADA', // uma gêmea basta
}))

const validar: Definicao[] = [
  {
    numero: 21, id: 'V1', nome: 'ativa', rota: 'validar', gemea: true, descricao: 'licença ativa: valida = true e um token novo', licenca: { modulosDoPlano: [2] }, corpo: comChave(21),
    conferir: async (banco, resposta) => {
      esperarValidade(resposta, 7 * DIA_EM_SEGUNDOS)
      expect((await lerLicenca(banco, 21)).sincronizou).toBe(true)
      expect(await maquinasConectadas(banco, 21)).toEqual([]) // validar não ocupa vaga
    },
  },
  {
    numero: 22, id: 'V2', nome: 'aguardando', rota: 'validar', descricao: 'primeira ativação: AGUARDANDO vira ATIVA', licenca: { status: 'AGUARDANDO', isTrial: true }, corpo: comChave(22),
    conferir: async banco => { expect(await lerLicenca(banco, 22)).toMatchObject({ status: 'ATIVA', ativou: true }) },
  },
  ...recusadas,
  {
    numero: 26, id: 'V4', nome: 'vencida', rota: 'validar', descricao: 'venceu e não tem carência: valida = false, e a licença é marcada VENCIDA', licenca: { venceEm: emDias(-2), isTrial: true }, corpo: comChave(26),
    conferir: async banco => { expect((await lerLicenca(banco, 26)).status).toBe('VENCIDA') },
  },
  {
    numero: 27, id: 'V5', nome: 'vencida-em-carencia', rota: 'validar', descricao: 'vencida com carência até amanhã: valida = true', corpo: comChave(27),
    licenca: { status: 'VENCIDA', venceEm: emDias(-3), carenciaAte: emDias(1) },
    conferir: async (_banco, resposta) => { esperarValidade(resposta, DIA_EM_SEGUNDOS) },
  },
  {
    numero: 28, id: 'V6', nome: 'maquina-revogada', rota: 'validar', descricao: 'servidor antigo de uma licença transferida', licenca: {}, corpo: comChave(28),
    preparar: banco => revogarMaquina(banco, 28, MAQUINA),
  },
  { numero: 29, id: 'V7', nome: 'chave-inexistente', rota: 'validar', descricao: 'chave que não existe: valida = false', licenca: null, corpo: comChave(29) },
  {
    numero: 30, id: 'V8', nome: 'ativa-vencida-em-carencia', rota: 'validar', corpo: comChave(30),
    descricao: 'ainda ATIVA, venceu e está em carência: responde o status ANTIGO (ATIVA) e grava VENCIDA',
    licenca: { venceEm: emDias(-1), carenciaAte: emDias(2) },
    conferir: async banco => { expect((await lerLicenca(banco, 30)).status).toBe('VENCIDA') },
  },
]

// ── POST heartbeat ───────────────────────────────────────────────────────────
const batida = (numero: number, hwid = MAQUINA) => ({ licencaId: idDaLicenca(numero), hwid })

const heartbeat: Definicao[] = [
  {
    numero: 41, id: 'H1', nome: 'com-token-renova', rota: 'heartbeat', gemea: true, descricao: 'com token e com sessão: renova', licenca: {}, token: {}, corpo: { ...batida(41), totalUsuarios: 3 },
    preparar: banco => semearSessao(banco, 41, MAQUINA, minutosAtras(5)),
    conferir: async banco => {
      expect(await acabouDeBater(banco, 41, MAQUINA)).toBe(true)
      expect(await lerLicenca(banco, 41)).toMatchObject({ bateu: true, totalUsuarios: 0 }) // o total que o ERP manda é ignorado
    },
  },
  {
    numero: 42, id: 'H2', nome: 'com-token-cria', rota: 'heartbeat', descricao: 'com token, sem sessão, e cabe: a sessão é criada', licenca: {}, token: {}, corpo: batida(42),
    conferir: async banco => { expect(await maquinasConectadas(banco, 42)).toEqual([MAQUINA]) },
  },
  {
    numero: 43, id: 'H3', nome: 'com-token-sem-vaga', rota: 'heartbeat', descricao: 'com token, sem sessão, e não cabe', licenca: { limite: 1 }, token: {}, corpo: batida(43),
    preparar: banco => semearSessao(banco, 43, OUTRA),
    conferir: async banco => { expect(await maquinasConectadas(banco, 43)).toEqual([OUTRA]) },
  },
  {
    numero: 44, id: 'H4', nome: 'sem-token-renova', rota: 'heartbeat', descricao: 'sem token (app antigo) e com sessão: renova', licenca: {}, corpo: batida(44),
    preparar: banco => semearSessao(banco, 44, MAQUINA, minutosAtras(5)),
    conferir: async banco => { expect(await acabouDeBater(banco, 44, MAQUINA)).toBe(true) },
  },
  {
    numero: 45, id: 'H5', nome: 'sem-token-sem-sessao', rota: 'heartbeat', gemea: true, descricao: 'sem token e sem sessão: não cria', licenca: {}, corpo: batida(45),
    conferir: async banco => { expect(await maquinasConectadas(banco, 45)).toEqual([]) },
  },
  { numero: 46, id: 'H6', nome: 'token-de-outra-licenca', rota: 'heartbeat', descricao: 'o token é de outra licença', licenca: {}, token: { licencaId: idDaLicenca(999) }, corpo: batida(46) },
  {
    numero: 47, id: 'H7', nome: 'token-de-maquina-revogada', rota: 'heartbeat', descricao: 'o token é de uma máquina revogada: 401 do guard', licenca: {}, token: {}, corpo: batida(47),
    preparar: banco => revogarMaquina(banco, 47, MAQUINA),
  },
  {
    numero: 48, id: 'H8', nome: 'sem-token-maquina-revogada', rota: 'heartbeat', descricao: 'sem token, com a máquina revogada no corpo', licenca: {}, corpo: batida(48),
    preparar: banco => revogarMaquina(banco, 48, MAQUINA),
  },
  { numero: 49, id: 'H9', nome: 'suspensa', rota: 'heartbeat', descricao: 'licença suspensa', licenca: { status: 'SUSPENSA' }, token: {}, corpo: batida(49) },
  { numero: 50, id: 'H10', nome: 'token-vencido', rota: 'heartbeat', descricao: 'o token venceu', licenca: {}, token: { defeito: 'vencido' }, corpo: batida(50) },
  { numero: 51, id: 'H10', nome: 'token-de-outra-chave', rota: 'heartbeat', descricao: 'o token foi assinado por outra chave', licenca: {}, token: { defeito: 'outra-chave' }, corpo: batida(51) },
  { numero: 52, id: 'H11', nome: 'corpo-invalido', rota: 'heartbeat', descricao: 'licencaId fora do formato', licenca: null, corpo: { licencaId: 'nao-e-uuid', hwid: MAQUINA } },
  { numero: 53, id: 'H12', nome: 'licenca-inexistente', rota: 'heartbeat', descricao: 'licença que não existe', licenca: null, corpo: batida(53) },
]

// ── POST desconectar e GET chave-publica ─────────────────────────────────────
const outras: Definicao[] = [
  {
    numero: 61, id: 'D1', nome: 'desconecta', rota: 'desconectar', gemea: true, descricao: 'a máquina estava conectada: a sessão some', licenca: {}, corpo: comChave(61),
    preparar: banco => semearSessao(banco, 61, MAQUINA),
    conferir: async banco => {
      expect(await maquinasConectadas(banco, 61)).toEqual([])
      expect((await lerLicenca(banco, 61)).totalUsuarios).toBe(0)
    },
  },
  { numero: 62, id: 'D2', nome: 'chave-inexistente', rota: 'desconectar', descricao: 'chave que não existe: responde OK assim mesmo', licenca: null, corpo: comChave(62) },
  {
    numero: 63, id: 'D3', nome: 'sem-hwid', rota: 'desconectar', descricao: 'sem hwid: não apaga nada', licenca: {}, corpo: { chave: chaveDaLicenca(63) },
    preparar: banco => semearSessao(banco, 63, MAQUINA),
    conferir: async banco => { expect(await maquinasConectadas(banco, 63)).toEqual([MAQUINA]) },
  },
  { numero: 71, id: 'K1', nome: 'chave', rota: 'chave-publica', gemea: true, descricao: 'a chave pública que confere o token', licenca: null },
]

// Todas as definições, na ordem das tabelas da spec.
const definicoes: Definicao[] = [...conectar, ...validar, ...heartbeat, ...outras]

// Transforma uma definição curta num cenário da ferramenta da plataforma, em um dos dois caminhos.
function montar(d: Definicao, prefixo: 'erp' | 'licenca'): CenarioDeContrato {
  const metodo = d.rota === 'chave-publica' ? 'GET' : 'POST' // só a chave pública é GET
  return {
    arquivo: `${metodo.toLowerCase()}-${prefixo}-${d.rota}.${d.id}-${d.nome}`,
    descricao: d.descricao,
    // Sem "token" na definição, o pedido vai sem o cabeçalho Authorization.
    ...(d.token ? { token: { tipo: 'erp' as const, licencaId: d.token.licencaId ?? idDaLicenca(d.numero), hwid: d.token.hwid ?? MAQUINA, defeito: d.token.defeito } } : {}),
    requisicao: { metodo, caminho: `/${prefixo}/${d.rota}`, ...(d.corpo ? { corpo: d.corpo } : {}) },
    preparar: async banco => {
      // Começa do zero: apagar o cliente leva junto licença, sessões e revogados (cascata do banco).
      await limpar(banco)
      if (d.licenca !== null) await semearLicenca(banco, d.numero, d.licenca)
      await d.preparar?.(banco)
    },
    ...(d.conferir ? { conferirDepois: d.conferir } : {}),
  }
}

// Apaga os dados do cenário anterior. Assim a gêmea pode usar os mesmos ids, e um cenário nunca vê o outro.
// O catálogo de módulos fica (o legado o guarda na memória). O banco é só deste arquivo de teste.
async function limpar(banco: BancoDeTeste) {
  await banco.consultar(`DELETE FROM public.clientes WHERE email LIKE '%@example.com'`)
  await banco.consultar(`DELETE FROM public.usuarios WHERE email LIKE '%@example.com'`)
  await banco.consultar(`DELETE FROM public.planos WHERE nome LIKE 'Plano Teste %'`)
}

// Todos os cenários: os de /erp/* e, no fim, as gêmeas em /licenca/*.
export function montarCenarios(): CenarioDeContrato[] {
  return [...definicoes.map(d => montar(d, 'erp')), ...definicoes.filter(d => d.gemea).map(d => montar(d, 'licenca'))]
}
