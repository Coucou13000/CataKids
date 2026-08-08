# 🧒 Catalogue Enfants — Addon Stremio / Nuvio

Addon auto-hébergé avec une **page de configuration façon Okoo** : le parent colle sa
propre clé TMDB, choisit une tranche d'âge et quelques options, puis installe un lien
**qui ne change jamais**. Toute modification faite ensuite sur `/configure` (âge,
options, liste noire...) s'applique automatiquement dans Nuvio, sans jamais avoir à
réinstaller l'addon.

Catalogues, **100% en français**, avec les vraies affiches françaises quand elles
existent sur TMDB :

- 🎬📺 **Enfants** (Animation + Famille/Jeunesse)
- 🇯🇵 **Animés** (Animation, origine Japon)
- 🎥 **Documentaires** *(Minots et plus, désactivable par le parent)*
- ⭐ **Ma Sélection** *(optionnel : une liste TMDB créée à la main par le parent)*

Chaque tranche d'âge exclut automatiquement certains genres TMDB jugés inadaptés
(horreur, thriller, guerre, crime, mystère…) :

| Tranche | Âge | Filtrage |
|---|---|---|
| 🐣 Les Pitchouns | 3-5 ans | le plus strict + tag Famille/Jeunesse obligatoire sur les Animés + pas de Documentaires |
| 🦊 Les Minots | 6-9 ans | modéré + tag Famille/Jeunesse obligatoire sur les Animés |
| 🦁 Les Grands Minots | 10-12 ans | léger |
| 🌈 Tous les Minots | Tous âges | horreur/thriller exclus seulement |

**Sécurité du filtrage — 4 couches indépendantes, quelle que soit la tranche :**
1. **Genre requis (obligatoire, y compris en recherche)** : chaque catalogue exige que le titre porte TOUS les genres qui le définissent. C'est ce qui empêche une recherche texte libre ("sex" par exemple) de faire remonter n'importe quel titre juste parce qu'aucun genre "interdit" ne matchait.
2. Genres exclus côté TMDB (`without_genres`, logique OU) : horreur, thriller, guerre, crime, mystère…
3. Mots-clés exclus côté TMDB (`without_keywords` en navigation, vérification titre par titre en recherche) : harem, ecchi, hentai, nudité, inceste, érotique.
4. Filtre textuel de secours sur le titre (regex) — au cas où TMDB aurait mal catégorisé un titre (base communautaire, parfois imparfaite).

**🔒 Mode strict** — désactive complètement la recherche libre (recommandé pour les
plus jeunes). **🚫 Liste noire personnelle** — bannir un titre précis par son ID TMDB.
**⭐ Ma Sélection** — un catalogue basé sur une liste TMDB créée à la main par le
parent, zéro filtre algorithmique. **🔀 Tri** — Popularité / Mieux notés / Nouveautés,
sélectionnable directement dans Nuvio. Tout ça se configure dans "Options avancées"
sur `/configure`.

**🔀 Rotation quotidienne du contenu.** Par défaut (tri "Popularité"), le point de
départ du classement tourne chaque jour sur 5 pages différentes — ça évite l'effet
"toujours les mêmes titres ultra-populaires" (ex. Pokémon qui écrase tout le reste
dans les Animés) tout en gardant une pagination cohérente pendant qu'on scrolle.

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
2. Choisis la tranche d'âge des minots, active/désactive la recherche libre et les
   documentaires, ajuste les options avancées si besoin.
3. Clique sur **"Enregistrer mes réglages"**.
4. **La première fois seulement** : clique sur "Installer dans Nuvio / Stremio" (ou
   copie le lien du manifest et colle-le dans Nuvio → Addons → "Ajouter un addon via
   URL"). Ce lien est **fixe** : `https://ton-domaine/manifest.json`.

Ensuite, à chaque fois que tu reviens sur `/configure` pour modifier quelque chose
(changer l'âge, désactiver les documentaires, bannir un titre...), il suffit
d'enregistrer : Nuvio reflète le changement automatiquement au prochain
rafraîchissement, **sans jamais avoir à réinstaller**. Les réglages actuels sont
préremplis à chaque visite de `/configure`.

Le bouton "⚙️ Configure" dans Nuvio (sur l'addon déjà installé) ouvre directement
cette même page.

### Récupérer une clé TMDB (gratuite)

1. Crée un compte sur https://www.themoviedb.org/
2. Va dans **Paramètres → API** : https://www.themoviedb.org/settings/api
3. Demande une clé "Developer" (gratuite), copie la **clé API (v3 auth)**.

## 3. Déployer en ligne (gratuit) — exemple avec Render.com

1. Pousse ce dossier sur un repo GitHub.
2. Sur https://render.com → New → Web Service → connecte ton repo.
3. Build command : `npm install` — Start command : `npm start`.
4. Une fois déployé, va sur `https://ton-addon.onrender.com/configure` pour tout
   configurer, puis installe `https://ton-addon.onrender.com/manifest.json` dans Nuvio.

D'autres hébergeurs gratuits fonctionnent aussi très bien : Railway, Fly.io,
Vercel (avec un léger wrapper serverless), ou même un Raspberry Pi / NAS chez toi.

⚠️ **Persistance des réglages.** Les réglages sont stockés dans un fichier local
(`data/settings.json`), pas dans une base de données externe. Sur un hébergeur gratuit
sans disque persistant (Render free tier redémarre parfois sur un conteneur neuf après
une période d'inactivité), ce fichier peut être réinitialisé — il suffit alors de
retourner sur `/configure` pour ressaisir les réglages une fois. Pour une persistance
garantie, utilise un disque persistant (dispo en payant sur Render/Railway) ou héberge
chez toi (Raspberry Pi, NAS, mini-PC).

## 4. Structure du projet

```
nuvio-kids-tmdb-addon/
├── server.js              → serveur Express : manifest/catalog/meta + routes de config
├── storage.js               → stockage persistant des réglages (fichier JSON local)
├── tmdb.js                   → tous les appels à l'API TMDB (cache mémoire)
├── catalogs.js                → définition des catalogues + tranches d'âge
├── config.js                   → validation/normalisation des réglages
├── data/settings.json           → créé automatiquement, contient tes réglages (ignoré par git)
├── public/
│   ├── configure.html         → page de configuration, style "Okoo"
│   ├── favicon.svg, favicon.ico, favicon-*.png, apple-touch-icon.png
│   └── icon-192.png, icon-512.png → aussi utilisée comme logo de l'addon dans Nuvio
├── package.json
└── README.md
```

## 5. Personnaliser

- **Ajouter/retirer un catalogue** : édite `catalogs.js` → tableau `CATALOGS`
  (genres TMDB : https://developer.themoviedb.org/reference/genre-movie-list).
- **Ajuster le filtrage par âge** : édite `AGE_BANDS` dans `catalogs.js`.
- **Changer la vitesse de rotation du contenu** : `ROTATION_SPAN` dans `server.js`.
- **Changer le style de la page de config** : tout est dans
  `public/configure.html` (CSS inline, facile à recolorer).

## 6. Limites connues

- Pas de flux vidéo (stream) fourni : addon de **métadonnées/catalogue** uniquement.
- Le filtrage par âge se base sur les genres TMDB (pas de certification officielle
  par pays) : c'est une aide à la découverte, pas un contrôle parental garanti.
- Un seul jeu de réglages par déploiement (une famille = une instance déployée) —
  pas de gestion multi-comptes.
- Les catalogues "Ma Sélection" perso (via l'API TMDB v3 sans OAuth) ne supportent
  que les films, pas les séries.
