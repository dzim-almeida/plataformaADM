// ============================================================================
// Erros do fiscal: interface do ERP (FIS-09 §4.3) e ponte das rotas antigas (FIS-13).
// ============================================================================

// ErroDeNegocio: o erro com código que a plataforma transforma em resposta HTTP.
import { ErroDeNegocio } from '../../../../plataforma/erros/erro-de-negocio'

// ── Interface do ERP: licença e emitente (fiscal FIS-09 §4.3) ───────────────────────

// 401: a máquina do token foi revogada (servidor antigo depois de uma troca). Mesmo código e
// mesmo texto do backup: o ERP trata os dois do mesmo jeito (a regra é copiada, ver D-6).
export function maquinaRevogadaNoToken(): ErroDeNegocio {
  return new ErroDeNegocio('LICENCA_HWID_REVOGADO', 'Esta máquina não é mais o servidor desta licença.', 'NAO_AUTENTICADO')
}

// 404: o token trouxe uma licença que não existe na base.
export function licencaFiscalNaoEncontrada(): ErroDeNegocio {
  return new ErroDeNegocio('FISCAL_LICENCA_NAO_ENCONTRADA', 'Licença não encontrada.', 'NAO_ENCONTRADO')
}

// 409: o cliente da licença ainda não tem ficha fiscal (CNPJ): sem ela não há emitente. É o mesmo código e o
// mesmo texto que o exigirDireitoFiscal usa nas rotas antigas.
export function empresaFiscalNaoConfigurada(): ErroDeNegocio {
  return new ErroDeNegocio('EMPRESA_FISCAL_NAO_CONFIGURADA', 'A empresa fiscal desta licença ainda não foi configurada.', 'CONFLITO')
}

// 403: o corpo falou de outro CNPJ que não o da licença. A mensagem NÃO repete o CNPJ da ficha:
// quem errou (ou tentou) não descobre o CNPJ de uma empresa por aqui.
export function cnpjDiferenteDaLicenca(): ErroDeNegocio {
  return new ErroDeNegocio('CNPJ_DIFERENTE_DA_LICENCA', 'O CNPJ informado não é o da empresa cadastrada nesta licença.', 'PROIBIDO')
}

// 409: o corpo pediu um ambiente que não é o da ficha da empresa (ex.: produção numa ficha de homologação).
export function ambienteDiferenteDaFicha(): ErroDeNegocio {
  return new ErroDeNegocio('AMBIENTE_DIFERENTE_DA_FICHA', 'O ambiente informado não é o ambiente cadastrado para a empresa desta licença.', 'CONFLITO')
}

// ── Ponte das rotas antigas do ERP (fiscal FIS-13) ────────────────────────────────

// 409: a chave de idempotência do ERP já foi usada para OUTRA operação (ou outra ref). Repetir a chave
// devolveria o resultado da operação errada. O texto é o do legado (o ERP o mostra).
export function chaveDeIdempotenciaJaUsada(): ErroDeNegocio {
  return new ErroDeNegocio('CHAVE_DE_IDEMPOTENCIA_JA_USADA',
    'Esta chave de idempotência já foi usada para outra operação. Gere uma chave nova — repetir a anterior devolveria o resultado da operação errada.', 'CONFLITO')
}

// 409: a mesma venda (mesmo conteúdo) já virou nota há pouco, com outra ref. "refAnterior" vai em detalhes.
export function notaDuplicadaSuspeita(refAnterior: string, minutos: number): ErroDeNegocio {
  return new ErroDeNegocio('NOTA_DUPLICADA_SUSPEITA',
    `Esta nota é igual à ref "${refAnterior}", autorizada há ${minutos} min. Nada foi emitido. Se for mesmo uma venda nova, confirme e envie de novo.`,
    'CONFLITO', { refAnterior })
}

// 409: o CNPJ já está ligado a OUTRO cliente (ativação).
export function cnpjDeOutroCliente(): ErroDeNegocio {
  return new ErroDeNegocio('CNPJ_DE_OUTRO_CLIENTE', 'Este CNPJ já está configurado para outro cliente. Fale com o suporte StartBig.', 'CONFLITO')
}

// 422: a ficha da licença é de um CNPJ e o ERP mandou outro (ativação).
export function cnpjDivergenteNaAtivacao(): ErroDeNegocio {
  return new ErroDeNegocio('CNPJ_DIVERGENTE',
    'O CNPJ em Dados da Empresa é diferente do cadastrado para esta licença. Fale com o suporte StartBig.', 'ENTRADA_INVALIDA')
}

// 422: a emissora (NotaBig) recusou o certificado enviado na ativação. A mensagem é o texto dela.
export function emissoraRecusou(motivo: string): ErroDeNegocio {
  return new ErroDeNegocio('EMISSORA_RECUSOU', `A emissora recusou o cadastro${motivo ? `: ${motivo}` : '.'}`, 'ENTRADA_INVALIDA')
}
