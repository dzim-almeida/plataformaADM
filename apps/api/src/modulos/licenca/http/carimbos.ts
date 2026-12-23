// ============================================================================
// Os carimbos que uma rota do ERP usa para falar com o guard da licença (licença SPEC-03 §6.2).
//
// Um "carimbo" é um decorator que só grava uma anotação na rota (ou na classe inteira). Quem lê
// é o AutorizacaoDoErpGuard. Rota @RotaDoErp() SEM nenhum carimbo daqui recebe a conferência
// padrão: máquina não revogada, licença existe, ATIVA e no prazo.
// ============================================================================
import { SetMetadata } from '@nestjs/common' // a função do Nest que grava a anotação

// Os nomes com que cada anotação é gravada (o guard procura por estes mesmos nomes).
export const EXIGE_MODULO = 'licenca:exigeModulo'
export const PERMITE_CARENCIA = 'licenca:permiteCarencia'
export const SEM_CONFERIR_SITUACAO = 'licenca:semConferirSituacao'
export const SEM_VERIFICACAO = 'licenca:semVerificacao'

// "Só passa quem tem este módulo contratado". Ex.: @ExigeModulo('NFE').
// Só 'NFE' é aceito: o código e a mensagem da recusa são os do fiscal (D3). Um módulo novo pede antes o código dele.
export const ExigeModulo = (modulo: 'NFE') => SetMetadata(EXIGE_MODULO, modulo)

// "Licença vencida ainda passa enquanto a carência valer" (o cartão falhou, mas a loja ganhou uns dias).
export const PermiteCarencia = () => SetMetadata(PERMITE_CARENCIA, true)

// "Confira só a máquina e se a licença existe": pula status, vencimento e módulo (P-09).
// O motivo é obrigatório e fica escrito ao lado da rota: toda exceção precisa se explicar.
export const SemConferirSituacao = (motivo: string) => SetMetadata(SEM_CONFERIR_SITUACAO, motivo)

// "Não confira NADA da licença" (só para desconectar, D8): nem a máquina revogada é recusada.
export const SemVerificacaoDeLicenca = (motivo: string) => SetMetadata(SEM_VERIFICACAO, motivo)
