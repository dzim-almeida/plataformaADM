// Apoio dos testes de configuração: um ambiente da PLATAFORMA completo e válido.
// Os testes da plataforma e os dos módulos (backup, fiscal) partem dele, porque a leitura
// confere sempre as variáveis da plataforma junto com as do módulo (decisão E-2).
import { generateKeyPairSync } from 'node:crypto' // gera chaves RSA na hora, só para o teste

// Gera um par de chaves RSA só para o teste e guarda a pública em base64,
// do mesmo jeito que a variável LICENCA_PUBLIC_KEY vem na VPS.
const { publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048, //                                       tamanho da chave (o mesmo da produção)
  publicKeyEncoding: { type: 'spki', format: 'pem' }, //        a pública em texto PEM
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, //      a privada em texto PEM (não é usada aqui)
})
const chavePublicaBase64 = Buffer.from(publicKey).toString('base64') // PEM → base64, como na VPS

// Um ambiente completo e válido. Cada teste copia e muda só o que interessa.
export function ambienteValido(): NodeJS.ProcessEnv {
  return {
    DATABASE_URL: 'postgresql://teste@localhost:5432/teste', //   endereço de banco de mentira (nada conecta)
    JWT_SECRET: 'segredo-de-teste-com-mais-de-16', //              16 caracteres ou mais, como a regra pede
    LICENCA_PUBLIC_KEY: chavePublicaBase64, //                     a chave pública gerada acima
  }
}
