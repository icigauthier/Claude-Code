// Identité affichée dans les messages préparés et l'infolettre (page Réglages).
// Ce fichier est le SEUL endroit avec des valeurs de départ ; elles servent
// jusqu'au premier enregistrement de la page Réglages.
export const REGLAGES_DEPART = {
  nom: 'Antoine Gauthier',
  titre: 'Agent hypothécaire niveau 1',
  titreAnglais: 'Mortgage Agent Level 1',
  firme: 'Shelto Inc.',
  permis: 'FSRA #13568',
}
export const REGLAGES_LIBELLES = {
  nom: 'Nom', titre: 'Titre', titreAnglais: 'Titre en anglais', firme: 'Firme', permis: 'Numéro de permis',
}
const FACULTATIFS = ['titreAnglais']

export const lireReglages = (data) => ({ ...REGLAGES_DEPART, ...data?.reglages })

// Liste fermée, une ligne par champ. Renvoie les réglages propres ou lève une erreur.
export function validerReglages(body) {
  const out = {}
  for (const [k, libelle] of Object.entries(REGLAGES_LIBELLES)) {
    const v = typeof body?.[k] === 'string' ? body[k].replace(/\s+/g, ' ').trim() : ''
    if (!v && !FACULTATIFS.includes(k)) throw new Error(`${libelle} : ce champ est obligatoire.`)
    if (v.length > 120) throw new Error(`${libelle} : 120 caractères au maximum.`)
    out[k] = v
  }
  return out
}

export const titreEn = (r, langue) => (langue === 'en' && r.titreAnglais) || r.titre
export const signature = (r, langue = 'fr') =>
  `${r.nom}\n${titreEn(r, langue)}\n${r.firme}, ${r.permis}`
// Une seule ligne, pour le pied de l'infolettre.
export const identiteLigne = (r) => `${r.nom}, ${r.titre} (${r.firme}, ${r.permis})`
