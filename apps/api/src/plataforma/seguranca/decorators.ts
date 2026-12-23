// ============================================================================
// Quem pode chamar cada rota (acordo da plataforma D-13).
//
// Toda rota usa UM destes decorators, no próprio método. Eles só gravam um
// "carimbo"; quem confere é o guard global (guarda-de-rotas.ts). Rota sem
// carimbo é negada, e o boot falha antes (conferir-rotas-no-boot.ts).
// Lição do achado B1: segurança declarada longe da rota é segurança que ninguém confere.
// ============================================================================
import { SetMetadata, applyDecorators, createParamDecorator, type ExecutionContext } from '@nestjs/common'
import { ApiResponse } from '@nestjs/swagger'
import type { Request } from 'express'

// ----------------------------------------------------------------------------
// Parte 1. Carimbos de quem pode chamar cada rota.
// ----------------------------------------------------------------------------
export const QUEM_PODE_CHAMAR = 'quemPodeChamar'
export type QuemPodeChamar = 'admin' | 'erp' | 'erp-sem-token' | 'erp-legado' | 'erp-legado-opcional' | 'publico'

// Painel: token HS256 do admin (o mesmo do cookie do painel) COM o papel ADMIN (DV-35).
// "applyDecorators" junta dois decorators num só: o carimbo que o guard lê e a documentação
// do 403 no OpenAPI (token válido, mas sem ser administrador; código SEM_PERMISSAO).
export const RotaDoAdmin = () => applyDecorators(
  SetMetadata(QUEM_PODE_CHAMAR, 'admin' satisfies QuemPodeChamar),
  ApiResponse({ status: 403, description: 'Token válido, mas quem chamou não é administrador (papel ADMIN). Código SEM_PERMISSAO.' }),
)

// ERP no /v2: token RS256 da licença + cabeçalho X-ERP-Versao obrigatório.
export const RotaDoErp = () => SetMetadata(QUEM_PODE_CHAMAR, 'erp' satisfies QuemPodeChamar)

// ERP no /v2 ANTES de ter um token (conectar, validar e chave pública): só o cabeçalho X-ERP-Versao é obrigatório.
// Quem confere a chave de ativação é o caso de uso da rota. Usar só nas rotas que CRIAM o token.
export const RotaDoErpSemToken = () => SetMetadata(QUEM_PODE_CHAMAR, 'erp-sem-token' satisfies QuemPodeChamar)

// ERP nas rotas antigas (legado-erp): token RS256; X-ERP-Versao opcional (o ERP antigo não manda).
export const RotaDoErpLegada = () => SetMetadata(QUEM_PODE_CHAMAR, 'erp-legado' satisfies QuemPodeChamar)

// Só o heartbeat ANTIGO: aceita com ou sem token, porque as versões instaladas do app não mandam (LIC-09 do legado).
// Com token, ele é conferido e preenche o req.erp; sem token, req.erp fica null e a rota trata com menos poder.
export const RotaDoErpLegadaTokenOpcional = () => SetMetadata(QUEM_PODE_CHAMAR, 'erp-legado-opcional' satisfies QuemPodeChamar)

// Sem token (ex.: /v2/saude).
export const RotaPublica = () => SetMetadata(QUEM_PODE_CHAMAR, 'publico' satisfies QuemPodeChamar)

// ----------------------------------------------------------------------------
// Parte 2. @LicencaDoErp(): a licença do token como parâmetro (antes em licenca-do-erp.decorator.ts).
// ----------------------------------------------------------------------------
// ============================================================================
// @LicencaDoErp(): entrega ao controller QUEM é a licença (e a máquina) da
// requisição do ERP (fiscal FIS-09 parte A, §6.A.1).
//
// Antes, cada controller "pescava" o req.erp à mão (o backup tinha uma função
// copiada só para isso). Agora o padrão é um só para toda rota /v2/erp/*:
//
//   status(@LicencaDoErp() licenca) { ... }   // licenca = { licencaId, hwid }
// ============================================================================
// O que o decorator entrega: o id da licença e o hwid (identificador da máquina) que o
// token diz ser. O hwid é null quando o token não traz esse campo.
export type LicencaDoToken = { licencaId: string; hwid: string | null }

// "createParamDecorator" cria um decorator que vai ANTES de um parâmetro do método.
// O Nest chama a função abaixo a cada requisição e entrega o resultado como o valor do parâmetro.
export const LicencaDoErp = createParamDecorator((_dados: unknown, contexto: ExecutionContext): LicencaDoToken => {
  // O "contexto" é a requisição em andamento; pegamos a do Express para ler o que o guard gravou.
  const req = contexto.switchToHttp().getRequest<Request>()
  // req.erp é preenchido pelo guard global da plataforma em toda rota @RotaDoErp().
  // Se não estiver aqui, a rota esqueceu o @RotaDoErp(): é erro de PROGRAMAÇÃO, não do ERP.
  // Falhar alto é melhor que seguir com uma licença vazia (o código antigo do backup usava '' no lugar).
  if (!req.erp) throw new Error('@LicencaDoErp() usado numa rota sem @RotaDoErp().')
  return { licencaId: req.erp.licencaId, hwid: req.erp.hwid }
})
