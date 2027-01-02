# Sources de données : vérification de l'étape 0

Vérifié le 2 janvier 2027. « À confirmer » veut dire que l'information n'a pas été trouvée ou pas pu être lue sur le site officiel. Ce document résume des conditions publiques, ce n'est pas un avis juridique.

**Comment lire « Lu » :** « directement » = page ou fichier officiel ouvert pendant la vérification. « Par recherche » = extrait vu dans un moteur de recherche seulement, à relire avant de s'y fier.

Les pages web des tableaux de Statistique Canada refusent les visites automatisées. Leurs titres, dates et géographies viennent donc du service web officiel du même organisme, qui fonctionne. Les liens s'ouvrent normalement dans un navigateur (non testé d'ici).

## Résumé

| Donnée du plan | Source | Verdict |
|---|---|---|
| Ventes au Québec, par région | Registre foncier du Québec | ✅ Oui, avec mention de la source |
| Mises en chantier | SCHL, par Statistique Canada | ✅ Oui, provinces et grands centres |
| Loyers et inoccupation | SCHL, par Statistique Canada | ✅ Oui, par ville, **pas par région administrative** |
| Prix des logements neufs | Statistique Canada | ✅ Oui, mais c'est un **indice**, pas un prix en dollars |
| Population, revenus | Statistique Canada | ✅ Oui |
| Taux directeur, taux préférentiel | Banque du Canada | ✅ Oui |
| Taux hypothécaires affichés et moyens | Banque du Canada | ✅ Oui, mais ce ne sont pas les « meilleurs taux » |
| Valeur foncière au Québec | Gouvernement du Québec (MAMH) | 🟡 Données ouvertes, méthode à valider |
| Limites des régions du Québec | Données Québec | ✅ Oui |
| Limites des provinces | Statistique Canada | 🟡 À confirmer |
| Obligation du Canada 5 ans | Banque du Canada / CanDeal | 🔒 Permission de CanDeal |
| Prix médian et ventes, Québec | APCIQ / Centris | 🔒 Permission écrite |
| Prix et ventes, Canada | ACI (CREA) | 🔒 Permission écrite |
| Meilleurs taux hypothécaires | Ratehub et comparateurs | ❌ Non |

---

## ✅ Utilisables

### 1. Registre foncier du Québec : ventes par région

- **Republier :** oui. Licence CC-BY 4.0, usage commercial inclus. Il faut indiquer que les données viennent du Registre foncier du Québec. Lu directement.
- **Conditions :** [page officielle](https://www.quebec.ca/habitation-territoire/information-fonciere/statistiques-marche-immobilier), [fiche Données Québec](https://www.donneesquebec.ca/recherche/dataset/statistiques-du-registre-foncier-du-quebec-sur-le-marche-immobilier), [licences](https://www.donneesquebec.ca/licence/)
- **Accès automatique :** oui. Fichiers CSV et [API de Données Québec](https://www.donneesquebec.ca/recherche/api/3/action/package_show?id=statistiques-du-registre-foncier-du-quebec-sur-le-marche-immobilier). Testé.
- **Détail :** Québec et régions administratives. Pas de villes.
- **Fréquence :** mensuelle. Dernier mois : novembre 2026, publié le 14 décembre 2026.
- **Première année :** 2021 (janvier) dans le fichier des ventes.
- **Contenu :** nombre de ventes en 3 tranches (moins de 250 000 $, 250 000 $ à 500 000 $, plus de 500 000 $), transferts, hypothèques, actes de difficulté financière.

Limites à afficher :
- **Aucun prix moyen ni médian.** On ne doit pas en calculer un à partir des tranches.
- **Pas de région 10.** Le Nord-du-Québec est réparti dans les régions 02, 08 et 09. Il doit afficher « donnée non disponible ».
- Toutes les propriétés sont confondues, et les régions suivent les circonscriptions foncières. Ces chiffres ne sont pas comparables à ceux de l'APCIQ.
- Le bouton « 10 ans » sera désactivé : « données depuis 2021 ».

### 2. SCHL : mises en chantier, loyers, inoccupation

- **Republier :** oui. L'entente permet de reproduire, publier et même vendre l'information. Lu directement.
- **Conditions :** [entente de licence de la SCHL](https://www.cmhc-schl.gc.ca/info-schl/conditions-dutilisation/entente-de-licence-avec-la-schl-pour-lutilisation-de-donnees). Les tableaux de Statistique Canada renvoient à cette entente.
- **À respecter :** la mention de source ci-dessous, pas de logo, aucune apparence d'appui. La licence est **révocable** : la SCHL peut demander d'arrêter.
- **Attention :** les [conditions générales du site](https://www.cmhc-schl.gc.ca/about-us/terms-conditions) sont plus strictes. On prend donc les données, pas les textes ni les images.
- **Accès automatique :** oui, par le [service web de Statistique Canada](https://www.statcan.gc.ca/fr/developpeurs/sdw/guide-utilisateur). Testé. Limite de 25 demandes par seconde par adresse IP. Pas besoin de toucher au portail de la SCHL.

| Donnée | Tableau | Détail | Fréquence | Première année | Dernière donnée |
|---|---|---|---|---|---|
| Mises en chantier, désaisonnalisées | [34-10-0158](https://www150.statcan.gc.ca/t1/tbl1/fr/tv.action?pid=3410015801) | Canada, 10 provinces | Mensuelle | 1990 | Novembre 2026 |
| Mises en chantier | [34-10-0135](https://www150.statcan.gc.ca/t1/tbl1/fr/tv.action?pid=3410013501) | Canada, 10 provinces | Trimestrielle | 1948 | 3e trimestre 2026 |
| Mises en chantier, certaines RMR | [34-10-0154](https://www150.statcan.gc.ca/t1/tbl1/fr/tv.action?pid=3410015401) | Certaines RMR (Québec : Montréal, Québec, Gatineau, Saguenay, Sherbrooke, Trois-Rivières) | Mensuelle | 1972 | Novembre 2026 |
| Loyer moyen par nombre de chambres | [34-10-0133](https://www150.statcan.gc.ca/t1/tbl1/fr/tv.action?pid=3410013301) | Centres de 10 000 habitants et plus | Annuelle (octobre) | 1987 | Octobre 2026 |
| Inoccupation, grandes villes (RMR) | [34-10-0130](https://www150.statcan.gc.ca/t1/tbl1/fr/tv.action?pid=3410013001) | RMR | Annuelle | 1992 | 2026 |
| Inoccupation, villes moyennes | [34-10-0131](https://www150.statcan.gc.ca/t1/tbl1/fr/tv.action?pid=3410013101) | Centres de 50 000 et plus | Annuelle | 1992 | 2026 |
| Inoccupation, petites villes | [34-10-0132](https://www150.statcan.gc.ca/t1/tbl1/fr/tv.action?pid=3410013201) | Centres de 10 000 à 49 999 | Annuelle | 1989 | 2026 |

La première année est celle du tableau. Une ville peut commencer plus tard ou avoir des trous.

Limites à afficher :
- **Aucune donnée par région administrative dans ces tableaux.** On ne doit pas faire la moyenne des villes pour inventer un chiffre régional.
- Loyers et inoccupation **par province** : trouvés seulement dans le [fichier Excel annuel de la SCHL](https://www.cmhc-schl.gc.ca/fr/professionals/housing-markets-data-and-research/housing-data/data-tables/rental-market/rental-market-report-data-tables), pour les centres de 10 000 habitants et plus. Le fichier de 2026 compare 2025 et 2026. Historique plus long par province : à confirmer. Son adresse change chaque année, donc la mise à jour serait manuelle.
- Données annuelles : le bouton « 1 an » n'aurait que deux points.
- L'enquête vise les immeubles d'initiative privée de 3 logements et plus. Ce n'est pas le prix des annonces.
- Territoires : Whitehorse et Yellowknife figurent dans les loyers. Les tableaux provinciaux de mises en chantier ne couvrent pas les territoires.

### 3. Statistique Canada : prix du neuf, population, revenus

- **Republier :** oui. Licence ouverte mondiale et gratuite, y compris pour publier ou vendre. Lu directement.
- **Conditions :** [licence ouverte de Statistique Canada](https://www.statcan.gc.ca/fr/avis/licence-ouverte)
- **Accès automatique :** oui, même service web. Diffusion les jours ouvrables à 8 h 30, heure de l'Est.

| Donnée | Tableau | Détail | Fréquence | Première année | Dernière donnée |
|---|---|---|---|---|---|
| Indice des prix des logements neufs | [18-10-0205](https://www150.statcan.gc.ca/t1/tbl1/fr/tv.action?pid=1810020501) | Canada, 10 provinces, certaines RMR (Québec : Montréal, Québec, Sherbrooke, Trois-Rivières, Gatineau) | Mensuelle | 1981 | Novembre 2026 |
| Indice des prix des condos neufs | [18-10-0273](https://www150.statcan.gc.ca/t1/tbl1/fr/tv.action?pid=1810027301) | 9 RMR, dont Montréal et Québec | Trimestrielle | 2017 | 3e trimestre 2026 |
| Population, provinces et territoires | [17-10-0009](https://www150.statcan.gc.ca/t1/tbl1/fr/tv.action?pid=1710000901) | Provinces et territoires | Trimestrielle | 1946 | Octobre 2026 |
| Population, villes | [17-10-0155](https://www150.statcan.gc.ca/t1/tbl1/fr/tv.action?pid=1710015501) | Municipalités | Annuelle | 2001 | Juillet 2025 |
| Revenu des familles | [11-10-0190](https://www150.statcan.gc.ca/t1/tbl1/fr/tv.action?pid=1110019001) | Provinces, territoires, certaines RMR | Annuelle | 1976 | 2024 |

Limites à afficher :
- Ce sont des **indices**. L'étiquette « prix médian » et le signe « $ » de la maquette ne conviennent pas.
- L'indice ne vise que le neuf et ne couvre pas les territoires.
- L'indice des prix des propriétés résidentielles (18-10-0169) est inactif depuis 2021 : ne pas l'utiliser.

### 4. Banque du Canada : taux

- **Republier :** oui pour le contenu de la Banque, en la nommant et en signalant tout changement. Le contenu qui appartient à un tiers est exclu. Lu directement.
- **Conditions :** [conditions d'utilisation](https://www.banqueducanada.ca/conditions-utilisation-avis/)
- **Accès automatique :** oui, [interface Valet](https://www.banqueducanada.ca/interface-valet-guide-utilisation/), gratuite et sans clé. Testé.
- **Détail :** Canada seulement.

| Donnée | Série | Fréquence | Première donnée | Dernière donnée lue |
|---|---|---|---|---|
| Taux directeur | `V39079` | Jours ouvrables | Avril 2009 | 2,75 % (30 déc. 2026) |
| Taux préférentiel | `V80691311` | Hebdomadaire | 1975 | 4,95 % (30 déc. 2026) |
| Hypothèque 5 ans, taux **affiché** des banques | `V80691335` | Hebdomadaire | 1975 | 6,19 % (30 déc. 2026) |
| Hypothèque fixe 5 ans et plus, assurée, taux **moyen des nouveaux prêts** | `V122667780` | Mensuelle | 2013 | 4,29 % (oct. 2026) |
| Hypothèque fixe 5 ans et plus, non assurée, même mesure | `V122667786` | Mensuelle | 2013 | 4,73 % (oct. 2026) |
| Taux variable **estimatif** | `BROKER_AVERAGE_5YR_VRM` | Hebdomadaire | 2011 | 4,05 % (31 déc. 2026) |

Le taux variable estimatif n'a aucune note de source dans l'interface. L'origine des données et les droits d'un tiers possible sont **à confirmer** avec la Banque avant de le publier.

### 5. Limites des régions du Québec

- **Republier :** oui. Licence CC-BY 4.0, avec mention de la source. Lu directement.
- **Conditions et fichiers :** [Découpages administratifs](https://www.donneesquebec.ca/recherche/dataset/decoupages-administratifs)
- **Accès automatique :** oui (SHP, FGDB, GPKG). Téléchargement non testé.
- **Détail :** régions, MRC et municipalités. **Fréquence :** mensuelle selon la fiche. **Première année :** ne s'applique pas.

---

## 🟡 Prometteuses, à confirmer

### 6. Valeur foncière au Québec (MAMH)

C'est la meilleure piste trouvée pour montrer un montant en dollars par ville ou par région sans dépendre de l'APCIQ.

- **Republier :** oui pour le [rôle d'évaluation foncière](https://www.donneesquebec.ca/recherche/dataset/roles-d-evaluation-fonciere-du-quebec) et le [profil financier des municipalités](https://www.donneesquebec.ca/recherche/dataset/profil-financier-des-municipalites-locales), tous deux CC-BY 4.0. Il est interdit de réidentifier les propriétaires. Lu directement.
- **Sommaires des rôles :** [fichiers Excel de 2010 à 2026](https://www.quebec.ca/habitation-territoire/information-fonciere/evaluation-fonciere/statistiques). Licence de ces fichiers précis : à confirmer.
- **Accès automatique :** fichiers à télécharger. Contenu non ouvert pendant la vérification.
- **Détail :** municipalités. Le profil financier est aussi offert par MRC et par région administrative.
- **Fréquence :** annuelle, avec un index trimestriel pour les rôles. **Première année :** 2010 pour les sommaires. 2012 pour les rôles géoréférencés ouverts.
- **À confirmer :** la présence d'une valeur moyenne des maisons dans le profil financier, et la méthode pour comparer les années.

Il faut écrire « valeur foncière moyenne », jamais « prix ». L'évaluation municipale suit le marché avec retard.

L'[Institut de la statistique du Québec](https://statistique.quebec.ca/fr/document/valeur-fonciere-residences-unifamiliales-et-coproprietes) publie déjà cette moyenne par région, mais sa [page sur le droit d'auteur](https://statistique.quebec.ca/en/institut/contact-us/copyright-permission-to-reproduce) exige une permission écrite (lu par recherche, le site n'a pas répondu).

### 7. Limites des provinces (Statistique Canada)

- **Republier :** probablement couvert par la licence ouverte, mais la [page des fichiers de limites](https://www12.statcan.gc.ca/census-recensement/2021/geo/sip-pis/boundary-limites/index-fra.cfm) a refusé l'accès. À confirmer.
- **Accès automatique, formats :** à confirmer. **Détail :** à confirmer. **Année visée :** recensement de 2021.

---

## 🔒 Permission nécessaire

### 8. APCIQ et Centris : prix médian et ventes au Québec

- **Republier :** non sans permission écrite. La page de définitions des statistiques interdit toute reproduction, totale ou partielle, sans permission écrite. Lu directement.
- Les conditions générales du site semblent plus souples : elles interdisent l'usage **commercial** sans consentement écrit et exigent de nommer l'APCIQ dans tous les cas. On suit la règle la plus stricte.
- **Conditions :** [définitions et notes de l'APCIQ](https://apciq.ca/en/definitions-and-explanatory-notes/), [conditions du site de l'APCIQ](https://apciq.ca/conditions-dutilisations/), [Centris](https://www.centris.ca/en/terms-use-privacy-policy) (extraction de données interdite, lu par recherche)
- **Accès automatique :** aucun accès public trouvé. Le service de statistiques est réservé aux courtiers membres, et le public est dirigé vers Centris, qui vend les données ([page de demande](https://apciq.ca/barometre-residentiel/demande-de-statistiques/)).
- **Détail, fréquence, première année, coût :** à confirmer dans la demande.

### 9. ACI (CREA) : prix et ventes au Canada

- **Republier :** non sans consentement écrit. L'interdiction vise même les graphiques et analyses tirés des données. L'usage commercial est interdit sans autorisation. Lu directement.
- **Conditions :** [avis légal](https://www.crea.ca/legal/), [outil IPP MLS](https://www.crea.ca/housing-market-stats/mls-home-price-index/hpi-tool/)
- **Accès automatique :** aucun accès public autorisé trouvé. Les conditions du centre de statistiques interdisent l'extraction automatisée (lu par recherche).
- **Détail, fréquence, première année, coût :** à confirmer dans la demande.

### 10. Obligation du Canada 5 ans

- **Republier :** non sans permission. La série `BD.CDN.5YR.DQ.YLD` est publique, mais sa fiche précise que les données appartiennent à CanDeal ou à ses concédants, et que la redistribution et l'usage commercial ne sont pas autorisés par la Banque. Lu directement.
- **Conditions :** [fiche du groupe de séries](https://www.banqueducanada.ca/valet/groups/BOND_YIELDS_BENCHMARK/json)
- **Accès automatique :** techniquement possible, mais ne pas l'utiliser sans permission.
- **Détail :** Canada. **Fréquence :** jours ouvrables. **Première donnée :** janvier 2001.
- **À confirmer :** si la restriction vise aussi les années passées, et si les tableaux [10-10-0139](https://www150.statcan.gc.ca/t1/tbl1/fr/tv.action?pid=1010013901) et [10-10-0145](https://www150.statcan.gc.ca/t1/tbl1/fr/tv.action?pid=1010014501) de Statistique Canada, qui contiennent des rendements à 5 ans, peuvent être republiés. Ne pas s'en servir pour contourner la restriction.

---

## ❌ À laisser tomber

### 11. « Meilleurs taux » pris sur un comparateur

- **Republier :** non pour Ratehub. Ses [conditions](https://www.ratehub.ca/terms) interdisent de distribuer ou d'exploiter commercialement le site. Lu directement.
- **Accès automatique :** aucune API publique trouvée.
- **Autres comparateurs :** non vérifiés. Aucune source libre de « meilleurs taux » trouvée.
- **Détail, fréquence, première année :** à confirmer, seulement si une entente est envisagée.
- **Remplacement :** les taux moyens des nouveaux prêts de la Banque du Canada, avec leur vrai nom.

---

## Mentions à afficher

- **SCHL :** « Source : Société canadienne d'hypothèques et de logement (SCHL), [produit], [date de référence]. Ces renseignements sont reproduits et distribués « tels quels » avec l'autorisation de la SCHL. » Si les données sont adaptées, reprendre la formule « Adapté de… » de l'entente.
- **Statistique Canada, données reprises :** « Source : Statistique Canada, [produit], [date de référence]. Reproduit et diffusé « tel quel » avec la permission de Statistique Canada. »
- **Statistique Canada, données adaptées :** « Adapté de Statistique Canada, [produit], [date de référence]. Cela ne constitue pas une approbation de ce produit par Statistique Canada. »
- **Registre foncier, MAMH, découpages :** nom de la source, licence CC-BY 4.0 avec lien, et indication des modifications.
- **Banque du Canada :** « Source : Banque du Canada », avec la série, la date et les changements s'il y en a.

## Ce que ça change dans la maquette

1. **« Prix médian » n'a aucune source libre.** Il faut une permission, ou un autre indicateur sous son vrai nom.
2. **Carte du Canada :** mises en chantier et indice du neuf couvrent les 10 provinces. Les territoires restent « donnée non disponible ». Aucune source libre de ventes trouvée hors Québec.
3. **Carte du Québec :** seules les ventes peuvent colorer les régions dès maintenant, sauf la région 10. Loyers et inoccupation vont sur les villes.
4. **Page des taux :** « Meilleur fixe » et « Meilleur variable » doivent changer de nom et de source. Le graphique de l'obligation 5 ans attend une permission.
