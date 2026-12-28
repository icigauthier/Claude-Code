import { useEffect, useState } from 'react'
import {
  STAGES, STAGE_MAP, PROJETS, ECHEANCIERS, SOURCES, PROVINCES, TYPES_EMPLOI, PROVENANCES,
  PARTNER_LANGUES, RAISONS_PERDU,
} from '../constants.js'
import { reponsePartage } from '../courtier.js'
import { appliquerNote } from '../parcours.js'
import { fmtDate, fmtMoney, todayISO } from '../format.js'
import CallNote from './CallNote.jsx'
import DocumentsList from './DocumentsList.jsx'
import NotePreteur from './NotePreteur.jsx'
import Ratios from './Ratios.jsx'

const EMPTY = {
  nom: '', courriel: '', telephone: '', langue: 'francais', province: '', ville: '',
  statut: 'nouveau', raisonPerdu: '', projet: '', echeancier: '',
  prixVise: '', miseDeFonds: '', miseProvenance: '', emprunteurs: [], dettes: '',
  source: '', source_partner_id: '', renouvellement: '', dateCloture: '',
  consentementNotes: '', consentementDate: '',
  consentementPartenaire: '', consentementPartenaireDate: '', consentementPartenairePour: '',
  meilleurMoment: '', consentementContact: '', consentementContactDate: '',
  dossierFinmo: '', prochaineAction: '', prochainSuivi: '',
  documents: [], conditions: [], notes: [], calcul: {}, notePreteur: '',
}
const EMPRUNTEUR = { nom: '', typeEmploi: '', revenu: '' }
const nouvelId = (p) => p + Math.random().toString(36).slice(2, 10)

const versFiche = (client) => ({
  ...EMPTY,
  ...client,
  emprunteurs: [0, 1].map((i) => ({ ...EMPRUNTEUR, ...client.emprunteurs?.[i] })),
})

export default function ClientModal({ client, partners, onClose, onSave, onCallNote, onDelete }) {
  const isNew = !client.id
  const [base, setBase] = useState(() => versFiche(client))
  const [f, setF] = useState(base)
  const [onglet, setOnglet] = useState('fiche')
  const [noteDraft, setNoteDraft] = useState('')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')

  const change = Object.keys(EMPTY).filter((k) => JSON.stringify(f[k]) !== JSON.stringify(base[k]))
  const sale = change.length > 0

  function fermer() {
    if (!sale || confirm('Fermer sans enregistrer tes changements ?')) onClose()
  }

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && fermer()
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  })

  const maj = (patch) => setF((s) => ({ ...s, ...patch }))
  const set = (k) => (e) => maj({ [k]: e.target.value })
  const setEmp = (i, k) => (e) =>
    maj({ emprunteurs: f.emprunteurs.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)) })
  const setCond = (id, patch) =>
    maj({ conditions: f.conditions.map((c) => (c.id === id ? { ...c, ...patch } : c)) })

  function addNote() {
    const text = noteDraft.trim()
    if (!text) return
    maj({ notes: [{ date: todayISO(), text }, ...(f.notes || [])] })
    setNoteDraft('')
  }

  // Note d'appel : enregistrée tout de suite si la fiche existe. Les autres
  // champs modifiés mais pas encore enregistrés restent à l'écran.
  async function saveCallNote(note) {
    if (isNew) {
      setF((s) => appliquerNote(s, { ...note, id: nouvelId('no_') }))
      return
    }
    const saved = await onCallNote(client, note)
    const frais = versFiche(saved)
    const deLaNote = ['statut', 'raisonPerdu', 'prochaineAction', 'prochainSuivi', 'dateCloture']
    setF((s) => {
      const next = { ...s }
      for (const k of deLaNote) next[k] = frais[k]
      // Garde les notes libres ajoutées à l'écran mais pas encore enregistrées.
      const enAttente = s.notes.slice(0, s.notes.length - base.notes.length)
      next.notes = [...enAttente, ...frais.notes]
      return next
    })
    setBase(frais)
  }

  async function submit(e) {
    e.preventDefault()
    if (f.statut === 'perdu' && !f.raisonPerdu) {
      setOnglet('fiche')
      setErr('Indique la raison de la perte.')
      return
    }
    setSaving(true)
    setErr('')
    try {
      // Seulement ce qui a changé : n'écrase pas ce qui a bougé ailleurs.
      await onSave(isNew ? Object.fromEntries(Object.keys(EMPTY).map((k) => [k, f[k]])) : Object.fromEntries(change.map((k) => [k, f[k]])))
    } catch (e2) {
      setErr(e2.message)
    } finally {
      setSaving(false)
    }
  }

  const courtier = (partners || []).find((p) => p.id === f.source_partner_id && p.industrie === 'agent_immo')
  const recus = f.documents.filter((d) => d.recu).length

  return (
    <div className="overlay" onClick={fermer}>
      <div className="sheet sheet--lg" role="dialog" aria-label="Fiche client" onClick={(e) => e.stopPropagation()}>
        <header className="sheet__head">
          <h2>{isNew ? 'Nouveau client' : f.nom || 'Fiche client'}</h2>
          <button className="icon-btn" onClick={fermer} aria-label="Fermer">✕</button>
        </header>

        <form className="sheet__body" onSubmit={submit}>
          <div className="onglets">
            {[
              ['fiche', 'Fiche'],
              ['calculs', 'Calculs'],
              ['notes', `Notes d’appel (${f.notes.length})`],
              ['documents', `Documents (${recus}/${f.documents.length})`],
              ['preteur', 'Note au prêteur'],
            ].map(([k, l]) => (
              <button key={k} type="button" className={onglet === k ? 'is-active' : ''} onClick={() => setOnglet(k)}>{l}</button>
            ))}
          </div>

          {onglet === 'fiche' && (
            <>
              <div className="grid2">
                <Field label="Nom complet"><input value={f.nom} onChange={set('nom')} autoFocus /></Field>
                <Field label="Étape">
                  <select value={f.statut} onChange={set('statut')}>
                    {STAGES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                  </select>
                </Field>
              </div>
              {f.statut === 'perdu' && (
                <Field label="Raison de la perte">
                  <Choix value={f.raisonPerdu} onChange={set('raisonPerdu')} options={RAISONS_PERDU} />
                </Field>
              )}
              <div className="grid2">
                <Field label="Téléphone"><input type="tel" value={f.telephone} onChange={set('telephone')} /></Field>
                <Field label="Courriel"><input type="email" value={f.courriel} onChange={set('courriel')} /></Field>
              </div>
              <Field label="Meilleur moment pour appeler"><input value={f.meilleurMoment} onChange={set('meilleurMoment')} placeholder="Ex. : en soirée, après 18 h" /></Field>
              <div className="grid3">
                <Field label="Langue">
                  <select value={f.langue} onChange={set('langue')}>
                    {PARTNER_LANGUES.map((l) => <option key={l.key} value={l.key}>{l.label}</option>)}
                  </select>
                </Field>
                <Field label="Province"><Choix value={f.province} onChange={set('province')} options={PROVINCES} /></Field>
                <Field label="Ville / région"><input value={f.ville} onChange={set('ville')} /></Field>
              </div>

              <h3 className="section-fiche">Projet</h3>
              <div className="grid2">
                <Field label="Type de projet"><Choix value={f.projet} onChange={set('projet')} options={PROJETS} /></Field>
                <Field label="Échéancier"><Choix value={f.echeancier} onChange={set('echeancier')} options={ECHEANCIERS} /></Field>
              </div>
              <div className="grid3">
                <Field label="Prix visé"><Montant value={f.prixVise} onChange={(v) => maj({ prixVise: v })} /></Field>
                <Field label="Mise de fonds"><Montant value={f.miseDeFonds} onChange={(v) => maj({ miseDeFonds: v })} /></Field>
                <Field label="Provenance de la mise">
                  <input list="provenances" value={f.miseProvenance} onChange={set('miseProvenance')} placeholder="Ex. : épargne + don" />
                  <datalist id="provenances">{PROVENANCES.map((p) => <option key={p} value={p} />)}</datalist>
                </Field>
              </div>

              <h3 className="section-fiche">Emprunteurs</h3>
              {f.emprunteurs.map((x, i) => (
                <div className="grid3" key={i}>
                  <Field label={`Emprunteur ${i + 1}`}>
                    <input
                      value={x.nom}
                      onChange={setEmp(i, 'nom')}
                      placeholder={i === 0 ? f.nom || 'Nom' : 'Nom (au besoin)'}
                    />
                  </Field>
                  <Field label="Type d’emploi ou de revenu"><Choix value={x.typeEmploi} onChange={setEmp(i, 'typeEmploi')} options={TYPES_EMPLOI} /></Field>
                  <Field label="Revenu annuel">
                    <Montant
                      value={x.revenu}
                      onChange={(v) => setEmp(i, 'revenu')({ target: { value: v } })}
                    />
                  </Field>
                </div>
              ))}
              <Field label="Dettes et paiements mensuels">
                <textarea rows={2} value={f.dettes} onChange={set('dettes')} placeholder="Ex. : auto 420 $/mois, carte 1 500 $. Jamais de numéro de compte." />
              </Field>

              <h3 className="section-fiche">Provenance du client</h3>
              <div className="grid2">
                <Field label="Source"><Choix value={f.source} onChange={set('source')} options={SOURCES} /></Field>
                <Field label="Référé par (partenaire)">
                  <select value={f.source_partner_id || ''} onChange={set('source_partner_id')}>
                    <option value="">— Aucun —</option>
                    {(partners || []).map((p) => <option key={p.id} value={p.id}>{p.nom || 'Sans nom'}</option>)}
                  </select>
                </Field>
              </div>

              <h3 className="section-fiche">Suivi et dates</h3>
              <div className="grid2">
                <Field label="Prochaine action"><input value={f.prochaineAction} onChange={set('prochaineAction')} /></Field>
                <Field label="Date de relance"><input type="date" value={f.prochainSuivi || ''} onChange={set('prochainSuivi')} /></Field>
              </div>
              <div className="grid3">
                <Field label="Fin de terme"><input type="date" value={f.renouvellement || ''} onChange={set('renouvellement')} /></Field>
                <Field label="Clôture (client à vie)"><input type="date" value={f.dateCloture || ''} onChange={set('dateCloture')} /></Field>
                <Field label="Dossier Finmo"><input value={f.dossierFinmo} onChange={set('dossierFinmo')} placeholder="# ou lien" /></Field>
              </div>

              <div className="conditions">
                <span className="field__label">Conditions à remplir (rappel 7 jours avant, une fois approuvé)</span>
                {f.conditions.map((c) => (
                  <div className="condition" key={c.id}>
                    <input className="champ" aria-label="Nom de la condition" placeholder="Ex. : financement, évaluation" value={c.nom} onChange={(e) => setCond(c.id, { nom: e.target.value })} />
                    <input className="champ" aria-label="Date de la condition" type="date" value={c.date} onChange={(e) => setCond(c.id, { date: e.target.value })} />
                    <label className="case"><input type="checkbox" checked={!!c.remplie} onChange={(e) => setCond(c.id, { remplie: e.target.checked })} /> Remplie</label>
                    <button type="button" className="icon-btn" aria-label="Retirer la condition" onClick={() => maj({ conditions: f.conditions.filter((x) => x.id !== c.id) })}>✕</button>
                  </div>
                ))}
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => maj({ conditions: [...f.conditions, { id: nouvelId('co_'), nom: '', date: '', remplie: false, ajouteeLe: todayISO() }] })}
                >
                  + Condition
                </button>
              </div>

              <h3 className="section-fiche">Consentement à être contacté</h3>
              <Consentement f={f} maj={maj} champ="consentementContact" champDate="consentementContactDate" />
              {courtier && (
                <>
                  <h3 className="section-fiche">Consentement à tenir {courtier.nom || 'son courtier'} au courant</h3>
                  <p className="aide">Demande au client : « Puis-je dire à ton courtier où en est ton dossier ? » Aucun chiffre n’est partagé.</p>
                  <Consentement
                    f={{ ...f, consentementPartenaire: reponsePartage(f), consentementPartenaireDate: reponsePartage(f) ? f.consentementPartenaireDate : '' }}
                    maj={(x) => maj({ ...x, consentementPartenairePour: f.source_partner_id })}
                    champ="consentementPartenaire" champDate="consentementPartenaireDate"
                  />
                </>
              )}
              <h3 className="section-fiche">Consentement aux notes d’appel</h3>
              <Consentement f={f} maj={maj} champ="consentementNotes" champDate="consentementDate" />
            </>
          )}

          {onglet === 'calculs' && <Ratios f={f} maj={maj} Montant={Montant} />}

          {onglet === 'notes' && (
            <>
              <CallNote consentement={f.consentementNotes} onSave={saveCallNote} />
              <div className="notes">
                <label className="field__label" htmlFor="note-libre">Ou une note rapide</label>
                <div className="notes__add">
                  <textarea id="note-libre" rows={2} placeholder="Courriel, mise à jour…" value={noteDraft} onChange={(e) => setNoteDraft(e.target.value)} />
                  <button type="button" className="btn btn--ghost" onClick={addNote}>Ajouter</button>
                </div>
                <ul className="notes__list">
                  {f.notes.map((n, i) => (
                    <li key={n.id || i}>
                      <span className="notes__date">{fmtDate(n.date)}</span>
                      <div className="note-corps">
                        {n.statut && <strong>{STAGE_MAP[n.statut]?.label || n.statut}</strong>}
                        <span>{n.text}</span>
                        {n.prochaineAction && <small>Prochaine action : {n.prochaineAction}</small>}
                        {n.relance && <small>Relance : {fmtDate(n.relance)}</small>}
                      </div>
                    </li>
                  ))}
                  {f.notes.length === 0 && <li className="notes__empty">Aucune note pour l’instant.</li>}
                </ul>
              </div>
            </>
          )}

          {onglet === 'documents' && <DocumentsList client={f} onChange={(documents) => maj({ documents })} />}

          {onglet === 'preteur' && <NotePreteur f={f} maj={maj} />}

          {err && <p className="avis" role="alert">{err}</p>}
          <footer className="sheet__foot">
            {!isNew && (
              <button
                type="button"
                className="btn btn--danger"
                onClick={() => {
                  if (confirm('Supprimer cette fiche définitivement ?')) onDelete(client.id)
                }}
              >
                Supprimer
              </button>
            )}
            <div className="sheet__foot-right">
              {sale && !isNew && <small className="aide">Changements non enregistrés</small>}
              <button type="button" className="btn btn--ghost" onClick={fermer}>Fermer</button>
              <button className="btn btn--primary" disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button>
            </div>
          </footer>
        </form>
      </div>
    </div>
  )
}

function Field({ label, children }) {
  return (
    <label className="field">
      <span className="field__label">{label}</span>
      {children}
    </label>
  )
}

// Une réponse et sa date. Chaque consentement a ses propres champs.
function Consentement({ f, maj, champ, champDate }) {
  return (
    <div className="grid2">
      <Field label="Consentement">
        <select
          value={f[champ]}
          onChange={(e) => maj({ [champ]: e.target.value, [champDate]: e.target.value ? todayISO() : '' })}
        >
          <option value="">— Pas encore demandé —</option>
          <option value="oui">Oui</option>
          <option value="non">Non</option>
        </select>
      </Field>
      <Field label="Date de la réponse">
        <input type="date" value={f[champDate]} onChange={(e) => maj({ [champDate]: e.target.value })} required={!!f[champ]} disabled={!f[champ]} />
      </Field>
    </div>
  )
}

// Liste de choix qui garde aussi une ancienne valeur absente de la liste.
function Choix({ value, onChange, options }) {
  return (
    <select value={value || ''} onChange={onChange}>
      <option value="">—</option>
      {value && !options.includes(value) && <option>{value}</option>}
      {options.map((o) => <option key={o}>{o}</option>)}
    </select>
  )
}

// Montant : chiffres seulement, affiché en dollars quand on quitte le champ.
function Montant({ value, onChange }) {
  const [actif, setActif] = useState(false)
  return (
    <input
      inputMode="numeric"
      value={actif || !value ? value || '' : fmtMoney(value)}
      onFocus={() => setActif(true)}
      onBlur={() => setActif(false)}
      onChange={(e) => onChange(e.target.value.replace(/[.,]\d{0,2}$/, '').replace(/\D/g, '').slice(0, 8))}
      placeholder="$"
    />
  )
}
