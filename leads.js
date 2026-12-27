// Lead du formulaire du site (bloc LEADv1) → champs d'une fiche client.
// Le contenu vient d'un courriel : rien n'est supposé, tout est vérifié.
import { PROVINCES, TYPES_EMPLOI } from './src/constants.js'
import { estDate, simplifier } from './src/parcours.js'

const texte = (v) =>
  typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, 500) : ''

const CODES_PROVINCES = {
  on: 'Ontario', qc: 'Québec', pq: 'Québec', ab: 'Alberta', bc: 'Colombie-Britannique', cb: 'Colombie-Britannique',
  pe: 'Île-du-Prince-Édouard', ipe: 'Île-du-Prince-Édouard', mb: 'Manitoba', nb: 'Nouveau-Brunswick',
  ns: 'Nouvelle-Écosse', ne: 'Nouvelle-Écosse', nu: 'Nunavut', sk: 'Saskatchewan', nl: 'Terre-Neuve-et-Labrador',
  tnl: 'Terre-Neuve-et-Labrador', nt: 'Territoires du Nord-Ouest', yt: 'Yukon',
}
// Une valeur non reconnue est gardée telle quelle.
export function lireProvince(v) {
  const t = simplifier(texte(v))
  return PROVINCES.find((p) => simplifier(p) === t) || CODES_PROVINCES[t] || texte(v)
}
export function lireTypeRevenu(v) {
  const t = simplifier(texte(v))
  const exact = TYPES_EMPLOI.find((x) => simplifier(x) === t)
  if (exact) return exact
  if (/autonome|self[- ]?employed/.test(t)) return 'Travailleur autonome'
  if (/^(retraitee?|retired)$/.test(t)) return 'Retraité'
  if (/^(employee?|employed|salaried)$/.test(t)) return 'Salarié'
  return texte(v)
}

// Seule une réponse claire compte. Case absente ou réponse floue = « pas demandé ».
export function lireConsentement(v) {
  if (v === true) return 'oui'
  if (v === false) return 'non'
  const t = simplifier(texte(v))
  if (/^(oui|yes|true|1|on)$/.test(t)) return 'oui'
  if (/^(non|no|false|0|off)$/.test(t)) return 'non'
  return ''
}

const jourLocal = (iso, fuseau) => {
  const d = new Date(iso)
  return isNaN(d) ? '' : new Intl.DateTimeFormat('en-CA', {
    timeZone: fuseau, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(d)
}

// recuLe : date de réception du courriel (ISO). Elle sert de date de
// consentement si le formulaire n'en donne pas une valide.
export function champsDuLead(L, recuLe, fuseau = 'America/Toronto') {
  const typeEmploi = lireTypeRevenu(L.typeRevenu)
  const consentementContact = lireConsentement(L.consentementContact)
  const recu = jourLocal(recuLe, fuseau) || jourLocal(Date.now(), fuseau)
  const brute = texte(L.consentementContactDate)
  const donnee = estDate(brute) ? brute : /^\d{4}-\d{2}-\d{2}T/.test(brute) ? jourLocal(brute, fuseau) : ''
  return {
    nom: texte(L.nom), courriel: texte(L.courriel), telephone: texte(L.telephone),
    projet: texte(L.projet), echeancier: texte(L.echeancier), ville: texte(L.ville),
    source: texte(L.source) || 'Formulaire du site',
    province: lireProvince(L.province),
    // Même case que la fiche : sert aussi à suggérer les bons documents.
    emprunteurs: typeEmploi ? [{ nom: '', typeEmploi, revenu: '' }] : [],
    meilleurMoment: texte(L.meilleurMoment),
    // Consentement à être contacté seulement. Celui des notes d'appel
    // (consentementNotes) se demande de vive voix, jamais par le formulaire.
    consentementContact,
    consentementContactDate: !consentementContact ? '' : donnee && donnee <= recu ? donnee : recu,
  }
}
