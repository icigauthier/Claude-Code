import { useState } from 'react'
import { cocherDocument, documentsSuggeres } from '../parcours.js'
import { fmtDate, todayISO } from '../format.js'

const nouvelId = () => 'do_' + Math.random().toString(36).slice(2, 10)
const ETATS = [['demande', 'Demandé'], ['recu', 'Reçu'], ['verifie', 'Vérifié']]

// Statut seulement : aucun fichier ici, ils restent dans Finmo.
export default function DocumentsList({ client, onChange }) {
  const [nom, setNom] = useState('')
  const docs = client.documents || []
  const today = todayISO()
  const creer = (n) => ({ id: nouvelId(), nom: n, demande: false, recu: false, verifie: false })
  const suggestions = documentsSuggeres(client).filter((s) => !docs.some((d) => d.nom === s))

  function ajouter() {
    const v = nom.trim()
    if (!v) return
    onChange([...docs, creer(v)])
    setNom('')
  }

  return (
    <section>
      <p className="aide">Coche le statut seulement. Les fichiers restent dans Finmo, et la liste finale dépend du prêteur.</p>
      <div className="ligne-boutons">
        {suggestions.length > 0 && (
          <button type="button" className="btn btn--ghost" onClick={() => onChange([...docs, ...suggestions.map(creer)])}>
            + Liste suggérée ({suggestions.length})
          </button>
        )}
        {docs.some((d) => !d.demande) && (
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => onChange(docs.map((d) => (d.demande ? d : cocherDocument(d, 'demande', true, today))))}
          >
            Tout marquer demandé
          </button>
        )}
      </div>
      {docs.length > 0 && (
        <table className="docs">
          <thead>
            <tr><th>Document</th>{ETATS.map(([k, l]) => <th key={k}>{l}</th>)}<th /></tr>
          </thead>
          <tbody>
            {docs.map((d) => (
              <tr key={d.id}>
                <td>
                  {d.nom}
                  {d.demande && !d.recu && d.demandeLe && <small> · demandé le {fmtDate(d.demandeLe)}</small>}
                </td>
                {ETATS.map(([k, l]) => (
                  <td key={k}>
                    <input
                      type="checkbox"
                      aria-label={`${d.nom} : ${l}`}
                      checked={!!d[k]}
                      onChange={(e) =>
                        onChange(docs.map((x) => (x.id === d.id ? cocherDocument(x, k, e.target.checked, today) : x)))
                      }
                    />
                  </td>
                ))}
                <td>
                  <button type="button" className="icon-btn" aria-label={`Retirer ${d.nom}`} onClick={() => onChange(docs.filter((x) => x.id !== d.id))}>✕</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="ligne-boutons">
        <input
          className="champ"
          placeholder="Autre document…"
          aria-label="Autre document"
          value={nom}
          onChange={(e) => setNom(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              ajouter()
            }
          }}
        />
        <button type="button" className="btn btn--ghost" onClick={ajouter}>Ajouter</button>
      </div>
    </section>
  )
}
