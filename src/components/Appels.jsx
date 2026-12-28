import { useState } from 'react'
import { simplifier } from '../parcours.js'
import { ECHEANCIERS, PROJETS, PROVINCES, STAGES, TYPES_EMPLOI } from '../constants.js'

const CHAMPS = [
  ['nom', 'Nom'], ['telephone', 'Téléphone'], ['courriel', 'Courriel'],
  ['langue', 'Langue', [['francais', 'Français'], ['anglais', 'Anglais']]],
  ['province', 'Province', PROVINCES], ['ville', 'Ville'], ['projet', 'Projet', PROJETS], ['echeancier', 'Échéancier', ECHEANCIERS],
  ['prixVise', 'Prix visé ($)'], ['miseDeFonds', 'Mise de fonds ($)'], ['miseProvenance', 'Provenance de la mise de fonds'], ['dettes', 'Dettes'],
]
const ETAPES = STAGES.filter((s) => s.key !== 'perdu')
const rang = (k) => ETAPES.findIndex((s) => s.key === k)

function Champ({ libelle, valeur, choix, avant, type = 'text', onChange }) {
  const change = avant && valeur && String(avant) !== String(valeur)
  return (
    <label className="field">
      <span className="field__label">{libelle}</span>
      {choix ? (
        <select value={valeur} onChange={(e) => onChange(e.target.value)}>
          <option value="">— À demander —</option>
          {choix.map((c) => (Array.isArray(c) ? <option key={c[0]} value={c[0]}>{c[1]}</option> : <option key={c}>{c}</option>))}
        </select>
      ) : <input type={type} value={valeur} placeholder="À demander" onChange={(e) => onChange(e.target.value)} />}
      {change && <small className="aide">Remplace : {choix?.find((c) => c[0] === avant)?.[1] || avant}</small>}
    </label>
  )
}

const etapePour = (client) => (client && rang(client.statut) > rang('appel_fait') ? client.statut : 'appel_fait')
// Proposition de l'AI → formulaire à vérifier.
function formulaire(r, client) {
  const plus = [
    r.aDemander.length && `À demander : ${r.aDemander.join(' ')}`,
    r.aConfirmer.length && `À confirmer : ${r.aConfirmer.join(' ; ')}`,
  ].filter(Boolean)
  return { ...r, note: { ...r.note, statut: etapePour(client), resume: [r.note.resume, ...plus].join('\n\n') } }
}
// Même courriel ou même nom, et un seul choix possible : sinon « Nouveau client ».
function memeClient(fiche, clients) {
  const t = clients.filter((c) =>
    (fiche.courriel && c.courriel?.toLowerCase() === fiche.courriel.toLowerCase()) || simplifier(c.nom || '') === simplifier(fiche.nom))
  return t.length === 1 ? t[0] : undefined
}

// Coller des notes → Claude propose → tu corriges → tu enregistres.
export default function Appels({ iaPrete, essai, clients, onLire, onEnregistrer, onClose, proposition, onJeter }) {
  const [notes, setNotes] = useState('')
  const [clientId, setClientId] = useState(() => (proposition && memeClient(proposition.fiche, clients)?.id) || '')
  const [confirme, setConfirme] = useState(false)
  const [p, setP] = useState(() => proposition && formulaire(proposition, memeClient(proposition.fiche, clients)))
  const [occupe, setOccupe] = useState(false)
  const [err, setErr] = useState('')
  const client = clients.find((c) => c.id === clientId)

  async function faire(fn) {
    setOccupe(true)
    setErr('')
    try {
      await fn()
    } catch (e) {
      setErr(e.message)
    } finally {
      setOccupe(false)
    }
  }
  const lire = () => faire(async () => {
    setP(formulaire(await onLire({ texte: notes, confirme }), client))
  })
  const enregistrer = () => faire(async () => {
    await onEnregistrer({ clientId, fiche: p.fiche, note: p.note, suivi: p.suivi, propositionId: proposition?.id })
    onClose()
  })
  const fiche = (k, v) => setP((s) => ({ ...s, fiche: { ...s.fiche, [k]: v } }))
  const note = (k, v) => setP((s) => ({ ...s, note: { ...s.note, [k]: v } }))
  const emprunteur = (i, k, v) => fiche('emprunteurs', p.fiche.emprunteurs.map((e, j) => (j === i ? { ...e, [k]: v } : e)))

  const jeter = () => faire(async () => {
    if (!window.confirm('Jeter cette fiche ? Rien ne sera enregistré.')) return
    await onJeter(proposition.id)
    onClose()
  })
  const choisirClient = (id) => {
    setClientId(id)
    if (p) note('statut', etapePour(clients.find((c) => c.id === id)))
  }
  const choixClient = (
    <label className="field">
      <span className="field__label">Pour quel client ?</span>
      <select value={clientId} onChange={(e) => choisirClient(e.target.value)}>
        <option value="">Nouveau client</option>
        {clients.map((c) => <option key={c.id} value={c.id}>{c.nom || 'Sans nom'}</option>)}
      </select>
    </label>
  )

  return (
    <section className="brouillon appels" aria-label="Lire un appel">
      <header className="brouillon__tete">
        <h3>📞 {p ? 'Vérifie avant d’enregistrer' : 'Lire un appel'}</h3>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Fermer">✕</button>
      </header>

      {!p ? (
        <>
          {!iaPrete && <p className="avis">Il manque ta clé API Claude. L’agent Appels s’activera quand elle sera ajoutée dans Render.</p>}
          <label className="field">
            <span className="field__label">Notes ou transcription de l’appel</span>
            <textarea rows={10} maxLength={60000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Colle ici tes notes Granola…" />
          </label>
          {choixClient}
          <label className="case">
            <input type="checkbox" checked={confirme} onChange={(e) => setConfirme(e.target.checked)} />
            {essai ? 'Ce sont des notes fictives, sans vrai client' : 'Le client a accepté les notes d’appel et leur lecture par l’AI'}
          </label>
          <p className="aide">Les notes sont envoyées à Claude (Anthropic). Les NAS, comptes et cartes reconnus sont masqués avant. Le CRM ne garde pas les notes brutes.</p>
        </>
      ) : (
        <>
          {p.aConfirmer.length > 0 && <div className="avis"><strong>À confirmer</strong><ul>{p.aConfirmer.map((x) => <li key={x}>{x}</li>)}</ul></div>}
          {p.aDemander.length > 0 && <div className="avis avis--ok"><strong>À demander</strong><ul>{p.aDemander.map((x) => <li key={x}>{x}</li>)}</ul></div>}
          {proposition && choixClient}
          <div className="grid2">
            {CHAMPS.map(([k, libelle, choix]) => (
              <Champ key={k} libelle={libelle} choix={choix} valeur={p.fiche[k]} avant={client?.[k]} onChange={(v) => fiche(k, v)} />
            ))}
          </div>
          {p.fiche.emprunteurs.map((e, i) => (
            <div className="grid2" key={i}>
              <Champ libelle={`Emprunteur ${i + 1} : emploi`} choix={TYPES_EMPLOI} valeur={e.typeEmploi} avant={client?.emprunteurs?.[i]?.typeEmploi} onChange={(v) => emprunteur(i, 'typeEmploi', v)} />
              <Champ libelle={`Emprunteur ${i + 1} : revenu annuel ($)`} valeur={e.revenu} avant={client?.emprunteurs?.[i]?.revenu} onChange={(v) => emprunteur(i, 'revenu', v)} />
            </div>
          ))}
          <label className="field">
            <span className="field__label">Note d’appel</span>
            <textarea rows={7} value={p.note.resume} onChange={(e) => note('resume', e.target.value)} />
          </label>
          <div className="grid2">
            <Champ libelle="Date de l’appel" type="date" valeur={p.note.date} onChange={(v) => note('date', v)} />
            <Champ libelle="Étape" choix={ETAPES.map((s) => [s.key, s.label])} valeur={p.note.statut} onChange={(v) => note('statut', v)} />
            <Champ libelle="Prochaine action" valeur={p.note.prochaineAction} onChange={(v) => note('prochaineAction', v)} />
            <Champ libelle="Date de relance" type="date" valeur={p.note.relance} onChange={(v) => note('relance', v)} />
          </div>
          <p className="aide">
            {client ? `Les champs vides ne changent rien dans la fiche de ${client.nom}.` : 'Une nouvelle fiche sera créée.'}
            {p.suivi.texte ? ' Le courriel de suivi ira dans « À approuver ».' : ''}
            {p.cout > 0 && ` Coût de cette lecture : environ ${p.cout.toLocaleString('fr-CA', { minimumFractionDigits: 2, maximumFractionDigits: 3 })} $ US.`}
          </p>
        </>
      )}
      {err && <p className="avis" role="alert">{err}</p>}
      <footer className="brouillon__pied">
        {p ? (
          <>
            {proposition
              ? <button type="button" className="btn btn--ghost" disabled={occupe} onClick={jeter}>Jeter</button>
              : <button type="button" className="btn btn--ghost" disabled={occupe} onClick={() => setP(null)}>Revenir aux notes</button>}
            <button type="button" className="btn btn--primary" disabled={occupe || !p.fiche.nom.trim() || !p.note.resume.trim() || !p.note.statut || !p.note.date} onClick={enregistrer}>
              {occupe ? 'Enregistrement…' : 'Enregistrer la fiche'}
            </button>
          </>
        ) : (
          <button type="button" className="btn btn--primary" disabled={occupe || !iaPrete || !confirme || notes.trim().length < 40} onClick={lire}>
            {occupe ? 'Lecture en cours…' : 'Lire l’appel'}
          </button>
        )}
      </footer>
    </section>
  )
}
