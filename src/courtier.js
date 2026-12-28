// Nouvelles au courtier immobilier qui a référé le client. L'étape du dossier
// seulement : jamais un chiffre, et seulement si le client a accepté.
import { plusJours } from './parcours.js'

const FENETRE = 14 // jours après le changement d'étape ; ensuite, ce n'est plus une nouvelle

const ETAPES = {
  fr: {
    appel_fait: (n) => `Merci de m’avoir présenté ${n}. On s’est parlé et la suite est en marche.\n\nJe vous tiens au courant des prochaines étapes.`,
    documents: (n) => `Petite nouvelle du dossier de ${n} : on rassemble les documents.\n\nRien à faire de votre côté pour l’instant.`,
    soumis: (n) => `Petite nouvelle du dossier de ${n} : il a été soumis au prêteur.\n\nJe vous reviens dès qu’il y a du nouveau.`,
    approuve: (n) => `Bonne nouvelle pour le dossier de ${n} : le prêteur a donné une réponse positive. Il reste des étapes à compléter.\n\nCe message ne remplace pas la confirmation écrite du prêteur. Merci de l’attendre avant de lever une condition de financement.`,
    notaire: (n) => `Petite nouvelle du dossier de ${n} : il est rendu à l’étape de la signature finale.\n\nJe vous confirme quand tout est terminé.`,
    client_a_vie: (n) => `Le dossier de ${n} est terminé.\n\nMerci pour votre confiance et votre collaboration.`,
  },
  en: {
    appel_fait: (n) => `Thank you for introducing me to ${n}. We have spoken and the next steps are under way.\n\nI’ll keep you posted.`,
    documents: (n) => `A quick update on ${n}’s file: we are gathering the documents.\n\nNothing is needed from you for now.`,
    soumis: (n) => `A quick update on ${n}’s file: it has been submitted to the lender.\n\nI’ll get back to you as soon as there is news.`,
    approuve: (n) => `Good news on ${n}’s file: the lender has given a positive response. Some steps remain.\n\nThis message does not replace the lender’s written confirmation. Please wait for it before waiving a financing condition.`,
    notaire: (n) => `A quick update on ${n}’s file: it has reached the final signing stage.\n\nI’ll confirm when everything is complete.`,
    client_a_vie: (n) => `${n}’s file is now complete.\n\nThank you for your trust and collaboration.`,
  },
}

// Le consentement vaut pour UN partenaire : s'il change, on redemande.
export const reponsePartage = (c) =>
  (c.consentementPartenairePour && c.consentementPartenairePour === c.source_partner_id ? c.consentementPartenaire || '' : '')

const courtierDe = (c, partners) =>
  partners.find((p) => p.id === c.source_partner_id && p.industrie === 'agent_immo' && p.statut !== 'non_interesse')

// Dossiers référés dont l'étape vient de changer : [{ client, partenaire }]
const recents = (clients, partners, today) => clients.flatMap((client) => {
  const partenaire = courtierDe(client, partners)
  const depuis = client.etapes?.[client.statut]
  return partenaire && ETAPES.fr[client.statut] && depuis && depuis >= plusJours(today, -FENETRE) ? [{ client, partenaire }] : []
})

export const nouvellesCourtier = (clients, partners, today) =>
  recents(clients, partners, today).filter(({ client }) => client.nom && reponsePartage(client) === 'oui').map(({ client, partenaire }) => {
    const langue = partenaire.langue === 'anglais' ? 'en' : 'fr'
    return {
      client, partenaire, langue, corps: ETAPES[langue][client.statut](client.nom),
      sujet: langue === 'en' ? 'File update' : 'Nouvelles d’un dossier',
      salut: langue === 'en' ? 'Hello,' : 'Bonjour,', fin: langue === 'en' ? 'Best regards,' : 'Au plaisir,',
    }
  })

// Clients à qui demander « Puis-je tenir ton courtier au courant ? »
export const partagesADemander = (clients, partners, today) =>
  recents(clients, partners, today).filter(({ client }) => !reponsePartage(client)).map(({ client }) => client)
