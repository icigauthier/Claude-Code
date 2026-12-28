// Fausse API Claude pour les tests et la démo : aucun réseau, aucun frais.
import http from 'node:http'

export const REPONSE = {
  nom: 'Félix Imaginaire', telephone: '613-555-0142', courriel: 'felix@example.com', langue: 'francais', province: 'Ontario', ville: 'Ottawa',
  projet: 'Achat d’une propriété', echeancier: 'D’ici 1 à 3 mois', prixVise: '525000', miseDeFonds: '60000', miseProvenance: 'CELIAPP',
  emprunteurs: [{ nom: 'Félix Imaginaire', typeEmploi: 'Salarié temps plein', revenu: '88000' }],
  dettes: 'Auto 380 $ par mois',
  calcul: { taux: '4,5', amortissement: '25', taxes: '4 200 $', chauffage: '', condo: '', paiements: '380', soldes: '0' },
  meilleurMoment: 'Après 18 h', source: '', referePar: 'agence immobilière fictive', finDeTerme: '',
  conditions: [{ nom: 'Financement', date: '2027-01-20' }],
  dateAppel: '', dateRelance: '',
  resume: 'Félix veut acheter une première maison à Ottawa. Il veut garder un paiement confortable et s’inquiète des frais de départ.',
  prochaineAction: 'Envoyer la liste des documents',
  aDemander: ['Depuis combien de temps occupes-tu ton emploi ?', 'As-tu d’autres dettes que ton auto ?'],
  aConfirmer: ['Mise de fonds : 60 000 $ ou 16 000 $, la transcription n’est pas claire'],
  sujetSuivi: 'Suite à notre appel',
  courrielSuivi: 'Bonjour Félix,\n\nMerci pour votre temps. Vous aimeriez acheter une première maison à Ottawa.\n\nVoici les documents utiles :\n- Pièce d’identité valide\n- Talons de paie récents\n- Lettre d’emploi\n- Historique de la mise de fonds\n\nLa liste finale dépend du prêteur. Merci de les déposer dans le portail sécurisé, pas en pièce jointe.\n\nAu plaisir,',
}
export const message = (x, plus) => ({
  id: 'msg_faux', type: 'message', role: 'assistant', model: 'claude-opus-5-6', stop_reason: 'end_turn', stop_sequence: null,
  content: [{ type: 'text', text: typeof x === 'string' ? x : JSON.stringify(x) }],
  usage: { input_tokens: 2000, output_tokens: 1000 }, ...plus,
})

// repondre(corps) → { code, json } ; par défaut, la réponse d'exemple.
export async function fauxClaude(repondre = () => ({ code: 200, json: message(REPONSE) })) {
  const s = http.createServer(async (req, res) => {
    let corps = ''
    for await (const x of req) corps += x
    const { code, json } = await repondre(JSON.parse(corps || '{}'), req)
    res.writeHead(code, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(json))
  }).listen(0, '127.0.0.1')
  await new Promise((r) => s.once('listening', r))
  return { url: `http://127.0.0.1:${s.address().port}`, fermer: () => { s.closeAllConnections(); s.close() } }
}
