# 🧒 Collection Enfants (TMDB) — Addon Stremio / Nuvio

Addon auto-hébergé avec une **page de configuration façon Okoo** : chaque utilisateur
colle sa propre clé TMDB et choisit une tranche d'âge, puis obtient un lien
d'installation personnalisé pour Nuvio.

4 catalogues, **100% en français**, avec les vraies affiches françaises quand elles
existent sur TMDB :

- 🎬 **Films pour Enfants** (Animation + Famille)
- 📺 **Séries pour Enfants** (Animation + Kids)
- 🇯🇵 **Films d'Animés** (Animation, origine Japon)
- 🇯🇵 **Séries Animés** (Animation, origine Japon)

Chaque tranche d'âge exclut automatiquement certains genres TMDB jugés inadaptés
(horreur, thriller, guerre, crime, mystère…) :

| Tranche | Âge | Filtrage |
|---|---|---|
| 🐣 Les Pitchouns | 3-5 ans | le plus strict + tag Famille/Jeunesse obligatoire sur les Animés |
| 🦊 Les Minots | 6-9 ans | modéré + tag Famille/Jeunesse obligatoire sur les Animés |
| 🦁 Les Grands Minots | 10-12 ans | léger |
| 🌈 Tous les Minots | Tous âges | horreur/thriller exclus seulement |

**Sécurité du filtrage — 4 couches indépendantes, quelle que soit la tranche :**
1. **Genre requis (obligatoire, y compris en recherche)** : chaque catalogue exige que le titre porte TOUS les genres qui le définissent (Animation+Famille pour les Films Enfants, Animation+Jeunesse pour les Séries Enfants, Animation seule ou +Famille/Jeunesse pour les Animés selon la tranche). C'est ce qui empêche une recherche texte libre ("sex" par exemple) de faire remonter n'importe quel titre juste parce qu'aucun genre "interdit" ne matchait.
2. Genres exclus côté TMDB (`without_genres`, logique OU) : horreur, thriller, guerre, crime, mystère…
3. Mots-clés exclus côté TMDB (`without_keywords` en navigation, vérification titre par titre en recherche) : harem, ecchi, hentai, nudité, inceste, érotique.
4. Filtre textuel de secours sur le titre (regex : sex/sexe/porn/xxx/erotic/nudity/hentai/ecchi/harem) — au cas où TMDB aurait mal catégorisé un titre (base communautaire, parfois imparfaite).

**⚠️ Recherche = un cas particulier important.** L'API `/search` de TMDB ignore
totalement `with_genres`, `without_genres` et `without_keywords` (ces filtres n'existent
que sur `/discover`). Sans le point 1 ci-dessus, une recherche texte libre contournait
donc entièrement la définition du catalogue — c'est ce qui provoquait l'apparition de
titres explicites lors d'une recherche comme "sex", malgré un catalogue "Films pour
Enfants" correctement filtré en navigation normale. Toutes les couches ci-dessus
s'appliquent maintenant de façon strictement identique en recherche et en navigation.

**🔒 Mode strict — désactiver complètement la recherche.** Même avec les 4 couches de
filtrage ci-dessus, aucun filtre automatique n'est fiable à 100% sur une recherche texte
libre. Sur la page `/configure`, une 3ème option permet de désactiver entièrement le
champ de recherche : Nuvio ne le proposera même plus (l'extra `search` n'est pas déclaré
dans le manifest), et même une URL forgée à la main avec `search=...` est ignorée côté
serveur (deuxième barrière). Coché par défaut pour Les Pitchouns et Les Minots, modifiable
librement. Les enfants ne peuvent alors que parcourir les catalogues déjà filtrés.

**🆕 Trois options supplémentaires (dans "Options avancées" sur `/configure`) :**

- **🔀 Tri des catalogues** : Popularité / Mieux notés / Nouveautés, sélectionnable
  directement depuis Nuvio (sélecteur ajouté au manifest) — pratique pour varier la
  découverte au lieu de toujours voir les mêmes titres populaires.
- **🚫 Liste noire personnelle** : bannir un titre précis par son ID TMDB (visible dans
  son URL, ex. `themoviedb.org/movie/12345-...` → `12345`). Utile si un titre passe
  malgré tout les filtres automatiques — s'applique à tous les catalogues, y compris la
  recherche.
- **⭐ "Ma Sélection"** : un 5ème catalogue optionnel basé sur une liste TMDB créée à la
  main par le parent (`themoviedb.org/list/new`). Aucun filtre algorithmique n'est
  appliqué — c'est la sélection du parent, telle quelle — seuls le filtre mots-clés et le
  filet textuel restent actifs en défense en profondeur. Complément parfait du mode
  strict pour une garantie de contenu à 100%. **Limite technique** : l'API TMDB "liste
  simple" (celle qui ne demande qu'une clé API, sans OAuth) ne contient que des films,
  pas de séries.

Cet addon fournit uniquement **catalogue + fiches détaillées** (pas de liens de
streaming) : il se combine avec tes addons de streaming habituels dans Nuvio,
exactement comme Cinemeta.

---

## 1. Installation locale

```bash
cd nuvio-kids-tmdb-addon
npm install
npm start
```

Le serveur démarre sur `http://127.0.0.1:7000`.
Ouvre la page de configuration : **http://127.0.0.1:7000/configure**

## 2. Utiliser la page de configuration

1. Colle une clé TMDB (gratuite, voir ci-dessous) — elle est vérifiée en direct.
2. Choisis la tranche d'âge des minots (Pitchouns / Minots / Grands Minots / Tous les Minots).
3. Clique sur **"Créer ma collection"** → un lien d'installation personnalisé est généré.
4. Clique sur **"Installer dans Nuvio / Stremio"**, ou copie le lien du manifest et
   colle-le dans Nuvio → Addons → "Ajouter un addon via URL".

La clé et l'âge sont encodés directement dans l'URL du manifest (aucune base de
données, aucun stockage serveur) : `https://ton-domaine/<config>/manifest.json`.

### Récupérer une clé TMDB (gratuite)

1. Crée un compte sur https://www.themoviedb.org/
2. Va dans **Paramètres → API** : https://www.themoviedb.org/settings/api
3. Demande une clé "Developer" (gratuite), copie la **clé API (v3 auth)**.

## 3. Déployer en ligne (gratuit) — exemple avec Render.com

1. Pousse ce dossier sur un repo GitHub.
2. Sur https://render.com → New → Web Service → connecte ton repo.
3. Build command : `npm install` — Start command : `npm start`.
4. Une fois déployé, va sur `https://ton-addon.onrender.com/configure` pour générer
   ton lien personnalisé.

D'autres hébergeurs gratuits fonctionnent aussi très bien : Railway, Fly.io, Cyclic,
Vercel (avec un léger wrapper serverless), ou même un Raspberry Pi / NAS chez toi.

Chaque membre de la famille (ou chaque enfant) peut générer **son propre lien**
avec sa propre tranche d'âge — ils utilisent tous le même serveur déployé.

## 4. Structure du projet

```
nuvio-kids-tmdb-addon/
├── server.js         → serveur Express : manifest/catalog/meta + routes de config
├── tmdb.js            → tous les appels à l'API TMDB (cache mémoire, clé par requête)
├── catalogs.js         → définition des catalogues + tranches d'âge (genres exclus)
├── config.js            → encodage/décodage base64url de la config dans l'URL
├── public/
│   ├── configure.html    → page de configuration (clé + âge), style "Okoo"
│   ├── favicon.svg        → favicon (poussin 🐤, dessiné en formes vectorielles)
│   ├── favicon.ico         → favicon multi-résolution (compatibilité navigateurs anciens)
│   ├── favicon-16x16.png, favicon-32x32.png
│   ├── apple-touch-icon.png  → icône iOS "ajouter à l'écran d'accueil"
│   └── icon-192.png, icon-512.png → aussi utilisée comme logo de l'addon dans Nuvio/Stremio
├── package.json
└── README.md
```

## 5. Personnaliser

- **Ajouter/retirer un catalogue** : édite `catalogs.js` → tableau `CATALOGS`
  (genres TMDB : https://developer.themoviedb.org/reference/genre-movie-list).
- **Ajuster le filtrage par âge** : édite `AGE_BANDS` dans `catalogs.js`
  (`excludeMovieGenres` / `excludeTVGenres`).
- **Changer le style de la page de config** : tout est dans
  `public/configure.html` (CSS inline, facile à recolorer).

## 6. Limites connues

- Pas de flux vidéo (stream) fourni : addon de **métadonnées/catalogue** uniquement.
- Le filtrage par âge se base sur les genres TMDB (pas de certification officielle
  par pays) : c'est une aide à la découverte, pas un contrôle parental garanti.
- La clé TMDB est transportée en clair dans l'URL du manifest (comme le veut le
  protocole Stremio/Nuvio) : ne partage pas ce lien publiquement si tu préfères
  garder ta clé privée.
