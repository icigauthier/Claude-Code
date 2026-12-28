# CRM iciGauthier

Un CRM local pour ton activité de courtier hypothécaire. **Tout reste sur ton
ordinateur** (privé, conforme à la Loi 25 / PIPEDA).

---

## ▶️ Démarrer le CRM

**Double-clique sur `CRM.cmd`.** La première fois, il installe ce qu'il faut
(connexion Internet requise, une à deux minutes).

- Une fenêtre noire s'ouvre (c'est le serveur — laisse-la ouverte).
- Ton navigateur ouvre le CRM tout seul sur `http://localhost:4321`.
- Pour arrêter : ferme la fenêtre noire.

*(Astuce : clic droit sur `CRM.cmd` → « Envoyer vers » → « Bureau
(créer un raccourci) » pour l'avoir sur ton bureau.)*

---

## 🗂️ Les sections (barre de gauche)

- **Vue d'ensemble** : à faire aujourd'hui, relances en retard, dossiers par
  étape, clients par source.
- **Pipeline** : glisse les fiches d'une colonne à l'autre (Nouveau → Appel fait →
  Documents → Soumis → Approuvé → Notaire → Client à vie). « Perdu » demande la
  raison. Clique une fiche pour l'ouvrir :
  - **Fiche** : coordonnées, projet, emprunteurs, partenaire référent, dates de
    condition, fin de terme, consentement. Jamais de NAS ni de numéro de compte.
  - **Notes d'appel** : colle ta note (date, statut, résumé, prochaine action,
    date de relance), vérifie, enregistre. L'historique est gardé.
  - **Documents** : demandé, reçu, vérifié. Les fichiers restent dans Finmo.
- **À faire** : relances calculées toutes seules à partir des dates. « Préparer »
  ouvre un brouillon ; **rien ne part sans toi**. « Envoyer à Outlook » copie la
  relance dans ton calendrier à 9 h, une seule fois ; « Fait » la retire. Elle part
  aussi si elle n'a plus lieu d'être (date changée, dossier perdu ou supprimé).
- **Réglages** : ton nom, titre, firme et numéro de permis. Ils servent dans les
  messages préparés.
- **Agenda** : calendrier mensuel. Clique un jour (ou « + Nouvelle rencontre »)
  pour ajouter une rencontre (titre, type, heure, client lié, lieu, notes).
  - **Sans connexion Outlook** : les rencontres restent dans le CRM ; le bouton
    « Ajouter à Outlook » télécharge un fichier `.ics` à ouvrir dans Outlook.
  - **Avec connexion Outlook** (voir plus bas) : l'agenda affiche ton **vrai
    calendrier Outlook** et les rencontres que tu crées vont **directement dans
    Outlook**.

## Les ratios (onglet « Calculs » d'une fiche)

ABD, ATD, paiement, prix maximal et scénarios pour l'achat d'une résidence à habiter. Un chiffre
manquant est listé « à demander », jamais supposé. C'est une estimation, pas une approbation. Les
règles (SCHL, BSIF) et leur date de vérification sont dans `src/ratios.js`, objet `REGLES`.

## La note au prêteur (onglet du même nom)

Brouillon gratuit, écrit par `src/notePreteur.js` à partir de la fiche et des calculs. Ce qui manque est
« à demander ». Tu le relis et le copies toi-même : rien n'est envoyé.

## Nouvelles au courtier immobilier (agent Courtiers)

Quand l'étape d'un dossier référé change, l'agent prépare un court message pour le partenaire de type
« Agent immobilier ». L'étape seulement, jamais un chiffre, et seulement si le client a dit oui dans sa
fiche. Le consentement vaut pour ce partenaire : s'il change, il faut le redemander.

## Un appel remplit tout

Une fiche d'appel remplit aussi les calculs, la source, le partenaire, la fin de terme et les conditions.
À l'enregistrement, le CRM ajoute la liste de documents et le brouillon de la note au prêteur (deux
cases à cocher). Un champ vide n'efface rien et une note déjà écrite n'est jamais remplacée.

## ✦ Les agents

Les agents préparent des brouillons quand tu ouvres la page **Agents**. Tu choisis
Approuver, Modifier ou Refuser. **Rien ne part tout seul** : approuver ne fait que
débloquer « Copier » et « Ouvrir le courriel ».

- **Relances** : un message pour chaque relance due.
- **Sans permis** (case dans Réglages) : aucun titre, firme ni numéro. Les messages
  aux clients se préparent pour l'essai, mais leur envoi reste fermé. Un message à un
  référent peut partir : il dit que tu n'as pas encore ton permis et ne demande aucun client.
- **Référents** : un message pour chaque partenaire à contacter ou à relancer (cinq premiers
  contacts à la fois). « C'est envoyé » note le contact et fixe la prochaine relance.
- **Conformité** : bloque un NAS, un permis manquant, une promesse d'approbation ou un
  taux chiffré. C'est une aide automatique, pas un avis de conformité.

- **Appels** : colle tes notes, Claude propose la fiche, tu corriges puis tu enregistres. Le
  courriel de suivi va dans « À approuver ». Il faut une clé API Claude (`ANTHROPIC_API_KEY`,
  payante à l'utilisation, 25 lectures par jour au maximum). Les notes brutes ne sont pas gardées.
- **Dépôt gratuit** : donne tes notes à Claude Code, il dépose la fiche et tu la vérifies dans
  Agents. Il faut `DEPOT_TOKEN` (24 caractères ou plus) dans Render. Ce jeton permet seulement
  de déposer une fiche à vérifier : ni lecture, ni modification.

Les autres agents sont des modèles et des règles : aucun frais. La bannière
« Mode essai » se retire dans **Réglages**, une fois l'accord écrit de ta firme reçu.

## 🔗 Voir ton calendrier Outlook (le plus simple)

**Réglages → Calendrier Outlook** : publie ton calendrier dans Outlook, copie le
lien **ICS** et colle-le. Ça marche avec un compte personnel.

- Lecture seule ; Outlook peut prendre quelques heures à montrer un changement.
- Nouvelle rencontre : « Enregistrer + Outlook » l'ouvre remplie dans Outlook, sans les notes.
  Tu cliques sur Enregistrer là-bas, et elle s'affiche une seule fois dans l'agenda.
- « Envoyer à Outlook » ouvre Outlook avec la relance remplie : tu cliques sur
  Enregistrer. « Fait » ne l'efface pas d'Outlook dans ce mode.
- Le lien donne accès à ton calendrier. Il est gardé dans
  `data/calendrier-lien.txt`, pas dans la sauvegarde téléchargée.

## 🔗 Connexion complète à Outlook (compte d'entreprise)

Microsoft exige d'inscrire une petite app (gratuite) pour autoriser l'accès à
ton calendrier. Étapes :

1. Va sur **entra.microsoft.com** → **Applications** → **Inscriptions
   d'applications** → **Nouvelle inscription**.
2. **Nom** : `CRM iciGauthier` (n'importe quoi). **Types de comptes** : choisis
   *« Comptes dans un annuaire organisationnel et comptes Microsoft personnels »*.
   Clique **Inscrire**.
3. Onglet **Authentification** → **Ajouter une plateforme** → **Applications
   mobiles et de bureau** → ajoute l'URI :
   `http://localhost:4321/auth/callback`. Plus bas, mets **« Autoriser les flux
   de client public »** à **Oui**. Enregistre.
4. Onglet **Autorisations d'API** → **Ajouter** → **Microsoft Graph** →
   **Autorisations déléguées** → coche **Calendars.ReadWrite** et **User.Read**.
5. Retourne sur **Vue d'ensemble** et copie l'**ID d'application (client)**.
6. Colle-le dans `crm/data/config.json` :
   ```json
   { "msClientId": "colle-l-id-ici", "timezone": "America/Toronto" }
   ```
7. **Redémarre le CRM**, va dans **Agenda** → **« Se connecter à Outlook »** →
   connecte-toi avec ton compte Microsoft et accepte. C'est fait ✅

Ensuite, tes rencontres du CRM apparaissent dans Outlook, et ton calendrier
Outlook s'affiche dans le CRM.
- **Contacts** : la liste complète de tes clients en tableau, avec recherche.
- **Partenaires** : tes prêteurs, notaires, courtiers immobiliers, références…
- **Performance** : tes indicateurs (volume financé, valeur du pipeline, taux de
  conversion, suivis à faire) + répartition du pipeline.

## 📥 Leads du formulaire du site

Le courriel du formulaire contient `LEADv1:` suivi d'un JSON encodé en base64url.
Champs lus par le CRM (tous facultatifs) :

| Champ | Exemple |
|---|---|
| `nom`, `courriel`, `telephone`, `ville`, `projet`, `echeancier`, `message`, `source` | comme avant |
| `province` | `"Ontario"` ou `"ON"` |
| `typeRevenu` | `"Salarié temps plein"`, `"Travailleur autonome"`… |
| `meilleurMoment` | `"En soirée"` |
| `consentementContact` | `true` ou `false` (aussi `"oui"` / `"non"`) |
| `consentementContactDate` | `"2026-03-08"` (sinon : date de réception) |

Sans réponse claire, le consentement reste « pas encore demandé ». Il est séparé
du consentement aux notes d'appel, que le formulaire ne remplit jamais.

Pour poser des questions sur tes données (« quels suivis cette semaine ? »,
« résume mes dossiers »…), utilise **l'application Claude** directement — le
fichier `crm/data/crm.json` est lisible par Claude Code.

---

## 🤖 Relié avec Claude

Toutes tes données sont dans un seul fichier :

> `crm/data/crm.json`

Claude (dans l'app Claude Code) peut **lire et modifier ce fichier**. Donc tu
peux lui demander, par exemple :

- « Voici un courriel de lead : [copier-coller]. Ajoute-le au CRM. »
- « Quels suivis j'ai à faire cette semaine ? »
- « Passe le dossier de Marie Tremblay à "Client à vie". »
- « Fais-moi un résumé de mes dossiers actifs. »

Après une modification faite par Claude, **rafraîchis** la page du CRM (ou clique
le bouton ↻) pour voir les changements.

⚠️ Idéalement, évite de modifier une fiche dans l'app **en même temps** que
Claude modifie le fichier, pour ne pas écraser un changement.

---

## 🧪 Essayer sans risque

Double-clique sur `DEMO.cmd` (ou `npm run demo`) : ça ouvre une copie avec 5 clients fictifs sur `http://localhost:4322`,
dans un dossier à part. `npm test` vérifie les règles et la conversion.

## 💾 Sauvegarde

Le bouton **⤓ Sauvegarde** télécharge tes clients, partenaires, tâches, agenda local
et finances (pas les factures jointes). Ce fichier contient des renseignements
privés : garde-le en lieu sûr.

Avant de passer aux nouvelles étapes, le CRM fait aussi une copie automatique,
`sauvegarde-avant-parcours-….json` (dans `data/`, ou dans la collection `kv` en
ligne). Si la copie échoue, rien n'est converti. Pour revenir en arrière : remets
ce fichier sous le nom `data/crm.json` et, pour la version en ligne, lance
`npm run upload-data`.

N'ouvre pas les mêmes données avec l'ancienne version du CRM après la conversion :
elle ne connaît pas les nouvelles étapes.

Ton fichier `data/crm.json` est ta base de données. Comme le dossier est dans
OneDrive, il est déjà sauvegardé dans le nuage. Tu peux aussi le copier ailleurs
de temps en temps.
