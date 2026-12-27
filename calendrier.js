// Calendrier Outlook par lien privé (ICS) : lecture seule, sans compte
// développeur Microsoft. Le lien donne accès au calendrier : il est gardé à
// part (ni dans crm.json, ni dans la sauvegarde) et jamais écrit au journal.
import ICAL from 'ical.js'
import { kvDel, kvGet, kvSet } from './storage.js'

const CLE = 'calendrier-lien.txt'
const HOTES = ['outlook.live.com', 'outlook.office365.com', 'outlook.office.com']
const FRAIS = 5 * 60 * 1000
const refus = (m) => Object.assign(new Error(m), { status: 400 })

function adresseSure(texte) {
  let u
  try {
    u = new URL(String(texte || '').trim().replace(/^webcals?:/i, 'https:'))
  } catch {
    throw refus('Ce n’est pas un lien complet. Copie le lien ICS au complet.')
  }
  if (u.protocol !== 'https:' || u.port || u.username || !HOTES.includes(u.hostname)) {
    throw refus('Ce lien ne vient pas d’Outlook. Il doit commencer par https://outlook.')
  }
  return u
}
export function validerLien(texte) {
  const u = adresseSure(texte)
  if (/\.html?$/i.test(u.pathname)) throw refus('C’est le lien HTML. Copie plutôt l’autre, le lien ICS.')
  if (!/\.ics$/i.test(u.pathname)) throw refus('Ce n’est pas le lien ICS : il doit finir par .ics')
  return u.href
}

async function telecharger(lien) {
  let u = adresseSure(lien)
  for (let i = 0; i < 4; i++) {
    // Redirections suivies à la main : on ne quitte jamais les sites d'Outlook.
    const r = await fetch(u.href, { redirect: 'manual', signal: AbortSignal.timeout(20000) })
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) {
      u = adresseSure(new URL(r.headers.get('location'), u).href)
      continue
    }
    if ([401, 403, 404, 410].includes(r.status)) throw refus('Outlook ne reconnaît plus ce lien. Publie ton calendrier de nouveau et recolle le lien.')
    if (!r.ok) throw new Error('Outlook a répondu ' + r.status)
    const texte = await r.text()
    if (!/^\s*BEGIN:VCALENDAR/i.test(texte.replace(/^\uFEFF/, ''))) throw refus('Outlook n’a pas renvoyé un calendrier. Vérifie que c’est bien le lien ICS.')
    return texte
  }
  throw new Error('trop de redirections')
}

/* ---------- Lecture ---------- */
const pad = (n) => String(n).padStart(2, '0')
const jourDe = (t) => `${t.year}-${pad(t.month)}-${pad(t.day)}`

// Date et heure à l'horloge de la personne, peu importe le fuseau de l'invitation.
function horloge(t, fuseau) {
  if (t.isDate) return { date: jourDe(t), heure: '' }
  if (t.zone === ICAL.Timezone.localTimezone) return { date: jourDe(t), heure: `${pad(t.hour)}:${pad(t.minute)}` }
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: fuseau, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(t.toJSDate()).map((x) => [x.type, x.value]),
  )
  return { date: `${p.year}-${p.month}-${p.day}`, heure: `${p.hour}:${p.minute}` }
}

// Rencontres entre debut (compris) et fin (exclue), en AAAA-MM-JJ.
export function lireCalendrier(texte, debut, fin, fuseau = 'America/Toronto') {
  const cal = new ICAL.Component(ICAL.parse(texte.replace(/^\uFEFF/, '')))
  for (const tz of cal.getAllSubcomponents('vtimezone')) ICAL.TimezoneService.register(tz)
  const tous = cal.getAllSubcomponents('vevent').map((v) => new ICAL.Event(v, { exceptions: [] }))
  // Occurrences modifiées d'une série : elles remplacent l'originale.
  const modifiees = new Set(
    tous.filter((e) => e.isRecurrenceException()).map((e) => `${e.uid}|${e.recurrenceId.toUnixTime()}`),
  )
  const out = []
  const ajouter = (e, de, a) => {
    if (String(e.component.getFirstPropertyValue('status') || '').toUpperCase() === 'CANCELLED') return
    const d = horloge(de, fuseau)
    const f = horloge(a, fuseau)
    const base = { titre: e.summary || '(sans titre)', lieu: e.location || '', notes: '', source: 'lien' }
    const mettre = (date, reste) => {
      if (date >= debut && date < fin) out.push({ id: `lien|${e.uid}|${date}|${reste.heureDebut}`, ...base, date, ...reste })
    }
    if (!de.isDate) return mettre(d.date, { heureDebut: d.heure, heureFin: f.date === d.date ? f.heure : '' })
    // Toute la journée : présent chaque jour (la date de fin est exclue).
    const t = de.clone()
    for (let i = 0; i < 400 && (i === 0 || jourDe(t) < f.date); i++, t.adjust(1, 0, 0, 0)) {
      mettre(jourDe(t), { heureDebut: '', heureFin: '' })
    }
  }
  for (const e of tous) {
    try {
      if (!e.startDate) continue
      if (!e.isRecurring()) {
        ajouter(e, e.startDate, e.endDate)
        continue
      }
      const it = e.iterator()
      for (let t, i = 0; i < 20000 && (t = it.next()); i++) {
        // Marge d'un jour : le fuseau peut décaler la date.
        const veille = t.clone()
        veille.adjust(-1, 0, 0, 0)
        if (jourDe(veille) >= fin) break
        if (modifiees.has(`${e.uid}|${t.toUnixTime()}`)) continue
        const o = e.getOccurrenceDetails(t)
        ajouter(e, o.startDate, o.endDate)
      }
    } catch (err) {
      console.error('Rencontre Outlook illisible, ignorée :', err.message)
    }
  }
  return out.sort((a, b) => (a.date + a.heureDebut).localeCompare(b.date + b.heureDebut))
}

/* ---------- Service ---------- */
let cache = { texte: '', luLe: 0, essaiLe: 0, erreur: '' }
let encours = null
let lus = { texte: null, parPeriode: new Map() } // évite de relire un gros calendrier à chaque écran
const vider = () => { cache = { texte: '', luLe: 0, essaiLe: 0, erreur: '' } }

const messageClair = (e) =>
  e.status === 400 ? e.message : 'Outlook ne répond pas. Vérifie ta connexion Internet.'

export async function etat() {
  const lien = await kvGet(CLE)
  // L'interface reçoit seulement l'adresse du site, jamais le lien.
  return lien ? { relie: true, hote: new URL(lien).hostname } : { relie: false }
}
export async function relier(texte) {
  const lien = validerLien(texte)
  let contenu
  try {
    contenu = await telecharger(lien)
    lireCalendrier(contenu, '2000-01-01', '2000-01-02')
  } catch (e) {
    throw refus(messageClair(e))
  }
  await kvSet(CLE, lien)
  cache = { texte: contenu, luLe: Date.now(), essaiLe: Date.now(), erreur: '' }
  return etat()
}
export async function delier() {
  await kvDel(CLE)
  vider()
}

export async function rencontres(debut, fin, fuseau, forcer = false) {
  const lien = await kvGet(CLE)
  if (!lien) return { rencontres: [], erreur: '', luLe: 0 }
  if (forcer || Date.now() - cache.essaiLe > (cache.erreur ? 60000 : FRAIS)) {
    encours ||= telecharger(lien)
      .then((texte) => { cache = { texte, luLe: Date.now(), essaiLe: Date.now(), erreur: '' } })
      // En panne : on garde la dernière copie lue, avec un avis.
      .catch((e) => { cache = { ...cache, essaiLe: Date.now(), erreur: messageClair(e) } })
      .finally(() => { encours = null })
    await encours
  }
  let liste = []
  try {
    if (lus.texte !== cache.texte) lus = { texte: cache.texte, parPeriode: new Map() }
    const periode = debut + fin
    if (cache.texte && !lus.parPeriode.has(periode)) {
      lus.parPeriode.set(periode, lireCalendrier(cache.texte, debut, fin, fuseau))
    }
    liste = lus.parPeriode.get(periode) || []
  } catch {
    cache.erreur = 'Le calendrier reçu d’Outlook est illisible.'
  }
  return { rencontres: liste, erreur: cache.erreur, luLe: cache.luLe }
}
