import test from 'node:test'
import assert from 'node:assert/strict'
import { lireCalendrier, validerLien } from '../calendrier.js'
import { lienOutlook, lienRencontre, sansDoubles } from '../src/parcours.js'

const TZ = (nom, std, dst) => `BEGIN:VTIMEZONE
TZID:${nom}
BEGIN:STANDARD
DTSTART:16010101T020000
TZOFFSETFROM:${dst}
TZOFFSETTO:${std}
RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=1SU;BYMONTH=11
END:STANDARD
BEGIN:DAYLIGHT
DTSTART:16010101T020000
TZOFFSETFROM:${std}
TZOFFSETTO:${dst}
RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=2SU;BYMONTH=3
END:DAYLIGHT
END:VTIMEZONE
`
const EST = 'TZID=Eastern Standard Time'
const ev = (lignes) => `BEGIN:VEVENT\n${lignes.trim()}\nEND:VEVENT\n`
const cal = (...x) => ('BEGIN:VCALENDAR\nVERSION:2.0\n' + TZ('Eastern Standard Time', '-0500', '-0400') + TZ('Pacific Standard Time', '-0800', '-0700') + x.join('') + 'END:VCALENDAR\n').replace(/\n/g, '\r\n')
const vu = (texte, a, b) => lireCalendrier(texte, a, b).map((e) => `${e.date} ${e.heureDebut}-${e.heureFin} ${e.titre}`)

test('calendrier : heure locale, fuseaux, longues lignes', () => {
  const t = cal(
    ev(`UID:a\nSUMMARY:Notaire\\, si\n gnature\nLOCATION:Rockland\nDTSTART;${EST}:20260310T140000\nDTEND;${EST}:20260310T150000`),
    ev('UID:b\nSUMMARY:Vancouver\nDTSTART;TZID=Pacific Standard Time:20260310T090000\nDTEND;TZID=Pacific Standard Time:20260310T093000'),
    ev('UID:c\nSUMMARY:Soir UTC\nDTSTART:20260311T020000Z\nDTEND:20260311T023000Z'),
  )
  assert.deepEqual(vu(t, '2026-03-10', '2026-03-11'), [
    '2026-03-10 12:00-12:30 Vancouver', '2026-03-10 14:00-15:00 Notaire, signature', '2026-03-10 22:00-22:30 Soir UTC',
  ])
  assert.deepEqual(vu(t, '2026-03-11', '2026-03-12'), [])
})

test('calendrier : série, changement d’heure, occurrence retirée, déplacée, annulée', () => {
  const t = cal(
    ev(`UID:s\nSUMMARY:Équipe\nDTSTART;${EST}:20260223T090000\nDTEND;${EST}:20260223T100000\nRRULE:FREQ=WEEKLY;BYDAY=MO\nEXDATE;${EST}:20260302T090000`),
    ev(`UID:s\nSUMMARY:Équipe déplacée\nRECURRENCE-ID;${EST}:20260316T090000\nDTSTART;${EST}:20260317T110000\nDTEND;${EST}:20260317T120000`),
    ev(`UID:s\nSUMMARY:Équipe\nSTATUS:CANCELLED\nRECURRENCE-ID;${EST}:20260323T090000\nDTSTART;${EST}:20260323T090000\nDTEND;${EST}:20260323T100000`),
  )
  assert.deepEqual(vu(t, '2026-02-20', '2026-04-01'), [
    '2026-02-23 09:00-10:00 Équipe', '2026-03-09 09:00-10:00 Équipe', '2026-03-17 11:00-12:00 Équipe déplacée', '2026-03-30 09:00-10:00 Équipe',
  ])
  assert.equal(vu(t, '2030-07-01', '2030-08-01').length, 5, 'une série sans fin continue')
})

test('calendrier : toute la journée, plusieurs jours, ids uniques', () => {
  const t = cal(ev('UID:v\nSUMMARY:Vacances\nDTSTART;VALUE=DATE:20260309\nDTEND;VALUE=DATE:20260312'))
  assert.deepEqual(vu(t, '2026-03-10', '2026-04-01'), ['2026-03-10 - Vacances', '2026-03-11 - Vacances'])
  assert.equal(new Set(lireCalendrier(t, '2026-03-01', '2026-04-01').map((e) => e.id)).size, 3)
})

test('lien : seulement un lien ICS d’Outlook', () => {
  assert.equal(validerLien(' webcal://outlook.live.com/owa/calendar/x/calendar.ics '), 'https://outlook.live.com/owa/calendar/x/calendar.ics')
  assert.throws(() => validerLien('https://outlook.live.com/owa/calendar/x/index.html'), /HTML/)
  for (const x of ['', 'bonjour', 'http://outlook.live.com/x.ics', 'https://outlook.live.com.pirate.test/x.ics', 'https://localhost/x.ics', 'https://outlook.live.com:8080/x.ics']) {
    assert.throws(() => validerLien(x), undefined, x)
  }
})

test('relance ouverte dans Outlook : titre et date remplis, en retard = aujourd’hui', () => {
  const u = new URL(lienOutlook({ nom: 'Zoé & Fils', titre: 'Suivi', date: '2026-03-01' }, '2026-03-10', 'outlook.live.com'))
  assert.equal(u.hostname, 'outlook.live.com')
  assert.equal(u.searchParams.get('subject'), 'Relance CRM : Zoé & Fils — Suivi')
  assert.equal(u.searchParams.get('startdt'), '2026-03-10T09:00:00')
})

test('rencontre : Outlook s’ouvre remplie, sans les notes', () => {
  const ev = { titre: 'Café & suivi', date: '2026-03-10', heureDebut: '13:30', heureFin: '14:00', lieu: 'Bureau', notes: 'privé' }
  const lien = lienRencontre(ev, 'outlook.live.com')
  const q = new URL(lien).searchParams
  assert.deepEqual([q.get('subject'), q.get('startdt'), q.get('enddt'), q.get('location')], ['Café & suivi', '2026-03-10T13:30:00', '2026-03-10T14:00:00', 'Bureau'])
  assert.ok(!lien.includes('priv%C3%A9'))
  const fin = (x) => new URL(lienRencontre({ ...ev, ...x }, 'outlook.live.com')).searchParams.get('enddt')
  assert.equal(fin({ heureFin: '' }), '2026-03-10T14:30:00')
  assert.equal(fin({ heureDebut: '23:30', heureFin: '10:00' }), '2026-03-10T23:59:00')
  const jour = new URL(lienRencontre({ ...ev, heureDebut: '' }, 'outlook.live.com')).searchParams
  assert.deepEqual([jour.get('allday'), jour.get('startdt'), jour.get('enddt')], ['true', '2026-03-10', '2026-03-11'])
})

test('rencontre copiée dans Outlook : affichée une seule fois', () => {
  const a = { titre: 'Café', date: '2026-03-10', heureDebut: '13:30' }
  const autres = [{ ...a, heureDebut: '15:00' }, { ...a, titre: 'Dentiste' }]
  assert.deepEqual(sansDoubles([a], [{ ...a, titre: ' café ' }, ...autres]), autres)
  assert.equal(sansDoubles([a], [a, a]).length, 1)
})
