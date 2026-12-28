// Le fichier principal change de nom à chaque version du CRM.
export const fichierDe = (html) => html.match(/\/assets\/index-[\w-]+\.js/)?.[0] || ''

// Vérifie au retour sur la page et toutes les 10 minutes.
export function surNouvelleVersion(prevenir) {
  const ici = fichierDe(document.documentElement.outerHTML)
  if (!ici) return undefined // développement
  const verifier = async () => {
    if (document.hidden) return
    try {
      const enLigne = fichierDe(await (await fetch('/', { cache: 'no-store' })).text())
      if (enLigne && enLigne !== ici) prevenir()
    } catch {
      // hors ligne : on réessaiera
    }
  }
  verifier()
  const id = setInterval(verifier, 10 * 60000)
  document.addEventListener('visibilitychange', verifier)
  return () => {
    clearInterval(id)
    document.removeEventListener('visibilitychange', verifier)
  }
}
