import { useEffect, useMemo, useState } from 'react'
import { api } from './api.js'
import { surNouvelleVersion } from './version.js'
import { PARTNER_INDUSTRY_MAP } from './constants.js'
import { TITRE_RELANCE, lienOutlook, lienRencontre, sansDoubles, tousLesRappels } from './parcours.js'
import { todayISO } from './format.js'
import { REGLAGES_DEPART } from './reglages.js'
import BackgroundPaths from './components/BackgroundPaths.jsx'
import Overview from './components/Overview.jsx'
import Board from './components/Board.jsx'
import Agenda from './components/Agenda.jsx'
import Todo from './components/Todo.jsx'
import Finance from './components/Finance.jsx'
import Contacts from './components/Contacts.jsx'
import Partners from './components/Partners.jsx'
import Performance from './components/Performance.jsx'
import ClientModal from './components/ClientModal.jsx'
import PartnerModal from './components/PartnerModal.jsx'
import EventModal from './components/EventModal.jsx'
import RenewalPrompt from './components/RenewalPrompt.jsx'
import ContactModal from './components/ContactModal.jsx'
import LostPrompt from './components/LostPrompt.jsx'
import MessageModal from './components/MessageModal.jsx'
import CalendarLink from './components/CalendarLink.jsx'
import Settings from './components/Settings.jsx'
import Agents from './components/Agents.jsx'
import TrialMode from './components/TrialMode.jsx'

const pad2 = (x) => String(x).padStart(2, '0')
const isoLocal = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`

// Relances déjà ouvertes dans Outlook depuis cet appareil (mode lien privé).
const OUVERTES = 'crm-relances-outlook'
const lireOuvertes = () => {
  try {
    return JSON.parse(localStorage.getItem(OUVERTES)) || []
  } catch {
    return []
  }
}
const ecrireOuvertes = (ids) => {
  try {
    localStorage.setItem(OUVERTES, JSON.stringify(ids.slice(-500)))
  } catch {
    /* stockage bloqué : simple aide-mémoire */
  }
}

const NAV = [
  { key: 'overview', label: "Vue d'ensemble", icon: '◧' },
  { key: 'pipeline', label: 'Pipeline', icon: '▦' },
  { key: 'agenda', label: 'Agenda', icon: '🗓' },
  { key: 'todo', label: 'À faire', icon: '✓' },
  { key: 'agents', label: 'Agents', icon: '✦' },
  { key: 'contacts', label: 'Contacts', icon: '☰' },
  { key: 'partners', label: 'Partenaires', icon: '⤳' },
  { key: 'finance', label: 'Finance', icon: '$' },
  { key: 'performance', label: 'Performance', icon: '📈' },
  { key: 'reglages', label: 'Réglages', icon: '⚙' },
]

export default function App() {
  const [clients, setClients] = useState([])
  const [partners, setPartners] = useState([])
  const [events, setEvents] = useState([])
  const [todos, setTodos] = useState([])
  const [finances, setFinances] = useState([])
  const [, setSubscribers] = useState([])
  const [reglages, setReglages] = useState(REGLAGES_DEPART)
  const [brouillons, setBrouillons] = useState([])
  const [accordFirme, setAccordFirme] = useState(null) // null = pas encore lu
  const [propositions, setPropositions] = useState([])
  const [iaPrete, setIaPrete] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [view, setView] = useState('overview')
  const [query, setQuery] = useState('')
  const [editingClient, setEditingClient] = useState(null)
  const [editingPartner, setEditingPartner] = useState(null)
  const [editingEvent, setEditingEvent] = useState(null)
  const [outlook, setOutlook] = useState({ configured: false, connected: false })
  const [calendrier, setCalendrier] = useState({ relie: false })
  const [eventsVersion, setEventsVersion] = useState(0)
  const [renewalFor, setRenewalFor] = useState(null)
  const [contactFor, setContactFor] = useState(null)
  const [lostFor, setLostFor] = useState(null)
  const [messageFor, setMessageFor] = useState(null)
  const [toast, setToast] = useState('')

  async function load() {
    try {
      setError('')
      const data = await api.getState()
      setClients(data.clients || [])
      setPartners(data.partners || [])
      setEvents(data.events || [])
      setTodos(data.todos || [])
      setFinances(data.finances || [])
      setSubscribers(data.subscribers || [])
      setReglages(data.reglages || REGLAGES_DEPART)
      setBrouillons(data.brouillons || [])
      setAccordFirme(data.accordFirme || '')
      setIaPrete(!!data.iaPrete)
      setPropositions(data.propositions || [])
    } catch {
      setError('Impossible de charger les données. Le serveur est-il démarré ?')
    } finally {
      setLoading(false)
    }
  }

  async function refreshOutlook() {
    try {
      setOutlook(await api.outlookStatus())
    } catch {
      setOutlook({ configured: false, connected: false })
    }
  }

  async function refreshCalendrier() {
    try {
      setCalendrier(await api.calendrier())
      setEventsVersion((v) => v + 1)
    } catch {
      /* facultatif */
    }
  }

  // Bouton ↻ : relit aussi le calendrier Outlook tout de suite.
  async function rafraichir() {
    await load()
    if (!calendrier.relie) return
    const jour = todayISO()
    await api.rencontresCalendrier(jour, jour, true).catch(() => {})
    setEventsVersion((v) => v + 1)
  }

  useEffect(() => {
    load()
    refreshOutlook()
    refreshCalendrier()
  }, [])

  // L'onglet peut rester ouvert toute la journée.
  useEffect(() => {
    if (!calendrier.relie) return
    const id = setInterval(() => setEventsVersion((v) => v + 1), 10 * 60000)
    return () => clearInterval(id)
  }, [calendrier.relie])

  // ---- Import automatique des leads du formulaire (via Outlook) ----
  async function scanLeads() {
    try {
      const r = await api.scanLeads()
      const parts = []
      if (r.created > 0) {
        setClients((cs) => [...r.newClients, ...cs])
        parts.push(r.created === 1 ? '1 nouveau lead' : `${r.created} nouveaux leads`)
      }
      const vt = r.voice?.todos || []
      const ve = r.voice?.events || []
      if (vt.length) {
        setTodos((ts) => [...vt, ...ts])
        parts.push(vt.length === 1 ? '1 tâche' : `${vt.length} tâches`)
      }
      if (ve.length) {
        setEventsVersion((v) => v + 1)
        parts.push(ve.length === 1 ? '1 rendez-vous' : `${ve.length} rendez-vous`)
      }
      const ns = r.newSubscribers || []
      if (ns.length) {
        setSubscribers((ss) => [...ss, ...ns])
        parts.push(ns.length === 1 ? '1 abonné' : `${ns.length} abonnés`)
      }
      const unsub = r.unsubscribed || []
      if (unsub.length) {
        setSubscribers((ss) => ss.filter((s) => !unsub.includes(s.email)))
        setToast(
          unsub.length === 1
            ? '1 désabonnement traité 👋'
            : `${unsub.length} désabonnements traités 👋`,
        )
      }
      if (parts.length) {
        const icon = vt.length || ve.length ? '🎙️' : ns.length ? '📧' : '🎉'
        setToast(`${parts.join(' · ')} ajouté(s) ${icon}`)
      }
      if (r.needsAuth) refreshOutlook() // met à jour l'état « lecture courriels »
    } catch {
      /* silencieux : on réessaiera au prochain cycle */
    }
  }

  // Une version plus récente du CRM est en ligne : on propose de recharger.
  const [perimee, setPerimee] = useState(false)
  useEffect(() => surNouvelleVersion(() => setPerimee(true)), [])

  // Sonde toutes les 60 s quand Outlook est connecté.
  useEffect(() => {
    if (!outlook.connected) return
    scanLeads()
    const id = setInterval(scanLeads, 60000)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outlook.connected])

  // Efface le message après quelques secondes.
  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(''), 6000)
    return () => clearTimeout(id)
  }, [toast])

  // ---- Clients ----
  // Après tout enregistrement : liste à jour, partenaire référent « gagné »,
  // et demande de la fin de terme quand un dossier devient client à vie.
  function clientEnregistre(saved, avant) {
    setClients((cs) =>
      cs.some((c) => c.id === saved.id) ? cs.map((c) => (c.id === saved.id ? saved : c)) : [saved, ...cs],
    )
    if (saved.source_partner_id) {
      setPartners((ps) =>
        ps.map((p) =>
          p.id === saved.source_partner_id && p.statut !== 'gagne'
            ? { ...p, statut: 'gagne' }
            : p,
        ),
      )
    }
    if (saved.statut === 'client_a_vie' && avant?.statut !== 'client_a_vie' && !saved.renouvellement) {
      setRenewalFor(saved)
    }
  }
  async function saveClient(patch) {
    const avant = clients.find((c) => c.id === editingClient?.id)
    const saved = avant ? await api.update(avant.id, patch) : await api.create(patch)
    setEditingClient(null)
    clientEnregistre(saved, avant)
  }
  async function saveCallNote(client, note) {
    const avant = clients.find((c) => c.id === client.id)
    const saved = await api.addCallNote(client.id, note)
    clientEnregistre(saved, avant)
    setToast('Note d’appel enregistrée')
    return saved
  }
  async function deleteClient(id) {
    await api.remove(id)
    setClients((cs) => cs.filter((c) => c.id !== id))
    setEditingClient(null)
  }
  async function moveClient(id, statut, raisonPerdu) {
    const avant = clients.find((c) => c.id === id)
    if (!avant) return
    if (statut === 'perdu' && !raisonPerdu) {
      setLostFor(avant)
      return
    }
    const patch = raisonPerdu ? { statut, raisonPerdu } : { statut }
    setClients((cs) => cs.map((c) => (c.id === id ? { ...c, ...patch } : c)))
    try {
      clientEnregistre(await api.update(id, patch), avant)
    } catch (e) {
      setClients((cs) => cs.map((c) => (c.id === id ? avant : c)))
      setToast(`Déplacement annulé : ${e.message}`)
    }
  }
  async function rappelFait(r) {
    try {
      const { client: saved, outlook: retrait } = await api.rappelFait(r.clientId, r.cle)
      setClients((cs) => cs.map((c) => (c.id === saved.id ? saved : c)))
      setMessageFor(null)
      if (retrait === 'retire') {
        setToast('Relance faite et retirée d’Outlook')
        setEventsVersion((v) => v + 1)
      } else if (retrait === 'en_attente') {
        setToast('Relance faite. Outlook ne répond pas : elle y sera retirée dès la reconnexion.')
      } else if (lireOuvertes().includes(r.id)) {
        ecrireOuvertes(lireOuvertes().filter((x) => x !== r.id))
        setToast('Relance faite. Si tu l’avais enregistrée dans Outlook, efface-la là aussi.')
      }
    } catch (e) {
      setToast(`Non enregistré : ${e.message}`)
    }
  }
  async function rappelOutlook(r) {
    if (!outlook.connected && calendrier.relie) {
      if (lireOuvertes().includes(r.id) && !confirm('Tu as déjà ouvert cette relance dans Outlook. L’ouvrir encore ? Tu pourrais l’avoir en double.')) return
      window.open(lienOutlook(r, todayISO(), calendrier.hote), '_blank', 'noopener')
      ecrireOuvertes([...new Set([...lireOuvertes(), r.id])])
      setToast('Outlook s’ouvre : clique sur « Enregistrer » là-bas.')
      return
    }
    if (!outlook.connected) {
      setToast('Relie d’abord ton calendrier Outlook dans Réglages.')
      return
    }
    try {
      const { client: saved, deja } = await api.rappelOutlook(r.clientId, r.cle)
      setClients((cs) => cs.map((c) => (c.id === saved.id ? saved : c)))
      setToast(deja ? 'Déjà dans ton calendrier Outlook' : 'Relance ajoutée à ton calendrier Outlook')
    } catch (e) {
      setToast(e.message)
    }
  }
  // ---- Agents ----
  async function preparerAgents() {
    const r = await api.preparerAgents()
    setBrouillons(r.brouillons)
    return r.ajoutes
  }
  async function majBrouillon(b, patch) {
    const saved = await api.majBrouillon(b.id, patch)
    setBrouillons((bs) => bs.map((x) => (x.id === saved.id ? saved : x)))
    return saved
  }
  // Message envoyé par la personne : la relance est faite aussi.
  async function brouillonUtilise(b) {
    await majBrouillon(b, { statut: 'utilise' })
    // Référent contacté : note au dossier et prochaine relance, comme « Contact fait ».
    const partenaire = partners.find((p) => p.id === b.partnerId)
    // Nouvelle d'un dossier : jamais le nom du client dans la fiche du partenaire, et rien en mode essai.
    const courtier = b.agent === 'courtier'
    if (partenaire && !(courtier && !reglages.aPermis)) await logContact(partenaire, { note: courtier ? 'Nouvelles d’un dossier envoyées (agent Courtiers)' : 'Message envoyé (agent Référents)', delayDays: partenaire.statut === 'gagne' ? 90 : 30 })
    if (b.rappelCle) await rappelFait({ id: `${b.clientId}|${b.rappelCle}`, clientId: b.clientId, cle: b.rappelCle })
  }
  async function enregistrerAppel(x) {
    const avant = clients.find((c) => c.id === x.clientId)
    const r = await api.enregistrerAppel(x)
    setBrouillons(r.brouillons)
    setPropositions(r.propositions)
    clientEnregistre(r.client, avant)
    setToast(`Fiche de ${r.client.nom} enregistrée`)
  }
  async function noterAccord(accorde) {
    setAccordFirme((await api.accordFirme(accorde)).accordFirme)
  }
  async function saveReglages(r) {
    const saved = await api.saveReglages(r)
    setReglages(saved)
    return saved
  }

  // ---- Partenaires ----
  async function savePartner(patch) {
    if (editingPartner && editingPartner.id) {
      const updated = await api.updatePartner(editingPartner.id, patch)
      setPartners((ps) => ps.map((p) => (p.id === updated.id ? updated : p)))
    } else {
      const created = await api.createPartner(patch)
      setPartners((ps) => [created, ...ps])
    }
    setEditingPartner(null)
  }
  async function deletePartner(id) {
    await api.removePartner(id)
    setPartners((ps) => ps.filter((p) => p.id !== id))
    setEditingPartner(null)
  }

  // « Contact fait » : ajoute une note datée, fixe la prochaine relance, et fait
  // passer « à contacter » → « relancer » (un partenaire gagné reste gagné).
  async function logContact(partner, { note, delayDays }) {
    const today = isoLocal(new Date())
    const line = `${today} : ${note || 'Contact fait'}`
    const notes = partner.notes ? `${line}\n${partner.notes}` : line
    const d = new Date()
    d.setDate(d.getDate() + delayDays)
    const date_relance = isoLocal(d)
    const statut = partner.statut === 'a_contacter' ? 'relancer' : partner.statut
    const updated = await api.updatePartner(partner.id, { notes, date_relance, statut })
    setPartners((ps) => ps.map((p) => (p.id === updated.id ? updated : p)))

    // Crée une tâche datée pour la relance (remplace l'ancienne du même partenaire).
    const label = PARTNER_INDUSTRY_MAP[partner.industrie] || 'partenaire'
    const stale = todos.filter(
      (t) => t.kind === 'relance-partenaire' && t.partnerId === partner.id && !t.done,
    )
    for (const t of stale) {
      try {
        await api.removeTodo(t.id)
      } catch {
        /* ignore */
      }
    }
    let created = null
    try {
      created = await api.createTodo({
        text: `🔁 Relancer ${partner.nom || 'partenaire'} (${label})`,
        due: date_relance,
        kind: 'relance-partenaire',
        partnerId: partner.id,
      })
    } catch {
      /* ignore */
    }
    setTodos((ts) => {
      const staleIds = new Set(stale.map((t) => t.id))
      const kept = ts.filter((t) => !staleIds.has(t.id))
      return created ? [created, ...kept] : kept
    })

    setContactFor(null)
  }

  // Glisser-déposer d'un partenaire d'une colonne à l'autre (change son statut).
  async function movePartner(id, statut) {
    const prev = partners
    setPartners((ps) => ps.map((p) => (p.id === id ? { ...p, statut } : p)))
    try {
      await api.updatePartner(id, { statut })
    } catch {
      setPartners(prev)
    }
  }

  // ---- Rencontres (agenda) ----
  // Charge les rencontres du mois affiché : Outlook si connecté, sinon local.
  async function loadMonth(startISO, endISO) {
    if (outlook.connected) {
      // Une relance envoyée à Outlook s'affiche déjà comme relance : pas deux fois.
      const copies = new Set(clients.flatMap((c) => Object.values(c.outlookRappels || {}).map((x) => x.id)))
      return (await api.outlookEvents(startISO, endISO)).filter((ev) => !copies.has(ev.id))
    }
    const s = startISO.slice(0, 10)
    const e = endISO.slice(0, 10)
    const locales = events.filter((ev) => ev.date && ev.date >= s && ev.date < e)
    if (!calendrier.relie) return locales
    // Une panne d'Outlook ne doit jamais cacher les rencontres du CRM.
    let r
    try {
      r = await api.rencontresCalendrier(s, e)
    } catch (err) {
      r = { rencontres: [], erreur: err.message }
    }
    if ((calendrier.erreur || '') !== r.erreur) setCalendrier((c) => ({ ...c, erreur: r.erreur }))
    return [...locales, ...sansDoubles(locales, r.rencontres.filter((ev) => !ev.titre.startsWith(TITRE_RELANCE)))]
  }

  // Les rencontres lues par lien privé se modifient seulement dans Outlook.
  function ouvrirEvent(ev) {
    if (ev.source !== 'lien') return setEditingEvent(ev)
    setToast([ev.titre, ev.heureDebut || 'toute la journée', ev.lieu, 'à modifier dans Outlook'].filter(Boolean).join(' · '))
  }

  // Mode lien privé : Outlook s'ouvre avec la rencontre remplie.
  function ouvrirRencontre(ev) {
    window.open(lienRencontre(ev, calendrier.hote), '_blank', 'noopener')
    setToast('Outlook s’ouvre : clique sur « Enregistrer » là-bas.')
  }

  async function saveEvent(patch) {
    const id = editingEvent && editingEvent.id
    if (outlook.connected) {
      if (id) await api.updateOutlookEvent(id, patch)
      else await api.createOutlookEvent(patch)
    } else if (id) {
      const updated = await api.updateEvent(id, patch)
      setEvents((es) => es.map((e) => (e.id === updated.id ? updated : e)))
    } else {
      const created = await api.createEvent(patch)
      setEvents((es) => [created, ...es])
    }
    setEditingEvent(null)
    setEventsVersion((v) => v + 1)
  }

  async function deleteEvent(id) {
    if (outlook.connected) await api.removeOutlookEvent(id)
    else {
      await api.removeEvent(id)
      setEvents((es) => es.filter((e) => e.id !== id))
    }
    setEditingEvent(null)
    setEventsVersion((v) => v + 1)
  }

  // Depuis « Nouveau client à vie » : inscrit la fin de terme. Les rappels à
  // 180, 120 et 60 jours en découlent tout seuls.
  async function saveRenewal(client, date) {
    try {
      const upd = await api.update(client.id, { renouvellement: date })
      setClients((cs) => cs.map((c) => (c.id === upd.id ? upd : c)))
      setRenewalFor(null)
    } catch (e) {
      setToast(`Non enregistré : ${e.message}`)
    }
  }

  // Rencontres à venir (aujourd'hui → +45 jours) pour la vue « À faire ».
  function loadUpcoming() {
    const now = new Date()
    const later = new Date(now)
    later.setDate(later.getDate() + 45)
    return loadMonth(`${isoLocal(now)}T00:00:00`, `${isoLocal(later)}T00:00:00`)
  }

  // ---- Tâches ----
  async function addTodo(text) {
    const created = await api.createTodo({ text })
    setTodos((ts) => [created, ...ts])
  }
  async function toggleTodo(t) {
    const updated = await api.updateTodo(t.id, { done: !t.done })
    setTodos((ts) => ts.map((x) => (x.id === updated.id ? updated : x)))
  }
  async function deleteTodo(id) {
    await api.removeTodo(id)
    setTodos((ts) => ts.filter((t) => t.id !== id))
  }

  // ---- Finances ----
  async function addFinance(tx) {
    const created = await api.createFinance(tx)
    setFinances((fs) => [created, ...fs])
  }
  async function deleteFinance(id) {
    await api.removeFinance(id)
    setFinances((fs) => fs.filter((f) => f.id !== id))
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return clients
    return clients.filter((c) =>
      [c.nom, c.courriel, c.telephone, c.ville, c.projet, c.dossierFinmo]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(q)),
    )
  }, [clients, query])

  // Date recalculée à chaque rendu : l'onglet peut rester ouvert toute la nuit.
  const jour = todayISO()
  const rappels = useMemo(() => tousLesRappels(clients, jour), [clients, jour])

  const aApprouver = brouillons.filter((b) => b.statut === 'a_approuver').length + propositions.length

  const showSearch = view === 'pipeline' || view === 'contacts'
  const title = NAV.find((n) => n.key === view)?.label
  const needMailAuth = outlook.connected && outlook.mailEnabled === false

  return (
    <div className="app app--nav">
      <BackgroundPaths />
      <aside className="sidebar">
        <div className="sidebar__brand">
          <span className="brand__mark" />
          <div>
            <strong>CRM</strong> <span className="brand__ici">ici</span>Gauthier
          </div>
        </div>
        <nav className="sidebar__nav">
          {NAV.map((n) => (
            <button
              key={n.key}
              className={`navitem ${view === n.key ? 'is-active' : ''}`}
              onClick={() => setView(n.key)}
            >
              <span className="navitem__icon">{n.icon}</span>
              {n.label}
              {n.key === 'agents' && aApprouver > 0 && (
                <span className="navitem__badge" aria-label={`${aApprouver} à approuver`}>{aApprouver}</span>
              )}
            </button>
          ))}
        </nav>
      </aside>

      <div className="main">
        <header className="topbar">
          <h1 className="topbar__title">{title}</h1>
          {showSearch && (
            <input
              className="search"
              type="search"
              placeholder="Rechercher…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          )}
          <div className="topbar__actions">
            <button className="btn btn--ghost" onClick={rafraichir} title="Rafraîchir">↻</button>
            {outlook.connected && outlook.mailEnabled && (
              <button
                className="btn btn--ghost"
                onClick={scanLeads}
                title="Chercher maintenant les nouveaux leads du formulaire"
              >
                ⤵ Leads
              </button>
            )}
            <a className="btn btn--ghost" href="/api/sauvegarde" download title="Télécharger une copie de tes données (clients, partenaires, tâches, finances)">
              ⤓ Sauvegarde
            </a>
            {showSearch && (
              <button className="btn btn--primary" onClick={() => setEditingClient({})}>
                + Nouveau client
              </button>
            )}
          </div>
        </header>

        {accordFirme !== null && (!accordFirme || !reglages.aPermis) && (
          <div className="banner banner--essai">🧪 <strong>Mode essai</strong> : clients fictifs seulement, jusqu’à {reglages.aPermis ? '' : 'ton permis et '}l’accord de ta firme.</div>
        )}
        {perimee && (
          <div className="banner banner--info">
            <span>Une nouvelle version du CRM est prête. Enregistre ce que tu fais, puis recharge.</span>
            <button className="btn btn--primary" onClick={() => location.reload()}>Recharger</button>
          </div>
        )}
        {error && <div className="banner banner--error">{error}</div>}
        {needMailAuth && (
          <div className="banner banner--info">
            <span>
              Pour importer tes leads du formulaire automatiquement, autorise la lecture
              de tes courriels.
            </span>
            <a className="banner__link" href="/auth/login">Se reconnecter à Outlook →</a>
          </div>
        )}

        <div className="content">
          {loading ? (
            <div className="loading">Chargement…</div>
          ) : view === 'overview' ? (
            <Overview
              prenom={reglages.nom.split(' ')[0]}
              clients={clients}
              todos={todos}
              finances={finances}
              loadUpcoming={loadUpcoming}
              version={eventsVersion}
              onNavigate={setView}
              onOpenClient={setEditingClient}
              onNewClient={() => setEditingClient({})}
              rappels={rappels}
              onPrepare={setMessageFor}
              onDone={rappelFait}
              onOutlook={rappelOutlook}
              onToggleTodo={toggleTodo}
            />
          ) : view === 'pipeline' ? (
            <Board clients={filtered} onOpen={setEditingClient} onMove={moveClient} />
          ) : view === 'agenda' ? (
            <Agenda
              loadMonth={loadMonth}
              version={eventsVersion}
              outlook={outlook}
              onRefreshOutlook={refreshOutlook}
              onOpenEvent={ouvrirEvent}
              calendrier={calendrier}
              onReglages={() => setView('reglages')}
              onNewEvent={(date) => setEditingEvent({ date })}
              partners={partners}
              onContact={setContactFor}
              rappels={rappels}
              onOpenRappel={setMessageFor}
            />
          ) : view === 'todo' ? (
            <Todo
              todos={todos}
              onAdd={addTodo}
              onToggle={toggleTodo}
              onDelete={deleteTodo}
              loadUpcoming={loadUpcoming}
              version={eventsVersion}
              partners={partners}
              onContact={setContactFor}
              rappels={rappels}
              clients={clients}
              onOpenClient={setEditingClient}
              onPrepare={setMessageFor}
              onDone={rappelFait}
              onOutlook={rappelOutlook}
            />
          ) : view === 'agents' ? (
            <Agents
              brouillons={brouillons}
              clients={clients}
              partners={partners}
              onOpenPartner={setEditingPartner}
              reglages={reglages}
              onPreparer={preparerAgents}
              iaPrete={iaPrete}
              essai={!accordFirme || !reglages.aPermis}
              onLireAppel={api.lireAppel}
              onEnregistrerAppel={enregistrerAppel}
              propositions={propositions}
              onJeter={async (id) => setPropositions((await api.jeterProposition(id)).propositions)}
              onChange={majBrouillon}
              onUtilise={brouillonUtilise}
              onOpenClient={setEditingClient}
            />
          ) : view === 'finance' ? (
            <Finance finances={finances} onAdd={addFinance} onDelete={deleteFinance} />
          ) : view === 'contacts' ? (
            <Contacts clients={filtered} onOpen={setEditingClient} />
          ) : view === 'partners' ? (
            <Partners
              partners={partners}
              clients={clients}
              onOpen={setEditingPartner}
              onNew={() => setEditingPartner({})}
              onContact={setContactFor}
              onMove={movePartner}
            />
          ) : view === 'reglages' ? (
            <Settings reglages={reglages} onSave={saveReglages}>
              <CalendarLink
                calendrier={calendrier}
                onConnect={async (lien) => {
                  setCalendrier(await api.relierCalendrier(lien))
                  setEventsVersion((v) => v + 1)
                }}
                onDisconnect={async () => {
                  setCalendrier(await api.delierCalendrier())
                  setEventsVersion((v) => v + 1)
                }}
              />
              <TrialMode accordFirme={accordFirme} onChange={noterAccord} />
            </Settings>
          ) : (
            <Performance clients={clients} />
          )}
        </div>
      </div>

      {editingClient && (
        <ClientModal
          client={editingClient}
          partners={partners}
          onClose={() => setEditingClient(null)}
          onSave={saveClient}
          onCallNote={saveCallNote}
          onDelete={deleteClient}
        />
      )}
      {editingPartner && (
        <PartnerModal
          partner={editingPartner}
          clients={clients}
          onClose={() => setEditingPartner(null)}
          onSave={savePartner}
          onDelete={deletePartner}
          onOpenClient={(c) => {
            setEditingPartner(null)
            setEditingClient(c)
          }}
        />
      )}
      {editingEvent && (
        <EventModal
          event={editingEvent}
          clients={clients}
          connected={outlook.connected}
          onOutlook={calendrier.relie ? ouvrirRencontre : null}
          onClose={() => setEditingEvent(null)}
          onSave={saveEvent}
          onDelete={deleteEvent}
        />
      )}
      {renewalFor && (
        <RenewalPrompt
          client={renewalFor}
          onConfirm={(date) => saveRenewal(renewalFor, date)}
          onSkip={() => setRenewalFor(null)}
        />
      )}
      {lostFor && (
        <LostPrompt
          client={lostFor}
          onCancel={() => setLostFor(null)}
          onConfirm={async (raison) => {
            await moveClient(lostFor.id, 'perdu', raison)
            setLostFor(null)
          }}
        />
      )}
      {messageFor && (
        <MessageModal
          client={clients.find((c) => c.id === messageFor.clientId) || {}}
          rappel={messageFor}
          onClose={() => setMessageFor(null)}
          onDone={rappelFait}
          onOutlook={rappelOutlook}
          reglages={reglages}
        />
      )}
      {contactFor && (
        <ContactModal
          partner={contactFor}
          onClose={() => setContactFor(null)}
          onSave={logContact}
        />
      )}
      {toast && (
        <div className="toast" role="status" onClick={() => setToast('')}>
          {toast}
        </div>
      )}
    </div>
  )
}
