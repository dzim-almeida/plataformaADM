// ============================================================================
// A porta da frente do módulo licenca (fase 5 em construção).
// Outros módulos só podem importar o que está listado aqui (o dependency-cruiser confere).
// A implementação SQL, as tabelas e qualquer detalhe interno NÃO saem daqui.
// ============================================================================

// O módulo Nest (para o app.module.ts e para quem precisar da leitura) e o token da porta de leitura.
export { LicencaModule, LEITURA_DA_LICENCA, SERVIDOR_DA_LICENCA } from './licenca.module'
// As rotas do ERP (conectar, validar, heartbeat e encerrar) e as variáveis de ambiente delas, para o app.module.ts (SPEC-07).
export { LicencaDoErpModule } from './licenca-do-erp.module'
export { configuracaoDaLicenca } from './config'
// Os casos de uso do ERP e os formatos dos resultados: o legado-erp os traduz para o formato das rotas antigas (SPEC-08).
export { ConectarErp, type ResultadoDaConexao } from './aplicacao/conectar-erp'
export { ValidarLicenca, type ResultadoDaValidacao } from './aplicacao/validar-licenca'
export { RegistrarHeartbeat } from './aplicacao/registrar-heartbeat'
export { DesconectarErp } from './aplicacao/desconectar-erp'
export { ObterChavePublica } from './aplicacao/obter-chave-publica'
// "As rotas da licença estão ligadas?": as rotas antigas obedecem à mesma variável (LICENCA_ROTAS_ATIVAS).
export { RotasDaLicencaLigadas } from './http/rotas-ligadas.interceptor'
// O formato da leitura: o que outro módulo pode perguntar à licença (só o tipo, sem código).
export type { LeituraDaLicenca } from './aplicacao/portas/leitura-da-licenca'
// Os tipos das respostas da leitura: quem importa a licença usa só estes nomes.
export type { DireitosDaLicenca, ResumoDaLicenca, StatusDaLicenca } from './aplicacao/portas/leitura-da-licenca'
// O formato da escrita "esta máquina assume como servidor da loja" (só o tipo).
export type { ServidorDaLicenca } from './aplicacao/portas/servidor-da-licenca'
// Os carimbos que as rotas do ERP no /v2 usam para dizer ao guard global o que conferir (SPEC-03).
// O guard e o caso de uso NÃO saem daqui: ele já vale para o app inteiro, ninguém precisa pedi-lo.
export { ExigeModulo, PermiteCarencia, SemConferirSituacao, SemVerificacaoDeLicenca } from './http/carimbos'
// O erro "a licença do token não existe" (404), para quem lê a licença depois do guard responder igual a ele.
export { licencaNaoEncontrada } from './dominio/erros'
