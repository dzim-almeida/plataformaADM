// ============================================================================
// Serviços de mentira que o DispositivoService do legado pede no construtor
// (licença SPEC-04 §3; acordo F16).
//
// O serviço do legado também cuida de cadastro e cobrança, e por isso pede o
// e-mail (Resend) e o Stripe. Nenhuma das 10 rotas gravadas aqui usa os dois:
// objetos vazios bastam. Se um dia uma rota passar a usar, a chamada quebra
// ("não é uma função"), o legado responde 500 e o cenário acusa a mudança.
// Nada aqui consegue mandar e-mail nem cobrar alguém.
// ============================================================================
export const emailFalso = {} //  no lugar do EmailService
export const stripeFalso = {} // no lugar do StripeService

// O ErpLicencaController também pede o ErpAuthService (login), que é da identidade (D-18): fora daqui.
export const loginFalso = {}
