// Identité affichée dans les messages préparés et l'infolettre (page Réglages).
// Ce fichier est le SEUL endroit avec des valeurs de départ ; elles servent
// jusqu'au premier enregistrement de la page Réglages.
export const REGLAGES_DEPART = {
  aPermis: false, // tant que c'est faux : aucun titre, firme ni numéro nulle part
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
// Sans permis, seul le nom paraît : le reste peut attendre.
export const champObligatoire = (k, aPermis) => k === 'nom' || (aPermis && !FACULTATIFS.includes(k))

export const lireReglages = (data) => ({ ...REGLAGES_DEPART, ...data?.reglages })

// Liste fermée, une ligne par champ. Renvoie les réglages propres ou lève une erreur.
export function validerReglages(body) {
  const out = { aPermis: body?.aPermis === true }
  for (const [k, libelle] of Object.entries(REGLAGES_LIBELLES)) {
    const v = typeof body?.[k] === 'string' ? body[k].replace(/\s+/g, ' ').trim() : ''
    if (!v && champObligatoire(k, out.aPermis)) throw new Error(`${libelle} : ce champ est obligatoire.`)
    if (v.length > 120) throw new Error(`${libelle} : 120 caractères au maximum.`)
    out[k] = v
  }
  return out
}

export const titreEn = (r, langue) => (langue === 'en' && r.titreAnglais) || r.titre
export const signature = (r, langue = 'fr') =>
  r.aPermis ? `${r.nom}\n${titreEn(r, langue)}\n${r.firme}, ${r.permis}` : r.nom
export const MENTION_SANS_PERMIS =
  'Contenu informatif seulement. Je n’ai pas de permis en hypothèque et je n’offre pas de services hypothécaires'
// Une seule ligne, pour le pied de l'infolettre.
export const identiteLigne = (r) =>
  r.aPermis ? `${r.nom}, ${r.titre} (${r.firme}, ${r.permis})` : `${r.nom}. ${MENTION_SANS_PERMIS}`
