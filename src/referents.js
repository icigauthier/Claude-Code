// Messages de l'agent Référents (courtiers immobiliers, notaires, comptables…).
// Sans permis : on se présente et on garde contact, on le dit clairement, et on
// ne demande aucun client.
const METIERS = {
  agent_immo: ['courtiers immobiliers', 'real estate agents'],
  comptable: ['comptables', 'accountants'],
  notaire: ['notaires', 'notaries'],
  assureur: ['professionnels de l’assurance', 'insurance professionals'],
}

// moment : 'intro' (premier contact), 'suivi' ou 'gagne' (partenaire actif).
export function messageReferent(p, moment, r) {
  const en = p.langue === 'anglais'
  const metier = METIERS[p.industrie]?.[en ? 1 : 0] || (en ? 'professionals' : 'professionnels')
  const titre = (en && r.titreAnglais) || r.titre
  const textes = en
    ? {
        intro: r.aPermis
          ? `My name is ${r.nom}, ${titre} at ${r.firme}. I’m building relationships with local ${metier} and I’d like to learn how you work with your clients.\n\nWould you have 15 minutes for a coffee or a short call?`
          : `My name is ${r.nom}. I’m preparing to work in the mortgage field and I don’t have my licence yet. I’m getting to know local ${metier} and I’d like to learn more about your work.\n\nWould you have 15 minutes for a coffee or a short call?`,
        suivi: r.aPermis
          ? 'I’m following up on our last conversation. I’d be glad to talk about how we could work well together.\n\nWhat day would suit you for a short call?'
          : 'I’m following up on our last conversation. I don’t have my licence yet, but I’d like to stay in touch and learn from your experience.\n\nWould you have a moment for a short call?',
        gagne: r.aPermis
          ? 'I wanted to check in and thank you for your trust. If one of your clients has a mortgage question, I’m happy to help.\n\nDo you have time for a coffee soon?'
          : 'I wanted to check in and see how you are doing. On my side, I don’t have my licence yet.\n\nDo you have time for a coffee soon?',
      }
    : {
        intro: r.aPermis
          ? `Je m’appelle ${r.nom}, ${titre} chez ${r.firme}. Je bâtis des liens avec des ${metier} de la région et j’aimerais connaître votre façon de travailler avec vos clients.\n\nAuriez-vous 15 minutes pour un café ou un court appel ?`
          : `Je m’appelle ${r.nom}. Je me prépare à travailler en hypothèque et je n’ai pas encore mon permis. Je veux rencontrer des ${metier} de la région et mieux comprendre votre travail.\n\nAuriez-vous 15 minutes pour un café ou un court appel ?`,
        suivi: r.aPermis
          ? 'Je fais suite à notre dernier échange. J’aimerais voir avec vous comment on pourrait bien travailler ensemble.\n\nQuelle journée vous conviendrait pour un court appel ?'
          : 'Je fais suite à notre dernier échange. Je n’ai pas encore mon permis, mais j’aimerais garder contact et apprendre de votre expérience.\n\nAuriez-vous un moment pour un court appel ?',
        gagne: r.aPermis
          ? 'Je voulais prendre de vos nouvelles et vous remercier de votre confiance. Si un de vos clients a une question d’hypothèque, je suis là pour aider.\n\nAuriez-vous le temps pour un café bientôt ?'
          : 'Je voulais prendre de vos nouvelles. De mon côté, je n’ai pas encore mon permis.\n\nAuriez-vous le temps pour un café bientôt ?',
      }
  const sujets = en
    ? { intro: 'Introduction', suivi: 'Following up', gagne: 'Checking in' }
    : { intro: 'Prise de contact', suivi: 'Suite à notre échange', gagne: 'Des nouvelles' }
  return { sujet: sujets[moment], corps: textes[moment], salut: en ? 'Hello,' : 'Bonjour,', fin: en ? 'Best regards,' : 'Au plaisir,', langue: en ? 'en' : 'fr' }
}
