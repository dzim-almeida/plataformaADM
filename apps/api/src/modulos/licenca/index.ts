// ============================================================================
// A porta da frente do módulo licenca (fase 5 em construção).
// Outros módulos só podem importar o que está listado aqui (o dependency-cruiser confere).
// A implementação SQL, as tabelas e qualquer detalhe interno NÃO saem daqui.
// ============================================================================

// O módulo Nest (para o app.module.ts e para quem precisar da leitura) e o token da porta de leitura.
export { LicencaModule, LEITURA_DA_LICENCA } from './licenca.module'
// O formato da leitura: o que outro módulo pode perguntar à licença (só o tipo, sem código).
export type { LeituraDaLicenca } from './aplicacao/portas/leitura-da-licenca'
// Os tipos da resposta de obterDireitos: quem importa a licença usa só estes nomes.
export type { DireitosDaLicenca, StatusDaLicenca } from './aplicacao/portas/leitura-da-licenca'
