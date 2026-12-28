const JSON_HEADERS = { 'Content-Type': 'application/json' }

async function req(url, options) {
  const res = await fetch(url, options)
  if (res.status === 401) {
    // Session expirée ou absente → retour à la page de connexion.
    window.location.href = '/login'
    return new Promise(() => {}) // stoppe la chaîne sans afficher d'erreur
  }
  if (!res.ok) {
    let msg = `Erreur ${res.status}`
    try {
      const j = await res.json()
      if (j.error) msg = j.error
    } catch {
      /* pas de JSON */
    }
    throw new Error(msg)
  }
  return res.status === 204 ? null : res.json()
}

export const api = {
  getState: () => req('/api/state'),

  // Agents
  preparerAgents: () => req('/api/agents/preparer', { method: 'POST' }),
  majBrouillon: (id, patch) =>
    req(`/api/agents/brouillons/${id}`, { method: 'PATCH', headers: JSON_HEADERS, body: JSON.stringify(patch) }),
  lireAppel: (x) => req('/api/appels/lire', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(x) }),
  enregistrerAppel: (x) => req('/api/agents/appels', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(x) }),
  jeterProposition: (id) => req(`/api/agents/propositions/${id}`, { method: 'DELETE' }),
  accordFirme: (accorde) =>
    req('/api/accord-firme', { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify({ accorde }) }),

  // Clients
  create: (client) =>
    req('/api/clients', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(client) }),
  update: (id, patch) =>
    req(`/api/clients/${id}`, { method: 'PATCH', headers: JSON_HEADERS, body: JSON.stringify(patch) }),
  remove: (id) => req(`/api/clients/${id}`, { method: 'DELETE' }),

  addCallNote: (id, note) =>
    req(`/api/clients/${id}/notes`, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(note) }),
  rappelFait: (id, cle) =>
    req(`/api/clients/${id}/rappels`, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ cle }) }),

  rappelOutlook: (id, cle) =>
    req(`/api/clients/${id}/rappels/outlook`, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ cle }) }),

  // Réglages
  saveReglages: (r) =>
    req('/api/reglages', { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify(r) }),

  // Partenaires
  createPartner: (p) =>
    req('/api/partners', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(p) }),
  updatePartner: (id, patch) =>
    req(`/api/partners/${id}`, { method: 'PATCH', headers: JSON_HEADERS, body: JSON.stringify(patch) }),
  removePartner: (id) => req(`/api/partners/${id}`, { method: 'DELETE' }),

  // Rencontres locales (agenda hors ligne)
  createEvent: (e) =>
    req('/api/events', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(e) }),
  updateEvent: (id, patch) =>
    req(`/api/events/${id}`, { method: 'PATCH', headers: JSON_HEADERS, body: JSON.stringify(patch) }),
  removeEvent: (id) => req(`/api/events/${id}`, { method: 'DELETE' }),

  // Tâches (à faire)
  createTodo: (t) =>
    req('/api/todos', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(t) }),
  updateTodo: (id, patch) =>
    req(`/api/todos/${id}`, { method: 'PATCH', headers: JSON_HEADERS, body: JSON.stringify(patch) }),
  removeTodo: (id) => req(`/api/todos/${id}`, { method: 'DELETE' }),

  // Finances
  createFinance: (t) =>
    req('/api/finances', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(t) }),
  updateFinance: (id, patch) =>
    req(`/api/finances/${id}`, { method: 'PATCH', headers: JSON_HEADERS, body: JSON.stringify(patch) }),
  removeFinance: (id) => req(`/api/finances/${id}`, { method: 'DELETE' }),

  // Pièce jointe (facture : image / PDF) → renvoie { id, name, type }
  uploadFile: (payload) =>
    req('/api/files', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(payload) }),

  // Outlook
  outlookStatus: () => req('/api/outlook/status'),
  outlookEvents: (start, end) =>
    req(`/api/outlook/events?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`),
  createOutlookEvent: (e) =>
    req('/api/outlook/events', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(e) }),
  updateOutlookEvent: (id, patch) =>
    req(`/api/outlook/events/${id}`, { method: 'PATCH', headers: JSON_HEADERS, body: JSON.stringify(patch) }),
  removeOutlookEvent: (id) => req(`/api/outlook/events/${id}`, { method: 'DELETE' }),

  // Calendrier Outlook par lien privé (lecture seule)
  calendrier: () => req('/api/calendrier'),
  relierCalendrier: (lien) =>
    req('/api/calendrier', { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify({ lien }) }),
  delierCalendrier: () => req('/api/calendrier', { method: 'DELETE' }),
  rencontresCalendrier: (debut, fin, forcer) =>
    req(`/api/calendrier/rencontres?debut=${debut}&fin=${fin}${forcer ? '&forcer=1' : ''}`),

  // Import automatique des leads (courriels du formulaire)
  scanLeads: () => req('/api/leads/scan', { method: 'POST' }),

  // Nouvelles (flux RSS agrégés)
  getNews: (force) => req(`/api/news${force ? '?force=1' : ''}`),
}
