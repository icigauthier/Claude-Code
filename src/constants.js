// Étapes du pipeline : définies avec les règles du parcours (partagées avec le serveur).
export { STAGES, STAGE_MAP, RAISONS_PERDU } from './parcours.js'

export const PROJETS = [
  'Achat d’une propriété',
  'Pré-approbation',
  'Refinancement',
  'Renouvellement',
  'Transfert',
  'Investissement',
  'Travailleur autonome',
  'Autre',
]

export const PROVINCES = [
  'Ontario', 'Québec', 'Alberta', 'Colombie-Britannique', 'Île-du-Prince-Édouard',
  'Manitoba', 'Nouveau-Brunswick', 'Nouvelle-Écosse', 'Nunavut', 'Saskatchewan',
  'Terre-Neuve-et-Labrador', 'Territoires du Nord-Ouest', 'Yukon',
]

export const TYPES_EMPLOI = [
  'Salarié temps plein',
  'Salarié temps partiel',
  'Contractuel',
  'Travailleur autonome',
  'Incorporé',
  'Retraité',
  'Autre',
]

export const PROVENANCES = [
  'Épargne', 'REER (RAP)', 'CELIAPP', 'CELI', 'Don familial', 'Vente d’une propriété',
  'Valeur nette de la propriété', 'Autre',
]

export const ECHEANCIERS = [
  'Le plus tôt possible',
  'D’ici 1 à 3 mois',
  'D’ici 3 à 6 mois',
  'Dans 6 mois ou plus',
  'Je m’informe pour l’instant',
]

export const MISES = [
  'Moins de 5 %',
  '5 % à 10 %',
  '10 % à 20 %',
  '20 % ou plus',
  'Je ne sais pas encore',
]

export const SOURCES = [
  'Formulaire du site',
  'Référence',
  'Réseaux sociaux',
  'Appel entrant',
  'Autre',
]

export const PARTNER_TYPES = [
  'Prêteur',
  'Notaire',
  'Courtier immobilier',
  'Évaluateur',
  'Assureur',
  'Référence',
  'Autre',
]

// Module Partenaires (références)
export const PARTNER_INDUSTRIES = [
  { key: 'agent_immo', label: 'Agent immobilier' },
  { key: 'comptable', label: 'Comptable' },
  { key: 'notaire', label: 'Notaire' },
  { key: 'assureur', label: 'Assureur' },
  { key: 'autre', label: 'Autre' },
]
export const PARTNER_INDUSTRY_MAP = Object.fromEntries(
  PARTNER_INDUSTRIES.map((i) => [i.key, i.label]),
)

export const PARTNER_LANGUES = [
  { key: 'francais', label: 'Français' },
  { key: 'anglais', label: 'Anglais' },
  { key: 'bilingue', label: 'Bilingue' },
]
export const PARTNER_LANGUE_MAP = Object.fromEntries(
  PARTNER_LANGUES.map((l) => [l.key, l.label]),
)

export const PARTNER_STATUTS = [
  { key: 'a_contacter', label: 'À contacter', color: '#b8894b' },
  { key: 'relancer', label: 'Relancer', color: '#4f8cae' },
  { key: 'gagne', label: 'Partenaire gagné', color: '#2e7d5b' },
  { key: 'non_interesse', label: 'Non intéressé', color: '#98918a' },
]

export const EVENT_TYPES = [
  { key: 'Rencontre client', color: '#1f6b4a' },
  { key: 'Appel', color: '#4f8cae' },
  { key: 'Signature', color: '#b8894b' },
  { key: 'Renouvellement', color: '#8459b3' },
  { key: 'Suivi', color: '#7a9a5b' },
  { key: 'Personnel', color: '#98918a' },
  { key: 'Autre', color: '#c58b3a' },
]

export const EVENT_TYPE_MAP = Object.fromEntries(
  EVENT_TYPES.map((t) => [t.key, t.color]),
)
