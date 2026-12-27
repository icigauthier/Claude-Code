import { useEffect, useMemo, useState } from 'react'
import { STAGES, EVENT_TYPE_MAP } from '../constants.js'
import { fmtMoney, fmtDate, todayISO } from '../format.js'
import { api } from '../api.js'
import { getReadSet } from '../newsRead.js'
import GlowCard from './GlowCard.jsx'
import RappelItem from './RappelItem.jsx'

export default function Overview({
  clients,
  todos,
  finances,
  loadUpcoming,
  version,
  onNavigate,
  onOpenClient,
  onNewClient,
  prenom,
  rappels,
  onOutlook,
  onPrepare,
  onDone,
  onToggleTodo,
}) {
  const [upcoming, setUpcoming] = useState([])
  const [news, setNews] = useState(null)
  const readSet = getReadSet()

  useEffect(() => {
    let cancel = false
    api
      .getNews()
      .then((d) => !cancel && setNews(d))
      .catch(() => !cancel && setNews({ items: [] }))
    return () => {
      cancel = true
    }
  }, [])

  useEffect(() => {
    let cancel = false
    Promise.resolve(loadUpcoming())
      .then((evts) => {
        if (!cancel)
          setUpcoming(
            (evts || [])
              .slice()
              .sort((a, b) =>
                (a.date + (a.heureDebut || '')).localeCompare(b.date + (b.heureDebut || '')),
              ),
          )
      })
      .catch(() => !cancel && setUpcoming([]))
    return () => {
      cancel = true
    }
  }, [loadUpcoming, version])

  // ---- Pipeline ----
  const pipeline = useMemo(() => {
    const counts = Object.fromEntries(STAGES.map((s) => [s.key, 0]))
    for (const c of clients) counts[c.statut] = (counts[c.statut] || 0) + 1
    const vie = counts.client_a_vie || 0
    const perdu = counts.perdu || 0
    return { counts, active: clients.length - vie - perdu, vie, perdu }
  }, [clients])

  // ---- Relances et tâches du jour ----
  const jour = todayISO()
  const clientById = Object.fromEntries(clients.map((c) => [c.id, c]))
  const datees = todos.filter((t) => !t.done && t.due)
  const duJour = {
    rappels: rappels.filter((r) => r.date === jour),
    todos: datees.filter((t) => t.due === jour),
    events: upcoming.filter((e) => e.date === jour),
  }
  const enRetard = {
    rappels: rappels.filter((r) => r.date < jour),
    todos: datees.filter((t) => t.due < jour),
  }
  const nbJour = duJour.rappels.length + duJour.todos.length + duJour.events.length
  const nbRetard = enRetard.rappels.length + enRetard.todos.length

  // ---- Clients par source ----
  const sources = useMemo(() => {
    const m = {}
    for (const c of clients) {
      const s = c.source || 'Non précisée'
      m[s] = (m[s] || 0) + 1
    }
    return Object.entries(m).sort((a, b) => b[1] - a[1])
  }, [clients])
  const maxSource = Math.max(1, ...sources.map(([, n]) => n))

  const liste = ({ rappels: rs, todos: ts, events: es = [] }) => (
    <ul className="rappels">
      {es.map((e) => (
        <li key={e.id} className="rappel">
          <span className="rappel__titre">🗓 {e.heureDebut} {e.titre || 'Sans titre'}</span>
        </li>
      ))}
      {rs.map((r) => (
        <RappelItem key={r.id} rappel={r} client={clientById[r.clientId]} onOpen={onOpenClient} onPrepare={onPrepare} onDone={onDone} onOutlook={onOutlook} />
      ))}
      {ts.map((t) => (
        <li key={t.id} className="rappel">
          <label className="case">
            <input type="checkbox" checked={false} onChange={() => onToggleTodo(t)} /> {t.text}
          </label>
          <small className="rappel__date">{fmtDate(t.due)}</small>
        </li>
      ))}
    </ul>
  )

  // ---- Finance (année en cours) ----
  const fin = useMemo(() => {
    const year = String(new Date().getFullYear())
    const rows = finances.filter((f) => (f.date || '').startsWith(year))
    const revenus = rows
      .filter((r) => r.type === 'revenu')
      .reduce((s, r) => s + (Number(r.montant) || 0), 0)
    const depenses = rows
      .filter((r) => r.type === 'depense')
      .reduce((s, r) => s + (Number(r.montant) || 0), 0)
    return { year, revenus, depenses, net: revenus - depenses }
  }, [finances])

  // ---- Renouvellements à venir ----
  const renewals = useMemo(() => {
    const today = todayISO()
    return clients
      .filter((c) => c.renouvellement && c.renouvellement >= today)
      .map((c) => {
        const days = Math.round(
          (new Date(c.renouvellement + 'T00:00:00') - new Date(today + 'T00:00:00')) /
            86400000,
        )
        return { ...c, _days: days, _soon: days <= 183 }
      })
      .sort((a, b) => a.renouvellement.localeCompare(b.renouvellement))
      .slice(0, 6)
  }, [clients])

  // ---- Nouvelles du jour ----
  const todayNews = useMemo(() => {
    const all = news?.items || []
    const td = new Date().toDateString()
    return all.filter((i) => i.date && new Date(i.date).toDateString() === td)
  }, [news])
  const newsShown = todayNews.length ? todayNews.slice(0, 6) : (news?.items || []).slice(0, 4)
  const unreadToday = todayNews.filter((i) => !readSet.has(i.link)).length

  const activeTodos = todos.filter((t) => !t.done)
  const maxCount = Math.max(1, ...STAGES.map((s) => pipeline.counts[s.key] || 0))
  const today = new Date().toLocaleDateString('fr-CA', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })

  return (
    <div className="overview">
      <div className="ov-hello">
        <h2>Bonjour {prenom} 👋</h2>
        <span className="ov-hello__date">{today}</span>
      </div>

      <div className="ov-grid">
        <GlowCard className="ov-card">
          <header className="ov-card__head">
            <h3>À faire aujourd’hui ({nbJour})</h3>
            <button className="ov-link" onClick={() => onNavigate('todo')}>Voir →</button>
          </header>
          {nbJour ? liste(duJour) : <p className="ov-empty">Rien pour aujourd’hui 🎉</p>}
        </GlowCard>

        <GlowCard className={`ov-card ${nbRetard ? 'ov-card--late' : ''}`}>
          <header className="ov-card__head">
            <h3>Relances en retard ({nbRetard})</h3>
            <button className="ov-link" onClick={() => onNavigate('todo')}>Voir →</button>
          </header>
          {nbRetard ? liste(enRetard) : <p className="ov-empty">Aucun retard 🎉</p>}
        </GlowCard>

        <GlowCard className="ov-card">
          <header className="ov-card__head">
            <h3>Dossiers par étape</h3>
            <div className="ov-head-actions">
              <button className="ov-link ov-link--btn" onClick={onNewClient}>+ Client</button>
              <button className="ov-link" onClick={() => onNavigate('pipeline')}>Voir →</button>
            </div>
          </header>
          <div className="ov-stats">
            {[[pipeline.active, 'Actifs'], [pipeline.vie, 'Clients à vie'], [pipeline.perdu, 'Perdus']].map(([n, l]) => (
              <div className="ov-stat" key={l}>
                <span className="ov-stat__num">{n}</span>
                <span className="ov-stat__lbl">{l}</span>
              </div>
            ))}
          </div>
          <div className="ov-bars">
            {STAGES.map((s) => (
              <Barre key={s.key} label={s.label} n={pipeline.counts[s.key] || 0} max={maxCount} color={s.color} />
            ))}
          </div>
        </GlowCard>

        <GlowCard className="ov-card">
          <header className="ov-card__head"><h3>Clients par source</h3></header>
          <div className="ov-bars">
            {sources.map(([nom, n]) => (
              <Barre key={nom} label={nom} n={n} max={maxSource} color="var(--gold-600)" />
            ))}
            {sources.length === 0 && <p className="ov-empty">Aucun client pour l’instant.</p>}
          </div>
        </GlowCard>

        {/* Agenda */}
        <GlowCard className="ov-card">
          <header className="ov-card__head">
            <h3>Agenda — à venir</h3>
            <button className="ov-link" onClick={() => onNavigate('agenda')}>
              Voir →
            </button>
          </header>
          <ul className="ov-list">
            {upcoming.slice(0, 5).map((e) => (
              <li key={e.id} className="ov-item">
                <span
                  className="ov-dot"
                  style={{
                    background:
                      EVENT_TYPE_MAP[e.type] ||
                      (e.source === 'outlook' ? '#0f6cbd' : '#6b6156'),
                  }}
                />
                <div className="ov-item__main">
                  <span className="ov-item__title">{e.titre || 'Sans titre'}</span>
                  <span className="ov-item__meta">
                    {fmtDate(e.date)}
                    {e.heureDebut ? ` · ${e.heureDebut}` : ''}
                  </span>
                </div>
              </li>
            ))}
            {upcoming.length === 0 && (
              <li className="ov-empty">Rien de prévu dans les 45 prochains jours.</li>
            )}
          </ul>
        </GlowCard>

        {/* À faire */}
        <GlowCard className="ov-card">
          <header className="ov-card__head">
            <h3>Mes tâches</h3>
            <button className="ov-link" onClick={() => onNavigate('todo')}>
              Voir →
            </button>
          </header>
          <div className="ov-stats ov-stats--single">
            <div className={`ov-stat ${activeTodos.length ? 'is-warn' : ''}`}>
              <span className="ov-stat__num">{activeTodos.length}</span>
              <span className="ov-stat__lbl">Tâches en cours</span>
            </div>
          </div>
          <ul className="ov-list">
            {activeTodos.slice(0, 5).map((t) => (
              <li key={t.id} className="ov-item">
                <span className="ov-check">○</span>
                <span className="ov-item__title">{t.text}</span>
              </li>
            ))}
            {activeTodos.length === 0 && (
              <li className="ov-empty">Aucune tâche en cours 🎉</li>
            )}
          </ul>
        </GlowCard>

        {/* Finance */}
        <GlowCard className="ov-card">
          <header className="ov-card__head">
            <h3>Finance — {fin.year}</h3>
            <button className="ov-link" onClick={() => onNavigate('finance')}>
              Voir →
            </button>
          </header>
          <div className="ov-stats">
            <div className="ov-stat">
              <span className="ov-stat__num" style={{ color: 'var(--pos)' }}>
                {fmtMoney(fin.revenus)}
              </span>
              <span className="ov-stat__lbl">Revenus</span>
            </div>
            <div className="ov-stat">
              <span className="ov-stat__num" style={{ color: 'var(--neg)' }}>
                {fmtMoney(fin.depenses)}
              </span>
              <span className="ov-stat__lbl">Dépenses</span>
            </div>
            <div className="ov-stat">
              <span
                className="ov-stat__num"
                style={{ color: fin.net < 0 ? 'var(--neg)' : 'var(--ink)' }}
              >
                {fmtMoney(fin.net)}
              </span>
              <span className="ov-stat__lbl">Net</span>
            </div>
          </div>
        </GlowCard>

        {/* Nouvelles du jour (pleine largeur) */}
        <GlowCard className="ov-card ov-card--wide">
          <header className="ov-card__head">
            <h3>
              Nouvelles du jour
              {todayNews.length > 0 && (
                <span className="ov-count">{unreadToday} non lue(s)</span>
              )}
            </h3>
            <button className="ov-link" onClick={() => onNavigate('news')}>
              Voir →
            </button>
          </header>
          {!news ? (
            <p className="ov-empty">Chargement des nouvelles…</p>
          ) : (
            <>
              {todayNews.length === 0 && (
                <p className="ov-news-note">
                  Rien de neuf aujourd’hui — dernières nouvelles :
                </p>
              )}
              <ul className="ov-list">
                {newsShown.map((it, i) => (
                  <li
                    key={(it.link || it.title) + i}
                    className={`ov-item ${readSet.has(it.link) ? 'is-read' : ''}`}
                  >
                    <span className="ov-dot" style={{ background: it.color }} />
                    <a
                      className="ov-news-link"
                      href={it.link || '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <span className="ov-item__title">{it.title}</span>
                      <span className="ov-item__meta">{it.source}</span>
                    </a>
                  </li>
                ))}
                {newsShown.length === 0 && (
                  <li className="ov-empty">Aucune nouvelle pour l’instant.</li>
                )}
              </ul>
            </>
          )}
        </GlowCard>

        {/* Renouvellements à venir (pleine largeur) */}
        <GlowCard className="ov-card ov-card--wide">
          <header className="ov-card__head">
            <h3>Renouvellements à venir</h3>
            <button className="ov-link" onClick={() => onNavigate('pipeline')}>
              Voir →
            </button>
          </header>
          <ul className="ov-list">
            {renewals.map((c) => (
              <li
                key={c.id}
                className="ov-item ov-item--click"
                onClick={() => onOpenClient && onOpenClient(c)}
              >
                <span className="ov-dot" style={{ background: '#8459b3' }} />
                <div className="ov-item__main">
                  <span className="ov-item__title">{c.nom || 'Sans nom'}</span>
                  <span className="ov-item__meta">
                    Renouvellement · {fmtDate(c.renouvellement)}
                  </span>
                </div>
                {c._soon && <span className="ov-badge-soon">À contacter</span>}
              </li>
            ))}
            {renewals.length === 0 && (
              <li className="ov-empty">
                Aucun renouvellement à l’horizon. Ils apparaissent ici dès qu’une fiche a une
                date de fin de terme.
              </li>
            )}
          </ul>
        </GlowCard>
      </div>
    </div>
  )
}

function Barre({ label, n, max, color }) {
  return (
    <div className="ov-bar-row">
      <span className="ov-bar-lbl">{label}</span>
      <div className="ov-bar-track">
        {n > 0 && (
          <div className="ov-bar-fill" style={{ width: `${(n / max) * 100}%`, background: color, minWidth: '1.4rem' }}>
            <span>{n}</span>
          </div>
        )}
      </div>
    </div>
  )
}
