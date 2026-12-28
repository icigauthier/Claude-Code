// Brouillon de la note au prêteur, écrit à partir de la fiche seulement.
// Rien n'est supposé (« à demander »), rien n'est envoyé. Les notes d'appel et
// les coordonnées n'y sont jamais copiées.
import { fmtDate, fmtMoney } from './format.js'
import { REGLES, calculer, lireFiche, nombre } from './ratios.js'

const VIDE = 'à demander'
const espaces = (s) => s.replace(/[\u00a0\u202f]/g, ' ')
const argent = (v) => (nombre(v) === null ? VIDE : espaces(fmtMoney(nombre(v))))
const pct = (x) => `${x.toLocaleString('fr-CA', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`
const taux = (x) => `${x.toLocaleString('fr-CA', { maximumFractionDigits: 3 })} %`
const ACHAT = /achat|pré-approbation/i

const emprunteursDe = (c) => (c.emprunteurs || [])
  .map((e, i) => ({ ...e, nom: e?.nom || (i === 0 ? c.nom : '') }))
  .filter((e, i) => i === 0 || e.nom || e.typeEmploi || e.revenu)

export function brouillonPreteur(c, today) {
  const { d, manque, horsSujet } = lireFiche(c, today)
  const r = !horsSujet && !manque.length ? calculer(d) : null
  const emprunteurs = emprunteursDe(c)
  const lieu = [c.ville, c.province].filter(Boolean).join(', ')
  const docs = c.documents || []
  const noms = (l) => l.map((x) => x.nom).join(', ')
  const conditions = (c.conditions || []).filter((x) => x.nom && !x.remplie)

  const points = emprunteurs
    .filter((e) => /autonome|incorpor|contractuel/i.test(e.typeEmploi || ''))
    .map((e) => `Revenu de ${e.nom || 'l’emprunteur'} (${e.typeEmploi.toLowerCase()}) : expliquer la stabilité et les preuves.`)
  if (r && !r.miseOk) points.push(`Mise de fonds sous le minimum de ${argent(Math.ceil(r.miseMin))}.`)
  if (r && !r.ratiosOk) points.push(`Ratios au-dessus de ${REGLES.abdMax} % ou ${REGLES.atdMax} % : expliquer ce qui aide le dossier.`)

  const bloc = (titre, lignes) => [titre, ...lignes.filter(Boolean).map((x) => `- ${x}`)].join('\n')
  const texte = [
    `NOTE AU PRÊTEUR (brouillon du ${fmtDate(today)})`,
    bloc('PROJET', [
      `Type : ${c.projet || VIDE}`,
      `Propriété : ${lieu || VIDE}`,
      `${ACHAT.test(c.projet || '') ? 'Prix visé' : 'Prix ou valeur'} : ${argent(c.prixVise)}`,
      `Échéancier : ${c.echeancier || VIDE}`,
      ...conditions.map((x) => `Condition « ${x.nom} » : ${x.date ? fmtDate(x.date) : 'date à demander'}`),
    ]),
    bloc('EMPRUNTEURS', emprunteurs.length
      ? emprunteurs.map((e) => `${e.nom || VIDE} : ${e.typeEmploi || 'emploi à demander'}, revenu annuel ${nombre(e.revenu) === null ? VIDE : `de ${argent(e.revenu)}`}`)
      : [`${c.nom || VIDE} : emploi et revenu à demander`]),
    !horsSujet && bloc('MISE DE FONDS', [
      `Montant : ${argent(c.miseDeFonds)}${d.prix && d.mise !== null ? ` (${pct((d.mise / d.prix) * 100)} du prix)` : ''}`,
      `Provenance : ${c.miseProvenance || VIDE}`,
    ]),
    bloc('DETTES', [c.dettes?.trim().replace(/\s*\n\s*/g, ' ; ') || VIDE]),
    r ? bloc('CHIFFRES (estimation)', [
      `Prêt : ${argent(r.pret)}${r.prime ? `, prime d’assurance de ${argent(r.prime)} incluse` : ''}`,
      `Taux ${taux(d.taux)}, amortissement ${d.amortissement} ans, paiement de ${argent(r.paiement)} par mois`,
      `ABD ${pct(r.abd)} et ATD ${pct(r.atd)}, calculés à ${taux(r.tauxTest)}`,
    ]) : !horsSujet && bloc('CHIFFRES (estimation)', [`Ratios à calculer. Il manque : ${manque.join(', ')}`]),
    docs.length > 0 && bloc('DOCUMENTS', [
      docs.some((x) => x.verifie) && `Vérifiés : ${noms(docs.filter((x) => x.verifie))}`,
      docs.some((x) => x.recu && !x.verifie) && `Reçus, à vérifier : ${noms(docs.filter((x) => x.recu && !x.verifie))}`,
      docs.some((x) => !x.recu && !x.verifie) && `À recevoir : ${noms(docs.filter((x) => !x.recu && !x.verifie))}`,
    ]),
    points.length > 0 && bloc('POINTS À EXPLIQUER', points),
    bloc('FORCES DU DOSSIER', ['[à compléter]']),
  ].filter(Boolean).join('\n\n')
  return espaces(texte)
}

// Ce qui reste à compléter avant de s'en servir.
export const resteAFaire = (texte) => (texte.match(/à demander|\[à compléter\]|Il manque :/g) || []).length

// Chiffres de la fiche qui ne sont plus dans le texte (fiche changée depuis).
export function chiffresAbsents(texte, c) {
  const { d, manque, horsSujet } = lireFiche(c)
  const r = !horsSujet && !manque.length ? calculer(d) : null
  const t = espaces(texte)
  return [
    ['prix', d.prix && argent(d.prix)],
    ['mise de fonds', !horsSujet && d.mise !== null && argent(d.mise)],
    ...emprunteursDe(c).map((e) => [`revenu de ${e.nom || 'l’emprunteur'}`, nombre(e.revenu) !== null && argent(e.revenu)]),
    ['paiement', r && argent(r.paiement)],
    ['ABD', r && `ABD ${espaces(pct(r.abd))}`],
    ['ATD', r && `ATD ${espaces(pct(r.atd))}`],
  ].filter(([, v]) => v && !t.includes(v)).map(([nom]) => nom)
}
