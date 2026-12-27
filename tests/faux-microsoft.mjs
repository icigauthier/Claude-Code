// Chargé avant server.js dans les tests (node --import). Remplace SEULEMENT la
// connexion Microsoft et l'adresse de Graph ; tout outlook.js est le vrai.
import { registerHooks } from 'node:module'

const FAUX_MSAL = `
export class CryptoProvider {}
export class PublicClientApplication {
  getTokenCache() { return { getAccountByHomeId: async () => ({ username: 'test@example.com' }) } }
  async acquireTokenSilent() { return { accessToken: 'faux' } }
}`
registerHooks({
  resolve: (nom, ctx, suite) =>
    nom === '@azure/msal-node'
      ? { url: 'data:text/javascript,' + encodeURIComponent(FAUX_MSAL), shortCircuit: true }
      : suite(nom, ctx),
})
const vrai = globalThis.fetch
globalThis.fetch = (url, opt) => vrai(String(url).replace(/^https:\/\/(graph\.microsoft|outlook\.live)\.com/, process.env.FAUX_GRAPH), opt)
