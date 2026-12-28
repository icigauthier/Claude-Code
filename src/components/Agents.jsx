import { useEffect, useState } from 'react'
import { AGENTS, TYPES, estBloque, lienEnvoi, peutEnvoyer, verifier } from '../agents.js'
import { PARTNER_INDUSTRY_MAP } from '../constants.js'
import { partagesADemander } from '../courtier.js'
import { fmtDate, todayISO } from '../format.js'
import Appels from './Appels.jsx'

const ONGLETS = [
  ['a_approuver', 'À approuver', 'Rien à approuver. Tes agents sont à jour.'],
  ['approuve', 'Prêts à envoyer', 'Les brouillons que tu approuves arrivent ici.'],
  ['historique', 'Historique', 'Aucune décision pour l’instant.'],
]
const dansOnglet = (b, o) => (o === 'historique' ? b.statut === 'refuse' || b.statut === 'utilise' : b.statut === o)

// Les agents préparent, tu décides. Rien n'est envoyé par le CRM.
export default function Agents({ brouillons, clients, partners, reglages, onPreparer, onChange, onUtilise, onOpenClient, onOpenPartner, iaPrete, essai, onLireAppel, onEnregistrerAppel, propositions, onJeter }) {
  const [appel, setAppel] = useState(false)
  const [onglet, setOnglet] = useState('a_approuver')
  const [enCours, setEnCours] = useState(true)
  const [info, setInfo] = useState('')

  async function lancer(manuel) {
    setEnCours(true)
    try {
      const n = await onPreparer()
      setInfo(n ? `${n} nouveau${n > 1 ? 'x' : ''} brouillon${n > 1 ? 's' : ''}` : manuel ? 'Rien de nouveau à préparer.' : '')
    } catch (e) {
      setInfo(e.message)
    } finally {
      setEnCours(false)
    }
  }
  // À l'ouverture de la page : les agents mettent leurs brouillons à jour.
  useEffect(() => {
    lancer(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const aDemander = partagesADemander(clients, partners, todayISO())
  const visibles = brouillons.filter((b) => dansOnglet(b, onglet))
  return (
    <div className="agents">
      <div className="agents__equipe">
        {AGENTS.map((a) => (
          <div key={a.key} className={`agent ${a.bientot ? 'agent--bientot' : ''}`}>
            <span className="agent__icone" aria-hidden="true">{a.icon}</span>
            <div>
              <strong>{a.nom}</strong>{a.bientot && <small className="agent__etat">Bientôt</small>}
              <p>{a.role}</p>
              {a.key === 'appels' && !appel && (
                <button type="button" className="btn btn--ghost agent__action" onClick={() => setAppel(true)}>Lire un appel</button>
              )}
            </div>
          </div>
        ))}
      </div>

      {appel && (
        <Appels
          proposition={appel.id ? appel : null} onJeter={onJeter}
          iaPrete={iaPrete} essai={essai} clients={clients} partners={partners}
          onLire={onLireAppel}
          onEnregistrer={async (x) => {
            await onEnregistrerAppel(x)
            setOnglet('a_approuver')
          }}
          onClose={() => setAppel(false)}
        />
      )}

      {!appel && propositions.length > 0 && (
        <section className="brouillon" aria-label="Fiches à vérifier">
          <h3>📥 Fiches d’appel à vérifier ({propositions.length})</h3>
          {propositions.map((p) => (
            <div key={p.id} className="depot">
              <span><strong>{p.fiche.nom}</strong> <small>{[p.fiche.projet, `reçue le ${fmtDate(p.recu)}`].filter(Boolean).join(' · ')}</small></span>
              <button type="button" className="btn btn--primary" onClick={() => setAppel(p)}>Vérifier</button>
            </div>
          ))}
        </section>
      )}

      {!appel && aDemander.length > 0 && (
        <p className="aide">
          🏡 Demande à ces clients si tu peux tenir leur courtier au courant, puis note la réponse dans leur fiche :{' '}
          {aDemander.map((c, i) => (
            <span key={c.id}>{i > 0 && ', '}<button type="button" className="ref-link" onClick={() => onOpenClient(c)}>{c.nom || 'Sans nom'}</button></span>
          ))}
        </p>
      )}

      <div className="agents__barre">
        <div className="onglets">
          {ONGLETS.map(([k, libelle]) => (
            <button key={k} type="button" className={onglet === k ? 'is-active' : ''} onClick={() => setOnglet(k)}>
              {libelle} ({brouillons.filter((b) => dansOnglet(b, k)).length})
            </button>
          ))}
        </div>
        <span role="status">{info}</span>
        <button type="button" className="btn btn--ghost" disabled={enCours} onClick={() => lancer(true)}>
          {enCours ? 'Préparation…' : 'Lancer les agents'}
        </button>
      </div>

      {visibles.length ? visibles.map((b) => (
        <Brouillon
          // Nouveau texte (refait par l'agent) = carte remise à neuf.
          key={b.id + b.origine}
          b={b}
          client={clients.find((c) => c.id === b.clientId)}
          partenaire={partners.find((p) => p.id === b.partnerId)}
          reglages={reglages}
          onChange={onChange}
          onUtilise={onUtilise}
          onOpenClient={onOpenClient}
          onOpenPartner={onOpenPartner}
        />
      )) : <p className="agents__vide">{enCours ? 'Préparation…' : ONGLETS.find(([k]) => k === onglet)[2]}</p>}
    </div>
  )
}

function Brouillon({ b, client, partenaire, reglages, onChange, onUtilise, onOpenClient, onOpenPartner }) {
  const [edition, setEdition] = useState(null) // { sujet, texte } pendant la modification
  const [occupe, setOccupe] = useState(false)
  const [info, setInfo] = useState('')
  const vu = edition || b
  const agent = AGENTS.find((a) => a.key === b.agent)
  const constats = verifier({ ...b, ...edition }, { client, partenaire, reglages })
  const ouvert = peutEnvoyer(b, reglages)
  const bloque = estBloque(constats)
  const fini = b.statut === 'refuse' || b.statut === 'utilise'
  const lien = b.statut === 'approuve' && ouvert ? lienEnvoi(b.partnerId ? partenaire : client, b.type, b.sujet, b.texte) : ''
  const texteCopie = b.type === 'courriel' ? `${b.sujet}\n\n${b.texte}` : b.texte

  async function faire(fn) {
    setOccupe(true)
    setInfo('')
    try {
      await fn()
    } catch (e) {
      setInfo(e.message)
    } finally {
      setOccupe(false)
    }
  }
  const decider = (statut) => faire(async () => {
    await onChange(b, { ...edition, statut })
    setEdition(null)
  })
  const enregistrer = () => faire(async () => {
    await onChange(b, edition)
    setEdition(null)
  })
  async function copier() {
    try {
      await navigator.clipboard.writeText(texteCopie)
      setInfo('Copié.')
    } catch {
      setInfo('Copie impossible : sélectionne le texte à la main.')
    }
  }

  return (
    <article className="brouillon">
      <header className="brouillon__tete">
        <span className="brouillon__agent">{agent?.icon} {agent?.nom} · {TYPES[b.type]}</span>
        {client && <button type="button" className="ref-link" onClick={() => onOpenClient(client)}>{client.nom || 'Sans nom'}</button>}
        {partenaire && <button type="button" className="ref-link" onClick={() => onOpenPartner(partenaire)}>{partenaire.nom || 'Sans nom'}</button>}
        {partenaire && <span className="brouillon__agent">{PARTNER_INDUSTRY_MAP[partenaire.industrie] || 'Autre'}</span>}
        <small>
          {b.statut === 'refuse' ? `Refusé le ${fmtDate(b.decideLe)}`
            : b.statut === 'utilise' ? `Terminé le ${fmtDate(b.decideLe)}`
              : b.modifie ? 'Modifié par toi' : ''}
        </small>
      </header>
      {b.refait && <p className="avis">Le dossier ou tes réglages ont changé : le message a été refait. Relis-le.</p>}
      {edition ? (
        <>
          {b.type !== 'texto' && (
            <label className="field">
              <span className="field__label">Objet</span>
              <input value={edition.sujet} maxLength={300} onChange={(e) => setEdition({ ...edition, sujet: e.target.value })} />
            </label>
          )}
          <label className="field">
            <span className="field__label">Message</span>
            <textarea rows={12} maxLength={10000} value={edition.texte} onChange={(e) => setEdition({ ...edition, texte: e.target.value })} />
          </label>
        </>
      ) : (
        <>
          {vu.sujet && <h3>{vu.sujet}</h3>}
          <pre>{vu.texte}</pre>
        </>
      )}

      {!fini && (
        <ul className="constats" aria-label="Vérification de conformité">
          {constats.length ? constats.map((x) => (
            <li key={x.texte} className={`constat constat--${x.niveau}`}>
              <strong>{x.niveau === 'bloque' ? 'À corriger' : 'À vérifier'}</strong> {x.texte}
            </li>
          )) : <li className="constat constat--ok"><strong>Conformité</strong> Rien à signaler par la vérification automatique.</li>}
        </ul>
      )}

      <footer className="brouillon__pied">
        <span role="status">{info}</span>
        {edition ? (
          <>
            <button type="button" className="btn btn--ghost" disabled={occupe} onClick={() => setEdition(null)}>Annuler</button>
            <button type="button" className="btn btn--ghost" disabled={occupe} onClick={enregistrer}>Enregistrer</button>
          </>
        ) : !fini && (
          <button type="button" className="btn btn--ghost" disabled={occupe} onClick={() => setEdition({ sujet: b.sujet, texte: b.texte })}>Modifier</button>
        )}
        {b.statut === 'a_approuver' && (
          <>
            {!edition && <button type="button" className="btn btn--ghost" disabled={occupe} onClick={() => decider('refuse')}>Refuser</button>}
            <button type="button" className="btn btn--primary" disabled={occupe || bloque} onClick={() => decider('approuve')}>Approuver</button>
          </>
        )}
        {b.statut === 'approuve' && !edition && (
          <>
            <button type="button" className="btn btn--ghost" disabled={bloque || !ouvert} onClick={copier}>Copier</button>
            <button type="button" className="btn btn--ghost" disabled={occupe || bloque} onClick={() => faire(() => onUtilise(b))}>
              {ouvert ? 'C’est envoyé' : 'Marquer fait (essai)'}
            </button>
            {lien && !bloque && <a className="btn btn--primary" href={lien}>{b.type === 'texto' ? 'Ouvrir le texto' : 'Ouvrir le courriel'}</a>}
          </>
        )}
        {b.statut === 'refuse' && (
          <button type="button" className="btn btn--ghost" disabled={occupe} onClick={() => decider('a_approuver')}>Remettre à approuver</button>
        )}
      </footer>
    </article>
  )
}
